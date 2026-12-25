"use client";
import Link from "next/link";
import MenuIcon, { type MenuIconName } from "@/components/MenuIcon";
import { EyeIcon, usePublicVisits } from "@/components/PublicVisits";
import { visitNumber } from "@/lib/public-visits";
import { thaiDate } from "@/lib/division-display";
import css from "./Visits.module.css";

const GROUPS: Record<string, { label: string; icon: MenuIconName; href?: string }> = {
  home: { label: "หน้าแรก", icon: "home", href: "/" },
  profiles: { label: "โปรไฟล์นักกีฬา (รวมทุกคน)", icon: "athlete" },
  directory: { label: "ทำเนียบนักกีฬา", icon: "dan", href: "/dan" },
  tournaments: { label: "รายการแข่งขัน", icon: "trophy", href: "/tournaments" },
  live: { label: "ผลสดและการจับคู่", icon: "entrants" },
  results: { label: "ผลการแข่งขัน", icon: "results", href: "/results" },
  stats: { label: "อันดับ สถิติ และ RATING POINT", icon: "stats", href: "/stats" },
  go_fan: { label: "GO FAN", icon: "fan", href: "/go-fan" },
  news: { label: "ข่าวสาร", icon: "news", href: "/news" },
  gallery: { label: "อัลบั้มภาพ", icon: "gallery", href: "/gallery" },
  info: { label: "สถาบันและข้อมูลทั่วไป", icon: "faq" },
};

export default function VisitsBoard() {
  const { data, done } = usePublicVisits();
  if (!data) return <p className="gt-card p-6 text-center" role="status">{done ? "ยังโหลดสถิติไม่ได้ กรุณาลองใหม่อีกครั้ง" : "กำลังโหลดสถิติ…"}</p>;
  const rows = data.groups.filter((g) => GROUPS[g.key]);
  const max = Math.max(...rows.map((g) => g.n), 1);
  return (
    <div className={css.board}>
      <section className={css.hero} aria-label="ยอดรวม">
        <div className={css.total}><EyeIcon className={css.eye} /><div><span>เข้าชมสะสม</span><strong>{visitNumber(data.total)}</strong><span>ครั้ง ตั้งแต่ {thaiDate(data.since, "short")}</span></div></div>
        <div className={css.cert}><MenuIcon name="documents" /><div><span>ดาวน์โหลดใบประกาศ</span><strong>{visitNumber(data.certificates)}</strong><span>ครั้ง</span></div></div>
      </section>
      <section className={css.panel} aria-labelledby="visit-groups">
        <h2 id="visit-groups">แต่ละส่วนของเว็บ</h2>
        <ol>{rows.map((g) => {
          const x = GROUPS[g.key];
          const body = <><span className={css.icon}><MenuIcon name={x.icon} /></span><span className={css.label}>{x.label}</span><b>{visitNumber(g.n)}</b><span className={css.bar} aria-hidden="true"><i style={{ width: `${Math.max((g.n / max) * 100, 1.5)}%` }} /></span></>;
          return <li key={g.key}>{x.href ? <Link href={x.href}>{body}</Link> : <div>{body}</div>}</li>;
        })}</ol>
      </section>
      <p className={css.note}>นับจำนวนครั้งที่เปิดหน้า ไม่ใช่จำนวนคน ไม่รวมหน้าส่วนตัว หน้าสมัคร หน้าการเงิน และหน้าของผู้จัด ปรับยอดทุก 5–15 นาที</p>
    </div>
  );
}
