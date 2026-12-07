"use client";
/* eslint-disable @next/next/no-img-element -- signature image is a data URL */

// ใบเสร็จรับเงินค่าสมัคร: ผู้จัดสร้าง → เซ็น (ออนไลน์ / แนบไฟล์ที่เซ็น) → ส่งลิงก์ให้ครูดาวน์โหลด
import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import Gate from "../../_lib/Gate";
import OrganizerShell from "../../_lib/OrganizerShell";
import { staffDb, useStaff } from "../../_lib/staff";
import { SignedFile } from "@/components/payout/bits";
import SignaturePad from "@/components/fee/SignaturePad";
import { downloadFeeReceipt, openFeeReceipt, type FeeLine, type FeeReceipt } from "@/components/fee/feeReceipt";
import { ISSUED_TO, PAY_METHOD, feeMissing, feeTotal } from "@/lib/fee-receipt.mjs";
import { thaiLongDate } from "@/lib/payout-receipt.mjs";
import { BUCKET, MAX_FILE, fileExt, formatBaht } from "@/lib/payout-docs.mjs";

type Ev = { title: string; event_date: string | null; venue: string | null; receiver_org: string; receiver_detail: string | null; receiver_name: string | null };
type Entry = { registration_id: string; name: string; go_id: string | null; division: string; pool: string | null; amount: number; institution: string | null; status: string };
type Cand = { entries: Entry[]; academies: { id: string; name: string }[] };
type Draft = {
  id: string | null; issued_to: FeeReceipt["issued_to"]; payer_name: string; payer_address: string; paid_by: string; academy_id: string;
  lines: FeeLine[]; extras: { label: string; amount: string }[]; issue_date: string; paid_on: string; method: "" | "cash" | "transfer"; note: string;
  receiver_name: string; receiver_title: string;
};

const input = "min-h-11 w-full rounded-xl border-2 border-[var(--gt-line)] bg-white px-3 text-base";
const todayIso = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const ERR: Record<string, string> = { PAYER: "กรอก “ได้รับเงินจาก”", AMOUNT: "ยอดรวมต้องมากกว่า 0", NOT_ALLOWED: "ไม่มีสิทธิ์", CANCELLED: "ใบนี้ถูกยกเลิกแล้ว", BAD_FILE: "ไฟล์ไม่ถูกต้อง", BAD_SIGNATURE: "ลายเซ็นใหญ่เกินไป ลองเซ็นใหม่" };
const errText = (e?: string, m?: string) => (e && ERR[e]) || m || "บันทึกไม่สำเร็จ";

export default function ReceiptsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="receipts"><Receipts id={id} /></OrganizerShell></Gate>;
}

