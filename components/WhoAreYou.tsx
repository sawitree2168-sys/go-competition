"use client";

// "คุณเป็นใคร" — วิธีเข้าใช้ของแต่ละหน้าที่ ที่เดียวทั้งหน้าเข้าสู่ระบบและหน้าวิธีเข้าสู่ระบบ
import Link from "next/link";
import { useState } from "react";
import css from "./WhoAreYou.module.css";

type Role = { id: string; icon: string; title: string; type: string; then: string; note?: string; cta?: { href: string; label: string } };
export const ROLES: Role[] = [
  { id: "athlete", icon: "⚫", title: "นักกีฬา / ผู้ปกครอง", type: "ชื่อ-นามสกุลนักกีฬา หรือรหัส GO", then: "ดูโปรไฟล์ สถิติ ผลแข่ง และใบประกาศ" },
  { id: "school", icon: "🎒", title: "ครูโรงเรียน", type: "อีเมลที่สมัครไว้", then: "ดูผลของนักเรียนทุกคน และทำรายงานส่งโรงเรียน",
    note: "พานักเรียนมาแข่งแต่ไม่ได้ลงแข่งเอง ใช้ได้เลย ไม่ต้องมีโปรไฟล์นักกีฬา", cta: { href: "/signup?type=school", label: "ยังไม่มีบัญชี สมัครครูโรงเรียน" } },
  { id: "teacher", icon: "👩‍🏫", title: "ครูสถาบัน / ครูอิสระ", type: "อีเมลหรือชื่อที่ใช้สมัคร", then: "ดูแลนักเรียน ติดตามผล และสมัครแข่งเป็นกลุ่ม",
    note: "มีบัญชีนักกีฬาอยู่แล้ว ใช้บัญชีเดิม เข้าแล้วเพิ่มที่ “หน้าที่ของฉัน” ไม่ต้องสมัครใหม่", cta: { href: "/signup?type=institution", label: "ยังไม่มีบัญชี สมัครครู" } },
  { id: "owner", icon: "🏫", title: "เจ้าของสถาบัน", type: "ชื่อสถาบัน หรืออีเมลที่สมัครไว้", then: "จัดการนักเรียน ครู โลโก้ และใบสมัครของสถาบัน",
    cta: { href: "/signup?type=owner", label: "ยังไม่มีบัญชี สมัครเจ้าของสถาบัน" } },
  { id: "referee", icon: "📋", title: "กรรมการ", type: "ชื่อของตัวเอง (เป็นนักกีฬา ใช้บัญชีนักกีฬา)", then: "เปิดงานที่ได้รับมอบหมาย เช็กอินและลงผล",
    note: "ผู้จัดต้องเพิ่มชื่อคุณเป็นกรรมการของงานก่อน งานจึงจะขึ้น" },
  { id: "organizer", icon: "🏆", title: "ผู้จัดการแข่งขัน", type: "ชื่อทีมผู้จัด หรืออีเมลที่ได้รับสิทธิ์", then: "จัดรายการ จับคู่ ลงผล และดูใบสมัคร",
    note: "สิทธิ์ผู้จัดเปิดให้โดยเจ้าของระบบ" },
];

function Detail({ r }: { r: Role }) {
  return <>
    <dl><div><dt>ช่องชื่อพิมพ์</dt><dd>{r.type}</dd></div><div><dt>เข้าแล้ว</dt><dd>{r.then}</dd></div></dl>
    {r.note && <p>{r.note}</p>}
    {r.cta && <Link href={r.cta.href}>{r.cta.label} →</Link>}
  </>;
}

export default function WhoAreYou({ all = false }: { all?: boolean }) {
  const [on, setOn] = useState("");
  const role = ROLES.find((r) => r.id === on);
  return (
    <section className={css.box} aria-labelledby="who-h">
      <h2 id="who-h">คุณเป็นใคร?{!all && <small>แตะเพื่อดูวิธีเข้าใช้</small>}</h2>
      {all ? <div className={css.all}>{ROLES.map((r) => <article key={r.id}><h3><span aria-hidden="true">{r.icon}</span>{r.title}</h3><Detail r={r} /></article>)}</div> : <>
        <div className={css.tiles}>{ROLES.map((r) => (
          <button key={r.id} type="button" aria-expanded={on === r.id} aria-controls="who-detail" onClick={() => setOn(on === r.id ? "" : r.id)}>
            <span aria-hidden="true">{r.icon}</span>{r.title}</button>))}</div>
        {role && <div id="who-detail" className={css.detail} role="status"><Detail r={role} /></div>}
      </>}
      <p className={css.one}><b>1 คนใช้ 1 บัญชี</b> ทำหลายหน้าที่ได้ เข้าแล้วเปิด “บัญชีของฉัน” ดูที่ “หน้าที่ของฉัน”</p>
    </section>
  );
}
