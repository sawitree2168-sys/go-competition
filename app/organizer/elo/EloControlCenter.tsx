"use client";
// ศูนย์ควบคุม ELO Rating — ผู้ดูแลระบบเท่านั้น (ขั้นตอนที่ 8, 17 ธ.ค. 2569)
// • คะแนนทั้งหมดเป็น "ฉบับร่าง" จาก gt_elo_internal ไม่แสดงในหน้าสาธารณะ
// • หน้านี้ไม่เปลี่ยนระดับนักกีฬา และไม่เกี่ยวกับการสมัคร/ล็อกรุ่น 10 วัน
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import Gate from "../_lib/Gate";
import { isPlatformAdmin, staffDb, useStaff } from "../_lib/staff";
import AthleteAvatar from "@/components/AthleteAvatar";
import {
  eloErrorMessage, filterAthletes, levelLabel, fmtDelta, fmtScore, levelByScore, sortAthletes, SORTS, thaiDate, thaiDateTime, versionLabels,
} from "@/lib/elo-admin.mjs";
import "./elo-control.css";

type Run = {
  run_id: string; created_at: string; rules_version: string; notes: string; match_count: number; event_count: number;
  athlete_count: number; source_run_id: string | null; params: { events?: string[] | null; until?: string | null } | null;
  created_by: string; selected: boolean; top_score: number; avg_score: number;
};
type History = { id: number; previous_run_id: string | null; next_run_id: string; reason: string; changed_at: string; actor: string };
type EventRow = { event_id: string; event_date: string; title: string; matches: number; divisions: number; athletes: number };
type Overview = { selected_run: string; selected_at: string; published: boolean; runs: Run[]; history: History[]; events: EventRow[] };
type Athlete = {
  go_id: string; name: string; photo: string | null; level: string | null; score: number; seed: number; rank: number;
  first_event_date: string; events: number; wins: number; losses: number; last_event_date: string;
};
type Game = { division: string; round: string; opponent: string; opponent_name: string; opponent_before: number; won: boolean; points: number };
type AthleteEvent = { event_id: string; event_date: string; title: string; before: number; delta: number; floor: number; after: number; wins: number; losses: number; games: Game[] | null };
type Detail = { go_id: string; name: string; photo?: string | null; run_id: string; score: number | null; seed: number | null; events: AthleteEvent[]; versions: { run_id: string; created_at: string; score: number | null }[] };
type Compare = {
  a: string; b: string; total: number; same: number; changed: number; only_a: number; only_b: number; matches_a: number; matches_b: number;
  rows: { go_id: string; name: string; photo?: string | null; score_a: number | null; score_b: number | null; rank_a: number | null; rank_b: number | null; diff: number | null }[];
};

const TABS = [
  { id: "athletes", label: "นักกีฬา", icon: "👤" },
  { id: "events", label: "รายการแข่ง", icon: "🏆" },
  { id: "versions", label: "เวอร์ชัน · ย้อนคืน", icon: "🕘" },
  { id: "recalc", label: "คำนวณย้อนหลัง", icon: "🔁" },
  { id: "compare", label: "เปรียบเทียบ", icon: "⚖" },
  { id: "publish", label: "อนุมัติ · เผยแพร่", icon: "🔒" },
] as const;
type Tab = (typeof TABS)[number]["id"];
/** One line under the menu: what this tab is for and whether anything must be done there. */
const TAB_HELP: Record<Tab, string> = {
  athletes: "ดูคะแนนของแต่ละคน · ดูอย่างเดียว กดได้ ไม่มีอะไรเปลี่ยน",
  events: "ดูว่าคะแนนมาจากงานแข่งไหนบ้าง · ดูอย่างเดียว",
  versions: "เลือกชุดคะแนนที่จะใช้ หรือย้อนกลับไปชุดเดิม · คนทั่วไปยังไม่เห็น",
  recalc: "ใช้เมื่อมีผลแข่งเพิ่มหรือแก้ผล · ได้ชุดใหม่ ชุดเดิมไม่หาย",
  compare: "ดูว่าคะแนนใครเปลี่ยนเท่าไหร่ก่อนเผยแพร่ · ดูอย่างเดียว",
  publish: "ขั้นสุดท้าย · กดแล้วทุกคนเห็นคะแนนชุดใหม่บนเว็บ",
};

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const db = staffDb();
  if (!db) throw new Error("NO_DB");
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

