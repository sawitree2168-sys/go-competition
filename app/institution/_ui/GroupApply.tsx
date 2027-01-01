"use client";
/* eslint-disable @next/next/no-img-element -- payment QR and local slip preview */

// สมัครหลายคนโดยสถาบัน: เลือกงาน → ติ๊กชื่อและเลือกรุ่นรายคน → ตรวจรายชื่อ → โอนครั้งเดียว แนบสลิปใบเดียว
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { divisionLabel } from "@/lib/division-display";
import { entryCost, fitsWith, groupTotal, offer } from "@/lib/group-entry.mjs";
import { SKIP_REASON, baht, portalError } from "@/lib/institution-portal.mjs";
import { phoneOk, phoneDigits, slipExt, slipProblem } from "@/lib/register-form.mjs";
import { Avatar, Empty, inputCls, type Application, type Overview, type Student } from "./bits";
import { Steps } from "./views";

type Division = { id: string; name: string; fee: number | null; seats: number | null };
export type OpenEvent = { id: string; title: string; date: string | null; close: string | null; system_fee?: number; pair_discount?: number; kyu_single?: boolean; divisions: Division[] };
export type Pay = { bank_name: string; account_name: string; account_number: string; qr_url: string | null };
type Done = { added: number; reserve: number; fee: number; title: string };
/** ตัวอย่างสำหรับหน้าตรวจดีไซน์: nothing is sent. */
export type Sample = { events: OpenEvent[]; pay: Pay; seats: Record<string, number> };

const thDate = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "");
const MAX = 60;

