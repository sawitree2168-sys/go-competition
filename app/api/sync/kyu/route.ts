import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import ExcelJS from "exceljs";
import { KYU_SHEET_ID, KYU_TAB, parseKyuDirectory } from "@/lib/kyu-directory.mjs";

// ทำเนียบคิวสมาคม → ฐานข้อมูล (ใช้ตรวจรุ่นที่ควรแข่ง). Vercel cron เรียกทุกวัน (vercel.json) หรือเปิดลิงก์นี้เอง.
// ?dry=1 = อ่านชีทและนับอย่างเดียว ไม่เขียน (ใช้ทดสอบ). การเขียนต้องใช้ GT_ASSOC_SYNC_TOKEN ที่ฐานข้อมูลตรวจเอง.
export const runtime = "nodejs";
export const maxDuration = 60;

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return `${v.getUTCDate()}/${v.getUTCMonth() + 1}/${v.getUTCFullYear() + 543}`;
  if (typeof v === "object") {
    if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((r) => r?.text ?? "").join("");
    if ("result" in v) return cellText((v as { result?: ExcelJS.CellValue }).result ?? null);
    if ("text" in v) return String((v as { text?: unknown }).text ?? "");
    if ("error" in v) return "";
  }
  return "";
}

async function readRows(): Promise<string[][]> {
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${KYU_SHEET_ID}/export?format=xlsx`, { cache: "no-store", redirect: "follow" });
  if (!res.ok) throw new Error(`โหลดชีททำเนียบคิวไม่ได้ (HTTP ${res.status})`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.arrayBuffer());
  const ws = wb.worksheets.find((w) => w.name.trim() === KYU_TAB);
  if (!ws) throw new Error(`ไม่พบแท็บ ${KYU_TAB}`);
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const out: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, c) => { out[c - 1] = cellText(cell.value); });
    rows[n - 1] = Array.from(out, (v) => v ?? "");
  });
  return Array.from(rows, (r) => r ?? []);
}

export async function GET(req: Request) {
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, token = process.env.GT_ASSOC_SYNC_TOKEN;
  try {
    const people = parseKyuDirectory(await readRows()) as { results: unknown[] }[];
    if (dry) {
      const results = people.reduce((n, p) => n + p.results.length, 0);
      return NextResponse.json({ ok: true, dry: true, people: people.length, results, sample: people.slice(0, 2) });
    }
    if (!url || !key || !token) return NextResponse.json({ error: "Sync service not configured" }, { status: 503 });
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const st = await db.rpc("gt_kyu_sync_status_v1");
    const lastOk = (st.data as { last_ok?: string | null } | null)?.last_ok;
    if (lastOk && Date.now() - new Date(lastOk).getTime() < 30 * 60 * 1000)
      return NextResponse.json({ ok: true, skipped: "อัปเดตไปแล้วเมื่อไม่ถึง 30 นาทีก่อน", last_ok: lastOk });
    const batch = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
    const size = 400;
    let last: unknown = null;
    for (let i = 0; i < people.length; i += size) {
      const final = i + size >= people.length;
      const r = await db.rpc("gt_sync_kyu_directory_v1", { p_token: token, p: { batch, final, rows: people.slice(i, i + size) } });
      if (r.error) {
        await db.rpc("gt_sync_kyu_fail_v1", { p_token: token, p_error: r.error.message });
        throw new Error(r.error.message);
      }
      last = r.data;
    }
    return NextResponse.json({ ok: true, result: last });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
