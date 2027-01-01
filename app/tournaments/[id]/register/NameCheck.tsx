"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { IsThisYou, similarNames, type SimilarName } from "@/components/NameNotFound";
import { withoutTitle } from "@/lib/register-form.mjs";
import { Avatar, Ico, Label, Note, Section, inputCls } from "./parts";

export type Found = { go_id: string; full_name: string; rank: string | null; photo: string | null; institution: string | null; events: number; wins: number; losses: number };

async function lookUp(query: string): Promise<Found[] | null> {
  const r = await Promise.resolve(staffDb()?.rpc("gt_register_search_v1", { p_query: query })).catch(() => null);
  return r && !r.error ? ((r.data ?? []) as Found[]) : null;
}

/** มีรายชื่อแล้ว เข้าโปรไฟล์อย่างไร + ชื่อสะกดผิดแก้ที่ไหน. Links open a new tab so the form is not lost. */
export function ProfileHelp() {
  return (
    <div className="space-y-2">
      <details className="rounded-2xl border-2 border-[var(--gt-line)] bg-[var(--gt-surface)]">
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3 font-semibold text-[var(--gt-cta)]"><Ico name="person" />วิธีเข้าโปรไฟล์ของนักกีฬา<span aria-hidden="true" className="ml-auto">▾</span></summary>
        <ol className="list-decimal space-y-2 px-3 pb-3 pl-8">
          <li>เปิดหน้า <b>เข้าสู่ระบบ</b></li>
          <li>พิมพ์ชื่อ-นามสกุล แล้วเลือกชื่อของคุณ</li>
          <li>ใส่รหัสผ่าน<span className="block text-sm text-[var(--gt-muted)]">เข้าครั้งแรก ใช้รหัสเริ่มต้นที่ครูหรือผู้จัดแจ้ง</span></li>
          <li>กด <b>บัญชีของฉัน</b> เพื่อดูโปรไฟล์</li>
        </ol>
        <div className="grid grid-cols-2 gap-2 px-3 pb-3">
          <Link href="/login?next=/account" target="_blank" className="gt-cta-btn inline-flex min-h-12 items-center justify-center px-2 text-center">เข้าสู่ระบบ</Link>
          <Link href="/login/guide" target="_blank" className="gt-outline-btn inline-flex min-h-12 items-center justify-center px-2 text-center font-semibold">ดูวิธีแบบมีภาพ</Link>
        </div>
      </details>
      <div className="rounded-2xl border border-[var(--gt-warn)] bg-[var(--gt-warn-soft)] p-3">
        <p className="font-bold text-[var(--gt-warn)]">ชื่อหรือนามสกุลสะกดผิด?</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-[15px]">
          <li><b>สมัครต่อได้เลย</b> ไม่ต้องสมัครใหม่</li>
          <li>แก้ชื่อเองได้ในโปรไฟล์ หลังเข้าสู่ระบบ</li>
          <li>ควรแก้ก่อนวันแข่ง เพราะใช้ชื่อนี้ในใบประกาศ</li>
        </ul>
      </div>
    </div>
  );
}

/**
 * ขั้นที่ 1 เช็กชื่อ: people don't know whether they are already in the system, so nobody is asked to choose.
 * Exact name → "มีรายชื่อแล้ว" · close spelling → "ใช่คุณไหมคะ?" · nothing → sign up as new.
 */
