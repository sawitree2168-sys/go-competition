"use client";
/* eslint-disable @next/next/no-img-element -- athlete photos come from arbitrary storage URLs */

import EventOrganizer from "@/components/EventOrganizer";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { DEFAULT_AVATAR } from "./MatchCard";
import { shortRank } from "./CrossTable";
import { resultLabel } from "@/lib/competition-day.mjs";
import type { Bye, Match, Person } from "./data";
import type { ResultEvent } from "@/lib/public-site";
import { thaiDate } from "@/lib/division-display";
import PhotoZoom from "@/components/PhotoZoom";
import PhotoCards from "@/components/PhotoCards";
import CompetitionPanel from "@/components/CompetitionPanel";

/** One athlete of the division (from imported registrations, or from the sign-up sheet before import). */
export type AthleteCard = { key: string; id: string | null; name: string; institution: string; rank: string | null; photo: string | null; payment: string | null };

const PAGE = 12;

function payBadge(s: string | null) {
  if (!s) return null;
  if (s === "ชำระเงินแล้ว") return { text: "ชำระแล้ว", cls: "text-[var(--gt-ok)]" };
  if (s.includes("รอตรวจ")) return { text: "รอตรวจสอบ", cls: "text-[var(--gt-warn)]" };
  if (s.includes("ยังไม่")) return { text: "ยังไม่ชำระ", cls: "text-[var(--gt-muted)]" };
  return { text: s.slice(0, 12), cls: "text-[var(--gt-muted)]" };
}

/**
 * แท็บ "นักกีฬา" (approved design 16 Nov 2026): count, search by name/institution, rank filter,
 * card grid (3 per row on desktop, list on phone), pagination, and "ดูประวัติการแข่งขัน" = this athlete's games in this event.
 */
