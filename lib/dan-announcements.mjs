// หน้า "ประกาศรายชื่อดั้ง" ของสมาคม (thaigo.org) → รายการดั้งใหม่ พร้อมผู้สอบ
// แต่ละรายการบนหน้า: "ลำดับที่ 1,189 (2/12/2569)" → รูป → ชื่อ → Qualifier 1 : … → Qualifier 2 : … → Verifier : … → "– – – – –"

export const DAN_ANNOUNCE_URL = "https://www.thaigo.org/%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%B2%E0%B8%A8%E0%B8%A3%E0%B8%B2%E0%B8%A2%E0%B8%8A%E0%B8%B7%E0%B9%88%E0%B8%AD%E0%B8%94%E0%B8%B1%E0%B9%89%E0%B8%87/";

const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "–", mdash: "—", hellip: "…" };
function decode(s) {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}

/** HTML → บรรทัดข้อความ */
export function htmlLines(html) {
  const s = String(html ?? "")
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|figure|figcaption|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decode(s).split("\n").map((l) => l.replace(/[\s​]+/g, " ").trim()).filter(Boolean);
}

/** "2/12/2569" → "2026-12-02" (พ.ศ. หรือ ค.ศ.) · ผิดรูปแบบ → null */
export function announceDate(t) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(t ?? "").trim());
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  let y = Number(m[3]);
  if (y > 2400) y -= 543;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const TITLES = /^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|นาง|นาย|Mr\.?|Mrs\.?|Ms\.?|Miss)\s*/i;
export function splitTitle(name) {
  const s = String(name ?? "").replace(/\s+/g, " ").trim();
  const m = TITLES.exec(s);
  return m ? { title: m[1], full_name: s.slice(m[0].length).trim() } : { title: null, full_name: s };
}

const HEAD = /ลำดับที่\s*([\d,]+)\s*(?:\(([^)]*)\))?/;
/** Photo of the person, kept on its own line as "[[img …]]" (lazy-loaded pages put the real address in data-src). */
const withPhotos = (html) => String(html ?? "").replace(/<img\b[^>]*>/gi, (tag) => {
  const src = /\bdata-(?:lazy-)?src="([^"]+)"/i.exec(tag)?.[1] ?? /\bsrc="([^"]+)"/i.exec(tag)?.[1] ?? "";
  return /^https:\/\/www\.thaigo\.org\/wp-content\/uploads\//.test(src) ? `<br>[[img ${src}]]<br>` : "";
});
const PHOTO = /^\[\[img (\S+)\]\]$/;

const ROLE = /^(Qualifier\s*1|Qualifier\s*2|Verifier)\s*[:：]?\s*(.*)$/i;
const DASH = /^[–—\-\s]+$/;

/** อ่านทุกรายการบนหน้า · รายการที่ไม่ครบ (ไม่มีชื่อ/เลข) ไม่เอา */
export function parseDanAnnouncements(html) {
  const out = [];
  let cur = null;
  const done = () => {
    if (cur && cur.dan_number && cur.full_name) out.push(cur);
    cur = null;
  };
  for (const line of htmlLines(withPhotos(html))) {
    const h = HEAD.exec(line);
    if (h) {
      done();
      const raw = (h[2] ?? "").trim();
      cur = { dan_number: Number(h[1].replace(/,/g, "")) || null, date_text: raw, announced_on: announceDate(raw),
              title: null, full_name: null, qualifier1_name: null, qualifier2_name: null, verifier_name: null, photo_url: null };
      continue;
    }
    if (!cur) continue;
    const photo = PHOTO.exec(line);
    if (photo) { cur.photo_url ??= photo[1]; continue; }
    if (DASH.test(line)) { done(); continue; }
    const r = ROLE.exec(line);
    if (r) {
      const who = r[2].replace(/\s+/g, " ").trim() || null;
      const k = r[1].toLowerCase().replace(/\s+/g, "");
      if (k === "qualifier1") cur.qualifier1_name = who;
      else if (k === "qualifier2") cur.qualifier2_name = who;
      else cur.verifier_name = who;
      continue;
    }
    if (!cur.full_name && !cur.qualifier1_name && /[ก-๙a-z]/i.test(line) && line.length <= 120) {
      Object.assign(cur, splitTitle(line));
    }
  }
  done();
  // เลขซ้ำบนหน้า: ใช้อันแรก (บนสุด = ล่าสุด)
  const seen = new Set();
  return out.filter((e) => (seen.has(e.dan_number) ? false : (seen.add(e.dan_number), true)));
}
