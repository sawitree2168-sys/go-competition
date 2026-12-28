"use client";

import "@fontsource/kanit/500.css";
import "@fontsource/kanit/600.css";
import "@fontsource/sarabun/400.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Gate from "../../_lib/Gate";
import TestMode from "../../_lib/TestMode";
import ResultsLock from "../../_lib/ResultsLock";
import YellowCardSwitch from "../../_lib/YellowCardSwitch";
import HelpDesk from "../../_lib/HelpDesk";
import { ErrorNote, staffDb, useAction, useStaff } from "../../_lib/staff";
import { UnlockDialog, useOrganizerLock } from "../../_lib/lock";
import { divisionKey, divisionSortValue, thaiDate } from "@/lib/division-display";
import { mapEntrantsToDivisions } from "@/lib/competition-day.mjs";
import DivisionBoard from "../DivisionBoard";
import DivisionCheck from "../DivisionCheck";

type Division = { id: string; name: string };
type Entrant = { source_row: number; full_name: string; institution: string; division_name: string };
type ImportResult = { source_row: number; outcome: string };

/**
 * หน้าจับคู่ / ลงผล — แยกจากส่วนผู้จัด: ไม่มีเมนูการเงินหรือการตั้งค่า
 * เปิดหน้านี้ = ล็อกส่วนผู้จัดทันที (ที่เซิร์ฟเวอร์) · กลับหน้าผู้จัดต้องยืนยันรหัสผ่านใหม่
 */
export default function PairingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><Pairing id={id} /></Gate>;
}

