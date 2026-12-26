import Link from "next/link";
import AthleteAvatar from "./AthleteAvatar";
import { COMMITTEE, COMMITTEE_CHECKED, COMMITTEE_URL, FIRST_ROW, GO_TIMELINE, HONOR_ROLL } from "@/lib/honor-roll";
import "./HonorRoll.css";

type Card = { name: string; role: string; photo?: string; goId?: string; dan?: string };
const GROUPS: Card[][] = [HONOR_ROLL.slice(0, FIRST_ROW), COMMITTEE, HONOR_ROLL.slice(FIRST_ROW)];

function PersonCard({ p, startsGroup }: { p: Card; startsGroup: boolean }) {
  const name = p.name.split(" ").map(part => <span key={part}>{part}</span>);
  return (
    <>
      {startsGroup && <li className="honor-break" aria-hidden="true" />}
      <li>
        <div className="honor-photo"><AthleteAvatar src={p.photo ?? null} name={p.name} variant="portrait" /></div>
        <h3>{p.goId ? <Link href={`/athletes/history/${p.goId}`} prefetch={false}>{name}</Link> : name}</h3>
        <p className="honor-role">{p.role.split(" · ").map(part => <span key={part}>{part}</span>)}</p>
        {p.dan && <p className="honor-dan">{p.dan.split(" · ").map(part => <span key={part}>{part}</span>)}</p>}
      </li>
    </>
  );
}

/** Top of the athlete directory: the people who started Go in Thailand. No win/loss, no "waiting for results". */
export default function HonorRoll() {
  return (
    <section className="honor" aria-labelledby="honor-title">
      <h2 id="honor-title">ผู้ก่อตั้งและบุคคลสำคัญหมากล้อมไทย</h2>
      <p className="honor-lead"><span>กว่าจะมีสนามแข่งให้เราในวันนี้</span> <span>มีคนวางหมากเม็ดแรกไว้ก่อน</span></p>
      <a className="honor-skip" href="#athlete-list">ไปที่รายชื่อนักกีฬา ↓</a>
      <ul className="honor-people">
        {GROUPS.map((group, g) => group.map((p, i) => <PersonCard key={p.name} p={p} startsGroup={g > 0 && i === 0} />))}
      </ul>
      <details>
        <summary>อ่านเรื่องราวของท่าน</summary>
        <div className="honor-stories">
          {HONOR_ROLL.filter(p => p.story).map(p => <p key={p.goId}><b>{p.name}</b>{p.story}</p>)}
        </div>
        <h3>เส้นทางหมากล้อมไทย</h3>
        <ol className="honor-timeline">{GO_TIMELINE.map(([year, text]) => <li key={year}><b>{year}</b><span>{text}</span></li>)}</ol>
        <p className="honor-close">ทุกกระดานที่เราเล่นวันนี้ ต่อจากหมากที่ท่านวางไว้</p>
      </details>
      <p className="honor-source">ตำแหน่งในสมาคมจาก <a href={COMMITTEE_URL} target="_blank" rel="noopener noreferrer">เว็บไซต์สมาคมกีฬาหมากล้อมแห่งประเทศไทย</a> · ตรวจเมื่อ {COMMITTEE_CHECKED}</p>
      <span id="athlete-list" />
    </section>
  );
}
