"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, staffDb, useAction } from "../../_lib/staff";
import { MEDAL, PLACE, groupLabel } from "@/lib/certificate.mjs";
import { divisionLabel } from "@/lib/division-display";

type Row = { athlete_id: string; name: string; institution: string | null; pos: number | null; wins: number; byes: number; withdrawn: boolean;
  score?: number; sos?: number; sosos?: number;
  kind: "placement" | "medal" | "participation"; medal?: "gold" | "silver" | "bronze" };
type Group = {
  division_id: string; division: string; pool: string | null; scheme: string; fingerprint: string;
  thresholds: { gold: number | null; silver: number | null; bronze: number | null };
  state: { total: number | null; done: number; waiting: number; complete: boolean };
  confirmed_at: string | null; confirmed_by: string | null; changed: boolean; rows: Row[];
};

const awardText = (r: Row) => (r.kind === "placement" && r.pos ? PLACE[r.pos as keyof typeof PLACE] : r.kind === "medal" && r.medal ? MEDAL[r.medal] : "เข้าร่วมการแข่งขัน");
const CHIP: Record<string, string> = {
  gold: "border-[#f0bf55] bg-[#fff1c7] text-[#7a4f00]", silver: "border-[#b9c2cf] bg-[#eef1f5] text-[#4a5566]", bronze: "border-[#cd8a52] bg-[#fbe7d6] text-[#6b3a12]",
  award: "border-[var(--gt-cta)]/40 bg-[var(--gt-cta-soft)] text-[var(--gt-cta)]", none: "border-[var(--gt-line)] bg-[var(--gt-surface-2)] text-[var(--gt-muted)]",
};
const tone = (r: Row) => (r.kind === "medal" ? r.medal! : r.kind === "placement" ? (r.pos === 1 ? "gold" : r.pos === 2 ? "silver" : r.pos === 3 ? "bronze" : "award") : "none");
const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

/** Admin checks every group's final result and confirms it; only confirmed groups get certificates. */
export default function ResultReview({ id, hasParticipationTemplate }: { id: string; hasParticipationTemplate: boolean }) {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await staffDb()!.rpc("gt_staff_certificate_review_v2", { p_tournament: id });
    if (error || !data?.ok) { setErr("โหลดผลไม่สำเร็จ"); setGroups([]); return; }
    setErr(""); setGroups(data.groups as Group[]);
  }, [id]);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  if (!groups) return <p className="text-[var(--gt-muted)]">กำลังโหลดผล…</p>;
  const ok = groups.filter((g) => g.confirmed_at && !g.changed).length;
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--gt-muted)]">ใช้ผลสรุปสุดท้ายที่ยืนยันแล้วเท่านั้น · กลุ่มที่ผลยังไม่ครบหรือยังไม่ยืนยัน นักกีฬาจะเห็น <b>“รอยืนยันผล”</b> (ไม่ออกเป็นใบเข้าร่วม)
        · รุ่นที่แบ่งสาย จัดอันดับแยกสาย A / B</p>
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-full border-2 border-[var(--gt-line)] px-3 py-1 font-semibold">{groups.length} กลุ่ม</span>
        <span className="rounded-full border-2 border-[var(--gt-ok)]/50 bg-[var(--gt-win-bg)] px-3 py-1 font-semibold text-[var(--gt-win-ink)]">ยืนยันแล้ว {ok}</span>
        <span className="rounded-full border-2 border-[var(--gt-warn)]/40 bg-[var(--gt-warn-soft)] px-3 py-1 font-semibold text-[var(--gt-warn)]">รอยืนยันผล {groups.length - ok}</span>
        <button type="button" onClick={() => void load()} className="min-h-9 rounded-full border-2 border-[var(--gt-line)] px-3 text-sm">↻ โหลดผลล่าสุด</button>
      </div>
      {!hasParticipationTemplate && <p className="rounded-xl bg-[var(--gt-warn-soft)] px-3 py-2 text-sm text-[var(--gt-warn)]">ยังไม่ได้อัปโหลดแม่แบบเข้าร่วม · ผู้ไม่ได้รับรางวัลจะใช้แม่แบบรางวัลไปก่อน</p>}
      <ErrorNote text={err} />
      {groups.map((g) => <GroupCard key={`${g.division_id}|${g.pool ?? ""}`} id={id} g={g} hasPart={hasParticipationTemplate} reload={load} />)}
    </div>
  );
}

