"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import Gate from "../_lib/Gate";
import OrganizerShell, { AREA_MENU } from "../_lib/OrganizerShell";
import { ErrorNote, staffDb, useStaff } from "../_lib/staff";
import { useOrganizerLock } from "../_lib/lock";
import { thaiDate } from "@/lib/division-display";
import PrepareAthleteAccounts from "./PrepareAthleteAccounts";

type Ev = { title: string; event_date: string | null; venue: string | null };

export default function OrganizerEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="overview"><Overview id={id} /></OrganizerShell></Gate>;
}

const ui = "font-['Prompt',sans-serif]";
const head = "font-['Kanit','Prompt',sans-serif]";
const body = "font-['Sarabun','Prompt',sans-serif]";

function Overview({ id }: { id: string }) {
  const staff = useStaff();
  const router = useRouter();
  const { lock } = useOrganizerLock();
  const [ev, setEv] = useState<Ev | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const db = staffDb()!;
    const access = await db.rpc("gt_can_manage_tournament_v1", { p_tournament: id });
    if (access.error || access.data !== true) { setEv(null); setLoaded(true); return; }
    const r = await db.from("gt_tournaments").select("title,event_date,venue").eq("id", id).maybeSingle();
    setEv(r.data as Ev | null);
    setLoaded(true);
  }, [id]);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(load); }, [staff.status, load]);

  const doLock = async (then?: string) => {
    if (busy) return;
    setBusy(then ? "pairing" : "lock"); setError("");
    try {
      await lock(then ? "pairing" : "organizer-button");
      if (then) router.push(then);
    } catch (e) {
      setError(`ล็อกไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`);
      // หน้าจับคู่จะพยายามล็อกอีกครั้งเมื่อเปิด จึงไปต่อได้
      if (then) router.push(then);
    } finally { setBusy(""); }
  };

  if (!loaded) return <p className="py-10 text-center text-slate-500">กำลังโหลด…</p>;
  if (!ev) return <p className="py-10 text-center">ไม่พบรายการนี้ หรือบัญชีนี้ไม่มีสิทธิ์จัดการงานนี้</p>;
  const pairing = `/organizer/${id}/pairing`;
  const cards = AREA_MENU.filter((m) => m.key !== "overview");

  return (
    <div className="space-y-5">
      {/* title + lock status */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <nav aria-label="breadcrumb" className={`${ui} text-[15px] text-slate-600`}>
            <Link href="/organizer" className="text-[#0b4fb3] hover:underline">ผู้จัดการแข่งขัน</Link> <span aria-hidden>/</span> ภาพรวม
          </nav>
          <h1 className={`${head} mt-1 text-[30px] font-semibold leading-tight sm:text-[38px]`}>จัดการการแข่งขัน</h1>
          <p className={`${head} mt-1 border-l-[5px] border-[#d4a634] pl-3 text-[22px] font-semibold leading-snug text-[#0b2a5c] sm:text-[28px]`}>{ev.title}</p>
          <div className={`${body} mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[17px] text-black`}>
            <span className="inline-flex items-center gap-2">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" strokeLinecap="round" /></svg>
              {ev.event_date ? thaiDate(ev.event_date) : "ยังไม่กำหนดวันที่"}
            </span>
            <span aria-hidden className="hidden h-5 w-px bg-slate-400 sm:block" />
            <span className="inline-flex min-w-0 items-center gap-2">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></svg>
              <span className="break-words">{ev.venue || "ยังไม่ระบุสถานที่"}</span>
            </span>
          </div>
        </div>
        <div className={`${ui} grid shrink-0 grid-cols-2 gap-2 sm:flex`}>
          <span className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#fbe9b7] px-4 text-[15px] font-medium text-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/organizer-ui/icon-lock.png" alt="" className="h-5 w-5 object-contain brightness-0" /> <span className="hidden sm:inline">ส่วนผู้จัด</span>ปลดล็อกแล้ว
          </span>
          <button type="button" onClick={() => doLock()} disabled={!!busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-[#0b3d91] bg-white px-4 text-[15px] font-medium text-[#0b3d91] hover:bg-[#f1f5fc] disabled:opacity-60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/organizer-ui/icon-lock.png" alt="" className="h-5 w-5 object-contain" /> {busy === "lock" ? "กำลังล็อก…" : "ล็อกส่วนผู้จัด"}
          </button>
        </div>
      </div>
      <ErrorNote text={error} />
      <PrepareAthleteAccounts tournamentId={id} />

      {/* pairing banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(110deg,#0a2f78,#0b3d91_55%,#1556c0)] text-white shadow-[0_6px_20px_rgba(11,42,92,0.25)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer-ui/gold-curve-left.png" alt="" aria-hidden="true" className="pointer-events-none absolute -left-8 -top-6 h-16 w-auto sm:h-20" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer-ui/gold-curve-right.png" alt="" aria-hidden="true" className="pointer-events-none absolute -bottom-5 -right-6 h-14 w-auto sm:h-20" />
        <div className="relative grid gap-4 p-5 sm:p-6 md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-center md:gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/organizer-ui/board-stones-light.png" alt="" aria-hidden="true" className="absolute right-3 top-3 h-20 w-20 object-contain md:static md:h-[140px] md:w-[140px]" />
          <div className="min-w-0 pr-20 md:border-l-4 md:border-[#f1c75b] md:pl-5 md:pr-0">
            <h2 className={`${head} border-l-4 border-[#f1c75b] pl-3 text-[24px] font-semibold leading-tight sm:text-[32px] md:border-0 md:pl-0`}>จับคู่ / ลงผลการแข่งขัน</h2>
            <p className={`${head} mt-1 pl-4 text-[18px] font-medium text-white/95 sm:text-[22px] md:pl-0`}>สำหรับใช้งานหน้างาน</p>
            <p className={`${body} mt-2 hidden items-center gap-2 text-[16px] text-white/90 md:flex`}>🔒 กลับหน้าผู้จัด ต้องยืนยันรหัสผ่าน</p>
          </div>
          <div>
            <button type="button" onClick={() => doLock(pairing)} disabled={!!busy}
              className={`${head} flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-[linear-gradient(180deg,#f7da86,#e0b245_55%,#c99a2e)] px-6 text-[22px] font-semibold text-[#111] shadow-[0_3px_0_#a37a1f] hover:brightness-105 disabled:opacity-70 sm:text-[24px]`}>
              {busy === "pairing" ? "กำลังล็อกส่วนผู้จัด…" : <>เข้าสู่หน้าจับคู่ <span aria-hidden>→</span></>}
            </button>
            <p className={`${body} mt-3 flex items-center justify-center gap-2 text-[16px] text-white/90 md:hidden`}>🔒 กลับหน้าผู้จัด ต้องยืนยันรหัสผ่าน</p>
          </div>
        </div>
      </section>

      {/* menu cards: 2 columns on phones, 3 on desktop */}
      <section aria-labelledby="manage-title">
        <h2 id="manage-title" className={`${head} mb-3 border-l-[5px] border-[#d4a634] pl-3 text-[26px] font-semibold leading-tight`}>จัดการงาน</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {cards.map((m) => (
            <li key={m.key}>
              <Link href={m.href(id)} className="group flex h-full min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#dbe3ef] bg-white p-3 text-center shadow-[0_2px_8px_rgba(11,42,92,0.08)] transition hover:-translate-y-0.5 hover:shadow-[0_6px_16px_rgba(11,42,92,0.14)] sm:min-h-[132px] lg:flex-row lg:justify-start lg:gap-4 lg:p-5 lg:text-left">
                {m.icon.startsWith("/")
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.icon} alt="" className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14" />
                  : <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center text-[40px] leading-none sm:h-14 sm:w-14">{m.icon}</span>}
                <span className="min-w-0 lg:flex-1">
                  <span className={`${head} block text-[18px] font-semibold leading-snug text-black sm:text-[21px]`}>{m.label}</span>
                  <span className={`${body} mt-0.5 hidden text-[15px] text-slate-600 sm:block`}>{m.hint}</span>
                </span>
                <span aria-hidden className="hidden text-2xl text-slate-500 group-hover:text-[#0b3d91] lg:block">›</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* private area note */}
      <section className="flex items-center gap-4 rounded-2xl border border-[#dbe3ef] bg-white p-4 shadow-[0_2px_8px_rgba(11,42,92,0.08)] sm:p-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer-ui/icon-shield.png" alt="" className="h-12 w-11 shrink-0 object-contain sm:h-14 sm:w-12" />
        <span aria-hidden className="h-12 w-[3px] shrink-0 rounded bg-[#d4a634]" />
        <div className="min-w-0 sm:flex sm:items-baseline sm:gap-4">
          <p className={`${head} text-[20px] font-semibold leading-snug sm:text-[24px]`}>พื้นที่ส่วนตัวของผู้จัด</p>
          <p className={`${body} text-[16px] text-slate-600`}>การตั้งค่าและการเงินเข้าถึงได้หลังยืนยันรหัสผ่าน</p>
        </div>
      </section>

      {/* user + sign out (phones; desktop has them in the top bar) */}
      <div className={`${ui} flex items-center justify-between gap-3 border-t border-[#c9d4e5] pt-4 lg:hidden`}>
        <span className="flex min-w-0 items-center gap-2 text-[17px] text-black">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0b3d91" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" strokeLinecap="round" /></svg>
          <span className="truncate">{staff.status === "staff" ? staff.email : ""}</span>
        </span>
        <button type="button" onClick={() => staffDb()?.auth.signOut()} className="inline-flex min-h-12 shrink-0 items-center gap-2 px-2 text-[17px] font-medium text-[#0b3d91]">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M9 16l-4-4 4-4M5 12h11" /></svg>
          ออกจากระบบ
        </button>
      </div>
    </div>
  );
}
