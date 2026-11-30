import Link from 'next/link';
import records from '@/data/tgs-superfinal2026-status.json';

export default function TgsFinalAdvancement({ eventId }: { eventId: string }) {
  const division = eventId === 'tgs:superfinal2026-1d' ? '1D' : eventId === 'tgs:superfinal2026-2d' ? '2D' : null;
  if (!division) return null;
  const rows = records.filter(r => r.division === division && /ได้สิทธิ์|สละสิทธิ์/.test(r.status));
  return <section className="my-5 rounded-2xl border-2 border-amber-300 bg-[var(--gt-surface)] p-4 sm:p-5" aria-labelledby="tgs-advancement">
    <h2 id="tgs-advancement" className="text-lg font-bold">สถานะรับสิทธิ์ตามประกาศ TGS</h2>
    <p className="my-2 text-sm text-[var(--gt-muted)]">สิทธิ์เข้าร่วมการแข่งขันรุ่นถัดไป ไม่ใช่การเลื่อนระดับดั้งรับรอง</p>
    <ul className="divide-y divide-[var(--gt-line)]">
      {rows.map(r => <li key={r.go_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <Link href={`/athletes/history/${r.go_id}`} className="font-semibold">อันดับ {r.place} · {r.name}</Link>
        <span className={`rounded-lg px-3 py-2 text-sm font-semibold ${r.status.includes('สละสิทธิ์') ? 'bg-slate-100 text-slate-800' : 'bg-amber-100 text-amber-950'}`}>{r.status.replace('ประกาศผลแล้ว — ', '')}</span>
      </li>)}
    </ul>
    <a className="mt-3 inline-flex min-h-11 items-center text-sm underline" href="https://thailandgo-superseries.ai.studio/" target="_blank" rel="noreferrer">อ้างอิง Thailand Go Super Series</a>
  </section>;
}
