"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import AthleteAvatar from "@/components/AthleteAvatar";
import { thaiDate } from "@/lib/division-display";

/** gt_public_win_stats_v1: every player of the year once; the page ranks and filters here, so switching is instant. */
type EventEntry = [number, number, number, number, string]; // [event index, wins, losses, byes, division]
type Player = [string, string, string | null, string | null, "dan" | "kyu", number | null, number, number, number, number, number, EventEntry[]];
export type WinStats = { year: number | null; from: string | null; to: string | null; games: number;
  events: { id: string; title: string; date: string | null; year: number | null }[]; players: Player[] };

/** Points per GO ID: GAT POINT (association) for dan, published RATING POINT for kyu. null = could not be read. */
export type Scores = { dan: Record<string, number>; kyu: Record<string, number> } | null;

/** At least this many games this year to get a rank number. */
export const MIN_GAMES = 5;
const PAGE = 50;

const n = (v: number) => v.toLocaleString("th-TH");
const pctText = (w: number, l: number) => (w + l ? `${Math.round((w / (w + l)) * 1000) / 10}%` : "–");
const shortDate = (iso: string | null, year: number | null) => (iso ? thaiDate(iso, "short") : year ? `ปี ${year + 543}` : "ไม่ทราบวันที่");
const eventHref = (id: string) => (id.startsWith("web:") ? `/tournaments/${id.slice(4)}` : `/results/history/${id}`);
const scoreText = (v: number) => v.toLocaleString("th-TH", { maximumFractionDigits: 2 });
const SCORE_NAME = { dan: "GAT POINT", kyu: "RATING POINT" } as const;
const unit = (g: "dan" | "kyu") => (g === "dan" ? "ดั้ง" : "คิว");

