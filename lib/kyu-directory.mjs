// ทำเนียบคิวสมาคม (ชีท "ทำเนียบคิวไทย" แท็บ "ทำเนียบคิว") → ข้อมูลสำหรับตรวจรุ่นที่ควรแข่ง
// แต่ละแถว: เลขที่คิว, วันที่อัพเดท, ชื่อ-สกุล, ระดับคิว, ระดับที่ควรแข่ง, แล้วตามด้วยคอลัมน์รายการแข่ง (ผลของคนนั้น)
//
// ระดับความเก่ง (strength) ใช้ร่วมกับฐานข้อมูล (gt_private.division_strength_v1):
//   0 = กระดาน 9×9 · 1 = กระดาน 13×13 · 2 = 9–12 คิว (19×19) · 3 = 7–8 · 4 = 5–6 · 5 = 3–4 · 6 = 1–2 คิว · 7 = ดั้ง

export const KYU_SHEET_ID = "1yc89fPVIcSFyJ4mWwLVzvdXvwaKVsLW7N2HILRKoUug";
export const KYU_TAB = "ทำเนียบคิว";

/** ชื่อเทียบกัน: ไม่สนคำนำหน้า เว้นวรรค ตัวพิมพ์ (ตรงกับ gt_private.kyu_name_key_v1) */
export function nameKey(s) {
  return String(s ?? "").trim()
    .replace(/^(ด\.ช\.|ด\.ญ\.|ด\.ญ|เด็กชาย|เด็กหญิง|นาย|นางสาว|นาง)\s*/, "")
    .replace(/[\s​-‍﻿]/g, "").toLowerCase();
}

/** ระดับจากตัวเลขคิว (ใช้ตัวที่เก่งกว่าของช่วง เช่น 1-4 K → 1) */
export function kyuStrength(k) {
  if (!Number.isFinite(k)) return null;
  if (k <= 2) return 6;
  if (k <= 4) return 5;
  if (k <= 6) return 4;
  if (k <= 8) return 3;
  return 2;
}

/** คอลัมน์ "ระดับที่ควรแข่ง": 8 / 13x13 / 19x19 / Dan / 1* */
export function recStrength(v) {
  const s = String(v ?? "").trim().toLowerCase().replace(/\*/g, "").replace(/×/g, "x");
  if (!s || s.startsWith("#")) return null;
  if (s === "dan" || s.includes("ดั้ง")) return 7;
  if (s === "9x9") return 0;
  if (s === "13x13") return 1;
  if (s === "19x19") return 2;
  if (/^\d{1,2}$/.test(s)) return kyuStrength(Number(s));
  return null;
}

/** ระดับของรุ่นจากข้อความผล เช่น "ที่ 1 รุ่น 9 - 15 Kyu สาย B กระดาน 9" → 0 · "ที่ 3 รุ่น 1-2 Kyu" → 6 */
export function resultStrength(text) {
  const s = String(text ?? "").toLowerCase().replace(/×/g, "x");
  if (/กระดาน\s*9(?!\d)|9\s*x\s*9/.test(s)) return 0;
  if (/กระดาน\s*13|13\s*x\s*13/.test(s)) return 1;
  if (/\b(dan|ดั้ง)\b|ดั้ง/.test(s) && !/คิว|kyu|\dk/.test(s)) return 7;
  const range = /(\d{1,2})\s*[-–]\s*(\d{1,2})\s*(?:k\b|kyu|คิว)/.exec(s);
  if (range) return kyuStrength(Math.min(Number(range[1]), Number(range[2])));
  const bare = /รุ่น\s*(\d{1,2})\s*[-–]\s*(\d{1,2})(?!\s*x|\d)/.exec(s);
  if (bare) return kyuStrength(Math.min(Number(bare[1]), Number(bare[2])));
  if (/open\s*kyu/.test(s)) return 6;
  // "ต่ำกว่า 8 Kyu" = อ่อนกว่า 8 คิว (9 คิวลงไป) ไม่ใช่รุ่น 8 คิว
  const below = /(?:ต่ำกว่า|ไม่ถึง)\s*(\d{1,2})\s*(?:k\b|kyu|คิว)/.exec(s);
  if (below) return kyuStrength(Number(below[1]) + 1);
  const one = /(\d{1,2})\s*(?:k\b|kyu|คิว)/.exec(s);
  if (one) return kyuStrength(Number(one[1]));
  if (/19\s*x\s*19|กระดาน\s*19/.test(s)) return 2;
  return null;
}

/** อันดับจากข้อความผล: "ที่ 1" / "ชนะเลิศ" / "รองชนะเลิศอันดับ 1" */
export function resultPlace(text) {
  const s = String(text ?? "").trim();
  const m = /^ที่\s*(\d{1,2})/.exec(s);
  if (m) return Number(m[1]);
  if (/^รองชนะเลิศ\s*อันดับ\s*(\d)/.test(s)) return Number(/^รองชนะเลิศ\s*อันดับ\s*(\d)/.exec(s)[1]) + 1;
  if (/^ชนะเลิศ/.test(s)) return 1;
  return null;
}

/** วันที่จากหัวคอลัมน์ เช่น "(29/11/26)" "(17/10/69)" "(15-16/11/68)" → "2026-11-29" (ปี 2 หลัก ≥ 60 = พ.ศ.) */
export function headerDate(h) {
  const m = /\(?(?:\d{1,2}\s*-\s*)?(\d{1,2})\/(\d{1,2})\/(\d{2,4})\)/.exec(String(h ?? ""));
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  let y = Number(m[3]);
  if (y < 100) y = y >= 60 ? 2500 + y - 543 : 2000 + y;
  else if (y > 2400) y -= 543;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** วันที่ในเนื้อผล เช่น "สอบผ่าน 8 K (1/4/2024)" */
function textDate(t) {
  return headerDate(String(t ?? "").replace(/.*?(\(\d{1,2}\/\d{1,2}\/\d{2,4}\)).*/, "$1"));
}

/** rows ของแท็บทำเนียบคิว → [{kyu_no, full_name, name_key, kyu_level, rec_level, rec_strength, updated, results:[{e,d,t,p,s}]}] */
export function parseKyuDirectory(rows) {
  const head = rows.findIndex((r) => String(r?.[0] ?? "").trim() === "เลขที่คิว");
  if (head < 0) throw new Error("ไม่พบหัวตาราง เลขที่คิว");
  const hdr = rows[head].map((h) => String(h ?? "").trim());
  const dates = hdr.map(headerDate);
  const out = [];
  const seen = new Set();
  for (const r of rows.slice(head + 1)) {
    const no = String(r?.[0] ?? "").trim();
    const name = String(r?.[2] ?? "").replace(/\s+/g, " ").trim();
    if (!/^K\d+/i.test(no) || !name || seen.has(no)) continue;
    seen.add(no);
    const results = [];
    for (let i = 5; i < hdr.length; i++) {
      const t = String(r[i] ?? "").replace(/\s+/g, " ").trim();
      if (!t || t === "-") continue;
      results.push({ e: hdr[i], d: dates[i] ?? textDate(t), t, p: resultPlace(t), s: resultStrength(t) });
    }
    const rec = String(r[4] ?? "").trim();
    out.push({
      kyu_no: no.toUpperCase(), full_name: name, name_key: nameKey(name),
      kyu_level: String(r[3] ?? "").trim() || null, rec_level: rec && !rec.startsWith("#") ? rec : null,
      rec_strength: recStrength(rec), updated: String(r[1] ?? "").trim() || null, results,
    });
  }
  return out;
}
