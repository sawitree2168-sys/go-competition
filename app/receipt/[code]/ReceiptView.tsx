"use client";

import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { downloadFeeReceipt, openFeeReceipt, type FeeReceipt } from "@/components/fee/feeReceipt";
import { ISSUED_TO } from "@/lib/fee-receipt.mjs";
import { thaiLongDate } from "@/lib/payout-receipt.mjs";
import { formatBaht } from "@/lib/payout-docs.mjs";

export default function ReceiptView({ code }: { code: string }) {
  const [r, setR] = useState<FeeReceipt | null | undefined>(undefined);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!/^[0-9a-f]{24}$/.test(code)) { queueMicrotask(() => setR(null)); return; }
    staffDb()?.rpc("gt_fee_receipt_public_v1", { p_code: code }).then(({ data, error }) => setR(error || !data ? null : (data as FeeReceipt)));
  }, [code]);
  const run = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(""); try { await fn(); } catch { setErr("สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่"); } setBusy(""); };

  if (r === undefined) return <p className="py-16 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (!r) return <p className="mx-auto mt-6 max-w-md rounded-2xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-5 text-center font-semibold text-[#7d1d15]">ไม่พบใบเสร็จนี้ · ตรวจลิงก์อีกครั้ง หรือติดต่อผู้จัดการแข่งขัน</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-4 py-4">
      <section className="overflow-hidden rounded-[22px] border-2 border-[#0a2456] bg-white shadow-[0_6px_20px_rgba(10,36,86,0.12)]">
        <header className="flex items-center gap-3 bg-[#0a1f4d] px-5 py-4">
          <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full border-[2.5px] border-[#e3b23c] text-2xl">🧾</span>
          <div className="min-w-0 flex-1"><h2 className="text-xl font-bold text-white">ใบเสร็จรับเงิน</h2><p className="text-sm text-[#c7d6f2]">เลขที่ {r.receipt_no}</p></div>
        </header>
        <div className="h-1.5 bg-[linear-gradient(90deg,#c9971f,#f6dc7a,#c9971f)]" />
        <div className="space-y-3 p-5">
          {r.cancelled_at && <p role="alert" className="rounded-xl bg-[#fff1f1] p-3 font-bold text-[#a1251b]">ใบเสร็จนี้ถูกยกเลิกแล้ว{r.cancel_reason ? ` · ${r.cancel_reason}` : ""}</p>}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
            <dt className="text-[#5b6f88]">รายการแข่งขัน</dt><dd className="font-bold">{r.event_title}</dd>
            <dt className="text-[#5b6f88]">ได้รับเงินจาก</dt><dd className="font-bold">{r.payer_name} {r.issued_to !== "other" && <span className="text-sm font-normal text-[#5b6f88]">({ISSUED_TO[r.issued_to as keyof typeof ISSUED_TO]})</span>}</dd>
            {r.paid_by && <><dt className="text-[#5b6f88]">ชำระโดย</dt><dd>{r.paid_by}</dd></>}
            <dt className="text-[#5b6f88]">นักกีฬา</dt><dd>{r.lines.length} คน{r.extras.length ? ` + ${r.extras.length} รายการ` : ""}</dd>
            <dt className="text-[#5b6f88]">ผู้รับเงิน</dt><dd>{r.receiver_org}</dd>
            <dt className="text-[#5b6f88]">วันที่</dt><dd>{thaiLongDate(r.issue_date)}</dd>
          </dl>
          <p className="text-right"><span className="text-4xl font-bold text-[#c9971f]">{formatBaht(r.total)}</span> <span className="text-xl font-bold text-[#0a1f4d]">บาท</span></p>
          <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${r.signature_data ? "bg-[#eefaf2] text-[#17643a]" : "bg-[#fff6d8] text-[#7a540c]"}`}>
            {r.signature_data ? "✓ ผู้รับเงินเซ็นแล้ว (ลายเซ็นอยู่ในไฟล์)" : r.has_signed_file ? "ผู้รับเงินเซ็นในไฟล์แยก · ขอรับไฟล์ที่เซ็นแล้วจากผู้จัด หรือดาวน์โหลดที่หน้าสถาบัน" : "ใบนี้ยังไม่มีลายเซ็นผู้รับเงิน"}
          </p>
          {!r.cancelled_at && <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!!busy} onClick={() => void run("dl", () => downloadFeeReceipt(r))} className="gt-cta-btn min-h-12 px-4 font-bold disabled:opacity-60">{busy === "dl" ? "กำลังสร้าง…" : "⬇ ดาวน์โหลด PDF"}</button>
            <button type="button" disabled={!!busy} onClick={() => void run("open", () => openFeeReceipt(r))} className="gt-outline-btn min-h-12 px-4 font-bold disabled:opacity-60">👁 เปิดดู / พิมพ์</button>
          </div>}
          {err && <p role="alert" className="text-sm font-semibold text-[#a1251b]">{err}</p>}
        </div>
      </section>
    </div>
  );
}