export default function StatsBoard({ data, scores }: { data: WinStats; scores: Scores }) {
  const [grp, setGrp] = useState<"dan" | "kyu">("dan");
  const [level, setLevel] = useState<number>(-1); // -1 all, 0 unknown
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of data.players) {
      c.set(`${p[4]}:-1`, (c.get(`${p[4]}:-1`) ?? 0) + 1);
      c.set(`${p[4]}:${p[5] ?? 0}`, (c.get(`${p[4]}:${p[5] ?? 0}`) ?? 0) + 1);
    }
    return c;
  }, [data.players]);
  const levels = useMemo(() => {
    const s = new Set<number>();
    for (const p of data.players) if (p[4] === grp) s.add(p[5] ?? 0);
    return [-1, ...[...s].filter((x) => x > 0).sort((a, b) => a - b), ...(s.has(0) ? [0] : [])];
  }, [data.players, grp]);

  // ranked by points, never by win %: one event with 4 wins must not beat a whole season.
  // Order: points with enough games (rank number) → points but few games → no points yet.
  const rows = useMemo(() => {
    const score = (p: Player) => scores?.[grp][p[0]] ?? null;
    const list = data.players.filter((p) => p[4] === grp && (level === -1 || (p[5] ?? 0) === level))
      .map((p) => { const sc = score(p); return { p, score: sc, group: sc === null ? 2 : p[6] + p[7] >= MIN_GAMES ? 0 : 1 }; });
    list.sort((a, b) => a.group - b.group || (b.score ?? 0) - (a.score ?? 0) || b.p[6] - a.p[6] || a.p[7] - b.p[7] || a.p[1].localeCompare(b.p[1], "th"));
    return list.map((r) => ({ ...r, pos: r.group === 0 ? list.findIndex((x) => x.score === r.score) + 1 : null })); // equal points = same rank
  }, [data.players, grp, level, scores]);

  const pick = (g: "dan" | "kyu", lv = -1) => { setGrp(g); setLevel(lv); setShown(PAGE); setOpen(null); };
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 text-sm font-bold transition-colors ${on ? "border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] text-[var(--gt-brand)]" : "border-[var(--gt-line)] bg-[var(--gt-surface)]"}`;
  const range = data.from && data.to ? `${thaiDate(data.from, "short")} – ${thaiDate(data.to, "short")}` : "";

  return (
    <div className="mx-auto max-w-3xl">
      <ul className="grid grid-cols-3 gap-2">
        {[["รายการแข่งขัน", data.events.length], ["เกมที่มีผล", data.games], ["นักกีฬา", data.players.length]].map(([l, v]) => (
          <li key={l as string} className="gt-card p-3 text-center"><span className="gt-num block text-2xl font-bold">{n(Number(v))}</span><span className="text-sm text-[var(--gt-muted)]">{l}</span></li>
        ))}
      </ul>

      <div role="tablist" className="gt-tabs mt-4 grid grid-cols-2 gap-2 rounded-2xl border-2 border-[var(--gt-gold)] bg-[var(--gt-surface)] p-1.5">
        {(["dan", "kyu"] as const).map((g) => (
          <button key={g} type="button" role="tab" aria-selected={grp === g} onClick={() => pick(g)}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl font-bold ${grp === g ? "bg-[var(--gt-gold-soft)]" : ""}`}>
            {unit(g)} <span className="text-sm font-normal text-[var(--gt-muted)]">{n(counts.get(`${g}:-1`) ?? 0)} คน</span>
          </button>
        ))}
      </div>

      <nav className="mt-3 flex flex-wrap gap-2" aria-label="เลือกระดับ">
        {levels.map((lv) => (
          <button key={lv} type="button" aria-pressed={lv === level} onClick={() => pick(grp, lv)} className={chip(lv === level)}>
            {lv === -1 ? "ทั้งหมด" : lv === 0 ? "ไม่ทราบระดับ" : `${lv} ${unit(grp)}`}
            <span className="font-normal text-[var(--gt-muted)]">{n(counts.get(`${grp}:${lv}`) ?? 0)}</span>
          </button>
        ))}
      </nav>

      {!scores && <p role="alert" className="gt-card mt-3 p-3 text-sm">ยังโหลดคะแนนไม่ได้ กรุณาลองใหม่อีกครั้ง</p>}
      <p className="mt-3 text-sm text-[var(--gt-muted)]">
        เรียงตามคะแนน <b className="text-[var(--gt-text)]">{SCORE_NAME[grp]}</b>{grp === "dan" ? " ของสมาคม" : <> · <Link href="/elo-rating" className="font-semibold text-[var(--gt-cta)] underline">วิธีคิดคะแนน</Link></>} · แข่งครบ {MIN_GAMES} เกมจึงมีเลขอันดับ · แตะชื่อเพื่อดูที่มา
      </p>

      {rows.length ? (
        <ol className="gt-card mt-2 divide-y divide-[var(--gt-line)] overflow-hidden">
          {rows.slice(0, shown).map(({ p, pos, score, group }, i) => {
            const [goId, name, athleteId, photo, g, lv, w, l, ww, wl, b, list] = p;
            const isOpen = open === goId;
            const extra = [ww ? `ชนะผ่าน ${ww}` : "", wl ? `แพ้ผ่าน ${wl}` : "", b ? `บาย ${b}` : ""].filter(Boolean).join(" · ");
            return (
              <li key={goId}>
                {group > 0 && rows[i - 1]?.group !== group && <p className="bg-[var(--gt-surface-2)] px-3 py-2 text-sm font-semibold text-[var(--gt-muted)]">{group === 1 ? `แข่งไม่ถึง ${MIN_GAMES} เกม · มีคะแนนแล้ว ยังไม่มีเลขอันดับ` : "ยังไม่มีคะแนน"}</p>}
                <div role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : goId)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(isOpen ? null : goId); } }}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-[var(--gt-cta-soft)]">
                  <span className={`gt-num w-8 shrink-0 whitespace-nowrap text-center font-bold ${pos !== null && pos > 99 ? "text-base" : "text-lg"}`}>{pos ?? "–"}</span>
                  <AthleteAvatar src={photo} name={name} zoom className="h-11 w-11" />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-semibold leading-snug">{name}</span>
                    <span className="block text-xs text-[var(--gt-muted)]">{lv ? `${lv} ${unit(g)} · ` : ""}{n(list.length)} รายการ <span className="text-[var(--gt-cta)]">· {isOpen ? "ซ่อน ▴" : "ดูที่มา ▾"}</span></span>
                    <span className="gt-num block text-xs text-[var(--gt-muted)]">ชนะ {n(w)} แพ้ {n(l)} · {pctText(w, l)}</span>
                  </span>
                  <span className="gt-num shrink-0 text-right">
                    {score === null ? <span className="block text-sm text-[var(--gt-muted)]">ยังไม่มีคะแนน</span>
                      : <span className="block text-lg font-bold text-[var(--gt-brand)]"><span className="sr-only">{SCORE_NAME[grp]} </span>{scoreText(score)}</span>}
                  </span>
                </div>
                {isOpen && (
                  <div className="space-y-1.5 bg-[var(--gt-surface-2)] px-3 pb-3 pt-2 text-sm">
                    <p className="text-xs text-[var(--gt-muted)]">{n(w + l)} เกม · ชนะ {n(w)} · แพ้ {n(l)}{extra ? ` · ในจำนวนนี้: ${extra}` : ""}</p>
                    <ul className="space-y-1.5">
                      {list.map(([ei, ew, el, eb, div]) => {
                        const e = data.events[ei];
                        return (
                          <li key={ei} className="flex items-start justify-between gap-3 rounded-lg bg-[var(--gt-surface)] px-3 py-2">
                            <span className="min-w-0">
                              <Link href={eventHref(e.id)} className="block font-semibold hover:underline">{e.title}</Link>
                              <span className="block text-xs text-[var(--gt-muted)]">{shortDate(e.date, e.year)}{div && div !== e.title ? ` · ${div}` : ""}</span>
                            </span>
                            <span className="gt-num shrink-0 text-right text-xs"><b className="text-[var(--gt-ok)]">ชนะ {ew}</b> · แพ้ {el}{eb ? ` · รวมบาย ${eb}` : ""}</span>
                          </li>
                        );
                      })}
                    </ul>
                    {athleteId && <Link href={`/athletes/${athleteId}`} className="inline-block pt-1 font-semibold text-[var(--gt-cta)] underline">ดูโปรไฟล์นักกีฬา</Link>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      ) : <p className="gt-card mt-2 p-6 text-center text-[var(--gt-muted)]">ยังไม่มีผลการแข่งขันในกลุ่มนี้</p>}
      {rows.length > shown && (
        <button type="button" onClick={() => setShown((s) => s + PAGE)} className="gt-outline-btn mt-3 min-h-11 w-full font-semibold">แสดงเพิ่ม ({n(rows.length - shown)} คน)</button>
      )}

      <details className="gt-card mt-4 p-3 text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">ที่มาของสถิติ: {n(data.events.length)} รายการ{range ? ` (${range})` : ""} ▾</summary>
        <ul className="mt-1 space-y-1">
          {data.events.map((e) => (
            <li key={e.id} className="flex justify-between gap-3"><Link href={eventHref(e.id)} className="min-w-0 hover:underline">{e.title}</Link><span className="shrink-0 text-xs text-[var(--gt-muted)]">{shortDate(e.date, e.year)}</span></li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-[var(--gt-muted)]">ชนะ–แพ้ตรงตามวอลล์ลิสต์ (บายและชนะผ่านนับเป็นชนะ) · GAT POINT เป็นคะแนนของสมาคม · RATING POINT เป็นคะแนนของเว็บนี้ ไม่ใช่ Elo ของยุโรป · ระดับดั้งจากทำเนียบดั้งสมาคม ระดับคิวจากทำเนียบนักกีฬา</p>
      </details>
    </div>
  );
}
