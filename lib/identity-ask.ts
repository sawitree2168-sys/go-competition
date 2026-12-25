import { thaiDate } from "@/lib/division-display";

export type Answer = "yes" | "no" | "unsure" | "sibling";
export type AskEvent = { event_id: string; title: string; date: string | null; year: number; divisions: { name: string; place: number | null; players: number | null }[]; opponents: string[] };
export const ANSWER_LABEL: Record<Answer, string> = { yes: "ใช่ เคยไป", no: "ไม่เคยไป", unsure: "ไม่แน่ใจ", sibling: "เป็นของพี่น้อง / ฝาแฝด" };

const division = (d: string) => d.replace(/^รุ่น\s*/, "").replace(/\bkyu\b/gi, "คิว").trim();

/** What helps a person recognise an event: date, division, place, who they played. Unknown facts are left out. */
export function eventFacts(e: AskEvent): [string, string][] {
  const placed = e.divisions.filter((d) => d.place != null);
  const place = placed.map((d) => `ที่ ${d.place}${d.players ? ` จาก ${d.players} คน` : ""}${e.divisions.length > 1 ? ` (${division(d.name)})` : ""}`).join(", ");
  const more = e.opponents.length - 3;
  const rows: [string, string][] = [
    ["วันที่", (e.date && thaiDate(e.date)) || `ปี ${e.year + 543}`],
    ["รุ่น", e.divisions.map((d) => division(d.name)).filter(Boolean).join(", ")],
    ["ได้ที่", place],
    ["แข่งกับ", e.opponents.slice(0, 3).join(", ") + (more > 0 ? ` และอีก ${more} คน` : "")],
  ];
  return rows.filter(([, v]) => v);
}
