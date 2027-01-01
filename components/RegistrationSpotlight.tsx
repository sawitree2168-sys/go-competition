import Link from "next/link";
import PosterViewer from "@/components/PosterViewer";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { thaiDate } from "@/lib/division-display";
import { registrationWindow } from "@/lib/competition-day.mjs";
import { bangkokNow, openTimeText } from "@/lib/open-time.mjs";

type Row = { id: string; title: string; event_date: string; venue: string | null; poster_url: string | null; registration_open_date: string | null; registration_open_time: string | null; registration_close_date: string | null };

async function loadOpen(): Promise<Row[]> {
  const db = publicDb();
  if (!db) return [];
  try {
    const now = bangkokNow();
    const { data, error } = await db.from("gt_tournaments")
      .select("id,title,event_date,venue,poster_url,registration_open_date,registration_open_time,registration_close_date")
      .eq("published", true).eq("registration_mode", "web").gte("event_date", now.slice(0, 10)).order("event_date", { ascending: true }).limit(10);
    if (error) return [];
    return ((data ?? []) as Row[]).filter((r) => registrationWindow(r.registration_open_date, r.registration_close_date, now, r.registration_open_time) !== "ended").slice(0, 3);
  } catch { return []; }
}

/** หน้าแรก: งานที่เปิดรับสมัครหรือกำลังจะเปิด พร้อมวิธีสมัคร 2 แบบ. Nothing when no event takes entries. */
export default async function RegistrationSpotlight() {
  const rows = await loadOpen(), now = bangkokNow();
  return rows.map((r) => {
    const soon = registrationWindow(r.registration_open_date, r.registration_close_date, now, r.registration_open_time) === "not_yet";
    return (
      <section key={r.id} aria-label={`รับสมัคร ${r.title}`} className="mb-5 mt-4 overflow-hidden rounded-3xl border-[3px] border-[#d5a42c] bg-white text-[#0b1f45] shadow-lg">
        <h2 className="bg-[#0a2f6e] px-4 py-3 text-center text-2xl font-bold text-[#ffe09a]">{soon ? "เตรียมสมัครแข่งขัน" : "เปิดรับสมัครแล้ว"}</h2>
        <div className="grid gap-4 p-4 md:grid-cols-[300px_minmax(0,1fr)] md:items-center md:gap-6 md:p-5">
          {r.poster_url && <PosterViewer src={r.poster_url} alt={`โปสเตอร์ ${r.title}`} sizes="(min-width: 768px) 300px, 100vw" className="mx-auto aspect-square w-full max-w-[420px] rounded-2xl" />}
          <div className="min-w-0 space-y-3">
            <h3 className="text-2xl font-bold leading-snug"><Link href={`/tournaments/${r.id}`} className="hover:underline">{r.title}</Link></h3>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
              <dt className="text-[#4c6283]">วันแข่ง</dt><dd className="font-semibold">{thaiDate(r.event_date)}</dd>
              {r.venue && <><dt className="text-[#4c6283]">สถานที่</dt><dd className="font-semibold">{r.venue}</dd></>}
              {r.registration_open_date && <><dt className="text-[#4c6283]">เปิดรับสมัคร</dt><dd className="font-bold text-[#0b4fb3]">{thaiDate(r.registration_open_date)}<span className="whitespace-nowrap">{openTimeText(r.registration_open_time)}</span></dd></>}
              {r.registration_close_date && <><dt className="text-[#4c6283]">ปิดรับสมัคร</dt><dd className="font-bold text-[#a31515]">{thaiDate(r.registration_close_date)}</dd></>}
            </dl>
            <p className="font-bold">สมัครได้ 2 แบบ</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Link href={`/tournaments/${r.id}/register`} className="flex min-h-16 flex-col items-center justify-center rounded-2xl bg-[#0b4fb3] px-3 py-2 text-center text-white"><b className="text-lg">สมัครเอง</b><span className="text-sm">นักกีฬาหรือผู้ปกครองกรอกเอง</span></Link>
              <Link href="/institution?v=apply" className="flex min-h-16 flex-col items-center justify-center rounded-2xl border-[3px] border-[#0b4fb3] px-3 py-2 text-center text-[#0b3b86]"><b className="text-lg">สมัครผ่านสถาบัน</b><span className="text-sm">ครูเลือกชื่อนักเรียนได้หลายคน</span></Link>
            </div>
            <Link href={`/tournaments/${r.id}`} className="inline-flex min-h-11 items-center font-semibold text-[#0b4fb3] underline">ดูรายละเอียด รางวัล และกำหนดการ →</Link>
          </div>
        </div>
      </section>
    );
  });
}
