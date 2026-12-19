"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import AthleteAvatar from "@/components/AthleteAvatar";
import CompetitionPanel from "@/components/CompetitionPanel";
import DanExaminers from "@/components/DanExaminers";
import { Pager, type Announcement, type Board } from "./DanBoard";

const PER = 30;
const norm = (s: string) => s.replace(/[\s\u200b-\u200d\ufeff,]+/g, "").toLowerCase();
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("th-TH", { ...o, timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
const day = (iso: string) => fmt(iso, { day: "numeric", month: "short", year: "2-digit" });
const monthName = (ym: string) => fmt(`${ym}-01`, { month: "long", year: "numeric" });
const id = (a: Announcement) => `${a.dan ?? a.name}`;

/** Newly announced dans: three cards per row on phones, examiners open full width under the row (same panel as the home page). */
export default function NewDanBoard({ board }: { board: Board }) {
  const all = board.announcements;
  const [q, setQ] = useState(useSearchParams()?.get("q") ?? "");
  const [month, setMonth] = useState("all");
  const [view, setView] = useState<"cards" | "list">("cards");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(true);
  const panel = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 959px)");
    const sync = () => setNarrow(media.matches);
    sync(); media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => { if (open) panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [open]);

  const months = useMemo(() => {
    const n = new Map<string, number>();
    for (const a of all) n.set(a.announced_on.slice(0, 7), (n.get(a.announced_on.slice(0, 7)) ?? 0) + 1);
    return [...n].sort((a, b) => b[0].localeCompare(a[0]));
  }, [all]);
  const k = norm(q);
  const found = all.filter((a) => (month === "all" || a.announced_on.startsWith(month)) && (!k || norm(a.name).includes(k) || String(a.dan) === k));
  const pages = Math.max(1, Math.ceil(found.length / PER));
  const cur = Math.min(page, pages);
  const shown = found.slice((cur - 1) * PER, cur * PER);
  const cols = view === "list" ? 1 : narrow ? 3 : 6;
  const openAt = shown.findIndex((a) => id(a) === open);
  const panelAfter = openAt < 0 ? -1 : Math.min(shown.length - 1, Math.floor(openAt / cols) * cols + cols - 1);
  const opened = shown[openAt];
  const reset = () => { setPage(1); setOpen(null); };
  const go = (p: number) => { setPage(p); setOpen(null); document.getElementById("new-dan-results")?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  return (
    <div className="dan-board compact-rank elo-board">
      <div className="gt-directory-tools gt-dan-tools">
        <label className="gt-directory-search relative block">
          <span className="sr-only">ค้นหาชื่อหรือเลขดั้ง</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--gt-muted)]" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} placeholder="ค้นหาชื่อ หรือเลขดั้ง…"
            className="block min-h-12 w-full rounded-full border border-[var(--gt-dash-panel-line)] bg-[var(--gt-dash-panel)] pl-12 pr-4 text-base outline-none focus:border-[var(--gt-cta)] focus:ring-2 focus:ring-[var(--gt-cta)]/25" />
        </label>
        <label className="elo-level">
          <span className="sr-only">เดือนที่ประกาศ</span>
          <select value={month} onChange={(e) => { setMonth(e.target.value); reset(); }}>
            <option value="all">ทุกเดือน</option>
            {months.map(([m, n]) => <option key={m} value={m}>{monthName(m)} ({n} คน)</option>)}
          </select>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </label>
      </div>

      <CompetitionPanel className="rank-panel" title="ประกาศดั้งใหม่" context={`GO TOURNAMENT · ประกาศดั้งใหม่${month === "all" ? "" : ` · ${monthName(month)}`} · หน้าที่ ${cur}`}>
        <div id="new-dan-results" className="dan-results scroll-mt-20">
          <div className="rank-strip" data-export-ignore="true">
            <div><strong aria-live="polite">สอบผ่าน 1 ดั้ง {found.length} คน</strong>
              <div role="group" aria-label="มุมมอง"><button type="button" aria-pressed={view === "cards"} onClick={() => { setView("cards"); setOpen(null); }}>▦ การ์ด</button><button type="button" aria-pressed={view === "list"} onClick={() => { setView("list"); setOpen(null); }}>☷ ลิสต์</button></div></div>
            <p className="new-dan-source">ข้อมูลจาก <a href={board.source_url} target="_blank" rel="noopener noreferrer">สมาคมกีฬาหมากล้อมฯ</a>{board.synced_at && <> · อัปเดต {day(board.synced_at)}</>}</p>
          </div>

          {!shown.length ? (
            <div className="gt-card mt-2 px-5 py-8 text-center">
              <p className="font-semibold">ไม่พบรายชื่อที่ตรงกับเงื่อนไข</p>
              <button type="button" onClick={() => { setQ(""); setMonth("all"); reset(); }} className="gt-outline-btn mt-3 min-h-11 px-5 text-sm font-semibold">ล้างตัวกรอง</button>
            </div>
          ) : (
            <ul className={view === "cards" ? "new-dans" : "new-dans is-list"} aria-label="รายชื่อดั้งใหม่">
              {shown.map((a, i) => {
                const [first, ...rest] = a.name.split(" ");
                const on = i === openAt;
                return (
                  <Fragment key={id(a)}>
                    <li className={on ? "new-dan is-open" : "new-dan"}>
                      <div className="new-dan-photo"><AthleteAvatar src={a.photo} name={a.name} zoom variant="portrait" /></div>
                      <button type="button" aria-expanded={on} aria-controls={on ? "new-dan-panel" : undefined} onClick={() => setOpen(on ? null : id(a))}>
                        <span className="new-dan-name"><span>{first}</span> <span>{rest.join(" ")}</span></span>
                        <span className="new-dan-no gt-num">{a.dan ? `เลขดั้ง ${a.dan}` : "รอเลขดั้ง"}</span>
                        <span className="new-dan-date">{day(a.announced_on)}</span>
                        {(Number(a.level) > 1 || a.diamond) && <span className={Number(a.level) > 1 ? "new-dan-now" : "new-dan-now only-gem"}>{Number(a.level) > 1 && `ปัจจุบัน ${a.level} ดั้ง`}{a.diamond && <span role="img" aria-label="ดั้งเพชร"> 💎</span>}</span>}
                        {a.examiners.length > 0 && <span className="new-dan-more" data-export-ignore="true">ผู้สอบ <i aria-hidden="true">▾</i></span>}
                      </button>
                    </li>
                    {i === panelAfter && opened && (
                      <li ref={panel} id="new-dan-panel" className="new-dan-panel" style={{ ["--at" as string]: `${((openAt % cols) * 2 + 1) * 50 / cols}%` }}>
                        <DanExaminers name={opened.name} date={day(opened.announced_on)} onClose={() => setOpen(null)}
                          exam={{ dan: opened.dan, level: opened.level, profile: opened.go_id ? `/athletes/history/${opened.go_id}#exam` : null, examiners: opened.examiners }} />
                      </li>
                    )}
                  </Fragment>
                );
              })}
            </ul>
          )}
          {pages > 1 && <Pager page={cur} pages={pages} go={go} />}
        </div>
      </CompetitionPanel>
    </div>
  );
}