function Control() {
  const staff = useStaff();
  const allowed = isPlatformAdmin(staff);
  const [ov, setOv] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("athletes");
  const [viewRun, setViewRun] = useState<string>("");
  const [open, setOpen] = useState<string | null>(null);
  const [compareSeed, setCompareSeed] = useState<{ a: string; b: string } | null>(null);
  const [pub, setPub] = useState<PublicationStatus["last_action"] | undefined>(undefined);
  const [startPick, setStartPick] = useState<string | null>(null);
  const go = (t: Tab, pick: string | null = null) => { setStartPick(pick); setTab(t); requestAnimationFrame(() => document.getElementById("elo-cc-work")?.scrollIntoView({ behavior: "smooth", block: "start" })); };

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await rpc<Overview>("gt_admin_elo_overview_v1");
      setOv(data);
      setViewRun(data.selected_run); // also after a change, so the list shows the set now in use
      setPub((await rpc<PublicationStatus>("gt_admin_elo_publication_status_v1")).last_action);
    } catch (e) {
      setError(eloErrorMessage(e instanceof Error ? e.message : ""));
    }
  }, []);
  useEffect(() => { if (allowed) queueMicrotask(() => void load()); }, [allowed, load]);

  const labels = useMemo(() => versionLabels(ov?.runs ?? []), [ov]);
  const closeDialog = useCallback(() => setOpen(null), []);
  if (!allowed) return <div className="elo-cc"><p className="elo-cc-deny" role="alert">หน้านี้สำหรับผู้ดูแลระบบ (เจ้าของระบบ / แอดมิน) เท่านั้น</p></div>;

  const selected = ov?.runs.find((r) => r.selected);
  return (
    <div className="elo-cc">
      <header className="elo-cc-hero">
        <div className="elo-cc-hero-top">
          <div>
            <p className="elo-cc-eyebrow">GO TOURNAMENT · แอดมิน</p>
            <h1>ศูนย์ควบคุม RATING POINT</h1>
          </div>
          <span className="elo-cc-draft">พื้นที่จัดการคะแนนฉบับร่าง</span>
        </div>
        <div className="elo-cc-kpis">
          <div><b>{selected ? selected.athlete_count.toLocaleString("en-US") : "…"}</b><span>นักกีฬา</span></div>
          <div><b>{selected ? selected.match_count.toLocaleString("en-US") : "…"}</b><span>กระดาน</span></div>
          <div><b>{selected ? selected.event_count : "…"}</b><span>รายการแข่ง</span></div>
          <div><b>{selected ? labels[selected.run_id] : "…"}</b><span>เวอร์ชันใช้งาน</span></div>
        </div>
        <ul className="elo-cc-guard">
          <li>คะแนนฉบับร่างเห็นเฉพาะผู้ดูแลระบบ · เผยแพร่แยกตามการอนุมัติ</li>
          <li>ไม่เปลี่ยนระดับนักกีฬาอัตโนมัติ</li>
          <li>ไม่เกี่ยวกับกติกาล็อกรุ่น 10 วัน</li>
          <li>ไม่มีการลบข้อมูล · ทุกการเปลี่ยนเวอร์ชันมีบันทึก</li>
        </ul>
      </header>

      {error && <p className="elo-cc-error" role="alert">{error} <button type="button" onClick={() => void load()}>ลองใหม่</button></p>}

      {ov && pub !== undefined && <TodoBox ov={ov} pub={pub} labels={labels} go={go} onCompare={(a, b) => { setCompareSeed({ a, b }); go("compare"); }} />}

      <nav className="elo-cc-tabs" aria-label="เมนูศูนย์ควบคุม">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => { setStartPick(null); setTab(t.id); }}><span aria-hidden="true">{t.icon}</span>{t.label}</button>
        ))}
      </nav>
      <p id="elo-cc-work" className="elo-cc-help">{TAB_HELP[tab]}</p>

      {!ov ? <p className="elo-cc-muted">กำลังโหลดคะแนนฉบับร่าง…</p> : <>
        {tab === "athletes" && <AthletesTab ov={ov} labels={labels} run={viewRun} setRun={setViewRun} onOpen={setOpen} />}
        {tab === "events" && <EventsTab ov={ov} />}
        {tab === "versions" && <VersionsTab key={startPick ?? "all"} startPick={startPick} ov={ov} labels={labels} reload={load} onCompare={(a, b) => { setCompareSeed({ a, b }); setTab("compare"); }} />}
        {tab === "recalc" && <RecalcTab ov={ov} labels={labels} reload={load} onCompare={(a, b) => { setCompareSeed({ a, b }); setTab("compare"); }} />}
        {tab === "compare" && <CompareTab key={compareSeed ? compareSeed.a + compareSeed.b : "default"} ov={ov} labels={labels} seed={compareSeed} onOpen={setOpen} />}
        {tab === "publish" && <PublishTab ov={ov} labels={labels} reload={load} />}
      </>}

      {open && <AthleteDialog goId={open} run={viewRun || ov?.selected_run || ""} labels={labels} onClose={closeDialog} />}
      <p className="elo-cc-foot"><Link href="/organizer">← กลับหน้าผู้จัดการแข่งขัน</Link> · <Link href="/elo-rating">กติกาคะแนน (หน้าสาธารณะ)</Link></p>
    </div>
  );
}

