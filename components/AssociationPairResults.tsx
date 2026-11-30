import Link from 'next/link';
import { notFound } from 'next/navigation';
import PublicPage from '@/components/PublicPage';
import TournamentPoster from '@/components/TournamentPoster';
import { publicDb } from '@/app/tournaments/[id]/_ui/data';
import { loadPosterArchive } from '@/lib/poster-archive';

export default async function AssociationPairResults({ eventId }: { eventId: string }) {
  const db = publicDb();
  if (!db) throw new Error('โหลดผลการแข่งขันไม่สำเร็จ');
  const [eventResult, matchesResult, archive] = await Promise.all([
    db.from('gt_history_events').select('id,title,event_year').eq('id', eventId).maybeSingle(),
    db.from('gt_history_matches').select('id,player_a,player_b,winner,result').eq('event_id', eventId).limit(1000),
    loadPosterArchive(),
  ]);
  if (eventResult.error || matchesResult.error) throw new Error('โหลดผลการแข่งขันไม่สำเร็จ');
  const event = eventResult.data;
  if (!event) notFound();
  const matches = (matchesResult.data ?? []).sort((a, b) => Number(a.id.split(':').pop()) - Number(b.id.split(':').pop()));
  const ids = [...new Set(matches.flatMap(m => [m.player_a, m.player_b]).filter((id): id is string => Boolean(id)))];
  const peopleResult = ids.length ? await db.from('gt_history_people').select('id,go_id,full_name').in('id', ids) : { data: [], error: null };
  if (peopleResult.error) throw new Error('โหลดรายชื่อนักกีฬาไม่สำเร็จ');
  const people = new Map((peopleResult.data ?? []).map(p => [p.id, p]));
  const poster = archive.find(item => item.id === eventId);
  const name = (id: string | null) => {
    const p = id ? people.get(id) : undefined;
    return p?.go_id ? <Link className="font-semibold underline underline-offset-4" href={`/athletes/history/${p.go_id}`}>{p.full_name}</Link> : <span>{p?.full_name ?? 'ไม่ระบุชื่อ'}</span>;
  };
  const hero = poster ? <header className="border-b border-[var(--gt-line)] bg-[var(--gt-surface)]">
    <div className="mx-auto grid max-w-6xl items-center gap-4 px-4 py-5 sm:grid-cols-2 sm:px-8">
      <div className="overflow-hidden rounded-xl border border-[var(--gt-line)]"><TournamentPoster choice={poster.poster} title={event.title} year={event.event_year + 543} landscape /></div>
      <div><h1 className="text-2xl font-bold">{event.title}</h1><p className="mt-2">ผลการแข่งขันตามข้อมูลสมาคม · {matches.length} คู่ · {ids.length} คน</p></div>
    </div>
  </header> : undefined;
  return <PublicPage icon="results" title={event.title} sub="ผลการแข่งขันตามข้อมูลสมาคม" current="/results" hero={hero}>
    <Link href="/tournaments#poster-archive" className="inline-flex min-h-11 items-center underline">กลับคลังการแข่งขันย้อนหลัง</Link>
    <h2 className="my-4 text-xl font-bold">ผลการแข่งขัน {matches.length} คู่</h2>
    <p className="mb-4 text-sm text-[var(--gt-muted)]">แสดงตามลำดับแถวในชีตสมาคม ต้นทางไม่ระบุรอบ รุ่น หรืออันดับการแข่งขัน</p>
    <ol className="grid gap-3 md:grid-cols-2">
      {matches.map(m => <li key={m.id} className="gt-card space-y-3 p-4">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0 break-words">{name(m.player_a)}</div><span className={`shrink-0 rounded-lg px-3 py-1 text-sm font-semibold ${m.result === 'draw' ? 'bg-blue-100 text-blue-950' : m.winner === m.player_a ? 'bg-green-100 text-green-950' : 'bg-pink-100 text-pink-950'}`}>{m.result === 'draw' ? 'เสมอ' : m.winner === m.player_a ? 'ชนะ' : 'แพ้'}</span></div>
        <div className="flex items-start justify-between gap-3"><div className="min-w-0 break-words">{name(m.player_b)}</div><span className={`shrink-0 rounded-lg px-3 py-1 text-sm font-semibold ${m.result === 'draw' ? 'bg-blue-100 text-blue-950' : m.winner === m.player_b ? 'bg-green-100 text-green-950' : 'bg-pink-100 text-pink-950'}`}>{m.result === 'draw' ? 'เสมอ' : m.winner === m.player_b ? 'ชนะ' : 'แพ้'}</span></div>
      </li>)}
    </ol>
  </PublicPage>;
}