export default function AthleteGrid({ athletes, historicalResults, matches, byes, people, title = "รายชื่อนักกีฬา" }: { title?: string; athletes: AthleteCard[]; historicalResults: ResultEvent[]; matches: Match[]; byes: Bye[]; people: Record<string, Person> }) {
  const [q, setQ] = useState("");
  const [rank, setRank] = useState("all");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"cards" | "list" | "photos">("cards");
  const [open, setOpen] = useState<AthleteCard | null>(null);
  const query = useDeferredValue(q.trim().toLowerCase());
  const ranks = useMemo(() => [...new Set(athletes.map((a) => shortRank(a.rank)).filter(Boolean) as string[])]
    .sort((a, b) => (a.endsWith("d") === b.endsWith("d") ? (a.endsWith("d") ? parseInt(b) - parseInt(a) : parseInt(a) - parseInt(b)) : a.endsWith("d") ? -1 : 1)), [athletes]);
  const filtered = athletes.filter((a) => (!query || `${a.name} ${a.institution}`.toLowerCase().includes(query)) && (rank === "all" || shortRank(a.rank) === rank));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * PAGE, current * PAGE);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <section className="gt-division-athletes mt-4 space-y-3">
      <div className="gt-division-athletes-heading">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-bold"><span aria-hidden="true" className="h-6 w-1.5 rounded-full bg-[var(--gt-brand)]" />นักกีฬา
          <span className="gt-num rounded-full bg-[var(--gt-surface-2)] px-2.5 py-0.5 text-sm font-semibold">{athletes.length} คน</span></h2>
          <p className="text-sm text-[var(--gt-muted)]">รู้จักผู้เข้าแข่งขัน และดูประวัติการแข่งขัน</p>
        </div>
        <div role="group" aria-label="รูปแบบรายชื่อนักกีฬา" className="gt-division-view-toggle">
          <button type="button" onClick={() => setView("cards")} aria-pressed={view === "cards"} className={"min-h-10 rounded-lg px-4 text-sm font-semibold " + (view === "cards" ? "bg-[linear-gradient(120deg,#168bff,#0752bb)] text-white" : "text-[var(--gt-ink)]")}>▦ การ์ด</button>
          <button type="button" onClick={() => setView("list")} aria-pressed={view === "list"} className={"min-h-10 rounded-lg px-4 text-sm font-semibold " + (view === "list" ? "bg-[linear-gradient(120deg,#168bff,#0752bb)] text-white" : "text-[var(--gt-ink)]")}>☷ ตาราง / ลิสต์</button>
          <button type="button" onClick={() => setView("photos")} aria-pressed={view === "photos"} className={"min-h-10 rounded-lg px-4 text-sm font-semibold " + (view === "photos" ? "bg-[linear-gradient(120deg,#168bff,#0752bb)] text-white" : "text-[var(--gt-ink)]")}>▣ การ์ดรูป</button>
        </div>
      </div>
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] px-3">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5 shrink-0 text-[var(--gt-muted)]" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
          <span className="sr-only">ค้นหาชื่อหรือสถาบัน</span>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="ค้นหาชื่อ หรือสถาบัน…" autoComplete="off"
            className="w-full min-w-0 bg-transparent py-3 text-base outline-none placeholder:text-[var(--gt-muted)]" />
        </label>
        {ranks.length > 0 && (
          <select value={rank} onChange={(e) => { setRank(e.target.value); setPage(1); }} aria-label="กรองตามระดับ"
            className="min-h-12 rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] px-2 text-base">
            <option value="all">ทุกระดับ</option>
            {ranks.map((r) => <option key={r} value={r}>{r.replace(/d$/, " Dan").replace(/k$/, " Kyu")}</option>)}
          </select>
        )}
      </div>

      {view === "photos" ? (
        <CompetitionPanel title={`${title} (${filtered.length} คน)`} context={title}>
          <PhotoCards mode="roster" items={filtered.map((a, i) => ({ key: a.key, no: i + 1, name: a.name, institution: a.institution, photo: a.photo,
            rank: shortRank(a.rank)?.replace(/d$/, " Dan").replace(/k$/, " Kyu") ?? null }))} />
        </CompetitionPanel>
      ) : view === "cards" ? (
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {shown.map((a) => {
          const pay = payBadge(a.payment);
          const k = shortRank(a.rank);
          return (
            <li key={a.key} className="gt-card gt-athlete-card flex min-w-0 flex-col gap-0 overflow-hidden p-0">
              <div className="shrink-0 bg-[linear-gradient(180deg,var(--gt-avatar-top),var(--gt-surface-2))] px-2 pb-2 pt-4 sm:py-4">
                <PhotoZoom src={a.photo} name={a.name} className="mx-auto block"><img src={a.photo || DEFAULT_AVATAR} alt="" loading="lazy" onError={(e) => { if (!e.currentTarget.src.endsWith(DEFAULT_AVATAR)) e.currentTarget.src = DEFAULT_AVATAR; }} className={`mx-auto h-20 w-20 sm:h-28 sm:w-28 ${a.photo ? "rounded-lg object-cover" : "object-contain"}`} /></PhotoZoom>
              </div>
              <div className="flex min-w-0 flex-1 flex-col items-center gap-2 px-2.5 py-3 text-center sm:px-3">
                {a.id
                  ? <Link href={`/athletes/${a.id}`} className="block min-h-10 break-words text-sm font-semibold leading-snug hover:underline sm:text-lg" data-athlete-id={a.id}>{a.name}</Link>
                  : <p className="min-h-10 break-words text-sm font-semibold leading-snug sm:text-lg">{a.name}</p>}
                <p className="gt-athlete-institution flex min-h-7 items-start gap-1 break-words text-xs text-[var(--gt-muted)] sm:text-sm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"><path d="M3 21V8l9-5 9 5v13M7 21v-8h10v8M9 9h.01M12 9h.01M15 9h.01" /></svg><span className="min-w-0">{a.institution || "ไม่ระบุสถาบัน"}</span></p>
                <p className="flex flex-wrap items-center justify-center gap-1.5">
                  {k && <span className="rounded-full bg-[var(--gt-surface-2)] px-2.5 py-0.5 text-sm font-bold text-[var(--gt-brand)]">{k.replace(/d$/, " Dan").replace(/k$/, " Kyu")}</span>}
                  {pay && <span className={`text-xs font-semibold ${pay.cls}`}>{pay.text}</span>}
                </p>
                <button type="button" onClick={() => setOpen(a)} className="mt-auto flex min-h-10 w-full items-center justify-center gap-1 rounded-lg border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-2 text-xs font-semibold text-[var(--gt-brand)] sm:text-sm">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0" aria-hidden="true"><path d="M4 20V13M10 20V7M16 20V11M22 20V3" /></svg><span>ดูประวัติการแข่งขัน</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      ) : (
        <div className="gt-athlete-table overflow-hidden rounded-2xl border border-[var(--gt-line)] bg-[var(--gt-surface)]">
          <div className="hidden grid-cols-[40px_54px_minmax(0,1.5fr)_minmax(0,1fr)_92px_138px] items-center gap-3 border-b border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 py-3 text-xs font-semibold text-[var(--gt-muted)] lg:grid">
            <span>ลำดับ</span><span>รูป</span><span>ชื่อ–นามสกุล</span><span>สถาบัน</span><span>ระดับ</span><span>รายละเอียด</span>
          </div>
          <ol className="divide-y divide-[var(--gt-line)]" aria-label="รายชื่อนักกีฬาแบบตารางและลิสต์">
            {shown.map((a, i) => {
              const pay = payBadge(a.payment);
              const k = shortRank(a.rank);
              return (
                <li key={a.key} className="grid grid-cols-[40px_48px_minmax(0,1fr)] items-center gap-2 px-3 py-3 sm:grid-cols-[40px_54px_minmax(0,1fr)_auto] lg:grid-cols-[40px_54px_minmax(0,1.5fr)_minmax(0,1fr)_92px_138px] lg:gap-3">
                  <span className="gt-num text-center text-xs text-[var(--gt-muted)]">{(current - 1) * PAGE + i + 1}</span>
                  <img src={a.photo || DEFAULT_AVATAR} alt="" loading="lazy" onError={(e) => { e.currentTarget.src = DEFAULT_AVATAR; }} className="h-12 w-12 rounded-lg bg-[var(--gt-surface-2)] object-contain" />
                  <div className="min-w-0">
                    {a.id ? <Link href={"/athletes/" + a.id} className="block break-words text-sm font-semibold hover:underline" data-athlete-id={a.id}>{a.name}</Link> : <span className="block break-words text-sm font-semibold">{a.name}</span>}
                    <p className="mt-1 break-words text-xs text-[var(--gt-muted)] lg:hidden">{a.institution || "—"}</p>
                    <div className="mt-1 flex flex-wrap gap-2 lg:hidden">
                      {k && <span className="text-xs font-semibold text-[var(--gt-brand)]">{k.replace(/d$/, " Dan").replace(/k$/, " Kyu")}</span>}
                      {pay && <span className={"text-xs " + pay.cls}>{pay.text}</span>}
                    </div>
                    <button type="button" onClick={() => setOpen(a)} className="mt-2 min-h-9 rounded-lg bg-[var(--gt-surface-2)] px-3 text-xs font-semibold text-[var(--gt-brand)] sm:hidden">ดูประวัติ →</button>
                  </div>
                  <p className="hidden min-w-0 break-words text-xs text-[var(--gt-muted)] lg:block">{a.institution || "—"}</p>
                  <div className="hidden flex-wrap gap-1 lg:flex">
                    {k && <span className="rounded-lg bg-[var(--gt-surface-2)] px-2 py-1 text-xs font-semibold text-[var(--gt-brand)]">{k.replace(/d$/, " Dan").replace(/k$/, " Kyu")}</span>}
                    {pay && <span className={"text-xs " + pay.cls}>{pay.text}</span>}
                  </div>
                  <button type="button" onClick={() => setOpen(a)} className="hidden min-h-10 rounded-lg border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-2 text-xs font-semibold text-[var(--gt-brand)] sm:block">ดูประวัติแข่งขัน →</button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {!filtered.length && <p className="gt-card p-4 text-center text-sm text-[var(--gt-muted)]">ไม่พบนักกีฬาที่ค้นหา</p>}

      {pages > 1 && view !== "photos" && (
        <nav aria-label="เลือกหน้า" className="flex items-center justify-center gap-1.5">
          <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)} aria-label="หน้าก่อน" className="h-11 w-11 rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] disabled:opacity-40">‹</button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === current ? "page" : undefined}
              className={`gt-num h-11 min-w-11 rounded-xl border px-2 font-semibold ${n === current ? "border-[var(--gt-brand)] bg-[var(--gt-brand)] text-white" : "border-[var(--gt-line)] bg-[var(--gt-surface)]"}`}>{n}</button>
          ))}
          <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)} aria-label="หน้าถัดไป" className="h-11 w-11 rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] disabled:opacity-40">›</button>
        </nav>
      )}

      {open && createPortal(<History athlete={open} historicalResults={historicalResults} matches={matches} byes={byes} people={people} onClose={() => setOpen(null)} />,
        (document.querySelector(".gt") as HTMLElement | null) ?? document.body)}
    </section>
  );
}

