import Link from "next/link";
import AthleteAvatar from "./AthleteAvatar";
import { PRO_EXAMINERS } from "@/lib/pro-examiners";
import { THAI_PROS, type ThaiPro } from "@/lib/thai-pros";

const goldPill = "inline-block whitespace-nowrap rounded-full bg-[#ffd34d] px-3 py-0.5 font-bold text-[#3d2c00]";

/** Home page: large congratulation card. */
export function ProCongrats({ pro, photo }: { pro: ThaiPro; photo: string | null }) {
  return (
    <section aria-labelledby="pro-congrats" className="mx-auto my-4 max-w-3xl overflow-hidden rounded-2xl border-4 border-[#d4a634] bg-[radial-gradient(circle_at_50%_30%,#2a78e4,#0b3d91_60%,#072356)] px-4 pb-5 text-center text-white">
      <p className="mx-auto mb-4 w-fit rounded-b-xl bg-gradient-to-r from-[#d9a530] via-[#ffe08a] to-[#d9a530] px-8 py-1.5 text-base font-bold text-[#3d2c00]">ขอแสดงความยินดี</p>
      <div className="sm:flex sm:items-center sm:justify-center sm:gap-8 sm:text-left">
        <div className="mx-auto h-[190px] w-[150px] shrink-0 overflow-hidden rounded-2xl border-4 border-[#ffe08a] sm:mx-0"><AthleteAvatar src={photo} name={pro.name} variant="portrait" className="h-full w-full" /></div>
        <div className="mt-3 min-w-0 sm:mt-0">
          <h2 id="pro-congrats" className="whitespace-nowrap text-[clamp(26px,8vw,36px)] font-bold leading-snug">{pro.name}</h2>
          <p className="text-[clamp(20px,6vw,26px)] font-bold leading-snug text-[#ffe08a]">“{pro.nick}”</p>
          <p className="text-[clamp(15px,4.6vw,20px)] font-bold leading-snug text-[#ffe08a]">{pro.first}</p>
          <p className={`mt-2 text-[17px] ${goldPill}`}>{pro.rank}</p>
          <div><Link href={`/athletes/history/${pro.goId}#pro-path`} prefetch={false} className="mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-gradient-to-b from-[#ffe48f] to-[#e0a92c] px-7 text-[17px] font-bold text-[#3d2c00]">ดูเส้นทางสู่มืออาชีพ ›</Link></div>
        </div>
      </div>
    </section>
  );
}

/** Athlete profile: result of the professional exam, kept apart from competition figures. */
export function ProExamResult({ pro }: { pro: ThaiPro }) {
  const cells = [["ผลสอบ", pro.exam.place, "text-[#0f3570]"], ["ชนะ", pro.exam.wins, "text-[#17643a]"], ["แพ้", pro.exam.losses, "text-[#a2283f]"]] as const;
  return (
    <div className="mt-3 lg:mt-0">
      <p className="border-y border-white/30 py-1.5 text-center text-[clamp(15px,4.5vw,19px)] font-bold text-[#ffe08a]">{pro.first}</p>
      <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
        {cells.map(([t, v, c]) => <div key={t} className="rounded-xl bg-white py-2"><b className={`block text-[26px] leading-tight tabular-nums ${c}`}>{v}</b><span className="text-[13px] font-bold text-[#41556f]">{t}</span></div>)}
      </div>
      <p className="mt-2 text-center text-[13px] leading-snug">{pro.exam.note}<span className="block">ไม่นับรวมกับสถิติแข่งในประเทศ</span></p>
    </div>
  );
}

