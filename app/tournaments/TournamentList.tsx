import "./directory.css";
import SubmitResultsBanner from "@/components/SubmitResultsBanner";
import AlbumStrip from "@/components/AlbumStrip";
import Link from "next/link";
import { SiteFooter, SiteShortcuts } from "@/components/SiteDesign";
import { Shell } from "./[id]/_ui/chrome";
import SiteBar from "./[id]/_ui/SiteBar";
import { publicDb } from "./[id]/_ui/data";
import EventBrowser, { type EventCard } from "./EventBrowser";
import type { Board } from "../dan/DanBoard";
import { loadResults, loadNews } from "@/lib/public-site";
import { eventPoster } from "@/lib/event-organizers";
import { divisionKey } from "@/lib/division-display";
import PosterArchive from "@/components/PosterArchive";
import { loadPosterArchive, type ArchivePoster } from "@/lib/poster-archive";
import { loadPosterSettings } from "@/lib/poster-settings";
import { eventEditionKey, resolvePoster, tournamentPosterKey } from "@/lib/tournament-posters";
import { divisionKinds } from "@/lib/event-list.mjs";

type Row = {
  id: string; title: string; event_date: string | null; poster_url: string | null; venue?: string | null;
  registration_open_date: string | null; registration_close_date: string | null; registration_mode?: string | null;
};

async function loadEvents(archive: ArchivePoster[]): Promise<EventCard[]> {
  const db = publicDb();
  if (!db) return [];
  try {
    const [ev, history, settings] = await Promise.all([
      db.from("gt_tournaments").select("id,title,event_date,poster_url,registration_open_date,registration_close_date,registration_mode,venue")
        .eq("published", true).order("event_date", { ascending: false, nullsFirst: true }).limit(300),
      loadResults(db),
      loadPosterSettings(db),
    ]);
    const rows = (ev.data ?? []) as unknown as Row[];
    const dv = rows.length
      ? await db.from("gt_divisions").select("tournament_id,name").in("tournament_id", rows.map((r) => r.id)).limit(3000)
      : { data: [] };
    const keys = new Map<string, string[]>();
    for (const d of (dv.data ?? []) as { tournament_id: string; name: string }[]) keys.set(d.tournament_id, [...(keys.get(d.tournament_id) ?? []), divisionKey(d.name)]);
    const current: EventCard[] = rows.map((r) => ({
      id: r.id, title: r.title, event_date: r.event_date, poster: resolvePoster(settings.get(tournamentPosterKey(r.id)), r.poster_url ?? eventPoster(r.title)), venue: r.venue ?? null,
      registration_open_date: r.registration_open_date, registration_close_date: r.registration_close_date,
      registration_mode: r.registration_mode ?? null, kinds: divisionKinds(keys.get(r.id) ?? []),
    }));
    const editions = new Set([...current, ...archive].map(e => eventEditionKey(e.title, e.event_date)));
    const archived: EventCard[] = history.filter(e => !editions.has(eventEditionKey(e.title, e.date))).map((e) => ({
      id: `history:${e.title}:${e.date ?? ""}`, title: e.title, event_date: e.date, poster: resolvePoster(undefined, eventPoster(e.title)), venue: null,
      registration_open_date: null, registration_close_date: null, registration_mode: "closed",
      kinds: `${e.divisions.length} รุ่น • ${e.divisions.reduce((n, d) => n + d.people.length, 0)} คน`,
      href: `/results?event=${encodeURIComponent(e.title)}`, archived: true,
    }));
    const directoryHistory: EventCard[] = archive.map(e => ({
      id: e.id, title: e.title, event_date: e.event_date, poster: e.poster, venue: null,
      registration_open_date: null, registration_close_date: null, registration_mode: "closed",
      kinds: `${e.divisions} รุ่น`, href: e.href, archived: true, inArchive: true,
    }));
    return [...current, ...archived, ...directoryHistory];
  } catch {
    return [];
  }
}

/** The competition list ("การแข่งขันทั้งหมด"); also the home page. */
const noticeColors = {
  "ดั้งใหม่": { backgroundColor: "#FFE599", color: "#603900" },
  "ผลแข่งขัน": { backgroundColor: "#174FA5", color: "#FFFFFF" },
  "รับสมัคร": { backgroundColor: "#087550", color: "#FFFFFF" },
  "ประกาศ": { backgroundColor: "#7040A6", color: "#FFFFFF" },
};

type Notice = { title: string; date: string; href: string; label: keyof typeof noticeColors };

async function homeNotices(): Promise<Notice[]> {
  const db = publicDb();
  if (!db) return [];
  const [news, dan] = await Promise.allSettled([loadNews(db,30,false), db.rpc("gt_dan_board_v1")]);
  const rows: Notice[] = [];
  if (news.status === "fulfilled") for (const n of news.value) {
    if (n.date) rows.push({title:n.title, date:n.date, href:n.href, label:n.kind==="registration"?"รับสมัคร":"ประกาศ"});
  }
  const latest = dan.status==="fulfilled" ? (dan.value.data as Board | null)?.announcements?.[0] : null;
  if (latest) rows.push({title:"ขอแสดงความยินดีกับ "+latest.name+" · เลขดั้ง "+latest.dan?.toLocaleString("en-US"),date:latest.announced_on,href:"/dan?tab=new",label:"ดั้งใหม่"});
  return rows;
}