export default function GroupApply({ ov, apps, canEdit, reload, sample }: { ov: Overview; apps: Application[]; canEdit: boolean; reload: () => Promise<void>; sample?: Sample }) {
  const [events, setEvents] = useState<OpenEvent[] | null>(sample?.events ?? null);
  const [eventId, setEventId] = useState(sample?.events.length === 1 ? sample.events[0].id : "");
  const [pay, setPay] = useState<Pay | null | undefined>(sample?.pay);
  const [seats, setSeats] = useState<Record<string, number>>(sample?.seats ?? {});
  /** student id → division ids */
  const [picks, setPicks] = useState<Record<string, string[]>>({});
  const [more, setMore] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState<"pick" | "review">("pick");
  const [q, setQ] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [phone, setPhone] = useState("");
  const [slip, setSlip] = useState<{ file: File; url: string } | null>(null);
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; items?: string[] } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const sent = useRef<{ file?: File; path?: string }>({});

  useEffect(() => {
    if (sample) return;
    staffDb()?.rpc("gt_open_events_v1").then(({ data }) => {
      const list = (data ?? []) as OpenEvent[];
      setEvents(list);
      const wanted = new URLSearchParams(window.location.search).get("event");
      if (wanted && list.some((e) => e.id === wanted)) setEventId(wanted);
      else if (list.length === 1) setEventId(list[0].id);
    });
  }, [sample]);
  useEffect(() => {
    if (sample || !eventId) return;
    const db = staffDb();
    db?.rpc("gt_event_payment_public_v1", { p_tournament: eventId }).then(({ data }) => setPay((data as Pay | null) ?? null), () => setPay(null));
    db?.rpc("gt_event_seats_left_v1", { p_tournament: eventId }).then(({ data }) => setSeats((data as Record<string, number> | null) ?? {}), () => {});
  }, [sample, eventId]);
  useEffect(() => () => { if (slip) URL.revokeObjectURL(slip.url); }, [slip]);

  const ev = events?.find((e) => e.id === eventId) ?? null;
  const rules = { system: Number(ev?.system_fee) || 0, pairDiscount: Number(ev?.pair_discount) || 0 };
  /** student id → divisions already entered in this event */
  const had = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of apps) if (a.athlete_id && a.status !== "rejected" && a.tournament_id === eventId) m.set(a.athlete_id, [...(m.get(a.athlete_id) ?? []), a.division]);
    return m;
  }, [apps, eventId]);

  const students = useMemo(() => ov.students.filter((s) => !s.history_only), [ov.students]);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return students.filter((s) => (!onlyPicked || picks[s.id]) && (!k || `${s.name} ${s.nickname ?? ""}`.toLowerCase().includes(k)));
  }, [students, q, onlyPicked, picks]);
  const chosen = students.filter((s) => picks[s.id]);
  const rows = chosen.map((s) => {
    const divisions = (ev?.divisions ?? []).filter((d) => picks[s.id].includes(d.id));
    return { s, divisions, cost: entryCost(divisions, rules, had.get(s.id) ?? []) };
  });
  const sum = groupTotal(rows.map((r) => r.cost));
  const entries = rows.reduce((n, r) => n + r.divisions.length, 0);
  const missing = rows.filter((r) => !r.divisions.length);

  const top = () => requestAnimationFrame(() => document.getElementById("apply-top")?.scrollIntoView({ behavior: "smooth" }));
  const suggested = (s: Student) => offer(ev?.divisions ?? [], s.rank).fit.filter((d) => !(had.get(s.id) ?? []).includes(d.name) && fitsWith(d.name, had.get(s.id) ?? [], ev?.kyu_single)).slice(0, 1).map((d) => d.id);
  const toggleStudent = (s: Student) => { setError(null); setPicks((p) => { const n = { ...p }; if (n[s.id]) delete n[s.id]; else n[s.id] = suggested(s); return n; }); };
  const nameOf = (d: string) => ev?.divisions.find((x) => x.id === d)?.name ?? "";
  /** A kyu division replaces the others, and the other way round: one person is in one kyu division only. */
  const toggleDivision = (id: string, d: string) => { setError(null); setPicks((p) => ({ ...p, [id]: p[id].includes(d) ? p[id].filter((x) => x !== d) : [...p[id].filter((x) => fitsWith(nameOf(d), [nameOf(x)], ev?.kyu_single)), d] })); };
  const pickAll = () => setPicks((p) => { const n = { ...p }; for (const s of shown) if (s.rank && !n[s.id] && Object.keys(n).length < MAX) n[s.id] = suggested(s); return n; });
  const changeEvent = (id: string) => { setEventId(id); setPicks({}); setPage("pick"); setError(null); };
  const reset = () => { setDone(null); setPicks({}); setPage("pick"); setSlip(null); setAccept(false); setError(null); sent.current = {}; };

  const review = () => {
    if (missing.length) return setError({ text: "ยังไม่ได้เลือกรุ่นให้", items: missing.map((r) => r.s.name) });
    setError(null); setPage("review"); top();
  };

  const submit = async () => {
    const need = [!phoneOk(phone) && "กรอกเบอร์ติดต่อ", sum.total > 0 && !slip && "แนบสลิปโอนเงิน", !accept && "ติ๊กยืนยันรายชื่อและยอดเงิน"].filter(Boolean) as string[];
    if (need.length) return setError({ text: "ยังขาดข้อมูล", items: need });
    if (!ev) return;
    setBusy(true); setError(null);
    try {
      if (sample) { setDone({ added: entries, reserve: 0, fee: sum.total, title: ev.title }); top(); return; }
      const db = staffDb()!;
      if (slip && sent.current.file !== slip.file) {
        const path = `web/${crypto.randomUUID()}.${slipExt(slip.file.type)}`;
        const up = await db.storage.from("gt-payment-slips").upload(path, slip.file, { contentType: slip.file.type, upsert: false });
        if (up.error) return setError({ text: "ส่งสลิปไม่สำเร็จ กรุณาลองใหม่" });
        sent.current = { file: slip.file, path };
      }
      const { data, error: e } = await db.rpc("gt_academy_batch_apply_v1", { p: {
        academy: ov.academy.id, tournament: ev.id, phone: phoneDigits(phone), slip: sum.total > 0 ? sent.current.path : null, slip_mime: slip?.file.type ?? null,
        accept, expected: sum.total, entries: rows.flatMap((r) => r.divisions.map((d) => ({ athlete: r.s.id, division: d.id }))),
      } });
      if (e || !data?.ok) {
        if (data?.error === "SLIP_INVALID") sent.current = {};
        setError({ text: portalError(data?.error), items: (data?.entries as { name: string; division: string; why: keyof typeof SKIP_REASON }[] | undefined)?.map((x) => `${x.name} · ${divisionLabel(x.division)} — ${SKIP_REASON[x.why] ?? x.why}`) });
        if (data?.error === "TOTAL_CHANGED" || data?.error === "ENTRIES") await reload();
        return;
      }
      setDone({ added: data.added, reserve: Number(data.reserve) || 0, fee: Number(data.fee) || 0, title: ev.title });
      await reload(); top();
    } catch { setError({ text: "เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่" }); } finally { setBusy(false); }
  };

  const ErrorBox = error && (
    <div role="alert" className="rounded-xl border-2 border-[#d98a8a] bg-[#fff1f1] p-3 text-[#8e1616]">
      <p className="font-bold">{error.text}</p>
      {error.items && <ul className="mt-1 list-disc pl-5">{error.items.map((x) => <li key={x}>{x}</li>)}</ul>}
    </div>
  );

  if (done) return (
    <div className="gt-card space-y-4 p-5 text-center" role="status">
      <span aria-hidden="true" className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[var(--gt-ok)] text-5xl text-white">✓</span>
      <h3 className="text-2xl font-bold text-[var(--gt-win-ink)]">ส่งใบสมัครสำเร็จ</h3>
      <p className="font-semibold">{done.title}</p>
      <p className="text-lg">{chosen.length} คน · {done.added} ใบสมัคร · <b>{baht(done.fee)}</b></p>
      {done.reserve > 0 && <p className="rounded-xl bg-[var(--gt-warn-soft)] p-3">มี {done.reserve} ใบสมัครเป็น<b>สำรอง</b> เพราะรุ่นเต็ม ดูลำดับได้ในรายการด้านล่าง</p>}
      <ul className="list-disc space-y-1 rounded-xl bg-[var(--gt-surface-2)] py-3 pl-8 pr-3 text-left">
        <li><b>ไม่ต้องสมัครซ้ำ</b></li>
        <li>รอผู้จัดตรวจสลิป</li>
        <li>ตรวจแล้วขึ้น “ชำระแล้ว” และมีใบเสร็จรวมชื่อสถาบัน</li>
      </ul>
      <button type="button" onClick={reset} className="gt-outline-btn min-h-12 w-full font-semibold sm:w-auto sm:px-6">สมัครเพิ่ม</button>
    </div>
  );

  return (
    <div className="gt-card space-y-5 p-3 sm:p-6">
      <Steps at={!ev ? 1 : page === "pick" ? 2 : accept || slip ? 4 : 3} />
      {!canEdit && <p role="status" className="rounded-xl border-2 border-[#e6ba59] bg-[#fff8e9] p-4 text-sm text-[#725113]"><b>รออนุมัติสิทธิ์จากผู้จัดการสถาบัน</b> · ดูรายการได้ แต่ยังส่งใบสมัครไม่ได้</p>}

      {page === "pick" && <>
        <fieldset className="space-y-2" disabled={!canEdit}>
          <legend className="mb-2 text-lg font-bold">1. เลือกงานแข่งขัน</legend>
          {events === null ? <p role="status" className="text-[var(--gt-muted)]">กำลังโหลด…</p> : !events.length
            ? <Empty>ตอนนี้ยังไม่มีงานที่เปิดรับสมัคร · <Link href="/tournaments" className="text-[var(--gt-cta)] underline">ดูรายการแข่งขัน</Link></Empty>
            : events.map((e) => (
              <label key={e.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${eventId === e.id ? "border-[var(--gt-cta)] bg-[var(--gt-cta-soft)]" : "border-[var(--gt-line)]"}`}>
                <input type="radio" name="event" checked={eventId === e.id} onChange={() => changeEvent(e.id)} className="mt-1 h-5 w-5 accent-[var(--gt-cta)]" />
                <span><span className="block font-bold">{e.title}</span><span className="block text-sm text-[var(--gt-muted)]">แข่ง {thDate(e.date)}{e.close ? ` · ปิดรับสมัคร ${thDate(e.close)}` : ""}</span></span>
              </label>
            ))}
        </fieldset>

        {ev && (
          <fieldset className="space-y-3" disabled={!canEdit}>
            <legend className="mb-1 text-lg font-bold">2. ติ๊กชื่อ แล้วเลือกรุ่น</legend>
            {ev.kyu_single && <p className="rounded-xl bg-[var(--gt-cta-soft)] px-3 py-2"><b>รุ่นคิว</b>ลงได้คนละ 1 รุ่น · <b>เฟรนชิพ</b>ลงได้ทั้ง 2 รุ่น</p>}
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อนักเรียน" aria-label="ค้นหานักเรียน" className={`${inputCls} w-full`} />
            <div className="flex flex-wrap gap-2 text-sm font-semibold">
              <button type="button" aria-pressed={!onlyPicked} onClick={() => setOnlyPicked(false)} className={`min-h-11 rounded-full border px-4 ${!onlyPicked ? "border-transparent bg-[var(--gt-cta)] text-white" : "border-[var(--gt-line)]"}`}>ทั้งหมด {students.length}</button>
              <button type="button" aria-pressed={onlyPicked} onClick={() => setOnlyPicked(true)} className={`min-h-11 rounded-full border px-4 ${onlyPicked ? "border-transparent bg-[var(--gt-cta)] text-white" : "border-[var(--gt-line)]"}`}>เลือกแล้ว {chosen.length}</button>
              <button type="button" onClick={pickAll} className="ml-auto min-h-11 px-2 text-[var(--gt-cta)] underline">เลือกทุกคน</button>
            </div>
            {shown.length ? (
              <ul className="space-y-2">
                {shown.map((s) => {
                  const on = Boolean(picks[s.id]);
                  const before = had.get(s.id) ?? [];
                  const o = offer(ev.divisions, s.rank);
                  const list = more[s.id] || !o.main.length ? [...o.main, ...o.rest] : o.main;
                  const row = rows.find((r) => r.s.id === s.id);
                  return (
                    <li key={s.id} className={`overflow-hidden rounded-2xl border-2 ${on ? "border-[var(--gt-cta)] bg-[var(--gt-cta-soft)]" : "border-[var(--gt-line)]"}`}>
                      <label className={`flex min-h-16 items-center gap-3 px-3 py-2 ${s.rank ? "cursor-pointer" : "opacity-60"}`}>
                        <input type="checkbox" checked={on} disabled={!s.rank} onChange={() => toggleStudent(s)} className="h-6 w-6 shrink-0 accent-[var(--gt-cta)]" />
                        <Avatar src={s.photo} className="h-12 w-10" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold leading-snug">{s.name}</span>
                          <span className="block text-sm text-[var(--gt-muted)]">{s.rank ?? "ยังไม่มีระดับฝีมือ เพิ่มในเมนูนักกีฬาก่อน"}</span>
                          {before.length > 0 && <span className="block text-sm font-semibold text-[var(--gt-ok)]">✓ สมัครแล้ว: {before.map((d) => divisionLabel(d)).join(", ")}</span>}
                        </span>
                        {row && row.cost.total > 0 && <span className="gt-num shrink-0 font-bold text-[var(--gt-cta)]">{baht(row.cost.total)}</span>}
                      </label>
                      {on && (
                        <div className="space-y-2 border-t border-[var(--gt-line)] bg-white px-3 py-3 text-[#0b1f45]">
                          <div role="group" aria-label={`รุ่นของ ${s.name}`} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {list.map((d) => {
                              const taken = before.includes(d.name), blocked = !taken && !fitsWith(d.name, before, ev.kyu_single), sel = picks[s.id].includes(d.id), left = seats[d.id];
                              return (
                                <button key={d.id} type="button" disabled={taken || blocked} aria-pressed={sel} onClick={() => toggleDivision(s.id, d.id)}
                                  className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-2 py-1 font-bold leading-tight disabled:opacity-50 ${sel ? "border-[#0b4fb3] bg-[#0b4fb3] text-white" : "border-[#a9c4e6] bg-white"}`}>
                                  <span>{sel && "✓ "}{divisionLabel(d.name).replace(/^รุ่น\s*/, "")}</span>
                                  <span className={`text-xs font-semibold ${sel ? "text-white" : left !== undefined && left <= 0 ? "text-[#b4480b]" : "text-[#5b6f88]"}`}>{taken ? "สมัครแล้ว" : blocked ? "ลงคู่กันไม่ได้" : left !== undefined && left <= 0 ? "เต็ม · ต่อคิวสำรอง" : o.fit.includes(d) ? "ตรงระดับ" : left !== undefined ? `ว่าง ${left}` : ""}</span>
                                </button>
                              );
                            })}
                          </div>
                          {row && row.cost.discount > 0 && <p className="text-sm font-bold text-[#c62828]">เฟรนชิพครบ 2 รุ่น ลด {baht(row.cost.discount)}</p>}
                          {o.main.length > 0 && o.rest.length > 0 && <button type="button" onClick={() => setMore((m) => ({ ...m, [s.id]: !m[s.id] }))} className="min-h-10 text-sm font-semibold text-[#0b4fb3] underline">{more[s.id] ? "ซ่อนรุ่นอื่น" : "แสดงรุ่นอื่น"}</button>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : <Empty>{students.length ? "ไม่พบชื่อที่ค้นหา" : "ยังไม่มีรายชื่อนักเรียน เพิ่มที่เมนูนักกีฬาก่อน"}</Empty>}
            {chosen.length > 0 && (
              <div className="sticky bottom-24 z-10 space-y-2 md:bottom-4">{ErrorBox}<div className="flex items-center gap-3 rounded-2xl border-2 border-[#d5a42c] bg-[#0a2456] p-3 text-white shadow-lg">
                <p className="min-w-0 flex-1 leading-tight"><span className="block text-sm">{chosen.length} คน · {entries} ใบสมัคร</span><b className="gt-num text-xl">{baht(sum.total)}</b></p>
                <button type="button" onClick={review} className="min-h-12 shrink-0 rounded-xl bg-[#f6cf57] px-4 font-bold text-[#0a2456]">ตรวจรายชื่อ →</button>
              </div></div>
            )}
          </fieldset>
        )}
      </>}

      {page === "review" && ev && <>
        <button type="button" onClick={() => { setPage("pick"); setError(null); top(); }} className="min-h-11 font-semibold text-[var(--gt-cta)]">← กลับไปแก้รายชื่อ</button>
        <section className="space-y-3">
          <h3 className="text-lg font-bold">3. ตรวจรายชื่อ</h3>
          <ol className="divide-y divide-[var(--gt-line)] rounded-2xl border-2 border-[var(--gt-line)]">
            {rows.map(({ s, divisions, cost }, i) => (
              <li key={s.id} className="flex items-start gap-3 p-3">
                <span className="gt-num w-6 shrink-0 text-right text-[var(--gt-muted)]">{i + 1}.</span>
                <span className="min-w-0 flex-1"><span className="block font-bold">{s.name} <span className="text-sm font-normal text-[var(--gt-muted)]">{s.rank}</span></span>
                  {divisions.map((d) => <span key={d.id} className="block text-[var(--gt-cta)]">{divisionLabel(d.name)}{seats[d.id] !== undefined && seats[d.id] <= 0 && <span className="text-sm font-semibold text-[#b4480b]"> · สำรอง</span>}</span>)}</span>
                <span className="shrink-0 text-right"><b className="gt-num">{baht(cost.total)}</b>{cost.discount > 0 && <span className="block text-sm text-[#c62828]">ลด {baht(cost.discount)}</span>}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="ยอดโอน" className="overflow-hidden rounded-2xl border-[3px] border-[#d5a42c] bg-white text-[#0b1f45]">
          <h3 className="bg-[#fff3cd] px-4 py-2.5 text-center text-lg font-bold">ยอดโอนครั้งเดียว</h3>
          <dl className="space-y-1.5 p-4">
            <div className="flex justify-between gap-3"><dt>ค่าสมัคร {entries} ใบ</dt><dd className="font-semibold">{baht(sum.fee)}</dd></div>
            {sum.discount > 0 && <div className="flex justify-between gap-3 text-[#c62828]"><dt>ส่วนลดเฟรนชิพ 2 รุ่น ({sum.discounted} คน)</dt><dd className="font-semibold">−{baht(sum.discount)}</dd></div>}
            {sum.system > 0 && <div className="flex justify-between gap-3"><dt>ค่าดูแลระบบ {rules.system} × {sum.people} คน</dt><dd className="font-semibold">{baht(sum.system)}</dd></div>}
            <div className="flex items-baseline justify-between gap-3 border-t-2 border-[#e3c477] pt-2"><dt className="font-bold">รวม</dt><dd className="gt-num text-3xl font-bold text-[#0b4fb3]">{baht(sum.total)}</dd></div>
          </dl>
        </section>

        <section className="space-y-4">
          <h3 className="text-lg font-bold">4. โอนเงินและแนบสลิป</h3>
          {sum.total > 0 && (pay === undefined ? <p role="status">กำลังโหลด…</p> : !pay ? <p role="alert" className="rounded-xl bg-[var(--gt-warn-soft)] p-3 font-semibold">ผู้จัดยังไม่เปิดรับชำระเงิน</p> : (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-[var(--gt-line)] p-3">
              {pay.qr_url && <img src={pay.qr_url} alt="QR สำหรับโอนเงิน" className="w-56 rounded-xl border border-[var(--gt-line)] bg-white p-2" />}
              <dl className="w-full space-y-1">
                <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ธนาคาร</dt><dd className="font-semibold">{pay.bank_name}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ชื่อบัญชี</dt><dd className="text-right font-semibold">{pay.account_name}</dd></div>
                <div className="flex items-center justify-between gap-3"><dt className="text-[var(--gt-muted)]">เลขบัญชี</dt><dd className="flex items-center gap-2"><b className="gt-num">{pay.account_number}</b>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(pay.account_number.replace(/\D/g, "")).then(() => setCopied(true), () => {})} className="min-h-10 rounded-lg border border-[var(--gt-line)] px-3 text-sm font-semibold">{copied ? "คัดลอกแล้ว" : "คัดลอก"}</button></dd></div>
              </dl>
            </div>
          ))}
          {sum.total > 0 && <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-20 w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--gt-cta)] bg-[var(--gt-cta-soft)] p-2 font-bold text-[var(--gt-cta)]">
            {slip ? <>{slip.file.type !== "application/pdf" && <img src={slip.url} alt="สลิปที่แนบ" className="h-16 w-16 rounded-lg object-cover" />}<span>✓ แนบสลิปแล้ว · แตะเพื่อเปลี่ยน</span></> : <>📎 แนบสลิป 1 ใบ</>}
          </button>}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-label="เลือกไฟล์สลิป" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            const p = slipProblem(f); if (p) return setError({ text: p });
            setError(null); setSlip({ file: f, url: URL.createObjectURL(f) });
          }} />
          <label className="block font-semibold">เบอร์ติดต่อคุณครู<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="08x-xxx-xxxx" className={`${inputCls} mt-1 w-full`} /></label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-[var(--gt-line)] p-3"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--gt-cta)]" /><span>ตรวจแล้ว ชื่อ รุ่น และยอดโอนถูกต้อง และยอมรับเงื่อนไขการแข่งขัน</span></label>
          {ErrorBox}
          <button type="button" onClick={submit} disabled={busy || !canEdit || (sum.total > 0 && !pay)} className="gt-cta-btn min-h-14 w-full text-lg disabled:opacity-50">{busy ? "กำลังส่ง…" : `ส่งใบสมัคร ${rows.length} คน`}</button>
        </section>
      </>}
    </div>
  );
}
