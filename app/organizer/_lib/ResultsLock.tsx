"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, staffDb, useAction } from "./staff";

const fmt = (iso: string) => new Date(iso).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** "2026-12-05T07:00" in Bangkok time ↔ ISO */
const toLocal = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 16);
const fromLocal = (v: string) => new Date(`${v}:00+07:00`).toISOString();

/**
 * ล็อกการลงผลก่อนเวลาแข่ง: everyone may see the pairings, but referees cannot record results, check players in
 * or start the round clock until the opening time. Organisers and the event's pairing admins are never locked.
 */
export default function ResultsLock({ eventId, eventDate }: { eventId: string; eventDate?: string | null }) {
  const [openAt, setOpenAt] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const action = useAction();

  const load = useCallback(async () => {
    const { data } = await staffDb()!.from("gt_tournaments").select("results_open_at").eq("id", eventId).maybeSingle();
    const v = (data as { results_open_at?: string | null } | null)?.results_open_at ?? null;
    setOpenAt(v);
    setDraft(v ? toLocal(v) : eventDate ? `${eventDate}T07:00` : "");
  }, [eventId, eventDate]);
  useEffect(() => { queueMicrotask(load); }, [load]);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);

  const save = async (value: string | null) => {
    setNote("");
    const res = await action.run(() => staffDb()!.rpc("gt_staff_set_results_open_v1", { p_tournament: eventId, p_open_at: value }));
    if (res) { setOpenAt(value); setNote(value ? `ล็อกแล้ว · กรรมการลงผลได้ตั้งแต่ ${fmt(value)} น.` : "เปิดให้กรรมการลงผลได้แล้ว"); }
  };

  if (openAt === undefined) return null;
  const locked = Boolean(openAt && new Date(openAt).getTime() > now);
  return (
    <section aria-label="ล็อกการลงผล" className={`space-y-2 rounded-2xl border-2 p-3 ${locked ? "border-[#0b3f86] bg-[#eef4ff] text-[#0b3f86]" : "border-[var(--gt-line)] bg-[var(--gt-surface)]"}`}>
      {locked ? (
        <>
          <p className="font-bold">🔒 กรรมการยังลงผลไม่ได้ · เปิด {fmt(openAt!)} น.</p>
          <p className="text-sm text-[#14213d]">ทุกคนดูคู่ได้ (เมื่อไม่ได้อยู่ในโหมดทดสอบ) แต่กรรมการลงผล เช็คอิน และเริ่มจับเวลาไม่ได้ จนถึงเวลานี้ · <b>ผู้จัดและแอดมินจับคู่แก้ไขได้ตามปกติ</b></p>
        </>
      ) : (
        <p className="text-sm text-[var(--gt-muted)]">กรรมการลงผลได้แล้ว · อยากประกาศคู่ก่อนวันแข่งโดยให้กรรมการยังกดไม่ได้? ตั้งเวลาเปิดลงผลด้านล่าง</p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-sm font-semibold text-[#14213d]">
          <span className="block">เปิดให้กรรมการลงผลตั้งแต่ (เวลาไทย)</span>
          <input type="datetime-local" value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-11 rounded-xl border-2 border-[#bcd1eb] bg-white px-3" />
        </label>
        <button type="button" disabled={action.busy || !draft} onClick={() => void save(fromLocal(draft))} className="min-h-11 rounded-xl border-2 border-[#0b3f86] bg-white px-4 font-bold text-[#0b3f86] disabled:opacity-60">🔒 ล็อกจนถึงเวลานี้</button>
        {locked && <button type="button" disabled={action.busy} onClick={() => { if (window.confirm("เปิดให้กรรมการลงผลได้ตั้งแต่ตอนนี้?")) void save(null); }} className="gt-cta-btn min-h-11 px-4 disabled:opacity-60">🔓 เปิดให้ลงผลเลย</button>}
      </div>
      {note && <p role="status" className="text-sm font-semibold">{note}</p>}
      <ErrorNote text={action.error} />
    </section>
  );
}
