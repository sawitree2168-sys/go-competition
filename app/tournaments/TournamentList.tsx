import "./directory.css";
import SubmitResultsBanner from "@/components/SubmitResultsBanner";
import AlbumStrip from "@/components/AlbumStrip";
import HomeNews, { type Notice } from "@/components/HomeNews";
import { automaticPoster, stockPosterUrl, type PosterChoice } from "@/lib/tournament-posters";
import { SiteFooter, SiteShortcuts } from "@/components/SiteDesign";
import { Shell } from "./[id]/_ui/chrome";
import SiteBar from "./[id]/_ui/SiteBar";
import { publicDb } from "./[id]/_ui/data";
import EventBrowser, { type EventCard } from "./EventBrowser";
import type { Board } from "../dan/DanBoard";
import { loadResults, loadNews } from "@/lib/public-site";
import { loadNewsPosts } from "@/lib/site-news-load";
import { postHref, type NewsPost } from "@/lib/site-news-posts";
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
      id: r.id, title: r.title, event_date: r.event_date, poster: archive.find(e => eventEditionKey(e.title, e.event_date) === eventEditionKey(r.title, r.event_date))?.poster ?? resolvePoster(settings.get(tournamentPosterKey(r.id)), r.poster_url ?? eventPoster(r.title)), venue: r.venue ?? null,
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
async function homeNotices(): Promise<Notice[]> {
  const db = publicDb();
  if (!db) return [];
  const [news, dan] = await Promise.allSettled([loadNews(db,100,false), db.rpc("gt_dan_board_v1")]);
  const rows: Notice[] = [];
  if (news.status === "fulfilled") for (const n of news.value) {
    if (n.date) rows.push({title:n.title, date:n.date, href:n.href, label:n.kind==="registration"?"รับสมัคร":"ประกาศ"});
  }
  const danEntries = dan.status==="fulfilled" ? (dan.value.data as Board | null)?.announcements : [];
  for (const a of danEntries ?? []) {
    if (!a.announced_on) continue;
    rows.push({title:a.name+" · "+(a.level ? a.level+"\u00a0Dan" : "ดั้งใหม่"),date:a.announced_on,
      href:"/dan?tab=new&q="+encodeURIComponent(String(a.dan??a.name)),image:a.photo||"/avatars/go-approved-square.svg",label:"ดั้งใหม่"});
  }
  return rows;
}

const POST_LABEL:Record<NewsPost["category"],Notice["label"]>={announcement:"ประกาศ",activity:"ประกาศ",article:"ประกาศ",registration:"รับสมัคร",results:"ผลแข่งขัน"};
function newsItems(rows:Notice[],archive:ArchivePoster[],events:EventCard[],posts:NewsPost[]|null):Notice[]{
  // ข่าวที่แอดมินจัดการ (/organizer/news) · ตารางเปิดไม่ได้ → คงข่าว ELO เดิมไว้
  const managed:Notice[]=posts?posts.map(p=>({title:p.title,date:p.news_date,href:postHref(p),label:POST_LABEL[p.category],image:p.cover_url||"/event-hero-wide.webp",description:p.summary||null,pinned:p.pinned,feature:true}))
    :[{title:"เปิดตัวระบบ ELO RATING นักกีฬาระดับคิว",date:"2026-12-17",href:"/elo-rating",label:"ประกาศ",image:"/images/elo-rating-cover.jpg",pinned:true}];
  function image(title:string,choice?:PosterChoice|null,year?:number){
    if(choice?.mode==="original") return choice.url;
    return stockPosterUrl(choice?.mode==="stock"?choice.style:automaticPoster(title,year).style,"desktop");
  }
  const today = new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const results:Notice[] = archive.filter(a=>a.event_date && a.games>0)
    .map(a=>({title:a.title,date:a.event_date!,href:a.href,label:"ผลแข่งขัน",image:image(a.title,a.poster,a.event_year+543)}));
  return [...managed,...rows.filter(n=>n.href!=="/elo-rating").map(n=>{
    if(n.image) return n;
    const e=events.find(e=>n.href==="/tournaments/"+e.id);
    return {...n,image:image(e?.title??n.title,e?.poster)};
  }),...results].filter(n=>n.date && n.date.slice(0,10)<=today && Number.isFinite(Date.parse(n.date)))
    .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||b.date.localeCompare(a.date));
}

export async function TournamentList({ current }: { current: string }) {
  const [archive, notices, posts] = await Promise.all([loadPosterArchive(), current === "/" ? homeNotices() : Promise.resolve([]), current === "/" ? loadNewsPosts() : Promise.resolve(null)]);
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
            {current === "/" && <><SiteShortcuts /><HomeNews items={newsItems(notices,archive,events,posts)} /></>}
            <div className="gt-schedule-block">
              <EventBrowser events={events} serverToday={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())} />
            </div>
            <div className="mt-8"><PosterArchive events={archive} home compactOnMobile preview={current === "/"} /></div>
            {current === "/" && <SubmitResultsBanner className="my-5" />}
            {current === "/" && <AlbumStrip />}
            <style>{`
              .gt-directory .gt-schedule-block #event-results,
              .gt-directory #poster-archive > header {
                display:flex; align-items:center;justify-content:space-between;flex-wrap:wrap;
                gap:8px; margin:0 0 14px;padding:8px 14px;min-height:50px;
                background:#143d78;color:white;border-radius:12px 12px 0 0;border-bottom:2px solid #e9b845;
              }
              .gt-directory #poster-archive > header h2,
              .gt-directory .gt-schedule-block #event-results h2 {
                font-size:clamp(15px,1.4vw,18px)!important;background:none!important;color:white!important;
                margin:0!important;padding:0!important;box-shadow:none;border:0;line-height:1.5;
              }
              .gt-directory #poster-archive > header a{background:white!important;color:#143d78!important;min-height:34px!important;font-size:14px!important;padding:4px 10px!important}
              .gt-directory .gt-schedule-block .gt-directory-tools{margin:0 0 14px}
              .gt-directory .gt-schedule-block .gt-event-grid{border-radius:12px}
              @media(min-width:761px){
                .gt-directory .gt-schedule-block .gt-event-grid > li.gt-event-card:only-child {
                  grid-column:1/-1;display:grid;grid-template-columns:minmax(180px,28%) 1fr;gap:20px;align-items:center;padding:16px;
                }
                .gt-directory .gt-schedule-block .gt-event-card:only-child .gt-event-poster-link{width:100%;height:auto;aspect-ratio:16/9}
                .gt-directory .gt-schedule-block .gt-event-card:only-child .gt-event-poster-link > div{height:100%;aspect-ratio:16/9}
                .gt-directory .gt-schedule-block .gt-event-card:only-child .gt-event-action{max-width:270px}
              }
              @media(max-width:600px){
                .gt-directory #poster-archive > header,.gt-directory .gt-schedule-block #event-results{padding:7px 8px;gap:4px}
                .gt-directory #poster-archive > header a{font-size:11px!important;padding:3px 5px!important}
              }
            `}</style>
          </div>

          <SiteFooter/>
        </div>
      </Shell>
    </div>
  );
}

