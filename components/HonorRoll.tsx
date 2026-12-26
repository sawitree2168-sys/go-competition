import Link from "next/link";
import AthleteAvatar from "./AthleteAvatar";
import { COMMITTEE, COMMITTEE_CHECKED, COMMITTEE_URL, GO_TIMELINE, HONOR_ROLL } from "@/lib/honor-roll";
import "./HonorRoll.css";

/** Top of the athlete directory: the people who started Go in Thailand. No win/loss, no "waiting for results". */
export default function HonorRoll() {
  return (
    <section className="honor" aria-labelledby="honor-title">
      <h2 id="honor-title">ผู้ก่อตั้งและบุคคลสำคัญหมากล้อมไทย</h2>
      <p className="honor-lead"><span>กว่าจะมีสนามแข่งให้เราในวันนี้</span> <span>มีคนวางหมากเม็ดแรกไว้ก่อน</span></p>
      <a className="honor-skip" href="#athlete-list">ไปที่รายชื่อนักกีฬา ↓</a>
      <ul className="honor-people">
        {HONOR_ROLL.map(p => (
          <li key={p.goId}>
            <div className="honor-photo"><AthleteAvatar src={p.photo ?? null} name={p.name} variant="portrait" /></div>
            <h3><Link href={`/athletes/history/${p.goId}`} prefetch={false}>{p.name.split(" ").map(part => <span key={part}>{part}</span>)}</Link></h3>
            <p className="honor-role">{p.role}</p>
            <p className="honor-dan">{p.dan.split(" · ").map(part => <span key={part}>{part}</span>)}</p>
          </li>
        ))}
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
      <details>
        <summary>ผู้ทำงานเบื้องหลังสมาคม {COMMITTEE.length} ท่าน</summary>
        <ul className="honor-committee">
          {COMMITTEE.map(p => (
            <li key={p.name}>
              <div className="honor-photo"><AthleteAvatar src={p.photo ?? null} name={p.name} variant="portrait" /></div>
              <div>
                <span>{p.role}</span>
                <b>{p.name}</b>
              </div>
            </li>
          ))}
        </ul>
        <p className="honor-source">ที่มา: <a href={COMMITTEE_URL} target="_blank" rel="noopener noreferrer">เว็บไซต์สมาคมกีฬาหมากล้อมแห่งประเทศไทย</a> · ตรวจเมื่อ {COMMITTEE_CHECKED}</p>
      </details>
      <span id="athlete-list" />
    </section>
  );
}
