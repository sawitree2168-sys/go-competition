"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import CompetitionPanel from "@/components/CompetitionPanel";
import AthleteAvatar from "@/components/AthleteAvatar";
import RankTable, { MobileRanking, RankCards, type Ranking, type RankRow } from "./RankTable";
import { KYUS, KyuCards, KyuTable, type KyuData } from "./KyuBoard";

export type Person = { dan: number | null; name: string; level: string | null; diamond: boolean; go_id: string | null; photo: string | null; profile_id: string | null };
export type Examiner = Person & { role: string };
export type Announcement = Person & { title: string | null; announced_on: string; examiners: Examiner[] };
export type DirEntry = { dan: number; name: string; level: string | null; diamond: boolean; year: number | null; go_id: string | null; photo: string | null; reserved?: boolean };
/** reserved: dan numbers sold at the association auction whose buyer has not passed the exam yet (numbers only). */
export type Board = { synced_at: string | null; source_url: string; announcements: Announcement[]; directory: DirEntry[]; reserved?: number[] };

type Tab = "new" | "rank" | "diamond" | "all" | "kyu";
const TABS: { id: Tab; label: string }[] = [
  { id: "rank", label: "อันดับคะแนน" },
  { id: "new", label: "ดั้งใหม่" },
  { id: "diamond", label: "ดั้งเพชร" },
  { id: "all", label: "ทำเนียบดั้งทั้งหมด" },
  { id: "kyu", label: "ทำเนียบคิว" },
];


const key = (s: string) => s.replace(/[\s​-‍﻿]+/g, "").toLowerCase();
const num = (n: number) => n.toLocaleString("en-US");
const thaiDate = (iso: string, month: "short" | "long" = "short") =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month, year: "numeric", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
const beYear = (iso: string) => Number(iso.slice(0, 4)) + 543;
const danLabel = (level: string | null) => `${level ?? 1} Dan`;

function matches(q: string, name: string, dan: number | null) {
  if (!q.trim()) return true;
  const k = key(q);
  return key(name).includes(k) || (dan !== null && String(dan) === k.replace(/,/g, ""));
}

function Diamond({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M6 3h12l4 6-10 12L2 9z" fill="#3fa9f5" />
      <path d="M2 9h20M8 3l4 18M16 3l-4 18M6 3l2 6M18 3l-2 6" stroke="#0d5fb3" strokeWidth="1" fill="none" />
    </svg>
  );
}

function Name({ p, className = "" }: { p: { name: string; profile_id?: string | null }; className?: string }) {
  return p.profile_id
    ? <Link href={`/athletes/${p.profile_id}`} className={`${className} hover:underline`}>{p.name}</Link>
    : <span className={className}>{p.name}</span>;
}

const PeopleIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0" aria-hidden="true"><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14c2.6 0 4.4 1.5 5 4" /></svg>;
const CalendarIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="dan-fact-icon" aria-hidden="true">
    <rect x="4" y="5.5" width="16" height="15" rx="2.5" />
    <path d="M4 10h16M8 3.5v4M16 3.5v4M8 14h2m4 0h2" />
  </svg>
);
const Chevron = () => <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** One newly announced dan in the approved athlete-card layout (avatar band, rank pill, outlined action). */
function NewDanCard({ a }: { a: Announcement }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="gt-card gt-athlete-card flex min-w-0 flex-col gap-0 overflow-hidden p-0">
      <div className="dan-card-picture">
        <AthleteAvatar src={a.photo} name={a.name} zoom variant="portrait" />
      </div>
      <div className="dan-card-body flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
        <div className="flex flex-wrap items-center justify-center gap-1">
          <span className="dan-card-position bg-[var(--gt-gold-soft)] text-[var(--gt-gold-ink)]">ดั้งใหม่</span>
          {a.diamond && <span title="ดั้งเพชร"><Diamond /></span>}
        </div>
        <Name p={a} className="dan-card-name block font-semibold leading-snug" />
        <p className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="rounded-full bg-[var(--gt-surface-2)] px-2.5 py-0.5 text-sm font-bold text-[var(--gt-brand)]">{danLabel(a.level)}</span>
          <span className="gt-num text-sm font-semibold">เลขดั้ง {a.dan ? num(a.dan) : "-"}</span>
        </p>
        <p className="text-xs text-[var(--gt-muted)] sm:text-sm">ประกาศเมื่อ {thaiDate(a.announced_on)}</p>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className="mt-auto flex min-h-10 w-full items-center justify-center gap-1 rounded-lg border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-1 text-xs font-semibold text-[var(--gt-brand)] sm:px-2 sm:text-sm">
          <PeopleIcon /><span>{open ? "ซ่อนผู้สอบ" : "ดูผู้สอบ"}</span>
        </button>
        {open && (
          <ul className="w-full space-y-2 pt-1 text-left">
            {a.examiners.map((e) => (
              <li key={e.role} className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                <AthleteAvatar src={e.photo} name={e.name} zoom className="h-9 w-9" />
                <span className="w-full min-w-0 flex-1">
                  <span className="block text-[11px] text-[var(--gt-muted)] sm:text-xs">{e.role}</span>
                  <span className="block break-words text-xs font-semibold leading-snug sm:text-sm">
                    <Name p={e} />{e.diamond && <span className="ml-1 inline-flex translate-y-0.5"><Diamond className="h-3.5 w-3.5" /></span>}
                  </span>
                  <span className="gt-num block text-[11px] text-[var(--gt-muted)] sm:text-xs">{e.dan ? `${danLabel(e.level)} · เลขดั้ง ${num(e.dan)}` : /[ก-๙]/.test(e.name) ? "ไม่พบเลขดั้งตามชื่อในประกาศ" : "เหล่าซือ (โปร)"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Dan list in the approved table / list layout. */
function DanTable({ rows }: { rows: DirEntry[] }) {
  return (
    <div className="gt-athlete-table overflow-hidden rounded-2xl border border-[var(--gt-line)] bg-[var(--gt-surface)]">
      <div className="hidden grid-cols-[72px_54px_minmax(0,1fr)_92px_110px_72px] items-center gap-3 border-b border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 py-3 text-xs font-semibold text-[var(--gt-muted)] lg:grid">
        <span className="text-center">เลขดั้ง</span><span>รูป</span><span>ชื่อ–นามสกุล</span><span>ระดับ</span><span>ปีที่ได้ดั้ง</span><span className="text-center">ดั้งเพชร</span>
      </div>
      <ol className="divide-y divide-[var(--gt-line)]" aria-label="รายชื่อดั้ง">
        {rows.map((d) => d.reserved ? (
          <li key={d.dan} className="grid grid-cols-[52px_48px_minmax(0,1fr)] items-center gap-2 bg-[var(--gt-surface-2)]/50 px-3 py-3 lg:grid-cols-[72px_54px_minmax(0,1fr)_92px_110px_72px] lg:gap-3">
            <span className="gt-num text-center text-sm font-semibold text-[var(--gt-muted)]">{num(d.dan)}</span>
            <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-[var(--gt-line)] text-[var(--gt-muted)] sm:h-12 sm:w-12">#</span>
            <span className="min-w-0 lg:col-span-4">
              <span className="inline-flex rounded-md bg-[var(--gt-gold-soft)] px-2 py-0.5 text-xs font-bold text-[var(--gt-gold-ink)]">เลขดั้งนี้ประมูลแล้ว</span>
              <span className="mt-0.5 block text-xs text-[var(--gt-muted)]">รอผู้ประมูลสอบผ่าน จึงจะประกาศชื่อ</span>
            </span>
          </li>
        ) : (
          <li key={d.dan} className="grid grid-cols-[52px_48px_minmax(0,1fr)] items-center gap-2 px-3 py-3 lg:grid-cols-[72px_54px_minmax(0,1fr)_92px_110px_72px] lg:gap-3">
            <span className="gt-num text-center text-sm font-semibold text-[var(--gt-brand)]">{num(d.dan)}</span>
            <AthleteAvatar src={d.photo} name={d.name} zoom className="h-11 w-11 sm:h-12 sm:w-12" />
            <span className="min-w-0">
              <span className="block break-words text-sm font-semibold leading-snug sm:text-base">{d.name}{d.diamond && <span className="ml-1 inline-flex translate-y-0.5 lg:hidden"><Diamond /></span>}</span>
              <span className="gt-num mt-0.5 block text-xs text-[var(--gt-muted)] lg:hidden">{danLabel(d.level)}{d.year ? ` · ได้ดั้งปี ${d.year}` : ""}</span>
            </span>
            <span className="hidden lg:block"><span className="rounded-full bg-[var(--gt-surface-2)] px-2.5 py-0.5 text-sm font-bold text-[var(--gt-brand)]">{danLabel(d.level)}</span></span>
            <span className="gt-num hidden text-sm text-[var(--gt-muted)] lg:block">{d.year ?? "-"}</span>
            <span className="hidden justify-center lg:flex">{d.diamond ? <Diamond className="h-5 w-5" /> : <span className="text-[var(--gt-muted)]">-</span>}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Pager({ page, pages, go }: { page: number; pages: number; go: (p: number) => void }) {
  const numbers = Array.from({length: pages}, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n-page) <= 2);
  return <nav aria-label="เลือกหน้า" className="dan-pagination" data-export-ignore="true">
    <button disabled={page <= 1} onClick={() => go(page-1)}>‹ ก่อน</button>
    {numbers.map((n,i) => <span key={n}>{i>0 && n-numbers[i-1]>1 && <span className="px-2">…</span>}<button aria-current={n===page ? "page" : undefined} onClick={()=>go(n)}>{n}</button></span>)}
    <button disabled={page >= pages} onClick={()=>go(page+1)}>ถัดไป ›</button>
    <label>ไปหน้า <select aria-label="ไปหน้าที่" value={page} onChange={e=>go(Number(e.target.value))}>{Array.from({length:pages},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select> / {pages}</label>
  </nav>;
}

export default function DanBoard({ board, ranking, initialTab, hideTabs = false }: { board: Board; ranking: Ranking | null; initialTab?: Tab; hideTabs?: boolean }) {
  const [tab, setTab] = useState<Tab>(initialTab ?? (ranking ? "rank" : "new"));
  const query = useSearchParams();
  const [q, setQ] = useState(initialTab === "new" ? (query?.get("q") ?? "") : "");
  const [year, setYear] = useState("all");
  const [level, setLevel] = useState("all");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"cards" | "list">("list");
  const [filters,setFilters]=useState(false);
  const [sort, setSort] = useState<"score" | "dan">("score");
  const [scope, setScope] = useState<"active" | "inactive" | "all">("active");
  const [per, setPer] = useState(30);
  // ทำเนียบคิว: paged in the database (2,000+ players). Off the kyu tab we still load the head-counts for the level menu.
  const [kyuLevel, setKyuLevel] = useState("all"); // "all" | "0" = ยังไม่ทราบระดับ | "1".."15"
  const [kyuScope, setKyuScope] = useState<"all" | "active">("all");
  const [kyuQ, setKyuQ] = useState("");
  const [kyuRes, setKyuRes] = useState<{ key: string; data: KyuData | null; error: boolean } | null>(null);
  useEffect(() => { const t = setTimeout(() => setKyuQ(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  const kyuParams = tab === "kyu"
    ? { p_kyu: kyuLevel === "all" ? null : Number(kyuLevel), p_query: kyuQ, p_scope: kyuScope, p_page: page, p_size: per }
    : { p_kyu: null, p_query: "", p_scope: "all", p_page: 1, p_size: 1 };
  const kyuKey = JSON.stringify(kyuParams);
  useEffect(() => {
    const db = staffDb();
    if (!db) return;
    let live = true;
    db.rpc("gt_kyu_board_v1", JSON.parse(kyuKey)).then(({ data, error }) => {
      if (live) setKyuRes((prev) => ({ key: kyuKey, data: (data as KyuData | null) ?? prev?.data ?? null, error: Boolean(error) || !data }));
    });
    return () => { live = false; };
  }, [kyuKey]);
  const kyu = kyuRes?.data ?? null;
  const kyuReady = kyuRes?.key === kyuKey && !kyuRes.error;
  const kyuLabel = kyuLevel === "all" ? "ทุกระดับคิว" : kyuLevel === "0" ? "ยังไม่ทราบระดับ" : `${kyuLevel} คิว`;

  const latest = board.announcements[0]?.announced_on ?? null;
  const diamondCount = board.directory.filter((d) => d.diamond).length;

  const years = useMemo(() => {
    const ys = tab === "new" ? board.announcements.map((a) => beYear(a.announced_on)) : board.directory.map((d) => d.year).filter((y): y is number => !!y);
    return [...new Set(ys)].sort((a, b) => b - a);
  }, [tab, board]);
  const levels = useMemo(() => [...new Set(board.directory.map((d) => d.level).filter((l): l is string => !!l))].sort(), [board]);

  const news = useMemo(() => board.announcements.filter((a) =>
    matches(q, a.name, a.dan) && (year === "all" || beYear(a.announced_on) === Number(year)) && (level === "all" || a.level === level)), [board, q, year, level]);
  const dir = useMemo(() => {
    const list = board.directory.filter((d) =>
      (tab !== "diamond" || d.diamond) && matches(q, d.name, d.dan) && (year === "all" || d.year === Number(year)) && (level === "all" || d.level === level));
    // Auctioned numbers appear in the full list in number order, only when not filtering by name, year or level.
    if (tab !== "all" || year !== "all" || level !== "all") return list;
    const k = key(q).replace(/,/g, "");
    const held = (board.reserved ?? []).filter((n) => !k || String(n) === k)
      .map((n): DirEntry => ({ dan: n, name: "", level: null, diamond: false, year: null, go_id: null, photo: null, reserved: true }));
    return held.length ? [...list, ...held].sort((a, b) => a.dan - b.dan) : list;
  }, [board, tab, q, year, level]);

  const activeCount = ranking?.rows.filter((r) => r.active && r.score !== null).length ?? 0;
  // Rank inside each dan class (Active players only, equal scores share a rank), alongside the national rank.
  const classRank = useMemo(() => {
    const out = new Map<number, number>();
    const by = new Map<string, RankRow[]>();
    for (const r of ranking?.rows ?? []) if (r.active && r.score !== null) by.set(r.level ?? "", [...(by.get(r.level ?? "") ?? []), r]);
    for (const list of by.values()) {
      list.sort((a, b) => b.score! - a.score!);
      list.forEach((r, i) => out.set(r.dan, i > 0 && list[i - 1].score === r.score ? out.get(list[i - 1].dan)! : i + 1));
    }
    return out;
  }, [ranking]);
  const classes = useMemo(() => {
    const m = new Map<string, { total: number; active: number }>();
    for (const r of ranking?.rows ?? []) if (r.level && r.score !== null) {
      const c = m.get(r.level) ?? { total: 0, active: 0 };
      c.total++; if (r.active) c.active++;
      m.set(r.level, c);
    }
    return levels.map((l) => [l, m.get(l) ?? { total: 0, active: 0 }] as const);
  }, [ranking, levels]);
  const classStats = useMemo(() => {
    if (level === "all" || !ranking) return null;
    const all = ranking.rows.filter((r) => r.level === level);
    const act = all.filter((r) => r.active && r.score !== null);
    const scores = act.map((r) => r.score!);
    return {
      total: all.length, active: act.length,
      top: scores.length ? Math.max(...scores) : null,
      avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      next: act.filter((r) => r.next_level).length,
    };
  }, [ranking, level]);
  const ranked = useMemo(() => (ranking?.rows ?? [])
    .filter((r) => r.score !== null && (scope === "all" || r.active === (scope === "active")) && matches(q, r.name, r.dan) && (level === "all" || r.level === level))
    .sort((a, b) => sort === "dan" ? a.dan - b.dan : (b.score! - a.score!) || (Number(b.active) - Number(a.active)) || a.dan - b.dan), [ranking, scope, q, level, sort]);

  const total = tab === "kyu" ? (kyuReady ? kyu!.total : 0) : tab === "new" ? news.length : tab === "rank" ? ranked.length : dir.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const cur = Math.min(page, pages);
  const isRanking = tab === "rank";
  const mobilePreview = false;
  const [narrow,setNarrow]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia("(max-width: 959px)");
    const sync=()=>setNarrow(media.matches);
    sync();
    media.addEventListener("change",sync);
    return ()=>media.removeEventListener("change",sync);
  },[]);
  const compact=isRanking && narrow;
  const go = (p: number) => { setPage(p); document.getElementById("dan-results")?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const newAsRows: DirEntry[] = news.map((a) => ({ dan: a.dan ?? 0, name: a.name, level: a.level, diamond: a.diamond, year: beYear(a.announced_on), go_id: a.go_id, photo: a.photo }));
  const select = "block min-h-12 w-full appearance-none rounded-full border border-[var(--gt-dash-panel-line)] bg-[var(--gt-dash-panel)] pl-5 pr-10 text-base font-semibold outline-none focus:border-[var(--gt-cta)]";

  const tabButtons = hideTabs ? null : (
          <div role="group" aria-label="ประเภทรายชื่อ" className="gt-directory-filters">
            {TABS.filter((t) => t.id !== "rank" || ranking).map((t) => (
              <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setYear("all"); setPage(1); }}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold ${tab === t.id ? "border-transparent bg-[var(--gt-cta)] text-white" : "border-[var(--gt-dash-panel-line)] bg-[var(--gt-dash-panel)]"}`}>
                {t.id === "diamond" && <Diamond />}{t.label}
                <span className={`gt-num rounded-full px-2 text-xs ${tab === t.id ? "bg-white/20" : "bg-[var(--gt-surface-2)]"}`}>
                  {t.id === "kyu" ? (kyu ? num(kyu.all) : "…") : num(t.id === "new" ? board.announcements.length : t.id === "rank" ? activeCount : t.id === "diamond" ? diamondCount : board.directory.length)}
                </span>
              </button>
            ))}
          </div>
  );

  /** One level menu for both: dan classes and 1–15 kyu. Picking the other kind switches tab. */
  const pickLevel = (v: string) => {
    if (v.startsWith("kyu:")) { setKyuLevel(v.slice(4)); if (tab !== "kyu") { setTab("kyu"); setYear("all"); } }
    else { setLevel(v); if (tab === "kyu") setTab(ranking ? "rank" : "all"); }
    setPage(1);
  };
  const kyuOptions = (
    <>
      {KYUS.map((k) => <option key={k} value={`kyu:${k}`} className="text-black">{k} คิว{kyu ? ` (${num(kyu.counts[String(k)] ?? 0)} คน)` : ""}</option>)}
      <option value="kyu:0" className="text-black">ยังไม่ทราบระดับ{kyu ? ` (${num(kyu.unknown)} คน)` : ""}</option>
    </>
  );
  const danOptions = isRanking ? classes.map(([l, c]) => (
    <option key={l} value={l} className="text-black">{l} Dan ({num(scope === "active" ? c.active : scope === "inactive" ? c.total - c.active : c.total)} คน)</option>
  )) : levels.map((l) => <option key={l} value={l} className="text-black">{l} Dan</option>);

  return (
    <div className={compact ? "dan-board compact-rank" : "dan-board"}>

      {isRanking && (
        <div className="dan-ranking-summary">
          <div role="group" aria-label="สถานะนักกีฬา" className="dan-scope">
            {([
              ["active", "Active"],
              ["inactive", "Inactive"],
              ["all", "ทั้งหมด"],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={scope === id}
                onClick={() => { setScope(id); setPage(1); }}>
                {id !== "all" && <span className="dan-status-dot" data-scope={id} aria-hidden="true" />}
                {label}
              </button>
            ))}
          </div>
          {!compact && <div className="dan-ranking-facts">
            <p aria-live="polite"><PeopleIcon /><span>{scope === "active" ? "Active ที่มีคะแนน" : scope === "inactive" ? "Inactive ที่มีคะแนน" : "ผู้มีคะแนนทั้งหมด"} · ตามตัวกรอง <strong className="gt-num">{num(total)}</strong> คน</span></p>
            {ranking?.as_of && (
              <p><CalendarIcon /><span>คะแนนถึง {thaiDate(ranking.as_of)}</span></p>
            )}
          </div>}
        </div>
      )}
      {isRanking && !compact && <aside className="dan-help"><strong>จำนวนนี้นับเฉพาะผู้มีคะแนนที่ตรงกับตัวกรอง</strong><p>Active: มีผลแข่งขันใน {ranking?.inactive_months} เดือนล่าสุด หรือผู้ดูแลกำหนดสถานะ · Inactive: ไม่เข้าเงื่อนไขดังกล่าว ไม่ได้หมายถึงเลิกเล่น</p><p>ป้าย “อันดับคะแนน {num(activeCount)}” นับ Active ทุกระดับ ส่วน “ทำเนียบดั้งทั้งหมด” นับผู้ได้รับการรับรองในทะเบียน คนละกลุ่มกับรายชื่อนักกีฬาทั้งเว็บไซต์ · ถึงเกณฑ์เลื่อนดั้งไม่ได้หมายถึงเลื่อนดั้งแล้ว</p></aside>}
      {tab === "kyu" && <aside className="dan-help"><strong>ระดับคิวมาจากไหน</strong><p>สมาคมมีเพียงทำเนียบคิว จึงดูจาก<b>รุ่นคิวที่ลงแข่งล่าสุด</b>ด้วย โดยใช้ระดับที่เก่งที่สุดของรุ่น (ลงรุ่น 3-4 คิว = 3 คิว · เฟรนชิพ 9×9 = 15 คิว · 13×13 = 13 คิว) ถ้าทำเนียบคิวสมาคมสูงกว่า ใช้ตามทำเนียบ</p><p>ยังไม่ทราบระดับจะเว้นว่างไว้ · นักกีฬา/ผู้ปกครอง <Link href="/account/photo" className="font-semibold text-[var(--gt-cta)] hover:underline">เข้าสู่ระบบแล้วแก้ระดับคิวเองได้</Link> ถ้าลงแข่งรุ่นที่สูงกว่าหลังจากนั้น ระบบเลื่อนให้อัตโนมัติ</p></aside>}
      <div className="gt-directory-tools gt-dan-tools">
        <label className="gt-directory-search relative block">
          <span className="sr-only">ค้นหาชื่อหรือเลขดั้ง</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--gt-muted)]" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={tab === "kyu" ? "ค้นหาชื่อ หรือรหัส GO…" : "ค้นหาชื่อ หรือเลขดั้ง…"}
            className="block min-h-12 w-full rounded-full border border-[var(--gt-dash-panel-line)] bg-[var(--gt-dash-panel)] pl-12 pr-4 text-base outline-none focus:border-[var(--gt-cta)] focus:ring-2 focus:ring-[var(--gt-cta)]/25" />
        </label>
        {compact && <button type="button" className="rank-filter" aria-expanded={filters} onClick={()=>setFilters(!filters)}>ตัวกรอง{level!=="all" || sort!=="score" ? " •":""}</button>}
        {(!compact || filters) && <>
        {tab === "kyu" ? (
          <label className="gt-directory-year relative block">
            <span className="sr-only">ช่วงเวลาแข่งขัน</span>
            <select value={kyuScope} onChange={(e) => { setKyuScope(e.target.value as "all" | "active"); setPage(1); }} className={select}>
              <option value="all" className="text-black">ทุกคน</option>
              <option value="active" className="text-black">แข่งใน 6 เดือนล่าสุด</option>
            </select>
            <Chevron />
          </label>
        ) : tab === "rank" ? (
          <label className="gt-directory-year relative block">
            <span className="sr-only">เรียงตาม</span>
            <select value={sort} onChange={(e) => { setSort(e.target.value as "score" | "dan"); setPage(1); }} className={select}>
              <option value="score" className="text-black">เรียงตามคะแนน</option>
              <option value="dan" className="text-black">เรียงตามเลขดั้ง</option>
            </select>
            <Chevron />
          </label>
        ) : (
          <label className="gt-directory-year relative block">
            <span className="sr-only">{tab === "new" ? "ปีที่ประกาศ" : "ปีที่ได้ดั้ง"}</span>
            <select value={year} onChange={(e) => { setYear(e.target.value); setPage(1); }} className={select}>
              <option value="all" className="text-black">ทุกปี</option>
              {years.map((y) => <option key={y} value={String(y)} className="text-black">ปี {y}</option>)}
            </select>
            <Chevron />
          </label>
        )}
        <label className="gt-directory-year relative block">
          <span className="sr-only">ระดับ (ดั้ง / คิว)</span>
          <select value={tab === "kyu" ? `kyu:${kyuLevel}` : level} onChange={(e) => pickLevel(e.target.value)} className={select}>
            {tab === "kyu" ? <>
              <option value="kyu:all" className="text-black">ทุกระดับคิว{kyu ? ` (${num(kyu.all)} คน)` : ""}</option>
              <optgroup label="ระดับคิว">{kyuOptions}</optgroup>
              <optgroup label="ระดับดั้ง">{danOptions}</optgroup>
            </> : <>
              <option value="all" className="text-black">ทุกระดับ</option>
              <optgroup label="ระดับดั้ง">{danOptions}</optgroup>
              <optgroup label="ระดับคิว">{kyuOptions}</optgroup>
            </>}
          </select>
          <Chevron />
        </label>
        {tabButtons}
        </>}
      </div>

      <CompetitionPanel className={compact ? "rank-panel" : isRanking ? "rank-wide" : ""} title={TABS.find(t => t.id === tab)?.label ?? "ทำเนียบนักกีฬา"} context={`GO TOURNAMENT · ทำเนียบนักกีฬาหมากล้อมไทย · ${tab === "kyu" ? kyuLabel : level === "all" ? "ทุกระดับ" : `${level} ดั้ง`} · หน้าที่ ${cur}`}><div id="dan-results" className="dan-results">
        {compact ? <div className="rank-strip" data-export-ignore="true">
          <div><strong aria-live="polite">ผู้มีคะแนน {num(total)} คน</strong>
          <div role="group" aria-label="มุมมอง"><button aria-pressed={view==="list"} onClick={()=>setView("list")}>☷ ลิสต์</button><button aria-pressed={view==="cards"} onClick={()=>setView("cards")}>▦ การ์ด</button></div></div>
          <details><summary><span>{ranking?.as_of && <>คะแนนถึง {thaiDate(ranking.as_of)}</>}</span><span>ⓘ เกณฑ์</span></summary>      <aside className="dan-help"><strong>จำนวนนี้นับเฉพาะผู้มีคะแนนที่ตรงกับตัวกรอง</strong><p>Active: มีผลแข่งขันใน {ranking?.inactive_months} เดือนล่าสุด หรือผู้ดูแลกำหนดสถานะ · Inactive: ไม่เข้าเงื่อนไขดังกล่าว ไม่ได้หมายถึงเลิกเล่น</p><p>ป้าย “อันดับคะแนน {num(activeCount)}” นับ Active ทุกระดับ ส่วน “ทำเนียบดั้งทั้งหมด” นับผู้ได้รับการรับรองในทะเบียน คนละกลุ่มกับรายชื่อนักกีฬาทั้งเว็บไซต์ · ถึงเกณฑ์เลื่อนดั้งไม่ได้หมายถึงเลื่อนดั้งแล้ว</p></aside></details>
        </div> : <div className="dan-display-tools" data-export-ignore="true"><div role="group" aria-label="มุมมอง"><button aria-pressed={view==="list"} onClick={()=>setView("list")}>☷ ตาราง</button><button aria-pressed={view==="cards"} onClick={()=>setView("cards")}>▦ การ์ด</button></div><label>แสดงต่อหน้า <select value={per} onChange={e=>{setPer(Number(e.target.value));setPage(1);}}>{[30,50,100].map(n=><option key={n} value={n}>{n} คน</option>)}</select></label><span aria-live="polite">{total ? num((cur-1)*per+1) : 0}–{num(Math.min(cur*per,total))} จาก {num(total)} รายการ</span></div>}
        {!isRanking && (
          <>
            <div className="gt-directory-results">
              <div className="gt-directory-results-heading">
                <h2>{tab === "kyu" ? `ทำเนียบคิว · ${kyuLabel}` : tab === "new" ? "รายชื่อผู้ได้รับการรับรองดั้งใหม่" : tab === "diamond" ? "ดั้งเพชร" : "ทำเนียบดั้งทั้งหมด"}</h2>
                <p aria-live="polite">{num(tab === "all" ? dir.filter((d) => !d.reserved).length : total)} คน</p>
              </div>

            </div>
            <p className="dan-source-note">
              {tab === "new" && latest && <>ประกาศล่าสุด {thaiDate(latest, "long")} · </>}
              {tab === "diamond" && <>ผู้ที่มีเครื่องหมายเพชรในทำเนียบดั้ง · </>}
              {tab === "all" && (board.reserved?.length ?? 0) > 0 && <>มีเลขดั้งที่ประมูลแล้วรอสอบ {num(board.reserved!.length)} เลข · </>}
              {tab === "kyu" ? <>ระดับจากรุ่นคิวที่แข่งล่าสุด ทำเนียบคิวสมาคม หรือนักกีฬาระบุเอง · ข้อมูลจาก </> : <>ข้อมูลจาก </>}<a href={board.source_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--gt-cta)] hover:underline">สมาคมกีฬาหมากล้อมแห่งประเทศไทย</a>
              {board.synced_at && <> · อัปเดต {thaiDate(board.synced_at)}</>}
            </p>
          </>
        )}
        {tab === "rank" && classStats && (
          <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["นักกีฬาทั้งหมด", `${num(classStats.total)} คน`],
              ["Active", `${num(classStats.active)} คน`],
              ["คะแนนสูงสุด", classStats.top === null ? "–" : num(classStats.top)],
              ["คะแนนเฉลี่ย (Active)", classStats.avg === null ? "–" : num(classStats.avg)],
              [`ถึงเกณฑ์ ${Number(level) + 1} ดั้ง`, `${num(classStats.next)} คน`],
            ].map(([k, v], i) => (
              <div key={k} className={`gt-card px-3 py-2.5 ${i === 4 ? "col-span-2 sm:col-span-1" : ""}`}>
                <dt className="text-xs text-[var(--gt-muted)]">{k}</dt>
                <dd className={`gt-num text-lg font-bold ${i === 4 ? "text-[var(--gt-gold-ink)]" : ""}`}>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {tab === "kyu" && !kyuReady ? (
          kyuRes?.key === kyuKey && kyuRes.error
            ? <p role="alert" className="gt-card mt-2 p-6 text-center">โหลดทำเนียบคิวไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</p>
            : <p role="status" className="py-10 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>
        ) : total === 0 ? (
          <div className="gt-card mt-2 px-5 py-8 text-center">
            <p className="font-semibold">ไม่พบรายชื่อที่ตรงกับเงื่อนไข</p>
            <button type="button" onClick={() => { setQ(""); setYear("all"); setLevel("all"); setScope("active"); setKyuLevel("all"); setKyuScope("all"); setPage(1); }} className="gt-outline-btn mt-3 min-h-11 px-5 text-sm font-semibold">ล้างตัวกรอง</button>
          </div>
        ) : tab === "kyu" ? (
          view === "cards" ? <KyuCards rows={kyu!.rows} /> : <KyuTable rows={kyu!.rows} />
        ) : tab === "new" && view === "cards" ? (
          <ul className="dan-directory-cards items-start">
            {news.slice((cur - 1) * per, cur * per).map((a) => <NewDanCard key={a.dan ?? a.name} a={a} />)}
          </ul>
        ) : tab === "rank" ? (
          compact ? <MobileRanking cards={view==="cards"} rows={ranked.slice((cur-1)*per,cur*per)} classRank={level==="all"?null:classRank}/> : view === "cards" ? <RankCards rows={ranked.slice((cur - 1) * per, cur * per)} classRank={level === "all" ? null : classRank} /> : <RankTable rows={ranked.slice((cur - 1) * per, cur * per)} classRank={level === "all" ? null : classRank} mobilePreview={mobilePreview} />
        ) : view === "cards" ? (
          <ul className="dan-directory-cards">
            {dir.slice((cur - 1) * per, cur * per).map((d) => (
              <li className="gt-card dan-player-card" key={d.dan}>
                {!d.reserved && (
                  <div className="dan-card-picture">
                    <AthleteAvatar src={d.photo} name={d.name} zoom variant="portrait" />
                  </div>
                )}
                <div className="dan-card-body">
                  <h3 className="dan-card-name font-bold">{d.reserved ? "เลขดั้งนี้ประมูลแล้ว รอสอบผ่าน" : d.name}</h3>
                  <p>เลขดั้ง {d.dan} · {d.reserved ? "รอรับรอง" : danLabel(d.level)}</p>
                  {d.diamond && <p>💎 ดั้งเพชร</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <DanTable rows={(tab === "new" ? newAsRows : dir).slice((cur - 1) * per, cur * per)} />
        )}
        <div className={mobilePreview ? "dan-preview-pager" : undefined}>
          <Pager page={cur} pages={pages} go={go} />
          {compact && <div className="rank-pages" data-export-ignore="true"><label>แสดงต่อหน้า <select value={per} onChange={e=>{setPer(Number(e.target.value));setPage(1);}}>{[30,50,100].map(n=><option key={n} value={n}>{n} คน</option>)}</select></label><span aria-live="polite">{total ? num((cur-1)*per+1) : 0}–{num(Math.min(cur*per,total))} จาก {num(total)} รายการ</span></div>}
        </div>
        {isRanking && ranking && (
          <details className="dan-ranking-source">
            <summary>เกณฑ์การจัดอันดับและแหล่งข้อมูล</summary>
            <p>
              จัดอันดับเฉพาะผู้ที่ Active (มีผลแข่งใน {ranking.inactive_months} เดือนล่าสุด) · ระดับดั้งจะเปลี่ยนเมื่อสอบผ่าน
              {ranking.as_of && <> · คะแนนถึง {thaiDate(ranking.as_of)}</>}
              {" · "}ข้อมูลจาก <a href={board.source_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--gt-cta)] hover:underline">สมาคมกีฬาหมากล้อมแห่งประเทศไทย</a>
            </p>
          </details>
        )}
      </div>

      </CompetitionPanel>
      <p className="mt-8 text-center text-sm text-[var(--gt-muted)]">
        แตะรูปเพื่อดูภาพใหญ่ · อยากเปลี่ยนรูปของตัวเอง? <Link href="/account/photo" className="font-semibold text-[var(--gt-cta)] hover:underline">เข้าสู่ระบบเพื่อเปลี่ยนรูป</Link>
      </p>
    </div>
  );
}
