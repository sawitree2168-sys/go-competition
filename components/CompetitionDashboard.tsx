"use client";
import EventNavigation from "./EventNavigation";
/* eslint-disable @next/next/no-img-element -- existing public poster and decorative artwork */
import Link from "next/link";
import { EVENT_BANNERS } from "@/lib/event-banners";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fetchLiveFp } from "@/app/tournaments/[id]/_ui/live";
import { startAdaptivePoll } from "@/lib/adaptive-poll";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import AthletePhotoViewer from "./AthletePhotoViewer";
import MenuIcon from "./MenuIcon";
import LiveMatchStatus, { type LiveStatusData } from "./LiveMatchStatus";
import CompetitionPanel from "./CompetitionPanel";
import { MatchReport, StandingsReport } from "./CompetitionReports";
import RoundReportButtons from "./RoundReport";
import { divisionKey, divisionLabel, thaiDate } from "@/lib/division-display";
import { roundsOf, resultLabel } from "@/lib/competition-day.mjs";
import { boardMode, standingsMode, divisionProgress, latestPairings } from "@/lib/competition-dashboard.mjs";
import type { EventInfo, Division, Match, Bye, Standing, Person, Entrant, Announcement } from "@/app/tournaments/[id]/_ui/data";

export type DashboardDivision = {
  division: Division; matches: Match[]; byes: Bye[]; standings: Standing[]; people: [string, Person][];
  boardAvailable: boolean; standingsAvailable: boolean; fingerprint: string | null; announcements: Announcement[];
};
type Tab = "overview" | "pairings" | "standings" | "entrants" | "announcements";
type Mode = "demo" | "live" | "error";
const MOCK_PEOPLE: Person[] = Array.from({ length: 8 }, (_, i) => ({
  name: `นักกีฬาตัวอย่าง ${String(i + 1).padStart(2, "0")}`, institution: `สถาบันตัวอย่าง ${i % 2 ? "B" : "A"}`, rank: "5 คิว", photo: null,
}));
const MOCK_STANDINGS: Standing[] = MOCK_PEOPLE.map((p, i) => ({
  pos: i + 1, athlete_id: `demo-${i}`, display_name: p.name, institution: p.institution,
  current_rank: p.rank ?? null, wins: i < 2 ? 2 : i < 6 ? 1 : 0, losses: i < 2 ? 0 : i < 6 ? 1 : 2,
  byes: 0, score: i < 2 ? 2 : i < 6 ? 1 : 0, sos: 0, sosos: 0,
}));
const fmt = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);

function ExampleTag() { return <span className="cd-example-tag">ตัวอย่างสำหรับเรียนรู้</span>; }
function Player({ person, colour, id }: { person?: Person; colour?: "black" | "white"; id?: string | null }) {
  return <div className="cd-player"><span className="cd-avatar-wrap"><AthletePhotoViewer src={person?.photo} name={person?.name ?? "นักกีฬา"} />
    {colour && <span className={`cd-stone ${colour}`} aria-label={colour === "black" ? "หมากดำ" : "หมากขาว"} />}</span>
    <span><strong data-athlete-id={id ?? undefined}>{person?.name ?? "รอรายชื่อจากผู้จัด"}</strong><small>{person?.institution || "ไม่ระบุสถาบัน"}{person?.rank ? ` · ${person.rank}` : ""}</small></span></div>;
}
function PanelTitle({ title, demo, children }: { title: string; demo?: boolean; children?: React.ReactNode }) {
  return <div className="cd-panel-heading"><h2><span className="cd-heading-stones" aria-hidden="true">●○</span>{title}</h2>{demo && <ExampleTag />}{children}</div>;
}

