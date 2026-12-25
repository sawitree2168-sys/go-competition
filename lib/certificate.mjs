// Athlete certificates: wording from gt_athlete_certificates_v1 rows, and a tiny one-page PDF around a JPEG.

// Award rule (3 Dec 2026), mirrored by gt_private.cert_award_v2 in SQL:
// • kyu divisions ranked per division AND per pool (สาย A and B never mixed): places 1–6 get an award, 7+ participation
// • friendship divisions (9×9, 13×13 each on its own): by number of games won, not by place — 4+ gold, 3 silver, 2 bronze, 0–1 participation
export const PLACE = { 1: "ชนะเลิศ", 2: "รองชนะเลิศอันดับ 1", 3: "รองชนะเลิศอันดับ 2", 4: "รองชนะเลิศอันดับ 3", 5: "รองชนะเลิศอันดับ 4", 6: "รองชนะเลิศอันดับ 5" };
export const MEDAL = { gold: "เหรียญทอง", silver: "เหรียญเงิน", bronze: "เหรียญทองแดง" };
export const AWARD_PLACES = 6;
export const PLACE_EN = { 1: "Champion", 2: "1st Runner-up", 3: "2nd Runner-up", 4: "3rd Runner-up", 5: "4th Runner-up", 6: "5th Runner-up" };
export const MEDAL_EN = { gold: "Gold Medal", silver: "Silver Medal", bronze: "Bronze Medal" };

/** English award of a ready certificate; "" for participation. */
export const awardEn = (c) => (c.kind === "placement" ? PLACE_EN[c.pos] : c.kind === "medal" ? MEDAL_EN[c.medal] : "") ?? "";

/** Languages an athlete's certificate comes in: Thai athletes Thai, or both when asked for; foreign players English. */
export const certLangs = (c) => (c.name_en ? (c.foreign ? ["en"] : ["th", "en"]) : ["th"]);

/** "7–8 คิว" + "A" → "7-8 Kyu Division, Group A". Names it does not know stay as written. */
export function divisionEn(division, pool) {
  const v = String(division ?? "").replace(/[–—−]/g, "-").replace(/×/g, "x").replace(/^รุ่น\s*/, "").trim();
  const size = v.match(/(\d+)\s*[x*]\s*(\d+)/i), n = v.match(/\d+(?:\s*-\s*\d+)?/)?.[0].replace(/\s/g, "");
  const name = /เฟรนชิพ|friendship/i.test(v) ? `${size ? `${size[1]}x${size[2]} ` : ""}Friendship Division`
    : n && /คิว|kyu/i.test(v) ? `${n} Kyu Division`
    : n && /ดั้ง|dan/i.test(v) ? `${n} Dan${/ขึ้นไป/.test(v) ? " and above" : ""} Division`
    : n && /อายุไม่เกิน/.test(v) ? `Under ${n} Division` : v;
  return pool ? `${name}, Group ${pool}` : name;
}

/**
 * Pure award decision for one athlete in one group.
 * @param {{scheme: string|null, pos: number|null, wins: number, withdrawn?: boolean, gold?: number, silver?: number, bronze?: number}} r
 * @returns {{kind: "placement"|"medal"|"participation", pos: number|null, medal: "gold"|"silver"|"bronze"|null}}
 */
export function decideAward(r) {
  if (r.scheme === "friendship_wins") {
    const w = Number(r.wins ?? 0);
    const medal = r.withdrawn ? null : w >= (r.gold ?? 4) ? "gold" : w >= (r.silver ?? 3) ? "silver" : w >= (r.bronze ?? 2) ? "bronze" : null;
    return medal ? { kind: "medal", pos: null, medal } : { kind: "participation", pos: null, medal: null };
  }
  if (!r.withdrawn && Number.isInteger(r.pos) && r.pos >= 1 && r.pos <= AWARD_PLACES) return { kind: "placement", pos: r.pos, medal: null };
  return { kind: "participation", pos: null, medal: null };
}

/** "รุ่น 7-8 คิว สาย A" — the pool is shown only for divisions that are split into pools. */
export function groupLabel(divisionText, pool) {
  return pool ? `${divisionText} สาย ${pool}` : divisionText;
}

