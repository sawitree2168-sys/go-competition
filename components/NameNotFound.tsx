"use client";

/* ไม่พบชื่อในระบบ — การ์ดเดียวใช้ทุกหน้า (แบบที่ครูอนุมัติ 25 ธ.ค. 2569): 1 ประโยค 2 ปุ่ม
   ถ้ามีชื่อใกล้เคียง ถาม "ใช่คุณไหมคะ?" ก่อนเสมอ ระบบไม่ผูกหรือออกไอดีจากชื่อเอง */
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { FirstNameOnly } from "@/components/FirstNameOnly";

export type SimilarName = { go_id: string; name: string; how: string; events: number; event?: { title: string; date: string | null; division: string } | null };
const gold = "min-h-[52px] w-full rounded-xl bg-[#ffd34d] px-4 text-lg font-bold! text-[#3d2c00] disabled:opacity-60";
const outline = "min-h-[52px] w-full rounded-xl border-2 border-[#2f6fc4] bg-white px-4 text-lg font-semibold text-[#0b3d91] disabled:opacity-60";
const card = "space-y-3 rounded-2xl border-2 border-[#d4a634] bg-white p-4 text-left text-[#0f3570]";

export async function similarNames(name: string): Promise<SimilarName[]> {
  const r = await Promise.resolve(staffDb()?.rpc("gt_name_similar_v1", { p_name: name })).catch(() => null);
  return r && !r.error && Array.isArray(r.data) ? (r.data as SimilarName[]) : [];
}

/** ใช่คุณไหมคะ? · one person per screen; "ไม่ใช่" to all of them = a new person. */
export function IsThisYou({ name, people, onYes, onNone }: { name: string; people: SimilarName[]; onYes: (p: SimilarName) => void; onNone: (notMe: string[]) => void }) {
  const [i, setI] = useState(0);
  const [asking, setAsking] = useState(false);
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const p = people[i];
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    const r = await Promise.resolve(staffDb()!.rpc("gt_name_help_v1", { p_name: name, p_phone: phone })).catch(() => null);
    setBusy(false);
    if (!r || r.error) return setError(/[ก-๙]/.test(r?.error?.message ?? "") ? r!.error!.message : "ส่งไม่สำเร็จ ลองอีกครั้งนะคะ");
    setSent(true);
  };
  if (sent) return <div className={card} role="status"><p className="text-xl font-bold">ส่งให้ผู้จัดแล้วค่ะ</p><p className="text-base">ผู้จัดจะตรวจแล้วโทรแจ้ง ไม่ต้องสมัครซ้ำ</p></div>;
  if (asking) return <form onSubmit={send} className={card}>
    <p className="text-xl font-bold">ให้ผู้จัดช่วยตรวจ</p>
    <label className="block text-base font-semibold">เบอร์โทรติดต่อกลับ
      <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={20} required autoFocus className="mt-1 min-h-12 w-full rounded-xl border-2 border-[#8fb6e8] bg-white px-3 text-lg" /></label>
    {error && <p role="alert" className="font-semibold text-[#8a1f2d]">{error}</p>}
    <button type="submit" disabled={busy} className={gold}>{busy ? "กำลังส่ง…" : "ส่งให้ผู้จัด"}</button>
    <button type="button" onClick={() => setAsking(false)} className={outline}>กลับ</button>
  </form>;
  return <div className={card} role="group" aria-label="ใช่คุณไหม">
    {p.event && <FirstNameOnly title={p.event.title} date={p.event.date} division={p.event.division} name={p.name} />}
    <p className="text-xl font-bold">ใช่คุณไหมคะ?</p>
    <div className="rounded-xl bg-[#eef5ff] px-3.5 py-2.5"><p className="break-words text-lg font-bold">{p.name}</p><p className="text-base">รหัส {p.go_id}{p.events ? ` · เคยแข่ง ${p.events} งาน` : ""}</p></div>
    <button type="button" onClick={() => onYes(p)} className={gold}>ใช่ ฉันเอง</button>
    <button type="button" onClick={() => (i + 1 < people.length ? setI(i + 1) : onNone(people.map((x) => x.go_id)))} className={outline}>ไม่ใช่ เป็นคนอื่น</button>
    <button type="button" onClick={() => setAsking(true)} className={outline}>ไม่แน่ใจ</button>
  </div>;
}

export default function NameNotFound({ name, hint = "ลองพิมพ์แค่ชื่อจริง หรือรหัส GO", onSearchAgain, onYes, onNew, newHref = "/signup" }: {
  name: string; hint?: string; onSearchAgain?: () => void; onYes?: (p: SimilarName) => void; onNew?: (notMe: string[]) => void; newHref?: string;
}) {
  const [found, setFound] = useState<{ name: string; people: SimilarName[] } | null>(null);
  const [none, setNone] = useState<string[]>([]);
  const canAsk = Boolean(onYes);
  useEffect(() => {
    if (!canAsk) return;
    let live = true;
    void similarNames(name).then((people) => { if (live) setFound({ name, people }); });
    return () => { live = false; };
  }, [name, canAsk]);
  const people = found?.name === name && !none.length ? found.people : [];
  if (onYes && people.length) return <IsThisYou key={name} name={name} people={people} onYes={onYes} onNone={(ids) => { if (onNew) onNew(ids); else setNone(ids); }} />;
  return <div className={card} role="status">
    <p className="text-xl font-bold">ไม่พบชื่อนี้</p>
    <p className="text-base">{hint}</p>
    {onSearchAgain && <button type="button" onClick={onSearchAgain} className={gold}>ค้นหาอีกครั้ง</button>}
    {onNew ? <button type="button" onClick={() => onNew(none)} className={outline}>ยังไม่เคยแข่ง สมัครใหม่</button>
      : <a href={newHref} className={`${outline} flex items-center justify-center`}>ยังไม่เคยแข่ง สมัครใหม่</a>}
  </div>;
}
