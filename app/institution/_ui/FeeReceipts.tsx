"use client";

// หน้าสถาบัน: ใบเสร็จรับเงินค่าสมัครที่ผู้จัดออกและผูกกับสถาบันนี้ (ครูดาวน์โหลดไปเบิกโรงเรียน)
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { SignedFile } from "@/components/payout/bits";
import { downloadFeeReceipt, type FeeReceipt } from "@/components/fee/feeReceipt";
import { thaiLongDate } from "@/lib/payout-receipt.mjs";
import { formatBaht } from "@/lib/payout-docs.mjs";

export default function FeeReceipts({ academyId }: { academyId: string }) {
  const [items, setItems] = useState<FeeReceipt[]>([]);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let live = true;
    staffDb()?.rpc("gt_academy_fee_receipts_v1", { p_academy: academyId }).then(({ data }) => { if (live && data?.ok) setItems(data.items as FeeReceipt[]); });
    return () => { live = false; };
  }, [academyId]);
  if (!items.length) return null;
  return (
    <section className="space-y-3 rounded-[22px] border-[3px] border-[#b7d0ee] bg-white p-4 sm:p-6">
      <h2 className="border-b-[3px] border-[#d5a42c] pb-3 text-xl font-semibold text-[#103e83] sm:text-2xl">🧾 ใบเสร็จรับเงินค่าสมัคร</h2>
      <p className="text-sm text-[#5b6f88]">ใบเสร็จที่ผู้จัดออกให้สถาบันนี้ · ดาวน์โหลดไปเบิกกับโรงเรียนได้</p>
      <ul className="space-y-2">
        {items.map((r) => (
          <li key={r.id} className="space-y-2 rounded-xl border-2 border-[#d5e2f3] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{r.event_title} <span className="text-sm font-normal text-[#5b6f88]">· {r.receipt_no} · {thaiLongDate(r.issue_date)}</span></p>
              <p className="font-bold tabular-nums">{formatBaht(r.total)} บาท</p>
            </div>
            <p className="text-sm text-[#5b6f88]">ได้รับเงินจาก {r.payer_name}{r.paid_by ? ` · ชำระโดย ${r.paid_by}` : ""} · นักกีฬา {r.lines.length} คน · {r.signature_data || r.has_signed_file ? "✓ เซ็นแล้ว" : "ยังไม่มีลายเซ็นผู้รับเงิน"}</p>
            <div className="flex flex-wrap items-start gap-2">
              <button type="button" disabled={!!busy} onClick={async () => { setBusy(r.id); try { await downloadFeeReceipt(r); } finally { setBusy(""); } }} className="min-h-11 rounded-xl bg-[#0b3f86] px-4 font-bold text-white disabled:opacity-60">{busy === r.id ? "กำลังสร้าง…" : "⬇ ดาวน์โหลดใบเสร็จ (PDF)"}</button>
              {r.signed_file_path && <SignedFile path={r.signed_file_path} label="ใบเสร็จที่เซ็นแล้ว" />}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
