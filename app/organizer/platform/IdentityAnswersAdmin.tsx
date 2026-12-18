"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "../_lib/staff";
import { ANSWER_LABEL, eventFacts, type Answer, type AskEvent } from "@/lib/identity-ask";

type Status = "open" | "yes" | "no" | "review" | "same" | "different";
type Item = { id: number; name: string; keep: string; other: string; events: AskEvent[]; answers: Answer[] | null; answered_at: string | null; review_only: boolean; merge_error: string | null; merged: boolean; status: Status; signed_in: boolean };

const BADGE: Record<Status, [string, string]> = {
  review: ["รอครูเช็ค", "bg-[#fff3cf] text-[#5c430c]"], open: ["ยังไม่ตอบ", "bg-[#e3edf9] text-[#0f3570]"],
  yes: ["ใช่ทั้งหมด", "bg-[#e5f5ea] text-[#14532d]"], same: ["คนเดียวกัน", "bg-[#e5f5ea] text-[#14532d]"],
  no: ["ไม่ใช่", "bg-[#fdeef1] text-[#7a1f33]"], different: ["คนละคน", "bg-[#fdeef1] text-[#7a1f33]"],
};
const ERRORS: Record<string, string> = {
  DROP_HAS_ACCOUNT: "ทั้งสองรหัสมีบัญชีเข้าเว็บ ระบบจึงรวมเองไม่ได้ ต้องเลือกก่อนว่าจะใช้บัญชีไหนต่อ",
  SAME_DIVISION_CONFLICT: "สองรหัสนี้เคยลงรุ่นเดียวกันในงานเดียวกัน จึงไม่น่าใช่คนเดียวกัน ระบบไม่รวมให้",
  NAME_MISMATCH: "ชื่อของสองรหัสไม่ตรงกันแล้ว ระบบไม่รวมให้", ELO_CONFLICT: "สองรหัสมีคะแนน ELO ทั้งคู่ ต้องจัดการคะแนนก่อนรวม",
  ALREADY_MERGED: "หนึ่งในสองรหัสนี้ถูกรวมกับรหัสอื่นไปแล้ว",
};
const explain = (m: string | null | undefined) => Object.entries(ERRORS).find(([k]) => m?.includes(k))?.[1];

function summary(it: Item): string {
  if (it.status === "open") return it.signed_in ? "ระบบจะถามเมื่อเข้าหน้าโปรไฟล์ของตัวเอง" : "ยังไม่เคยเข้าเว็บ ให้ครูผู้สอนหรือผู้ปกครองช่วยถามได้";
  if (it.status === "yes") return "ระบบรวมให้แล้ว ถ้ามีคนแย้งแยกกลับได้";
  if (it.status === "same") return "ครูยืนยันแล้ว ระบบรวมให้แล้ว แยกกลับได้";
  if (it.status === "no") return "ระบบแยกไว้ให้แล้ว และจะไม่ถามซ้ำ";
  if (it.status === "different") return "แยกเป็นสองคน และจะไม่ถามซ้ำ";
  const n = (v: Answer) => it.answers?.filter((a) => a === v).length ?? 0;
  const parts = [n("yes") && `เคยไป ${n("yes")} งาน`, n("no") && `ไม่เคยไป ${n("no")} งาน`, n("unsure") && `ไม่แน่ใจ ${n("unsure")} งาน`].filter(Boolean);
  return `ตอบว่า${parts.join(" · ")}${it.review_only ? " · ทั้งสองรหัสมีบัญชี" : ""}`;
}

