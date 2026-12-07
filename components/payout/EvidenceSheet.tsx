"use client";
/* eslint-disable @next/next/no-img-element -- private local pictures (object URLs) */

// หลักฐานการจ่ายเงิน: รวมสำเนาบัตร + สลิป + ใบรับเงินที่ลงนาม เป็น PDF A4 ที่พอดีหน้า
// ครอป/หมุนรูปก่อนรวมได้ (เช่น ตัดผ้าปูโต๊ะรอบสำเนาบัตรที่ถ่ายจากมือถือ) · การครอปทำในเครื่องนี้เท่านั้น ไฟล์ต้นฉบับในระบบไม่ถูกแก้
import { useCallback, useEffect, useRef, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { BUCKET } from "@/lib/payout-docs.mjs";
import { FULL_CROP, buildEvidencePdf, buildIdCopyPdf, buildSignedReceiptPdf, clampCrop, cropPixels, evidenceFileName, evidenceHeading, idCopyFileName, signedReceiptFileName } from "@/lib/payout-evidence.mjs";
import { saveFile } from "@/lib/save-file";
import { loadFonts } from "./receipt";
import type { PayoutItem } from "./bits";

type Crop = { x: number; y: number; w: number; h: number };
type Pic = { url: string; w: number; h: number };
type Slot = { key: "idCopy" | "slip" | "receipt"; label: string; pics: Pic[]; on: boolean; rot: number; crop: Crop; page: number };

const WORKER = "/vendor/pdfjs-5.7.284/pdf.worker.min.mjs";
const MAX_SIDE = 2200;

const loadImg = (url: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });

async function blobToPics(blob: Blob, isPdf: boolean): Promise<Pic[]> {
  if (!isPdf) {
    const url = URL.createObjectURL(blob);
    const img = await loadImg(url);
    return [{ url, w: img.naturalWidth, h: img.naturalHeight }];
  }
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  try {
    const out: Pic[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, 4); p++) {
      const page = await doc.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1800 / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      const b = await new Promise<Blob>((ok, bad) => canvas.toBlob((x) => (x ? ok(x) : bad(new Error("canvas"))), "image/jpeg", 0.92));
      out.push({ url: URL.createObjectURL(b), w: canvas.width, h: canvas.height });
    }
    return out;
  } finally { void doc.destroy(); }
}

/** Rotate + crop on a canvas → JPEG data URL (long side ≤ 2200 px so the PDF stays small but sharp). */
async function render(pic: Pic, rot: number, crop: Crop, maxSide = MAX_SIDE) {
  const img = await loadImg(pic.url);
  const p = cropPixels(img.naturalWidth, img.naturalHeight, rot, crop);
  const full = document.createElement("canvas");
  full.width = p.rotW; full.height = p.rotH;
  const f = full.getContext("2d")!;
  f.fillStyle = "#fff"; f.fillRect(0, 0, p.rotW, p.rotH);
  f.translate(p.rotW / 2, p.rotH / 2); f.rotate((rot * Math.PI) / 180);
  f.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const s = Math.min(1, maxSide / Math.max(p.sw, p.sh));
  const out = document.createElement("canvas");
  out.width = Math.round(p.sw * s); out.height = Math.round(p.sh * s);
  out.getContext("2d")!.drawImage(full, p.sx, p.sy, p.sw, p.sh, 0, 0, out.width, out.height);
  return { data: out.toDataURL("image/jpeg", 0.88), w: out.width, h: out.height };
}

