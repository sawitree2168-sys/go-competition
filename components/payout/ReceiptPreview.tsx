"use client";

import { useEffect, useRef, useState } from "react";
import { receiptModel } from "@/lib/payout-receipt.mjs";
import { downloadReceipt, printReceipt, type ReceiptItem } from "./receipt";

const FONT_CSS = `@font-face{font-family:"SarabunDoc";src:url(/fonts/sarabun/Sarabun-Regular.ttf) format("truetype");font-weight:400;font-display:swap}
@font-face{font-family:"SarabunDoc";src:url(/fonts/sarabun/Sarabun-Bold.ttf) format("truetype");font-weight:700;font-display:swap}`;

const lbl = "w-[190px] shrink-0 text-[#5b6f88]";
const blank = <span className="inline-block w-[260px] border-b border-dotted border-[#9fb4d3]">&nbsp;</span>;
const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className="flex gap-2 py-[3px]"><span className={lbl}>{k}</span><span className={`min-w-0 flex-1 ${bold ? "font-bold" : ""}`}>{v || blank}</span></div>
);
const Check = ({ on }: { on: boolean }) => <span className="mr-2 inline-flex h-[15px] w-[15px] items-center justify-center border border-[#14213d] align-[-2px] text-[13px] leading-none">{on ? "✓" : ""}</span>;
const Sig = ({ role, name }: { role: string; name: string }) => (
  <div className="text-center">
    <div className="flex items-end justify-center gap-2"><span>ลงชื่อ</span><span className="inline-block w-[170px] border-b border-dotted border-[#9fb4d3]" /><span>{role}</span></div>
    <div className="mt-2">( {name || <span className="inline-block w-[160px] border-b border-dotted border-[#9fb4d3]">&nbsp;</span>} )</div>
  </div>
);


