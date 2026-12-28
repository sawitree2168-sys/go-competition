import Link from "next/link";
import AthleteAvatar from "./AthleteAvatar";
import GoldPath from "./GoldPath";
import { COMMITTEE, COMMITTEE_CHECKED, COMMITTEE_URL, FIRST_ROW, GO_TIMELINE, HONOR_ROLL, type HonorPerson } from "@/lib/honor-roll";
import "./HonorRoll.css";

type Card = { name: string; role: string; photo?: string; goId?: string; danNo?: number; dan?: string; story?: string };
/** Owner's order (26 Dec 2026). Wide cards sit between full rows, so the grid of 2, 3 or 6 never has a gap: 12 people, one wide card, 6 people. */
const FOUNDERS = HONOR_ROLL.slice(0, 2);
const TEAM: Card[] = [...HONOR_ROLL.slice(2, FIRST_ROW), ...COMMITTEE];
const [FIRST_TAUGHT, ...DAN_HOLDERS] = HONOR_ROLL.slice(FIRST_ROW);
const storyHref = (goId: string) => `/athletes/history/${goId}`;

function WideCard({ p }: { p: HonorPerson }) {
  return (
    <Link href={storyHref(p.goId)} prefetch={false} className="honor-wide">
      <span className="honor-wide-head">
        <span className="honor-wide-photo"><AthleteAvatar src={p.photo ?? null} name={p.name} variant="portrait" className="h-full w-full" /></span>
        <span className="honor-wide-name">
          <b>{p.name}</b>
          <em>{p.role.split(" · ")[0]}</em>
          <span>เลขดั้ง <strong>{p.danNo}</strong> · {p.dan}</span>
        </span>
      </span>
      {p.first && <span className="honor-first">{p.first}</span>}
      <span className="honor-wide-story">{p.story}</span>
      <span className="honor-more">อ่านเรื่องราวของท่าน ›</span>
    </Link>
  );
}

function PersonCard({ p }: { p: Card }) {
  return (
    <li>
      <div className="honor-photo"><AthleteAvatar src={p.photo ?? null} name={p.name} variant="portrait" /></div>
      <h3>{p.goId ? <Link href={storyHref(p.goId)} prefetch={false}>{p.name}</Link> : p.name}</h3>
      <p className="honor-role">{p.role.split(" · ").map(part => <span key={part}>{part}</span>)}</p>
      {p.dan && <p className="honor-dan"><span>เลขดั้ง</span> <b>{p.danNo}</b> {p.dan.split(" · ").map(part => <span key={part}>{part}</span>)}</p>}
      {p.story && <span aria-hidden="true" className="honor-more">อ่านเรื่องราว ›</span>}
    </li>
  );
}
const People = ({ list }: { list: Card[] }) => <ul className="honor-people">{list.map(p => <PersonCard key={p.name} p={p} />)}</ul>;

/** Own tab, /dan?tab=honor. Never show it on the directory itself: some of these people prefer a low profile (owner, 26 Dec 2026). No win/loss, no "waiting for results". */
export default function HonorRoll() {
  return (
    <>
      <section className="honor" aria-labelledby="honor-title">
        <h2 id="honor-title"><span>ผู้ก่อตั้งและบุคคลสำคัญ</span><span>หมากล้อมไทย</span></h2>
        <p className="honor-lead"><span>กว่าจะมีสนามแข่งให้เราในวันนี้</span> <span>มีคนวางหมากเม็ดแรกไว้ก่อน</span></p>
        <div className="honor-pair">{FOUNDERS.map(p => <WideCard key={p.goId} p={p} />)}</div>
        <People list={TEAM} />
        <WideCard p={FIRST_TAUGHT} />
        <People list={DAN_HOLDERS} />
      </section>
      <GoldPath id="thai-go-path" title="เส้นทางหมากล้อมไทย" steps={GO_TIMELINE} end="ทุกกระดานที่เราเล่นวันนี้ ต่อจากหมากที่ท่านวางไว้" />
      <p className="honor-source">ตำแหน่งในสมาคมจาก <a href={COMMITTEE_URL} target="_blank" rel="noopener noreferrer">เว็บไซต์สมาคมกีฬาหมากล้อมแห่งประเทศไทย</a> · ตรวจเมื่อ {COMMITTEE_CHECKED} · เรื่องราวและปีจาก <a href="https://so05.tci-thaijo.org/index.php/pimjournal/article/view/274904" target="_blank" rel="noopener noreferrer">วารสารปัญญาภิวัฒน์</a> และทำเนียบดั้งสมาคม</p>
    </>
  );
}
