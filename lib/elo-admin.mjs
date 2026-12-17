// ELO Rating Admin Control Center — pure helpers (no database, no React).
// Scores here are in points (the database keeps quarter points and the admin RPCs divide by 4).

/** Kyu thresholds from the public /elo-rating table: index 0 = ? Kyu, 1 = 15 Kyu … 15 = 1 Kyu. */
export const KYU_FLOORS = [0, 10, 20, 40, 70, 100, 140, 200, 280, 360, 450, 550, 650, 750, 850, 950];

/** Level the score points to — for reference only; the site never changes an athlete's level from it. */
export function levelByScore(score) {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0) return "—";
  let i = 0;
  for (let k = 0; k < KYU_FLOORS.length; k++) if (score >= KYU_FLOORS[k]) i = k;
  return i === 0 ? "? Kyu" : `${16 - i} Kyu`;
}

/** Level stored in the athlete record/registry; bare numbers come from the association's kyu tab. */
export function levelLabel(level) {
  const v = String(level ?? "").trim();
  if (!v) return "—";
  return /^\d{1,2}$/.test(v) ? `${v} คิว` : v;
}

/** Score range of a kyu level from the public table: N คิว → [floor, next floor). 1 คิว has no upper end. */
export function kyuBand(kyu) {
  if (!Number.isInteger(kyu) || kyu < 1 || kyu > 15) return null;
  const i = 16 - kyu;
  return { lo: KYU_FLOORS[i], hi: i + 1 < KYU_FLOORS.length ? KYU_FLOORS[i + 1] : null };
}

/** Where a score sits against its level's range — information only, never changes the level. */
export function bandStatus(score, band) {
  if (!band || typeof score !== "number" || !Number.isFinite(score)) return null;
  if (score < band.lo) return { key: "below", label: "ยังไม่ถึงเกณฑ์", gap: band.lo - score };
  if (band.hi !== null && score >= band.hi) return { key: "above", label: "เกินเกณฑ์", gap: score - band.hi };
  return { key: "within", label: "อยู่ในเกณฑ์", gap: 0 };
}

const pts = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const fmtScore = (n) => (typeof n === "number" && Number.isFinite(n) ? pts.format(n) : "—");
export const fmtDelta = (n) => (typeof n !== "number" || !Number.isFinite(n) ? "—" : n > 0 ? `+${pts.format(n)}` : n < 0 ? `−${pts.format(-n)}` : "0");

export function thaiDate(iso) {
  if (!iso) return "—";
  const d = new Date(String(iso).length === 10 ? `${iso}T00:00:00+07:00` : iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }).format(d);
}
export function thaiDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(d);
}

/** Short, readable version label: V1, V2 … by creation order (oldest = V1). */
export function versionLabels(runs) {
  const sorted = [...(runs ?? [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return Object.fromEntries(sorted.map((r, i) => [r.run_id, `V${i + 1}`]));
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/^(ด\.ช\.|ด\.ญ\.|นาย|นางสาว|นาง)\s*/, "").replace(/[\s\u200b-\u200d\ufeff-]+/g, "");

/** Search by name (ignores spacing and Thai titles) or GO ID; empty query keeps everyone. */
export function filterAthletes(list, query) {
  const q = norm(query);
  if (!q) return list ?? [];
  return (list ?? []).filter((a) => norm(a.name).includes(q) || norm(a.go_id).includes(q));
}

export const SORTS = {
  score: { label: "คะแนนสูง → ต่ำ", fn: (a, b) => b.score - a.score || a.name.localeCompare(b.name, "th") },
  gain: { label: "เพิ่มขึ้นมากสุด", fn: (a, b) => (b.score - b.seed) - (a.score - a.seed) || b.score - a.score },
  drop: { label: "ลดลงมากสุด", fn: (a, b) => (a.score - a.seed) - (b.score - b.seed) || b.score - a.score },
  games: { label: "แข่งมากสุด", fn: (a, b) => (b.wins + b.losses) - (a.wins + a.losses) || b.score - a.score },
  name: { label: "ชื่อ ก–ฮ", fn: (a, b) => a.name.localeCompare(b.name, "th") },
};
export function sortAthletes(list, key) {
  return [...(list ?? [])].sort((SORTS[key] ?? SORTS.score).fn);
}

/** Thai message for an RPC error; never shows raw database text to the admin. */
export function eloErrorMessage(message) {
  const m = String(message ?? "");
  if (/NOT_ADMIN|permission denied/i.test(m)) return "หน้านี้สำหรับผู้ดูแลระบบเท่านั้น";
  if (/REASON_REQUIRED/.test(m)) return "กรุณาเขียนเหตุผลอย่างน้อย 5 ตัวอักษร";
  if (/Draft selection changed/i.test(m)) return "มีผู้ดูแลเปลี่ยนเวอร์ชันไปก่อนหน้านี้แล้ว กดโหลดใหม่แล้วตรวจอีกครั้ง";
  if (/Incomplete or inconsistent|Broken score chain/i.test(m)) return "เวอร์ชันนี้ตรวจความครบถ้วนไม่ผ่าน ระบบจึงไม่เปลี่ยนให้";
  if (/CONFIRMATION_REQUIRED/.test(m)) return "กรุณาติ๊กยืนยัน และเขียนเหตุผลอย่างน้อย 5 ตัวอักษร";
  if (/PUBLICATION_CHANGED/.test(m)) return "สถานะการเผยแพร่เปลี่ยนไปก่อนหน้านี้แล้ว กดโหลดใหม่แล้วตรวจอีกครั้ง";
  if (/Publication count mismatch/i.test(m)) return "จำนวนนักกีฬาที่เผยแพร่ไม่ตรงกับชุดร่าง ระบบจึงยกเลิกให้ทั้งหมด";
  if (/NO_MATCHES/.test(m)) return "ไม่มีกระดานในช่วงที่เลือก ลองเลือกรายการหรือวันที่ใหม่";
  return "ทำรายการไม่สำเร็จ กรุณาลองใหม่";
}
