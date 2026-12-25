"use client";

import Link from "next/link";
import { useState } from "react";
import { setRemember, staffDb } from "@/app/organizer/_lib/staff";
import { authErrorMessage } from "@/lib/auth-routing.mjs";
import { callAthlete, identifierKind } from "@/lib/athlete-auth.mjs";
import { Field, FormError, FormNote, PasswordField } from "@/app/login/_ui/fields";
import NameNotFound, { IsThisYou, similarNames, type SimilarName } from "@/components/NameNotFound";

type Found = { go_id: string; full_name: string; rank: string | null; dan: boolean; has_password: boolean };

async function byFirstName(name: string): Promise<SimilarName[]> {
  const r = await Promise.resolve(staffDb()?.rpc("gt_register_search_v1", { p_query: name })).catch(() => null);
  return ((r?.data ?? []) as { go_id: string; full_name: string; events: number }[]).map((x) => ({ go_id: x.go_id, name: x.full_name, how: "first", events: x.events }));
}

/**
 * Athlete sign-up without e-mail: find yourself in the site owner's register by full name (or GO ID),
 * dan players confirm their dan number, then set a password. Sign-in afterwards with GO ID / dan number / name.
 */
export default function AthleteSignup() {
  const [who, setWho] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [missing, setMissing] = useState("");
  const [choices, setChoices] = useState<SimilarName[]>([]);
  // ยังไม่เคยแข่ง: ชื่อ → ถามชื่อใกล้เคียง → ตั้งรหัส → ออก GO ID ตอนกดสร้างบัญชี
  const [fresh, setFresh] = useState<{ name: string; foreign: boolean; notMe: string[]; step: "name" | "ask" | "password"; people: SimilarName[] } | null>(null);
  const [dan, setDan] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ go_id: string; full_name: string } | null>(null);

  const lookup = async (text: string) => {
    setError(""); setFound(null); setMissing(""); setFresh(null); setChoices([]);
    const k = identifierKind(text);
    const plain = text.replace(/\s+/g, " ").trim();
    if (k === "unknown" && plain.length >= 2) { // ชื่อจริงอย่างเดียว
      setBusy(true);
      const people = await byFirstName(plain);
      setBusy(false);
      if (people.length) setChoices(people); else setMissing(plain);
      return;
    }
    if (k !== "name" && k !== "go") return setError("กรุณาพิมพ์ชื่อ หรือรหัส GO");
    setBusy(true);
    const r = await callAthlete("search", k === "go" ? { identifier: text } : { name: text.replace(/\s+/g, " ").trim() });
    setBusy(false);
    if (!r.ok) return setError(r.data?.message ?? "ค้นหาไม่สำเร็จ");
    const list = (r.data?.athletes ?? []) as Found[];
    if (!list.length) return setMissing(text.replace(/\s+/g, " ").trim());
    if (list.length > 1) return setChoices(list.map((x) => ({ go_id: x.go_id, name: x.full_name, how: "same", events: 0 })));
    setFound(list[0]);
  };
  const search = (e: React.FormEvent) => { e.preventDefault(); void lookup(who); };
  const isMe = (p: SimilarName) => { setWho(p.go_id); void lookup(p.go_id); };
  const startNew = (notMe: string[]) => {
    const latin = /^[A-Za-z .'-]+$/.test(missing);
    setFresh({ name: identifierKind(missing) === "name" ? missing : "", foreign: latin && fresh?.foreign === true, notMe, step: "name", people: [] }); setMissing(""); setError("");
  };
  const checkNew = async (e: React.FormEvent) => {
    e.preventDefault(); if (!fresh) return;
    const name = fresh.name.replace(/\s+/g, " ").trim();
    if (!name.includes(" ")) return setError("กรุณาพิมพ์ชื่อและนามสกุล เว้นวรรคระหว่างกัน");
    if (fresh.foreign ? /[^A-Za-z .'-]/.test(name) : !/^[ก-๏ .'-]+$/.test(name)) return setError(fresh.foreign ? "Please type your name in English" : "กรุณาพิมพ์ชื่อ–นามสกุลภาษาไทย");
    setBusy(true); setError("");
    const people = (await similarNames(name)).filter((p) => !fresh.notMe.includes(p.go_id));
    setBusy(false); setFresh({ ...fresh, name, people, step: people.length ? "ask" : "password" });
  };

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!found && !fresh) return;
    setError("");
    if (found?.dan && !dan.trim()) return setError("กรุณากรอกเลขทะเบียนดั้ง");
    if (pw.length < 8) return setError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
    if (pw !== pw2) return setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
    if (!agree) return setError("กรุณายืนยันว่าเป็นนักกีฬาคนนี้ (หรือผู้ปกครอง)");
    const db = staffDb();
    if (!db) return setError("ระบบยังไม่พร้อม กรุณาลองใหม่ภายหลัง");
    setBusy(true);
    let me = found;
    if (!me) {
      const made = await Promise.resolve(db.rpc("gt_new_person_v1", { p_name: fresh!.name, p_foreign: fresh!.foreign, p_not_me: fresh!.notMe })).catch(() => null);
      if (made?.data?.error === "SIMILAR") { setBusy(false); setFresh({ ...fresh!, step: "ask", people: (made.data.similar as SimilarName[]).filter((p) => !fresh!.notMe.includes(p.go_id)) }); return; }
      if (!made?.data?.ok) { setBusy(false); return setError(/[ก-๙]/.test(made?.error?.message ?? "") ? made!.error!.message : "สมัครไม่สำเร็จ ลองอีกครั้งนะคะ"); }
      me = { go_id: made.data.go_id, full_name: made.data.full_name, rank: null, dan: false, has_password: false };
      setFound(me); // กดซ้ำหลังเน็ตหลุด จะไม่ออกไอดีเพิ่ม
    }
    const r = await callAthlete("register", { identifier: me.go_id, dan_number: dan, password: pw, confirm_password: pw2, confirmed: true });
    if (!r.ok || !r.data?.session) { setBusy(false); return setError(r.data?.message ?? "สมัครไม่สำเร็จ"); }
    setRemember(true);
    const { error: err } = await db.auth.setSession(r.data.session);
    setBusy(false);
    if (err) return setError(authErrorMessage(err.message));
    if (fresh?.foreign) await Promise.resolve(db.rpc("gt_my_name_settings_save_v1", { p_foreign: true, p_name: me.full_name, p_name_en: me.full_name, p_both: false })).catch(() => null);
    setDone({ go_id: r.data.go_id, full_name: r.data.full_name ?? me.full_name });
  };

  if (done) {
    return (
      <div className="space-y-4">
        <h2 className="text-2xl font-bold">สมัครสำเร็จ</h2>
        <FormNote text={`ยินดีต้อนรับ ${done.full_name}`} />
        <div className="rounded-2xl border-2 border-[var(--gt-cta)] bg-[var(--gt-cta-soft)] p-4 text-center">
          <p className="text-sm text-[var(--gt-muted)]">รหัส GO ของคุณ (ใช้เข้าสู่ระบบ)</p>
          <p className="gt-num mt-1 text-3xl font-bold tracking-wide text-[var(--gt-cta)]">{done.go_id}</p>
          <p className="mt-2 text-sm">ครั้งต่อไปเข้าสู่ระบบด้วย รหัส GO{found?.dan ? " หรือเลขดั้ง" : ""} หรือชื่อ-นามสกุล + รหัสผ่านที่เพิ่งตั้ง</p>
        </div>
        <Link href="/account" className="gt-cta-btn flex min-h-12 items-center justify-center">ไปหน้าบัญชีของฉัน</Link>
      </div>
    );
  }

  return (
    <div>
      {!found && fresh?.step === "name" ? (
        <form onSubmit={checkNew} noValidate className="space-y-4">
          <h2 className="text-xl font-bold">สมัครใหม่</h2>
          <Field label={fresh.foreign ? "Full name in English" : "ชื่อ–นามสกุล ภาษาไทย"} icon="person" value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })}
            placeholder={fresh.foreign ? "Name Surname" : "เช่น สมชาย ใจดี"} hint={fresh.foreign ? "As in your passport" : "ไม่ต้องใส่ ด.ช. ด.ญ. นาย นางสาว"} autoComplete="name" maxLength={100} />
          <label className="flex min-h-11 items-center gap-2.5 text-base"><input type="checkbox" checked={fresh.foreign} onChange={(e) => setFresh({ ...fresh, foreign: e.target.checked })} className="h-5 w-5 accent-[var(--gt-cta)]" />นักกีฬาต่างชาติ (Foreign player)</label>
          <FormError text={error} />
          <button type="submit" disabled={busy} className="gt-cta-btn flex min-h-12 w-full items-center justify-center text-lg disabled:opacity-60">{busy ? "กำลังตรวจชื่อ…" : "ต่อไป"}</button>
          <button type="button" onClick={() => { setFresh(null); setError(""); }} className="gt-outline-btn min-h-12 w-full font-semibold">กลับ</button>
        </form>
      ) : !found && fresh?.step === "ask" ? (
        <IsThisYou key={fresh.name} name={fresh.name} people={fresh.people} onYes={isMe} onNone={(ids) => setFresh({ ...fresh, notMe: [...new Set([...fresh.notMe, ...ids])], step: "password" })} />
      ) : !found && !fresh ? (
        <><form onSubmit={search} noValidate className="space-y-4">
          <Field label="ชื่อ-นามสกุล หรือ รหัส GO" icon="person" value={who} onChange={(e) => setWho(e.target.value)} placeholder="เช่น ธนวัฒน์ ศรีสุข หรือ GO106260826"
            hint="ใช้ชื่อ-นามสกุลเดียวกับที่ใช้สมัครแข่งขัน" autoComplete="name" maxLength={120} />
          <FormError text={error} />
          <button type="submit" disabled={busy} className="gt-cta-btn flex min-h-12 w-full items-center justify-center text-lg disabled:opacity-60">{busy ? "กำลังค้นหา…" : "ค้นหาชื่อในทะเบียน"}</button>
        </form>
        {choices.length > 0 && <div className="mt-4 space-y-2" role="group" aria-label="เลือกชื่อของคุณ">
          <p className="text-lg font-bold">เลือกชื่อของคุณ</p>
          {choices.map((p) => <button key={p.go_id} type="button" onClick={() => isMe(p)} className="block min-h-14 w-full rounded-xl border-2 border-[#8fb6e8] bg-white px-4 py-2 text-left"><b className="block break-words">{p.name}</b><span className="text-sm">{p.go_id}{p.events ? ` · เคยแข่ง ${p.events} งาน` : ""}</span></button>)}
          <button type="button" onClick={() => { setMissing(who.trim()); setChoices([]); }} className="min-h-12 w-full font-semibold underline">ไม่มีชื่อฉัน</button>
        </div>}
        {missing && <div className="mt-4"><NameNotFound name={missing} onYes={isMe} onNew={startNew} onSearchAgain={() => { setMissing(""); setWho(""); document.querySelector<HTMLInputElement>("form input")?.focus(); }} /></div>}
        </>
      ) : (
        <form onSubmit={register} noValidate className="space-y-4">
          <div className="rounded-2xl border border-[var(--gt-line)] bg-[var(--gt-surface-2)] p-4">
            <p className="text-sm text-[var(--gt-muted)]">{found ? "พบในทะเบียน" : "นักกีฬาใหม่"}</p>
            <p className="text-xl font-bold">{found?.full_name ?? fresh?.name}</p>
            <p className="text-sm">{found ? <>รหัส GO <span className="gt-num font-semibold">{found.go_id}</span>{found.rank ? ` · ${found.rank}` : ""}</> : "จะได้รหัส GO หลังกดสร้างบัญชี"}</p>
            <button type="button" onClick={() => { setFound(null); setFresh(null); setError(""); }} className="mt-1 text-sm text-[var(--gt-cta)] underline">ไม่ใช่ฉัน / ค้นหาใหม่</button>
          </div>
          {found?.has_password ? (
            <>
              <FormNote tone="info" text="นักกีฬาคนนี้มีบัญชีแล้ว ให้เข้าสู่ระบบด้วยรหัส GO และรหัสผ่าน · ถ้าลืมรหัสผ่านหรือไม่ได้สมัครเอง กรุณาติดต่อผู้ดูแลระบบเพื่อขอรหัสตั้งรหัสผ่านใหม่" />
              <Link href="/login" className="gt-cta-btn flex min-h-12 items-center justify-center">ไปหน้าเข้าสู่ระบบ</Link>
            </>
          ) : (
            <>
              {found?.dan && <Field label="เลขทะเบียนดั้ง" value={dan} onChange={(e) => setDan(e.target.value)} inputMode="numeric" placeholder="เลขทะเบียนดั้งของคุณ" hint="นักกีฬาระดับดั้งยืนยันตัวด้วยเลขทะเบียนดั้ง" />}
              <PasswordField label="ตั้งรหัสผ่าน" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" hint="อย่างน้อย 8 ตัวอักษร" />
              <PasswordField label="ยืนยันรหัสผ่าน" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--gt-cta)]" />
                <span>ฉันคือนักกีฬาคนนี้ หรือผู้ปกครองของนักกีฬา (กรณีอายุต่ำกว่า 18 ปี) · การสมัครแทนผู้อื่นทำให้บัญชีถูกระงับ</span>
              </label>
              <FormError text={error} />
              <button type="submit" disabled={busy} className="gt-cta-btn flex min-h-12 w-full items-center justify-center text-lg disabled:opacity-60">{busy ? "กำลังสร้างบัญชี…" : "สร้างบัญชีนักกีฬา"}</button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
