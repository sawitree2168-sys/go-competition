"use client";
/* Parts for the result-photo submission page: event picker, received-divisions checklist,
   division chips, the "what to send" example and the "more divisions?" question. */
import { useEffect, useState } from "react";

export type Coverage = { history_id: string | null; divisions: { name: string; state: "in_system" | "received" }[]; submissions: number; said_complete: number };
export type EventChoice = { title: string; history_id: string | null; date: string | null };
export type More = "yes" | "no" | "unknown" | "";

export const COMMON_DIVISIONS = ["1-2 คิว", "3-4 คิว", "5-6 คิว", "7-8 คิว", "9-12 คิว", "กระดาน 9×9", "กระดาน 13×13", "ดั้ง"];
export const UNKNOWN_DIVISION = "ไม่ทราบชื่อรุ่น";
export const divisionKey = (s: string) => s.trim().toLowerCase().replace(/×/g, "x").replace(/–/g, "-").replace(/\s+/g, " ");

const thaiDate = (d: string | null) => d ? new Date(d + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" }) : "";

function Check({ tone }: { tone: "green" | "blue" | "amber" }) {
  const bg = tone === "green" ? "#15803d" : tone === "blue" ? "#1d4ed8" : "#b45309";
  return <span aria-hidden="true" className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ background: bg }}>
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10.5l4 4 8-9" /></svg>
  </span>;
}

export function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return <h3 className="flex items-center gap-2 text-base sm:text-lg font-bold text-[#0b3a8c]">
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b3a8c] text-base text-[#ffd84d]">{n}</span>{children}
  </h3>;
}

