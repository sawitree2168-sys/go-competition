import { loadCurrentResults } from "./current-results";
import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { loadHistoryEvents, type HistoryEventItem } from "@/lib/history-walllist";
import { organizerHistoryWallHref, historyWallHref } from "@/lib/history-wall-href";
import { eventCover, eventPoster } from "@/lib/event-organizers";
import { eventEditionKey, resolvePoster, tournamentPosterKey, type PosterChoice } from "@/lib/tournament-posters";
import { loadPosterSettings } from "@/lib/poster-settings";
import { albumKey, loadAlbums } from "@/lib/photo-albums";

export type ArchivePoster = HistoryEventItem & { href: string; poster: PosterChoice; album_url?: string | null };

export async function loadPosterArchive(): Promise<ArchivePoster[]> {
  const db = publicDb();
  if (!db) return [];
  const [events, settings, tournaments, currentResults, albums] = await Promise.all([
    loadHistoryEvents(),
    loadPosterSettings(db),
    db.from("gt_tournaments").select("id,title,event_date,poster_url").eq("published", true).eq("pairing_preview", false),
    loadCurrentResults(db),
    loadAlbums(),
  ]);
  const albumUrl = new Map(albums.map(a => [albumKey(a), a.drive_url]));
  const originals = new Map((tournaments.data ?? []).map(event => [eventEditionKey(event.title, event.event_date), event]));
  const linked = new Map((tournaments.data ?? []).flatMap(event => {
    const href = organizerHistoryWallHref(event.title, event.event_date);
    return href ? [[href, event] as const] : [];
  }));
  const archive: ArchivePoster[] = events.map(event => {
    const href = historyWallHref(event.id);
    const current = originals.get(eventEditionKey(event.title, event.event_date)) ?? linked.get(href);
    const cover = eventCover(event.title);
    return {
      ...event,
      href,
      poster: cover ? {mode: "original" as const, url: cover} : resolvePoster(
        settings.get(event.id) ?? (current ? settings.get(tournamentPosterKey(current.id)) : undefined),
        current?.poster_url ?? eventPoster(event.title),
      ),
    };
  });
  const seen = new Set(events.map(event => eventEditionKey(event.title, event.event_date)));
  for (const result of currentResults) {
    if (seen.has(eventEditionKey(result.title, result.date))) continue;
    const event = (tournaments.data ?? []).find(item => item.title === result.title && item.event_date === result.date);
    if (!event) continue;
    const cover = eventCover(event.title);
    archive.push({id: tournamentPosterKey(event.id), title: event.title, event_date: event.event_date,
      event_year: Number(event.event_date?.slice(0, 4)) || new Date().getFullYear(),
      divisions: result.divisions.length,
      games: result.divisions.reduce((n, division) => n + division.people.reduce((sum, p) => sum + p.wins + p.losses, 0) / 2, 0),
      href: `/tournaments/${event.id}/competition?tab=standings`,
      poster: cover ? {mode:"original" as const,url:cover} : resolvePoster(settings.get(tournamentPosterKey(event.id)), event.poster_url ?? eventPoster(event.title)),
    });
  }
  for (const item of archive) item.album_url = albumUrl.get(eventEditionKey(item.title, item.event_date)) ?? null;
  return archive.sort((a, b) => (b.event_date ?? '').localeCompare(a.event_date ?? '') || a.title.localeCompare(b.title, 'th'));
}
