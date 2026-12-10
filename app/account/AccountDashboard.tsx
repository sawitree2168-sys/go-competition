"use client";

import { TemplateSurface } from "@/components/templates/PageTemplates";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import MenuIcon, { type MenuIconName } from "@/components/MenuIcon";
import styles from "./dashboard.module.css";

type Props = {
  name: string; role: string; email: string; institution: string | null;
  staff: boolean; academy: boolean; canResetOthers: boolean; usingDefault: boolean;
  recovery: ReactNode; notifications: ReactNode; athleteHelp: ReactNode; referee: ReactNode;
  pendingOrganizer: boolean; signOut: () => Promise<void>;
};
type Action = { title: string; body: string; href: string; icon: MenuIconName };

export default function AccountDashboard(p: Props) {
  const settings = useRef<HTMLDetailsElement>(null);
  const openSettings = () => {
    if (settings.current) {
      settings.current.open = true;
      settings.current.scrollIntoView({ behavior: "smooth", block: "start" });
      settings.current.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
    }
  };
  const actions: Action[] = [
    ...(p.staff ? [{ title: "ผู้จัดการแข่งขัน", body: "จัดการรายการ จับคู่ และลงผล", href: "/organizer", icon: "trophy" as const }] : []),
    ...(p.academy ? [{ title: "หน้าสถาบัน", body: "ดูแลนักเรียนและสมัครแข่งแบบกลุ่ม", href: "/institution", icon: "school" as const }] : []),
    { title: "เอกสารรับเงิน", body: "ค่ากรรมการและเงินรางวัล", href: "/account/payouts", icon: "documents" },
    { title: "เชื่อมโปรไฟล์", body: "เชื่อมโปรไฟล์นักกีฬาด้วยรหัส GO", href: "/account/link-athlete", icon: "athlete" },
    { title: "ส่งผลการแข่งขัน", body: "อัปเดตผลงานจากรายการอื่น", href: "/results/submit", icon: "upload" },
    { title: "การแข่งขัน", body: "สมัครแข่งขันและติดตามผล", href: "/tournaments", icon: "trophy" },
    { title: "สถานะการสมัคร", body: "ตรวจสอบและจัดการใบสมัคร", href: "/my-applications", icon: "register" },
  ];
  return <TemplateSurface scope="dashboard"><div className={styles.dashboard}>
    <aside className={styles.sidebar} aria-label="เมนูแดชบอร์ด">
      <Link href="/" className={styles.brand}><span className={styles.stones} aria-hidden="true"><i /><i /></span><span>GO<br /><small>TOURNAMENT</small></span></Link>
      <nav>
        <a href="#dashboard-home" className={styles.selected} aria-current="page"><MenuIcon name="menu" />แดชบอร์ด</a>
        <Link href="/tournaments"><MenuIcon name="trophy" />การแข่งขัน</Link>
        <Link href="/my-applications"><MenuIcon name="register" />สถานะการสมัคร</Link>
        <Link href="/account/payouts"><MenuIcon name="documents" />เอกสารรับเงิน</Link>
        <Link href="/account/link-athlete"><MenuIcon name="athlete" />เชื่อมโปรไฟล์นักกีฬา</Link>
        <button type="button" onClick={openSettings}><MenuIcon name="menu" />ตั้งค่าบัญชี</button>
      </nav>
    </aside>
    <div className={styles.content} id="dashboard-home">
      <header className={styles.heading}><h1>แดชบอร์ดของฉัน</h1><p>ยินดีต้อนรับกลับมา, {p.name}</p></header>
      <section className={styles.welcome} data-template-hero aria-label="ข้อมูลบัญชี">
        <span className={styles.avatar}><MenuIcon name="athlete" /></span>
        <div className={styles.identity}><h2>{p.name}</h2><span className={styles.badge}>{p.role}</span>{p.institution && <p>{p.institution}</p>}</div>
        {p.staff && <Link href="/organizer" className={styles.button}>ไปหน้าผู้จัด <span aria-hidden="true">→</span></Link>}
      </section>
      {p.notifications}
      <section aria-labelledby="dashboard-actions"><h2 id="dashboard-actions" className={styles.sectionTitle}>เมนูหลัก</h2>
        <div className={styles.grid}>{actions.map((a, i) => <Link key={a.href} href={a.href} className={styles.card} data-template-card>
          <span className={`${styles.icon} ${i % 2 ? styles.goldIcon : ""}`}><MenuIcon name={a.icon} /></span>
          <h3>{a.title}</h3><p>{a.body}</p><span className={styles.button}>เปิดใช้งาน <span aria-hidden="true">→</span></span>
        </Link>)}</div>
      </section>
      <details ref={settings} id="account-settings" className={styles.settings}>
        <summary><span className={styles.icon}><MenuIcon name="menu" /></span><span>บัญชีและความปลอดภัย<small>รหัสผ่านและการกู้บัญชี</small></span><span className={styles.summaryButton}>ตั้งค่าบัญชี <span aria-hidden="true">⌄</span></span></summary>
        <div className={styles.settingsBody}>{p.email && <p className={styles.email}>{p.email}</p>}{p.recovery || <p>บัญชีนี้เข้าสู่ระบบผ่านผู้ให้บริการที่เชื่อมต่อไว้</p>}
          {p.canResetOthers && <Link href="/account/reset" className={styles.button}>รีเซ็ตรหัสให้นักเรียน / ครู →</Link>}
        </div>
      </details>
      <Link href="/login/guide#athlete-profile-help" className={styles.help}><span className={styles.icon}><MenuIcon name="faq" /></span><span>หาโปรไฟล์นักกีฬาไม่เจอ?<small>ดูวิธีค้นหาและเชื่อมบัญชีด้วยรหัส GO</small></span><span className={styles.summaryButton}>ค้นหา →</span></Link>
      {p.usingDefault && <div className={styles.notice}><span><strong>ใช้รหัสผ่านเริ่มต้นอยู่</strong><small>เปลี่ยนรหัสผ่านได้ในตั้งค่าบัญชี (ไม่บังคับ)</small></span><button type="button" onClick={openSettings}>เปลี่ยนรหัสผ่าน →</button></div>}
      {p.pendingOrganizer && <div className={styles.notice}>รอเปิดสิทธิ์ผู้จัด · แจ้งเจ้าของระบบให้เพิ่มอีเมลนี้เป็นผู้จัด แล้วเข้าสู่ระบบใหม่</div>}
      {p.athleteHelp}{p.referee}
      <button type="button" onClick={p.signOut} className={styles.signOut}>ออกจากระบบ</button>
    </div>
  </div></TemplateSurface>;
}
