"use client";

import { useMemo, useState } from "react";
import { assignPools, poolSizes } from "@/lib/pool-assignment.mjs";
import { ErrorNote, staffDb, useAction } from "../staff";
import { isWithdrawn, nameOf, poolKey, schoolOf, type DivisionData } from "./types";
import CompetitionPanel from "@/components/CompetitionPanel";
import { useTestEvent } from "../useTestEvent";
import PhotoCards from "@/components/PhotoCards";
import { shortRank } from "../../../tournaments/[id]/_ui/CrossTable";
import { divisionLabel } from "@/lib/division-display";
import OnsiteEdit from "./OnsiteEdit";

const LABELS = ["A", "B", "C", "D"];

export default function PoolsPanel({ data, reload }: { data: DivisionData; reload: () => Promise<void> }) {
  const { matches, byes, division } = data;
  const test = useTestEvent(division.tournament_id);
  const regs = useMemo(() => data.regs.filter((r) => !isWithdrawn(r)), [data.regs]);
  const locked = matches.length > 0 || byes.length > 0;
  const playedIds = useMemo(() => new Set([...matches.filter((m) => m.state !== "void").flatMap((m) => [m.black_athlete_id, m.white_athlete_id]), ...byes.map((b) => b.athlete_id)]), [matches, byes]);
  const withdrawnRegs = data.regs.filter(isWithdrawn);
  const saved = useMemo(() => new Map(regs.map((r) => [r.athlete_id, poolKey(r.pool_label)])), [regs]);
  const savedPools = [...new Set(saved.values())].filter(Boolean).length;

  const [count, setCount] = useState(savedPools || (regs.length > 16 ? 2 : 1));
  const [draft, setDraft] = useState<Map<string, string> | null>(null);
  const action = useAction();
  const view = draft ?? saved;
  const unassigned = savedPools > 0 ? regs.filter((r) => !saved.get(r.athlete_id)).length : 0;

  const draw = () => {
    if (count === 1) { setDraft(new Map(regs.map((r) => [r.athlete_id, ""]))); return; }
    const m = assignPools(regs.map((r) => ({ id: r.athlete_id, institution: schoolOf(r) })), { pools: LABELS.slice(0, count), seed: `${division.id}-${Date.now()}` });
    setDraft(new Map([...m].map(([k, v]) => [k, v as string])));
  };

  const save = async () => {
    if (!draft) return;
    const ok = await action.run(() => staffDb()!.rpc("gt_staff_set_pools_v1", {
      p_division: division.id,
      p_assignments: [...draft].map(([athlete_id, pool]) => ({ athlete_id, pool })),
    }));
    if (ok) { setDraft(null); await reload(); }
  };

  const groups = useMemo(() => {
    const g = new Map<string, typeof regs>();
    for (const r of regs) { const p = view.get(r.athlete_id) ?? ""; if (!g.has(p)) g.set(p, []); g.get(p)!.push(r); }
    return [...g].sort(([a], [b]) => (a || "~").localeCompare(b || "~"));
  }, [regs, view]);

  return (
    <div className="space-y-4">
      <div className="gt-card space-y-3 p-4">
        <p className="text-sm">ผู้เล่น <strong className="gt-num">{regs.length}</strong> คน · สุ่มสายโดยแยกคนสถาบันเดียวกันให้อยู่คนละสายเท่าที่ทำได้ · แบ่งจำนวนคนเท่ากัน ถ้าเศษให้สาย A ก่อน · สายที่มีคนคี่จะมีบาย</p>
        {!locked && count > 1 && <p className="text-sm font-semibold">{poolSizes(regs.length, count).map((n, i) => `สาย ${LABELS[i]} ${n} คน (${Math.floor(n / 2)} คู่${n % 2 ? " + บาย" : ""})`).join(" · ")}</p>}
        {locked ? (
          <p className="rounded-xl bg-[var(--gt-surface-2)] px-4 py-2 text-sm">ออกคู่ไปแล้ว สายถูกล็อก (ถ้าจำเป็นต้องเปลี่ยน ให้ยกเลิกรอบที่ 1 ก่อน)</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">จำนวนสาย</span>
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" onClick={() => { setCount(n); setDraft(null); }} aria-pressed={count === n}
                  className={`min-h-11 min-w-11 rounded-xl border px-3 ${count === n ? "border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] font-bold" : "border-[var(--gt-line)]"}`}>
                  {n === 1 ? "ไม่แบ่ง" : n}
                </button>
              ))}
            </div>
            {unassigned > 0 && !draft && <p className="text-sm text-[var(--gt-warn)]">มีผู้เล่นใหม่ {unassigned} คนที่ยังไม่มีสาย กรุณาสุ่มสายใหม่แล้วบันทึก</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={draw} className="gt-outline-btn min-h-12 px-4">{draft ? "สุ่มใหม่" : count === 1 ? "จัดเป็นกลุ่มเดียว" : "สุ่มสาย"}</button>
              {draft && <button type="button" onClick={save} disabled={action.busy} className="gt-gold-btn min-h-12 px-5 disabled:opacity-60">{action.busy ? "กำลังบันทึก…" : "บันทึกสายนี้"}</button>}
              {draft && <button type="button" onClick={() => setDraft(null)} className="min-h-12 px-3 text-sm text-[var(--gt-muted)] underline">ยกเลิก</button>}
            </div>
            {draft && <p className="text-sm text-[var(--gt-warn)]">ยังไม่ได้บันทึก — ตรวจดูแล้วกด “บันทึกสายนี้”</p>}
          </>
        )}
        <ErrorNote text={action.error} />
      </div>

      <div className={`grid gap-3 ${groups.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {groups.map(([pool, list]) => (
          <section key={pool || "none"} className="gt-card p-4">
            <h3 className="mb-2 font-bold">{pool ? `สาย ${pool}` : savedPools && !draft ? "ยังไม่มีสาย" : "ทั้งรุ่น"} <span className="font-normal text-[var(--gt-muted)]">({list.length} คน)</span></h3>
            <ol className="space-y-1 text-sm">
              {list.map((r, i) => (
                <li key={r.athlete_id} className="flex flex-wrap items-center gap-2"><span className="gt-num w-6 shrink-0 text-right text-[var(--gt-muted)]">{i + 1}.</span>
                  <span className="min-w-0 flex-1"><span className="font-medium">{nameOf(r)}</span> <span className="text-[var(--gt-muted)]">{[schoolOf(r), r.competition_rank_reference || r.gt_athletes?.current_rank].filter(Boolean).join(" · ")}</span></span>
                  <OnsiteEdit data={data} reg={r} played={playedIds.has(r.athlete_id)} reload={reload} />
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      {withdrawnRegs.length > 0 && (
        <section className="gt-card space-y-2 p-4">
          <h3 className="font-bold">ถอนตัวแล้ว ({withdrawnRegs.length} คน)</h3>
          <ul className="space-y-2 text-sm">
            {withdrawnRegs.map((r) => (
              <li key={r.athlete_id} className="flex items-center gap-3">
                <span className="min-w-0 flex-1"><strong>{nameOf(r)}</strong> <span className="text-[var(--gt-muted)]">{schoolOf(r)}</span></span>
                <button type="button" disabled={action.busy} onClick={async () => {
                  const ok = await action.run(() => staffDb()!.rpc("gt_staff_set_withdrawn_v1", { p_division: division.id, p_athlete: r.athlete_id, p_withdrawn: false }));
                  if (ok) await reload();
                }} className="gt-outline-btn min-h-11 px-3 text-sm disabled:opacity-50">คืนชื่อ</button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-[var(--gt-muted)]">คืนชื่อแล้วจะได้เข้าคู่ตั้งแต่รอบถัดไป</p>
        </section>
      )}
      {regs.length > 0 && (
        <details className="gt-card p-3">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-[var(--gt-cta)]">▣ การ์ดรูปรายชื่อ ({regs.length} คน) · ดูเต็มหน้า · PNG · PDF</summary>
          <CompetitionPanel test={test} title={`รายชื่อนักกีฬา ${divisionLabel(division.name)} (${regs.length} คน)`} context={`GO TOURNAMENT · รายชื่อนักกีฬา ${divisionLabel(division.name)}`}>
            <PhotoCards mode="roster" items={regs.map((r, i) => ({ key: r.athlete_id, no: i + 1, name: nameOf(r), institution: schoolOf(r),
              photo: r.gt_athletes?.avatar_url ?? null,
              rank: shortRank(r.competition_rank_reference)?.replace(/d$/, " Dan").replace(/k$/, " Kyu") ?? null }))} />
          </CompetitionPanel>
        </details>
      )}
    </div>
  );
}