function HomeNews({rows,archive}:{rows:Notice[];archive:ArchivePoster[]}) {
  const today = new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const results = archive.filter(a=>a.event_date && a.event_date<=today && a.games>0).slice(0,3)
    .map(a=>({title:"ผลการแข่งขัน "+a.title, date:a.event_date!, href:a.href, label:"ผลแข่งขัน" as const}));
  const items = [...rows,...results].filter(n=>/^\d{4}-\d{2}-\d{2}/.test(n.date) && n.date<=today && Number.isFinite(Date.parse(n.date.slice(0,10)))).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
  const fmt = new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Bangkok"});
  return <section aria-labelledby="home-news" className="my-5 overflow-hidden rounded-xl border border-blue-200 bg-white shadow-sm">
    <div className="flex items-center justify-between gap-2 border-b-2 border-amber-400 bg-gradient-to-r from-blue-800 to-blue-950 px-4 py-2.5">
      <h2 id="home-news" className="flex items-center gap-2 text-lg font-bold !text-white">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffdb78" strokeWidth="1.8" strokeLinejoin="round"><path d="M3 9h5l12-5v16L8 15H3zM8 9v6M5 15l2 6h3l-2-6"/></svg>ประกาศข่าว
      </h2>
      <Link href="/news" className="text-sm font-semibold !text-white hover:underline">ดูข่าวทั้งหมด →</Link>
    </div>
    <ul className="m-0 list-none divide-y divide-blue-100 p-0">
      {items.map((n,i)=><li key={n.href+i}><Link href={n.href} className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-blue-50 focus-visible:outline-offset-[-3px] sm:grid-cols-[7rem_1fr_auto_auto]">
        <span style={noticeColors[n.label]} className="rounded-md px-2 py-1 text-center text-xs font-bold sm:text-sm">{n.label}</span>
        <span className="col-span-2 col-start-1 row-start-2 break-words font-semibold text-blue-950 group-hover:underline sm:col-span-1 sm:col-start-2 sm:row-start-1">{n.title}</span>
        <time dateTime={n.date} className="whitespace-nowrap text-sm text-slate-600">{fmt.format(new Date(n.date.slice(0,10)))}</time>
        <span aria-hidden="true" className="col-start-3 row-span-2 row-start-1 text-xl text-blue-700 sm:col-start-4 sm:row-span-1">›</span>
      </Link></li>)}
    </ul>
    {!items.length && <Link className="block p-4 text-blue-900" href="/news">ติดตามข่าวสารและผลการแข่งขัน →</Link>}
  </section>;
}

export async function TournamentList({ current }: { current: string }) {
  const [archive, notices] = await Promise.all([loadPosterArchive(), current === "/" ? homeNotices() : Promise.resolve([])]);
  const events = await loadEvents(archive);
  return (
    <div className="min-h-screen">
      <Shell wide>
        <div className={`gt-dash gt-directory relative left-1/2 -mb-10 min-h-screen w-screen -translate-x-1/2 overflow-hidden pb-12 ${current === "/" ? "gt-directory-home" : ""}`}>
          <SiteBar current={current} />
          <section className={`gt-directory-hero ${current === "/" ? "gt-directory-hero-home" : ""}`} aria-label={current === "/" ? "GO TOURNAMENT — สมัครแข่งขันและติดตามผล" : "รายการแข่งขัน"}>
            <picture className="gt-directory-art">
              <img
                src={current === "/" ? "/banners/go-tournament-home.png" : "/design/site-banner.webp"}
                alt=""
                width={current === "/" ? 2048 : 2000}
                height={current === "/" ? 684 : 667}
                fetchPriority="high"
              />
            </picture>
            {current !== "/" && (
              <div className="gt-directory-hero-inner">
                <h1 id="directory-title">รายการแข่งขัน</h1>
                <p>สมัครแข่งขัน ติดตามผล และย้อนดูทุกความสำเร็จ</p>
                <span className="gt-directory-gold" aria-hidden="true" />
              </div>
            )}
          </section>
          <div className="gt-directory-content relative mx-auto max-w-6xl px-4 sm:px-8">
            {current === "/" && <><SiteShortcuts /><HomeNews rows={notices} archive={archive} /></>}
            {current === "/" && <SubmitResultsBanner className="my-5" />}
            {current === "/" && <AlbumStrip />}
            {current === "/" && <PosterArchive events={archive} home compactOnMobile />}
            <div className={current === "/" && archive.length ? "mt-10" : undefined}>
              <EventBrowser events={events} serverToday={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())} />
            </div>
            {current !== "/" && <div className="mt-10"><PosterArchive events={archive} home compactOnMobile /></div>}
          </div>

          <SiteFooter/>
        </div>
      </Shell>
    </div>
  );
}

