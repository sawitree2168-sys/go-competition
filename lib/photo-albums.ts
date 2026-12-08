import { publicDb } from "@/app/tournaments/[id]/_ui/data";

export type Album = { id: string; title: string; event_date: string | null; cover_url: string | null; drive_url: string; published?: boolean; sort_order?: number };

export const DRIVE_URL = /^https:\/\/drive\.google\.com\/\S+$/;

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

export const albumDate = (d: string | null) => d ? new Date(d + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" }) : "";
