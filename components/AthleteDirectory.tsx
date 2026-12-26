"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { athleteGradeLabel, type AthleteRankFamily } from "@/lib/athlete-directory-ranks";
import { markInAppNav } from "./BackLink";
import CompetitionPanel from "./CompetitionPanel";
import AthleteAvatar from "./AthleteAvatar";
import MenuIcon from "./MenuIcon";
import { SingleLineName } from "@/app/dan/RankTable";
import "./AthleteCards.css";

export type DirectoryAthlete = {
  go_id: string;
  full_name: string;
  photo: string | null;
  rank: string | null;
  rank_grade?: number | null;
  rank_total?: number;
  institution?: string | null;
  athlete_id?: string | null;
  events?: number;
  wins: number;
  losses: number;
  score?: number | null;
  dan_number?: number | null;
};

function AthleteCards({ rows }: { rows: DirectoryAthlete[] }) {
  return (
    <div className="ath-grid">
      {rows.map(athlete => (
        <article className="ath-card" key={athlete.go_id}>
          <p className="ath-top">
            <span className="ath-rank">{athlete.rank || "ไม่ระบุ"}</span>
            {!!athlete.events && <span className="ath-win">ชนะ {athlete.wins}</span>}
          </p>
          <div className="ath-photo">
            <AthleteAvatar src={athlete.photo} name={athlete.full_name} variant="portrait" zoom />
          </div>
          <Link href={`/athletes/history/${athlete.go_id}`} onClick={markInAppNav} className="ath-name">
            <h3><SingleLineName name={athlete.full_name} /></h3>
          </Link>
          <p className="ath-id">{athlete.go_id}</p>
          {athlete.institution && <p className="ath-school">{athlete.institution}</p>}
          <p className="ath-record">
            {athlete.events
              ? <><span>แพ้ <b>{athlete.losses}</b></span><span>{athlete.events} รายการ</span></>
              : <span>ยังไม่มีผลแข่งในระบบ</span>}
          </p>
          <div className="ath-links">
            <Link href={`/athletes/history/${athlete.go_id}`} onClick={markInAppNav} className="ath-main">ดูผลงาน</Link>
            <Link href={`/go-fan?search=${encodeURIComponent(athlete.full_name)}`} aria-label={`ติดตาม ${athlete.full_name}`} title="ติดตาม">☆</Link>
            <Link href={`/head-to-head?a=${athlete.go_id}`} aria-label={`สถิติการพบกัน ${athlete.full_name}`} title="สถิติการพบกัน"><MenuIcon name="stats" className="size-5" /></Link>
            {athlete.athlete_id && <Link href={`/athletes/${athlete.athlete_id}`} className="ath-main ath-profile">ดูโปรไฟล์</Link>}
          </div>
        </article>
      ))}
    </div>
  );
}