/** Full-screen preview of the A4 receipt. Built from the same model as the PDF, so number, dates and amounts always match. */
export default function ReceiptPreview({ it, onClose }: { it: ReceiptItem; onClose: () => void }) {
  const m = receiptModel(it);
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    const fit = () => { const w = wrap.current?.clientWidth ?? 794; setScale(Math.min(1, (w - 8) / 794)); };
    fit(); window.addEventListener("resize", fit);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("resize", fit); window.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [onClose]);
  const run = async (how: "pdf" | "print") => {
    setBusy(how); setErr("");
    try { if (how === "pdf") await downloadReceipt(it); else await printReceipt(it); } catch { setErr("สร้าง PDF ไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy("");
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`ตัวอย่างใบรับเงิน ${m.docNo}`} className="fixed inset-0 z-[1000] flex flex-col bg-[#0b1b33]/80">
      <style>{FONT_CSS}</style>
      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 bg-white p-2 shadow sm:flex sm:p-3">
        <p className="col-span-3 font-bold text-[#0b3f86] sm:flex-1">ตัวอย่างใบรับเงิน · <span className="whitespace-nowrap">{m.docNo}</span></p>
        <button type="button" disabled={!!busy} onClick={() => void run("pdf")} className="gt-cta-btn min-h-11 px-4 font-bold disabled:opacity-60">{busy === "pdf" ? "กำลังสร้าง…" : "⬇ ดาวน์โหลด PDF A4"}</button>
        <button type="button" disabled={!!busy} onClick={() => void run("print")} className="gt-outline-btn min-h-11 px-4 font-semibold disabled:opacity-60">{busy === "print" ? "กำลังเปิด…" : "🖨 พิมพ์"}</button>
        <button type="button" onClick={onClose} className="min-h-11 rounded-xl border-2 border-[#bcd1eb] px-4 font-semibold">ปิด</button>
        {err && <p role="alert" className="col-span-3 w-full text-sm font-semibold text-[#a1251b]">{err}</p>}
      </div>
      <div ref={wrap} className="flex-1 overflow-auto p-1 sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div style={{ width: 794 * scale, height: 1123 * scale }} className="mx-auto">
          <div style={{ width: 794, height: 1123, transform: `scale(${scale})`, transformOrigin: "top left", fontFamily: '"SarabunDoc", "Sarabun", sans-serif' }}
            className="relative bg-white text-[16.5px] leading-[1.45] text-[#14213d] shadow-xl">
            <div className="absolute inset-[45px] border-[3px] border-[#0b3f86]"><div className="absolute inset-[3px] border border-[#c9971f]" /></div>
            <div className="absolute inset-x-[76px] top-[66px] bottom-[60px] flex flex-col">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[37px] font-bold leading-tight text-[#0b3f86]">{m.heading}</p>
                  <p className="mt-1 inline-block border-[1.5px] border-[#c9971f] bg-[#fff7df] px-4 text-[17px] font-bold text-[#5c430c]">{m.kindLabel}</p>
                </div>
                <div className="w-[272px] border-2 border-[#0b3f86] bg-[#eef4ff] px-4 py-2">
                  <p className="flex justify-between"><span className="text-[14px] text-[#5b6f88]">เลขที่เอกสาร</span><b className="text-[19px] text-[#0b3f86]">{m.docNo}</b></p>
                  <p className="mt-1 flex justify-between border-t border-[#9fb4d3] pt-1"><span className="text-[14px] text-[#5b6f88]">วันที่รับเงิน</span><b className="text-[17px]">{m.receiveDate || "................"}</b></p>
                  {m.receiveDateShort && <p className="text-right text-[13px] text-[#5b6f88]">({m.receiveDateShort})</p>}
                </div>
              </div>
              <hr className="my-3 border-t-2 border-[#0b3f86]" />
              <Row k="ชื่องาน" v={m.eventTitle} bold />
              <Row k={m.workDateLabel} v={m.workDate} />
              <Row k="ผู้จ่ายเงิน" v={m.payer.name} bold />
              {m.payer.detail && <Row k="ที่อยู่ / ติดต่อผู้จ่าย" v={m.payer.detail} />}
              <hr className="my-1 border-[#9fb4d3]" />
              <Row k="ผู้รับเงิน (ชื่อ–นามสกุล)" v={m.recipient.name} bold />
              <Row k="ที่อยู่" v={m.recipient.address} />
              <Row k="โทรศัพท์" v={m.recipient.phone} />
              {m.guardian && <Row k="ผู้รับเงินแทน" v={`${m.guardian.name} (${m.guardian.relation})`} />}
              <table className="mt-3 w-full border-collapse border-2 border-[#0b3f86]">
                <thead><tr className="bg-[#eef4ff] text-[15px] text-[#0b3f86]"><th className="w-[52px] border-2 border-[#0b3f86] py-1">ลำดับ</th><th className="border-2 border-[#0b3f86] px-3 text-left">รายการ</th><th className="w-[150px] border-2 border-[#0b3f86] px-3 text-right">จำนวนเงิน (บาท)</th></tr></thead>
                <tbody>
                  <tr className="align-top"><td className="border-x-2 border-[#0b3f86] py-2 text-center">1</td>
                    <td className="border-x-2 border-[#0b3f86] px-3 py-2"><b>{m.lineTitle}</b>{m.lineDetail && <p className="text-[15px] text-[#5b6f88]">{m.detailLabel}: {m.lineDetail}</p>}</td>
                    <td className="border-x-2 border-[#0b3f86] px-3 py-2 text-right font-bold">{m.amount}</td></tr>
                  <tr><td colSpan={2} className="border-2 border-[#0b3f86] px-3 py-1 text-right font-bold">รวมเป็นเงิน</td><td className="border-2 border-[#0b3f86] px-3 text-right font-bold">{m.amount}</td></tr>
                  <tr className="bg-[#fff7df] text-[#5c430c]"><td colSpan={3} className="border-2 border-[#c9971f] px-3 py-1"><span className="text-[15px]">จำนวนเงินตัวอักษร</span><b className="float-right">( {m.amountWords} )</b></td></tr>
                </tbody>
              </table>
              <div className="mt-4 flex gap-2"><span className={lbl}>วิธีรับเงิน</span><span><Check on={m.method === "cash"} /><span className={m.method === "cash" ? "font-bold" : ""}>เงินสด</span></span><span className="ml-8"><Check on={m.method === "transfer"} /><span className={m.method === "transfer" ? "font-bold" : ""}>โอนเงินเข้าบัญชี</span></span></div>
              {m.bank && <><Row k="ธนาคาร" v={m.bank.name} /><Row k="ชื่อบัญชี" v={m.bank.accountName} /><Row k="เลขที่บัญชี" v={m.bank.accountNo} bold /></>}
              <p className="mt-4 text-center">{m.statement}</p>
              <div className="mt-auto grid grid-cols-2 gap-4 pb-[52px]">
                <Sig role={m.guardian ? "ผู้รับเงินแทน" : "ผู้รับเงิน"} name={m.receiverSigner} />
                <Sig role="ผู้จ่ายเงิน" name={m.payer.signer} />
              </div>
              <div className="absolute inset-x-0 bottom-0 border-t border-[#c9971f] pt-1 text-center text-[12.5px] leading-snug text-[#5b6f88]"><p>{m.footer}</p><p>{m.docNo} · หน้า 1/1</p></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
