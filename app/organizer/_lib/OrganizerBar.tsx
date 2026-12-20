"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import MenuIcon from "@/components/MenuIcon";
import ThemeToggle from "../../tournaments/[id]/_ui/ThemeToggle";
import { isPlatformAdmin, staffDb, useStaff } from "./staff";
import { OPEN_MENU_EVENT } from "./OrganizerShell";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const AREA = new RegExp(`^/organizer/${UUID}(/(settings|finance|prizes|certificates|referees))?/?$`, "i");

/** หน้าในส่วนผู้จัด (มีเมนูด้านซ้าย / ปุ่มเมนูบนมือถือ) */
export function isOrganizerAreaPath(path: string, hasEventQuery: boolean) {
  return AREA.test(path) || (path === "/organizer/payouts" && hasEventQuery);
}

/** Platform admin only: shows up when the automatic system found something abnormal. Checked once per page, no polling. */
function Attention() {
  const admin = isPlatformAdmin(useStaff());
  const path = usePathname();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (admin) void staffDb()?.rpc("gt_auto_attention_v1").then(({ data }) => setN(Array.isArray(data) ? data.length : 0));
  }, [admin, path]);
  if (!admin || !n || path === "/organizer/institutions") return null;
  return <Link href="/organizer/institutions" className="block bg-[#b3261e] px-4 py-2.5 text-center text-[15px] font-semibold text-white">มี {n} เรื่องที่ต้องดู · แตะเพื่อเปิด</Link>;
}

function Bar() {
  const staff = useStaff();
  const pathname = usePathname() ?? "";
  const search = useSearchParams();
  const area = isOrganizerAreaPath(pathname, Boolean(search?.get("event")));
  const signedIn = staff.status === "staff" || staff.status === "not_staff";
  return (
    <header className="gt-sitebar sticky top-0 z-20 overflow-hidden border-b-[3px] border-[#d4a634] bg-[linear-gradient(100deg,#0a2f78,#0b3d91_55%,#0d47a8)] print:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="relative mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-2.5">
        <Link href="/organizer" className="flex min-w-0 items-center gap-3" aria-label="GO TOURNAMENT ผู้จัดการแข่งขัน">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/organizer-ui/stones.png" alt="" className="h-9 w-9 shrink-0 object-contain drop-shadow" />
          <span aria-hidden="true" className="hidden h-7 w-px bg-white/50 sm:block" />
          <span className="truncate font-['Kanit','Prompt',sans-serif] text-[20px] font-semibold tracking-wide text-white sm:text-[24px]">GO <span className="text-[#f1c75b]">TOURNAMENT</span></span>
        </Link>
        <span className="hidden text-sm text-white/85 xl:block">{pathname.startsWith("/organizer/platform") ? "ผู้ดูแลระบบ • เฉพาะเจ้าของ" : pathname.includes("/pairing") ? "หน้าจับคู่ / ลงผล" : "จัดการแข่งขัน"}</span>
        <div className="ml-auto flex items-center gap-2">
          {signedIn && <Link href="/" aria-label="หน้าแรก" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-white/50 px-2.5 font-['Prompt',sans-serif] text-[15px] text-white hover:bg-white/10"><MenuIcon name="home" className="h-5 w-5" /><span className="hidden sm:inline">หน้าแรก</span></Link>}
          {signedIn && (
            <span className={`${area ? "hidden lg:flex" : "hidden sm:flex"} max-w-[16rem] items-center gap-2 font-['Prompt',sans-serif] text-[15px] text-white`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" strokeLinecap="round" /></svg>
              <span className="truncate">{staff.email}</span>
            </span>
          )}
          {signedIn && (
            <button type="button" onClick={() => staffDb()?.auth.signOut()} className={`${area ? "hidden lg:inline-flex" : "inline-flex"} min-h-11 items-center gap-2 rounded-xl border border-white/50 px-3 font-['Prompt',sans-serif] text-[15px] text-white hover:bg-white/10`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M9 16l-4-4 4-4M5 12h11" /></svg>
              <span className="hidden sm:inline">ออกจากระบบ</span><span className="sr-only sm:hidden">ออกจากระบบ</span>
            </button>
          )}
          <span className="hidden sm:block"><ThemeToggle /></span>
          {area && (
            <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_MENU_EVENT))} aria-label="เปิดเมนูส่วนผู้จัด"
              className="grid h-11 w-11 place-items-center rounded-xl text-white hover:bg-white/10 lg:hidden">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
          )}
        </div>
      </div>
      <Attention />
    </header>
  );
}

export default function OrganizerBar() {
  return <Suspense fallback={<header className="gt-sitebar sticky top-0 z-20 h-[62px] bg-[#0b3d91]" />}><Bar /></Suspense>;
}