/** Poll only public fingerprints. A change invalidates the same route before requesting fresh server data. */
function useDashboardLive(divisions: DashboardDivision[], until: string | null) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState("");
  const snapshot = useRef(divisions);
  useEffect(() => { snapshot.current = divisions; }, [divisions]);
  const ids = divisions.map(d => d.division.id).join(",");
  useEffect(() => {
    if (!ids) return;
    const known = new Map(snapshot.current.map(d => [d.division.id, d.fingerprint]));
    const seen = new Map(known); // last fingerprint the server reported, for pacing only
    let stopped = false;
    const tick = async () => {
      try {
        // Shared, CDN-cached fingerprints (one database read per division every few seconds for all viewers).
        // The endpoint itself marks changed divisions' pages for rebuilding, so viewers no longer ask for that.
        const fps = await fetchLiveFp(ids.split(","));
        const fresh = ids.split(",").map(id => ({ id, fp: fps[id] }));
        if (fresh.some(d => typeof d.fp !== "string")) throw new Error("public read failed");
        if (stopped) return false;
        const changed = fresh.filter(d => d.fp !== known.get(d.id));
        if (changed.length) {
          // Retry until the newly rendered page actually carries the new fingerprint (including cache races).
          fresh.forEach(d => { if (snapshot.current.find(s => s.division.id === d.id)?.fingerprint === d.fp && snapshot.current.find(s => s.division.id === d.id)?.boardAvailable && snapshot.current.find(s => s.division.id === d.id)?.standingsAvailable) known.set(d.id, d.fp as string); });
          if (fresh.some(d => d.fp !== known.get(d.id))) setNotice("มีการอัปเดตคู่แข่งขันหรือผลการแข่งขันแล้ว");
          startTransition(() => router.refresh());
        }
        setOffline(false);
        setCheckedAt(new Date().toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        // Pace by real changes only: a division whose board isn't published yet keeps "changed" true above,
        // which must not keep the page polling at full speed all day.
        const moved = fresh.some(d => d.fp !== seen.get(d.id));
        fresh.forEach(d => seen.set(d.id, d.fp as string));
        return moved;
      } catch { if (!stopped) setOffline(true); return false; }
    };
    const halt = startAdaptivePoll(tick, { base: 15000, until });
    return () => { stopped = true; halt(); };
  }, [ids, router, until]);
  const refresh = async () => {
    try {
      await Promise.all(snapshot.current.map(d => fetch("/api/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ division: d.division.id }) })));
    } finally { startTransition(() => router.refresh()); }
  };
  return { pending, checkedAt, offline, notice, refresh };
}

export function EventSchedule({ event }: { event: EventInfo }) {
  const zeer = /zeer.*kyu.*war.*2026/i.test(event.title);
  return <section className="cd-panel" id="schedule"><PanelTitle title="ตารางเวลาและมอบรางวัล" />
    {zeer ? <div className="cd-schedule"><p className="cd-subtle">{thaiDate(event.event_date)} · แต่ละรุ่นแข่งแยกกัน</p>
      <div><strong>Friendship 9×9</strong><span>08:30–11:20 น. · 6 รอบ</span><b>มอบรางวัล 11:45 น.</b></div>
      <div><strong>Friendship 13×13</strong><span>เริ่ม 14:00 น. · 5 รอบ</span><b>มอบรางวัล 16:40 น.</b></div>
      <div><strong>รุ่น Kyu</strong><span>เริ่ม 08:30 น. ตามตารางแต่ละรุ่น</span><b>มอบรางวัล 18:00 น.</b></div>
    </div> : <p className="cd-message">รอผู้จัดประกาศตารางเวลาแข่งขันและมอบรางวัล</p>}
  </section>;
}

function CompetitionWorkspace({ row, event, entrants, active, selectTab }: { row: DashboardDivision; event: EventInfo; entrants: Entrant[]; active: Tab; selectTab: (t: Tab) => void }) {
  const mode = boardMode(row.boardAvailable, row.matches, row.byes) as Mode;
  const ranksMode = standingsMode(row.standingsAvailable, mode, row.standings) as Mode;
  const [search, setSearch] = useState("");
  const [matchView, setMatchView] = useState<"cards" | "table">("cards");
  const [rankView, setRankView] = useState<"cards" | "table">("table");
  const [round, setRound] = useState<number | "latest">("latest");
  const [pool, setPool] = useState("*");
  const published = [...new Set([...row.matches.filter(m => m.state !== "void"), ...row.byes].map(m => m.round_number))].sort((a, b) => a - b);
  const rounds = mode === "demo" ? [1, 2, 3].filter(n => n <= roundsOf(row.division)) : published;
  const selectedRound = round === "latest" || rounds.includes(round) ? round : "latest";
  const pools = mode === "demo" ? [] : [...new Set([...row.matches, ...row.byes, ...row.standings].map(m => m.pool_label ?? ""))];
  const selectedPool = pools.includes(pool) ? pool : "*";
  const names = entrants.filter(e => divisionKey(e.division_name) === divisionKey(row.division.name)
    && `${e.full_name} ${e.institution}`.toLowerCase().includes(search.toLowerCase()));
  const showBoard = active === "overview" || active === "pairings";
  const showRanks = active === "overview" || active === "standings";
  return <>
    {(showBoard || active === "standings" || active === "entrants") && <div className="cd-tools">
      <label className="cd-search"><span>ค้นหา{active === "pairings" || active === "overview" ? "ชื่อ / สถาบัน / โต๊ะ" : "ชื่อ / สถาบัน"}</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="พิมพ์คำค้นหา…" /></label>
      {pools.some(p => p !== "") && active !== "entrants" && <label className="cd-filter"><span>สายการแข่งขัน</span><select value={selectedPool} onChange={e => setPool(e.target.value)}><option value="*">ทุกสาย</option>{pools.map(p => <option key={p} value={p}>{p ? `สาย ${p}` : "ไม่ระบุสาย"}</option>)}</select></label>}
      {showBoard && <label className="cd-filter"><span>รอบการแข่งขัน</span><select value={selectedRound} onChange={e => setRound(e.target.value === "latest" ? "latest" : Number(e.target.value))}><option value="latest">รอบล่าสุด</option>{rounds.map(n => <option key={n} value={n}>รอบ {n}</option>)}</select></label>}
    </div>}

    <div className={active === "overview" ? "cd-work-grid" : "cd-work-single"}>
      <div className="cd-work-main">
        {showBoard && <CompetitionPanel className="cr-report-panel" actionsAtTop exportWidth={1200} title="คู่แข่งขัน" context={`${event.title} · ${divisionLabel(row.division.name)} · ${selectedRound === "latest" ? "รอบล่าสุด" : `รอบ ${selectedRound}`}${selectedPool !== "*" ? ` · สาย ${selectedPool}` : ""}${search ? ` · ค้นหา: ${search}` : ""}`}><PanelTitle title={selectedRound === "latest" ? "จับคู่และผล · รอบล่าสุด" : `จับคู่และผล · รอบ ${selectedRound}`} demo={mode === "demo"} />
          <div className="cd-view-switch" role="group" aria-label="มุมมองคู่แข่งขัน" data-export-ignore="true">
            <button type="button" aria-pressed={matchView === "cards"} onClick={() => setMatchView("cards")}>▦ แบบการ์ด</button>
            <button type="button" aria-pressed={matchView === "table"} onClick={() => setMatchView("table")}>☷ แบบตาราง</button>
          </div>
          <MatchReport view={matchView} row={row} mode={mode} round={selectedRound} pool={selectedPool} search={search} compact={active === "overview"} />
          {active === "overview" && <button className="cd-panel-link" type="button" onClick={() => selectTab("pairings")}>ดูตารางจับคู่ทั้งหมด →</button>}
        </CompetitionPanel>}
    {showBoard && mode === "live" && published.length > 0 && <details className="cd-round-documents"><summary>ใบรายรอบ · จับคู่ / ผลการแข่งขัน</summary><RoundReportButtons className="cd-report-row" eventTitle={event.title} divisionName={divisionLabel(row.division.name)}
      round={selectedRound === "latest" ? published[published.length - 1] : selectedRound} pool={selectedPool === "*" ? null : selectedPool}
      matches={row.matches} byes={row.byes} people={Object.fromEntries(row.people)} /></details>}
        {active === "standings" && <CompetitionPanel className="cr-report-panel cr-ranking-panel" actionsAtTop exportWidth={Math.max(1200, 460 + roundsOf(row.division) * 76)} title="ตารางอันดับ" context={`${event.title} · ${divisionLabel(row.division.name)}${selectedPool !== "*" ? ` · สาย ${selectedPool}` : ""}${search ? ` · ค้นหา: ${search}` : ""}`}><PanelTitle title={`ตารางอันดับ : ${divisionLabel(row.division.name)}`} demo={ranksMode === "demo"} />
          <div className="cd-rank-summary"><span><MenuIcon name="entrants" />ผู้เข้าแข่งขัน <b>{mode === "demo" ? MOCK_PEOPLE.length : names.length} คน</b></span><span><MenuIcon name="trophy" />แข่งขัน <b>{roundsOf(row.division)} รอบ</b></span><span className={divisionProgress(row.matches, row.byes, roundsOf(row.division)).complete ? "complete" : ""}>{mode === "demo" ? "ข้อมูลตัวอย่าง" : divisionProgress(row.matches, row.byes, roundsOf(row.division)).complete ? "✓ จบการแข่งขันแล้ว" : "ติดตามผลการแข่งขัน"}</span></div>
          <div className="cd-view-switch" role="group" aria-label="มุมมองอันดับ" data-export-ignore="true">
            <button type="button" aria-pressed={rankView === "table"} onClick={() => setRankView("table")}>☷ ตารางวอลิส</button>
            <button type="button" aria-pressed={rankView === "cards"} onClick={() => setRankView("cards")}>▦ แบบการ์ด</button>
          </div>
          <StandingsReport view={rankView} row={row} mode={ranksMode} search={search} pool={selectedPool} />
          <p className="cd-rank-key">คะแนน = คะแนนจากผลการแข่งขัน · SOS = ผลรวมคะแนนของคู่แข่ง · SOSOS = ผลรวม SOS ของคู่แข่ง</p></CompetitionPanel>}
        {active === "entrants" && <section className="cd-panel"><PanelTitle title={`รายชื่อผู้สมัคร · ${names.length} คน`} /><p className="cd-subtle cd-padding">รายชื่อจากการสมัครจริง · ยังไม่ใช่ผลจับคู่</p>
          <div className="cd-entrant-grid">{names.map((e, i) => <div key={`${e.source}-${e.source_row}-${i}`}><span className="cd-entry-number">{i + 1}</span><Player person={{ name: `${e.title ?? ""}${e.full_name}`, institution: e.institution }} /></div>)}</div>{!names.length && <p className="cd-message">{search ? "ไม่พบรายชื่อที่ค้นหา" : "รอข้อมูลรายชื่อผู้สมัคร"}</p>}
        </section>}
        {(active === "overview" || active === "announcements") && <section className="cd-panel"><PanelTitle title="ประกาศจากผู้จัด" />
          {row.announcements.length ? row.announcements.map(a => <article className="cd-announcement" key={a.id}><h3>{a.title}</h3><p>{a.body}</p><small>{new Date(a.created_at).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" })}</small></article>)
            : <div className="cd-preparation"><h3>เตรียมพร้อมก่อนแข่งขัน</h3><ol><li>เลือกชื่อรุ่นของตัวเอง แล้วเปิดเมนูจับคู่</li><li>ค้นหาชื่อตัวเอง ตรวจหมายเลขโต๊ะ คู่แข่งขัน และสีหมาก</li><li>วันแข่งขันให้นั่งตามโต๊ะและรอกรรมการเช็กชื่อก่อนเริ่ม</li><li>ติดตามผลและอันดับได้จากหน้าเดียวกัน</li></ol><p>ผู้จัดยังไม่มีประกาศเพิ่มเติมสำหรับงานนี้</p></div>}
        </section>}
      </div>
      <aside className="cd-work-side">
        {active === "overview" && showRanks && <section className="cd-panel"><PanelTitle title="อันดับล่าสุด (Top 8 ต่อสาย)" demo={ranksMode === "demo"} /><StandingsReport row={row} mode={ranksMode} compact search={search} pool={selectedPool} /><button className="cd-panel-link" type="button" onClick={() => selectTab("standings")}>ดูอันดับทั้งหมด →</button></section>}
        {(active === "overview" || active === "announcements") && <EventSchedule event={event} />}
      </aside>
    </div>
  </>;
}

export default function CompetitionDashboard({ event, divisions, entrants, liveStatus = null, initialTab = "pairings", albumUrl = null }: { liveStatus?: LiveStatusData | null; event: EventInfo; divisions: DashboardDivision[]; entrants: Entrant[]; initialTab?: Tab; albumUrl?: string | null }) {
  const [selectedId, setSelectedId] = useState(divisions[0]?.division.id ?? "");
  const [active, setActive] = useState<Tab>(initialTab === "overview" ? "pairings" : initialTab);
  // ?tab= is read here in the browser so the event page itself can be served from cache (it no longer reads the URL on the server).
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    const tab: Tab = fromUrl === "standings" || fromUrl === "pairings" || fromUrl === "entrants" || fromUrl === "announcements" ? fromUrl : initialTab;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the cached page resolves its URL tab after hydration.
    setActive(tab === "overview" ? "pairings" : tab);
  }, [initialTab]);
  const selected = divisions.find(d => d.division.id === selectedId) ?? divisions[0];
  const live = useDashboardLive(divisions, event.event_date ?? null);
  const hasPairings = divisions.some(d => boardMode(d.boardAvailable, d.matches, d.byes) === "live");
  const hasDemo = divisions.some(d => boardMode(d.boardAvailable, d.matches, d.byes) === "demo");
  const hasResults = divisions.some(d => d.matches.some(m => m.state === "verified"));
  const ownBanner = EVENT_BANNERS[event.id];
  const banner = ownBanner ? ownBanner.competition ?? ownBanner : null;
  const boards = divisions.reduce((sum, d) => sum + latestPairings(d.matches, d.byes).matches.length, 0);
  const announcements = divisions.flatMap(d => d.announcements).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const selectTab = (tab: Tab) => {
    setActive(tab);
    const url = new URL(window.location.href); url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  };
  const selectedMode = selected ? boardMode(selected.boardAvailable, selected.matches, selected.byes) : "error";
  const workspaceMode = active === "entrants" ? "live" : active === "announcements" ? "none" : active === "standings" && selected
    ? standingsMode(selected.standingsAvailable, selectedMode, selected.standings) : selectedMode;
  return <div className={`competition-page cd-dashboard cd-view-${active}`}><SiteBar current="/tournaments" /><EventNavigation eventId={event.id} current={active === "overview" ? "pairings" : active} onSelect={selectTab} />
    {banner ? (
      /* Event's own banner, shown whole (its artwork carries the title); status, date, venue underneath */
      <header className="cd-event-hero cd-has-banner">
        <picture><source media="(min-width: 768px)" srcSet={banner.src} /><img src={banner.mobile} alt={event.title} width={banner.width} height={banner.height} className="cd-banner-img" /></picture>
        <div className="cd-banner-band"><div className="cd-banner-band-inner">
          <span className={`cd-event-status ${hasResults ? "live" : ""}`}><span />{hasResults ? "ติดตามผลการแข่งขัน" : hasPairings ? "ประกาศคู่แข่งขันแล้ว" : "เตรียมพร้อมก่อนแข่งขัน"}</span>
          <h1 className="sr-only">{event.title}</h1>
          <p>{thaiDate(event.event_date) ?? "รอประกาศวันแข่งขัน"} <span>│</span> {event.venue ?? "รอประกาศสถานที่"}</p>
          <Link href={`/tournaments/${event.id}`}>รายละเอียดงานและการสมัคร →</Link>
          {albumUrl && <a href={albumUrl} target="_blank" rel="noopener noreferrer" className="cd-album-btn">📸 ดูรูปภาพและดาวน์โหลด ↗</a>}
        </div></div>
      </header>
    ) : <header className="cd-event-hero"><img src="/event-hero-board.webp" alt="" className="cd-hero-art" /><div className="cd-hero-inner">
      {event.poster_url && <Link href={`/tournaments/${event.id}`} className="cd-poster-link"><img src={event.poster_url} alt={`โปสเตอร์ ${event.title}`} /></Link>}
      <div className="cd-hero-copy"><span className={`cd-event-status ${hasResults ? "live" : ""}`}><span />{hasResults ? "ติดตามผลการแข่งขัน" : hasPairings ? "ประกาศคู่แข่งขันแล้ว" : "เตรียมพร้อมก่อนแข่งขัน"}</span>
        <h1>{event.title}</h1><p>{thaiDate(event.event_date) ?? "รอประกาศวันแข่งขัน"} <span>│</span> {event.venue ?? "รอประกาศสถานที่"}</p>
        <p className="cd-hero-caption">ค้นหาคู่แข่งขัน ตรวจโต๊ะ และติดตามอันดับได้ในหน้าเดียว</p>
        <Link href={`/tournaments/${event.id}`}>รายละเอียดงานและการสมัคร →</Link>
          {albumUrl && <a href={albumUrl} target="_blank" rel="noopener noreferrer" className="cd-album-btn">📸 ดูรูปภาพและดาวน์โหลด ↗</a>}
      </div></div></header>}
    <main className="competition-content cd-content">

      {hasDemo && active === "pairings" && <aside className="cd-learning-banner"><span className="cd-learning-icon"><MenuIcon name="faq" /></span><div><strong>ทดลองเรียนรู้หน้าแข่งขันได้ก่อนวันงาน</strong><p>เลือกรุ่น ลองค้นหาชื่อ ดูหมายเลขโต๊ะ สีหมาก และอันดับในข้อมูลตัวอย่าง เมื่อผู้จัดจับคู่จริง ระบบจะแสดงข้อมูลจริงแทนให้เอง</p></div><ExampleTag /></aside>}
      <div className="cd-section-line"><h2>สถานะการแข่งขันแยกตามรุ่น</h2><div className="cd-live-status"><span>{live.offline ? "ขาดการเชื่อมต่อ · กำลังลองใหม่" : live.pending ? "กำลังอัปเดต…" : "อัปเดตอัตโนมัติทุก 10 วินาที"}{live.checkedAt ? ` · ${live.checkedAt}` : ""}</span><button type="button" disabled={live.pending} onClick={() => void live.refresh()}>↻ รีเฟรช</button></div></div>

      <div className="cd-body-layout">
      {active !== "announcements" && <div className="cd-division-filter">
        <label htmlFor="event-division">รุ่นการแข่งขัน</label>
        <select id="event-division" value={selected?.division.id ?? ""} onChange={e => setSelectedId(e.target.value)}>
          {divisions.map(d => <option key={d.division.id} value={d.division.id}>{divisionLabel(d.division.name)}</option>)}
        </select>
      </div>}
      <div className="cd-workspace" id="competition-workspace">
        {selected && (active === "pairings" || active === "standings") && <LiveMatchStatus compact data={liveStatus} divisionId={selected.division.id} eventTitle={event.title} divisionName={divisionLabel(selected.division.name)} eventDate={event.event_date} />}
        {selected ? <CompetitionWorkspace key={`${selected.division.id}-${selectedMode}`} row={active === "announcements" ? { ...selected, announcements: [...new Map(announcements.map(a => [a.id, a])).values()] } : selected} event={event} entrants={entrants} active={active} selectTab={selectTab} /> : <p className="cd-message">รอผู้จัดประกาศรุ่นการแข่งขัน</p>}
      </div>
      </div>
      <details className="cd-event-summary"><summary>ภาพรวมงาน · ผู้สมัคร {entrants.length} สิทธิ์</summary><div className="cd-stat-grid">
        <div><MenuIcon name="entrants" /><span><small>ผู้สมัครแข่งขัน</small><strong>{entrants.length} <em>สิทธิ์</em></strong></span></div>
        <div><MenuIcon name="trophy" /><span><small>รอบแข่งขัน · รุ่นที่เลือก</small><strong>{selected ? `${divisionProgress(selected.matches, selected.byes, roundsOf(selected.division)).lastRound || "–"} / ${roundsOf(selected.division)}` : "–"} <em>รอบ</em></strong></span></div>
        <div><MenuIcon name="stats" /><span><small>โต๊ะที่ประกาศ · รอบล่าสุด</small><strong>{boards || "–"} <em>{boards ? "โต๊ะ" : "รอจับคู่"}</em></strong></span></div>
        <div><MenuIcon name="news" /><span><small>ประกาศล่าสุด</small><strong className="cd-stat-announcement">{announcements[0]?.title ?? "เตรียมพร้อมก่อนแข่งขัน"}</strong></span></div>
      </div>
      </details>
      <p className="cd-update-notice" role="status" aria-live="polite">{live.notice}</p>
      <aside className="cd-footnote cd-footnote-compact"><MenuIcon name="faq" /><span>{hasDemo ? "ข้อมูลที่มีป้าย “ตัวอย่าง” ใช้เพื่อเรียนรู้ ไม่มีผลต่อคะแนนจริง" : "ผลการแข่งขันอัปเดตแยกตามรุ่น"}</span></aside>
    </main>
    <footer className="cd-footer cd-footer-compact" aria-label="ส่วนท้ายการแข่งขัน">
      <div className="cd-footer-identity"><span className="cd-footer-stones" aria-hidden="true"><i /><i /></span><div><strong>GO TOURNAMENT</strong><p>ติดตามคู่แข่งขันและผลการแข่งขัน</p></div></div>
      <Link className="cd-footer-all-events" href="/tournaments"><MenuIcon name="trophy" />รายการแข่งขันทั้งหมด</Link>
    </footer>
  </div>;
}