function AthleteTable({ rows }: { rows: DirectoryAthlete[] }) {
  return (
    <div className="portrait-table-wrap">
      <table className="portrait-directory-table ath-table">
        <colgroup><col /><col className="c-rank" /><col className="c-num" /><col className="c-num" /><col className="c-links" /></colgroup>
        <thead><tr><th>นักกีฬา</th><th>ระดับ</th><th>ชนะ</th><th>แพ้</th><th>ดูเพิ่ม</th></tr></thead>
        <tbody>
          {rows.map(athlete => (
            <tr key={athlete.go_id}>
              <td>
                <div className="portrait-table-person">
                  <AthleteAvatar src={athlete.photo} name={athlete.full_name} variant="portrait" zoom />
                  <div>
                    <Link href={`/athletes/history/${athlete.go_id}`} onClick={markInAppNav}><SingleLineName name={athlete.full_name} /></Link>
                    <small className="portrait-go-id">{athlete.go_id}</small>
                    {athlete.institution && <small>{athlete.institution}</small>}
                  </div>
                </div>
              </td>
              <td className="t-rank">{athlete.rank || "–"}</td>
              <td className="t-win">{athlete.events ? athlete.wins : "–"}</td>
              <td className="t-loss">{athlete.events ? athlete.losses : "–"}</td>
              <td className="t-links">
                <Link href={`/athletes/history/${athlete.go_id}`} onClick={markInAppNav} aria-label={`ดูผลงาน ${athlete.full_name}`}><span className="wide">ดู</span>ผลงาน</Link>
                <Link href={`/head-to-head?a=${athlete.go_id}`} aria-label={`สถิติการพบกัน ${athlete.full_name}`}><span className="wide">สถิติการ</span>พบกัน</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AthleteDirectory({ rows, initialView = "cards", rankFamily, grouped, total, pageControl }: {
  total?: number;
  pageControl?: React.ReactNode;
  rows: DirectoryAthlete[];
  initialView?: string;
  rankFamily: AthleteRankFamily | null;
  grouped: boolean;
}) {
  const [view, setViewState] = useState(initialView === "table" ? "table" : "cards");
  const router = useRouter(), pathname = usePathname(), search = useSearchParams();
  const setView = (value: "cards" | "table") => {
    setViewState(value);
    const params = new URLSearchParams(search.toString());
    if (value === "table") params.set("view", "table");
    else params.delete("view");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const rankGroups = new Map<number | null, DirectoryAthlete[]>();
  if (rankFamily) {
    for (const athlete of rows) {
      const grade = athlete.rank_grade ?? null;
      const group = rankGroups.get(grade);
      if (group) group.push(athlete);
      else rankGroups.set(grade, [athlete]);
    }
  }
  const Results = view === "cards" ? AthleteCards : AthleteTable;

  return (
    <CompetitionPanel className="portrait-directory" title="รายชื่อนักกีฬา" context="GO TOURNAMENT · รายชื่อนักกีฬา (ตามตัวกรองที่เลือก)"
      directoryHeading={<div className="directory-summary">
        <h2>พบนักกีฬา {(total ?? rows.length).toLocaleString("th-TH")} คน</h2>
        <div className="portrait-view-switch" role="group" aria-label="รูปแบบรายชื่อนักกีฬา">
            <button aria-pressed={view === "cards"} onClick={() => setView("cards")}>การ์ด</button>
            <button aria-pressed={view === "table"} onClick={() => setView("table")}>ตาราง</button>
          </div>
      </div>}
      pageControl={pageControl}>
      <section>
        <p className="directory-notice">สถิติปี 2569 ยังอยู่ระหว่างเพิ่มข้อมูล</p>
        {rankFamily ? (
          <div className="space-y-5">
            {Array.from(rankGroups, ([grade, athletes]) => {
              const label = athleteGradeLabel(rankFamily, grade);
              const params = new URLSearchParams(search.toString());
              params.set("level", grade === null ? rankFamily : `${rankFamily}${grade}`);
              params.delete("page");
              if (view === "table") params.set("view", "table");
              else params.delete("view");
              const total = athletes[0].rank_total ?? athletes.length;
              return (
                <section key={grade} aria-labelledby={`athlete-grade-${grade}`} className="space-y-2">
                  <header className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#eaf2fc] px-3 py-2 text-[#123f77]">
                    <h3 id={`athlete-grade-${grade}`} className="font-bold">{label} <span className="ml-1 text-xs font-medium">{total.toLocaleString("th-TH")} คน</span></h3>
                    {grouped && grade !== null && total > athletes.length && (
                      <Link href={`${pathname}?${params}`} className="inline-flex min-h-9 items-center text-xs font-semibold underline underline-offset-4">
                        ดูทั้งหมด {label} →
                      </Link>
                    )}
                  </header>
                  <Results rows={athletes} />
                </section>
              );
            })}
          </div>
        ) : <Results rows={rows} />}
      </section>
    </CompetitionPanel>
  );
}
