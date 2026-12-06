import Link from "next/link";
import AthleteAvatar from "@/components/AthleteAvatar";
import styles from "@/components/ResultsPattern.module.css";

export type Medalist = { athlete_id: string; name: string; institution: string | null; photo: string | null; wins: number; medal: "gold" | "silver" | "bronze" };
export type FriendshipDivision = { id: string; name: string; confirmed: boolean; medalists: Medalist[] };

const MEDALS = [
  { key: "gold", icon: "🥇", label: "เหรียญทอง", place: 1, bg: "bg-[#fff6dc]" },
  { key: "silver", icon: "🥈", label: "เหรียญเงิน", place: 2, bg: "bg-slate-100" },
  { key: "bronze", icon: "🥉", label: "เหรียญทองแดง", place: 3, bg: "bg-[#f6e7dc]" },
] as const;

/** Friendship medal winners per division · cards 4 per row (approved card style), only after the organizer confirmed results. */
export default function FriendshipMedalists({ divisions }: { divisions: FriendshipDivision[] }) {
  return <div className="mt-4 grid gap-4">{divisions.map((d) => (
    <section key={d.id} className="overflow-hidden rounded-xl border border-[#dbe4f0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0c326a] px-4 py-3 text-white">
        <h3 className="font-extrabold">ผู้ได้รับเหรียญ · {d.name}</h3>
        {d.confirmed
          ? <span className="rounded bg-[#e9c67c] px-2 py-1 text-xs font-bold text-[#102c55]">ยืนยันผลแล้ว ✓</span>
          : <span className="rounded bg-white/15 px-2 py-1 text-xs font-bold">รอยืนยันผล</span>}
      </div>
      {!d.confirmed ? <p className="px-4 py-5 text-center text-sm text-slate-500">รายชื่อผู้ได้รับเหรียญจะขึ้นเมื่อแข่งครบทุกรอบและผู้จัดยืนยันผลแล้ว</p>
        : MEDALS.map((m) => {
          const list = d.medalists.filter((x) => x.medal === m.key);
          return <div key={m.key} className="border-t border-slate-100">
            <p className={`${m.bg} px-4 py-2 text-sm font-extrabold`}>{m.icon} {m.label} · {list.length} คน</p>
            {list.length ? <div className={styles.cards}>{list.map((x) => (
              <article key={x.athlete_id} className={styles.card} data-top={m.key === "gold" || undefined}>
                <header><b data-place={m.place}>{m.icon}</b><span>ชนะ {x.wins}</span></header>
                <div className={styles.portrait} data-athlete-photo="true"><AthleteAvatar src={x.photo} name={x.name} variant="portrait" zoom /></div>
                <h3 title={x.name}><Link href={`/athletes/${x.athlete_id}`}>{x.name}</Link></h3>
                <p className={styles.school}>{x.institution || "—"}</p>
              </article>
            ))}</div> : <p className="px-4 py-3 text-sm text-slate-400">ไม่มีผู้ได้รับ{m.label}</p>}
          </div>;
        })}
    </section>
  ))}</div>;
}
