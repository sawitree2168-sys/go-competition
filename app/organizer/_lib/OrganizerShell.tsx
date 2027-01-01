"use client";

import "@fontsource/kanit/500.css";
import "@fontsource/kanit/600.css";
import "@fontsource/sarabun/400.css";
import "@fontsource/sarabun/600.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { OrganizerArea } from "./lock";
import { isPlatformAdmin, staffDb, useStaff } from "./staff";

export type AreaKey = "overview" | "registration" | "settings" | "finance" | "prizes" | "payouts" | "receipts" | "certificates" | "referees" | "photos";
export const OPEN_MENU_EVENT = "gt:organizer-menu";

export const AREA_MENU: { key: AreaKey; label: string; hint: string; icon: string; href: (id: string) => string }[] = [
  { key: "overview", label: "ภาพรวม", hint: "", icon: "", href: (id) => `/organizer/${id}` },
  { key: "registration", label: "การรับสมัคร", hint: "ตรวจสลิป • คืนเงิน • บัญชีรับเงิน", icon: "📝", href: (id) => `/organizer/${id}/registration` },
  { key: "settings", label: "ตั้งค่างาน", hint: "รุ่นแข่งขัน • รอบ • กติกา", icon: "/organizer-ui/icon-settings.png", href: (id) => `/organizer/${id}/settings` },
  { key: "finance", label: "รายรับ–รายจ่าย", hint: "สรุปยอดและบันทึกรายการ", icon: "/organizer-ui/icon-coins.png", href: (id) => `/organizer/${id}/finance` },
  { key: "prizes", label: "รางวัล / โอนเงิน", hint: "ตรวจรางวัลและสถานะจ่าย", icon: "/organizer-ui/icon-trophy.png", href: (id) => `/organizer/${id}/prizes` },
  { key: "payouts", label: "เอกสารการรับเงิน", hint: "ใบรับเงินและเอกสาร", icon: "/organizer-ui/icon-document.png", href: (id) => `/organizer/payouts?event=${id}` },
  { key: "receipts", label: "ใบเสร็จค่าสมัคร", hint: "ออกใบเสร็จให้ครูไปเบิก", icon: "/organizer-ui/icon-document.png", href: (id) => `/organizer/${id}/receipts` },
  { key: "certificates", label: "ใบประกาศ", hint: "แม่แบบและการเผยแพร่", icon: "/organizer-ui/icon-certificate.png", href: (id) => `/organizer/${id}/certificates` },
  { key: "referees", label: "จัดการกรรมการ", hint: "รายชื่อและมอบหมายหน้าที่", icon: "/organizer-ui/icon-people.png", href: (id) => `/organizer/${id}/referees` },
  { key: "photos", label: "อัลบั้มภาพ", hint: "ลิงก์รูปภาพในงาน (Google Drive)", icon: "📸", href: (id) => `/organizer/${id}/photos` },
];

function HomeIcon() {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" /></svg>;
}

function MenuList({ eventId, active, onPick }: { eventId: string; active: AreaKey; onPick?: () => void }) {
  const staff = useStaff();
  return (
    <ul className="space-y-1">
      {AREA_MENU.map((m) => {
        const on = m.key === active;
        return (
          <li key={m.key}>
            <Link href={m.href(eventId)} onClick={onPick} aria-current={on ? "page" : undefined}
              className={`flex min-h-12 items-center gap-3 rounded-xl px-3 font-['Prompt',sans-serif] text-[16px] ${on ? "bg-[linear-gradient(90deg,#0b3d91,#1556c0)] font-medium text-white shadow" : "text-black hover:bg-[#eef3fb]"}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center ${on ? "text-white" : "text-[#0b3d91]"}`}>
                {m.icon && !m.icon.startsWith("/") ? <span className="text-2xl leading-none" aria-hidden="true">{m.icon}</span>
                  : m.icon
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.icon} alt="" className={`max-h-7 max-w-7 object-contain ${on ? "brightness-0 invert" : ""}`} />
                  : <HomeIcon />}
              </span>
              <span className="min-w-0 truncate">{m.label}</span>
            </Link>
          </li>
        );
      })}
      {isPlatformAdmin(staff) && <li><Link href="/organizer/platform#photo-inbox" onClick={onPick} className="mt-3 flex min-h-12 items-center rounded-xl border-2 border-[#d4a634] bg-[#fdf6e3] px-3 font-['Prompt',sans-serif] text-[16px] font-medium text-[#0b2a5c]">ตรวจผลที่ผู้ปกครองส่ง</Link></li>}
    </ul>
  );
}

