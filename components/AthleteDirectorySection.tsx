import Link from 'next/link';
import AthleteDirectory, { type DirectoryAthlete } from '@/components/AthleteDirectory';
import { publicDb } from '@/app/tournaments/[id]/_ui/data';
import { freshCache } from '@/lib/fresh-cache';
import AthletePaging, { AthletePageSize } from '@/components/AthletePaging';
import { loadHistoryStats } from '@/lib/central-history';
import { ATHLETE_GRADES } from '@/lib/athlete-directory-ranks';
import { HONOR_PHOTOS } from '@/lib/honor-roll';
import HonorRoll from '@/components/HonorRoll';
import AthleteLevelFilter from '@/components/AthleteLevelFilter';


const LEVELS = [
  { value: 'all', label: 'ทุกระดับ' },
  { value: 'dan', label: 'ดั้ง' },
  { value: 'kyu', label: 'คิว' },
] as const;

type DirectoryPage = { total: number; page: number; page_size: number; rows: DirectoryAthlete[] };
// Shared for 60 s per search/page/level, so many parents opening the directory cost one database read.
const loadDirectory = freshCache(async (q: string, page: number, size: number, level: string) => {
  const result = await publicDb()?.rpc('gt_public_athlete_directory_v2', { p_query: q, p_page: page, p_size: size, p_level: level });
  if (!result || result.error) throw new Error('directory unavailable'); // errors are not cached
  const data = (result.data ?? null) as DirectoryPage | null;
  const stats = await loadHistoryStats((data?.rows ?? []).map(athlete => athlete.go_id));
  return { data, stats };
}, ['athlete-directory-v3'], { revalidate: 60, maxAge: 300 });

export default async function AthleteDirectorySection({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string; view?: string; size?: string; level?: string }>;
}) {
  const params = await searchParams;
  const q = (typeof params.q === 'string' ? params.q : '').trim().slice(0, 80);
  const requested = Number(params.page);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 2147483647) : 1;
  const size = [30, 50, 100].includes(Number(params.size)) ? Number(params.size) : 30;
  const levelParam = typeof params.level === 'string' ? params.level : '';
  const level = LEVELS.find(filter => levelParam.startsWith(filter.value)) ?? LEVELS[0];
  const family = level.value === 'all' ? null : level.value;
  const grade = family
    ? ATHLETE_GRADES[family].find(value => levelParam === `${family}${value}`) ?? null
    : null;
  const skillFilter = grade === null ? level.value : levelParam;
  const grouped = family !== null && grade === null;
  const view = params.view === 'table' ? 'table' : 'cards';
  const { data, stats } = await loadDirectory(q, page, size, grouped ? `${family}-overview` : skillFilter).catch(() => ({ data: null, stats: null }));
  const rows = (data?.rows ?? []).map(athlete => ({
    ...athlete,
    photo: athlete.photo ?? HONOR_PHOTOS[athlete.go_id] ?? null,
    events: stats?.[athlete.go_id]?.events ?? 0,
    wins: stats?.[athlete.go_id]?.wins ?? 0,
    losses: stats?.[athlete.go_id]?.losses ?? 0,
  }));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  return (
    <section className="directory-search-area" aria-label="ค้นหานักกีฬา">
      <form key={q} action="/dan" className="space-y-3">
        <input type="hidden" name="tab" value="athletes" />
        <input type="hidden" name="size" value={size} />
        <input type="hidden" name="view" value={view} />
        <div className="flex gap-2">
          <label className="gt-card flex min-h-12 min-w-0 flex-1 items-center px-3">
            <span className="sr-only">ชื่อนักกีฬาหรือรหัส GO</span>
            <input type="search" name="q" defaultValue={q} maxLength={80} placeholder="ชื่อ นามสกุล หรือ GO ID"
              className="min-w-0 flex-1 bg-transparent text-base outline-none" />
          </label>
          <button type="submit" name="level" value={skillFilter} className="gt-cta-btn min-h-12 shrink-0 px-5">ค้นหา</button>
        </div>
      </form>
      <div className="directory-filters">
        <AthleteLevelFilter selected={skillFilter} q={q} size={size} view={view} />
        <details>
          <summary>ⓘ ที่มาข้อมูล</summary>
          <p>ระดับดั้งอ้างอิงทำเนียบสมาคม ส่วนระดับคิวอ้างอิงรุ่นแข่งขัน ทำเนียบคิว หรือข้อมูลที่นักกีฬาระบุเอง</p>
          <p>สถิติปี 2569 นับเฉพาะแมตช์ที่ตรวจสอบแล้วในประวัติกลาง ยังไม่ครอบคลุมทุกการแข่งขัน</p>
          <p>แตะรูปเพื่อขยาย หรือเลือกดูผลงานเพื่อดูประวัติการแข่งขัน</p>
        </details>
      </div>
      {!q && page === 1 && (level.value === 'all' || (level.value === 'dan' && grouped)) && <HonorRoll />}
      {q && <Link href="/dan" className="mt-2 inline-block text-sm text-[var(--gt-brand)] underline">ดูนักกีฬาทั้งหมด</Link>}
      {data ? (
        <>
          {rows.length ? <AthleteDirectory rows={rows} initialView={view} rankFamily={family} grouped={grouped}
            total={data.total} pageControl={!grouped && <AthletePageSize size={data.page_size} total={data.total} start={(data.page - 1) * data.page_size + 1} end={Math.min(data.page * data.page_size, data.total)} />} />
            : <p className="gt-card mt-4 p-6">ไม่พบรายชื่อที่ตรงกับคำค้นหรือระดับที่เลือก</p>}
          {!grouped && <p className="mt-4 text-center text-xs text-[var(--gt-muted)]">แสดง {data.total ? ((data.page-1)*data.page_size+1).toLocaleString('th-TH') : 0}–{Math.min(data.page*data.page_size,data.total).toLocaleString('th-TH')} จาก {data.total.toLocaleString('th-TH')} คน</p>}
          {!grouped && <AthletePaging page={data.page} pages={pages} />}
        </>
      ) : (
        <p role="alert" className="gt-card mt-4 p-6">โหลดรายชื่อนักกีฬาไม่สำเร็จ กรุณาลองใหม่อีกครั้ง</p>
      )}
    </section>
  );
}
