import { publicDb } from "@/app/tournaments/[id]/_ui/data";
import { eventEditionKey } from "@/lib/tournament-posters";

import type { Album } from "./photo-albums-shared";
export * from "./photo-albums-shared";

/** Published albums, newest event first. */
export async function loadAlbums(limit?: number): Promise<Album[]> {
  const db = publicDb();
  if (!db) return [];
  let q = db.from("gt_photo_albums_v1").select("id,title,event_date,cover_url,drive_url")
    .eq("published", true).order("sort_order", { ascending: false }).order("event_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  if (limit) q = q.limit(limit);
  const { data, error } = await q;
  return error ? [] : (data ?? []) as Album[];
}

/** Same event = same name (ignoring spaces/case) and same date — the key the poster archive uses too. */
export const albumKey = (a: { title: string; event_date: string | null }) => eventEditionKey(a.title, a.event_date);

/** Albums of one event (matched by event name + date). */
export async function albumsForEvent(title: string, date: string | null): Promise<Album[]> {
  const key = eventEditionKey(title, date);
  return (await loadAlbums()).filter(a => albumKey(a) === key);
}
