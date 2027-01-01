"use client";
/* eslint-disable @next/next/no-img-element -- signature is a data URL */

import { useEffect, useRef, useState } from "react";
import ShareSave from "@/app/institution/_ui/ShareSave";
import { divisionLabel } from "@/lib/division-display";
import { staffDb } from "@/app/organizer/_lib/staff";
import { downloadFeeReceipt, openFeeReceipt, type FeeReceipt } from "@/components/fee/feeReceipt";
import { ISSUED_TO, feePeople } from "@/lib/fee-receipt.mjs";
import { thaiLongDate } from "@/lib/payout-receipt.mjs";
import { formatBaht } from "@/lib/payout-docs.mjs";

export default function ReceiptView({ code }: { code: string }) {
  const [r, setR] = useState<FeeReceipt | null | undefined>(undefined);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!/^[0-9a-f]{24}$/.test(code)) { queueMicrotask(() => setR(null)); return; }
    staffDb()?.rpc("gt_fee_receipt_public_v1", { p_code: code }).then(({ data, error }) => setR(error || !data ? null : (data as FeeReceipt)));
  }, [code]);
  const run = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(""); try { await fn(); } catch { setErr("สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่"); } setBusy(""); };

  if (r === undefined) return <p className="py-16 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (!r) return <p className="mx-auto mt-6 max-w-md rounded-2xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-5 text-center font-semibold text-[#7d1d15]">ไม่พบใบเสร็จนี้ · ตรวจลิงก์อีกครั้ง หรือติดต่อผู้จัดการแข่งขัน</p>;
  const people = feePeople(r), paid = !r.cancelled_at;
  const name = `ใบเสร็จรับเงิน ${r.receipt_no}`;
  return (
    <div className="mx-auto max-w-2xl space-y-4 py-4">
      <section className="overflow-hidden rounded-[22px] border-2 border-[#0a2f6e] bg-white text-[#0b1f45] shadow-[0_6px_20px_rgba(10,36,86,0.14)]">
        <div ref={sheet} className="bg-white">
          <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-[#0a2f6e] px-5 py-5 text-white">
            <span aria-hidden="true" className="relative h-11 w-14 shrink-0"><i className="absolute left-0 top-0 h-9 w-9 rounded-full border border-[#8fa8d8] bg-[#0c0e14]" /><i className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-white" /></span>
            <div className="min-w-0 flex-1"><h2 className="text-2xl font-bold">ใบเสร็จรับเงิน</h2><p className="text-[#ffe09a]">ค่าสมัครแข่งขันหมากล้อม</p></div>
            <p className="w-full sm:w-auto sm:text-right"><span className="text-sm text-[#c7d6f2]">เลขที่</span> <b className="gt-num whitespace-nowrap text-lg sm:block">{r.receipt_no}</b></p>
          </header>
          <div className="h-1.5 bg-[#d5a42c]" />
          {r.cancelled_at && <p role="alert" className="m-4 rounded-xl bg-[#fff1f1] p-3 font-bold text-[#a1251b]">ใบเสร็จนี้ถูกยกเลิกแล้ว{r.cancel_reason ? ` · ${r.cancel_reason}` : ""}</p>}
          <div className="space-y-4 p-5">
            <div><p className="text-sm text-[#4c6283]">ได้รับเงินจาก</p>
              <p className="text-2xl font-bold leading-snug">{r.payer_name}</p>
              {r.issued_to !== "other" && <p className="text-sm text-[#4c6283]">{ISSUED_TO[r.issued_to as keyof typeof ISSUED_TO]}</p>}
              {r.paid_by && <p>ชำระโดย {r.paid_by}</p>}
            </div>
            <div className="rounded-2xl bg-[#eef4ff] p-4">
              <p className="text-lg font-bold leading-snug text-[#0b3b86]">{r.event_title}</p>
              <p>{r.event_date ? `แข่ง ${thaiLongDate(r.event_date)}` : ""}{r.venue && <span className="block">{r.venue}</span>}</p>
            </div>
            <div>
              <p className="flex justify-between gap-3 border-b-2 border-[#0a2f6e] pb-1.5 font-bold"><span>รายการ</span><span>บาท</span></p>
              <ul className="divide-y divide-[#d5e2f6]">
                {r.lines.map((l, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 py-2.5">
                    <span className="min-w-0"><b className="block text-lg leading-snug">{divisionLabel(l.division)}</b>{(people > 1 || l.name.trim() !== r.payer_name.trim()) && <span className="text-[#4c6283]">{l.name}</span>}</span>
                    <span className="gt-num shrink-0 text-lg font-semibold">{formatBaht(l.amount)}</span>
                  </li>
                ))}
                {r.extras.map((x, i) => <li key={`x${i}`} className="flex items-baseline justify-between gap-3 py-2.5"><span>{x.label}</span><span className="gt-num shrink-0 text-lg font-semibold">{formatBaht(x.amount)}</span></li>)}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#d5a42c] bg-[#fff8e3] px-3 py-3">
                {paid ? <span className="rounded-xl border-2 border-[#126b2c] whitespace-nowrap bg-white px-2 py-1 font-bold text-[#126b2c]">✓ ชำระเงินแล้ว</span> : <span className="font-bold">รวมเป็นเงิน</span>}
                <p className="ml-auto text-right"><b className="gt-num text-3xl text-[#0b3b86]">{formatBaht(r.total)}</b> <b>บาท</b></p>
              </div>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
              <dt className="text-[#4c6283]">ผู้รับเงิน</dt><dd className="text-right font-semibold">{r.receiver_org}</dd>
              {r.paid_on && <><dt className="text-[#4c6283]">วันที่ชำระ</dt><dd className="text-right font-semibold">{thaiLongDate(r.paid_on)}</dd></>}
              <dt className="text-[#4c6283]">วันที่ออกใบเสร็จ</dt><dd className="text-right font-semibold">{thaiLongDate(r.issue_date)}</dd>
            </dl>
            {r.signature_data && (
              <div className="ml-auto w-56 text-center">
                <img src={r.signature_data} alt="ลายเซ็นผู้รับเงิน" className="mx-auto h-16 w-auto max-w-full object-contain" />
                <p className="border-t border-[#4c6283] pt-1">{r.receiver_name}</p><p className="text-sm text-[#4c6283]">ผู้รับเงิน</p>
              </div>
            )}
            <p className="border-t border-dashed border-[#9fb4d3] pt-3 text-center text-sm text-[#4c6283]">ออกโดยผู้จัดการแข่งขันผ่านระบบ GO TOURNAMENT</p>
          </div>
        </div>
        {paid && (
          <div className="space-y-3 bg-[#f4f8ff] p-5">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!!busy} onClick={() => void run("dl", () => downloadFeeReceipt(r))} className="gt-cta-btn min-h-12 px-3 font-bold disabled:opacity-60">{busy === "dl" ? "กำลังสร้าง…" : "ดาวน์โหลด PDF"}</button>
              <button type="button" disabled={!!busy} onClick={() => void run("open", () => openFeeReceipt(r))} className="gt-outline-btn min-h-12 px-3 font-bold disabled:opacity-60">เปิดดู / พิมพ์</button>
            </div>
            <ShareSave target={sheet} filename={name} text={`${name} · ${r.event_title}`} shareLabel="แชร์รูปใบเสร็จ" />
            <p className="text-sm text-[#4c6283]">{r.signature_data ? "✓ ผู้รับเงินเซ็นแล้ว ลายเซ็นอยู่ในไฟล์ PDF" : r.has_signed_file ? "ผู้รับเงินเซ็นในไฟล์แยก ขอรับได้จากผู้จัด หรือดาวน์โหลดที่หน้าสถาบัน" : "ใบนี้ยังไม่มีลายเซ็นผู้รับเงิน ถ้าต้องใช้เบิกเงิน ติดต่อผู้จัดให้เซ็นได้"}</p>
          </div>
        )}
        {err && <p role="alert" className="p-4 text-sm font-semibold text-[#a1251b]">{err}</p>}
      </section>
    </div>
  );
}
