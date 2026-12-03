import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { DAN_ANNOUNCE_URL, parseDanAnnouncements } from "@/lib/dan-announcements.mjs";

// หน้า "ประกาศรายชื่อดั้ง" ของสมาคม → ประกาศดั้งใหม่บนเว็บ. Vercel cron เรียกทุกวัน (vercel.json) หรือเปิดลิงก์นี้เอง.
// ?dry=1 = อ่านหน้าและนับอย่างเดียว ไม่เขียน. การเขียนต้องใช้ GT_ASSOC_SYNC_TOKEN ที่ฐานข้อมูลตรวจเอง.
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, token = process.env.GT_ASSOC_SYNC_TOKEN;
  try {
    if (!dry) {
      if (!url || !key || !token) return NextResponse.json({ error: "Sync service not configured" }, { status: 503 });
      const db0 = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const st = await db0.rpc("gt_dan_announce_sync_status_v1");
      const lastOk = (st.data as { last_ok?: string | null } | null)?.last_ok;
      if (lastOk && Date.now() - new Date(lastOk).getTime() < 30 * 60 * 1000)
        return NextResponse.json({ ok: true, skipped: "อัปเดตไปแล้วเมื่อไม่ถึง 30 นาทีก่อน", last_ok: lastOk });
    }
    const res = await fetch(DAN_ANNOUNCE_URL, { cache: "no-store", redirect: "follow", headers: { "user-agent": "GO-TOURNAMENT-sync (go-competition.vercel.app)" } });
    if (!res.ok) throw new Error(`โหลดหน้าประกาศดั้งไม่ได้ (HTTP ${res.status})`);
    const rows = parseDanAnnouncements(await res.text());
    if (dry) return NextResponse.json({ ok: true, dry: true, count: rows.length, sample: rows.slice(0, 3) });
    const db = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
    const r = await db.rpc("gt_sync_dan_announcements_v1", { p_token: token, p_rows: rows });
    if (r.error) throw new Error(r.error.message);
    return NextResponse.json({ ok: true, result: r.data });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
