"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import Gate from "../../_lib/Gate";
import { ErrorNote, staffDb, useAction, useStaff } from "../../_lib/staff";
import OrganizerShell from "../../_lib/OrganizerShell";
import { KIND_LABEL } from "@/lib/easy-auth.mjs";
import type { PayoutItem } from "@/components/payout/bits";
import { lineMessage, payoutMissing } from "@/lib/payout-missing.mjs";
import { Avatar, PayBox } from "./CrewCard";

type Row = {
  id: string; name: string; kind: "account" | "link"; user_id: string | null;
  expires_at: string; revoked_at: string | null; last_used_at: string | null; created_at: string;
  locked: boolean; active: boolean; pay_type: PayType; match: { user_id: string; name: string } | null;
  photo?: string | null; payout?: PayoutItem | null;
};
type StaffRow = { id: string; user_id: string; name: string; photo: string | null; duty: string | null; pay_type: PayType; payout?: PayoutItem | null };
type PayType = "paid" | "volunteer";
const PAY_LABEL: Record<PayType, string> = { paid: "ได้ค่าตอบแทน", volunteer: "จิตอาสา" };
type Person = { user_id: string; name: string; kind?: string };
type Created = { name: string; link: string; code: string; expires_at: string };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const endOfDayBangkok = (date: string) => new Date(`${date}T23:59:00+07:00`).toISOString();
const todayBangkok = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const key = (s: string) => s.toLowerCase().replace(/[\s.\-_()]/g, "");

const input = "min-h-12 w-full rounded-xl border border-[#c9d6ea] bg-white px-3 text-base text-black focus:border-[#0b3f86] focus:outline-none focus:ring-2 focus:ring-[#e3b23c]/50";
const navyBtn = "inline-flex min-h-11 items-center justify-center rounded-xl bg-gradient-to-r from-[#0a2a63] to-[#1452b8] px-4 font-semibold text-white shadow-sm disabled:opacity-60";
const outlineBtn = "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[#0b3f86] bg-white px-4 font-semibold text-[#0b3f86] disabled:opacity-60";
const dangerBtn = "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[#c0392b] bg-white px-4 font-semibold text-[#c0392b] disabled:opacity-60";

export default function RefereesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="referees"><Referees id={id} /></OrganizerShell></Gate>;
}

