"use client";

import { divisionLabel } from "@/lib/division-display";
import { baht, divisionFit, divisionRange } from "@/lib/register-form.mjs";
import { DivisionPrizes, type PrizeDivision } from "@/components/EventPrizes";
import { Ico, Note, Section } from "./parts";

export type Div = { id: string; name: string; fee: number | null; seats: number | null };
const plain = (name: string) => divisionLabel(name).replace(/^รุ่น\s*/, "").replace(/(\d)\s*-\s*(\d)/, "$1–$2").replace(/(\d)x(\d)/i, "$1×$2");
export const divisionTitle = (name: string) => `รุ่น ${plain(name)}`;

/** รุ่นแข่งขัน: one big button per division (parents often tapped the wrong line of the old drop-down list). */
export default function DivisionPicker({ divisions, value, onChange, rank, seatsLeft, prizes, invalid, pair, both, onBoth, discount }: {
  /** The other friendship division when a friendship division is chosen. */
  pair: Div | null; both: boolean; onBoth: (v: boolean) => void; discount: number;
  divisions: Div[]; value: string; onChange: (id: string) => void; rank: string; seatsLeft: Record<string, number> | null; prizes?: PrizeDivision; invalid: boolean;
}) {
  const friendly = (d: Div) => divisionRange(d.name)?.kind === "friendship";
  const groups = [{ title: "รุ่นตามระดับฝีมือ", list: divisions.filter((d) => !friendly(d)) }, { title: "รุ่นเฟรนชิพ", list: divisions.filter(friendly) }].filter((g) => g.list.length);
  const div = divisions.find((d) => d.id === value) ?? null;
  const out = div && rank && divisionFit(div.name, rank) === "out";
  return (
    <Section icon="trophy" title="เลือกรุ่นแข่งขัน" aside="แตะ 1 รุ่น">
      <div role="radiogroup" aria-label="รุ่นแข่งขัน" aria-invalid={invalid} className={`space-y-4 ${invalid ? "rounded-2xl outline outline-2 outline-offset-4 outline-[var(--gt-bad)]" : ""}`}>
        {groups.map((g) => (
          <div key={g.title} className="space-y-2">
            <p className="font-semibold">{g.title}</p>
            {g.list.map((d) => {
              const on = d.id === value, left = seatsLeft?.[d.id], fits = Boolean(rank) && divisionFit(d.name, rank) === "fit";
              return (
                <label key={d.id} className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2.5 focus-within:ring-4 focus-within:ring-[var(--gt-cta)]/30 ${on ? "border-[var(--gt-cta)] bg-[var(--gt-cta)] text-white shadow-lg" : "border-[var(--gt-line)] bg-[var(--gt-surface)]"}`}>
                  <input type="radio" name="division" value={d.id} checked={on} onChange={() => onChange(d.id)} className="sr-only" />
                  <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 ${on ? "border-white bg-white text-[var(--gt-cta)]" : "border-[var(--gt-muted)]"}`}>{on && <Ico name="check" className="h-6 w-6" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xl font-bold leading-tight">{plain(d.name)}</span>
                    {fits && <span className={`text-sm font-semibold ${on ? "" : "text-[var(--gt-ok)]"}`}>✓ ตรงกับระดับ {rank}</span>}
                  </span>
                  <span className="shrink-0 text-right text-sm">
                    {left !== undefined && <span className={`block font-bold ${on ? "" : left <= 0 ? "text-[var(--gt-warn)]" : "text-[var(--gt-ok)]"}`}>{left <= 0 ? `เต็ม · สำรองที่ ${1 - left}` : `เหลือ ${left} ที่`}</span>}
                    {d.fee !== null && <span className={`block ${on ? "" : "text-[var(--gt-muted)]"}`}>{d.fee > 0 ? baht(d.fee) : "ไม่มีค่าสมัคร"}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        ))}
      </div>
      <div role="status" className={`rounded-2xl border-2 p-3 text-center ${div ? "border-[var(--gt-cta)] bg-[var(--gt-cta-soft)]" : "border-dashed border-[var(--gt-line)]"}`}>
        <p className="text-sm">รุ่นที่คุณเลือก</p>
        <p className={`text-2xl font-bold ${div ? "text-[var(--gt-cta)]" : "text-[var(--gt-muted)]"}`}>{div ? divisionTitle(div.name) : "ยังไม่ได้เลือก"}{div && pair && both && <><br />{divisionTitle(pair.name)}</>}</p>
      </div>
      {div && pair && (
        <label className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-[3px] px-3 py-3 focus-within:ring-4 focus-within:ring-[var(--gt-cta)]/30 ${both ? "border-[var(--gt-ok)] bg-[var(--gt-win-bg)] text-[var(--gt-win-ink)]" : "border-[#d5a42c] bg-[#fffaf0] text-[#0b1f45]"}`}>
          <input type="checkbox" name="both" checked={both} onChange={(e) => onBoth(e.target.checked)} className="sr-only" />
          <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 ${both ? "border-[var(--gt-ok)] bg-[var(--gt-ok)] text-white" : "border-[#b88718] bg-white"}`}>{both && <Ico name="check" className="h-6 w-6" />}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold leading-snug">สมัคร{divisionTitle(pair.name)} ด้วย</span>
            <span className="block text-sm">สมัครครั้งเดียว โอนครั้งเดียว{seatsLeft?.[pair.id] !== undefined && ` · ${seatsLeft[pair.id] <= 0 ? `เต็ม สำรองที่ ${1 - seatsLeft[pair.id]}` : `เหลือ ${seatsLeft[pair.id]} ที่`}`}</span>
          </span>
          {discount > 0 && <span className="shrink-0 rounded-full bg-[#c62828] px-3 py-1 text-sm font-bold text-white">ลด {baht(discount)}</span>}
        </label>
      )}
      {div && prizes && (
        <div className="rounded-2xl border border-[var(--gt-line)] p-3">
          <p className="font-bold">รางวัล{divisionTitle(div.name)}</p>
          <DivisionPrizes division={prizes} />
        </div>
      )}
      {out && (
        <div role="alert" className="rounded-2xl border-2 border-[var(--gt-warn)] bg-[var(--gt-warn-soft)] p-3">
          <p className="font-bold text-[var(--gt-warn)]">ตรวจอีกครั้ง รุ่นนี้ไม่ตรงกับระดับ</p>
          <ul className="mt-1 list-disc space-y-1 pl-5"><li>ระดับของนักกีฬา: <b>{rank}</b></li><li>รุ่นที่เลือก: <b>{divisionTitle(div.name)}</b></li><li>ส่งได้ แต่ผู้จัดจะตรวจก่อนอนุมัติ</li></ul>
        </div>
      )}
      <Note>ไม่แน่ใจว่าควรลงรุ่นไหน? <a href="/kyu-check" target="_blank" className="font-semibold underline">เช็ครุ่นที่ควรแข่ง</a></Note>
    </Section>
  );
}
