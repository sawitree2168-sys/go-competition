/** Album types and helpers safe for browser components (no database client). */
export type Album = { id: string; title: string; event_date: string | null; cover_url: string | null; drive_url: string; published?: boolean; sort_order?: number };

export const DRIVE_URL = /^https:\/\/drive\.google\.com\/\S+$/;

export const albumDate = (d: string | null) => d ? new Date(d + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric" }) : "";
