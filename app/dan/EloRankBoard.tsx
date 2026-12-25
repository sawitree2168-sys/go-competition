"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AthleteAvatar from "@/components/AthleteAvatar";
import CompetitionPanel from "@/components/CompetitionPanel";
import MenuIcon from "@/components/MenuIcon";
import { fmtScore, kyuBand, thaiDate } from "@/lib/elo-admin.mjs";
import { Pager } from "./DanBoard";
import { Delta, SingleLineName } from "./RankTable";

/** One kyu player with an approved ELO score; scores are in points. */
export type EloRow = { go: string; name: string; score: number; delta: number | null; kyu: number | null; source: string | null; photo: string | null; event: string | null; date: string | null; published: string };
type Ranked = EloRow & { rank: number; levelRank: number };

const norm = (s: string) => s.toLowerCase().replace(/[\s\u200b-\u200d\ufeff-]+/g, "");
const levelLabel = (kyu: number | null) => (kyu === null ? "ไม่ระบุ" : `${kyu} คิว`);
const band = (kyu: number | null) => { const b = kyu === null ? null : kyuBand(kyu); return b ? (b.hi === null ? `${b.lo} ขึ้นไป` : `${b.lo}–${b.hi - 1}`) : "–"; };
const profile = (go: string) => `/athletes/history/${encodeURIComponent(go)}`;

