"use client";

// "บัญชีเดียว ทำได้หลายหน้าที่": มีหน้าที่อะไรแล้ว เปิดได้เลย · ยังไม่มี บอกวิธีเพิ่ม
import Link from "next/link";
import css from "./MyRoles.module.css";

type Row = { icon: string; title: string; has: boolean; body: string; href?: string; cta?: string };
export default function MyRoles({ athlete, academies, referee, organizer, folded }: { athlete: boolean; academies: string[]; referee: number; organizer: boolean; folded?: boolean }) {
  const rows: Row[] = [
    { icon: "⚫", title: "นักกีฬา", has: athlete, ...(athlete ? { body: "โปรไฟล์ สถิติ และใบประกาศในหน้านี้" } : { body: "เคยลงแข่ง เชื่อมประวัติเดิมด้วยรหัส GO · ไม่เคยแข่ง ข้ามได้", href: "/account/link-athlete", cta: "+ เชื่อม" }) },
    { icon: "🏫", title: "ครู / โรงเรียน / สถาบัน", has: academies.length > 0, ...(academies.length ? { body: academies.join(", "), href: "/institution", cta: "เปิด" } : { body: "สำหรับคุณครู เลือกโรงเรียนหรือสถาบัน แล้วดูผลนักเรียนได้ทันที", href: "/institution", cta: "+ เพิ่ม" }) },
    { icon: "📋", title: "กรรมการ", has: referee > 0, ...(referee ? { body: `มีงานที่รับผิดชอบ ${referee} งาน`, href: "/account#referee", cta: "เปิด" } : { body: "แจ้งผู้จัดงานให้เพิ่มชื่อคุณ งานจะขึ้นเองในบัญชีนี้" }) },
    { icon: "🏆", title: "ผู้จัดการแข่งขัน", has: organizer, ...(organizer ? { body: "จัดรายการ จับคู่ และลงผล", href: "/organizer", cta: "เปิด" } : { body: "แจ้งเจ้าของระบบให้เปิดสิทธิ์" }) },
  ];
  if (!athlete) rows.splice(1, 0, rows.shift()!); // ครู/สถาบันขึ้นก่อน เมื่อไม่มีโปรไฟล์นักกีฬา
  const n = rows.filter((r) => r.has).length;
  const list = <>
    <ul>{rows.map((r) => <li key={r.title} data-has={r.has || undefined}>
      <span aria-hidden="true">{r.icon}</span>
      <div><b>{r.title}{r.has && <i>✓ มีแล้ว</i>}</b><small>{r.body}</small></div>
      {r.href && (r.href.includes("#") ? <a href={r.href} onClick={() => setTimeout(() => window.location.reload(), 0)}>{r.cta}</a> : <Link href={r.href}>{r.cta}</Link>)}
    </li>)}</ul>
    {n > 1 && <p>สลับหน้าที่ได้ทุกหน้า ที่แถบ “โหมดปัจจุบัน” ด้านบนสุด ไม่ต้องเข้าสู่ระบบใหม่</p>}
  </>;
  const title = "หน้าที่ของฉัน", sub = "บัญชีเดียว ทำได้หลายหน้าที่";
  if (folded) return <details className={css.box}><summary><span>{title}<small>เป็นครู กรรมการ หรือผู้จัดด้วย? กดเพิ่มที่นี่</small></span></summary>{list}</details>;
  return <section className={css.box} aria-labelledby="my-roles"><h2 id="my-roles">{title}<small>{sub}</small></h2>{list}</section>;
}