/** Answers to "is this result yours?" — the owner decides only what the athlete could not answer. */
export default function IdentityAnswersAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ id: number; same: boolean } | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await staffDb()!.rpc("gt_admin_identity_questions_v1");
    if (error) setMsg("โหลดคำตอบไม่สำเร็จ กรุณาลองใหม่");
    setItems(error ? [] : (data as Item[]) ?? []);
  }, []);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const decide = async (it: Item, same: boolean) => {
    setBusy(it.id); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_admin_identity_decide_v1", { p_id: it.id, p_same: same });
    setBusy(null); setConfirm(null);
    if (error || !data?.ok) { setMsg(explain(error?.message) ?? "บันทึกไม่สำเร็จ ข้อมูลยังไม่เปลี่ยน กรุณาลองใหม่"); return; }
    setMsg(same ? `รวมผลแข่งของ ${it.name} เป็นคนเดียวกันแล้ว` : `แยก ${it.name} เป็นคนละคนแล้ว`);
    await load();
  };
  const copy = async (it: Item) => {
    const text = `สวัสดีค่ะ ขอถามเรื่องผลแข่งหมากล้อมของ ${it.name} นิดเดียวค่ะ\n\nเคยไปแข่งงานนี้ไหมคะ\n${it.events.map((e) => `• ${e.title}\n${eventFacts(e).map(([k, v]) => `  ${k}: ${v}`).join("\n")}`).join("\n")}\n\nตอบกลับได้เลยค่ะว่า เคยไป / ไม่เคยไป / จำไม่ได้\n(มีคนชื่อซ้ำกัน เราแค่อยากให้ผลแข่งอยู่กับเจ้าของค่ะ)`;
    try { await navigator.clipboard.writeText(text); setMsg(`คัดลอกข้อความของ ${it.name} แล้ว นำไปวางใน LINE ได้เลย`); } catch { setMsg("คัดลอกไม่สำเร็จ ลองอีกครั้ง"); }
  };
  const btn = "gt-outline-btn inline-flex min-h-12 flex-1 basis-36 items-center justify-center px-3 font-semibold";

  return (
    <section id="identity-answers" className="gt-card scroll-mt-24 space-y-3 p-4" aria-labelledby="identity-answers-h">
      <h2 id="identity-answers-h" className="text-xl font-bold">คำตอบจากนักกีฬา</h2>
      <p className="text-sm text-[var(--gt-muted)]">ผลแข่งที่ชื่อเหมือนกัน ระบบถามเจ้าของบัญชีว่าเป็นของตัวเองไหม · ครูตัดสินเฉพาะที่ขึ้นว่า “รอครูเช็ค” · ทุกการรวมแยกกลับได้</p>
      {items === null ? <p className="text-[var(--gt-muted)]">กำลังโหลด…</p> : items.length === 0 ? <p className="text-[var(--gt-muted)]">ยังไม่มีคำถาม</p> : <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((it) => {
          const asking = confirm?.id === it.id ? confirm : null;
          return <li key={it.id} className="space-y-2 rounded-2xl border-2 border-[var(--gt-line)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-lg">{it.name}</b><span className={`rounded-full px-3 py-0.5 text-sm font-bold ${BADGE[it.status][1]}`}>{BADGE[it.status][0]}</span></div>
            <p>{summary(it)}</p>
            {it.merge_error && it.status === "review" && <p className="text-sm">{explain(it.merge_error) ?? "ระบบรวมเองไม่ได้ ขอให้ครูตรวจก่อน"}</p>}
            <details><summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">ดูผลแข่งที่ถาม ({it.events.length} งาน)</summary>
              <ul className="space-y-2 pb-1">{it.events.map((e, i) => <li key={e.event_id} className="rounded-xl bg-[var(--gt-surface-2)] p-3 text-sm"><b>{e.title}</b>{it.answers?.[i] && <span> — {ANSWER_LABEL[it.answers[i]]}</span>}{eventFacts(e).map(([k, v]) => <span key={k} className="block">{k}: {v}</span>)}</li>)}</ul>
              <p className="text-sm">บัญชี: {it.keep} · รหัสที่ถาม: {it.other}</p></details>
            {asking ? <div className="space-y-2 rounded-xl bg-[var(--gt-cta-soft)] p-3">
              <p className="font-semibold">{asking.same ? `รวมผลแข่งของ ${it.other} เข้ากับ ${it.name} (${it.keep}) ใช่ไหมคะ` : it.merged ? `แยกผลแข่งกลับเป็น 2 รหัส ใช่ไหมคะ` : `ให้ ${it.keep} กับ ${it.other} เป็นคนละคน ใช่ไหมคะ`}</p>
              <div className="flex flex-wrap gap-2"><button type="button" disabled={busy !== null} onClick={() => void decide(it, asking.same)} className="gt-cta-btn min-h-12 flex-1 basis-36 px-3 font-semibold">{busy === it.id ? "กำลังบันทึก…" : "ใช่"}</button><button type="button" disabled={busy !== null} onClick={() => setConfirm(null)} className={btn}>ยังไม่ทำ</button></div>
            </div> : <div className="flex flex-wrap gap-2">
              {it.status === "review" && <><button type="button" onClick={() => setConfirm({ id: it.id, same: true })} className="gt-cta-btn min-h-12 flex-1 basis-36 px-3 font-semibold">คนเดียวกัน</button><button type="button" onClick={() => setConfirm({ id: it.id, same: false })} className={btn}>คนละคน</button></>}
              {it.merged && <><Link href={`/athletes/history/${it.keep}`} className={btn}>ดูโปรไฟล์</Link><button type="button" onClick={() => setConfirm({ id: it.id, same: false })} className={btn}>แยกกลับ</button></>}
              {(it.status === "no" || it.status === "different") && <Link href={`/athletes/history/${it.other}`} className={btn}>ดูผลแข่งที่แยกไว้</Link>}
              {it.status === "open" && <button type="button" onClick={() => void copy(it)} className={btn}>คัดลอกข้อความส่ง LINE</button>}
            </div>}
          </li>;
        })}
      </ul>}
      {msg && <p role="status" className="rounded-xl bg-[var(--gt-cta-soft)] p-3">{msg}</p>}
    </section>
  );
}
