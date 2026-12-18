"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import Gate from "../../_lib/Gate";
import OrganizerShell from "../../_lib/OrganizerShell";
import { ErrorNote, staffDb, useAction, useStaff } from "../../_lib/staff";
import { thaiDate } from "@/lib/division-display";
import EventSettings from "../EventSettings";
import ByeRuleSetting from "../ByeRuleSetting";
import NameChangesAdmin from "../../_lib/NameChangesAdmin";
import DivisionRuleSetting from "../DivisionRuleSetting";
import LiveStatusSettings from "../LiveStatusSettings";

type Mode = "web" | "external" | "closed";
const MODE_LABEL: Record<Mode, string> = { web: "รับสมัครผ่านเว็บนี้ (ผู้จัดอนุมัติ)", external: "ฟอร์มภายนอก เช่น Google Form", closed: "ปิดรับสมัคร" };
type Ev = { title: string; event_date: string | null; registration_mode: Mode | null; registration_url: string | null; bye_sos_mode: string | null; division_check_rule: string | null };

export default function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="settings"><Settings id={id} /></OrganizerShell></Gate>;
}

function Settings({ id }: { id: string }) {
  const staff = useStaff();
  const [ev, setEv] = useState<Ev | null>(null);
  const load = useCallback(async () => {
    const r = await staffDb()!.from("gt_tournaments").select("title,event_date,registration_mode,registration_url,bye_sos_mode,division_check_rule").eq("id", id).maybeSingle();
    setEv(r.data as Ev | null);
  }, [id]);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(load); }, [staff.status, load]);
  if (!ev) return <p className="py-10 text-center text-slate-500">กำลังโหลด…</p>;
  return (
    <div className="space-y-4">
      <div>
        <nav aria-label="breadcrumb" className="font-['Prompt',sans-serif] text-[15px] text-slate-600"><Link href={`/organizer/${id}`} className="text-[#0b4fb3] hover:underline">ภาพรวม</Link> / ตั้งค่างาน</nav>
        <h1 className="mt-1 font-['Kanit','Prompt',sans-serif] text-[28px] font-semibold leading-tight">ตั้งค่างาน</h1>
        <p className="font-['Sarabun','Prompt',sans-serif] text-base text-slate-600">{ev.title} • {thaiDate(ev.event_date)}</p>
      </div>
      <EventSettings id={id} onSaved={load} />
      <section className="rounded-2xl border border-[#dbe3ef] bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-['Kanit','Prompt',sans-serif] text-[20px] font-semibold text-[#0b2a5c]">การรับสมัคร</h2>
        <RegistrationSettings key={`${ev.registration_mode}|${ev.registration_url}`} id={id} mode={ev.registration_mode ?? "closed"} url={ev.registration_url} onSaved={load} />
      </section>
      <section className="rounded-2xl border border-[#dbe3ef] bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-['Kanit','Prompt',sans-serif] text-[20px] font-semibold text-[#0b2a5c]">กติกาการนับบาย (SOS)</h2>
        <ByeRuleSetting key={ev.bye_sos_mode ?? "none"} id={id} mode={ev.bye_sos_mode} onSaved={load} />
        <DivisionRuleSetting key={ev.division_check_rule ?? "association"} id={id} rule={ev.division_check_rule} onSaved={load} />
        <NameChangesAdmin />
      </section>
      <section id="live-status" className="scroll-mt-4 rounded-2xl border border-[#dbe3ef] bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-['Kanit','Prompt',sans-serif] text-[20px] font-semibold text-[#0b2a5c]">สถานะการแข่งขันสด และ LINE OpenChat</h2>
        <LiveStatusSettings id={id} title={ev.title} />
      </section>
      <Link href={`/tournaments/${id}`} className="inline-flex min-h-12 items-center rounded-xl border-2 border-[#0b3d91] bg-white px-4 font-['Prompt',sans-serif] text-base font-medium text-[#0b3d91]">◉ ดูหน้าสาธารณะของงาน</Link>
    </div>
  );
}

function RegistrationSettings({ id, mode, url, onSaved }: { id: string; mode: Mode; url: string | null; onSaved: () => void }) {
  const [m, setM] = useState<Mode>(mode);
  const [u, setU] = useState(url ?? "");
  const [saved, setSaved] = useState(false);
  const action = useAction();
  const save = async () => {
    setSaved(false);
    const res = await action.run(() => staffDb()!.rpc("gt_staff_set_registration_mode_v1", { p_tournament: id, p_mode: m, p_url: m === "closed" ? null : u.trim() }));
    if (res) { setSaved(true); onSaved(); }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(MODE_LABEL) as Mode[]).map((k) => (
          <label key={k} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-[15px] ${m === k ? "border-[#0b3d91] font-semibold" : "border-[#c9d4e5]"}`}>
            <input type="radio" name="reg-mode" checked={m === k} onChange={() => { setM(k); setSaved(false); }} />{MODE_LABEL[k]}
          </label>
        ))}
      </div>
      {m !== "closed" && (
        <label className="block text-[15px]">{m === "web" ? "ลิงก์ Google Form เพิ่มเติม (ไม่บังคับ) · ผู้สมัครเลือกได้ว่าจะสมัครในเว็บหรือในฟอร์ม" : "ลิงก์แบบฟอร์ม (ไม่บังคับ)"}
          <input value={u} onChange={(e) => { setU(e.target.value); setSaved(false); }} placeholder="https://forms.gle/…" className="mt-1 block min-h-11 w-full rounded-xl border border-[#c9d4e5] bg-white px-3 text-black" />
        </label>
      )}
      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={action.busy} className="gt-gold-btn min-h-11 px-5 disabled:opacity-60">บันทึก</button>
        {saved && <span className="text-sm text-[var(--gt-ok)]">บันทึกแล้ว · หน้าสาธารณะอัปเดตภายใน 30 วินาที</span>}
      </div>
      <ErrorNote text={action.error} />
    </div>
  );
}