function Receipts({ id }: { id: string }) {
  const staff = useStaff();
  const [ev, setEv] = useState<Ev | null>(null);
  const [items, setItems] = useState<FeeReceipt[] | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const { data, error: e } = await staffDb()!.rpc("gt_staff_fee_receipts_v1", { p_tournament: id });
    if (e || !data?.ok) { setError(e?.message?.includes("function") ? "ระบบใบเสร็จยังไม่เปิดใช้ (รอเปิดใช้ฐานข้อมูล)" : errText(data?.error, e?.message)); setItems([]); return; }
    setEv(data.event as Ev); setItems(data.items as FeeReceipt[]);
  }, [id]);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(load); }, [staff.status, load]);

  const blank = (): Draft => ({ id: null, issued_to: "school", payer_name: "", payer_address: "", paid_by: "", academy_id: "", lines: [], extras: [],
    issue_date: todayIso(), paid_on: "", method: "", note: "", receiver_name: ev?.receiver_name ?? "", receiver_title: "ผู้จัดการแข่งขัน" });
  const edit = (r: FeeReceipt): Draft => ({ id: r.id, issued_to: r.issued_to, payer_name: r.payer_name, payer_address: r.payer_address ?? "", paid_by: r.paid_by ?? "",
    academy_id: r.academy_id ?? "", lines: r.lines, extras: r.extras.map((x) => ({ label: x.label, amount: String(x.amount) })), issue_date: r.issue_date,
    paid_on: r.paid_on ?? "", method: r.method ?? "", note: r.note ?? "", receiver_name: r.receiver_name ?? "", receiver_title: r.receiver_title ?? "" });

  const shown = (items ?? []).filter((r) => !q || `${r.receipt_no} ${r.payer_name} ${r.paid_by ?? ""} ${r.lines.map((l) => l.name).join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  const live = (items ?? []).filter((r) => !r.cancelled_at);

  return (
    <div className="space-y-4">
      <div>
        <nav className="text-sm text-[#1452b8]"><Link href={`/organizer/${id}`} className="hover:underline">ภาพรวม</Link> / ใบเสร็จค่าสมัคร</nav>
        <h1 className="mt-1 text-2xl font-bold text-[#0a1f4d]">🧾 ใบเสร็จรับเงินค่าสมัคร</h1>
        <p className="text-sm text-[var(--gt-muted)]">{ev?.title} · สำหรับครู / โรงเรียน / ผู้ปกครองที่ขอเอกสารไปเบิก · ผู้รับเงินบนใบเสร็จ: <b>{ev?.receiver_org ?? "—"}</b> (แก้ได้ที่ “ตั้งค่าใบรับเงินของงาน” ในหน้าเอกสารการรับเงิน)</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-[#fff1f1] p-3 font-semibold text-[#7d1d15]">{error}</p>}
      {items && !error && <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="ใบเสร็จ (ไม่นับที่ยกเลิก)" value={`${live.length}`} />
          <Stat label="ยอดรวม (บาท)" value={formatBaht(live.reduce((n, r) => n + Number(r.total), 0))} />
          <Stat label="เซ็นแล้ว" value={`${live.filter((r) => r.signature_data || r.has_signed_file).length}`} />
          <Stat label="ยังไม่เซ็น" value={`${live.filter((r) => !r.signature_data && !r.has_signed_file).length}`} />
        </div>
        {!draft && <button type="button" onClick={() => setDraft(blank())} className="gt-cta-btn min-h-12 w-full px-6 font-bold sm:w-auto">+ สร้างใบเสร็จ</button>}
        {draft && <Editor id={id} ev={ev} draft={draft} setDraft={setDraft} onSaved={async () => { setDraft(null); await load(); }} />}
        {items.length > 0 && <input aria-label="ค้นหา" className={input} placeholder="ค้นเลขที่ / ชื่อโรงเรียน / ครู / นักกีฬา" value={q} onChange={(e) => setQ(e.target.value)} />}
        {items.length === 0 ? <p className="gt-card p-6 text-center text-[var(--gt-muted)]">ยังไม่มีใบเสร็จ</p>
          : <ul className="space-y-3">{shown.map((r) => <li key={r.id}><ReceiptCard r={r} reload={load} onEdit={() => { setDraft(edit(r)); window.scrollTo({ top: 0, behavior: "smooth" }); }} /></li>)}</ul>}
      </>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] p-3"><p className="text-sm text-[var(--gt-muted)]">{label}</p><p className="text-xl font-bold tabular-nums">{value}</p></div>;
}

function Editor({ id, ev, draft, setDraft, onSaved }: { id: string; ev: Ev | null; draft: Draft; setDraft: (d: Draft | null) => void; onSaved: () => Promise<void> }) {
  const [cand, setCand] = useState<Cand | null>(null);
  const [inst, setInst] = useState("");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    staffDb()!.rpc("gt_staff_fee_candidates_v1", { p_tournament: id }).then(({ data }) => { if (live && data?.ok) setCand(data as Cand); });
    return () => { live = false; };
  }, [id]);
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const insts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of cand?.entries ?? []) m.set(e.institution ?? "", (m.get(e.institution ?? "") ?? 0) + 1);
    return [...m.entries()].sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[0].localeCompare(b[0], "th")));
  }, [cand]);
  const picked = new Set(draft.lines.map((l) => l.registration_id).filter(Boolean));
  const list = (cand?.entries ?? []).filter((e) => (!inst || (e.institution ?? "") === (inst === "—" ? "" : inst)) && (!find || `${e.name} ${e.go_id ?? ""}`.toLowerCase().includes(find.toLowerCase())));
  const divLabel = (e: Entry) => `รุ่น ${e.division}${e.pool ? ` สาย ${e.pool}` : ""}`.replace(/^รุ่น (เฟรนชิพ)/, "$1");
  const toggle = (e: Entry) => set({ lines: picked.has(e.registration_id) ? draft.lines.filter((l) => l.registration_id !== e.registration_id)
    : [...draft.lines, { registration_id: e.registration_id, name: e.name, division: divLabel(e), amount: Number(e.amount) }] });
  const pickInst = (name: string) => {
    setInst(name);
    if (!name || name === "—") return;
    const ac = cand?.academies.find((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase());
    const patch: Partial<Draft> = { academy_id: ac?.id ?? draft.academy_id };
    if (draft.issued_to === "school" && !draft.payer_name) patch.payer_name = name;
    set(patch);
  };
  const addAll = () => {
    const add = list.filter((e) => !picked.has(e.registration_id)).map((e) => ({ registration_id: e.registration_id, name: e.name, division: divLabel(e), amount: Number(e.amount) }));
    set({ lines: [...draft.lines, ...add] });
  };
  const preview = { ...draft, receipt_no: draft.id ? "" : "(ออกเลขเมื่อบันทึก)", extras: draft.extras.map((x) => ({ label: x.label, amount: Number(x.amount) || 0 })), method: draft.method || null, paid_on: draft.paid_on || null };
  const total = feeTotal(preview);
  const miss = feeMissing(preview);

  const save = async () => {
    setBusy(true); setMsg("");
    const payload = { ...draft, extras: draft.extras.filter((x) => x.label.trim()).map((x) => ({ label: x.label, amount: x.amount })), lines: draft.lines.map((l) => ({ ...l, amount: String(l.amount) })) };
    const { data, error } = await staffDb()!.rpc("gt_staff_fee_receipt_save_v1", { p_id: draft.id, p_tournament: id, p_data: payload });
    setBusy(false);
    if (error || !data?.ok) { setMsg(errText(data?.error, error?.message)); return; }
    if (data.cleared_signature) window.alert("แก้ไขแล้ว · ลายเซ็น/ไฟล์ที่เซ็นของใบนี้ถูกล้าง กรุณาเซ็นใหม่");
    await onSaved();
  };

  return (
    <section className="gt-card space-y-4 border-2 border-[var(--gt-cta)] p-4">
      <h2 className="text-lg font-bold">{draft.id ? "แก้ไขใบเสร็จ" : "สร้างใบเสร็จใหม่"}</h2>
      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold">ออกในนาม</legend>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {(Object.keys(ISSUED_TO) as Draft["issued_to"][]).map((k) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border-2 px-4 font-semibold ${draft.issued_to === k ? "border-[#0b3f86] bg-[#0b3f86] text-white" : "border-[var(--gt-line)] bg-white"}`}>
              <input type="radio" className="sr-only" checked={draft.issued_to === k} onChange={() => set({ issued_to: k })} />{ISSUED_TO[k as keyof typeof ISSUED_TO]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 sm:col-span-2"><span className="text-sm font-semibold">ได้รับเงินจาก *</span>
          <input className={input} value={draft.payer_name} onChange={(e) => set({ payer_name: e.target.value })} placeholder={draft.issued_to === "school" ? "เช่น โรงเรียนสาธิต… (ฝ่ายประถม)" : draft.issued_to === "teacher" ? "ชื่อ–นามสกุลครู" : "ชื่อ–นามสกุล"} /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">ชำระโดย (ไม่บังคับ)</span>
          <input className={input} value={draft.paid_by} onChange={(e) => set({ paid_by: e.target.value })} placeholder="เช่น ครูสมใจ ใจดี (ครูผู้ควบคุมทีม)" /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">ที่อยู่ผู้ชำระ (ไม่บังคับ)</span>
          <input className={input} value={draft.payer_address} onChange={(e) => set({ payer_address: e.target.value })} /></label>
        <label className="block space-y-1 sm:col-span-2"><span className="text-sm font-semibold">ให้สถาบันในระบบดาวน์โหลดได้ด้วย (ไม่บังคับ)</span>
          <select className={input} value={draft.academy_id} onChange={(e) => set({ academy_id: e.target.value })}>
            <option value="">— ไม่ผูก (ส่งลิงก์ให้ครูเอง) —</option>
            {(cand?.academies ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select></label>
      </div>

      <div className="space-y-2 rounded-2xl border-2 border-[var(--gt-line)] p-3">
        <h3 className="font-bold">รายชื่อนักกีฬา ({draft.lines.length} คน · {formatBaht(draft.lines.reduce((n, l) => n + Number(l.amount), 0))} บาท)</h3>
        {!cand ? <p className="text-sm text-[var(--gt-muted)]">กำลังโหลดรายชื่อผู้สมัคร…</p> : <>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <select aria-label="สถาบัน" className={input} value={inst} onChange={(e) => pickInst(e.target.value)}>
              <option value="">ทุกสถาบัน ({cand.entries.length} คน)</option>
              {insts.map(([n, c]) => <option key={n || "—"} value={n || "—"}>{n || "— ไม่ระบุสถาบัน —"} ({c})</option>)}
            </select>
            <input aria-label="ค้นชื่อนักกีฬา" className={input} placeholder="ค้นชื่อ / GO ID" value={find} onChange={(e) => setFind(e.target.value)} />
            <button type="button" onClick={addAll} disabled={!list.length} className="gt-outline-btn min-h-11 px-3 text-sm disabled:opacity-50">เลือกทั้งหมดที่แสดง ({list.length})</button>
          </div>
          <ul className="max-h-72 space-y-1 overflow-auto rounded-xl border border-[var(--gt-line)] p-2">
            {list.map((e) => (
              <li key={e.registration_id}><label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 ${picked.has(e.registration_id) ? "bg-[#eef6ff]" : ""}`}>
                <input type="checkbox" className="h-5 w-5" checked={picked.has(e.registration_id)} onChange={() => toggle(e)} />
                <span className="min-w-0 flex-1"><b>{e.name || "(ไม่มีชื่อ)"}</b> <span className="text-sm text-[var(--gt-muted)]">· {divLabel(e)}{e.institution ? ` · ${e.institution}` : ""}{e.status === "withdrawn" ? " · ถอนตัว" : ""}</span></span>
                <span className="tabular-nums">{formatBaht(e.amount)}</span>
              </label></li>
            ))}
            {!list.length && <li className="p-3 text-center text-sm text-[var(--gt-muted)]">ไม่พบรายชื่อ</li>}
          </ul>
        </>}
        {draft.lines.length > 0 && <div className="space-y-1">
          <p className="text-sm font-semibold">ที่เลือกแล้ว (แก้จำนวนเงินได้)</p>
          {draft.lines.map((l, k) => (
            <div key={`${l.registration_id}-${k}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-[#f6f9fe] px-2 py-1">
              <span className="min-w-0 flex-1 text-sm"><b>{l.name}</b> · {l.division}</span>
              <input aria-label={`จำนวนเงิน ${l.name}`} inputMode="decimal" className="min-h-10 w-28 rounded-lg border-2 border-[var(--gt-line)] px-2 text-right" value={String(l.amount)}
                onChange={(e) => set({ lines: draft.lines.map((x, i) => (i === k ? { ...x, amount: Number(e.target.value.replace(/[^0-9.]/g, "")) || 0 } : x)) })} />
              <button type="button" aria-label={`เอา ${l.name} ออก`} onClick={() => set({ lines: draft.lines.filter((_, i) => i !== k) })} className="min-h-10 rounded-lg border-2 border-red-200 px-3 text-red-700">✕</button>
            </div>
          ))}
        </div>}
      </div>

      <div className="space-y-2 rounded-2xl border-2 border-[var(--gt-line)] p-3">
        <h3 className="font-bold">รายการอื่น (ไม่บังคับ) เช่น ค่าเสื้อทีม</h3>
        {draft.extras.map((x, k) => (
          <div key={k} className="flex gap-2">
            <input aria-label="รายการ" className={input} value={x.label} placeholder="รายการ" onChange={(e) => set({ extras: draft.extras.map((y, i) => (i === k ? { ...y, label: e.target.value } : y)) })} />
            <input aria-label="จำนวนเงิน" inputMode="decimal" className="min-h-11 w-32 rounded-xl border-2 border-[var(--gt-line)] px-3 text-right" value={x.amount} placeholder="0" onChange={(e) => set({ extras: draft.extras.map((y, i) => (i === k ? { ...y, amount: e.target.value.replace(/[^0-9.]/g, "") } : y)) })} />
            <button type="button" aria-label="ลบรายการ" onClick={() => set({ extras: draft.extras.filter((_, i) => i !== k) })} className="min-h-11 rounded-xl border-2 border-red-200 px-3 text-red-700">✕</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ extras: [...draft.extras, { label: "", amount: "" }] })} className="gt-outline-btn min-h-10 px-4 text-sm">+ เพิ่มรายการ</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block space-y-1"><span className="text-sm font-semibold">วันที่รับเงิน *</span><input type="date" className={input} value={draft.paid_on} onChange={(e) => set({ paid_on: e.target.value })} /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">ชำระโดย *</span>
          <select className={input} value={draft.method} onChange={(e) => set({ method: e.target.value as Draft["method"] })}><option value="">— เลือก —</option>{Object.entries(PAY_METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">วันที่ออกใบเสร็จ</span><input type="date" className={input} value={draft.issue_date} onChange={(e) => set({ issue_date: e.target.value })} /></label>
        <label className="block space-y-1 sm:col-span-3"><span className="text-sm font-semibold">หมายเหตุ (ไม่บังคับ)</span><input className={input} value={draft.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <label className="block space-y-1"><span className="text-sm font-semibold">ชื่อผู้รับเงิน (ใต้ลายเซ็น) *</span><input className={input} value={draft.receiver_name} onChange={(e) => set({ receiver_name: e.target.value })} /></label>
        <label className="block space-y-1 sm:col-span-2"><span className="text-sm font-semibold">ตำแหน่ง</span><input className={input} value={draft.receiver_title} onChange={(e) => set({ receiver_title: e.target.value })} /></label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fff8e6] p-3">
        <p className="text-lg font-bold">รวม {formatBaht(total)} บาท</p>
        {miss.length > 0 && <p className="text-sm font-semibold text-[#a1251b]">ยังขาด: {miss.join(" · ")}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !draft.payer_name.trim() || total <= 0} onClick={() => void save()} className="gt-cta-btn min-h-12 px-6 font-bold disabled:opacity-50">{busy ? "กำลังบันทึก…" : draft.id ? "บันทึกการแก้ไข" : "บันทึกและออกเลขที่"}</button>
        <button type="button" disabled={!ev} onClick={() => ev && void openFeeReceipt({ ...(preview as unknown as FeeReceipt), event_title: ev.title, event_date: ev.event_date, venue: ev.venue, receiver_org: ev.receiver_org, receiver_detail: ev.receiver_detail, signature_data: null })} className="gt-outline-btn min-h-12 px-5">👁 ดูตัวอย่าง PDF</button>
        <button type="button" onClick={() => setDraft(null)} className="min-h-12 rounded-xl border-2 border-[var(--gt-line)] px-5">ปิด</button>
      </div>
      {msg && <p role="alert" className="rounded-xl bg-[#fff1f1] p-3 text-sm font-semibold text-[#7d1d15]">{msg}</p>}
    </section>
  );
}

function ReceiptCard({ r, reload, onEdit }: { r: FeeReceipt; reload: () => Promise<void>; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const closeSign = useCallback(() => setSigning(false), []);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const cancelled = !!r.cancelled_at;
  const signed = !!r.signature_data || !!r.has_signed_file;
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/receipt/${r.share_code}`;
  const miss = feeMissing(r);

  const sign = async (args: { p_signature?: string | null; p_file?: string | null }, ok: string) => {
    setBusy("sign"); setMsg(null);
    const { data, error } = await staffDb()!.rpc("gt_staff_fee_receipt_sign_v1", { p_id: r.id, p_signature: args.p_signature ?? null, p_file: args.p_file ?? null });
    setBusy("");
    if (error || !data?.ok) { setMsg({ text: errText(data?.error, error?.message), bad: true }); return false; }
    setMsg({ text: ok }); await reload(); return true;
  };
  const attach = async (file?: File) => {
    if (!file) return;
    const ext = fileExt(file);
    if (!ext) return setMsg({ text: "รองรับเฉพาะ PDF หรือรูปภาพ", bad: true });
    if (file.size > MAX_FILE) return setMsg({ text: "ไฟล์ใหญ่เกิน 10 MB", bad: true });
    setBusy("file");
    const path = `fee/${r.id}/${crypto.randomUUID()}.${ext}`;
    const up = await staffDb()!.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    setBusy("");
    if (up.error) return setMsg({ text: "อัปโหลดไม่สำเร็จ", bad: true });
    await sign({ p_file: path }, "แนบใบเสร็จที่เซ็นแล้ว");
  };
  const copy = async () => {
    const text = `ใบเสร็จรับเงิน ${r.receipt_no}\n${r.event_title}\nได้รับเงินจาก ${r.payer_name} · ${formatBaht(r.total)} บาท\nดาวน์โหลด: ${link}`;
    try { await navigator.clipboard.writeText(text); setMsg({ text: "คัดลอกข้อความ + ลิงก์แล้ว · วางในไลน์ส่งครูได้เลย" }); } catch { setMsg({ text: link }); }
  };
  const run = async (fn: () => Promise<void>) => { setBusy("pdf"); try { await fn(); } catch { setMsg({ text: "สร้าง PDF ไม่สำเร็จ", bad: true }); } setBusy(""); };

  return (
    <article className={`gt-card overflow-hidden border-2 ${cancelled ? "border-[#e6a3a3] opacity-75" : signed ? "border-[#7cc49a]" : "border-[var(--gt-line)]"}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="block w-full space-y-1 p-4 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-lg font-bold">{r.payer_name}<span className="ml-2 text-sm font-normal text-[var(--gt-muted)]">{r.receipt_no}</span></span>
          <span className="font-bold tabular-nums">{formatBaht(r.total)} บาท</span>
        </div>
        <p className="text-sm text-[var(--gt-muted)]">ในนาม{ISSUED_TO[r.issued_to as keyof typeof ISSUED_TO]}{r.paid_by ? ` · ชำระโดย ${r.paid_by}` : ""} · นักกีฬา {r.lines.length} คน{r.extras.length ? ` + ${r.extras.length} รายการ` : ""} · {thaiLongDate(r.issue_date)}{r.academy_name ? ` · สถาบัน ${r.academy_name} ดาวน์โหลดได้` : ""}</p>
        {cancelled ? <span className="inline-flex min-h-8 items-center rounded-full border-2 border-[#e6a3a3] bg-[#fff1f1] px-3 text-sm font-bold text-[#a1251b]">ยกเลิกแล้ว{r.cancel_reason ? ` · ${r.cancel_reason}` : ""}</span>
          : <span className={`inline-flex min-h-8 items-center rounded-full border-2 px-3 text-sm font-bold ${signed ? "border-[#7cc49a] bg-[#eefaf2] text-[#17643a]" : "border-[#e3b23c] bg-[#fff6d8] text-[#7a540c]"}`}>
            {signed ? `✓ เซ็นแล้ว${r.signature_data ? " (ออนไลน์)" : ""}${r.has_signed_file ? " (แนบไฟล์)" : ""}` : "ยังไม่เซ็น"}</span>}
      </button>
      {open && !cancelled && (
        <div className="space-y-3 border-t-2 border-[var(--gt-line)] p-4">
          {miss.length > 0 && <p className="text-sm font-semibold text-[#a1251b]">ยังขาด: {miss.join(" · ")} — กด “แก้ไข” เพื่อเติม</p>}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <button type="button" disabled={!!busy} onClick={() => void run(() => openFeeReceipt(r))} className="gt-outline-btn min-h-11 px-4 font-semibold">👁 ดู PDF</button>
            <button type="button" disabled={!!busy} onClick={() => void run(() => downloadFeeReceipt(r))} className="gt-outline-btn min-h-11 px-4 font-semibold">⬇ ดาวน์โหลด PDF</button>
          </div>
          <div className="space-y-2 rounded-xl border-2 border-[#e3b23c] bg-[#fffaf0] p-3">
            <p className="font-bold">ลายเซ็นผู้รับเงิน — เลือกแบบใดก็ได้</p>
            {r.signature_data && <img src={r.signature_data} alt="ลายเซ็น" className="h-16 rounded-lg border border-[var(--gt-line)] bg-white p-1" />}
            <div className="grid gap-2 sm:grid-cols-3">
              <button type="button" disabled={!!busy} onClick={() => setSigning(true)} className="min-h-12 rounded-xl bg-[#0b3f86] px-3 font-bold text-white">✍️ 1. เซ็นออนไลน์ (มือถือ)</button>
              <button type="button" disabled={!!busy} onClick={() => void run(() => downloadFeeReceipt(r))} className="min-h-12 rounded-xl border-2 border-[#0b3f86] bg-white px-3 font-semibold text-[#0b3f86]">⬇ 2–3. โหลดไปเซ็นใน PDF / พิมพ์เซ็น</button>
              <label className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[#0b4f9e] bg-white px-3 text-center font-semibold text-[#0b3f86] ${busy ? "pointer-events-none opacity-60" : ""}`}>
                {busy === "file" ? "กำลังอัปโหลด…" : r.has_signed_file ? "🔄 เปลี่ยนไฟล์ที่เซ็นแล้ว" : "📎 แนบใบที่เซ็นแล้ว (PDF/รูป)"}
                <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void attach(f); }} />
              </label>
            </div>
            {r.signed_file_path && <SignedFile path={r.signed_file_path} label="ใบเสร็จที่เซ็นแล้ว" />}
            {signed && <button type="button" disabled={!!busy} onClick={() => { if (window.confirm("ล้างลายเซ็นและไฟล์ที่เซ็นของใบนี้?")) void sign({}, "ล้างลายเซ็นแล้ว"); }} className="min-h-10 rounded-lg border-2 border-[#c6d3e6] bg-white px-3 text-sm">ล้างลายเซ็น</button>}
          </div>
          <div className="space-y-2 rounded-xl border-2 border-[#06c755] bg-[#f3fff7] p-3">
            <p className="font-bold">ส่งให้ครู</p>
            <p className="break-all rounded-lg bg-white px-3 py-2 font-mono text-xs">{link}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl bg-[#06c755] px-4 font-bold text-white">📋 คัดลอกลิงก์ + ข้อความ</button>
              <a href={`https://line.me/R/share?text=${encodeURIComponent(`ใบเสร็จรับเงิน ${r.receipt_no} · ${r.event_title}\nดาวน์โหลด: ${link}`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-xl border-2 border-[#06c755] bg-white px-4 font-bold text-[#067a36]">ส่งทาง LINE</a>
            </div>
            <p className="text-xs text-[var(--gt-muted)]">ใครมีลิงก์นี้ดาวน์โหลดใบเสร็จได้ (ไม่ต้องเข้าสู่ระบบ) · ใบที่เซ็นออนไลน์จะมีลายเซ็นในไฟล์ · ใบที่แนบไฟล์เซ็นแล้ว ครูโหลดได้ที่หน้าสถาบัน (ถ้าผูกสถาบัน) หรือส่งไฟล์ให้ครูเอง</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onEdit} className="gt-outline-btn min-h-11 px-4">แก้ไข</button>
            <button type="button" onClick={async () => { const reason = window.prompt(`ยกเลิกใบเสร็จ ${r.receipt_no}? เลขนี้จะไม่ถูกนำกลับมาใช้\nเหตุผล (ไม่บังคับ):`, ""); if (reason === null) return; const { data } = await staffDb()!.rpc("gt_staff_fee_receipt_cancel_v1", { p_id: r.id, p_reason: reason }); if (data?.ok) await reload(); }} className="min-h-11 rounded-xl border-2 border-red-300 px-4 text-red-700">ยกเลิกใบเสร็จ</button>
          </div>
          {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
        </div>
      )}
      {signing && <SignaturePad busy={busy === "sign"} onCancel={closeSign} onSave={async (png) => { if (await sign({ p_signature: png }, "เซ็นแล้ว · ลายเซ็นอยู่ในไฟล์ PDF ของใบนี้")) setSigning(false); }} />}
    </article>
  );
}
