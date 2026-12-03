export type Slip = { bucket: string; path: string } | null;
export type Row = {
  id?: string; key: string; linked: boolean; source?: string; link?: string;
  direction: "income" | "expense"; category: string; title: string;
  qty: number | null; unit_price: number | null; amount: number; party: string | null;
  status: "done" | "pending"; entry_date: string | null; paid_on: string | null; note: string | null; slip: Slip;
};
export type EventInfo = { id: string; title: string; event_date: string | null; venue: string | null; test: boolean };

/** Page typography: Kanit = headings & summary numbers, Prompt = controls & table heads, Sarabun = details. */
export const F = {
  head: "font-['Kanit','Prompt',sans-serif]",
  ui: "font-['Prompt',sans-serif]",
  body: "font-['Sarabun','Prompt',sans-serif]",
};
export const NAVY = "#0b2a5c";
export const GOLD = "#d4a634";

export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