function Referees({ id }: { id: string }) {
  const staff = useStaff();
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pairing, setPairing] = useState<Person[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Person[] | null>(null);
  const [showLink, setShowLink] = useState(false);
  const [until, setUntil] = useState("");
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [payType, setPayType] = useState<PayType>("paid");
  const [staffRows, setStaffRows] = useState<StaffRow[] | null>(null);
  const [duty, setDuty] = useState("");
  const [copiedCrew, setCopiedCrew] = useState(false);
  const action = useAction();
  const { setError } = action;

  const load = useCallback(async () => {
    const db = staffDb()!;
    const [ev, roster, people] = await Promise.all([
      db.from("gt_tournaments").select("title,event_date").eq("id", id).maybeSingle(),
      db.rpc("gt_staff_referee_roster_v2", { p_tournament: id }).then((r) => (r.error ? db.rpc("gt_staff_referee_roster_v1", { p_tournament: id }) : r)),
      db.rpc("gt_staff_event_people_v1", { p_tournament: id }),
    ]);
    const st = await db.rpc("gt_staff_event_staff_v1", { p_tournament: id });
    setStaffRows(st.error ? null : ((st.data ?? []) as StaffRow[]));
    if (ev.data) { setTitle(ev.data.title); setEventDate(ev.data.event_date); }
    if (roster.error) setError("โหลดรายชื่อกรรมการไม่ได้: " + roster.error.message);
    setRows((roster.data ?? []) as Row[]);
    setPairing(((people.data as { pairing?: Person[] } | null)?.pairing ?? []) as Person[]);
  }, [id, setError]);

  useEffect(() => { if (staff.status === "staff") queueMicrotask(load); }, [staff.status, load]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { queueMicrotask(() => setFound(null)); return; }
    const t = setTimeout(async () => {
      const { data } = await staffDb()!.rpc("gt_staff_people_search_v1", { p_tournament: id, p_query: term });
      setFound((data ?? []) as Person[]);
    }, 300);
    return () => clearTimeout(t);
  }, [q, id]);

  const active = (rows ?? []).filter((r) => r.active);
  const history = (rows ?? []).filter((r) => !r.active);
  const isReferee = (uid: string) => active.some((r) => r.user_id === uid);
  const isPairing = (uid: string) => pairing.some((p) => p.user_id === uid);
  const exactAccount = found?.find((p) => key(p.name) === key(q.trim()));

  const done = async (msg: string) => { setNotice(msg); await load(); };

  const setRole = async (p: Person, role: "referee" | "pairing", on: boolean) => {
    if (!on && !window.confirm(`ลบ ${p.name} ออกจาก${role === "referee" ? "กรรมการ" : "แอดมินจับคู่"}ของงานนี้?`)) return;
    setNotice("");
    const r = await action.run(() => staffDb()!.rpc("gt_staff_set_event_role_v1", { p_tournament: id, p_user: p.user_id, p_role: role, p_on: on }));
    if (r && on && role === "referee" && payType === "volunteer") {
      const { data } = await staffDb()!.rpc("gt_staff_referee_roster_v1", { p_tournament: id });
      const row = ((data ?? []) as Row[]).find((x) => x.user_id === p.user_id && x.active);
      if (row) await action.run(() => staffDb()!.rpc("gt_staff_set_referee_pay_type_v1", { p_id: row.id, p_type: "volunteer" }));
    }
    if (r) await done(on ? `เพิ่ม ${p.name} เป็น${role === "referee" ? `กรรมการ (${PAY_LABEL[payType]})` : "แอดมินจับคู่"}แล้ว · ${role === "referee" ? "โหมดกรรมการขึ้นในหน้า “บัญชีของฉัน” ของคนนี้ทันที" : ""}` : `ลบ ${p.name} ออกแล้ว`);
  };

  const remove = async (r: Row) => {
    if (r.kind === "account" && r.user_id) return setRole({ user_id: r.user_id, name: r.name }, "referee", false);
    if (!window.confirm(`ลบ ${r.name} ออกจากกรรมการ? ลิงก์และรหัสของคนนี้จะใช้ไม่ได้ทันที`)) return;
    setNotice("");
    const ok = await action.run(() => staffDb()!.rpc("gt_staff_revoke_referee_v1", { p_id: r.id }));
    if (ok) await done(`ลบ ${r.name} ออกแล้ว`);
  };

  const togglePay = async (r: Row) => {
    const next: PayType = r.pay_type === "volunteer" ? "paid" : "volunteer";
    if (!window.confirm(`เปลี่ยน ${r.name} เป็นกรรมการ “${PAY_LABEL[next]}”?${next === "volunteer" ? "\n\nจิตอาสาจะไม่ขึ้นในรายชื่อจ่ายค่าตอบแทน และไม่มีใบรับเงิน" : "\n\nหลังเปลี่ยน เพิ่มรายการค่าตอบแทนได้ที่เมนู “เอกสารการรับเงิน”"}`)) return;
    setNotice("");
    const ok = await action.run(() => staffDb()!.rpc("gt_staff_set_referee_pay_type_v1", { p_id: r.id, p_type: next }));
    if (ok) await done(`${r.name} เป็นกรรมการ${PAY_LABEL[next]}แล้ว`);
  };

  const isStaff = (uid: string) => (staffRows ?? []).some((x) => x.user_id === uid);
  const setStaff = async (p: { user_id: string; name: string }, on: boolean, pay: PayType = payType, d: string | null = duty) => {
    if (!on && !window.confirm(`ลบ ${p.name} ออกจากสต๊าฟของงานนี้?`)) return;
    setNotice("");
    const r = await action.run<{ ok: boolean; error?: string }>(() => staffDb()!.rpc("gt_staff_set_event_staff_v1", { p_tournament: id, p_user: p.user_id, p_on: on, p_pay_type: pay, p_duty: d || null }));
    if (r?.data && !r.data.ok) { setError(r.data.error === "NO_ACCOUNT" ? "คนนี้ยังไม่มีบัญชี — สต๊าฟต้องมีบัญชีในระบบ" : "บันทึกไม่สำเร็จ"); return; }
    if (r) await done(on ? `${p.name} เป็นสต๊าฟ (${PAY_LABEL[pay]}${d ? ` · ${d}` : ""}) แล้ว` : `ลบ ${p.name} ออกจากสต๊าฟแล้ว`);
  };

  const linkAccount = async (r: Row) => {
    if (!r.match) return;
    setNotice("");
    const ok = await action.run(() => staffDb()!.rpc("gt_staff_link_referee_account_v1", { p_id: r.id, p_user: r.match!.user_id }));
    if (ok) await done(`ผูก ${r.match.name} กับบัญชีแล้ว · ลิงก์เดิมถูกยกเลิก · โหมดกรรมการขึ้นในหน้า “บัญชีของฉัน” ของคนนี้แล้ว`);
  };

  const defaultUntil = () => (eventDate && eventDate >= todayBangkok() ? eventDate : todayBangkok());

  const createLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = q.trim();
    if (!name) return;
    if (exactAccount && !window.confirm(`${exactAccount.name} มีบัญชีแล้ว แนะนำให้กด “+ เพิ่มเป็นกรรมการ” แทน (โหมดกรรมการจะขึ้นในโปรไฟล์)\n\nยังต้องการสร้างลิงก์อยู่ไหม?`)) return;
    setCreated(null); setCopied(false); setNotice("");
    const res = await action.run<{ id: string; token: string; code: string; expires_at: string }[]>(() =>
      staffDb()!.rpc("gt_staff_create_referee_v1", { p_tournament: id, p_name: name, p_expires_at: endOfDayBangkok(until || defaultUntil()) }));
    const row = res?.data?.[0];
    if (!row) return;
    if (payType === "volunteer") await action.run(() => staffDb()!.rpc("gt_staff_set_referee_pay_type_v1", { p_id: row.id, p_type: "volunteer" }));
    setCreated({ name, link: `${window.location.origin}/referee/${row.token}`, code: row.code, expires_at: row.expires_at });
    setQ(""); setShowLink(false);
    await load();
  };

  const shareText = created
    ? `กรรมการ ${title}\nคุณ${created.name}\nเปิดลิงก์: ${created.link}\nรหัส 6 หลัก: ${created.code}\n(ใช้ได้ถึง ${when(created.expires_at)})`
    : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareText); setCopied(true); } catch { setCopied(false); }
  };

  return (
    <div className="space-y-5 pb-10 font-['Sarabun','Prompt',sans-serif] text-black">
      <div>
        <nav className="text-sm text-[#1452b8]"><Link href={`/organizer/${id}`} className="hover:underline">ภาพรวม</Link> / จัดการกรรมการ</nav>
        <h1 className="mt-1 font-['Kanit','Prompt',sans-serif] text-2xl font-semibold text-[#0a1f4d] sm:text-3xl">จัดการกรรมการ</h1>
        <p className="mt-1 text-base text-[#334]">{title}</p>
        <p className="mt-1 text-sm text-[#556]">กรรมการทำได้เฉพาะ <b>เช็คอินที่โต๊ะ</b> และ <b>ลงผล</b> ของงานนี้ · กรรมการมี 2 แบบ: <b>ได้ค่าตอบแทน</b> (เพิ่มรายการจ่ายได้ที่เมนู “เอกสารการรับเงิน”) และ <b>จิตอาสา</b> (ไม่มีค่าตอบแทน)</p>
      </div>

      {/* เพิ่มกรรมการ */}
      <section className="space-y-3 rounded-2xl border border-[#d6e0f0] bg-white p-4 shadow-sm sm:p-5">
        <h2 className="border-l-4 border-[#e3b23c] pl-3 font-['Kanit','Prompt',sans-serif] text-xl font-semibold text-[#0a1f4d]">เพิ่มกรรมการ</h2>
        <fieldset className="space-y-1">
          <legend className="text-sm font-semibold">ประเภทกรรมการที่จะเพิ่ม</legend>
          <div className="grid grid-cols-2 gap-2 sm:inline-grid sm:w-auto">
            {(["paid", "volunteer"] as const).map((t) => (
              <label key={t} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-4 text-center font-semibold font-['Prompt',sans-serif] ${payType === t ? "border-[#0b3f86] bg-[#0b3f86] text-white" : "border-[#c9d6ea] bg-white text-[#0a1f4d]"}`}>
                <input type="radio" name="pay-type" value={t} checked={payType === t} onChange={() => setPayType(t)} className="sr-only" />
                {t === "paid" ? "💰 ได้ค่าตอบแทน" : "🤝 จิตอาสา"}
              </label>
            ))}
          </div>
          <p className="text-sm text-[#556]">{payType === "paid" ? "ขึ้นในรายชื่อที่เลือกจ่ายค่าตอบแทน (เมนู “เอกสารการรับเงิน”)" : "ไม่มีค่าตอบแทน · ไม่ขึ้นในรายชื่อจ่ายเงิน และไม่มีใบรับเงิน"}</p>
        </fieldset>
        {staffRows !== null && <label className="block max-w-md space-y-1">
          <span className="text-sm font-semibold">หน้าที่ของสต๊าฟ (ใช้เมื่อกด “+ เพิ่มเป็นสต๊าฟ” · ไม่บังคับ)</span>
          <input value={duty} onChange={(e) => setDuty(e.target.value)} placeholder="เช่น ลงทะเบียน · ถ่ายภาพ · ประชาสัมพันธ์" className={input} />
        </label>}
        <label className="block space-y-1">
          <span className="text-sm font-semibold">ค้นชื่อ (อย่างน้อย 2 ตัวอักษร)</span>
          <input value={q} onChange={(e) => { setQ(e.target.value); setNotice(""); }} placeholder="เช่น พีรวิชญ์" className={input} />
        </label>

        {found && found.length > 0 && (
          <ul className="space-y-2">
            {found.map((p) => (
              <li key={p.user_id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d6e0f0] bg-[#f6f9fe] p-3">
                <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                  <b className="block break-words">{p.name}</b>
                  <span className="text-sm text-[#556]">มีบัญชี · {(KIND_LABEL as Record<string, string>)[p.kind ?? ""] ?? ""}</span>
                </span>
                {isReferee(p.user_id)
                  ? <span className="rounded-lg bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#1e7b3c]">✓ เป็นกรรมการแล้ว</span>
                  : <button type="button" onClick={() => setRole(p, "referee", true)} disabled={action.busy} className={`${navyBtn} font-['Prompt',sans-serif]`}>+ เพิ่มเป็นกรรมการ{payType === "volunteer" ? " (จิตอาสา)" : ""}</button>}
                {staffRows !== null && (isStaff(p.user_id)
                  ? <span className="rounded-lg bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#1e7b3c]">✓ เป็นสต๊าฟแล้ว</span>
                  : <button type="button" onClick={() => setStaff(p, true)} disabled={action.busy} className={`${outlineBtn} font-['Prompt',sans-serif]`}>+ เพิ่มเป็นสต๊าฟ{payType === "volunteer" ? " (จิตอาสา)" : ""}</button>)}
                {isPairing(p.user_id)
                  ? <span className="rounded-lg bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#1e7b3c]">✓ แอดมินจับคู่</span>
                  : <button type="button" onClick={() => setRole(p, "pairing", true)} disabled={action.busy} className={`${outlineBtn} font-['Prompt',sans-serif]`}>+ แอดมินจับคู่</button>}
              </li>
            ))}
          </ul>
        )}
        {found && found.length === 0 && <p className="rounded-xl bg-[#fff8e3] px-3 py-2 text-sm">ไม่พบบัญชีชื่อนี้ · ถ้าคนนี้ยังไม่มีบัญชี ใช้ “สร้างลิงก์ + รหัส” ด้านล่าง</p>}

        {q.trim().length >= 2 && (
          <div className="rounded-xl border border-dashed border-[#c9d6ea] p-3">
            {!showLink ? (
              <button type="button" onClick={() => setShowLink(true)} className="text-left text-sm font-semibold text-[#0b3f86] underline">
                คนนี้ไม่มีบัญชี → สร้างลิงก์ + รหัสให้ “{q.trim()}”
              </button>
            ) : (
              <form onSubmit={createLink} className="space-y-3">
                <p className="text-sm">สร้างลิงก์ + รหัส 6 หลักให้ <b>{q.trim()}</b> (ใช้ได้กับงานนี้งานเดียว ไม่ต้องมีบัญชี)</p>
                {exactAccount && <p className="rounded-lg bg-[#fff8e3] px-3 py-2 text-sm">ชื่อนี้มีบัญชีแล้ว แนะนำกด “+ เพิ่มเป็นกรรมการ” ด้านบนแทน</p>}
                <label className="block max-w-xs space-y-1">
                  <span className="text-sm font-semibold">ใช้ได้ถึงวันที่</span>
                  <input type="date" value={until || defaultUntil()} min={todayBangkok()} onChange={(e) => setUntil(e.target.value)} className={input} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={action.busy} className={`${navyBtn} font-['Prompt',sans-serif]`}>{action.busy ? "กำลังสร้าง…" : "สร้างลิงก์ + รหัส"}</button>
                  <button type="button" onClick={() => setShowLink(false)} className={`${outlineBtn} font-['Prompt',sans-serif]`}>ยกเลิก</button>
                </div>
              </form>
            )}
          </div>
        )}
        {notice && <p role="status" className="rounded-xl bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#1e7b3c]">✓ {notice}</p>}
        <ErrorNote text={action.error} />
      </section>

      {created && (
        <section className="space-y-3 rounded-2xl border-2 border-[#e3b23c] bg-white p-4" aria-live="polite">
          <h2 className="font-['Kanit','Prompt',sans-serif] text-lg font-semibold">ส่งให้คุณ{created.name}</h2>
          <p className="rounded-xl bg-[#fff8e3] px-3 py-2 text-sm"><b>รหัสจะแสดงครั้งนี้ครั้งเดียว</b> ถ้าลืม ให้ลบแล้วสร้างใหม่</p>
          <p className="break-all rounded-xl bg-[#f6f9fe] px-3 py-2 font-mono text-sm">{created.link}</p>
          <p className="text-4xl font-bold tracking-[0.3em]">{created.code}</p>
          <div className="flex flex-wrap gap-2">
            <a href={`https://line.me/R/share?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-xl bg-[#06c755] px-5 font-semibold text-white">ส่งทาง LINE</a>
            <button type="button" onClick={copy} className={`${outlineBtn} font-['Prompt',sans-serif]`}>{copied ? "คัดลอกแล้ว ✓" : "คัดลอกข้อความ"}</button>
          </div>
        </section>
      )}

      {/* รายชื่อกรรมการ */}
      <section className="space-y-3">
        <h2 className="rounded-xl bg-gradient-to-r from-[#0a2a63] to-[#1452b8] px-4 py-2.5 font-['Kanit','Prompt',sans-serif] text-lg font-semibold text-white">
          กรรมการของงานนี้ ({active.length})
        </h2>
        {active.length > 0 && (
          <p className="text-sm text-[#334]">💰 ได้ค่าตอบแทน <b>{active.filter((r) => r.pay_type !== "volunteer").length}</b> คน · 🤝 จิตอาสา <b>{active.filter((r) => r.pay_type === "volunteer").length}</b> คน</p>
        )}
        <CrewSummary items={[...active.map((r) => r.payout), ...(staffRows ?? []).map((x) => x.payout)].filter((x): x is PayoutItem => !!x)} title={title} copied={copiedCrew} setCopied={setCopiedCrew} />
        {rows === null && <p className="text-[#556]">กำลังโหลด…</p>}
        {rows && active.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-[#556]">ยังไม่มีกรรมการ</p>}
        <ul className="grid gap-2 lg:grid-cols-2">
          {active.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d6e0f0] bg-white px-4 py-3 shadow-sm">
              <Avatar src={r.photo} name={r.name} />
              <span className="min-w-0 flex-1">
                <b className="block break-words text-base">{r.name}</b>
                <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${r.kind === "account" ? "bg-[#e8f0fd] text-[#0b3f86]" : "bg-[#fff3d6] text-[#7a540c]"}`}>
                  {r.kind === "account" ? "มีบัญชี · เปิดจากโปรไฟล์" : r.locked ? "ลิงก์ + รหัส · ถูกล็อก (ใส่รหัสผิดหลายครั้ง)" : "ลิงก์ + รหัส"}
                </span>
                <span className={`ml-1 mt-1 inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${r.pay_type === "volunteer" ? "bg-[#e7f6ec] text-[#1e7b3c]" : "bg-[#fff3d6] text-[#7a540c]"}`}>
                  {r.pay_type === "volunteer" ? "🤝 จิตอาสา" : "💰 ได้ค่าตอบแทน"}
                </span>
                <span className="block text-sm text-[#556]">ใช้ได้ถึง {when(r.expires_at)}{r.kind === "link" ? ` · ใช้ล่าสุด ${when(r.last_used_at)}` : ""}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                {r.kind === "link" && r.match && (
                  <button type="button" onClick={() => linkAccount(r)} disabled={action.busy} className={`${navyBtn} font-['Prompt',sans-serif]`} title={`ผูกกับบัญชี ${r.match.name}`}>ผูกกับบัญชี</button>
                )}
                <button type="button" onClick={() => togglePay(r)} disabled={action.busy} className={`${outlineBtn} font-['Prompt',sans-serif]`}>
                  {r.pay_type === "volunteer" ? "เปลี่ยนเป็นได้ค่าตอบแทน" : "เปลี่ยนเป็นจิตอาสา"}
                </button>
                <button type="button" onClick={() => remove(r)} disabled={action.busy} className={`${dangerBtn} font-['Prompt',sans-serif]`}>ลบออก</button>
              </span>
              {r.pay_type !== "volunteer" && r.kind === "account" && "payout" in r && <div className="basis-full"><PayBox eventId={id} kind="referee" payout={r.payout ?? null} onChanged={load} /></div>}
              {r.kind === "link" && <div className="basis-full rounded-xl border-2 border-dashed border-[#e3b23c] bg-[#fffaf0] p-3 text-sm">
                <b>กรรมการคนนี้ยังไม่มีบัญชี</b> จึงยังทำ{r.pay_type !== "volunteer" ? "เอกสารรับเงินค่าตอบแทน และ" : ""}ใบประกาศกรรมการไม่ได้ (ใช้ลิงก์ลงผลได้อย่างเดียว)
                <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                  <li>ให้กรรมการเข้าสู่ระบบที่หน้า “เข้าสู่ระบบ” ด้วยชื่อ–นามสกุลหรือ GO ID ของตัวเอง + รหัสเริ่มต้นของนักกีฬา (ระบบเปิดบัญชีให้เอง)</li>
                  <li>กลับมาหน้านี้ กด <b>“ผูกกับบัญชี”</b> ที่การ์ดนี้ — หรือค้นชื่อในช่องด้านบนแล้วกด “+ เพิ่มเป็นกรรมการ” (ใช้ได้แม้ลิงก์หมดอายุแล้ว)</li>
                  <li>{r.pay_type !== "volunteer" ? "เพิ่มรายการค่าตอบแทนที่หน้าเอกสารการรับเงิน → กล่องค่าตอบแทนจะขึ้นที่การ์ดนี้" : "ใบประกาศกรรมการจะขึ้นในโปรไฟล์ของคนนี้"}</li>
                </ol>
              </div>}
            </li>
          ))}
        </ul>
        {active.some((r) => r.kind === "link" && r.match) && (
          <p className="text-sm text-[#556]">ปุ่ม “ผูกกับบัญชี” ขึ้นเมื่อคนที่ได้ลิงก์สมัครบัญชีชื่อเดียวกันแล้ว · กดแล้วโหมดกรรมการจะขึ้นในโปรไฟล์ และลิงก์เดิมถูกยกเลิก</p>
        )}
      </section>

      {/* สต๊าฟ */}
      {staffRows !== null && (
        <section className="space-y-3">
          <h2 className="rounded-xl bg-gradient-to-r from-[#7a540c] to-[#c9971f] px-4 py-2.5 font-['Kanit','Prompt',sans-serif] text-lg font-semibold text-white">สต๊าฟของงานนี้ ({staffRows.length})</h2>
          <p className="text-sm text-[#556]">สต๊าฟไม่มีสิทธิ์ลงผลหรือจับคู่ · เพิ่มได้จากช่องค้นชื่อด้านบน (ต้องมีบัญชี) · ได้ค่าตอบแทน → เพิ่มรายการ “ค่าตอบแทนสต๊าฟ” ที่หน้าเอกสารการรับเงิน · ได้ใบประกาศสต๊าฟเมื่อเปิดที่หน้าใบประกาศ</p>
          {staffRows.length === 0 ? <p className="rounded-xl bg-white p-4 text-sm text-[#556]">ยังไม่มีสต๊าฟ</p> : (
            <ul className="grid gap-2 lg:grid-cols-2">
              {staffRows.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#ead9ad] bg-white px-4 py-3 shadow-sm">
                  <Avatar src={x.photo} name={x.name} />
                  <span className="min-w-0 flex-1">
                    <b className="block break-words text-base">{x.name}</b>
                    <span className="mt-1 inline-block rounded-full bg-[#fff3d6] px-2.5 py-0.5 text-sm font-semibold text-[#7a540c]">🧢 สต๊าฟ{x.duty ? ` · ${x.duty}` : ""}</span>
                    <span className={`ml-1 mt-1 inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${x.pay_type === "volunteer" ? "bg-[#e7f6ec] text-[#1e7b3c]" : "bg-[#fff3d6] text-[#7a540c]"}`}>{x.pay_type === "volunteer" ? "🤝 จิตอาสา" : "💰 ได้ค่าตอบแทน"}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <button type="button" disabled={action.busy} onClick={() => { const d = window.prompt(`หน้าที่ของ ${x.name}`, x.duty ?? ""); if (d !== null) void setStaff(x, true, x.pay_type, d.trim()); }} className={`${outlineBtn} font-['Prompt',sans-serif]`}>แก้หน้าที่</button>
                    <button type="button" disabled={action.busy} onClick={() => { const next: PayType = x.pay_type === "volunteer" ? "paid" : "volunteer"; if (window.confirm(`เปลี่ยน ${x.name} เป็นสต๊าฟ “${PAY_LABEL[next]}”?`)) void setStaff(x, true, next, x.duty); }} className={`${outlineBtn} font-['Prompt',sans-serif]`}>{x.pay_type === "volunteer" ? "เปลี่ยนเป็นได้ค่าตอบแทน" : "เปลี่ยนเป็นจิตอาสา"}</button>
                    <button type="button" disabled={action.busy} onClick={() => void setStaff(x, false)} className={`${dangerBtn} font-['Prompt',sans-serif]`}>ลบออก</button>
                  </span>
                  {x.pay_type !== "volunteer" && "payout" in x && <div className="basis-full"><PayBox eventId={id} kind="staff" payout={x.payout ?? null} onChanged={load} /></div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* แอดมินจับคู่ */}
      <section className="space-y-3">
        <h2 className="border-l-4 border-[#e3b23c] pl-3 font-['Kanit','Prompt',sans-serif] text-lg font-semibold text-[#0a1f4d]">แอดมินจับคู่ ({pairing.length})</h2>
        <p className="text-sm text-[#556]">จัดการงานนี้ได้เหมือนผู้จัดในหน้าจับคู่ (จับคู่ ลงผล ตัดชื่อ) · เพิ่มได้จากช่องค้นชื่อด้านบน</p>
        {pairing.length === 0 ? <p className="rounded-xl bg-white p-4 text-sm text-[#556]">ยังไม่มี</p> : (
          <ul className="grid gap-2 lg:grid-cols-2">
            {pairing.map((p) => (
              <li key={p.user_id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d6e0f0] bg-white px-4 py-3">
                <b className="min-w-0 basis-full break-words sm:basis-0 sm:flex-1">{p.name}</b>
                <button type="button" onClick={() => setRole(p, "pairing", false)} disabled={action.busy} className={`${dangerBtn} font-['Prompt',sans-serif]`}>ลบออก</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <details className="rounded-xl border border-[#d6e0f0] bg-white p-4">
          <summary className="cursor-pointer font-semibold text-[#0a1f4d]">ลบแล้ว / หมดอายุ ({history.length})</summary>
          <ul className="mt-2 space-y-1 text-sm text-[#556]">
            {history.map((r) => (
              <li key={r.id}>{r.name} · {r.kind === "account" ? "บัญชี" : "ลิงก์"} · {r.revoked_at ? `ลบเมื่อ ${when(r.revoked_at)}` : `หมดอายุ ${when(r.expires_at)}`}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** สรุปเอกสารรับเงินของกรรมการ + สต๊าฟ และคัดลอกรายชื่อที่ยังขาดไปแจ้งไลน์ */
function CrewSummary({ items, title, copied, setCopied }: { items: PayoutItem[]; title: string; copied: boolean; setCopied: (v: boolean) => void }) {
  if (items.length === 0) return null;
  const live = items.filter((i) => !i.cancelled_at);
  const paid = live.filter((i) => i.pay_status === "paid").length;
  const missing = live.filter((i) => payoutMissing(i).length > 0);
  const copy = async () => {
    const text = lineMessage(live, { title: `${title} · ค่าตอบแทนกรรมการ / สต๊าฟ`, link: `${location.origin}/account/payouts` });
    try { await navigator.clipboard.writeText(text); } catch { /* not allowed */ }
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#e3b23c] bg-[#fffaf0] p-3 text-sm">
      <span>เอกสารค่าตอบแทน <b>{live.length}</b> รายการ · 💸 โอนแล้ว <b>{paid}</b> · ✓ เอกสารครบ <b>{live.length - missing.length}</b> · <span className="font-bold text-[#a1251b]">ยังขาด {missing.length}</span></span>
      {missing.length > 0 && <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl bg-[#06c755] px-4 font-bold text-white">{copied ? "✓ คัดลอกแล้ว" : `📋 คัดลอกรายชื่อที่ยังขาด (${missing.length}) ไปแจ้งไลน์`}</button>}
    </div>
  );
}
