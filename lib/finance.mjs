// สรุปรายรับ–ค่าใช้จ่าย: หมวดหมู่ และการรวมยอด (ใช้ทั้งหน้าเว็บ ไฟล์ Excel และ PDF)

export const INCOME_CATS = [
  { id: "entry_fee", label: "ค่าสมัครแข่งขัน", icon: "📝" },
  { id: "sponsor", label: "เงินสนับสนุนจากสปอนเซอร์", icon: "🤝" },
  { id: "other_income", label: "รายรับอื่น ๆ", icon: "➕" },
];
export const EXPENSE_CATS = [
  { id: "signage", label: "ค่าป้าย", icon: "🪧" },
  { id: "medals", label: "ค่าเหรียญรางวัล", icon: "🥇" },
  { id: "trophies", label: "ค่าถ้วยรางวัล", icon: "🏆" },
  { id: "staff", label: "ค่าสต๊าฟ", icon: "👥" },
  { id: "prize_money", label: "เงินรางวัลนักกีฬา", icon: "💰" },
  { id: "referee_pay", label: "ค่าตอบแทนกรรมการ", icon: "⚖️" },
  { id: "other_expense", label: "ค่าใช้จ่ายอื่น ๆ", icon: "🧾" },
];
export const ALL_CATS = [...INCOME_CATS, ...EXPENSE_CATS];
export const catLabel = (id) => ALL_CATS.find((c) => c.id === id)?.label ?? id;
export const catIcon = (id) => ALL_CATS.find((c) => c.id === id)?.icon ?? "";
export const directionOf = (cat) => (INCOME_CATS.some((c) => c.id === cat) ? "income" : "expense");

/** Status wording depends on direction: income done = รับแล้ว, expense done = จ่ายแล้ว. */
export function statusLabel(direction, status) {
  if (direction === "income") return status === "done" ? "รับแล้ว" : "รอรับ";
  return status === "done" ? "จ่ายแล้ว" : "รอจ่าย";
}

/** จำนวน × ราคาต่อหน่วย ปัดสองตำแหน่ง; ถ้าไม่ได้กรอกทั้งสองช่องใช้ยอดเหมารวม. */
export function lineAmount(qty, unit, lump) {
  const q = Number(qty), u = Number(unit);
  if (qty !== "" && qty != null && unit !== "" && unit != null && Number.isFinite(q) && Number.isFinite(u)) return Math.round(q * u * 100) / 100;
  const l = Number(lump);
  return Number.isFinite(l) ? Math.round(l * 100) / 100 : 0;
}

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * rows: [{ direction, category, amount, status }]
 * balance = รับแล้ว − จ่ายแล้ว (เงินที่อยู่ในมือจริง)
 * projected = รายรับทั้งหมด − ค่าใช้จ่ายทั้งหมด (เมื่อรับ/จ่ายครบ)
 */
export function summarize(rows) {
  /** @type {Record<string, { done: number; pending: number; total: number; count: number }>} */
  const byCat = {};
  const s = { incomeDone: 0, incomePending: 0, expenseDone: 0, expensePending: 0, byCat };
  for (const c of ALL_CATS) s.byCat[c.id] = { done: 0, pending: 0, total: 0, count: 0 };
  for (const r of rows) {
    const amt = Number(r.amount) || 0, done = r.status === "done";
    if (r.direction === "income") { if (done) s.incomeDone += amt; else s.incomePending += amt; }
    else { if (done) s.expenseDone += amt; else s.expensePending += amt; }
    const b = s.byCat[r.category] ?? (s.byCat[r.category] = { done: 0, pending: 0, total: 0, count: 0 });
    if (done) b.done += amt; else b.pending += amt;
    b.total += amt; b.count += 1;
  }
  for (const k of Object.keys(s.byCat)) { const b = s.byCat[k]; b.done = r2(b.done); b.pending = r2(b.pending); b.total = r2(b.total); }
  const income = r2(s.incomeDone + s.incomePending), expense = r2(s.expenseDone + s.expensePending);
  return {
    ...s, incomeDone: r2(s.incomeDone), incomePending: r2(s.incomePending), expenseDone: r2(s.expenseDone), expensePending: r2(s.expensePending),
    income, expense, balance: r2(s.incomeDone - s.expenseDone), projected: r2(income - expense),
  };
}

export const baht = (n) => Number(n || 0).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** Short labels for the table's หมวด column. */
const SHORT = { entry_fee: "ค่าสมัคร", sponsor: "เงินสนับสนุน", other_income: "รายรับอื่น ๆ", signage: "ค่าป้าย", medals: "ค่าเหรียญ",
  trophies: "ค่าถ้วย", staff: "สต๊าฟ", prize_money: "เงินรางวัล", referee_pay: "กรรมการ", other_expense: "อื่น ๆ" };
export const catShort = (id) => SHORT[id] ?? catLabel(id);

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** "2026-12-05" → "5 ธ.ค. 69" */
export function shortThaiDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return "";
  return `${Number(m[3])} ${TH_MONTHS[Number(m[2]) - 1]} ${String((Number(m[1]) + 543) % 100).padStart(2, "0")}`;
}
