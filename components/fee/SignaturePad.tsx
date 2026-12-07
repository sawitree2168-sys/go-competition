"use client";

// ช่องเซ็นชื่อด้วยนิ้ว/ปากกา/เมาส์ (ใช้บนมือถือได้) → PNG พื้นใส ตัดขอบว่างออกให้อัตโนมัติ
import { useEffect, useRef, useState } from "react";

export default function SignaturePad({ onSave, onCancel, busy }: { onSave: (png: string) => void; onCancel: () => void; busy?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current!; const ratio = Math.max(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
    const ctx = c.getContext("2d")!; ctx.scale(ratio, ratio);
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#14287a"; ctx.lineWidth = 2.6;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [onCancel]);

  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => { e.preventDefault(); ref.current!.setPointerCapture(e.pointerId); drawing.current = true; last.current = pos(e); dot(last.current); };
  const dot = (p: { x: number; y: number }) => { const ctx = ref.current!.getContext("2d")!; ctx.beginPath(); ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = "#14287a"; ctx.fill(); setEmpty(false); };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    const p = pos(e), ctx = ref.current!.getContext("2d")!;
    ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last.current = p; setEmpty(false);
  };
  const up = () => { drawing.current = false; last.current = null; };
  const clear = () => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setEmpty(true); };

  /** trim transparent margins so the signature sits nicely on the receipt */
  const save = () => {
    const c = ref.current!, ctx = c.getContext("2d")!, { width: W, height: H } = c;
    const px = ctx.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) return;
    const pad = 12, w = Math.min(W, x1 - x0 + pad * 2), h = Math.min(H, y1 - y0 + pad * 2);
    const out = document.createElement("canvas"); out.width = w; out.height = h;
    out.getContext("2d")!.drawImage(c, Math.max(0, x0 - pad), Math.max(0, y0 - pad), w, h, 0, 0, w, h);
    // keep it light: scale down very large signatures
    const k = Math.min(1, 900 / w), fin = document.createElement("canvas"); fin.width = Math.round(w * k); fin.height = Math.round(h * k);
    fin.getContext("2d")!.drawImage(out, 0, 0, fin.width, fin.height);
    onSave(fin.toDataURL("image/png"));
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="เซ็นชื่อผู้รับเงิน" className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#0b1b33]/80 p-3">
      <div className="w-full max-w-2xl space-y-3 rounded-2xl bg-white p-4 shadow-2xl">
        <p className="text-lg font-bold text-[#0b3f86]">✍️ เซ็นชื่อผู้รับเงิน</p>
        <p className="text-sm text-[#5b6f88]">ใช้นิ้วหรือปากกาเซ็นในกรอบด้านล่าง (หมุนมือถือเป็นแนวนอนจะเซ็นง่ายขึ้น)</p>
        <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
          className="block h-52 w-full touch-none rounded-xl border-2 border-dashed border-[#0b3f86] bg-[repeating-linear-gradient(transparent,transparent_206px,#c6d3e6_206px,#c6d3e6_208px)] sm:h-60" />
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={clear} className="min-h-12 rounded-xl border-2 border-[#c6d3e6] font-semibold">ล้าง</button>
          <button type="button" onClick={onCancel} className="min-h-12 rounded-xl border-2 border-[#c6d3e6] font-semibold">ยกเลิก</button>
          <button type="button" disabled={empty || busy} onClick={save} className="min-h-12 rounded-xl bg-green-700 font-bold text-white disabled:opacity-50">{busy ? "กำลังบันทึก…" : "✓ ใช้ลายเซ็นนี้"}</button>
        </div>
      </div>
    </div>
  );
}