function History({ athlete, historicalResults, matches, byes, people, onClose }: { athlete: AthleteCard; historicalResults: ResultEvent[]; matches: Match[]; byes: Bye[]; people: Record<string, Person>; onClose: () => void }) {
  const id = athlete.id;
  const nameKey = (name: string) => name.normalize("NFC").replace(/^(?:ด\.?ช\.?|ด\.?ญ\.?|เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง)\s*/, "").replace(/[\s\u200b-\u200d\ufeff]+/g, "").toLowerCase();
  const history = historicalResults.flatMap((event) => event.divisions.flatMap((division) => division.people
    .filter((person) => id && person.athlete_id ? person.athlete_id === id : nameKey(person.full_name) === nameKey(athlete.name))
    .map((person) => ({ event, division: division.division, person }))));
  const rounds = [
    ...matches.filter((m) => id && (m.black_athlete_id === id || m.white_athlete_id === id)).map((m) => {
      const black = m.black_athlete_id === id;
      const opp = black ? m.white_athlete_id : m.black_athlete_id;
      const verdict = m.state !== "verified" ? "รอผล" : m.result_code === "draw" ? "เสมอ" : m.winner_athlete_id === id ? "ชนะ" : "แพ้";
      return { round: m.round_number, board: m.board_number, black, opp, verdict, detail: resultLabel(m) };
    }),
    ...byes.filter((b) => id && b.athlete_id === id).map((b) => ({ round: b.round_number, board: null, black: null, opp: null, verdict: "บาย", detail: "ได้ 1 คะแนน" })),
  ].sort((a, b) => a.round - b.round);
  const tone: Record<string, string> = { ชนะ: "bg-[var(--gt-win-bg)] text-[var(--gt-win-ink)]", แพ้: "bg-[var(--gt-loss-bg)] text-[var(--gt-loss-ink)]", เสมอ: "bg-[var(--gt-gold-soft)] text-[var(--gt-gold-ink)]", บาย: "bg-[var(--gt-surface-2)] text-[var(--gt-brand)]", รอผล: "border border-[var(--gt-line)] text-[var(--gt-muted)]" };
  const points = rounds.reduce((n, r) => n + (r.verdict === "ชนะ" || r.verdict === "บาย" ? 1 : r.verdict === "เสมอ" ? 0.5 : 0), 0);

  return (
    <div role="dialog" aria-modal="true" aria-label={`ประวัติการแข่งขัน ${athlete.name}`} onClick={onClose} className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
      <div onClick={(e) => e.stopPropagation()} className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[var(--gt-surface)] p-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <img src={athlete.photo || DEFAULT_AVATAR} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(DEFAULT_AVATAR)) e.currentTarget.src = DEFAULT_AVATAR; }} className={`h-16 w-16 ${athlete.photo ? "rounded-lg object-cover" : "object-contain"}`} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{athlete.name}</p>
            <p className="text-xs text-[var(--gt-muted)]">สถาบันที่สมัครรายการปัจจุบัน</p>
            <p className="text-sm text-[var(--gt-muted)]">{athlete.institution || "ไม่ระบุสถาบัน"}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="ปิด" className="grid h-11 w-11 place-items-center rounded-full border border-[var(--gt-line)]">✕</button>
        </div>
        <h3 className="mt-4 font-bold">ผลการแข่งขันที่ผ่านมา</h3>
        {!history.length && <p className="mt-2 text-sm text-[var(--gt-muted)]">ยังไม่พบผลการแข่งขันที่ผ่านมาของนักกีฬาคนนี้ในข้อมูลที่บันทึกไว้</p>}
        <ul className="mt-2 space-y-3">
          {history.map(({ event, division, person }) => (
            <li key={`${event.title}-${division}`} className="rounded-xl border border-[var(--gt-line)] p-3">
              <p className="text-xs text-[var(--gt-muted)]">{thaiDate(event.date) ?? "ไม่ระบุวันที่"}</p>
              <p className="mt-1 font-bold">{event.title}</p>
              <EventOrganizer title={event.title} compact />
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--gt-muted)]">สถาบันในรายการนี้: {person.institution?.trim() || "ไม่ระบุในข้อมูลการแข่งขัน"}</p>
              <p className="text-sm text-[var(--gt-muted)]">{division}{person.placing != null ? ` · อันดับ ${person.placing}` : ""}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
                <span className="rounded-lg bg-[var(--gt-win-bg)] px-3 py-1 text-[var(--gt-win-ink)]">ชนะ {person.wins}</span>
                <span className="rounded-lg bg-[var(--gt-loss-bg)] px-3 py-1 text-[var(--gt-loss-ink)]">แพ้ {person.losses}</span>
                {person.byes > 0 && <span className="px-1 py-1">บาย {person.byes}</span>}
              </div>
              {(person.points != null || person.sos != null) && <p className="mt-2 text-sm">{person.points != null ? `คะแนน ${person.points}` : ""}{person.sos != null ? ` · SOS ${person.sos}` : ""}</p>}
              <Link href={`/results?event=${encodeURIComponent(event.title)}`} className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--gt-brand)]">ดูผลการแข่งขันรายการนี้ →</Link>
            </li>
          ))}
        </ul>
        <h3 className="mt-4 font-bold">การแข่งขันในรายการปัจจุบัน <span className="gt-num font-normal text-[var(--gt-muted)]">({points} คะแนน จาก {rounds.length} รอบ)</span></h3>
        {!rounds.length && <p className="mt-2 text-sm text-[var(--gt-muted)]">ยังไม่มีการแข่งขัน</p>}
        <ol className="mt-2 space-y-2">
          {rounds.map((r) => (
            <li key={r.round} className="flex items-center gap-3 rounded-xl border border-[var(--gt-line)] px-3 py-2">
              <span className="gt-num w-14 shrink-0 text-sm font-semibold text-[var(--gt-muted)]">รอบ {r.round}</span>
              <span className="min-w-0 flex-1 text-sm">
                {r.opp ? <>
                  <span className="block truncate font-semibold">พบ {people[r.opp]?.name ?? "ผู้เข้าแข่งขัน"}</span>
                  <span className="block truncate text-xs text-[var(--gt-muted)]">โต๊ะ {r.board ?? "–"} · ถือ{r.black ? "ดำ" : "ขาว"}{r.detail ? ` · ${r.detail}` : ""}</span>
                </> : <span className="text-[var(--gt-muted)]">{r.detail}</span>}
              </span>
              <span className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-bold ${tone[r.verdict]}`}>{r.verdict}</span>
            </li>
          ))}
        </ol>
        {athlete.id && (
          <Link href={`/athletes/${athlete.id}`} className="gt-cta-btn mt-4 flex min-h-12 items-center justify-center gap-1">ดูโปรไฟล์และสถิติทุกรายการ →</Link>
        )}
      </div>
    </div>
  );
}