function Pairing({ id }: { id: string }) {
  const staff = useStaff();
  const router = useRouter();
  const { state, lock, refresh } = useOrganizerLock();
  const [ask, setAsk] = useState(false);
  const [lockError, setLockError] = useState("");
  const [event, setEvent] = useState<{ title: string; event_date: string | null; venue: string | null } | null>(null);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [entrants, setEntrants] = useState<Entrant[]>([]);
  const [regCount, setRegCount] = useState<Map<string, number>>(new Map());
  const [pending, setPending] = useState(0);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterQuery, setRosterQuery] = useState("");
  const [summary, setSummary] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [allowed, setAllowed] = useState(true);
  const action = useAction();
  const leaving = useRef(false);

  // เปิดหน้าจับคู่ (รวมทั้งเปิดจาก URL ตรง / แท็บใหม่) → ล็อกส่วนผู้จัดทันที
  useEffect(() => {
    if (staff.status !== "staff" || state.status !== "unlocked" || leaving.current) return;
    lock("pairing").catch((e: unknown) => setLockError(e instanceof Error ? e.message : String(e)));
  }, [staff.status, state.status, lock]);

  const load = useCallback(async () => {
    const db = staffDb()!;
    const access = await db.rpc("gt_can_manage_tournament_v1", { p_tournament: id });
    if (access.error || access.data !== true) { setAllowed(false); setLoaded(true); return; }
    const [ev, dv, en, rg, mt] = await Promise.all([
      db.from("gt_tournaments").select("title,event_date,venue").eq("id", id).maybeSingle(),
      db.from("gt_divisions").select("id,name").eq("tournament_id", id),
      db.from("gt_public_entrants").select("source_row,full_name,institution,division_name").eq("tournament_id", id).order("source_row").limit(2000),
      db.from("gt_registrations").select("division_id").eq("tournament_id", id).eq("registration_status", "confirmed").limit(5000),
      db.from("gt_matches").select("state").eq("tournament_id", id).neq("state", "void").neq("state", "verified").limit(10000),
    ]);
    setEvent(ev.data);
    setDivisions(((dv.data ?? []) as Division[]).sort((a, b) => divisionSortValue(a.name) - divisionSortValue(b.name)));
    setEntrants((en.data ?? []) as Entrant[]);
    const counts = new Map<string, number>();
    for (const r of (rg.data ?? []) as { division_id: string }[]) counts.set(r.division_id, (counts.get(r.division_id) ?? 0) + 1);
    setRegCount(counts);
    setPending((mt.data ?? []).length);
    setLoaded(true);
  }, [id]);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(load); }, [staff.status, load]);

  const mapping = useMemo(() => mapEntrantsToDivisions(entrants, divisions, divisionKey), [entrants, divisions]);
  const sheetCount = useMemo(() => {
    const byDiv = new Map<string, number>();
    for (const r of mapping.rows) byDiv.set(r.division_id, (byDiv.get(r.division_id) ?? 0) + 1);
    return byDiv;
  }, [mapping]);

  const runImport = async () => {
    if (!mapping.rows.length) return;
    if (!window.confirm(`นำเข้ารายชื่อจากใบสมัคร ${mapping.rows.length} รายการเข้าสู่ทะเบียนนักกีฬาสำหรับจัดคู่จริง? ระบบจะพยายามเชื่อมกับประวัติเดิม และแจ้งรายการที่ต้องตรวจสอบชื่อซ้ำ ไม่ใช่การยืนยันผลการแข่งขัน`)) return;
    setSummary("");
    const res = await action.run<ImportResult[]>(() => staffDb()!.rpc("gt_staff_import_entrants_v1", { p_tournament: id, p_rows: mapping.rows }));
    if (!res) return;
    const result = res.data ?? [];
    const tally = new Map<string, number>();
    for (const r of result) { const k = r.outcome.startsWith("error") ? "error" : r.outcome; tally.set(k, (tally.get(k) ?? 0) + 1); }
    const label: Record<string, string> = { created: "สร้างนักกีฬาใหม่", linked_existing: "ผูกกับนักกีฬาเดิม", needs_review: "ต้องตรวจสอบชื่อซ้ำ", entrant_not_found: "ไม่พบแถว", division_not_in_tournament: "รุ่นไม่ตรง", error: "ผิดพลาด" };
    setSummary([...tally].map(([k, n]) => `${label[k] ?? k} ${n} คน`).join(" · "));
    const problems = result.filter((r) => r.outcome !== "created" && r.outcome !== "linked_existing");
    if (problems.length) action.setError(`มี ${problems.length} แถวที่นำเข้าไม่ได้ (แถวที่ ${problems.map((p) => p.source_row).join(", ")})`);
    await load();
  };

  const readyToImport = mapping.rows.length > 0 && mapping.rows.some((r) => (regCount.get(r.division_id) ?? 0) < (sheetCount.get(r.division_id) ?? 0));
  const q = rosterQuery.trim().toLocaleLowerCase("th");
  const rosterRows = entrants.filter((r) => !q || [r.full_name, r.institution, r.division_name].some((x) => (x || "").toLocaleLowerCase("th").includes(q)));
  const confirmed = [...regCount.values()].reduce((a, b) => a + b, 0);

  if (!loaded) return <p className="py-10 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (!allowed || !event) return <p className="py-10 text-center">ไม่พบรายการนี้ หรือบัญชีนี้ไม่มีสิทธิ์จัดการงานนี้</p>;

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(110deg,#0a2f78,#0b3d91_60%,#1556c0)] p-4 text-white shadow-md sm:p-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer-ui/gold-curve-left.png" alt="" aria-hidden="true" className="pointer-events-none absolute -left-6 -top-5 h-14 w-auto opacity-90" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer-ui/board-stones-light.png" alt="" aria-hidden="true" className="pointer-events-none absolute -right-2 top-1/2 hidden h-28 w-28 -translate-y-1/2 object-contain opacity-90 sm:block" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:pr-28">
          <div className="min-w-0 border-l-4 border-[#f1c75b] pl-3">
            <h1 className="font-['Kanit','Prompt',sans-serif] text-[26px] font-semibold leading-tight sm:text-[30px]">จับคู่ / ลงผลการแข่งขัน</h1>
            <p className="font-['Sarabun','Prompt',sans-serif] text-base text-white/90">{event.title} • {thaiDate(event.event_date)}{event.venue ? ` • ${event.venue}` : ""}</p>
          </div>
          <button type="button" onClick={() => { leaving.current = true; void refresh(); setAsk(true); }} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-white/70 bg-white/10 px-4 font-['Prompt',sans-serif] text-base font-medium text-white hover:bg-white/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/organizer-ui/icon-lock.png" alt="" className="h-5 w-5 object-contain brightness-0 invert" /> กลับหน้าผู้จัด
          </button>
        </div>
        <p className="relative mt-2 font-['Sarabun','Prompt',sans-serif] text-[15px] text-white/85">🔒 ส่วนผู้จัดล็อกอยู่ · การตั้งค่าและการเงินเปิดได้หลังยืนยันรหัสผ่าน</p>
      </section>
      {lockError && <ErrorNote text={`ล็อกส่วนผู้จัดไม่สำเร็จ: ${lockError}`} />}

      <TestMode eventId={id} />
      <ResultsLock eventId={id} eventDate={event?.event_date} />
      <YellowCardSwitch eventId={id} />
      <HelpDesk eventId={id} />
      <DivisionCheck id={id} />

      <section id="event-readiness" aria-label="ภาพรวมเตรียมแข่งขัน" className="rounded-2xl border-[3px] border-[#d4a63d] bg-[var(--gt-surface)] p-4 shadow-sm">
        <h2 className="font-['Kanit','Prompt',sans-serif] text-[22px] font-semibold">ศูนย์เตรียมการแข่งขัน</h2>
        <p className="font-['Sarabun','Prompt',sans-serif] text-[15px] text-[var(--gt-muted)]">รายชื่อจากใบสมัคร กับรายชื่อที่ผูกทะเบียนนักกีฬาเพื่อจับคู่ เป็นข้อมูลคนละขั้นตอน</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([["รายชื่อในใบสมัคร", entrants.length, "รายการ · ยังไม่ใช่ยอดยืนยัน"], ["จับคู่รุ่นได้", mapping.rows.length, "รายการพร้อมตรวจนำเข้า"], ["นักกีฬายืนยันในระบบ", confirmed, "ทะเบียนสำหรับจับคู่"], ["โต๊ะรอผล", pending, "จากรอบที่ประกาศแล้ว"]] as const).map(([k, v, s]) => (
            <div key={k} className="rounded-xl border-2 border-[#82afe2] p-3"><p className="text-sm text-[var(--gt-muted)]">{k}</p><strong className="gt-num block text-3xl text-[var(--gt-cta)]">{v}</strong><small className="text-sm">{s}</small></div>
          ))}
        </div>
        {readyToImport && <div className="mt-3 rounded-xl border-2 border-[#e2b44e] bg-[#fff8df] p-3 text-[#533e12]">
          <strong>มีรายชื่อใบสมัครที่ยังไม่ได้เข้าสู่ระบบจับคู่</strong>
          <p className="mt-1 text-sm">ตรวจรายชื่อและระดับฝีมือก่อนนำเข้า · หลังนำเข้าอาจมีรายการชื่อซ้ำต้องตรวจอีกครั้ง และสามารถแก้ข้อมูลผู้สมัครก่อนออกคู่ได้</p>
        </div>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" aria-expanded={rosterOpen} onClick={() => setRosterOpen((v) => !v)} className="min-h-12 rounded-xl border-2 border-[#d4a63d] bg-[var(--gt-cta)] px-4 font-bold text-white">{rosterOpen ? "ซ่อนใบสมัคร" : "ตรวจรายชื่อจากใบสมัคร"}</button>
          <button type="button" onClick={runImport} disabled={action.busy || mapping.rows.length === 0} className="min-h-12 rounded-xl border-2 border-[#d4a63d] bg-[var(--gt-gold-soft)] px-4 font-bold disabled:opacity-50">{action.busy ? "กำลังนำเข้า…" : `ตรวจยืนยันและนำเข้า ${mapping.rows.length} รายการ`}</button>
        </div>
        <ErrorNote text={action.error} />
        {summary && <p role="status" className="mt-3 rounded-lg border border-[var(--gt-line)] p-3 text-sm">{summary}</p>}
        {mapping.unmatched.length > 0 && <p className="mt-2 text-sm text-[var(--gt-warn)]">จับคู่รุ่นไม่ได้ {mapping.unmatched.length} รายการ กรุณาตรวจชื่อรุ่นก่อนนำเข้า</p>}
        {rosterOpen && <div className="mt-4 space-y-2">
          <label className="block text-sm font-semibold">ค้นหารายชื่อ สถาบัน หรือรุ่น
            <input value={rosterQuery} onChange={(e) => setRosterQuery(e.target.value)} type="search" placeholder="พิมพ์ชื่อนักกีฬา / สถาบัน / รุ่น" className="mt-1 min-h-12 w-full rounded-xl border-2 border-[#87b3e6] bg-[var(--gt-surface)] px-3" />
          </label>
          <p className="text-xs text-[var(--gt-muted)]">แสดง {rosterRows.length} จาก {entrants.length} รายการในใบสมัคร · ยังไม่ได้ใช้จับคู่</p>
          <div className="max-h-[28rem] overflow-auto rounded-xl border-2 border-[#87b3e6]">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-[#095ab6] text-white"><tr><th className="p-3">แถว</th><th className="p-3">นักกีฬา</th><th className="p-3">สถาบัน</th><th className="p-3">รุ่นที่สมัคร</th></tr></thead>
              <tbody>{rosterRows.map((r, i) => <tr key={r.source_row} className={i % 2 ? "bg-[var(--gt-surface-2)]" : ""}>
                <td className="border-b border-[var(--gt-line)] p-3">{r.source_row}</td><td className="border-b border-[var(--gt-line)] p-3 font-semibold">{r.full_name}</td><td className="border-b border-[var(--gt-line)] p-3">{r.institution || "—"}</td><td className="border-b border-[var(--gt-line)] p-3">{r.division_name}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </div>}
      </section>

      <section id="event-divisions" className="space-y-2">
        <h2 className="font-['Kanit','Prompt',sans-serif] text-[22px] font-semibold">โต๊ะกรรมการ · ทุกรุ่น</h2>
        <p className="text-sm text-[var(--gt-muted)]">รุ่นที่ลงผลครบแล้วขึ้นก่อน ระบบไม่จับคู่เอง แอดมินตรวจผลแล้วกดจับคู่ทีละรุ่น</p>
        <DivisionBoard sheet={sheetCount} />
      </section>
      <p className="text-center text-sm text-[var(--gt-muted)]"><Link href={`/tournaments/${id}`} className="underline">ดูหน้าสาธารณะของงาน</Link></p>

      <UnlockDialog open={ask} hasPassword={state.status === "loading" ? true : state.hasPassword} onClose={() => { leaving.current = false; setAsk(false); }}
        onUnlocked={() => { setAsk(false); router.push(`/organizer/${id}`); }} />
    </div>
  );
}
