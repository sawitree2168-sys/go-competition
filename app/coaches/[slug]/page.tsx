import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PublicPage from "@/components/PublicPage";
import AthleteAvatar from "@/components/AthleteAvatar";
import { AthleteHomeBanner } from "@/components/SiteDesign";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import type { Board } from "@/app/dan/DanBoard";
import { PRO_EXAMINERS, proExaminer } from "@/lib/pro-examiners";

export const revalidate = 300;
export const dynamicParams = false;
export function generateStaticParams() { return PRO_EXAMINERS.map((p) => ({ slug: p.slug })); }

type Props = { params: Promise<{ slug: string }> };
const find = async (params: Props["params"]) => { const { slug } = await params; return PRO_EXAMINERS.find((p) => p.slug === slug); };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find(params);
  return { title: p ? `${p.name} · ${p.role}` : "ผู้ฝึกสอน" };
}
const day = (iso: string) => new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** Profile of a professional coach: same header card as athletes, but titles instead of win/loss figures. */
export default async function CoachPage({ params }: Props) {
  const p = await find(params);
  if (!p) notFound();
  const res = await publicDb()?.rpc("gt_dan_board_v1");
  const board = res && !res.error ? (res.data as Board | null) : null;
  const passed = (board?.announcements ?? []).filter((a) => a.examiners.some((e) => e.name && proExaminer(e.name)?.slug === p.slug));
  return (
    <PublicPage fullWidth lightContent icon="athlete" title="โปรไฟล์ผู้ฝึกสอน" sub="ผู้ฝึกสอนและผู้สอบระดับมืออาชีพ" current="/athletes" hero={<AthleteHomeBanner compact />}>
      <div className="mx-auto mt-3 max-w-3xl space-y-4">
        <nav aria-label="กลับ"><Link href="/dan?tab=new" className="gt-outline-btn inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold">← ประกาศดั้งใหม่</Link></nav>
        <section className="rounded-2xl border-[3px] border-[#d4a634] bg-gradient-to-br from-[#0b3d91] via-[#1150a8] to-[#1d6fd6] p-4 text-white shadow-[0_4px_0_#b88a1f] lg:p-7">
          <div className="flex items-center gap-4 lg:gap-6">
            <span className="block h-[136px] w-[108px] shrink-0 overflow-hidden rounded-xl border-[3px] border-white/90 lg:h-48 lg:w-40 lg:border-[#f5d279]"><AthleteAvatar src={p.photo} name={p.name} variant="portrait" zoom /></span>
            <div className="min-w-0">
              <h2 className="whitespace-nowrap text-[24px] font-bold leading-snug lg:text-[40px]">{p.name}</h2>
              <p className="mt-1.5 inline-block rounded-full bg-[#ffd34d] px-3 py-0.5 text-[14px] font-bold text-[#3d2c00] lg:text-lg">{p.rank}</p>
              <p className="mt-2.5 text-[16px] font-bold leading-snug text-[#ffe08a] lg:text-xl">{p.role}</p>
              <p className="mt-0.5 text-[14px] leading-snug lg:text-lg">{p.org.replace("แห่งประเทศไทย", "")}<span className="whitespace-nowrap">แห่งประเทศไทย</span></p>
            </div>
          </div>
        </section>
        {passed.length > 0 && (
          <section aria-labelledby="passed" className="rounded-2xl border-2 border-[#2f6fc4] bg-white p-4 text-[#102c5d]">
            <h2 id="passed" className="text-lg font-bold text-[#0f3570]">รับรองผู้สอบผ่าน 1 ดั้ง {passed.length} คน</h2>
            <p className="mt-0.5 text-sm text-[#4f6683]">ในฐานะผู้สอบรอบที่ 3 (Verifier) ตามประกาศของสมาคมที่มีในระบบ</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {passed.map((a) => {
                const body = <><span className="min-w-0 flex-1 leading-snug"><b className="block text-base">{a.name}</b><span className="block text-sm text-[#41556f]">{a.dan ? `เลขดั้ง ${a.dan} · ` : ""}{day(a.announced_on)}</span></span>{a.go_id && <span aria-hidden="true" className="text-xl font-bold text-[#0b3d91]">›</span>}</>;
                return (
                  <li key={a.dan ?? a.name} className="flex items-center gap-3 rounded-lg border border-[#c3d4ed] bg-[#f5f9ff] p-2">
                    <AthleteAvatar src={a.photo} name={a.name} zoom className="h-14 w-14" />
                    {a.go_id ? <Link prefetch={false} href={`/athletes/history/${encodeURIComponent(a.go_id)}#exam`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2">{body}</Link> : body}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </PublicPage>
  );
}
