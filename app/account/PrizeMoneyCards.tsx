"use client";
/* eslint-disable @next/next/no-img-element -- private signed slip */

import Link from "next/link";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { PLACE, prizeItemText } from "@/lib/certificate.mjs";
import { divisionLabel } from "@/lib/division-display";
import { thaiLongDate } from "@/lib/payout-receipt.mjs";

export type PrizeCard = { key: string; tournament: string; event_date: string | null; division: string; pool: string | null; place: number; cash: number; item?: string;
  paid: boolean; paid_on: string | null; paid_amount: number | null; slip: { bucket: string; path: string } | null };

const baht = (n: number) => Number(n).toLocaleString("th-TH", { maximumFractionDigits: 2 });

/**
 * "ประวัติเงินรางวัล" in the athlete's own account: one card per prize (event + division), newest first.
 * Data comes only from admin-confirmed results and the amount the organiser set for that division / pool / place (gt_my_prize_cards_v2).
 * "ได้รับแล้ว" only after the organiser records the payment — never because the event ended.
 */
export function PrizeMoneyCards() {
  const [cards, setCards] = useState<PrizeCard[] | null>(null);
  useEffect(() => {
    let live = true;
    staffDb()?.rpc("gt_my_prize_cards_v2").then(({ data }) => { if (live) setCards(data?.ok ? (data.cards as PrizeCard[]) : []); });
    return () => { live = false; };
  }, []);
  if (!cards?.length) return null;
  return (
    <section aria-labelledby="prize-history" className="space-y-3">
      <h2 id="prize-history" className="text-lg font-bold">ประวัติเงินรางวัล</h2>
      {cards.map((c) => <PrizeMoneyCard key={c.key} c={c} />)}
      <Link href="/account/prizes" className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-[var(--gt-brand)] underline">บัญชีรับเงินรางวัล / รูปยืนยันรางวัล →</Link>
    </section>
  );
}