/** only="idCopy" | "receipt": ไฟล์ที่ผู้รับส่งมาอย่างเดียว → PDF A4 (startCrop = เปิดหน้าครอปทันที) */
export default function EvidenceSheet({ it, onClose, only, startCrop }: { it: PayoutItem; onClose: () => void; only?: "idCopy" | "receipt"; startCrop?: boolean }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    const db = staffDb()!;
    const get = async (key: Slot["key"], label: string, path: string | null, bucket = BUCKET): Promise<Slot | null> => {
      if (!path) return null;
      const { data } = await db.storage.from(bucket).download(path);
      if (!data) return null;
      const pics = await blobToPics(data, path.toLowerCase().endsWith(".pdf"));
      urls.push(...pics.map((p) => p.url));
      return { key, label, pics, on: true, rot: 0, crop: FULL_CROP, page: 0 };
    };
    const jobs = only === "idCopy" ? [get("idCopy", "สำเนาบัตรประชาชน", it.id_copy_path)]
      : only === "receipt" ? [get("receipt", "ใบรับเงินที่ลงนาม", it.signed_receipt_path)]
      : [get("idCopy", "สำเนาบัตรประชาชน", it.id_copy_path), get("slip", "สลิปการโอน / ใบเสร็จ", it.transfer_proof_path, it.transfer_proof_bucket), get("receipt", "ใบรับเงินที่ลงนาม", it.signed_receipt_path)];
    Promise.all(jobs)
      .then((list) => { if (!live) return; const got = list.filter((x): x is Slot => !!x); setSlots(got); if (startCrop && got.length) setEdit(0); })
      .catch(() => { if (live) { setSlots([]); setErr("เปิดไฟล์แนบไม่สำเร็จ (ไม่มีสิทธิ์หรือไฟล์หาย)"); } });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { live = false; window.removeEventListener("keydown", esc); document.body.style.overflow = prev; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [it, onClose, only, startCrop]);

  const patch = (k: number, p: Partial<Slot>) => setSlots((s) => s && s.map((x, i) => (i === k ? { ...x, ...p } : x)));

  const build = async () => {
    const [{ jsPDF }, f] = await Promise.all([import("jspdf"), loadFonts()]);
    if (only === "idCopy") {
      const s = slots?.find((x) => x.key === "idCopy");
      if (!s) throw new Error("no_image");
      return buildIdCopyPdf({ jsPDF, ...f }, it, await render(s.pics[0], s.rot, s.crop)).output("blob") as Blob;
    }
    if (only === "receipt") {
      const s = slots?.find((x) => x.key === "receipt");
      if (!s) throw new Error("no_image");
      // crop/rotate applies to page 1 (a phone photo); further PDF pages go in as they are
      return buildSignedReceiptPdf({ jsPDF, ...f }, it, await Promise.all(s.pics.map((p, i) => (i === 0 ? render(p, s.rot, s.crop) : render(p, 0, FULL_CROP))))).output("blob") as Blob;
    }
    const one = async (key: Slot["key"]) => { const s = slots?.find((x) => x.key === key && x.on); return s ? render(s.pics[0], s.rot, s.crop) : null; };
    const rs = slots?.find((x) => x.key === "receipt" && x.on);
    // signed receipt: crop/rotate applies to page 1 (a phone photo); further PDF pages go in as they are
    const receipt = rs ? await Promise.all(rs.pics.map((p, i) => (i === 0 ? render(p, rs.rot, rs.crop) : render(p, 0, FULL_CROP)))) : [];
    return buildEvidencePdf({ jsPDF, ...f }, it, { idCopy: await one("idCopy"), slip: await one("slip"), receipt }).output("blob") as Blob;
  };
  const heading = only === "idCopy" ? "สำเนาบัตรประชาชน (PDF)" : only === "receipt" ? "ใบรับเงินที่ลงนามแล้ว (PDF)" : evidenceHeading(it.kind);
  const run = async (how: "pdf" | "print") => {
    setBusy(how); setErr("");
    const win = how === "print" ? window.open("", "_blank") : null;
    try {
      const blob = await build();
      if (how === "pdf") saveFile(blob, only === "idCopy" ? idCopyFileName(it) : only === "receipt" ? signedReceiptFileName(it) : evidenceFileName(it));
      else { const url = URL.createObjectURL(blob); if (win) win.location.href = url; else location.href = url; setTimeout(() => URL.revokeObjectURL(url), 10 * 60000); }
    } catch { win?.close(); setErr("สร้าง PDF ไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy("");
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={heading} className="fixed inset-0 z-[1000] flex flex-col bg-[#0b1b33]/80">
      <div className="space-y-2 bg-white p-3 shadow">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 font-bold text-[#0b3f86]">{heading} · <span className="whitespace-nowrap">{it.doc_no}</span> · {it.id_name || it.recipient_label}</p>
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border-2 border-[#bcd1eb] px-4 font-semibold">ปิด</button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" disabled={!!busy || !slots || (!!only && slots.length === 0)} onClick={() => void run("pdf")} className="gt-cta-btn min-h-12 px-5 font-bold disabled:opacity-60">{busy === "pdf" ? "กำลังสร้าง…" : "⬇ บันทึกเป็น PDF (A4)"}</button>
          <button type="button" disabled={!!busy || !slots || (!!only && slots.length === 0)} onClick={() => void run("print")} className="gt-outline-btn min-h-12 px-5 font-bold disabled:opacity-60">{busy === "print" ? "กำลังเปิด…" : "🖨 พิมพ์"}</button>
        </div>
        {only ? <p className="text-xs text-[var(--gt-muted)]">{only === "idCopy" ? "สำเนาบัตรเต็มหน้า A4 หน้าเดียว" : "ใบรับเงินที่ผู้รับลงนามและส่งมา เต็มหน้า A4 (หลายหน้าได้)"} · กด ✂ ครอป เพื่อตัดส่วนที่ไม่ต้องการ หรือ ⟳ หมุน · ไฟล์ต้นฉบับในระบบไม่ถูกแก้</p>
          : <p className="text-xs text-[var(--gt-muted)]">หน้า 1: ข้อมูลการจ่าย + สำเนาบัตร + สลิป · หน้าถัดไป: ใบรับเงินที่ลงนาม เต็มหน้า · ทุกรูปย่อให้พอดี A4 ไม่ตกขอบ · ครอปแล้วไม่แก้ไฟล์ต้นฉบับในระบบ</p>}
        {err && <p role="alert" className="text-sm font-semibold text-[#a1251b]">{err}</p>}
      </div>
      <div className="flex-1 overflow-auto p-3" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {!slots ? <p className="py-16 text-center font-semibold text-white">กำลังโหลดไฟล์แนบ…</p>
          : slots.length === 0 ? <p className="mx-auto max-w-md rounded-2xl bg-white p-5 text-center">ยังไม่มีไฟล์แนบ (สำเนาบัตร / สลิป / ใบรับเงินที่ลงนาม) · PDF จะมีหน้าสรุปข้อมูลการจ่ายหน้าเดียว</p>
          : <div className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {slots.map((s, k) => (
              <div key={s.key} className={`space-y-2 rounded-2xl border-2 bg-white p-3 ${s.on ? "border-[#0b3f86]" : "border-[#c6d3e6] opacity-70"}`}>
                <label className="flex min-h-10 cursor-pointer items-center gap-2 font-bold">
                  <input type="checkbox" className={`h-5 w-5 ${only ? "hidden" : ""}`} checked={s.on} onChange={(e) => patch(k, { on: e.target.checked })} />{s.label}{s.pics.length > 1 ? ` (${s.pics.length} หน้า)` : ""}
                </label>
                <Thumb pic={s.pics[0]} rot={s.rot} crop={s.crop} />
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => setEdit(k)} className="min-h-11 rounded-xl bg-[#0b3f86] px-2 font-semibold text-white">✂ ครอป</button>
                  <button type="button" onClick={() => patch(k, { rot: (s.rot + 90) % 360, crop: FULL_CROP })} className="gt-outline-btn min-h-11 px-2 font-semibold">⟳ หมุน</button>
                  <button type="button" onClick={() => patch(k, { rot: 0, crop: FULL_CROP })} className="gt-outline-btn min-h-11 px-2 text-sm">ทั้งรูป</button>
                </div>
              </div>
            ))}
          </div>}
      </div>
      {edit !== null && slots?.[edit] && (
        <CropEditor slot={slots[edit]} onCancel={() => setEdit(null)} onDone={(crop, rot) => { patch(edit, { crop, rot }); setEdit(null); }} />
      )}
    </div>
  );
}

/** Small preview of the picture exactly as it will go into the PDF (rotated + cropped). */
function Thumb({ pic, rot, crop }: { pic: Pic; rot: number; crop: Crop }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let live = true; void render(pic, rot, crop, 700).then((r) => { if (live) setSrc(r.data); }); return () => { live = false; }; }, [pic, rot, crop]);
  return <div className="flex h-56 items-center justify-center rounded-xl border-2 border-[#bcd1eb] bg-[#f4f8ff] p-1">{src ? <img src={src} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-sm text-[var(--gt-muted)]">กำลังเตรียมรูป…</span>}</div>;
}

type Drag = { mode: "move" | "nw" | "ne" | "sw" | "se" | "new"; x0: number; y0: number; c0: Crop };

/** Full-screen crop: drag the corners (or draw a new box) over the rotated picture. */
function CropEditor({ slot, onCancel, onDone }: { slot: Slot; onCancel: () => void; onDone: (c: Crop, rot: number) => void }) {
  const [rot, setRot] = useState(slot.rot);
  const [crop, setCrop] = useState<Crop>(slot.crop);
  const [loaded, setSrc] = useState<{ data: string; w: number; h: number; rot: number } | null>(null);
  const src = loaded && loaded.rot === rot ? loaded : null;
  const box = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = area.current; if (!el) return;
    const ro = new ResizeObserver(() => setRoom({ w: el.clientWidth - 48, h: el.clientHeight - 48 }));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const drag = useRef<Drag | null>(null);
  useEffect(() => { let live = true; void render(slot.pics[0], rot, FULL_CROP, 1400).then((r) => { if (live) setSrc({ ...r, rot }); }); return () => { live = false; }; }, [slot.pics, rot]);

  const pos = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const down = (mode: Drag["mode"], e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    box.current?.setPointerCapture(e.pointerId);
    const p = pos(e);
    drag.current = { mode, x0: p.x, y0: p.y, c0: mode === "new" ? { x: p.x, y: p.y, w: 0, h: 0 } : crop };
  };
  const move = useCallback((e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const p = pos(e), dx = p.x - d.x0, dy = p.y - d.y0, c = d.c0;
    const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
    let n: Crop;
    if (d.mode === "move") n = { ...c, x: Math.min(Math.max(c.x + dx, 0), 1 - c.w), y: Math.min(Math.max(c.y + dy, 0), 1 - c.h) };
    else if (d.mode === "new") { const x1 = clamp01(p.x), y1 = clamp01(p.y); n = { x: Math.min(c.x, x1), y: Math.min(c.y, y1), w: Math.abs(x1 - c.x), h: Math.abs(y1 - c.y) }; }
    else {
      let l = c.x, t = c.y, r = c.x + c.w, b = c.y + c.h;
      if (d.mode.includes("w")) l = clamp01(l + dx); else r = clamp01(r + dx);
      if (d.mode.includes("n")) t = clamp01(t + dy); else b = clamp01(b + dy);
      n = { x: Math.min(l, r), y: Math.min(t, b), w: Math.abs(r - l), h: Math.abs(b - t) };
    }
    setCrop(n);
  }, []);
  const up = () => { if (drag.current) { drag.current = null; setCrop((c) => clampCrop(c)); } };

  const handle = (m: "nw" | "ne" | "sw" | "se") => (
    <span onPointerDown={(e) => down(m, e)} style={{ left: m.includes("w") ? 0 : "100%", top: m.includes("n") ? 0 : "100%", touchAction: "none" }}
      className="absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#c9971f] shadow-lg" aria-hidden="true" />
  );

  return (
    <div className="fixed inset-0 z-[1010] flex flex-col bg-[#0b1b33]">
      <div className="flex flex-wrap items-center gap-2 bg-white p-3">
        <p className="min-w-0 flex-1 font-bold">✂ ครอป · {slot.label}</p>
        <button type="button" onClick={() => { setRot((r) => (r + 90) % 360); setCrop(FULL_CROP); }} className="gt-outline-btn min-h-11 px-4 font-semibold">⟳ หมุน</button>
        <button type="button" onClick={() => setCrop(FULL_CROP)} className="gt-outline-btn min-h-11 px-4">ทั้งรูป</button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border-2 border-[#bcd1eb] px-4">ยกเลิก</button>
        <button type="button" onClick={() => onDone(clampCrop(crop), rot)} className="gt-cta-btn min-h-11 px-5 font-bold">✓ ใช้กรอบนี้</button>
      </div>
      <p className="bg-[#fff6d8] px-3 py-2 text-sm font-semibold text-[#7a540c]">ลากจุดสีทองที่มุมให้พอดีขอบกระดาษ · ลากกลางกรอบเพื่อเลื่อน · ลากบนพื้นที่นอกกรอบเพื่อวาดกรอบใหม่</p>
      <div ref={area} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-6">
        {!src || room.w <= 0 ? <p className="text-white">กำลังเตรียมรูป…</p> : (
          <div ref={box} onPointerDown={(e) => down("new", e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            className="relative select-none" style={{ touchAction: "none", ...(() => { const s = Math.min(room.w / src.w, room.h / src.h); return { width: src.w * s, height: src.h * s }; })() }}>
            <img src={src.data} alt="" draggable={false} className="pointer-events-none block h-full w-full" />
            <div onPointerDown={(e) => down("move", e)} className="absolute cursor-move border-2 border-white" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%`, boxShadow: "0 0 0 9999px rgba(11,27,51,.6)", touchAction: "none" }}>
              {handle("nw")}{handle("ne")}{handle("sw")}{handle("se")}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