/**
 * @param {{open: boolean, kind: string|null, pos: number|null, medal: string|null, pending?: boolean}} c
 * @returns {{ready: boolean, award: string, type: string, line: string, tone: "gold"|"silver"|"bronze"|"blue"|"none", template: "award"|"participation"|null}}
 */
export function awardOf(c) {
  if (c.open && c.pending) return { ready: false, award: "", type: "รอยืนยันผล", line: "", tone: "none", template: null };
  if (!c.open || !c.kind) return { ready: false, award: "", type: "รอออกใบประกาศ", line: "", tone: "none", template: null };
  if (c.kind === "placement" && PLACE[c.pos]) {
    return { ready: true, award: PLACE[c.pos], type: `รางวัล${PLACE[c.pos]}`, line: `ได้รับรางวัล ${PLACE[c.pos]}`,
      tone: c.pos === 1 ? "gold" : c.pos === 2 ? "silver" : c.pos === 3 ? "bronze" : "blue", template: "award" };
  }
  if (c.kind === "medal" && MEDAL[c.medal]) {
    return { ready: true, award: MEDAL[c.medal], type: `รางวัล${MEDAL[c.medal]}`, line: `ได้รับรางวัล ${MEDAL[c.medal]}`, tone: c.medal, template: "award" };
  }
  return { ready: true, award: "", type: "เข้าร่วมการแข่งขัน", line: "ได้เข้าร่วมการแข่งขัน", tone: "blue", template: "participation" };
}

/** "ใบประกาศ-ธนวัฒน์-ศรีสุข-GO-KYU-CUP2026" (safe for every OS). */
export function fileName(personName, title, lang = "th") {
  const clean = (s) => String(s ?? "").normalize("NFC").replace(/[\\/:*?"<>|#%{}~&]/g, "").trim().replace(/\s+/g, "-");
  return `${lang === "en" ? "Certificate" : "ใบประกาศ"}-${clean(personName)}-${clean(title)}`.slice(0, 120);
}

/**
 * One A4 page (landscape, or portrait for a tall picture) showing a JPEG edge to edge.
 * @param {Uint8Array} jpeg  @param {number} w  @param {number} h  pixel size of the JPEG
 * @returns {Uint8Array}
 */
export const jpegToPdf = (jpeg, w, h) => jpegsToPdf([{ jpeg, w, h }]);

/** The same, one page per picture (Thai + English in one file for printing). @param {{jpeg: Uint8Array, w: number, h: number}[]} pages @returns {Uint8Array} */
export function jpegsToPdf(pages) {
  const enc = new TextEncoder();
  const parts = []; const offsets = []; let len = 0;
  const push = (b) => { const u = typeof b === "string" ? enc.encode(b) : b; parts.push(u); len += u.length; };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); for (const b of body) push(b); push("\nendobj\n"); };
  obj(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  obj(2, [`<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${pages.length} >>`]);
  pages.forEach(({ jpeg, w, h }, i) => {
    const n = 3 + i * 3, [pw, ph] = h > w ? [595.28, 841.89] : [841.89, 595.28]; // A4 portrait / landscape, points
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj(n, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`]);
    obj(n + 1, [`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream"]);
    obj(n + 2, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
  });
  const size = 3 + pages.length * 3;
  const xref = len;
  push(`xref\n0 ${size}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

// Prize items per place (organiser picks one per place; separate from prize money)
export const PRIZE_ITEMS = [
  { id: "none", label: "ไม่มีของรางวัล", icon: "" },
  { id: "trophy", label: "ถ้วยรางวัล", icon: "🏆" },
  { id: "gold", label: "เหรียญทอง", icon: "🥇" },
  { id: "silver", label: "เหรียญเงิน", icon: "🥈" },
  { id: "bronze", label: "เหรียญทองแดง", icon: "🥉" },
];
/** "🥉 เหรียญทองแดง" · "" for none/unknown. */
export function prizeItemText(id) {
  const it = PRIZE_ITEMS.find((x) => x.id === id);
  return it && it.id !== "none" ? `${it.icon} ${it.label}` : "";
}