export default function NameCheck({ first, last, onName, onExisting, onNew }: {
  first: string; last: string; onName: (first: string, last: string) => void;
  onExisting: (f: Found) => void; onNew: (first: string, last: string, notMe: string[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<{ kind: "found" | "namesakes"; people: Found[] } | { kind: "similar"; people: SimilarName[] } | { kind: "none" } | null>(null);
  const [notMe, setNotMe] = useState<string[]>([]);
  // The answer appears under the form: bring it into view on a phone.
  const answer = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) answer.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [result]);
  const f = withoutTitle(first), l = last.trim().replace(/\s+/g, " ");
  const name = `${f} ${l}`;

  const edit = (a: string, b: string) => { onName(a, b); setResult(null); setMsg(""); setNotMe([]); };
  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f || !l) return setMsg("กรอกทั้งชื่อ และนามสกุล");
    setBusy(true); setMsg(""); setNotMe([]);
    const exact = await lookUp(name);
    const close = exact && !exact.length ? await similarNames(name) : [];
    setBusy(false);
    if (!exact) return setMsg("เช็กชื่อไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดอีกครั้ง");
    setResult(exact.length ? { kind: "found", people: exact } : close.length ? { kind: "similar", people: close } : { kind: "none" });
  };
  const pick = async (p: SimilarName) => {
    setBusy(true);
    const hit = (await lookUp(p.name))?.find((x) => x.go_id === p.go_id);
    setBusy(false);
    if (hit) { setResult({ kind: "found", people: [hit] }); setMsg(""); } else setMsg("โหลดข้อมูลไม่สำเร็จ กรุณากดอีกครั้ง");
  };
  const byFirstName = async () => {
    setBusy(true);
    const rows = await lookUp(f);
    setBusy(false);
    if (!rows) return setMsg("ค้นหาไม่สำเร็จ กรุณากดอีกครั้ง");
    if (!rows.length) return setMsg(`ไม่พบคนชื่อ “${f}” ในระบบ กดสมัครใหม่ได้เลย`);
    setMsg(""); setResult({ kind: "namesakes", people: rows });
  };
  const asNew = (ids: string[] = []) => onNew(f, l, [...notMe, ...ids]);

  return (
    <>
      <Section icon="search" title="เช็กชื่อก่อนสมัคร">
        <ul className="list-disc space-y-1 pl-5">
          <li>พิมพ์<b>ชื่อและนามสกุลของนักกีฬา</b></li>
          <li>ไม่รู้ว่าเคยมีข้อมูลหรือไม่ ไม่เป็นไร <b>ระบบเช็กให้</b></li>
        </ul>
        <form onSubmit={check} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label text="ชื่อ (ไม่ต้องใส่คำนำหน้า)" required htmlFor="fn" /><input id="fn" value={first} onChange={(e) => edit(e.target.value, last)} maxLength={60} autoComplete="off" className={`${inputCls} !text-lg`} /></div>
            <div><Label text="นามสกุล" required htmlFor="ln" /><input id="ln" value={last} onChange={(e) => edit(first, e.target.value)} maxLength={60} autoComplete="off" className={`${inputCls} !text-lg`} /></div>
          </div>
          {msg && <p role="alert"><Note tone="bad">{msg}</Note></p>}
          <button type="submit" disabled={busy} className="gt-cta-btn min-h-14 w-full text-xl disabled:opacity-60">{busy ? "กำลังเช็กชื่อ…" : "เช็กชื่อ"}</button>
        </form>
      </Section>

      <div ref={answer} aria-live="polite" className="scroll-mt-20 space-y-4">
        {result?.kind === "similar" && <IsThisYou key={name} name={name} people={result.people} onYes={(p) => void pick(p)} onNone={(ids) => { setNotMe(ids); setResult({ kind: "none" }); }} />}

        {(result?.kind === "found" || result?.kind === "namesakes") && (
          <section className="gt-card overflow-hidden border-2 border-[var(--gt-ok)]">
            <div className="flex items-center gap-3 bg-[var(--gt-win-bg)] px-4 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--gt-ok)] text-white"><Ico name={result.kind === "found" ? "check" : "search"} className="h-6 w-6" /></span>
              <h2 className="text-xl font-bold text-[var(--gt-win-ink)]">{result.kind === "found" ? "มีรายชื่อในระบบแล้ว" : `คนที่ชื่อ “${f}”`}</h2>
            </div>
            <div className="space-y-3 p-4">
              <p className="font-semibold">{result.people.length > 1 ? "คนไหนคือนักกีฬาที่จะสมัคร? แตะชื่อได้เลย" : "ใช่นักกีฬาคนนี้ไหมคะ?"}</p>
              {result.people.map((p) => (
                <div key={p.go_id} className="rounded-2xl border-2 border-[var(--gt-cta)] p-3">
                  <div className="flex items-center gap-3">
                    <Avatar src={p.photo} className="h-16 w-16" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-lg font-bold leading-snug">{p.full_name}</p>
                      <p className="text-sm text-[var(--gt-muted)]">{[p.institution, p.rank].filter(Boolean).join(" · ") || "ยังไม่มีข้อมูลสถาบัน"}</p>
                      <p className="text-sm text-[var(--gt-muted)]">รหัส {p.go_id}{p.events ? ` · เคยแข่ง ${p.events} งาน` : ""}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => onExisting(p)} className="gt-cta-btn mt-3 min-h-14 w-full text-lg">ใช่ สมัครด้วยชื่อนี้ →</button>
                </div>
              ))}
              <button type="button" onClick={() => asNew(result.people.map((p) => p.go_id))} className="gt-outline-btn min-h-12 w-full px-3 font-semibold">ไม่ใช่ เป็นคนละคน · สมัครใหม่</button>
              {result.kind === "found" && <ProfileHelp />}
            </div>
          </section>
        )}

        {result?.kind === "none" && (
          <section className="gt-card overflow-hidden border-2 border-[var(--gt-cta)]">
            <div className="bg-[var(--gt-cta-soft)] px-4 py-3"><h2 className="text-xl font-bold text-[var(--gt-cta)]">ยังไม่มีชื่อนี้ในระบบ</h2></div>
            <div className="space-y-3 p-4">
              <p className="text-lg font-bold">{name}</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>ถ้าแข่งครั้งแรก กด <b>สมัครใหม่</b> ได้เลย</li>
                <li>ระบบจะสร้างโปรไฟล์ให้ เมื่อผู้จัดอนุมัติใบสมัคร</li>
              </ul>
              <button type="button" onClick={() => asNew()} className="gt-cta-btn min-h-14 w-full text-lg">สมัครใหม่ →</button>
              <button type="button" disabled={busy} onClick={() => void byFirstName()} className="gt-outline-btn min-h-12 w-full px-3 font-semibold disabled:opacity-60">เคยแข่งแล้ว · ค้นด้วยชื่ออย่างเดียว</button>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
