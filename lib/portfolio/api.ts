"use client";
/**
 * Athlete Portfolio data access (browser, signed-in owner). Thin wrappers over the owner-only RPCs in
 * supabase-migrations/gt_athlete_portfolio_v1.sql — every check (owner, limits, conflicts) happens on the server.
 */
import { staffDb } from "@/app/organizer/_lib/staff";
import type { PortfolioRecord, Verified } from "./model";

type Ok<T> = ({ ok: true } & T) | { ok: false; error: string };
async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<Ok<T>> {
  const db = staffDb();
  if (!db) return { ok: false, error: "OFFLINE" };
  const { data: s } = await db.auth.getSession();
  if (!s.session) return { ok: false, error: "SIGNED_OUT" };
  const { data, error } = await db.rpc(name, args);
  if (error) return { ok: false, error: error.code === "PGRST202" ? "NOT_READY" : error.message || "ERROR" };
  return (data ?? { ok: false, error: "EMPTY" }) as Ok<T>;
}

export type PortfolioSummary = Pick<PortfolioRecord, "id" | "title" | "purpose" | "edu_level" | "target_grade" | "academic_year" | "school_name" | "version"> & { updated_at: string; exports: number };
export type ExportSummary = { id: string; created_at: string; fingerprint: string; links: { token: string; revoked_at: string | null; views: number }[] };
export type Snapshot = { export_id: string; created_at: string; fingerprint: string; snapshot: { verified: Verified; self: PortfolioRecord }; pdf_path: string | null; link: string | null };

export const portfolioApi = {
  list: () => rpc<{ athlete_id: string; portfolios: PortfolioSummary[] }>("gt_my_portfolios_v1"),
  get: (id: string) => rpc<{ portfolio: PortfolioRecord; verified: Verified }>("gt_my_portfolio_get_v1", { p_id: id }),
  /** create when id is null; otherwise save with optimistic version (CONFLICT = edited on another device) */
  save: (id: string | null, data: Partial<PortfolioRecord>, version: number) => rpc<{ id: string; version: number }>("gt_my_portfolio_save_v1", { p_id: id, p_data: data, p_version: version }),
  remove: (id: string) => rpc<object>("gt_my_portfolio_delete_v1", { p_id: id }),
  exportNow: (id: string) => rpc<{ export_id: string; fingerprint: string; created_at: string }>("gt_my_portfolio_export_v1", { p_id: id }),
  exports: (id: string) => rpc<{ exports: ExportSummary[] }>("gt_my_portfolio_exports_v1", { p_id: id }),
  link: (exportId: string, on: boolean) => rpc<{ token?: string }>("gt_my_portfolio_link_v1", { p_export: exportId, p_on: on }),
  snapshot: (exportId: string) => rpc<Snapshot>("gt_my_portfolio_snapshot_v1", { p_export: exportId }),
  privacy: () => rpc<{ show_institution: boolean }>("gt_my_privacy_v1"),
  setPrivacy: (show: boolean) => rpc<{ show_institution: boolean }>("gt_my_privacy_set_v1", { p_show_institution: show }),
};

export const PORTFOLIO_BUCKET = "gt-portfolios";
/** Upload an activity photo to the owner's private folder; returns the storage path. */
export async function uploadPortfolioPhoto(file: File): Promise<string> {
  const db = staffDb();
  const { data: s } = (await db?.auth.getSession()) ?? { data: { session: null } };
  const uid = s.session?.user.id;
  if (!db || !uid) throw new Error("SIGNED_OUT");
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `portfolios/${uid}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from(PORTFOLIO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const db = staffDb();
  if (!db || !paths.length) return {};
  const { data } = await db.storage.from(PORTFOLIO_BUCKET).createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path as string, x.signedUrl as string]));
}

export const verifyUrl = (token: string) => `${typeof window === "undefined" ? "https://go-competition.vercel.app" : window.location.origin}/portfolio/verify/${token}`;

/**
 * Server PDF (app/api/portfolio/pdf): the route renders the frozen export with headless Chromium, stores it in the
 * owner's private folder and returns a 10-minute signed URL. The file is then fetched as a blob and handed to
 * saveFile(), which downloads directly in normal browsers and shows the share / open-in-browser sheet inside LINE
 * and Facebook (their in-app browsers cannot save download links).
 */
export async function fetchPortfolioPdf(exportId: string): Promise<{ ok: true; blob: Blob; name: string; url: string } | { ok: false; error: string; url?: string }> {
  const db = staffDb();
  const { data: s } = (await db?.auth.getSession()) ?? { data: { session: null } };
  const token = s.session?.access_token;
  if (!token) return { ok: false, error: "SIGNED_OUT" };
  const res = await fetch("/api/portfolio/pdf", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ exportId }) });
  const j = await res.json().catch(() => ({ ok: false, error: "ERROR" })) as { ok: boolean; url?: string; error?: string };
  if (!j.ok || !j.url) return { ok: false, error: j.error ?? "ERROR" };
  const name = new URL(j.url).searchParams.get("download") || "GO-Portfolio.pdf";
  try {
    const file = await fetch(j.url);
    if (!file.ok) return { ok: false, error: "DOWNLOAD_FAILED", url: j.url };
    return { ok: true, blob: await file.blob(), name, url: j.url };
  } catch { return { ok: false, error: "DOWNLOAD_FAILED", url: j.url }; }
}
