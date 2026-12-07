import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Browser } from "puppeteer-core";
import type { RenderInput } from "@/app/portfolio/render/RenderClient";
import type { PortfolioRecord, Verified } from "@/lib/portfolio/model";

/**
 * Server PDF for one Athlete Portfolio export (A4, real text, embedded Prompt font).
 *
 * Security: runs with the signed-in owner's own token and the anon key only — never the service role.
 * The owner-only RPC gt_my_portfolio_snapshot_v1 decides whether the export belongs to the caller; the PDF is
 * stored in the private bucket gt-portfolios under portfolios/<uid>/ (storage policies allow only that folder)
 * and is returned as a short-lived signed URL. Nothing here is reachable from a public profile or QR code.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const BUCKET = "gt-portfolios";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Snap = { ok: boolean; error?: string; export_id: string; created_at: string; fingerprint: string | null;
  snapshot: { verified: Verified; self: PortfolioRecord }; pdf_path: string | null; link: string | null };

async function launch(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default;
  const local = process.env.PORTFOLIO_CHROME_PATH || (!process.env.VERCEL ? "/usr/bin/google-chrome" : "");
  if (local) return puppeteer.launch({ executablePath: local, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const chromium = (await import("@sparticuz/chromium")).default;
  chromium.setGraphicsMode = false;
  return puppeteer.launch({
    args: puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
    executablePath: await chromium.executablePath(), headless: "shell",
  });
}

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.json({ ok: false, error: "NOT_CONFIGURED" }, { status: 503 });
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ ok: false, error: "SIGNED_OUT" }, { status: 401 });
  const body = await request.json().catch(() => null) as { exportId?: string } | null;
  const exportId = body?.exportId ?? "";
  if (!UUID.test(exportId)) return NextResponse.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });

  const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: who } = await db.auth.getUser(token);
  const uid = who.user?.id;
  if (!uid) return NextResponse.json({ ok: false, error: "SIGNED_OUT" }, { status: 401 });
  const { data, error } = await db.rpc("gt_my_portfolio_snapshot_v1", { p_export: exportId });
  const snap = data as Snap | null;
  if (error || !snap?.ok) return NextResponse.json({ ok: false, error: snap?.error ?? "NOT_FOUND" }, { status: 404 });

  // The QR is part of the page, so a stored PDF is only reused while the same verification link is active.
  const linkMark = snap.link ? snap.link.replace(/[^A-Za-z0-9]/g, "").slice(0, 10) : "nolink";
  const path = `portfolios/${uid}/${exportId}-${linkMark}.pdf`;
  const signed = async () => (await db.storage.from(BUCKET).createSignedUrl(path, 600, { download: fileName(snap) })).data?.signedUrl ?? null;
  if (snap.pdf_path === path) { const u = await signed(); if (u) return NextResponse.json({ ok: true, url: u, cached: true }); }

  const origin = process.env.PORTFOLIO_RENDER_ORIGIN || new URL(request.url).origin;
  const verifyUrl = snap.link ? `${origin.replace(/\/$/, "")}/portfolio/verify/${snap.link}` : null;
  const photoPaths = (snap.snapshot.self.settings?.photos ?? []).filter((p) => p.consent).map((p) => p.path);
  const photoUrls: Record<string, string> = {};
  if (photoPaths.length) {
    const { data: urls } = await db.storage.from(BUCKET).createSignedUrls(photoPaths, 600);
    for (const x of urls ?? []) if (x.path && x.signedUrl) photoUrls[x.path] = x.signedUrl;
  }
  const input: RenderInput = { verified: snap.snapshot.verified, self: snap.snapshot.self, photoUrls, verifyUrl, createdAt: snap.created_at, fingerprint: snap.fingerprint };

  let browser: Browser | null = null;
  try {
    browser = await launch();
    const page = await browser.newPage();
    await page.setViewport({ width: 1240, height: 1754 });
    const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    if (bypass) await page.setExtraHTTPHeaders({ "x-vercel-protection-bypass": bypass });
    await page.evaluateOnNewDocument((d) => { (window as unknown as { __PORTFOLIO__: unknown }).__PORTFOLIO__ = d; }, input as unknown as Record<string, unknown>);
    await page.goto(`${origin}/portfolio/render`, { waitUntil: "networkidle0", timeout: 30000 });
    await page.waitForFunction("window.__PORTFOLIO_READY__ === true", { timeout: 30000 });
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    const up = await db.storage.from(BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (up.error && !/exists|duplicate/i.test(up.error.message)) return NextResponse.json({ ok: false, error: "UPLOAD_FAILED" }, { status: 500 });
    await db.rpc("gt_my_portfolio_set_pdf_v1", { p_export: exportId, p_path: path });
    const u = await signed();
    if (!u) return NextResponse.json({ ok: false, error: "SIGN_FAILED" }, { status: 500 });
    return NextResponse.json({ ok: true, url: u, cached: false, bytes: pdf.length });
  } catch (e) {
    console.error("portfolio pdf", e);
    return NextResponse.json({ ok: false, error: "RENDER_FAILED" }, { status: 500 });
  } finally {
    await browser?.close().catch(() => {});
  }
}

/** ASCII only: Supabase re-encodes the download name, which garbles Thai letters in the saved file name. */
function portfolioFileName(goId: string | null | undefined, createdAt: string) {
  const id = (goId ?? "").replace(/[^A-Za-z0-9-]/g, "") || "athlete";
  return `GO-Portfolio-${id}-${createdAt.slice(0, 10)}.pdf`;
}
function fileName(s: Snap) { return portfolioFileName(s.snapshot.verified.athlete.go_id, s.created_at); }