export function EventPicker({ value, picked, onType, onPick, search }: {
  value: string; picked: EventChoice | null; onType: (v: string) => void; onPick: (c: EventChoice) => void;
  search: (q: string) => Promise<EventChoice[]>;
}) {
  const [rows, setRows] = useState<EventChoice[]>([]);
  useEffect(() => {
    if (picked || value.trim().length < 2) return;
    let live = true;
    const t = setTimeout(() => { void search(value).then(r => { if (live) setRows(r); }); }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [value, picked, search]);
  const shown = picked || value.trim().length < 2 ? [] : rows;
  return <div className="relative">
    <input className="mt-1 block min-h-11 w-full rounded-lg border border-[var(--gt-line)] bg-white px-3 text-base" maxLength={200} value={value}
      placeholder="พิมพ์ชื่อรายการ เช่น Kyu War, ธรรมศาสตร์ โอเพ่น" aria-label="ชื่อรายการแข่งขัน" onChange={e => onType(e.target.value)} />
    {picked?.history_id && <p className="mt-1 text-sm text-green-800">✓ พบรายการนี้ในระบบแล้ว{picked.date ? ` • แข่งวันที่ ${thaiDate(picked.date)}` : ""}</p>}
    {shown.length > 0 && <ul className="mt-1 overflow-hidden rounded-xl border border-blue-200 bg-white shadow-lg">
      <li className="bg-blue-50 px-3 py-1 text-xs text-[var(--gt-muted)]">แตะเลือกรายการที่ตรง (ถ้าไม่มี พิมพ์ชื่อต่อได้เลย)</li>
      {shown.map(r => <li key={r.title + (r.history_id ?? "")}><button type="button" className="block min-h-11 w-full border-t px-3 py-2 text-left hover:bg-blue-50" onClick={() => { onPick(r); setRows([]); }}>
        <b className="block break-words">{r.title}</b>
        <small className="text-[var(--gt-muted)]">{r.history_id ? `มีในระบบ${r.date ? " • " + thaiDate(r.date) : ""}` : "มีผู้ปกครองเริ่มส่งภาพแล้ว"}</small>
      </button></li>)}
    </ul>}
  </div>;
}

export function ReceivedList({ coverage, loading, sending }: { coverage: Coverage | null; loading: boolean; sending: string[] }) {
  const have = coverage?.divisions ?? [];
  const haveKeys = new Set(have.map(d => divisionKey(d.name)));
  const extra = sending.filter(s => s !== UNKNOWN_DIVISION && !haveKeys.has(divisionKey(s)));
  return <div className="rounded-xl border border-[#0b3a8c] bg-[#f3f7ff] p-3">
    <p className="font-bold text-[#0b3a8c]">รุ่นที่มีผู้แจ้งข้อมูลแล้ว</p>
    {loading ? <p className="mt-2 text-sm">กำลังตรวจสอบ…</p> : <>
      {have.length === 0 && extra.length === 0 && <p className="mt-2 text-sm">ยังไม่พบรุ่นที่ได้รับข้อมูลในรายการนี้ หากทราบเฉพาะรุ่นของลูก ก็ส่งได้ค่ะ</p>}
      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
        {have.map(d => <li key={d.name} className="flex min-h-10 items-center gap-2 rounded-lg bg-white px-3 py-1">
          <Check tone={d.state === "in_system" ? "green" : "blue"} />
          <span className="min-w-0 break-words font-semibold">{d.name}</span>
          <small className="ml-auto shrink-0 text-[var(--gt-muted)]">{d.state === "in_system" ? "มีผลในระบบ" : "ได้รับภาพ · รอตรวจ"}</small>
        </li>)}
        {extra.map(d => <li key={"s" + d} className="flex min-h-10 items-center gap-2 rounded-lg border border-dashed border-amber-500 bg-amber-50 px-3 py-1">
          <Check tone="amber" /><span className="min-w-0 break-words font-semibold">{d}</span><small className="ml-auto shrink-0 text-amber-800">ส่งครั้งนี้</small>
        </li>)}
      </ul>
      <p className="mt-3 text-sm font-semibold text-blue-900">รายชื่อนี้อาจยังไม่ครบทุกรุ่นของงาน ไม่พบรุ่นของลูก? พิมพ์เพิ่มได้ด้านล่างค่ะ</p>
      {have.length > 0 && <p className="mt-2 text-xs text-[var(--gt-muted)]">✓ เขียว = มีผลทั้งรุ่นในระบบแล้ว • ✓ น้ำเงิน = ได้รับภาพแล้ว รอผู้ดูแลตรวจ • ✓ ส้ม = รุ่นที่คุณกำลังส่ง</p>}
    </>}
  </div>;
}

export function DivisionChips({ options, received, selected, onChange }: { options: string[]; received: Set<string>; selected: string[]; onChange: (v: string[]) => void }) {
  const [custom, setCustom] = useState("");
  const sel = new Set(selected.map(divisionKey));
  const toggle = (d: string) => {
    if (d === UNKNOWN_DIVISION) return onChange(sel.has(divisionKey(d)) ? [] : [UNKNOWN_DIVISION]);
    const rest = selected.filter(x => x !== UNKNOWN_DIVISION);
    onChange(sel.has(divisionKey(d)) ? rest.filter(x => divisionKey(x) !== divisionKey(d)) : [...rest, d]);
  };
  const all = [...options];
  for (const s of selected) if (!all.some(o => divisionKey(o) === divisionKey(s)) && s !== UNKNOWN_DIVISION) all.push(s);
  const chip = (d: string) => {
    const on = sel.has(divisionKey(d));
    return <button type="button" key={d} aria-pressed={on} onClick={() => toggle(d)}
      className={`min-h-11 min-w-0 break-words rounded-lg border px-2 py-1 text-sm font-semibold ${on ? "border-[#0b3a8c] bg-[#0b3a8c] text-white" : "border-blue-200 bg-white text-[#0b3a8c]"}`}>
      {on ? "✓ " : ""}{d}{received.has(divisionKey(d)) && !on ? <small className="ml-1 font-normal text-green-700">(มีผู้แจ้งแล้ว)</small> : null}
    </button>;
  };
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">{all.map(chip)}{chip(UNKNOWN_DIVISION)}</div>
    <div className="flex gap-2">
      <input className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--gt-line)] bg-white px-3 text-base" maxLength={80} value={custom} placeholder="รุ่นอื่น พิมพ์เพิ่มได้" aria-label="พิมพ์ชื่อรุ่นเพิ่ม"
        onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (custom.trim()) { toggle(custom.trim()); setCustom(""); } } }} />
      <button type="button" className="gt-outline-btn min-h-11 shrink-0 px-4" onClick={() => { if (custom.trim()) { toggle(custom.trim()); setCustom(""); } }}>+ เพิ่ม</button>
    </div>
  </div>;
}