/** Kyu ranking in the same list / card / table pattern as the dan ranking. Equal scores share a rank. */
export default function EloRankBoard({ rows }: { rows: EloRow[] | null }) {
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("all"); // "all" | "none" = ไม่ระบุ | "1".."15"
  const [view, setView] = useState<"list" | "cards">("list");
  const [page, setPage] = useState(1);
  const [per, setPer] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 959px)");
    const sync = () => setNarrow(media.matches);
    sync(); media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const ranked = useMemo<Ranked[]>(() => {
    const list = [...(rows ?? [])].sort((a, b) => b.score - a.score || a.go.localeCompare(b.go));
    const place = (xs: EloRow[]) => { const at = new Map<string, number>(); xs.forEach((r, i) => at.set(r.go, i > 0 && xs[i - 1].score === r.score ? at.get(xs[i - 1].go)! : i + 1)); return at; };
    const all = place(list);
    const inLevel = new Map<string, number>();
    for (const k of new Set(list.map((r) => r.kyu))) place(list.filter((r) => r.kyu === k)).forEach((v, g) => inLevel.set(g, v));
    return list.map((r) => ({ ...r, rank: all.get(r.go)!, levelRank: inLevel.get(r.go)! }));
  }, [rows]);
  const levels = useMemo(() => {
    const n = new Map<number | null, number>();
    for (const r of ranked) n.set(r.kyu, (n.get(r.kyu) ?? 0) + 1);
    return [...n].sort((a, b) => (a[0] ?? 99) - (b[0] ?? 99));
  }, [ranked]);

  if (!rows) return <p role="alert" className="gt-card p-6">ยังโหลดอันดับคะแนน RATING POINT ไม่ได้ กรุณาลองใหม่อีกครั้ง</p>;
  if (!rows.length) return <p className="gt-card p-6 text-center">ยังไม่มีคะแนน RATING POINT ที่เผยแพร่</p>;

  const byLevel = level !== "all";
  const found = ranked.filter((r) => (!byLevel || String(r.kyu ?? "none") === level) && (!q.trim() || norm(r.name + " " + r.go).includes(norm(q))));
  const pages = Math.max(1, Math.ceil(found.length / per));
  const cur = Math.min(page, pages);
  const shown = found.slice((cur - 1) * per, cur * per);
  const pos = (r: Ranked) => (byLevel ? r.levelRank : r.rank);
  const updated = thaiDate(rows.reduce((m, r) => (r.published > m ? r.published : m), rows[0].published));
  const detail = ranked.find((r) => r.go === open);
  const table = !narrow && view === "list";
  const go = (p: number) => { setPage(p); document.getElementById("elo-results")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const levelName = level === "all" ? "ทุกระดับคิว" : level === "none" ? "ไม่ระบุระดับ" : `${level} คิว`;

  return (
    <div className="dan-board compact-rank elo-board">
      <div className="gt-directory-tools gt-dan-tools">
        <label className="gt-directory-search relative block">
          <span className="sr-only">ค้นหาชื่อหรือรหัส GO</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--gt-muted)]" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="ค้นหาชื่อ หรือรหัส GO…"
            className="block min-h-12 w-full rounded-full border border-[var(--gt-dash-panel-line)] bg-[var(--gt-dash-panel)] pl-12 pr-4 text-base outline-none focus:border-[var(--gt-cta)] focus:ring-2 focus:ring-[var(--gt-cta)]/25" />
        </label>
        <label className="elo-level">
          <span className="sr-only">ระดับคิว</span>
          <select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }}>
            <option value="all">ทุกระดับคิว</option>
            {levels.map(([k, n]) => <option key={k ?? "none"} value={k ?? "none"}>{levelLabel(k)} ({n} คน)</option>)}
          </select>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </label>
      </div>

      <CompetitionPanel className="rank-panel" title="อันดับคะแนน RATING POINT ระดับคิว" context={`GO TOURNAMENT · อันดับคะแนน RATING POINT · ${levelName} · หน้าที่ ${cur}`}>
        <div id="elo-results" className="dan-results scroll-mt-20">
          <div className="rank-strip" data-export-ignore="true">
            <div><strong aria-live="polite">ผู้มีคะแนน {found.length} คน</strong>
              <div role="group" aria-label="มุมมอง"><button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>☷ {narrow ? "ลิสต์" : "ตาราง"}</button><button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>▦ การ์ด</button></div></div>
            <details><summary><span>อัปเดต {updated}</span><span>ⓘ วิธีคิดคะแนน</span></summary>
              <aside className="dan-help"><strong>คะแนน RATING POINT ใช้ดูพัฒนาการ ไม่ใช้กำหนดรุ่น</strong>
                <p>แสดงเฉพาะคะแนนที่อนุมัติให้เผยแพร่ และยังไม่ครบทุกรายการแข่งขัน · คะแนนเท่ากันใช้อันดับเดียวกัน · ▲▼ คือคะแนนที่เปลี่ยนจากรายการล่าสุด</p>
                <p>ขึ้นระดับเมื่อได้ที่ 1–3 หรือสอบวัดระดับฝีมือผ่านเท่านั้น · ผู้ที่เป็นดั้งแล้วดูอันดับที่ “ระดับดั้ง” (GAT POINT ของสมาคม)</p>
                <p><Link href="/elo-rating">ดูกติกาและทดลองคำนวณคะแนน ›</Link></p></aside></details>
          </div>

          {!shown.length ? (
            <div className="gt-card mt-2 px-5 py-8 text-center">
              <p className="font-semibold">ไม่พบรายชื่อที่ตรงกับเงื่อนไข</p>
              <button type="button" onClick={() => { setQ(""); setLevel("all"); setPage(1); }} className="gt-outline-btn mt-3 min-h-11 px-5 text-sm font-semibold">ล้างตัวกรอง</button>
            </div>
          ) : table ? (
            <div className="dan-rank-table" data-mobile-preview="false">
              <div className="dan-rank-head" aria-hidden="true"><span>{byLevel ? "อันดับรุ่น" : "อันดับ"}</span><span>นักกีฬา</span><span>ระดับฝีมือ</span><span>คะแนน RATING POINT</span><span>เปลี่ยนแปลง</span><span>เกณฑ์คะแนนระดับ</span><span>รายการล่าสุด</span></div>
              <ol className="dan-rank-list" aria-label="อันดับคะแนน RATING POINT ระดับคิว">
                {shown.map((r) => (
                  <li key={r.go} className="dan-rank-row" data-podium={pos(r) <= 3 ? pos(r) : undefined}>
                    <div className="dan-rank-position gt-num"><span className="dan-rank-medal"><span className="sr-only">อันดับ </span>{pos(r)}</span></div>
                    <div className="dan-rank-athlete">
                      <div className="dan-rank-photo"><AthleteAvatar src={r.photo} name={r.name} zoom className="dan-rank-avatar" /></div>
                      <div className="dan-rank-identity"><div className="dan-rank-name"><Link href={profile(r.go)} className="hover:underline">{r.name}</Link></div><span className="dan-rank-id gt-num">{r.go}</span></div>
                    </div>
                    <div className="dan-rank-level"><span className="dan-rank-tag dan-rank-level-badge gt-num">{levelLabel(r.kyu)}</span></div>
                    <div className="dan-rank-score gt-num"><span className="sr-only">คะแนน </span><MenuIcon name="trophy" className="dan-rank-trophy" />{fmtScore(r.score)}</div>
                    <div className="dan-rank-delta gt-num"><Delta value={r.delta} /></div>
                    <div className="elo-cell gt-num">{band(r.kyu)}</div>
                    <div className="elo-cell">{r.date ? thaiDate(r.date) : "–"}{r.event && <small>{r.event}</small>}</div>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <ol className={view === "cards" ? "score-items tiles" : "score-items"} aria-label="อันดับคะแนน RATING POINT ระดับคิว">
              {shown.map((r) => (
                <li key={r.go} data-place={pos(r)}>
                  <div className="score-photo"><AthleteAvatar src={r.photo} name={r.name} zoom variant="portrait" /></div>
                  <button type="button" aria-haspopup="dialog" onClick={() => setOpen(r.go)}>
                    <span className="position"><span className="sr-only">อันดับ</span>{pos(r)}</span>
                    <span className="identity"><SingleLineName name={r.name} /><small><span className="skill">{view === "list" && r.kyu !== null && "ระดับฝีมือ "}{levelLabel(r.kyu)}</span>{view === "list" && <span>{r.go}</span>}</small></span>
                    <span className="points"><strong>{fmtScore(r.score)}</strong><Delta value={r.delta} /></span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <Pager page={cur} pages={pages} go={go} />
          <div className="rank-pages" data-export-ignore="true"><label>แสดงต่อหน้า <select value={per} onChange={(e) => { setPer(Number(e.target.value)); setPage(1); }}>{[30, 50, 100].map((n) => <option key={n} value={n}>{n} คน</option>)}</select></label><span>{found.length ? (cur - 1) * per + 1 : 0}–{Math.min(cur * per, found.length)} จาก {found.length} คน</span></div>
        </div>
      </CompetitionPanel>
      <p className="mt-6 text-center text-sm text-[var(--gt-muted)]">แตะรูปเพื่อดูภาพใหญ่ · ยังไม่มีรูปของตัวเอง? <Link href="/account/photo" className="font-semibold text-[var(--gt-cta)] hover:underline">เข้าสู่ระบบเพื่อใส่รูป</Link></p>

      {detail && <dialog ref={(el) => { if (el && !el.open) el.showModal(); }} onCancel={() => setOpen(null)} className="rank-info" aria-label={detail.name}>
        <header><div><h3>{detail.name}</h3><p>ระดับฝีมือ {levelLabel(detail.kyu)} · {detail.go}</p></div><button type="button" aria-label="ปิด" onClick={() => setOpen(null)}>✕</button></header>
        <dl>
          <div className="key"><dt>อันดับระดับคิว</dt><dd>{detail.rank}</dd></div>
          <div className="key"><dt>คะแนน RATING POINT</dt><dd>{fmtScore(detail.score)}</dd></div>
          {detail.kyu !== null && <><div><dt>อันดับใน {levelLabel(detail.kyu)}</dt><dd>{detail.levelRank}</dd></div>
            <div className="gold"><dt>เกณฑ์คะแนน {levelLabel(detail.kyu)}</dt><dd>{band(detail.kyu)}</dd></div></>}
          {detail.date && <div className="wide"><dt>รายการล่าสุด</dt><dd>{thaiDate(detail.date)}{detail.event && <small>{detail.event}</small>}</dd></div>}
        </dl>
        <footer><Link href={profile(detail.go)}>ดูโปรไฟล์และกราฟคะแนน →</Link></footer>
      </dialog>}
    </div>
  );
}