function Trophy({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pmc-gold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fff0a8" /><stop offset=".45" stopColor="#e3b23c" /><stop offset="1" stopColor="#9a6a0b" /></linearGradient>
      </defs>
      <path d="M30 14h60v26c0 19-13 33-30 33S30 59 30 40z" fill="url(#pmc-gold)" />
      <path d="M30 22H16c0 18 8 27 18 29M90 22h14c0 18-8 27-18 29" fill="none" stroke="url(#pmc-gold)" strokeWidth="6" strokeLinecap="round" />
      <path d="M54 72h12v14H54z" fill="url(#pmc-gold)" /><path d="M42 86h36l4 10H38z" fill="url(#pmc-gold)" />
      <rect x="32" y="96" width="56" height="26" rx="3" fill="#1d2433" /><rect x="44" y="102" width="32" height="12" rx="2" fill="url(#pmc-gold)" />
      <path d="M40 20c2 16 6 26 14 32" fill="none" stroke="#fffbe6" strokeOpacity=".7" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function Slip({ bucket, path }: { bucket: string; path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    staffDb()?.storage.from(bucket).createSignedUrl(path, 600).then(({ data }) => { if (!live) return; if (data?.signedUrl) setUrl(data.signedUrl); else setFailed(true); });
    return () => { live = false; };
  }, [bucket, path]);
  if (failed) return <p className="text-sm text-[var(--gt-bad)]">เปิดสลิปไม่ได้</p>;
  if (!url) return <p className="text-sm text-[#5b6f88]">กำลังโหลดสลิป…</p>;
  if (path.endsWith(".pdf")) return <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-[#0b3f86] underline">📄 เปิดสลิป (PDF)</a>;
  return <a href={url} target="_blank" rel="noreferrer" className="block"><img src={url} alt="สลิปการโอนเงินรางวัล" className="max-h-72 w-full rounded-xl border-2 border-[#d5e2f3] object-contain" /><span className="text-xs text-[#5b6f88]">แตะเพื่อดูขนาดเต็ม</span></a>;
}

export function PrizeMoneyCard({ c }: { c: PrizeCard }) {
  const [slip, setSlip] = useState(false);
  const group = `${divisionLabel(c.division)}${c.pool ? ` สาย ${c.pool}` : ""}`;
  const award = PLACE[c.place as keyof typeof PLACE] ?? `อันดับ ${c.place}`;
  return (
    <article className="overflow-hidden rounded-[22px] bg-white shadow-[0_4px_18px_rgba(8,40,110,0.14)] ring-1 ring-[#d5e2f3]" style={{ fontFamily: '"Prompt", system-ui, sans-serif' }}>
      <header className="flex items-center gap-3 bg-[linear-gradient(100deg,#0b4fb8,#08379a)] px-4 py-3 sm:px-6 sm:py-4">
        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[2.5px] border-[#e3b23c] bg-[#0a2f7d] sm:h-14 sm:w-14">
          <Trophy className="h-7 w-7 sm:h-9 sm:w-9" />
        </span>
        <h3 className="text-xl font-bold text-white sm:text-2xl">เงินรางวัลนักกีฬา</h3>
      </header>
      <div className="h-1.5 bg-[linear-gradient(90deg,#c9971f,#f6dc7a,#c9971f)]" />
      <div className="relative space-y-3 px-4 py-4 text-[#111] sm:px-6 sm:py-5">
        <div aria-hidden="true" className="pointer-events-none absolute right-3 top-3 hidden sm:block">
          <Trophy className="h-32 w-28 drop-shadow-[0_6px_10px_rgba(0,0,0,0.18)]" />
          <span className="absolute -left-10 bottom-1 block h-9 w-11 rounded-[50%] bg-[radial-gradient(circle_at_35%_30%,#5b6170,#0b0d12_65%)] shadow-md" />
          <span className="absolute -left-2 -bottom-1 block h-9 w-11 rounded-[50%] bg-[radial-gradient(circle_at_35%_30%,#fff,#e1e5ec_60%,#a9b1bf)] shadow-md" />
        </div>
        <div className="sm:pr-40">
          <p className="text-sm text-[#333]">ชื่องานแข่งขัน</p>
          <p className="break-words text-2xl font-bold leading-tight sm:text-3xl">{c.tournament}</p>
        </div>
        <div className="flex items-center gap-3 sm:pr-40">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-9 w-9 shrink-0 text-[#0b4fb8]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01M16 17h.01" strokeWidth="2.6" />
          </svg>
          <div><p className="text-sm text-[#333]">วันที่แข่งขัน</p><p className="text-lg font-bold">{c.event_date ? thaiLongDate(c.event_date) : "—"}</p></div>
        </div>
        <dl className="grid gap-2 sm:grid-cols-2 sm:pr-40">
          <div><dt className="text-sm text-[#333]">รุ่น{c.pool ? "และสาย" : ""}</dt><dd className="font-bold">{group}</dd></div>
          <div><dt className="text-sm text-[#333]">รางวัลที่ได้รับ</dt><dd className="font-bold">{award}{prizeItemText(c.item) ? <span className="block font-semibold">{prizeItemText(c.item)}</span> : null}</dd></div>
        </dl>
        <div className="h-[2px] bg-[#e3b23c]" />
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <p className="text-xl font-bold">เงินรางวัล</p>
          <p className="text-right">
            <span className="bg-[linear-gradient(180deg,#f7d46b,#c9971f_55%,#9a6a0b)] bg-clip-text text-4xl font-bold text-transparent sm:text-5xl">{baht(c.cash)}</span>{" "}
            <span className="text-xl font-bold text-[#111]">บาท</span>
          </p>
        </div>
        {c.paid ? (
          <p role="status" className="inline-flex min-h-10 flex-wrap items-center gap-2 rounded-full border-2 border-[#3aa564] bg-[#eafaf0] px-4 font-bold text-[#17643a]">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            ได้รับแล้ว{c.paid_on ? <span className="font-normal">· {thaiLongDate(c.paid_on)}</span> : null}
          </p>
        ) : (
          <p role="status" className="inline-flex min-h-10 items-center rounded-full border-2 border-[#e3b23c] bg-[#fff8e3] px-4 font-bold text-[#7a540c]">รอรับเงินรางวัล</p>
        )}
        {c.paid && c.slip && (
          <div className="space-y-2">
            <button type="button" aria-expanded={slip} onClick={() => setSlip((v) => !v)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#0b4fb8] bg-white px-4 font-semibold text-[#0b3f86]">🧾 {slip ? "ซ่อนสลิป" : "ดูสลิปการโอน"}</button>
            {slip && <Slip bucket={c.slip.bucket} path={c.slip.path} />}
          </div>
        )}
      </div>
    </article>
  );
}
