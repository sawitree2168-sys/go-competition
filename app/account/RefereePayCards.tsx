"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignedFile } from "@/components/payout/bits";
import { staffDb } from "@/app/organizer/_lib/staff";
import { formatBaht } from "@/lib/payout-docs.mjs";
import { thaiLongDate } from "@/lib/payout-receipt.mjs";

type Item = { id: string; kind: string; tournament: string; title: string; amount: number; work_date: string | null; event_date: string | null;
  created_at: string; pay_status: "unpaid" | "paid"; paid_on: string | null; cancelled_at?: string | null; transfer_proof_path?: string | null };

/** Newest event first (work date → event date → when the item was made). */
export const byNewest = (a: Item, b: Item) => (b.work_date ?? b.event_date ?? b.created_at).localeCompare(a.work_date ?? a.event_date ?? a.created_at);

/**
 * "ค่าตอบแทนกรรมการ" cards in the referee's own account — one per event. Private (only this account sees its amounts).
 * The status comes only from the organiser's "บันทึกว่าจ่ายแล้ว" record — never from the event being over.
 */
export function RefereePayCards() {
  const [items, setItems] = useState<Item[] | null>(null);
  useEffect(() => {
    let live = true;
    staffDb()?.rpc("gt_my_payouts_v1").then(({ data }) => {
      if (!live) return;
      const list = ((data?.ok ? data.items : []) as Item[]).filter((i) => (i.kind === "referee" || i.kind === "staff") && !i.cancelled_at).sort(byNewest);
      setItems(list);
    });
    return () => { live = false; };
  }, []);
  if (!items?.length) return null;
  return (
    <section aria-label="ค่าตอบแทนกรรมการ" className="space-y-3">
      {items.map((it) => <PayCard key={it.id} it={it} />)}
      <Link href="/account/payouts" className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-[var(--gt-brand)] underline">เอกสารการรับเงิน / ใบรับเงิน →</Link>
    </section>
  );
}

export function PayCard({ it }: { it: Item }) {
  const paid = it.pay_status === "paid";
  const [slip, setSlip] = useState(false);
  const date = it.work_date ?? it.event_date;
  return (
    <article className="overflow-hidden rounded-[22px] border-2 border-[#0a2456] bg-white shadow-[0_6px_20px_rgba(10,36,86,0.12)]">
      <header className="flex items-center gap-3 bg-[#0a1f4d] px-4 py-3 sm:px-6 sm:py-4">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[2.5px] border-[#e3b23c] text-[#e3b23c] sm:h-14 sm:w-14">
          <svg viewBox="0 0 32 32" className="h-6 w-6 sm:h-8 sm:w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 15.5a6.5 6.5 0 1 0 13 0V14h11v-3.5H14.5" /><circle cx="10.5" cy="15.5" r="2" /><path d="M20 6.5l1.3-2.6M24.5 7.5l2.3-1.8M16.5 6l-.4-2.8" />
          </svg>
        </span>
        <h3 className="text-xl font-bold text-white sm:text-2xl">{it.kind === "staff" ? "ค่าตอบแทนสต๊าฟ" : "ค่าตอบแทนกรรมการ"}</h3>
      </header>
      <div className="h-1.5 bg-[linear-gradient(90deg,#c9971f,#f6dc7a,#c9971f)]" />
      <div className="relative space-y-4 px-4 py-4 sm:px-6 sm:py-5">
        <span aria-hidden="true" className="absolute right-4 top-4 hidden sm:block">
          <span className="absolute right-6 top-0 block h-10 w-12 rounded-[50%] bg-[radial-gradient(circle_at_35%_30%,#5b6170,#0b0d12_65%)] shadow-md" />
          <span className="relative mt-3 block h-10 w-12 rounded-[50%] bg-[radial-gradient(circle_at_35%_30%,#fff,#e1e5ec_60%,#a9b1bf)] shadow-md" />
        </span>
        <div className="sm:pr-24">
          <p className="text-sm text-[#5b6f88]">ชื่องานแข่งขัน</p>
          <p className="break-words text-2xl font-bold leading-tight text-[#0a1f4d] sm:text-3xl">{it.tournament}</p>
        </div>
        <div className="flex items-center gap-3">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-9 w-9 shrink-0 text-[#0a1f4d]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01M16 17h.01" strokeWidth="2.6" />
          </svg>
          <div><p className="text-sm text-[#5b6f88]">วันที่ปฏิบัติหน้าที่</p><p className="text-lg font-bold text-[#0a1f4d]">{date ? thaiLongDate(date) : "—"}</p></div>
        </div>
        <div className="h-[2px] bg-[#e3b23c]" />
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <p className="text-xl font-bold text-[#0a1f4d]">ค่าตอบแทน</p>
          <p className="text-right"><span className="text-4xl font-bold text-[#c9971f] sm:text-5xl">{formatBaht(it.amount).replace(/\.00$/, "")}</span> <span className="text-xl font-bold text-[#0a1f4d]">บาท</span></p>
        </div>
        {paid ? (
          <p role="status" className="inline-flex min-h-10 items-center gap-2 rounded-full border-2 border-[#3aa564] bg-[#eafaf0] px-4 font-bold text-[#17643a]">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            ได้รับแล้ว{it.paid_on ? <span className="font-normal">· {thaiLongDate(it.paid_on)}</span> : null}
          </p>
        ) : (
          <p role="status" className="inline-flex min-h-10 items-center rounded-full border-2 border-[#e3b23c] bg-[#fff8e3] px-4 font-bold text-[#7a540c]">รอรับค่าตอบแทน</p>
        )}
        {paid && it.transfer_proof_path && (
          <div className="space-y-2">
            <button type="button" aria-expanded={slip} onClick={() => setSlip((v) => !v)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#0a1f4d] bg-white px-4 font-semibold text-[#0a1f4d]">🧾 {slip ? "ซ่อนสลิป" : "ดูสลิปการโอน / ใบเสร็จ"}</button>
            {slip && <SignedFile path={it.transfer_proof_path} label="สลิปการโอน" big />}
          </div>
        )}
      </div>
    </article>
  );
}
