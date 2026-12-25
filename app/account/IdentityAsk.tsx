"use client";

/* "ผลแข่งนี้เป็นของคุณไหม" — asked when results under the same name may belong to this athlete (design approved 19 ธ.ค. 2569).
   Written for people who are afraid to press: one question per screen, big buttons, "not sure" is always allowed,
   nothing is sent before the review step, and the answer can be changed later. Nothing here asks for a password or money. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { FirstNameOnly, isFirstNameOnly } from "@/components/FirstNameOnly";
import { ANSWER_LABEL, eventFacts, type Answer, type AskEvent } from "@/lib/identity-ask";

export type IdentityQuestion = { id: number; name: string; other_name?: string | null; events: AskEvent[]; status: "open" | "yes" | "no" | "review"; answers: Answer[] | null };
type Step = number | "check" | "done";

const gold = "min-h-[60px] w-full rounded-2xl bg-[#ffd34d] px-4 text-xl font-bold! text-[#3d2c00] disabled:opacity-60";
const outline = "min-h-[52px] w-full rounded-2xl border-2 border-[#2f6fc4] bg-white px-4 text-lg font-semibold text-[#0b3d91]";
const choice = "flex min-h-[62px] w-full items-center gap-3.5 rounded-2xl border-[3px] px-4 py-2 text-left text-[21px] font-bold!";
const Icon = ({ d }: { d: string }) => <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={d} /></svg>;

export default function IdentityAsk({ question: q }: { question: IdentityQuestion }) {
  const n = q.events.length;
  // ชื่อในผลแข่งเขียนไม่เหมือนชื่อในโปรไฟล์ (สะกดต่าง หรือเขียนอังกฤษ)
  const spelled = q.other_name && q.other_name !== q.name ? q.other_name : "";
  const firstOnly = isFirstNameOnly(q.other_name);
  const [step, setStep] = useState<Step | null>(null);
  const [answers, setAnswers] = useState<(Answer | null)[]>(() => (q.answers?.length === n ? q.answers : q.events.map(() => null)));
  const [editing, setEditing] = useState(false);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const open = step !== null;

  useEffect(() => { const d = box.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  useEffect(() => { if (step !== null) { box.current?.scrollTo(0, 0); top.current?.focus(); } }, [step]);

  const answer = (i: number, v: Answer) => {
    const next = answers.slice(); next[i] = v;
    setAnswers(next); setStep(editing || i + 1 >= n ? "check" : i + 1); setEditing(false);
  };
  const back = (i: number) => { if (editing) { setEditing(false); setStep("check"); } else setStep(i ? i - 1 : null); };
  const send = async () => {
    setBusy(true); setError("");
    const r = await Promise.resolve(staffDb()!.rpc("gt_answer_identity_question_v1", { p_id: q.id, p_answers: answers })).catch(() => null);
    setBusy(false);
    if (!r || r.error || !r.data?.ok) {
      setError(/CLOSED/.test(r?.error?.message ?? "") ? "เรื่องนี้ครูตรวจเรียบร้อยแล้วค่ะ ไม่ต้องตอบเพิ่ม" : "ยังส่งไม่ได้ค่ะ คำตอบของคุณยังอยู่ ลองกดส่งอีกครั้งนะคะ");
      return;
    }
    setResult(r.data.status as string); setStep("done");
  };
  const close = () => { if (result) window.location.reload(); else { setEditing(false); setStep(null); } };
  const all = n > 1 ? `ผลแข่งทั้ง ${n} งาน` : "ผลแข่งงานนี้";
  const done = result === "yes" ? [`${all}เป็นของคุณ`, "เรารวมไว้ในโปรไฟล์ของคุณแล้ว ไม่ต้องทำอะไรเพิ่มค่ะ"]
    : result === "no" ? [`${all}ไม่ใช่ของคุณ`, "เราจะแยกไว้ ไม่นำมารวมกับโปรไฟล์ของคุณค่ะ"]
    : ["เดี๋ยวครูช่วยเช็คให้ค่ะ", "ระหว่างนี้ใช้เว็บได้ตามปกติ ไม่ต้องทำอะไรเพิ่ม"];

  let screen: ReactNode = null;
  if (typeof step === "number") {
    const ev = q.events[step];
    screen = <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => back(step)} className="min-h-11 pr-4 text-[17px] font-semibold text-[#0b3d91]">‹ ย้อนกลับ</button>
        {n > 1 && <span className="text-[17px] font-semibold text-[#41556f]">ข้อ {step + 1} จาก {n}</span>}
      </div>
      <h2 className="text-2xl font-bold leading-snug">{q.name}<br />เคยไปแข่งงานนี้ไหมคะ?</h2>
      {firstOnly && <p className="rounded-[14px] bg-[#fff3cf] px-3.5 py-2.5 text-lg leading-snug text-[#5c430c]">ในผลแข่งมีชื่อ <b className="break-words">“{q.other_name}”</b> แต่ไม่มีนามสกุล</p>}
      {spelled && !firstOnly && <p className="rounded-[14px] bg-[#fff3cf] px-3.5 py-2.5 text-lg leading-snug text-[#5c430c]">ในผลแข่งเขียนว่า<br /><b className="break-words">{spelled}</b></p>}
      <div className="rounded-[20px] border-[3px] border-[#2f6fc4] bg-white px-4 pb-2 pt-3.5 text-[17px] leading-normal">
        <p className="break-words pb-2 text-xl font-bold leading-snug">{ev.title}</p>
        <dl className="m-0">{eventFacts(ev).map(([k, v]) => <div key={k} className="flex gap-3 border-t border-[#d4e3f6] py-[7px]"><dt className="w-[72px] shrink-0 text-[#41556f]">{k}</dt><dd className="m-0 min-w-0 flex-1 break-words font-semibold">{v}</dd></div>)}</dl>
      </div>
      <div className="flex flex-col gap-2.5">
        <button type="button" onClick={() => answer(step, "yes")} className={`${choice} border-[#2f9e57] bg-[#e5f5ea] text-[#14532d]`}><Icon d="M5 13l4.5 4.5L19 7" />{ANSWER_LABEL.yes}</button>
        <button type="button" onClick={() => answer(step, "no")} className={`${choice} border-[#d0637a] bg-[#fdeef1] text-[#7a1f33]`}><Icon d="M7 7l10 10M17 7L7 17" />{ANSWER_LABEL.no}</button>
        <button type="button" onClick={() => answer(step, "sibling")} className={`${choice} border-[#c79a2b] bg-[#fff9e8] text-[#5c430c]`}><Icon d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5s5 2 5 5M14 14.3c3-.9 7 .9 7 4.7" />{ANSWER_LABEL.sibling}</button>
        <button type="button" onClick={() => answer(step, "unsure")} className={`${choice} border-[#8fb6e8] bg-white text-[#0b3d91]`}><Icon d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3M12 18.5v.1" />จำไม่ได้ / ไม่แน่ใจ</button>
      </div>
      <p className="text-center text-[17px] font-semibold text-[#41556f]">กดผิดไม่เป็นไร แก้ได้ค่ะ</p>
    </div>;
  } else if (step === "check") screen = <div className="flex flex-col gap-4 pt-2">
    <h2 className="text-[25px] font-bold leading-snug">ดูอีกครั้งก่อนส่งนะคะ</h2>
    {q.events.map((e, i) => <div key={e.event_id} className="flex items-center gap-3 rounded-[18px] border-2 border-[#8fb6e8] bg-white px-4 py-3.5">
      <div className="min-w-0 flex-1"><p className="break-words text-[17px] leading-snug text-[#41556f]">{e.title}</p><p className="text-[21px] font-bold">{answers[i] ? ANSWER_LABEL[answers[i]] : "ยังไม่ได้ตอบ"}</p></div>
      <button type="button" aria-label={`แก้คำตอบ ${e.title}`} onClick={() => { setEditing(true); setStep(i); }} className="min-h-12 shrink-0 rounded-[14px] border-2 border-[#2f6fc4] bg-white px-4 text-lg font-semibold text-[#0b3d91]">แก้</button>
    </div>)}
    {error && <p role="alert" className="rounded-2xl bg-[#fff3cf] p-3.5 text-lg font-semibold text-[#5c430c]">{error}</p>}
    <button type="button" disabled={busy || answers.some((a) => !a)} onClick={() => void send()} className={gold}>{busy ? "กำลังส่ง…" : "ถูกแล้ว ส่งคำตอบ"}</button>
    <button type="button" disabled={busy} onClick={close} className={outline}>ยังไม่ส่ง กลับหน้าโปรไฟล์</button>
    <p className="text-center text-[17px] text-[#41556f]">ส่งแล้วก็ยังกลับมาเปลี่ยนได้</p>
  </div>;
  else if (step === "done") screen = <div className="flex flex-col items-center gap-4 pt-6 text-center" role="status">
    <svg aria-hidden="true" width="92" height="92" viewBox="0 0 92 92"><circle cx="46" cy="46" r="43" fill="#0b3d91" stroke="#d4a634" strokeWidth="5" /><path d="M27 47l13 13 25-27" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    <h2 className="text-[28px] font-bold">ขอบคุณค่ะ</h2>
    <p className="text-xl font-semibold leading-relaxed">{done[0]}</p>
    <p className="text-lg leading-relaxed text-[#41556f]">{done[1]}</p>
    <button type="button" onClick={close} className={gold}>ไปหน้าโปรไฟล์</button>
    <button type="button" onClick={() => setStep("check")} className={outline}>เปลี่ยนคำตอบ</button>
  </div>;

  return <>
    {q.status === "open" ? <section aria-labelledby="identity-ask-h" className="mx-auto flex w-full max-w-xl flex-col gap-3.5 rounded-[22px] border-[3px] border-[#d4a634] bg-white p-5 text-[#0f3570]">
      <h2 id="identity-ask-h" className="text-[25px] font-bold leading-snug">ขอถามนิดเดียวค่ะ</h2>
      {firstOnly ? <FirstNameOnly title={q.events[0].title} date={q.events[0].date} division={q.events[0].divisions[0]?.name} name={q.other_name!} /> : <p className="text-lg leading-relaxed text-[#173f73]">เราเจอผลแข่งหมากล้อม {n} งาน {spelled ? <>ของชื่อ <b className="inline-block">{spelled}</b> ใช่คุณไหมคะ? อาจแค่เขียนชื่อผิด หรือเป็นคนละคนก็ได้</> : <>ที่ใช้ชื่อ <b className="inline-block">{q.name}</b> เหมือนกัน แต่ไม่แน่ใจว่าเป็นคนเดียวกันไหม เพราะบางทีก็มีคนชื่อซ้ำกัน</>}</p>}
      <p className="rounded-[14px] bg-[#e5f5ea] px-3.5 py-3 text-lg font-semibold leading-normal text-[#14532d]">คุณไม่ได้ทำอะไรผิดค่ะ<br />แค่ช่วยบอกเราว่าใช่หรือไม่ใช่</p>
      {later ? <p role="status" className="py-2 text-center text-[17px] font-semibold">ได้ค่ะ ใช้เว็บต่อได้ตามปกติ</p> : <>
        <button type="button" onClick={() => setStep(0)} className={gold}>เริ่มตอบ {n} ข้อ</button>
        <button type="button" onClick={() => setLater(true)} className={outline}>ไว้วันหลังก็ได้</button>
      </>}
      <p className="text-center text-base leading-relaxed text-[#41556f]">ไม่ถามรหัสผ่าน ไม่ถามเรื่องเงิน<br />ผลแข่งของคุณไม่หายไปไหน</p>
    </section> : <section className="gt-card flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="min-w-0 flex-1 basis-52">{q.status === "review" ? "ได้รับคำตอบเรื่องผลแข่งชื่อซ้ำแล้วค่ะ ครูกำลังช่วยเช็คให้" : "ได้รับคำตอบเรื่องผลแข่งชื่อซ้ำแล้ว ขอบคุณค่ะ"}</p>
      <button type="button" onClick={() => setStep("check")} className="gt-outline-btn min-h-12 px-4 font-semibold">ดูหรือเปลี่ยนคำตอบ</button>
    </section>}
    <dialog ref={box} aria-label="คำถามเรื่องผลแข่งขัน" onCancel={(e) => { e.preventDefault(); if (!busy) close(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-0 bg-[#f3f9ff] p-0 text-[#0f3570]">
      <div className="border-b-[3px] border-[#d4a634] bg-[#0b3d91] py-4 text-center text-lg font-bold text-white">GO TOURNAMENT</div>
      <div ref={top} tabIndex={-1} className="mx-auto w-full max-w-xl px-5 pb-10 pt-4 outline-none">{screen}</div>
    </dialog>
  </>;
}
