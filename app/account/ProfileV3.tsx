"use client";

/* Athlete Profile V3 (approved mockup 7 ธ.ค. 2569) — UI only.
   PNG is used only for the hero background; every frame, badge, plate, button, card and ribbon is CSS/SVG
   so nothing blurs or breaks when the screen is larger than the artwork. Data, links and permissions are
   the same as before (AccountView passes them in). */
import "./profile-v3.css";
import { TemplateSurface } from "@/components/templates/PageTemplates";
import AthleteAvatar from "@/components/AthleteAvatar";
import { ExamMedal } from "@/components/ExamPasses";
import Link from "next/link";
import type { HistoryStats } from "@/lib/central-history";
import { Laurel, V3Icon, type V3IconName } from "./ProfileIconsV3";

export type V3Athlete = { id: string; go_id: string; name: string; rank: string | null; has_profile: boolean };
export type V3Details = { photo: string | null; rank: string | null; history: HistoryStats | null; exam?: string | null } | null;

type Item = { label: string; sub?: string; href: string | null; icon: V3IconName };

export default function ProfileV3({ athlete, details, roles, school: schoolProp, below }: { below?: React.ReactNode; athlete: V3Athlete; details: V3Details; roles: string[]; school?: string | null }) {
  const school = schoolProp ?? null;
  const rank = details?.rank || athlete.rank;
  const history = details?.history ?? null;
  const publicHistory = history && /^GO[0-9-]{6,24}$/.test(athlete.go_id) ? `/athletes/history/${athlete.go_id}` : null;
  const competitionProfile = athlete.has_profile ? `/athletes/${athlete.id}` : null;
  const historyHref = publicHistory ?? competitionProfile;
  const fmt = (n: number | undefined | null) => (n == null ? "—" : n.toLocaleString("th-TH"));
  const metrics: { label: string; value: string; icon: V3IconName; tone: string }[] = [
    { label: "กระดาน", value: fmt(history?.games), icon: "match", tone: "gold" },
    { label: "ชนะ", value: fmt(history?.wins), icon: "win", tone: "green" },
    { label: "แพ้", value: fmt(history?.losses), icon: "lose", tone: "red" },
    { label: "อัตราชนะ", value: history?.win_percent == null ? "—" : `${history.win_percent.toLocaleString("th-TH")}%`, icon: "rate", tone: "gold" },
  ];
  const items: Item[] = [
    { label: "ประวัติ", sub: "การแข่งขัน", href: historyHref && `${historyHref}#rounds`, icon: "history" },
    { label: "ผลงาน", sub: "และรางวัล", href: historyHref, icon: "achievement" },
    { label: "ใบประกาศ", href: competitionProfile ? `${competitionProfile}#athlete-certificates` : publicHistory ? `${publicHistory}#athlete-certificates` : null, icon: "certificate" },
    { label: "เงินรางวัล", href: "/account/prizes", icon: "prize" },
    { label: "บัญชีรับเงิน", href: "/account/prizes", icon: "bank" },
    { label: "เอกสาร", href: "/account/payouts", icon: "document" },
    { label: "สังกัด", sub: "และบทบาท", href: "#v3-affiliation", icon: "team" },
    { label: "Portfolio", sub: "เร็ว ๆ นี้", href: null, icon: "portfolio" },
  ];
  const rankText = rank || "—";
  const rankSize = rankText.length <= 3 ? "l" : rankText.length <= 5 ? "m" : "s";
  const roleText = roles.length ? roles.join(" · ") : "นักกีฬา";

  const tile = (i: Item, cls: string) => {
    const body = <><V3Icon name={i.icon} /><span className="v3-tile-label">{i.label}{i.sub && <><br /><span>{i.sub.split("|").map((w) => <span key={w} className="v3-nb">{w}</span>)}</span></>}</span></>;
    return i.href ? <Link key={i.icon} href={i.href} className={cls}>{body}</Link>
      : <span key={i.icon} className={cls} aria-disabled="true" title={i.icon === "portfolio" ? "กำลังจัดทำ" : "ยังไม่มีข้อมูล"}>{body}</span>;
  };

  return (
    <TemplateSurface scope="profile"><div className="v3-profile">
      <div className="v3-top">
        <section className="v3-hero" aria-labelledby="my-profile">
          <h1 id="my-profile" className="v3-title" lang="th" style={{ letterSpacing: "normal", lineHeight: 1.4 }}><Laurel /><span>โปรไฟล์นักกีฬา</span><Laurel flip /></h1>
          <div className="v3-photo">
            <div className="v3-photo-in"><AthleteAvatar src={details?.photo} name={athlete.name} variant="portrait" className="h-full w-full" zoom /></div>
          </div>
          <div className="v3-rank" aria-label={`ระดับฝีมือ ${rankText}`}>
            <div className="v3-rank-in">
              <small>ระดับฝีมือ</small>
              <strong data-size={rankSize}>{rankText}</strong>
              <span className="v3-rank-deco" aria-hidden="true"><Laurel className="v3-rank-laurel" /><i className="v3-stone w" /><i className="v3-stone b" /><Laurel flip className="v3-rank-laurel" /></span>
            </div>
          </div>
          <p className="v3-name">{athlete.name}</p>
          <p className="v3-goid"><span>GO ID : <b>{athlete.go_id}</b></span></p>
        </section>
        {details?.exam && publicHistory && <Link href={`${publicHistory}#exam`} className="v3-exam"><ExamMedal className="v3-exam-medal" /><span><b>{details.exam}</b><small>ดูประวัติการสอบ ›</small></span></Link>}
        <div className="v3-under">
          <div id="v3-affiliation" className="v3-aff">
            <div><V3Icon name="school" /><p><small>สถานศึกษา</small><b>{school || (schoolProp === undefined ? "…" : "ยังไม่ระบุ")}</b></p></div>
            <div><V3Icon name="academy" /><p><small>สังกัดและบทบาท</small><b>{roleText}</b></p></div>
          </div>
          <Link href="/account/photo" className="v3-edit"><V3Icon name="pencil" />แก้ไขโปรไฟล์</Link>
        </div>
        <svg className="v3-swoosh" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="v3-sw" x1="0" x2="1"><stop offset="0" stopColor="#b9831f" /><stop offset=".45" stopColor="#ffe9a6" /><stop offset="1" stopColor="#c8922a" /></linearGradient></defs>
          <path d="M0 60V38C120 54 260 44 400 6V60z" fill="#f3f5fa" />
          <path d="M0 38C120 54 260 44 400 6" fill="none" stroke="url(#v3-sw)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      {below && <div className="px-3 pb-3 pt-1 sm:px-5">{below}</div>}
      <div className="v3-body">
        <nav className="v3-side" aria-label="ทางลัดนักกีฬา">
          <span className="v3-side-on"><V3Icon name="person" />โปรไฟล์นักกีฬา</span>
          {items.map((i) => tile({ ...i, label: i.sub ? `${i.label}${i.label === "Portfolio" ? " " : ""}${i.sub.replace("|", "")}` : i.label, sub: undefined }, "v3-side-item"))}
        </nav>
        <div className="v3-main">
          <section className="v3-stats" aria-labelledby="my-competition-stats">
            <h2 id="my-competition-stats"><V3Icon name="chart" />สถิติการแข่งขัน</h2>
            <dl>{metrics.map((m) => <div key={m.icon} data-tone={m.tone}><V3Icon name={m.icon} /><dd>{m.value}</dd><dt>{m.label}</dt></div>)}</dl>
            <p className="v3-note">ทุกปี · จากผลที่ตรวจสอบแล้ว{history && history.draws > 0 ? ` · เสมอ ${history.draws} เกม` : ""}</p>
          </section>
          <nav className="v3-menu" aria-label="เมนูนักกีฬา">{items.map((i) => tile(i, "v3-tile"))}</nav>
        </div>
      </div>
      <svg className="v3-ribbon" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="v3-rb" x1="0" x2="1"><stop offset="0" stopColor="#b47c18" /><stop offset=".3" stopColor="#ffeaa8" /><stop offset=".65" stopColor="#d9a53a" /><stop offset="1" stopColor="#fff0bd" /></linearGradient></defs>
        <path d="M0 40V22C90 4 180 30 260 24S360 8 400 12V40z" fill="#0b2d63" />
        <path d="M0 22C90 4 180 30 260 24S360 8 400 12" fill="none" stroke="url(#v3-rb)" strokeWidth="4" vectorEffect="non-scaling-stroke" />
      </svg>
    </div></TemplateSurface>
  );
}
