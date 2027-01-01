import { PLACE, prizeItemText } from "@/lib/certificate.mjs";
import { divisionLabel } from "@/lib/division-display";

/** From gt_public_prizes_v1 (the organiser's prize rules). */
export type PrizeDivision = { id: string; name: string; friendship: boolean; groups: { pool: string | null; places: { place: number; cash: number; item: string }[] }[] };
export type PrizeBoard = { divisions: PrizeDivision[] } | null;

const MEDALS = [["ชนะ 4 กระดานขึ้นไป", "🥇 เหรียญทอง"], ["ชนะ 3 กระดาน", "🥈 เหรียญเงิน"], ["ชนะ 2 กระดาน", "🥉 เหรียญทองแดง"], ["ชนะ 0–1 กระดาน", "ใบประกาศเข้าร่วม"]];
export const hasPrizes = (d: PrizeDivision | undefined) => Boolean(d && (d.friendship || d.groups.some((g) => g.places.length)));

/** รางวัลของ 1 รุ่น: what each place gets, before anyone has won it. */
export function DivisionPrizes({ division }: { division: PrizeDivision }) {
  const line = "flex items-center justify-between gap-3 border-b border-[var(--gt-line)] py-2 last:border-0";
  if (division.friendship) return (
    <div>
      <ul>{MEDALS.map(([a, b]) => <li key={a} className={line}><span>{a}</span><b className="text-right">{b}</b></li>)}</ul>
      <p className="mt-2 text-sm text-[var(--gt-muted)]">ผู้ได้เหรียญได้ใบประกาศด้วย · รุ่นนี้ไม่มีเงินรางวัล</p>
    </div>
  );
  const places = division.groups.find((g) => g.places.length)?.places ?? [];
  return (
    <div>
      <ul>{places.map((p) => (
        <li key={p.place} className={line}>
          <span className="min-w-0"><b className="block">ที่ {p.place}{(PLACE as Record<number, string>)[p.place] ? ` · ${(PLACE as Record<number, string>)[p.place]}` : ""}</b><span className="text-sm text-[var(--gt-muted)]">{[prizeItemText(p.item), "ใบประกาศ"].filter(Boolean).join(" + ")}</span></span>
          {p.cash > 0 && <b className="gt-num shrink-0 text-lg text-[var(--gt-cta)]">{p.cash.toLocaleString("th-TH")} บาท</b>}
        </li>
      ))}</ul>
    </div>
  );
}

/** รางวัลทุกรุ่น: one line per division, tap to open. */
export function AllPrizes({ divisions }: { divisions: PrizeDivision[] }) {
  return (
    <div className="space-y-2">
      {divisions.filter(hasPrizes).map((d) => {
        const top = d.friendship ? 0 : Math.max(0, ...d.groups.flatMap((g) => g.places.map((p) => p.cash)));
        return (
          <details key={d.id} className="rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)]">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3"><b className="min-w-0 flex-1">{divisionLabel(d.name)}</b><span className="shrink-0 text-sm text-[var(--gt-muted)]">{top ? `ที่ 1 ได้ ${top.toLocaleString("th-TH")} บาท` : "เหรียญรางวัล"}</span><span aria-hidden="true">▾</span></summary>
            <div className="px-3 pb-3"><DivisionPrizes division={d} /></div>
          </details>
        );
      })}
    </div>
  );
}
