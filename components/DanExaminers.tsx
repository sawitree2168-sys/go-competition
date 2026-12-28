/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import PhotoZoom from "@/components/PhotoZoom";
import { athletePhotoSource } from "@/lib/athlete-photo.mjs";
import { athletePortrait } from "@/lib/athlete-portraits";
import { honorPhoto } from "@/lib/honor-roll";
import { proExaminer } from "@/lib/pro-examiners";

export type NewsExam = { dan: number | null; level: string | null; profile: string | null; examiners: { role: string; name: string; dan: number | null; level: string | null; photo: string | null; go_id?: string | null }[] };
const FACE = "/avatars/go-approved-square.svg";

/** Who examined a new dan: three rounds, as announced by the association. Opens under the card on the home page. */
export default function DanExaminers({ name, date, exam, onClose }: { name: string; date: string; exam: NewsExam; onClose: () => void }) {
  // The announcement is the first dan; a higher grade in the directory came later (see lib/dan-exam.ts).
  const passed = "สอบผ่าน 1 ดั้ง";
  const now = Number(exam.level) > 1 ? exam.level : null;
  const n = exam.examiners.length;
  return (
    <section aria-label={`ผู้สอบของ ${name}`} className="overflow-hidden rounded-xl border-2 border-[#d4a634] bg-white text-left text-[#102c5d]">
      <div className="flex items-start gap-2 bg-[#0b3d91] py-2 pl-3 pr-2 text-white">
        <div className="min-w-0 flex-1">
          <p className="break-words text-base font-bold leading-snug">{exam.profile ? <Link prefetch={false} href={exam.profile} className="inline-flex min-h-8 items-center underline decoration-[#ffe08a] decoration-2 underline-offset-4">{name}</Link> : name}</p>
          <p className="text-sm leading-snug"><b className="text-[#ffe08a]">✓ {passed}{n === 3 ? " ครบ 3 รอบ" : ""}</b><span className="block">{exam.dan ? `เลขดั้ง ${exam.dan} · ` : ""}ประกาศ {date}{now ? ` · ปัจจุบัน ${now} ดั้ง` : ""}</span></p>
        </div>
        <button type="button" aria-label="ปิดรายชื่อผู้สอบ" onClick={onClose} className="shrink-0" style={{ width: 44, padding: 0 }}>✕</button>
      </div>
      <ol className="m-0 grid list-none gap-2 p-2.5 md:grid-cols-3">
        {exam.examiners.map((e, i) => {
          const photo = athletePhotoSource(e.photo || athletePortrait(e.name) || honorPhoto(e.name, e.dan) || FACE);
          const pro = proExaminer(e.name);
          const href = e.go_id ? `/athletes/history/${encodeURIComponent(e.go_id)}` : pro ? `/coaches/${pro.slug}` : null;
          const body = <>
              <span className="block text-sm text-[#41556f]"><b className="text-[#17643a]">✓ รอบที่ {i + 1}</b> ({e.role})</span>
              <b className={`block break-words text-base ${href ? "text-[#0b3d91] underline decoration-[#9dbde8] underline-offset-4" : ""}`}>{e.name}</b>
              <span className="block text-sm text-[#41556f]">{[e.level && `${e.level} ดั้ง`, e.dan && `เลขดั้ง ${e.dan}`].filter(Boolean).join(" · ") || pro?.short || (/[ก-๙]/.test(e.name) ? "ไม่พบเลขดั้งตามชื่อในประกาศ" : "เหล่าซือ (โปร)")}</span>
          </>;
          return (
          <li key={e.role} className="flex items-center gap-3 rounded-lg border border-[#c3d4ed] bg-[#f5f9ff] p-2">
            <PhotoZoom src={photo === FACE ? null : photo} name={e.name} className="shrink-0 !border-0 !bg-transparent !p-0">
            <img src={photo} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-full border-2 border-[#d4a634] bg-[#edf4fe] object-cover" onError={(ev) => { if (!ev.currentTarget.src.endsWith(FACE)) ev.currentTarget.src = FACE; }} />
            </PhotoZoom>
            {/* The photo opens large; name and details open the examiner's own history. */}
            {href
              ? <Link prefetch={false} href={href} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 leading-snug"><span className="min-w-0 flex-1">{body}</span><span aria-hidden="true" className="shrink-0 text-xl font-bold text-[#0b3d91]">›</span></Link>
              : <span className="min-w-0 leading-snug">{body}</span>}
          </li>
        );})}
      </ol>
      {exam.profile && <p className="px-2.5 pb-2.5"><Link prefetch={false} href={exam.profile} className="flex min-h-11 items-center justify-center rounded-lg border-2 border-[#2f6fc4] px-3 text-base font-semibold text-[#0b3d91]">ดูโปรไฟล์และประวัติการสอบ ›</Link></p>}
    </section>
  );
}
