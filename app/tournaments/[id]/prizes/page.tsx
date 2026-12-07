import EventNavigation from "@/components/EventNavigation";
import SiteBar from "../_ui/SiteBar";
import Link from "next/link";
import { publicDb } from "../_ui/data";
import { PLACE, prizeItemText } from "@/lib/certificate.mjs";
import { friendshipAward } from "@/lib/competition-day.mjs";
import AthleteAvatar from "@/components/AthleteAvatar";
import FriendshipMedalists, { type FriendshipDivision, type Medalist } from "./FriendshipMedalists";

type Winner = { athlete_id: string; name: string; institution: string | null };
type Place = { place: number; cash: number; item: string; winner: Winner | null };
type Group = { pool: string | null; confirmed: boolean; places: Place[] };
type Division = { id: string; name: string; friendship: boolean; groups: Group[] };
type Board = { test: boolean; divisions: Division[] } | null;

const baht = (n: number) => n.toLocaleString("th-TH");
const placeName = (n: number) => (PLACE as Record<number, string>)[n] ?? `อันดับ ${n}`;

// หน้าสาธารณะ · รางวัล: ตารางรางวัลแต่ละรุ่น/สาย และรายชื่อผู้ได้รางวัลหลังผู้จัดยืนยันผลแล้ว
export default async function PublicPrizes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = publicDb();
  const [board, title] = await Promise.all([
    db ? db.rpc("gt_public_prizes_v1", { p_tournament: id }).then((r) => (r.error ? null : (r.data as Board)), () => null) : null,
    db ? db.from("gt_tournaments").select("title").eq("id", id).eq("published", true).maybeSingle().then((r) => (r.data?.title as string | undefined) ?? null, () => null) : null,
  ]);
  const ranked = (board?.divisions ?? []).filter((d) => !d.friendship && d.groups.some((g) => g.places.length));
  const friendship = (board?.divisions ?? []).filter((d) => d.friendship);
  // เฟรนชิพ: รายชื่อผู้ได้เหรียญ เฉพาะรุ่นที่ผู้จัดยืนยันผลแล้ว (ไม่แสดงในโหมดทดสอบ) · เหรียญตามจำนวนชนะ (บายนับเป็นชนะ)
  const medalBoards: FriendshipDivision[] = db && board ? await Promise.all(friendship.map(async (d) => {
    const confirmed = !board.test && d.groups.length > 0 && d.groups.every((g) => g.confirmed);
    if (!confirmed) return { id: d.id, name: d.name, confirmed: false, medalists: [] };
    const [s, ph, dv] = await Promise.all([
      db.rpc("gt_division_standings_v3", { p_division: d.id, p_pool: null }),
      db.rpc("gt_division_photos_v1", { p_division: d.id }),
      db.from("gt_divisions").select("award_scheme,friendship_gold_min_wins,friendship_silver_min_wins,friendship_bronze_min_wins").eq("id", d.id).maybeSingle(),
    ]);
    if (s.error) return { id: d.id, name: d.name, confirmed: false, medalists: [] };
    const photos = new Map(((ph.data ?? []) as { athlete_id: string; photo: string | null }[]).map((x) => [x.athlete_id, x.photo]));
    type Row = { athlete_id: string; display_name: string; institution: string | null; wins: number; byes: number; withdrawn: boolean; pos: number | null };
    const medalists = ((s.data ?? []) as Row[]).filter((r) => r.athlete_id && !r.withdrawn).map((r) => {
      const wins = (r.wins ?? 0) + (r.byes ?? 0);
      return { athlete_id: r.athlete_id, name: r.display_name, institution: r.institution, photo: photos.get(r.athlete_id) ?? null, wins, medal: friendshipAward(wins, dv.data ?? { award_scheme: "friendship_wins" }), pos: r.pos ?? 9999 };
    }).filter((x) => x.medal).sort((a, b) => b.wins - a.wins || a.pos - b.pos) as (Medalist & { pos: number })[];
    return { id: d.id, name: d.name, confirmed: true, medalists };
  })) : [];
  // รูปนักกีฬาผู้ได้รับรางวัล (รุ่นจัดอันดับ) · โหลดไม่ได้ = ใช้รูปเริ่มต้น
  const winnerPhotos = new Map<string, string | null>();
  if (db) await Promise.all(ranked.filter((d) => d.groups.some((g) => g.places.some((p) => p.winner))).map(async (d) => {
    const ph = await db.rpc("gt_division_photos_v1", { p_division: d.id }).then((r) => r, () => null);
    for (const x of ((ph && !ph.error ? ph.data : []) ?? []) as { athlete_id: string; photo: string | null }[]) winnerPhotos.set(x.athlete_id, x.photo);
  }));
  const total = ranked.reduce((s, d) => s + d.groups.reduce((t, g) => t + g.places.reduce((u, p) => u + p.cash, 0), 0), 0);

  return <main className="min-h-screen bg-[#edf3fa] pb-24 text-[#09244e]">
    <SiteBar current="/tournaments" /><EventNavigation eventId={id} current="prizes" />
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="rounded-xl bg-gradient-to-r from-[#071b3e] to-[#16447f] px-5 py-7 text-white shadow">
        <p className="text-xs font-bold tracking-widest text-[#eccc7c]">PRIZES &amp; WINNERS</p>
        <h1 className="mt-2 text-2xl font-extrabold">รางวัลและผู้ได้รับรางวัล</h1>
        <p className="mt-2 text-sm text-blue-100">{title ?? "รายการแข่งขันยังไม่เผยแพร่"}</p>
        {total > 0 && <p className="mt-4 inline-block rounded-lg bg-white/10 px-3 py-2 text-sm">เงินรางวัลรวมทุกรุ่น <b className="text-lg text-[#eccc7c]">{baht(total)}</b> บาท</p>}
      </div>

      {!board ? <div className="mt-5 rounded-xl bg-white p-7 text-center shadow">
        <h2 className="font-bold">ยังไม่มีข้อมูลรางวัลที่เผยแพร่</h2>
        <Link href="/tournaments" className="mt-4 inline-block rounded-lg bg-[#0754bf] px-5 py-3 text-sm font-bold text-white">ดูรายการแข่งขัน</Link>
      </div> : <>
        <section className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-extrabold">อ่านอย่างไร</p>
          <p className="mt-1">ตารางแสดงของรางวัลและเงินรางวัลของแต่ละอันดับ ตามที่ผู้จัดกำหนด ชื่อผู้ได้รับรางวัลจะขึ้นเมื่อแข่งครบทุกรอบและผู้จัดยืนยันผลของรุ่น/สายนั้นแล้ว ก่อนหน้านั้นจะแสดง “รอยืนยันผล”</p>
          {board.test && <p className="mt-2 rounded-lg bg-white px-3 py-2 font-bold text-amber-800">ขณะนี้รายการนี้อยู่ในโหมดทดสอบระบบ ยังไม่แสดงรายชื่อผู้ได้รับรางวัล</p>}
        </section>

        {ranked.length ? <div className="mt-6 grid gap-5">{ranked.map((d) => d.groups.filter((g) => g.places.length).map((g) => (
          <section key={d.id + (g.pool ?? "")} className="overflow-hidden rounded-xl border border-[#dbe4f0] bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0c326a] px-4 py-3 text-white">
              <h2 className="font-extrabold">รุ่น {d.name}{g.pool ? ` · สาย ${g.pool}` : ""}</h2>
              {g.confirmed
                ? <span className="rounded bg-[#e9c67c] px-2 py-1 text-xs font-bold text-[#102c55]">ยืนยันผลแล้ว ✓</span>
                : <span className="rounded bg-white/15 px-2 py-1 text-xs font-bold">รอยืนยันผล</span>}
            </div>
            <div className="divide-y divide-slate-100">
              {g.places.map((p) => (
                <div key={p.place} className="grid grid-cols-[44px_1fr] gap-3 px-4 py-3 sm:grid-cols-[44px_minmax(0,1.1fr)_minmax(0,1fr)_120px] sm:items-center">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full text-lg font-extrabold ${p.place === 1 ? "bg-[#e9c67c] text-[#102c55]" : p.place <= 3 ? "bg-[#dbe7f8] text-[#0c326a]" : "bg-slate-100 text-slate-600"}`}>{p.place}</span>
                  <div className="min-w-0">
                    <p className="font-extrabold">{placeName(p.place)}</p>
                    <p className="text-sm text-slate-600">{prizeItemText(p.item) || "—"}</p>
                  </div>
                  <div className="col-start-2 min-w-0 sm:col-start-auto">
                    {p.winner
                      ? <div className="flex items-center gap-3">
                          <span className="block h-[72px] w-14 shrink-0 overflow-hidden rounded-lg border-2 border-[#e9c67c] [&_img]:!h-full [&_img]:!w-full [&_img]:object-cover [&_.gt-athlete-portrait-frame]:!h-full [&_.gt-athlete-portrait-frame]:!w-full [&_button]:!h-full [&_button]:!w-full"><AthleteAvatar src={winnerPhotos.get(p.winner.athlete_id) ?? null} name={p.winner.name} variant="portrait" className="h-full w-full" zoom /></span>
                          <Link href={`/athletes/${p.winner.athlete_id}`} className="min-w-0 hover:underline"><span className="block font-bold text-[#0754bf]">{p.winner.name}</span><span className="block text-xs text-slate-500">{p.winner.institution || "ไม่ระบุสถาบัน"}</span></Link>
                        </div>
                      : <span className="text-sm text-slate-400">รอยืนยันผล</span>}
                  </div>
                  <p className="col-start-2 text-left sm:col-start-auto sm:text-right">
                    {p.cash > 0 ? <><b className="text-xl text-[#b8860b]">{baht(p.cash)}</b> <span className="text-sm text-black">บาท</span></> : <span className="text-sm text-slate-400">ไม่มีเงินรางวัล</span>}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )))}</div> : <div className="mt-6 rounded-xl border border-[#dbe4f0] bg-white p-7 text-center">
          <p className="font-bold">ผู้จัดยังไม่ได้ประกาศรายละเอียดรางวัล</p>
          <p className="mt-2 text-sm text-slate-600">เมื่อผู้จัดตั้งค่ารางวัลแล้ว ตารางจะแสดงที่หน้านี้</p>
        </div>}

        {friendship.length > 0 && <section className="mt-6 rounded-xl border border-[#dbe4f0] bg-white p-4 shadow-sm">
          <h2 className="font-extrabold">รุ่นเฟรนชิพ ({friendship.map((d) => d.name.replace(/^เฟรนชิพ\s*/, "")).join(", ")})</h2>
          <p className="mt-1 text-sm text-slate-600">แข่งระบบสวิส (Swiss System) และมีตารางอันดับเรียงตามคะแนน แล้วดู SOS และ SOSOS เหมือนรุ่นอื่น · แต่<b className="text-[#09244e]">เหรียญให้ตามจำนวนกระดานที่ชนะ ไม่ได้ให้ตามอันดับ</b> ใครชนะถึงเกณฑ์ได้เหรียญทุกคน (ได้บายนับเป็นชนะ 1 กระดาน)</p>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <li className="rounded-lg bg-[#fff6dc] px-3 py-2"><b>🥇 ชนะ 4 กระดานขึ้นไป</b><br />เหรียญทอง + ใบประกาศออนไลน์</li>
            <li className="rounded-lg bg-slate-100 px-3 py-2"><b>🥈 ชนะ 3 กระดาน</b><br />เหรียญเงิน + ใบประกาศออนไลน์</li>
            <li className="rounded-lg bg-[#f6e7dc] px-3 py-2"><b>🥉 ชนะ 2 กระดาน</b><br />เหรียญทองแดง + ใบประกาศออนไลน์</li>
            <li className="rounded-lg bg-[#edf3fb] px-3 py-2"><b>ชนะ 0–1 กระดาน</b><br />ใบประกาศออนไลน์เข้าร่วม</li>
          </ul>
          <FriendshipMedalists divisions={medalBoards} />
          <Link href={`/tournaments/${id}/competition?tab=standings`} className="mt-3 inline-block text-sm font-bold text-[#0754bf] underline">ดูตารางอันดับรุ่นเฟรนชิพ</Link>
        </section>}

        <p className="mt-6 text-xs text-slate-500">อันดับเรียงตามคะแนน หากเท่ากันดู SOS แล้ว SOSOS · การโอนเงินรางวัลผู้จัดจะแจ้งกับนักกีฬาแต่ละคนในบัญชีของตนเอง</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href={`/tournaments/${id}/competition?tab=standings`} className="rounded-lg bg-[#0754bf] px-5 py-3 text-sm font-bold text-white">ดูตารางอันดับ</Link>
          <Link href={`/tournaments/${id}`} className="rounded-lg border border-[#0c326a] px-5 py-3 text-sm font-bold">กลับข้อมูลงาน</Link>
        </div>
      </>}
    </div>
  </main>;
}