/** "ตอนนี้ต้องทำอะไร": reads the real state, so it never asks for a step that is already done. */
function TodoBox({ ov, pub, labels, go, onCompare }: { ov: Overview; pub: PublicationStatus["last_action"]; labels: Record<string, string>; go: (t: Tab, pick?: string | null) => void; onCompare: (a: string, b: string) => void }) {
  const newest = ov.runs.reduce((m, r) => (r.created_at > m.created_at ? r : m), ov.runs[0]);
  // a set made after the last choice has not been looked at yet; an older one was already decided on
  const waiting = newest && !newest.selected && newest.created_at > ov.selected_at ? newest : null;
  const live = pub?.action === "publish" ? pub.run_id : null;
  const unpublished = live !== ov.selected_run;
  const step = waiting ? 1 : unpublished ? 2 : 0;
  if (!step) return (
    <section className="elo-cc-todo is-done" aria-label="สิ่งที่ต้องทำ"><h2>✅ ตอนนี้ไม่ต้องทำอะไร</h2><p>เว็บแสดงคะแนนชุด {labels[ov.selected_run]} ซึ่งเป็นชุดที่เลือกไว้แล้ว</p></section>
  );
  const target = labels[(waiting ?? ov.runs.find((r) => r.selected))!.run_id];
  return (
    <section className="elo-cc-todo" aria-label="สิ่งที่ต้องทำ">
      <h2>📌 ต้องทำ {step === 1 ? "2 ขั้น" : "อีก 1 ขั้น"} · คะแนนชุด {target}</h2>
      {waiting && <p>{waiting.notes.split(" · ")[0]}</p>}
      <ol>
        <li className={step === 1 ? "now" : "ok"}><b>{step === 1 ? "1" : "✓"}</b><span>{step === 1 ? <>เลือกใช้ชุด {target}<small>กดปุ่มนี้ → กด “ยืนยัน”</small></> : `เลือกชุด ${target} แล้ว`}</span>
          {waiting && <button type="button" className="elo-cc-btn" onClick={() => go("versions", waiting.run_id)}>ทำขั้นที่ 1</button>}</li>
        <li className={step === 2 ? "now" : ""}><b>2</b><span>เผยแพร่ให้ทุกคนเห็น{step === 2 && <small>กดปุ่มนี้ → ติ๊กช่อง ✓ → กด “อนุมัติและเผยแพร่”</small>}</span>
          {step === 2 && <button type="button" className="elo-cc-btn" onClick={() => go("publish")}>ทำขั้นที่ 2</button>}</li>
      </ol>
      <p className="elo-cc-todo-foot">{waiting && <button type="button" onClick={() => onCompare(ov.selected_run, waiting.run_id)}>ดูก่อนว่าคะแนนใครเปลี่ยน</button>} ไม่รีบ · ยังไม่ทำ เว็บก็แสดงคะแนนเดิม · ย้อนกลับได้</p>
    </section>
  );
}

function RunSelect({ runs, labels, value, onChange, label }: { runs: Run[]; labels: Record<string, string>; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="elo-cc-field">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {runs.map((r) => <option key={r.run_id} value={r.run_id}>{labels[r.run_id]}{r.selected ? " (ใช้อยู่)" : ""} · {thaiDateTime(r.created_at)} · {r.match_count} กระดาน</option>)}
      </select>
    </label>
  );
}

