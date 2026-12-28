"use client";

import { useState } from "react";
import { CARD_REASONS, LOSS_AT_ONCE, MAX_CARDS, guide } from "@/lib/yellow-cards.mjs";

export type YellowCard = { id: number; athlete: string; match: string | null; round: number; no: number; reason: string; by: string; at: string };
export type Yellow = { on: boolean; cards: YellowCard[] };

/** Yellow badge beside an athlete's name, on every round. Nothing when there is no card. */
export function CardBadge({ cards, short = false }: { cards: YellowCard[]; short?: boolean }) {
  if (!cards.length) return null;
  const n = cards.length;
  return (
    <span title={cards.map((c) => `ใบที่ ${c.no} รอบ ${c.round}: ${c.reason}`).join("\n")} aria-label={`ใบเหลือง ${n} ใบ`}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border-2 px-1.5 py-0.5 align-middle text-xs font-bold ${n >= 3 ? "border-[#b42318] bg-[#fde8e6] text-[#8f1b12]" : "border-[#b98900] bg-[#ffe45c] text-[#3d2e00]"}`}>
      {short ? n : `ใบเหลือง ${n}`}
    </span>
  );
}

/**
 * Give / list / undo cards for one side of one table. Used by the referee page and the organiser's pairing page;
 * the site only records the card. Points off or a lost game are the referee's decision, recorded in the usual way.
 */
export default function YellowCardBox({ name, cards, matchId, busy, canGive, onGive, onUndo }: {
  name: string; cards: YellowCard[]; matchId: string; busy: boolean; canGive: boolean;
  onGive: (reason: string, seen: number) => Promise<boolean>; onUndo: (id: number) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const next = cards.length + 1;
  const last = cards[cards.length - 1];
  const text = reason === "อื่น ๆ" ? other.trim() : reason;
  const give = async () => { if (await onGive(text, cards.length)) { setOpen(false); setReason(""); setOther(""); } };
  const undo = async () => {
    if (!last || !window.confirm(`ยกเลิกใบเหลืองใบที่ ${last.no} ของ ${name}?`)) return;
    await onUndo(last.id);
  };
  if (!cards.length && !canGive) return null;
  return (
    <div className="mt-2 space-y-2 text-left text-sm">
      {last && last.no > 1 && last.match === matchId && <p className="rounded-lg border-2 border-[#b98900] bg-[#fff6c9] px-2 py-1.5 font-semibold text-[#3d2e00]">ใบที่ {last.no} ตามกติกา: {guide(last.no)} · กรรมการตัดสินและลงผลเอง</p>}
      {cards.length > 0 && (
        <ul className="space-y-0.5 text-xs">{cards.map((c) => <li key={c.id}><b>ใบที่ {c.no}</b> · รอบ {c.round} · {c.reason} · {c.by}</li>)}</ul>
      )}
      {canGive && !open && (
        <div className="flex flex-wrap gap-2">
          {next <= MAX_CARDS && <button type="button" disabled={busy} onClick={() => setOpen(true)} className="min-h-11 rounded-lg border-2 border-[#b98900] bg-[#fff6c9] px-3 font-semibold text-[#3d2e00] disabled:opacity-60">+ ใบเหลือง</button>}
          {last && last.match === matchId && <button type="button" disabled={busy} onClick={() => void undo()} className="min-h-11 px-2 underline disabled:opacity-60">ยกเลิกใบที่ {last.no}</button>}
        </div>
      )}
      {canGive && open && next <= MAX_CARDS && (
        <div className="space-y-2 rounded-xl border-2 border-[#b98900] bg-[#fffbe8] p-3 text-[#3d2e00]">
          <p className="text-base font-bold">ใบเหลืองใบที่ {next}</p>
          <p>ตามกติกา: {guide(next)} · ระบบบันทึกใบอย่างเดียว ไม่เปลี่ยนผลแข่ง</p>
          <label className="block">เหตุผล
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border-2 border-[#d8b84a] bg-white px-2 text-base">
              <option value="">เลือกเหตุผล</option>
              {[...CARD_REASONS, "อื่น ๆ"].map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          {reason === "อื่น ๆ" && <input value={other} onChange={(e) => setOther(e.target.value.slice(0, 200))} aria-label="พิมพ์เหตุผล" placeholder="พิมพ์เหตุผล" className="min-h-11 w-full rounded-lg border-2 border-[#d8b84a] bg-white px-2 text-base" />}
          <button type="button" disabled={busy || text.length < 2} onClick={() => void give()} className="min-h-12 w-full rounded-lg bg-[#ffd21f] px-3 text-base font-bold text-[#3d2e00] disabled:opacity-50">
            ยืนยันให้ใบเหลือง {name}
          </button>
          <details className="text-xs"><summary className="cursor-pointer py-2 font-semibold">ความผิดที่กติกาให้ปรับแพ้ทันที ไม่ใช่ใบเหลือง</summary>
            <ul className="list-disc pl-4">{LOSS_AT_ONCE.map((r) => <li key={r}>{r}</li>)}</ul></details>
          <button type="button" onClick={() => setOpen(false)} className="min-h-11 w-full underline">ไม่ให้ใบเหลือง</button>
        </div>
      )}
    </div>
  );
}