/** Layout for the organizer's private area of one event: left menu on desktop, a drawer on phones. Content shows only while unlocked. */
export default function OrganizerShell({ eventId, active, children }: { eventId: string; active: AreaKey; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const staff = useStaff();
  useEffect(() => {
    const f = () => setOpen(true);
    window.addEventListener(OPEN_MENU_EVENT, f);
    return () => window.removeEventListener(OPEN_MENU_EVENT, f);
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open]);

  return (
    <div className="gt-org-shell -mx-3 -mt-4 min-h-[calc(100vh-64px)] bg-[linear-gradient(180deg,#eaf1fb,#f4f7fc_40%,#eef3fa)] px-3 pb-24 pt-4 text-black sm:-mx-5 sm:px-5">
      <div className="mx-auto flex max-w-[1400px] gap-5">
        <aside className="sticky top-[76px] hidden h-fit w-[250px] shrink-0 rounded-2xl border border-[#dbe3ef] bg-white p-4 shadow-[0_2px_10px_rgba(11,42,92,0.08)] lg:block" aria-label="เมนูส่วนผู้จัด">
          <p className="font-['Kanit','Prompt',sans-serif] text-[24px] font-semibold leading-tight">ส่วนผู้จัด</p>
          <div className="mb-3 mt-2 h-[3px] w-full rounded bg-[linear-gradient(90deg,#d4a634,#f1d27a,#d4a634)]" />
          <MenuList eventId={eventId} active={active} />
          <Link href={`/organizer/${eventId}/pairing`} className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#d4a634] bg-[#fdf6e3] px-3 font-['Prompt',sans-serif] text-[15px] font-medium text-[#0b2a5c]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/organizer-ui/stones.png" alt="" className="h-6 w-6 object-contain" /> หน้าจับคู่ / ลงผล
          </Link>
        </aside>
        <div className="min-w-0 flex-1">
          <OrganizerArea eventId={eventId}>{children}</OrganizerArea>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-[1000] lg:hidden" role="dialog" aria-modal="true" aria-label="เมนูส่วนผู้จัด">
          <button type="button" aria-label="ปิดเมนู" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <nav className="absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col overflow-y-auto bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <p className="font-['Kanit','Prompt',sans-serif] text-[24px] font-semibold">ส่วนผู้จัด</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="ปิดเมนู" className="grid h-11 w-11 place-items-center rounded-full text-2xl text-black hover:bg-slate-100">✕</button>
            </div>
            <div className="mb-3 mt-1 h-[3px] w-full rounded bg-[linear-gradient(90deg,#d4a634,#f1d27a,#d4a634)]" />
            <MenuList eventId={eventId} active={active} onPick={() => setOpen(false)} />
            <Link href={`/organizer/${eventId}/pairing`} onClick={() => setOpen(false)} className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#d4a634] bg-[#fdf6e3] px-3 font-['Prompt',sans-serif] text-[16px] font-medium text-[#0b2a5c]">หน้าจับคู่ / ลงผล →</Link>
            <Link href="/organizer" onClick={() => setOpen(false)} className="mt-2 flex min-h-12 items-center justify-center rounded-xl border border-[#c9d4e5] px-3 font-['Prompt',sans-serif] text-[15px] text-black">รายการแข่งขันทั้งหมด</Link>
            <div className="mt-auto border-t border-[#dbe3ef] pt-3">
              <p className="truncate font-['Sarabun','Prompt',sans-serif] text-base text-slate-700">👤 {staff.status === "staff" ? staff.email : ""}</p>
              <button type="button" onClick={() => staffDb()?.auth.signOut()} className="mt-2 min-h-12 w-full rounded-xl border-2 border-[#0b3d91] font-['Prompt',sans-serif] text-[16px] font-medium text-[#0b3d91]">ออกจากระบบ</button>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