function AthletesTab({ ov, labels, run, setRun, onOpen }: { ov: Overview; labels: Record<string, string>; run: string; setRun: (v: string) => void; onOpen: (g: string) => void }) {
  const [list, setList] = useState<Athlete[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("score");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [shown, setShown] = useState(48);
  useEffect(() => {
    let live = true;
    queueMicrotask(() => { if (live) { setList(null); setError(""); } });
    rpc<Athlete[]>("gt_admin_elo_athletes_v1", { p_run: run || null })
      .then((d) => { if (live) setList(d); })
      .catch((e) => { if (live) setError(eloErrorMessage(e.message)); });
    return () => { live = false; };
  }, [run]);
  const rows = useMemo(() => sortAthletes(filterAthletes(list ?? [], q), sort) as Athlete[], [list, q, sort]);
  const viewingOther = run && run !== ov.selected_run;
  return (
    <section className="elo-cc-panel" aria-labelledby="elo-ath-h">
      <h2 id="elo-ath-h">คะแนนฉบับร่างของนักกีฬา</h2>
      <div className="elo-cc-tools">
        <label className="elo-cc-field elo-cc-search">ค้นหาชื่อ หรือ GO ID
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(48); }} placeholder="เช่น ณธรรศ หรือ GO160260826" />
        </label>
        <label className="elo-cc-field">เรียงตาม
          <select value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select>
        </label>
        <RunSelect runs={ov.runs} labels={labels} value={run} onChange={setRun} label="ดูเวอร์ชัน" />
        <div className="elo-cc-switch" role="group" aria-label="รูปแบบการแสดง">
          <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>การ์ด</button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>ตาราง</button>
        </div>
      </div>
      {viewingOther && <p className="elo-cc-note">กำลังดู {labels[run]} ซึ่งไม่ใช่เวอร์ชันที่ใช้อยู่ ({labels[ov.selected_run]})</p>}
      {error && <p className="elo-cc-error" role="alert">{error}</p>}
      {!list ? <p className="elo-cc-muted">กำลังโหลด…</p> : <>
        <p className="elo-cc-muted">พบ {rows.length.toLocaleString("en-US")} จาก {list.length.toLocaleString("en-US")} คน · แตะชื่อเพื่อดูประวัติคะแนน</p>
        {view === "cards" ? (
          <ul className="elo-cc-cards">
            {rows.slice(0, shown).map((a) => (
              <li key={a.go_id}>
                <button type="button" className="elo-cc-card" onClick={() => onOpen(a.go_id)}>
                  <span className="elo-cc-rank">#{a.rank}</span>
                  <span className="elo-cc-photo"><AthleteAvatar src={a.photo} name={a.name} variant="portrait" /></span>
                  <span className="elo-cc-card-main">
                    <b>{a.name}</b>
                    <small>{a.go_id} · ระดับในระบบ {levelLabel(a.level)}</small>
                    <small>{a.wins}ชนะ {a.losses}แพ้ · {a.events} รายการ · ล่าสุด {thaiDate(a.last_event_date)}</small>
                  </span>
                  <span className="elo-cc-score"><b>{fmtScore(a.score)}</b><small className={a.score - a.seed >= 0 ? "up" : "down"}>{fmtDelta(a.score - a.seed)}</small></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <table className="elo-cc-table">
            <thead><tr><th scope="col">#</th><th scope="col">นักกีฬา</th><th scope="col">คะแนน</th><th scope="col" className="hide-sm">เริ่มต้น</th><th scope="col">ชนะ-แพ้</th><th scope="col" className="hide-sm">ระดับตามคะแนน*</th></tr></thead>
            <tbody>
              {rows.slice(0, shown).map((a) => (
                <tr key={a.go_id}>
                  <td>{a.rank}</td>
                  <td><span className="elo-cc-person"><span className="elo-cc-photo sm"><AthleteAvatar src={a.photo} name={a.name} variant="portrait" zoom /></span><span><button type="button" className="elo-cc-link" onClick={() => onOpen(a.go_id)}>{a.name}</button><small>{a.go_id}</small></span></span></td>
                  <td><b>{fmtScore(a.score)}</b><small className={a.score - a.seed >= 0 ? "up" : "down"}>{fmtDelta(a.score - a.seed)}</small></td>
                  <td className="hide-sm">{fmtScore(a.seed)}</td>
                  <td>{a.wins}-{a.losses}</td>
                  <td className="hide-sm">{levelByScore(a.score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > shown && <button type="button" className="elo-cc-more" onClick={() => setShown((n) => n + 96)}>แสดงเพิ่ม ({rows.length - shown} คน)</button>}
        {view === "table" && <p className="elo-cc-muted">* ระดับตามคะแนนเป็นข้อมูลอ้างอิงเท่านั้น ระบบไม่เปลี่ยนระดับนักกีฬาให้</p>}
      </>}
    </section>
  );
}

function AthleteDialog({ goId, run, labels, onClose }: { goId: string; run: string; labels: Record<string, string>; onClose: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    rpc<Detail>("gt_admin_elo_athlete_v1", { p_go_id: goId, p_run: run || null })
      .then((x) => { if (live) setD(x); })
      .catch((e) => { if (live) setError(eloErrorMessage(e.message)); });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => { live = false; window.removeEventListener("keydown", key); };
  }, [goId, run, onClose]);
  return (
    <div className="elo-cc-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="elo-cc-dialog" role="dialog" aria-modal="true" aria-labelledby="elo-dlg-h">
        <button type="button" className="elo-cc-close" aria-label="ปิด" onClick={onClose}>×</button>
        {error && <p className="elo-cc-error" role="alert">{error}</p>}
        {!d ? <p className="elo-cc-muted">กำลังโหลดประวัติคะแนน…</p> : <>
          <div className="elo-cc-person big"><span className="elo-cc-photo lg"><AthleteAvatar src={d.photo} name={d.name} variant="portrait" zoom /></span><span><h2 id="elo-dlg-h">{d.name}</h2>
          <span className="elo-cc-muted">{d.go_id} · {labels[d.run_id] ?? ""}</span></span></div>
          <div className="elo-cc-kpis small">
            <div><b>{fmtScore(d.score)}</b><span>คะแนนร่าง</span></div>
            <div><b>{fmtScore(d.seed)}</b><span>คะแนนเริ่มต้น</span></div>
            <div><b>{d.score != null && d.seed != null ? fmtDelta(d.score - d.seed) : "—"}</b><span>เปลี่ยนแปลง</span></div>
            <div><b>{levelByScore(d.score ?? NaN)}</b><span>ระดับอ้างอิง*</span></div>
          </div>
          <h3>ประวัติคะแนนรายรายการ</h3>
          {d.events.length === 0 && <p className="elo-cc-muted">ไม่มีผลในเวอร์ชันนี้</p>}
          <ol className="elo-cc-timeline">
            {d.events.map((e) => (
              <li key={e.event_id}>
                <div className="elo-cc-ev-head">
                  <b>{e.title}</b><small>{thaiDate(e.event_date)} · {e.wins} ชนะ {e.losses} แพ้</small>
                  <span className="elo-cc-flow">{fmtScore(e.before)} <i className={e.delta >= 0 ? "up" : "down"}>{fmtDelta(e.delta)}</i>{e.floor > 0 && <i className="floor">ฐานขั้นต่ำ +{fmtScore(e.floor)}</i>} → <b>{fmtScore(e.after)}</b></span>
                </div>
                <ul className="elo-cc-games">
                  {(e.games ?? []).map((g, i) => (
                    <li key={i} className={g.won ? "won" : "lost"}>
                      <span className="r">{g.division} · รอบ {g.round}</span>
                      <span className="o">{g.won ? "ชนะ" : "แพ้"} {g.opponent_name} <small>({fmtScore(g.opponent_before)})</small></span>
                      <span className="p">{fmtDelta(g.points)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {d.versions.length > 1 && <>
            <h3>คะแนนในแต่ละเวอร์ชัน</h3>
            <ul className="elo-cc-versions">{d.versions.map((v) => <li key={v.run_id}><span>{labels[v.run_id]}</span><b>{fmtScore(v.score ?? NaN)}</b></li>)}</ul>
          </>}
          <p className="elo-cc-muted">คะแนนตรึงตอนเริ่มแต่ละรายการ · ฐานขั้นต่ำ 10 คะแนนเมื่อเคยถึง 10 แล้ว · ไม่เปลี่ยนระดับนักกีฬา</p>
        </>}
      </div>
    </div>
  );
}

function EventsTab({ ov }: { ov: Overview }) {
  return (
    <section className="elo-cc-panel" aria-labelledby="elo-ev-h">
      <h2 id="elo-ev-h">รายการแข่งในเวอร์ชันที่ใช้อยู่</h2>
      <ul className="elo-cc-events">
        {ov.events.map((e) => (
          <li key={e.event_id}>
            <b>{e.title}</b>
            <small>{thaiDate(e.event_date)} · {e.event_id}</small>
            <span><i>{e.matches}</i> กระดาน</span><span><i>{e.divisions}</i> รุ่น</span><span><i>{e.athletes}</i> คน</span>
          </li>
        ))}
      </ul>
      <p className="elo-cc-muted">รวม {ov.events.reduce((s, e) => s + e.matches, 0).toLocaleString("en-US")} กระดาน · ข้อมูลต้นทางจากประวัติการแข่งขันกลางที่ตรวจแล้ว</p>
    </section>
  );
}

function VersionsTab({ startPick, ov, labels, reload, onCompare }: { startPick: string | null; ov: Overview; labels: Record<string, string>; reload: () => Promise<void>; onCompare: (a: string, b: string) => void }) {
  const [pick, setPick] = useState<string | null>(startPick);
  const [reason, setReason] = useState(() => ov.runs.find((r) => r.run_id === startPick)?.notes.split(" · ")[0] ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const selectedCreated = ov.runs.find((r) => r.selected)?.created_at ?? "";
  async function apply() {
    if (!pick) return;
    const older = (ov.runs.find((r) => r.run_id === pick)?.created_at ?? "") < selectedCreated;
    if (!window.confirm(`${older ? "ย้อนคืน" : "เปลี่ยน"}คะแนนฉบับร่างไปใช้ ${labels[pick]} ?\nคะแนนยังเป็นฉบับร่าง ไม่เผยแพร่ และไม่เปลี่ยนระดับนักกีฬา`)) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      await rpc("gt_admin_elo_select_v1", { p_run: pick, p_expected: ov.selected_run, p_reason: reason });
      setMsg(`ใช้ ${labels[pick]} แล้ว · บันทึกเหตุผลเรียบร้อย`); setPick(null); setReason("");
      await reload();
    } catch (e) { setErr(eloErrorMessage(e instanceof Error ? e.message : "")); }
    finally { setBusy(false); }
  }
  return (
    <section className="elo-cc-panel" aria-labelledby="elo-ver-h">
      <h2 id="elo-ver-h">เวอร์ชันคะแนน และการย้อนคืน</h2>
      <p className="elo-cc-muted">เลือกเวอร์ชันเก่าเพื่อย้อนคืน · ระบบตรวจความครบถ้วนของคะแนนก่อนเปลี่ยนทุกครั้ง · ไม่มีการลบเวอร์ชัน</p>
      {msg && <p className="elo-cc-ok" role="status">{msg}</p>}
      {err && <p className="elo-cc-error" role="alert">{err}</p>}
      <ul className="elo-cc-runs">
        {ov.runs.map((r) => (
          <li key={r.run_id} className={r.selected ? "is-selected" : ""}>
            <div className="elo-cc-run-head"><b>{labels[r.run_id]}</b>{r.selected && <span className="elo-cc-pill">ใช้อยู่</span>}<small>{thaiDateTime(r.created_at)} · โดย {r.created_by}</small></div>
            <p>{r.notes}</p>
            <p className="elo-cc-muted">{r.match_count} กระดาน · {r.event_count} รายการ · {r.athlete_count} คน · สูงสุด {fmtScore(r.top_score)} · เฉลี่ย {fmtScore(r.avg_score)}
              {r.source_run_id && <> · คำนวณจาก {labels[r.source_run_id]}</>}{r.params?.until && <> · ถึง {thaiDate(r.params.until)}</>}{r.params?.events && <> · เลือก {r.params.events.length} รายการ</>}</p>
            <div className="elo-cc-actions">
              {!r.selected && <button type="button" className="elo-cc-btn" onClick={() => { setPick(r.run_id); setMsg(""); setErr(""); }}>{r.created_at < selectedCreated ? "ย้อนคืนไปเวอร์ชันนี้" : "ใช้เวอร์ชันนี้"}</button>}
              {!r.selected && <button type="button" className="elo-cc-btn ghost" onClick={() => onCompare(ov.selected_run, r.run_id)}>เทียบกับที่ใช้อยู่</button>}
            </div>
            {pick === r.run_id && (
              <div className="elo-cc-confirm">
                <label className="elo-cc-field">เหตุผล (จำเป็น · บันทึกในประวัติ)
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="เช่น พบผลรอบ 3 ผิด จึงย้อนคืนเวอร์ชันก่อนหน้า" />
                </label>
                <div className="elo-cc-actions">
                  <button type="button" className="elo-cc-btn" disabled={busy || reason.trim().length < 5} onClick={() => void apply()}>{busy ? "กำลังตรวจและบันทึก…" : "ยืนยัน"}</button>
                  <button type="button" className="elo-cc-btn ghost" onClick={() => setPick(null)}>ยกเลิก</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <h3>ประวัติการเปลี่ยนเวอร์ชัน</h3>
      <ol className="elo-cc-history">
        {ov.history.map((h) => (
          <li key={h.id}><b>{h.previous_run_id ? `${labels[h.previous_run_id] ?? "?"} → ` : "เริ่มใช้ "}{labels[h.next_run_id] ?? "?"}</b><small>{thaiDateTime(h.changed_at)} · {h.actor === "postgres" ? "ระบบ (ตั้งต้น)" : h.actor}</small><p>{h.reason}</p></li>
        ))}
      </ol>
    </section>
  );
}

function RecalcTab({ ov, labels, reload, onCompare }: { ov: Overview; labels: Record<string, string>; reload: () => Promise<void>; onCompare: (a: string, b: string) => void }) {
  const [source, setSource] = useState(ov.selected_run);
  const [events, setEvents] = useState<string[]>(() => ov.events.map((e) => e.event_id));
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ run_id: string; created: boolean } | null>(null);
  const [err, setErr] = useState("");
  const all = events.length === ov.events.length;
  const toggle = (id: string) => setEvents((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  async function run() {
    setBusy(true); setErr(""); setResult(null);
    try {
      const r = await rpc<{ run_id: string; created: boolean }>("gt_admin_elo_recalculate_v1", {
        p_source: source, p_events: all ? null : events, p_until: until || null, p_note: note || null,
      });
      setResult(r); await reload();
    } catch (e) { setErr(eloErrorMessage(e instanceof Error ? e.message : "")); }
    finally { setBusy(false); }
  }
  return (
    <section className="elo-cc-panel" aria-labelledby="elo-rc-h">
      <h2 id="elo-rc-h">คำนวณย้อนหลัง</h2>
      <p className="elo-cc-muted">คำนวณใหม่ตั้งแต่รายการแรกตามลำดับวันที่ ด้วยกติกาเดียวกัน · ผลที่ได้เป็นเวอร์ชันร่างใหม่ <b>ยังไม่ถูกใช้</b> จนกว่าจะกด “ใช้เวอร์ชันนี้” · คำนวณชุดเดิมซ้ำจะได้เวอร์ชันเดิม ไม่สร้างซ้ำ</p>
      <RunSelect runs={ov.runs} labels={labels} value={source} onChange={setSource} label="ใช้กระดานจากเวอร์ชัน" />
      <fieldset className="elo-cc-checks">
        <legend>รายการที่นำมาคำนวณ</legend>
        {ov.events.map((e) => (
          <label key={e.event_id}><input type="checkbox" checked={events.includes(e.event_id)} onChange={() => toggle(e.event_id)} />{e.title}<small>{thaiDate(e.event_date)} · {e.matches} กระดาน</small></label>
        ))}
      </fieldset>
      <div className="elo-cc-tools">
        <label className="elo-cc-field">คำนวณถึงวันที่ (ไม่บังคับ)<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <label className="elo-cc-field elo-cc-search">บันทึกช่วยจำ<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ทดลองไม่รวม Thailand Go Congress" /></label>
      </div>
      <button type="button" className="elo-cc-btn big" disabled={busy || events.length === 0} onClick={() => void run()}>{busy ? "กำลังคำนวณ…" : "คำนวณเป็นเวอร์ชันร่างใหม่"}</button>
      {err && <p className="elo-cc-error" role="alert">{err}</p>}
      {result && (
        <div className="elo-cc-ok" role="status">
          {result.created ? `สร้าง ${labels[result.run_id] ?? "เวอร์ชันใหม่"} แล้ว (ยังไม่ได้ใช้)` : `ชุดข้อมูลนี้มีอยู่แล้วคือ ${labels[result.run_id] ?? ""}`}
          {result.run_id !== ov.selected_run && <button type="button" className="elo-cc-btn ghost" onClick={() => onCompare(ov.selected_run, result.run_id)}>เทียบกับเวอร์ชันที่ใช้อยู่</button>}
        </div>
      )}
    </section>
  );
}

function CompareTab({ ov, labels, seed, onOpen }: { ov: Overview; labels: Record<string, string>; seed: { a: string; b: string } | null; onOpen: (g: string) => void }) {
  const other = ov.runs.find((r) => !r.selected)?.run_id ?? ov.selected_run;
  const [a, setA] = useState(seed?.a ?? ov.selected_run);
  const [b, setB] = useState(seed?.b ?? other);
  const [data, setData] = useState<Compare | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    queueMicrotask(() => { if (live) { setData(null); setErr(""); } });
    rpc<Compare>("gt_admin_elo_compare_v1", { p_a: a, p_b: b })
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setErr(eloErrorMessage(e.message)); });
    return () => { live = false; };
  }, [a, b]);
  const rows = useMemo(() => filterAthletes(data?.rows ?? [], q) as Compare["rows"], [data, q]);
  return (
    <section className="elo-cc-panel" aria-labelledby="elo-cmp-h">
      <h2 id="elo-cmp-h">เปรียบเทียบเวอร์ชัน</h2>
      <div className="elo-cc-tools">
        <RunSelect runs={ov.runs} labels={labels} value={a} onChange={setA} label="เวอร์ชัน A" />
        <RunSelect runs={ov.runs} labels={labels} value={b} onChange={setB} label="เวอร์ชัน B" />
      </div>
      {ov.runs.length < 2 && <p className="elo-cc-note">ตอนนี้มีเวอร์ชันเดียว · ไปที่ “คำนวณย้อนหลัง” เพื่อสร้างเวอร์ชันร่างสำหรับเปรียบเทียบ</p>}
      {err && <p className="elo-cc-error" role="alert">{err}</p>}
      {!data ? <p className="elo-cc-muted">กำลังเปรียบเทียบ…</p> : <>
        <div className="elo-cc-kpis small">
          <div><b>{data.same}</b><span>คะแนนเท่าเดิม</span></div>
          <div><b>{data.changed}</b><span>คะแนนเปลี่ยน</span></div>
          <div><b>{data.only_a}</b><span>มีเฉพาะ A</span></div>
          <div><b>{data.only_b}</b><span>มีเฉพาะ B</span></div>
        </div>
        <p className="elo-cc-muted">กระดาน A {data.matches_a} · B {data.matches_b} · นักกีฬารวม {data.total} คน</p>
        {data.rows.length > 0 && <label className="elo-cc-field elo-cc-search">ค้นหาในรายการที่ต่างกัน<input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>}
        {data.rows.length === 0 ? <p className="elo-cc-ok">ทั้งสองเวอร์ชันได้คะแนนตรงกันทุกคน</p> : (
          <table className="elo-cc-table">
            <thead><tr><th scope="col">นักกีฬา</th><th scope="col">A</th><th scope="col">B</th><th scope="col">ต่าง</th><th scope="col" className="hide-sm">อันดับ A→B</th></tr></thead>
            <tbody>
              {rows.slice(0, 300).map((r) => (
                <tr key={r.go_id}>
                  <td><span className="elo-cc-person"><span className="elo-cc-photo sm"><AthleteAvatar src={r.photo} name={r.name} variant="portrait" zoom /></span><span><button type="button" className="elo-cc-link" onClick={() => onOpen(r.go_id)}>{r.name}</button><small>{r.go_id}</small></span></span></td>
                  <td>{r.score_a == null ? "ไม่มี" : fmtScore(r.score_a)}</td>
                  <td>{r.score_b == null ? "ไม่มี" : fmtScore(r.score_b)}</td>
                  <td className={(r.diff ?? 0) >= 0 ? "up" : "down"}>{r.diff == null ? "—" : fmtDelta(r.diff)}</td>
                  <td className="hide-sm">{r.rank_a ?? "—"} → {r.rank_b ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="elo-cc-muted">ประวัติในหน้าต่างนักกีฬาแสดงตามเวอร์ชันที่เลือกในแท็บ “นักกีฬา”</p>
      </>}
    </section>
  );
}

export default function EloControlCenter() {
  return <Gate><Control /></Gate>;
}

type PublicationStatus = {count:number;last_action:{id:number;run_id:string|null;action:"publish"|"unpublish";reason:string;changed_at:string;athlete_count:number}|null};
function PublishTab({ov,labels,reload}:{ov:Overview;labels:Record<string,string>;reload:()=>Promise<void>}){
 const [status,setStatus]=useState<PublicationStatus|null>(null);
 const [reason,setReason]=useState(()=>ov.history[0]?.reason??"");
 const [confirm,setConfirm]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const selected=ov.runs.find(r=>r.selected);
 const refresh=useCallback(async()=>{try{setStatus(await rpc<PublicationStatus>("gt_admin_elo_publication_status_v1"));}catch(e){setStatus(null);setError(eloErrorMessage(e instanceof Error?e.message:""));}},[]);
 useEffect(()=>{queueMicrotask(()=>void refresh());},[refresh]);
 async function act(action:"publish"|"unpublish"){
  if(!status||!selected||!confirm||reason.trim().length<5||busy)return;
  if(!window.confirm(action==="publish"?`ยืนยันเผยแพร่คะแนน ${labels[selected.run_id]} ของนักกีฬา ${selected.athlete_count} คนสู่สาธารณะ? คะแนนระดับและสิทธิ์สมัครไม่เปลี่ยน`:"ยืนยันซ่อนคะแนน RATING POINT สาธารณะทั้งหมด? ไม่ลบคะแนนฉบับร่าง"))return;
  setBusy(true);setError("");setMessage("");
  try{
   const args={p_expected_publication:status.last_action?.id??null,p_reason:reason.trim(),p_confirm:action==="publish"?"PUBLISH":"UNPUBLISH"};
   const result=await rpc<{count:number}>(action==="publish"?"gt_admin_elo_publish_v1":"gt_admin_elo_unpublish_v1",action==="publish"?{...args,p_run:selected.run_id}:args);
   setMessage(action==="publish"?`เผยแพร่คะแนน ${result.count} คนแล้ว`:"ซ่อนคะแนนสาธารณะแล้ว");setReason("");setConfirm(false);
   await refresh();await reload();
  }catch(e){setError(eloErrorMessage(e instanceof Error?e.message:""));await refresh();}
  finally{setBusy(false);}
 }
 return <section className="elo-cc-panel" aria-labelledby="elo-publish-title">
 <h2 id="elo-publish-title">อนุมัติและเผยแพร่คะแนน RATING POINT</h2>
 <p className="elo-cc-note">คะแนนฉบับร่างไม่เผยแพร่โดยอัตโนมัติ การอนุมัติจะคัดลอกเฉพาะชุดคะแนนที่เลือกไปยังโปรไฟล์สาธารณะ ไม่เปลี่ยนระดับนักกีฬาหรือสิทธิ์สมัครแข่งขัน</p>
 {error&&<p className="elo-cc-error" role="alert">{error} <button type="button" onClick={()=>void refresh()}>โหลดใหม่</button></p>}
 {message&&<p className="elo-cc-ok" role="status">{message}</p>}
 <div className="elo-cc-kpis small"><div><b>{status?.count??"…"}</b><span>นักกีฬาที่เผยแพร่แล้ว</span></div><div><b>{selected?labels[selected.run_id]:"…"}</b><span>ฉบับร่างที่เลือก</span></div><div><b>{selected?.athlete_count??"…"}</b><span>นักกีฬาในชุดร่าง</span></div></div>
 {status&&<p className="elo-cc-muted">{status.count>0?"เปิดแสดงคะแนนสาธารณะแล้ว":"ยังไม่เผยแพร่"}{status.last_action&&<> · ล่าสุด {thaiDateTime(status.last_action.changed_at)} · {status.last_action.reason}</>}</p>}
 <p className="elo-cc-note">ตรวจสอบคะแนนและเปรียบเทียบเวอร์ชันก่อนเผยแพร่ หากมีข้อมูลย้อนหลังเพิ่ม ต้องคำนวณใหม่และอนุมัติอีกครั้ง</p>
 <label className="elo-cc-field">เหตุผล (อย่างน้อย 5 ตัวอักษร)<textarea rows={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="บันทึกเหตุผลการอนุมัติหรือซ่อนคะแนน"/></label>
 <label className="flex min-h-11 cursor-pointer items-center gap-3 py-3"><input type="checkbox" className="h-6 w-6 shrink-0 accent-[#1550ad]" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>ตรวจสอบชุดคะแนนแล้ว และเข้าใจผลต่อการแสดงข้อมูลสาธารณะ</label>
 <div className="elo-cc-actions"><button type="button" className="elo-cc-btn" disabled={!status||!selected||!confirm||busy||reason.trim().length<5} onClick={()=>void act("publish")}>{busy?"กำลังดำเนินการ…":"อนุมัติและเผยแพร่"}</button><button type="button" className="elo-cc-btn ghost" disabled={!status?.count||!confirm||busy||reason.trim().length<5} onClick={()=>void act("unpublish")}>ซ่อนคะแนนสาธารณะ</button></div>
 </section>;
}