export function ProPath({ pro }: { pro: ThaiPro }) {
  return (
    <section id="pro-path" aria-labelledby="pro-path-title" className="scroll-mt-4 rounded-2xl border-[2.5px] border-[#2f6fc4] bg-white p-3.5 shadow-[0_3px_0_#c7d9f2] lg:p-6">
      <h2 id="pro-path-title" className="text-lg font-bold text-[#0f3570] lg:text-xl">เส้นทางสู่มืออาชีพ</h2>
      <ol className="m-0 mt-2 p-0">
        {pro.path.map((s, i) => {
          const last = i === pro.path.length - 1;
          return (
            <li key={s.when} className={`flex list-none gap-3 px-2.5 py-2.5 leading-snug text-[#102c5d] ${last ? "rounded-xl border-2 border-[#d4a634] bg-[#fff3cc] font-bold" : "border-t border-[#d9e5f4]"}`}>
              <b className="w-14 shrink-0 text-[#7a5200]">{s.when}</b><span className="min-w-0">{s.text}{s.note && <span className="block text-sm text-[#7a5200]">{s.note}</span>}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Person({ href, photo, name, nick, rank, lines, teacher = false }: { href: string; photo: string | null; name: string; nick?: string; rank: string; lines: string[]; teacher?: boolean }) {
  return (
    <Link href={href} prefetch={false} className={`flex items-center gap-3 rounded-xl p-2.5 text-[#102c5d] no-underline ${teacher ? "border-4 border-[#ffd34d] bg-[#fffaf0]" : "border-2 border-[#e9c55a] bg-white"}`}>
      <span className={`block shrink-0 overflow-hidden rounded-xl border-[3px] ${teacher ? "h-[140px] w-[112px] border-[#d4a634]" : "h-[104px] w-[84px] border-[#c3d4ed]"}`}><AthleteAvatar src={photo} name={name} variant="portrait" className="h-full w-full" /></span>
      <span className="min-w-0 flex-1 leading-snug">
        <b className={`block whitespace-nowrap ${teacher ? "text-[clamp(20px,6vw,26px)]" : "text-[clamp(17px,5vw,21px)]"}`}>{name}</b>
        {nick && <b className="block text-[16px] text-[#0b3d91]">“{nick}”</b>}
        <span className={`my-1 text-[14px] ${goldPill}`}>{rank}</span>
        {lines.map((l) => <span key={l} className="block text-[14px] text-[#7a5200]">{l}</span>)}
      </span>
      <span aria-hidden="true" className="text-2xl font-bold text-[#0b3d91]">›</span>
    </Link>
  );
}

/** Directory tab /dan?tab=pro. Teachers always come first, out of respect and for their higher rank (owner, 28 Dec 2026). */
export function ProBoard({ photos }: { photos: Record<string, string | null> }) {
  const heading = "mb-1.5 mt-4 text-base font-bold text-[#ffe08a]";
  return (
    <section aria-labelledby="pro-title" className="mx-auto max-w-3xl rounded-2xl border-[3px] border-[#d4a72c] bg-gradient-to-br from-[#0b3f95] to-[#062a6e] p-3.5 text-white lg:p-6">
      <h2 id="pro-title" className="text-center text-xl font-bold text-[#ffe08a] lg:text-2xl">นักหมากล้อมมืออาชีพ</h2>
      <p className="text-center text-sm">เหล่าซือผู้ฝึกสอน และนักกีฬาไทยที่สอบผ่าน</p>
      <h3 className={heading}>เหล่าซือ ผู้ฝึกสอนทีมชาติ</h3>
      <div className="grid gap-2.5">{PRO_EXAMINERS.map((p) => <Person key={p.slug} teacher href={`/coaches/${p.slug}`} photo={p.photo} name={p.name} rank={p.rank} lines={[p.role]} />)}</div>
      <h3 className={heading}>นักกีฬาไทย</h3>
      <div className="grid gap-2.5">{THAI_PROS.map((p) => <Person key={p.goId} href={`/athletes/history/${p.goId}`} photo={photos[p.goId] ?? null} name={p.name} nick={p.nick} rank={p.rank} lines={p.card} />)}</div>
    </section>
  );
}
