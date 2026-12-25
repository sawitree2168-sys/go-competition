// เกียรติบัตรขอบคุณผู้สนับสนุน (LV.3 ขึ้นไป) — A4 แนวนอน 2000 × 1414 วาดในเครื่องผู้ใช้ ไม่แสดงยอดเงิน
import { H, MUTED, NAVY, W, boardCorner, center, loadFonts, loadImage } from "@/app/athletes/[id]/certificate-draw";
import { saveFile } from "@/lib/save-file";
import { SUPPORTER_LEVELS, badgeSrc } from "@/lib/supporters.mjs";

export async function saveSupporterCertificate(name: string, level: number) {
  const l = SUPPORTER_LEVELS[level - 1];
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const [badge] = await Promise.all([loadImage(badgeSrc(level)), loadFonts()]);
  ctx.textBaseline = "alphabetic";
  const bg = ctx.createLinearGradient(0, 0, W, H); bg.addColorStop(0, "#ffffff"); bg.addColorStop(1, "#fdf7e8");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#0b2a6b"; ctx.lineWidth = 16; ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.strokeStyle = "#e3b23c"; ctx.lineWidth = 6; ctx.strokeRect(74, 74, W - 148, H - 148);
  boardCorner(ctx, 98, 98, 1, 1);
  const k = Math.min(400 / badge.naturalWidth, 400 / badge.naturalHeight), w = badge.naturalWidth * k, h = badge.naturalHeight * k;
  ctx.drawImage(badge, (W - w) / 2, 120 + (400 - h) / 2, w, h);
  center(ctx, "เกียรติบัตรขอบคุณ", 645, 600, 100, NAVY);
  center(ctx, "มอบไว้เพื่อขอบคุณ", 730, 400, 44, MUTED);
  center(ctx, name, 865, 600, 104, NAVY, 1500);
  ctx.strokeStyle = "#e3b23c"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W / 2 - 520, 905); ctx.lineTo(W / 2 + 520, 905); ctx.stroke();
  center(ctx, `ผู้สนับสนุนเว็บไซต์ ระดับ LV.${l.n} ${l.name}`, 985, 600, 52, NAVY, 1500);
  center(ctx, l.th, 1050, 500, 44, MUTED);
  center(ctx, "ขอบคุณที่ร่วมดูแลพื้นที่ของคนรักหมากล้อมไปด้วยกัน", 1140, 400, 44, NAVY, 1500);
  center(ctx, `GO TOURNAMENT · ${new Date().toLocaleDateString("th-TH", { dateStyle: "long", timeZone: "Asia/Bangkok" })}`, 1250, 500, 36, MUTED);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
  if (!blob) throw new Error("สร้างเกียรติบัตรไม่สำเร็จ กรุณาลองใหม่");
  saveFile(blob, `GO-TOURNAMENT-supporter-LV${l.n}.png`);
}
