// ใบประกาศกรรมการ / สต๊าฟ (A4 แนวนอน 2000 × 1414) — ใช้รูปที่ผู้จัดอัปโหลดของงานนั้น (ระบบเติมชื่อ) หรือแบบมาตรฐานของเว็บ
import { fileName, jpegToPdf } from "@/lib/certificate.mjs";
import { thaiDate } from "@/lib/division-display";
import { saveFile } from "@/lib/save-file";
import { track } from "@/lib/track";
import { BLUE, H, MUTED, NAVY, W, boardCorner, center, fit, loadFonts, loadImage, stone } from "./certificate-draw";

export type CrewKind = "referee" | "staff";
/** y เป็นสัดส่วนของความสูงหน้า · role = พิมพ์บรรทัดหน้าที่ใต้ชื่อด้วย */
export type CrewTemplate = { bg: string; name_y: number; role_y: number; size: number; color: string; role: boolean };
export type CrewCert = {
  tournament_id: string; title: string; event_date: string | null; venue: string | null; organizer: string | null;
  kind: CrewKind; duty: string | null; name: string; signers: { name: string; title: string }[]; template: CrewTemplate | null; number: string | null;
};
export const CREW_DEFAULT: Omit<CrewTemplate, "bg"> = { name_y: 0.45, role_y: 0.53, size: 104, color: "#0b2a5b", role: false };

export const crewRoleLine = (c: Pick<CrewCert, "kind" | "duty">) =>
  c.kind === "referee" ? "กรรมการตัดสิน" : `สต๊าฟ (ทีมงานจัดการแข่งขัน)${c.duty ? ` · ${c.duty}` : ""}`;
export const crewKindLabel = (k: CrewKind) => (k === "referee" ? "ใบประกาศกรรมการ" : "ใบประกาศสต๊าฟ");

const GOLD = "#b8860b", GOLD_SOFT = "#f3dc9c";