export function GroupCard({ id, g, hasPart, reload }: { id: string; g: Group; hasPart: boolean; reload: () => Promise<void> }) {
  const action = useAction();
  const [open, setOpen] = useState(g.state.complete && (!g.confirmed_at || g.changed));
  const label = groupLabel(divisionLabel(g.division), g.pool);
  const friendship = g.scheme === "friendship_wins";
  const confirmed = !!g.confirmed_at && !g.changed;
  const winners = g.rows.filter((r) => r.kind !== "participation").length;
  // ties inside the award places must be looked at before confirming
  const ties = friendship ? [] : Object.entries(g.rows.reduce<Record<number, number>>((m, r) => { if (r.pos && r.pos <= 6 && !r.withdrawn) m[r.pos] = (m[r.pos] ?? 0) + 1; return m; }, {}))
    .filter(([, n]) => n > 1).map(([p, n]) => `อันดับ ${p} มี ${n} คน`);
  const num = (v?: number) => (v == null ? "—" : Number(v).toLocaleString("th-TH", { maximumFractionDigits: 1 }));
  const confirm = async (yes: boolean) => {
    if (yes && ties.length && !window.confirm(`คะแนน SOS และ SOSOS เท่ากันทุกค่า (${ties.join(", ")}) ทุกคนในอันดับนั้นจะได้รางวัลเดียวกัน · ยืนยันผล ${label}?`)) return;
    if (!yes && !window.confirm(`ยกเลิกการยืนยัน ${label}? นักกีฬากลุ่มนี้จะกลับเป็น “รอยืนยันผล”`)) return;
    const res = await action.run<{ ok: boolean; error?: string }>(() => staffDb()!.rpc("gt_staff_certificate_confirm_v2", { p_tournament: id, p_division: g.division_id, p_pool: g.pool, p_confirm: yes, p_fingerprint: g.fingerprint }));
    if (!res) return;
    if (!res.data?.ok) {
      action.setError(res.data?.error === "INCOMPLETE" ? "ผลยังไม่ครบ ยืนยันไม่ได้" : res.data?.error === "CHANGED" ? "ผลเพิ่งเปลี่ยน กรุณาตรวจตารางใหม่แล้วยืนยันอีกครั้ง" : "บันทึกไม่สำเร็จ");
      await reload(); return;
    }
    await reload();
  };

  const status = !g.state.complete
    ? { cls: "border-[var(--gt-warn)]/40 bg-[var(--gt-warn-soft)] text-[var(--gt-warn)]", text: `รอยืนยันผล · ลงผล ${g.state.done}/${g.state.total ?? "?"} รอบ${g.state.waiting ? ` · รอผล ${g.state.waiting} โต๊ะ` : ""}` }
    : g.changed ? { cls: "border-[var(--gt-bad)]/50 bg-[#fff1f1] text-[var(--gt-bad)]", text: "ผลเปลี่ยนหลังยืนยัน · ต้องตรวจและยืนยันใหม่" }
    : confirmed ? { cls: "border-[var(--gt-ok)]/50 bg-[var(--gt-win-bg)] text-[var(--gt-win-ink)]", text: `ยืนยันแล้ว ${when(g.confirmed_at!)}${g.confirmed_by ? ` · ${g.confirmed_by}` : ""}` }
    : { cls: "border-[var(--gt-cta)]/40 bg-[var(--gt-cta-soft)] text-[var(--gt-cta)]", text: "ผลครบแล้ว · รอแอดมินตรวจและยืนยัน" };
  const award = (r: Row) => (g.state.complete ? awardText(r) : "รอยืนยันผล");
  const tpl = (r: Row) => (!g.state.complete ? "—" : r.kind === "participation" ? (hasPart ? "เข้าร่วม" : "รางวัล (ยังไม่มีแม่แบบเข้าร่วม)") : "ได้รับรางวัล");
  const wins = (r: Row) => `${r.wins + r.byes}`; // a bye counts as a win (shown as one number)

  return (
    <article className="overflow-hidden rounded-2xl border-2 border-[var(--gt-line)]">
      <div className="space-y-2 bg-[var(--gt-surface-2)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">{label}</h3>
          <span className="text-sm text-[var(--gt-muted)]">{g.rows.length} คน{g.state.complete ? ` · ได้รับรางวัล ${winners}` : ""}</span>
        </div>
        <p className="text-xs text-[var(--gt-muted)]">{friendship
          ? `เหรียญตามจำนวนกระดานที่ชนะ: ทอง ≥ ${g.thresholds.gold ?? 4} · เงิน ${g.thresholds.silver ?? 3} · ทองแดง ${g.thresholds.bronze ?? 2} · 0–${(g.thresholds.bronze ?? 2) - 1} = เข้าร่วม`
          : "อันดับเรียงตามคะแนน → SOS → SOSOS · อันดับ 1–6 ได้รับรางวัล · อันดับ 7 ขึ้นไป = เข้าร่วม"}</p>
        <span className={`inline-flex min-h-8 items-center rounded-full border-2 px-3 text-sm font-semibold ${status.cls}`}>{status.text}</span>
        {g.state.complete && ties.length > 0 && <p className="rounded-xl bg-[var(--gt-warn-soft)] px-3 py-1.5 text-sm text-[var(--gt-warn)]">⚠ คะแนน SOS และ SOSOS เท่ากันทุกค่า: {ties.join(" · ")} — ได้รางวัลเดียวกัน ตรวจก่อนยืนยัน</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="gt-outline-btn min-h-11 px-4 text-sm">{open ? "ซ่อนตาราง" : "ดูตาราง"}</button>
          {g.state.complete && !confirmed && <button type="button" disabled={action.busy} onClick={() => void confirm(true)} className="min-h-11 rounded-xl bg-green-700 px-4 font-semibold text-white disabled:opacity-60">✓ ยืนยันผลกลุ่มนี้</button>}
          {g.confirmed_at && <button type="button" disabled={action.busy} onClick={() => void confirm(false)} className="min-h-11 rounded-xl border-2 border-[var(--gt-bad)]/50 px-4 text-sm text-[var(--gt-bad)] disabled:opacity-60">ยกเลิกการยืนยัน</button>}
        </div>
        <ErrorNote text={action.error} />
      </div>
      {open && <>
        {/* desktop table */}
        <table className="hidden w-full border-collapse text-sm sm:table">
          <thead><tr className="border-b-2 border-[var(--gt-line)] text-left">
            <th className="px-3 py-2">ชื่อ–นามสกุล</th><th className="px-2">รุ่น</th><th className="px-2">สาย</th><th className="px-2 text-center">อันดับ</th>
            <th className="px-2 text-center">จำนวนชนะ</th>{!friendship && <th className="px-2 text-center">คะแนน · SOS · SOSOS</th>}<th className="px-2">รางวัล</th><th className="px-3">แม่แบบ</th></tr></thead>
          <tbody>{g.rows.map((r) => (
            <tr key={r.athlete_id} className="border-b border-[var(--gt-line)]">
              <td className="px-3 py-2"><b>{r.name}</b>{r.institution && <span className="block text-xs text-[var(--gt-muted)]">{r.institution}</span>}</td>
              <td className="px-2">{divisionLabel(g.division)}</td><td className="px-2">{g.pool ?? "—"}</td>
              <td className="px-2 text-center tabular-nums">{r.withdrawn ? "ถอนตัว" : r.pos ?? "—"}</td>
              <td className="px-2 text-center tabular-nums">{wins(r)}</td>
              {!friendship && <td className="px-2 text-center tabular-nums text-[var(--gt-muted)]">{num(r.score)} · {num(r.sos)} · {num(r.sosos)}</td>}
              <td className="px-2"><span className={`inline-block rounded-full border px-2.5 py-0.5 font-semibold ${g.state.complete ? CHIP[tone(r)] : CHIP.none}`}>{award(r)}</span></td>
              <td className="px-3 text-[var(--gt-muted)]">{tpl(r)}</td>
            </tr>))}</tbody>
        </table>
        {/* phone: one card per athlete, no sideways scrolling */}
        <ul className="divide-y divide-[var(--gt-line)] sm:hidden">{g.rows.map((r) => (
          <li key={r.athlete_id} className="space-y-1 p-3 text-sm">
            <div className="flex items-start justify-between gap-2"><b className="min-w-0 break-words">{r.name}</b>
              <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${g.state.complete ? CHIP[tone(r)] : CHIP.none}`}>{award(r)}</span></div>
            <p className="text-[var(--gt-muted)]">{groupLabel(divisionLabel(g.division), g.pool)} · อันดับ {r.withdrawn ? "ถอนตัว" : r.pos ?? "—"} · ชนะ {wins(r)}{!friendship && ` · SOS ${num(r.sos)} · SOSOS ${num(r.sosos)}`} · แม่แบบ{tpl(r)}</p>
          </li>))}</ul>
      </>}
    </article>
  );
}
