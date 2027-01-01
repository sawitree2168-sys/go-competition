"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import Gate from "../../_lib/Gate";
import OrganizerShell from "../../_lib/OrganizerShell";
import { staffDb, useStaff } from "../../_lib/staff";
import { OrganizerQueue } from "@/app/tournaments/[id]/_ui/RegisterPanel";
import { thaiDate } from "@/lib/division-display";
import { ChangePolicy, ChangeRequests } from "../ChangeRequests";
import SeatSettings from "./SeatSettings";
import PaymentSettings from "../PaymentSettings";

const TABS = [
  { key: "entries", label: "ตรวจใบสมัคร", hint: "ดูสลิป แล้วกดอนุมัติ" },
  { key: "requests", label: "ถอนตัว / คืนเงิน", hint: "ตรวจคำขอ และบันทึกว่าโอนคืนแล้ว" },
  { key: "seats", label: "จำนวนรับ", hint: "เพิ่มหรือลดจำนวนคนของแต่ละรุ่น" },
  { key: "payment", label: "บัญชีรับเงิน", hint: "เลขบัญชีและ QR ที่ผู้สมัครจะเห็น" },
  { key: "terms", label: "เงื่อนไขคืนเงิน", hint: "วันที่ถอนตัวได้ และเปอร์เซ็นต์คืนเงิน" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function RegistrationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="registration"><Registration id={id} /></OrganizerShell></Gate>;
}

/** การรับสมัคร: everything an organiser does with web sign-ups. /registration?tab=payment opens one part directly. */
function Registration({ id }: { id: string }) {
  const staff = useStaff();
  const [tab, setTab] = useState<Tab>(() => {
    const t = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return TABS.find((x) => x.key === t)?.key ?? "entries";
  });
  const [ev, setEv] = useState<{ title: string; event_date: string | null } | null>(null);
  useEffect(() => {
    if (staff.status !== "staff") return;
    staffDb()!.from("gt_tournaments").select("title,event_date").eq("id", id).maybeSingle().then(({ data }) => setEv(data), () => {});
  }, [id, staff.status]);
  const now = TABS.find((t) => t.key === tab)!;
  const pick = (t: Tab) => { setTab(t); window.history.replaceState(null, "", `?tab=${t}`); };
  return (
    <div className="space-y-4">
      <div>
        <nav aria-label="breadcrumb" className="font-['Prompt',sans-serif] text-[15px] text-slate-600"><Link href={`/organizer/${id}`} className="text-[#0b4fb3] hover:underline">ภาพรวม</Link> / การรับสมัคร</nav>
        <h1 className="mt-1 font-['Kanit','Prompt',sans-serif] text-[28px] font-semibold leading-tight">การรับสมัคร</h1>
        {ev && <p className="font-['Sarabun','Prompt',sans-serif] text-base text-slate-600">{ev.title} • {thaiDate(ev.event_date)}</p>}
      </div>
      <div role="tablist" aria-label="ส่วนของการรับสมัคร" className="grid grid-cols-2 gap-2 lg:grid-cols-6">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" id={`tab-${t.key}`} aria-selected={tab === t.key} aria-controls="registration-panel" onClick={() => pick(t.key)}
            className={`min-h-14 rounded-xl border-2 px-2 font-['Prompt',sans-serif] text-[16px] font-semibold ${tab === t.key ? "border-[#0b3d91] bg-[#0b3d91] text-white" : "border-[#c9d4e5] bg-white text-[#0b3d91]"}`}>{t.label}</button>
        ))}
        <Link href={`/organizer/${id}/prizes?tab=rules`} className="flex min-h-14 items-center justify-center rounded-xl border-2 border-[#c9d4e5] bg-white px-2 font-['Prompt',sans-serif] text-[16px] font-semibold text-[#0b3d91]">แก้เงินรางวัล →</Link>
      </div>
      <section id="registration-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="rounded-2xl border border-[#dbe3ef] bg-white p-4 shadow-sm">
        <p className="mb-3 font-['Sarabun','Prompt',sans-serif] text-base text-slate-600">{now.hint}</p>
        {tab === "entries" && <OrganizerQueue tournamentId={id} bare />}
        {tab === "requests" && <ChangeRequests id={id} />}
        {tab === "seats" && <SeatSettings id={id} />}
        {tab === "payment" && <PaymentSettings id={id} />}
        {tab === "terms" && <ChangePolicy id={id} />}
      </section>
    </div>
  );
}
