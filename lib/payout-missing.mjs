// เอกสารที่ยังขาดของแต่ละรายการรับเงิน (สำหรับผู้จัด: ดูว่าใครขาดอะไร + คัดลอกรายชื่อไปแจ้งกลุ่มไลน์)
// ไม่มีข้อมูลส่วนตัวในข้อความ (ไม่มีเลขบัญชี เบอร์ ที่อยู่) — มีแค่ชื่อ รุ่น และสิ่งที่ต้องส่ง

export const MISSING_KEYS = ["account", "id_copy", "receipt"];
export const MISSING_LABEL = { account: "เลขที่บัญชีรับเงิน", id_copy: "สำเนาบัตรประชาชน", receipt: "ใบรับเงิน (ลงนาม)" };

const has = (v) => String(v ?? "").trim() !== "";

/**
 * สิ่งที่ยังขาด: account | id_copy | receipt
 * - เอกสารผ่านการตรวจแล้ว → บัญชี/สำเนาบัตรไม่ขาด · ใบรับเงินผ่านการตรวจหรือรอตรวจ → ไม่ขาด
 * - ถูกส่งกลับให้แก้ (fix) → นับช่องที่ต้องแก้เป็นสิ่งที่ขาด
 */
export function payoutMissing(it) {
  if (!it || it.cancelled_at) return [];
  const miss = [];
  const docOk = it.doc_status === "approved";
  const fix = it.doc_status === "fix" ? (it.fix_fields ?? []) : [];
  const noAccount = !(it.method === "cash" || (it.method === "transfer" && has(it.bank_name) && String(it.account_no ?? "").replace(/\D/g, "").length >= 10));
  if (!docOk && (noAccount || fix.includes("bank") || fix.includes("method"))) miss.push("account");
  if (!docOk && (!has(it.id_copy_path) || fix.includes("id_copy"))) miss.push("id_copy");
  if (it.receipt_status !== "approved" && it.receipt_status !== "review") miss.push("receipt");
  return miss;
}

/** "รุ่น 1–2 คิว" จากรายละเอียด "เงินรางวัล รุ่น 1–2 คิว · รองชนะเลิศอันดับ 4" */
export function shortDivision(detail) {
  const first = String(detail ?? "").split("·")[0].replace(/^เงินรางวัล\s*/, "").trim();
  return first;
}

const groupLabel = (keys) => (keys.length === MISSING_KEYS.length ? `ขาดทั้ง 3 อย่าง (${keys.map((k) => MISSING_LABEL[k]).join(" · ")})` : `ขาด${keys.map((k) => MISSING_LABEL[k]).join(" + ")}`);

/** จัดกลุ่มตามชุดสิ่งที่ขาด (ขาดมากก่อน) */
export function groupMissing(items) {
  const groups = new Map();
  for (const it of items) {
    const m = payoutMissing(it);
    if (m.length === 0) continue;
    const key = m.join("|");
    if (!groups.has(key)) groups.set(key, { keys: m, label: groupLabel(m), items: [] });
    groups.get(key).items.push(it);
  }
  return [...groups.values()].sort((a, b) => b.keys.length - a.keys.length || MISSING_KEYS.indexOf(a.keys[0]) - MISSING_KEYS.indexOf(b.keys[0]));
}

/**
 * ข้อความสำหรับวางในกลุ่มไลน์
 * opts: { title, when (Date), link, paidLabel }
 */
export function lineMessage(items, opts = {}) {
  const groups = groupMissing(items);
  const when = (opts.when ?? new Date()).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  if (total === 0) return `📣 ${opts.title ?? "เอกสารการรับเงิน"}\n✅ ทุกคนส่งเอกสารครบแล้ว ขอบคุณค่ะ (ณ ${when})`;
  const lines = [`📣 ${opts.title ?? "เอกสารการรับเงิน"}`, `รายชื่อที่ยังส่งเอกสารรับเงินไม่ครบ ${total} คน (ณ ${when})`];
  for (const g of groups) {
    lines.push("", `▪️ ${g.label} — ${g.items.length} คน`);
    g.items.forEach((it, n) => {
      const div = shortDivision(it.detail);
      const tags = [div, it.pay_status === "paid" ? (opts.paidLabel ?? "โอนเงินแล้ว") : "", it.has_account === false ? "ยังไม่ได้เข้าสู่ระบบ" : ""].filter(Boolean);
      lines.push(`${n + 1}. ${it.id_name || it.recipient_label}${tags.length ? ` (${tags.join(" · ")})` : ""}`);
    });
  }
  lines.push("", "ส่งเอกสารได้ที่ เข้าสู่ระบบ → บัญชีของฉัน → เอกสารการรับเงิน");
  if (opts.link) lines.push(opts.link);
  return lines.join("\n");
}