/* Sample wall list with invented names — shows parents what a whole-division result looks like. */
export function WallExample() {
  const rows = [
    ["1", "นักกีฬา ก", "4+", "3+", "2+", "5+", "4", "10"],
    ["2", "นักกีฬา ข", "6+", "1−", "4+", "3+", "3", "11"],
    ["3", "ลูกของคุณ", "5+", "6+", "1−", "2−", "2", "9"],
    ["4", "นักกีฬา ง", "1−", "5+", "2−", "6+", "2", "8"],
    ["5", "นักกีฬา จ", "3−", "4−", "6+", "1−", "1", "9"],
    ["6", "นักกีฬา ฉ", "2−", "3−", "5−", "4−", "0", "8"],
  ];
  return <div className="rounded-2xl border border-green-600 bg-white p-3">
    <p className="flex items-center gap-2 font-bold text-green-800"><Check tone="green" />แบบนี้ดีที่สุด: ตารางผลทั้งรุ่น (วอลล์ลิสต์)</p>
    <div className="mt-2 overflow-hidden rounded-lg border border-slate-300">
      <p className="bg-[#0b3a8c] px-2 py-1 text-center text-xs font-bold text-white">ตัวอย่าง • ผลการแข่งขัน รุ่น 7-8 คิว</p>
      <table className="w-full table-fixed text-center text-[11px] leading-tight">
        <colgroup><col style={{ width: "8%" }} /><col style={{ width: "29%" }} /><col /><col /><col /><col /><col style={{ width: "11%" }} /><col style={{ width: "11%" }} /></colgroup>
        <thead className="bg-slate-100"><tr>{["ที่", "ชื่อ", "ร.1", "ร.2", "ร.3", "ร.4", "แต้ม", "SOS"].map(h => <th key={h} className="whitespace-nowrap border-b border-slate-300 px-0 py-1 text-[11px] font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r[0]} className={r[1] === "ลูกของคุณ" ? "bg-yellow-100 font-bold" : "odd:bg-white even:bg-slate-50"}>
          {r.map((c, i) => <td key={i} className={`py-1 ${i === 1 ? "truncate text-left" : ""}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <ul className="mt-2 space-y-1 text-sm">
      <li>✓ เห็น <b>ทุกคนในรุ่น</b> ไม่ใช่เฉพาะลูกเรา (แถวสีเหลือง)</li>
      <li>✓ เห็นผล <b>ทุกรอบ</b> และคะแนน • มีชื่อรายการและชื่อรุ่น</li>
      <li>✓ ถ้ารายการมี <b>หลายรุ่น</b> ส่งได้ทุกรุ่นที่หาได้ (จากกลุ่ม LINE / เพจผู้จัด) ครั้งละไม่เกิน 12 ภาพ</li>
    </ul>
  </div>;
}

export function NotEnoughExample() {
  const items = [["🏅", "รูปรับเหรียญ / ถ้วย"], ["📄", "ใบประกาศอย่างเดียว"], ["✂️", "ครอปเฉพาะชื่อลูก"]];
  return <div className="rounded-2xl border border-red-300 bg-red-50 p-3">
    <p className="font-bold text-red-800">✗ แบบนี้ยังไม่พอ (แนบประกอบได้ แต่ต้องมีตารางทั้งรุ่นด้วย)</p>
    <div className="mt-2 grid grid-cols-3 gap-2">{items.map(([icon, t]) => <div key={t} className="rounded-lg bg-white p-2 text-center text-xs">
      <span className="block text-2xl" aria-hidden="true">{icon}</span>{t}</div>)}</div>
    <p className="mt-2 text-xs text-red-900">เพราะคะแนนและสถิติของลูก คำนวณจากผลของคู่แข่งทั้งรุ่น</p>
  </div>;
}

export function MoreQuestion({ value, note, onChange, onNote }: { value: More; note: string; onChange: (v: More) => void; onNote: (v: string) => void }) {
  const opts: [More, string, string][] = [
    ["yes", "มีอีก", "ยังมีรุ่นอื่น"],
    ["unknown", "รู้เฉพาะรุ่นที่ส่ง", "ไม่ทราบรุ่นอื่น"],
  ];
  return <fieldset className="space-y-2">
    <legend className="sr-only">ทราบชื่อรุ่นอื่นในงานนี้ไหม</legend>
    <div className="grid grid-cols-2 gap-2">{opts.map(([v, t, sub]) => <label key={v}
      className={`flex min-h-16 cursor-pointer flex-col items-center justify-center rounded-xl border p-2 text-center ${value === v ? "border-[#0b3a8c] bg-[#0b3a8c] text-white" : "border-blue-200 bg-white"}`}>
      <input type="radio" className="sr-only" name="more" checked={value === v} onChange={() => onChange(v)} />
      <b className="text-base">{t}</b><small className={value === v ? "text-blue-100" : "text-[var(--gt-muted)]"}>{sub}</small>
    </label>)}</div>
    {value === "yes" && <label className="block text-sm font-semibold">ชื่อรุ่นอื่นที่ทราบ (ไม่จำเป็นต้องมีภาพ)
      <input className="mt-1 block min-h-11 w-full rounded-lg border border-[var(--gt-line)] bg-white px-3 text-base" maxLength={300} value={note} placeholder="เช่น 1-2 คิว, ดั้ง" onChange={e => onNote(e.target.value)} />
    </label>}
  </fieldset>;
}
