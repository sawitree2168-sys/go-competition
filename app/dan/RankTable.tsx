"use client";

import Link from "next/link";
import AthleteAvatar from "@/components/AthleteAvatar";
import { useState } from "react";

export type RankRow = {
  rank: number | null; dan: number; name: string; level: string | null; diamond: boolean; go_id: string | null; photo: string | null;
  profile_id: string | null; score: number | null; delta: number | null; max_score: number | null; last_played: string | null;
  active: boolean; status_source: "auto" | "admin"; next_level: boolean;
};
export type Ranking = { inactive_months: number; as_of: string | null; rows: RankRow[] };

const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

function NextLevelBadge({ level }: { level: string | null }) {
  const next = Number(level ?? 1) + 1;
  return (
    <span className="dan-rank-tag dan-rank-threshold-badge" title={`คะแนนถึงเกณฑ์ ${next} ดั้งแล้ว ระดับดั้งจะเปลี่ยนเมื่อสอบผ่าน`}>
      <span aria-hidden="true">★</span> ถึงเกณฑ์ {next} ดั้ง
    </span>
  );
}

function Status({ row }: { row: RankRow }) {
  return (
    <span className="dan-rank-tag dan-rank-status-badge" data-active={row.active}
      title={row.status_source === "admin" ? "กำหนดโดยผู้ดูแล" : undefined}>
      <span className="dan-status-dot" aria-hidden="true" />
      {row.active ? "Active" : "Inactive"}{row.status_source === "admin" && " ✎"}
    </span>
  );
}

function Delta({ value }: { value: number | null }) {
  if (value === null || value === 0) {
    return <span className="dan-rank-change"><span className="sr-only">การเปลี่ยนแปลง </span>–</span>;
  }
  return (
    <span className="dan-rank-tag dan-rank-change" data-direction={value > 0 ? "up" : "down"}>
      <span className="sr-only">{value > 0 ? "เพิ่มขึ้น" : "ลดลง"}</span>
      <span aria-hidden="true">{value > 0 ? "▲" : "▼"}</span> {num(Math.abs(value))}
    </span>
  );
}


type Props = { rows: RankRow[]; classRank: Map<number,number> | null };
export default function RankTable(props: Props & {mobilePreview:boolean}) {
  return <RankingItems {...props} cards={false}/>;
}
export function RankCards(props: Props) {
  return <RankingItems {...props} cards/>;
}
function RankingItems({rows,classRank,cards}:Props & {cards:boolean}) {
  const [open,setOpen]=useState<number|null>(null);
  const current=rows.find(r=>r.dan===open);
  return <>
    <ol id="dan-rank-list" className={cards?"score-items tiles":"score-items"} aria-label={classRank?"อันดับรุ่น":"อันดับประเทศ"}>
      {rows.map(row=>{
        const pos=classRank?classRank.get(row.dan):row.rank;
        return <li key={row.dan} data-place={pos}>
          <div className="score-photo"><AthleteAvatar src={row.photo} name={row.name} zoom variant="portrait"/></div>
          <button type="button" aria-expanded={open===row.dan} onClick={()=>setOpen(open===row.dan?null:row.dan)}>
            <span className="position"><span className="sr-only">{classRank?"อันดับรุ่น":"อันดับประเทศ"}</span>{pos??"–"}</span>
            <span className="identity"><b>{row.name}</b><small>{row.level??"–"} ดั้ง · {row.dan}</small></span>
            <span className="points"><strong>{row.score===null?"–":num(row.score)}</strong><Delta value={row.delta}/></span>
          </button>
        </li>
      })}
    </ol>
    {current && <dialog ref={el=>{if(el && !el.open)el.showModal()}} onCancel={()=>setOpen(null)} className="rank-info" aria-label={current.name}>
      <button type="button" aria-label="ปิด" onClick={()=>setOpen(null)}>✕</button>
      <h3>{current.name}</h3>
      <p>{current.level} ดั้ง · เลขดั้ง {current.dan}</p>
      <p>อันดับประเทศ {current.rank??"–"} · {num(current.score??0)} คะแนน</p>
      {current.last_played && <p>แข่งล่าสุด {shortDate(current.last_played)}</p>}
      <Status row={current}/> {current.next_level && <NextLevelBadge level={current.level}/>}
      {current.profile_id && <Link href={`/athletes/${current.profile_id}`}>ดูโปรไฟล์ →</Link>}
      {current.go_id && <Link href={`/athletes/history/${current.go_id}`}>ประวัติการแข่งขัน →</Link>}
    </dialog>}
  </>;
}