async function drawOnTemplate(canvas: HTMLCanvasElement, c: CrewCert, t: CrewTemplate, scale: number) {
  const img = await loadImage(t.bg);
  const portrait = img.naturalHeight > img.naturalWidth;
  const PW = portrait ? H : W, PH = portrait ? W : H;
  canvas.width = Math.round(PW * scale); canvas.height = Math.round(PH * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, PW, PH);
  const k = Math.max(PW / img.naturalWidth, PH / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
  ctx.drawImage(img, (PW - iw) / 2, (PH - ih) / 2, iw, ih);
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
  const max = PW * 0.8;
  fit(ctx, c.name, 600, t.size, max); ctx.fillStyle = t.color; ctx.fillText(c.name, PW / 2, t.name_y * PH);
  if (t.role) { fit(ctx, crewRoleLine(c), 500, Math.round(t.size * 0.55), max); ctx.fillStyle = t.color; ctx.fillText(crewRoleLine(c), PW / 2, t.role_y * PH); }
}

/** แบบมาตรฐาน: กรรมการกรอบน้ำเงิน · สต๊าฟกรอบทอง */
function drawDefault(canvas: HTMLCanvasElement, c: CrewCert, verifyHost: string, scale: number) {
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = "alphabetic";
  const staff = c.kind === "staff", accent = staff ? GOLD : BLUE;
  const bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#ffffff"); bg.addColorStop(1, staff ? "#fdf7e8" : "#f1f6fe");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accent; ctx.lineWidth = 14; ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.strokeStyle = staff ? GOLD_SOFT : "#8fb3ea"; ctx.lineWidth = 3; ctx.strokeRect(72, 72, W - 144, H - 144);
  boardCorner(ctx, 96, 96, 1, 1);
  ctx.save(); ctx.globalAlpha = 0.5; boardCorner(ctx, W - 96, 96, -1, 1); ctx.restore();

  stone(ctx, W / 2 - 22, 168, 30, true); stone(ctx, W / 2 + 22, 168, 30, false);
  center(ctx, "GO TOURNAMENT", 238, 600, 34, NAVY);
  center(ctx, "เกียรติบัตร", 380, 600, 128, NAVY);
  center(ctx, "ขอมอบเกียรติบัตรฉบับนี้ไว้เพื่อแสดงว่า", 470, 400, 46, MUTED);
  center(ctx, c.name, 610, 600, 112, NAVY, 1400);
  ctx.strokeStyle = staff ? GOLD_SOFT : "#c8d6ee"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2 - 520, 650); ctx.lineTo(W / 2 + 520, 650); ctx.stroke();

  // ribbon with the role
  const role = staff ? "สต๊าฟ (ทีมงานจัดการแข่งขัน)" : "กรรมการตัดสิน";
  center(ctx, "ได้ปฏิบัติหน้าที่", 745, 500, 52, NAVY);
  fit(ctx, role, 600, 64, 1100); const rw = Math.min(1200, ctx.measureText(role).width + 120);
  ctx.fillStyle = staff ? "#fff3d1" : "#e8f0fd"; ctx.strokeStyle = accent; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(W / 2 - rw / 2, 770, rw, 96, 48); ctx.fill(); ctx.stroke();
  ctx.fillStyle = staff ? "#7a540c" : NAVY; ctx.textAlign = "center"; ctx.fillText(role, W / 2, 840);
  let y = 925;
  if (staff && c.duty) { center(ctx, `หน้าที่ ${c.duty}`, y, 500, 44, NAVY, 1400); y += 60; }
  center(ctx, `ในการแข่งขัน ${c.title}`, y, 400, 46, NAVY, 1500);
  const when = [c.event_date ? `เมื่อวันที่ ${thaiDate(c.event_date)}` : "", c.venue ? `ณ ${c.venue}` : ""].filter(Boolean).join(" ");
  if (when) center(ctx, when, y + 62, 400, 38, MUTED, 1500);
  center(ctx, "ขอขอบคุณที่ร่วมเป็นส่วนหนึ่งของการแข่งขันครั้งนี้", y + 122, 400, 36, MUTED, 1500);

  const signers = c.signers.length ? c.signers : [{ name: c.organizer ?? "", title: "ผู้จัดการแข่งขัน" }];
  const xs = signers.length === 1 ? [W / 2] : [W / 2 - 560, W / 2 + 560];
  signers.slice(0, 2).forEach((s, i) => {
    const x = xs[i];
    ctx.strokeStyle = NAVY; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 220, 1200); ctx.lineTo(x + 220, 1200); ctx.stroke();
    ctx.textAlign = "center";
    if (s.name) { fit(ctx, `(${s.name})`, 500, 36, 460); ctx.fillStyle = NAVY; ctx.fillText(`(${s.name})`, x, 1248); }
    if (s.title) { fit(ctx, s.title, 400, 32, 460); ctx.fillStyle = MUTED; ctx.fillText(s.title, x, s.name ? 1292 : 1248); }
  });
  ctx.font = `400 26px Prompt, sans-serif`; ctx.fillStyle = MUTED;
  ctx.textAlign = "left"; if (c.number) ctx.fillText(`เลขที่ ${c.number}`, 110, H - 96);
  ctx.textAlign = "right"; ctx.fillText(`ตรวจสอบได้ที่ ${verifyHost}`, W - 110, H - 96);
}

export async function drawCrewCertificate(canvas: HTMLCanvasElement, c: CrewCert, verifyHost: string, scale = 1) {
  await loadFonts();
  if (c.template?.bg) {
    try { return await drawOnTemplate(canvas, c, c.template, scale); } catch { /* picture unavailable → built-in design */ }
  }
  drawDefault(canvas, c, verifyHost, scale);
}

const toBlob = (canvas: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error("canvas"))), type, q));

export async function downloadCrewCertificate(c: CrewCert, verifyHost: string, kind: "pdf" | "png", athleteId: string | null = null) {
  const canvas = document.createElement("canvas");
  await drawCrewCertificate(canvas, c, verifyHost, 1);
  const name = `${fileName(c.name, c.title)} ${c.kind === "referee" ? "กรรมการ" : "สต๊าฟ"}`;
  track("cert_download", { tournament: c.tournament_id, athlete: athleteId, detail: { grp: c.kind, format: kind } });
  if (kind === "png") return saveFile(await toBlob(canvas, "image/png"), `${name}.png`);
  const jpeg = new Uint8Array(await (await toBlob(canvas, "image/jpeg", 0.92)).arrayBuffer());
  saveFile(new Blob([jpegToPdf(jpeg, canvas.width, canvas.height) as BlobPart], { type: "application/pdf" }), `${name}.pdf`);
}
