"use client";

import { parseHHMM } from "@/lib/event-day.mjs";
import { useEventDay } from "../EventDay";

/**
 * กำหนดการรุ่นนี้ (ครูเล็ก 1 Dec 2026: "ช่วยแอดมิน จะได้ไม่ลืม"): every round with start–end time, the break
 * (พักกลางวัน / พักการแข่งขัน) in its place, and the award ceremony. The round to pair or play next is marked.
 * Times come from โต๊ะกรรมการ → ตั้งเวลาแข่งขันทุกรุ่น.
 */
export default function DivisionSchedule({ divisionId, rounds, lastRound, complete }: {
  divisionId: string; rounds: number; lastRound: number; complete: boolean;
}) {
  const day = useEventDay();
  const d = day?.days.get(divisionId);
  if (!d || !d.round_times?.some(Boolean)) return null;
  const n = Math.max(rounds, d.round_times.length);
  const breakAt = parseHHMM(d.break_from);
  type Row = { kind: "round"; no: number; from: string; to: string } | { kind: "break" };
  const list: Row[] = [];
  let breakPlaced = !d.break_from;
  for (let i = 0; i < n; i++) {
    const from = d.round_times[i] ?? "";
    const start = parseHHMM(from);
    if (!breakPlaced && breakAt !== null && start !== null && start >= breakAt) { list.push({ kind: "break" }); breakPlaced = true; }
    list.push({ kind: "round", no: i + 1, from, to: d.round_ends?.[i] ?? "" });
  }
  if (!breakPlaced) list.push({ kind: "break" });
  const now = complete ? null : lastRound + 1;

  return (
    <details className="gt-card overflow-hidden" open>
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 bg-[linear-gradient(120deg,#0b3a7a,#1550ad)] px-4 py-2 font-bold text-white">
        <span aria-hidden="true">📅</span>
        <span className="mr-auto">กำหนดการรุ่นนี้ · แข่ง {rounds} รอบ</span>
        {d.ceremony_at && <span className="rounded-full bg-[#f2c45f] px-2.5 py-0.5 text-sm text-[#5a3b00]">🏆 {d.ceremony_at} น.</span>}
      </summary>
      <ol className="grid max-w-2xl gap-1 p-2">
        {list.map((r, i) => r.kind === "break" ? (
          <li key={`b${i}`} className="flex items-center gap-2 rounded-lg bg-[#fff6d8] px-3 py-1.5 text-sm font-semibold text-[#7a5600]">
            <span aria-hidden="true">🍴</span>{d.break_label || "พัก"}<span className="gt-num ml-auto">{d.break_from} – {d.break_to} น.</span>
          </li>
        ) : (
          <li key={r.no} className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${r.no === now ? "bg-[var(--gt-gold-soft)] font-bold ring-2 ring-[var(--gt-gold)]" : r.no <= lastRound ? "text-[var(--gt-muted)]" : ""}`}>
            <span className="w-14 shrink-0 font-semibold">รอบที่ {r.no}</span>
            <span className="gt-num">{r.from || "—"}{r.to ? ` – ${r.to}` : ""} น.</span>
            <span className="ml-auto text-xs">{r.no <= lastRound ? "✓ ออกคู่แล้ว" : r.no === now ? "← รอบถัดไป" : ""}</span>
          </li>
        ))}
        {d.ceremony_at && (
          <li className="flex items-center gap-2 rounded-lg bg-[#fdecec] px-3 py-1.5 text-sm font-semibold text-[#a2283f]">
            <span aria-hidden="true">🏆</span>พิธีมอบรางวัล<span className="gt-num ml-auto">{d.ceremony_at} น.</span>
          </li>
        )}
      </ol>
    </details>
  );
}
