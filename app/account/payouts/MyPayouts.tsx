"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { Chip, SignedFile, thaiDate, type PayoutItem } from "@/components/payout/bits";
import ReceiptPreview from "@/components/payout/ReceiptPreview";
import { downloadReceipt, type ReceiptItem } from "@/components/payout/receipt";
import { BUCKET, FIELD_LABEL, MAX_FILE, METHOD_LABEL, PRIVACY_NOTE, evidenceText, fileExt, formatBaht, payoutError } from "@/lib/payout-docs.mjs";
import { missingText, receiptMissing, thaiLongDate } from "@/lib/payout-receipt.mjs";

type Prefill = Partial<Pick<PayoutItem, "id_name" | "address" | "phone" | "method" | "bank_name" | "account_name" | "account_no" | "guardian" | "guardian_name" | "guardian_relation">>;
type Loaded = { uid: string; prefill: Prefill; items: PayoutItem[] };
type Form = { id_name: string; address: string; phone: string; method: "" | "cash" | "transfer"; bank_name: string; account_name: string; account_no: string;
  guardian: boolean; guardian_name: string; guardian_relation: string; id_copy_path: string };

const BANKS = ["กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรีอยุธยา", "ทหารไทยธนชาต (ttb)", "ออมสิน", "ธ.ก.ส.", "ยูโอบี", "ซีไอเอ็มบี", "เกียรตินาคินภัทร", "แลนด์ แอนด์ เฮ้าส์", "อื่น ๆ"];
const input = "min-h-12 w-full rounded-xl border-2 border-[#bcd1eb] bg-white px-3 text-base text-[#14213d] focus:border-[#0b4f9e] focus:outline-none";

/** Recipient (referee / athlete / parent): one card per payment, own data only. */
export default function MyPayouts() {
  const [state, setState] = useState<"loading" | "out" | "error" | Loaded>("loading");
  const load = useCallback(async () => {
    const db = staffDb();
    if (!db) { setState("out"); return; }
    const { data: s } = await db.auth.getSession();
    if (!s.session) { setState("out"); return; }
    const { data, error } = await db.rpc("gt_my_payouts_v1");
    if (error || !data?.ok) { setState("error"); return; }
    setState({ uid: data.uid, prefill: data.prefill ?? {}, items: data.items ?? [] });
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  if (state === "loading") return <p role="status" className="py-16 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (state === "out") return <div className="gt-card space-y-3 p-6 text-center"><h1 className="text-xl font-bold">กรุณาเข้าสู่ระบบก่อน</h1><Link href="/login?next=/account/payouts" className="gt-cta-btn inline-flex min-h-12 items-center px-6">เข้าสู่ระบบ</Link></div>;
  if (state === "error") return <div role="alert" className="gt-card space-y-3 p-6"><p>โหลดข้อมูลไม่สำเร็จ</p><button type="button" onClick={() => void load()} className="gt-outline-btn min-h-11 px-4">ลองใหม่</button></div>;

  return (
    <div className="space-y-4">
      <Link href="/account" className="inline-flex min-h-11 items-center font-semibold text-[var(--gt-brand)]">← บัญชีของฉัน</Link>
      <section className="rounded-[22px] border-[3px] border-[#0b3f86] bg-gradient-to-br from-[#0b3f86] to-[#1458b8] p-5 text-white shadow-md">
        <h1 className="text-2xl font-bold">เอกสารการรับเงิน</h1>
        <p className="mt-1 text-base text-[#dbe8ff]">ค่าตอบแทนกรรมการ และเงินรางวัลนักกีฬา · ผู้จัดกำหนดรายการ คุณกรอกข้อมูลผู้รับและแนบเอกสาร</p>
        <p className="mt-3 rounded-xl border-2 border-[#e3b23c] bg-[#fff8e3] p-3 text-sm font-semibold text-[#5c430c]">🔒 {PRIVACY_NOTE} · เห็นได้เฉพาะคุณและผู้จัดของงานนั้น</p>
      </section>
      <HowTo />
      {state.items.length === 0 ? (
        <p className="gt-card p-6 text-center text-[var(--gt-muted)]">ยังไม่มีรายการรับเงิน · เมื่อผู้จัดเพิ่มรายการให้คุณ จะขึ้นที่หน้านี้</p>
      ) : state.items.map((it) => <PayoutCard key={it.id} it={it} uid={state.uid} prefill={state.prefill} reload={load} />)}
    </div>
  );
}

function initialForm(it: PayoutItem, p: Prefill): Form {
  const fresh = !it.submitted_at && !it.id_name;
  const src: Prefill = fresh ? p : it;
  return {
    id_name: src.id_name ?? "", address: src.address ?? "", phone: src.phone ?? "", method: (src.method as Form["method"]) ?? "",
    bank_name: src.bank_name ?? "", account_name: src.account_name ?? "", account_no: src.account_no ?? "",
    guardian: Boolean(src.guardian), guardian_name: src.guardian_name ?? "", guardian_relation: src.guardian_relation ?? "",
    id_copy_path: it.id_copy_path ?? "",
  };
}

function PayoutCard({ it, uid, prefill, reload }: { it: PayoutItem; uid: string; prefill: Prefill; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(it.doc_status === "fix" || it.doc_status === "incomplete");
  const [form, setForm] = useState<Form>(() => initialForm(it, prefill));
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState<ReceiptItem | null>(null);
  const cancelled = !!it.cancelled_at;
  const rMissing: string[] = it.receipt_missing ?? receiptMissing(it);
  const locked = it.doc_status === "approved" || it.receipt_status === "approved" || cancelled;
  const fromProfile = !it.submitted_at && !it.id_name && Object.keys(prefill).length > 0;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const flag = (f: string) => it.doc_status === "fix" && it.fix_fields.includes(f) || missing.includes(f);
  const box = (f: string) => (flag(f) ? "rounded-xl border-2 border-[#e6a3a3] bg-[#fff6f6] p-2" : "");

  const upload = async (file: File, kind: "id" | "receipt") => {
    const ext = fileExt(file);
    if (!ext) throw new Error("รองรับเฉพาะรูปภาพ (JPG, PNG, WEBP) หรือ PDF");
    if (file.size > MAX_FILE) throw new Error("ไฟล์ใหญ่เกิน 10 MB");
    const path = `${uid}/${it.id}/${kind}-${crypto.randomUUID()}.${ext}`;
    const { error } = await staffDb()!.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error("อัปโหลดไม่สำเร็จ กรุณาลองใหม่");
    return path;
  };

  const save = async (submit: boolean, override?: Partial<Form>, quiet = false) => {
    setBusy(submit ? "submit" : "save"); setMsg(null);
    const data = { ...form, ...override };
    const { data: res, error } = await staffDb()!.rpc("gt_my_payout_save_v1", { p_item: it.id, p_data: data, p_submit: submit });
    setBusy("");
    if (error || !res?.ok) {
      if (res?.error === "MISSING") { setMissing(res.missing ?? []); setMsg({ text: `ยังขาด: ${missingText(res.missing ?? [])}`, bad: true }); return false; }
      setMsg({ text: payoutError(res?.error, error?.message), bad: true }); return false;
    }
    setMissing(submit ? [] : (res.receipt_missing ?? []));
    if (!quiet) setMsg({ text: submit ? "ส่งให้ผู้จัดตรวจแล้ว" : (res.receipt_missing ?? []).length
      ? `บันทึกแล้ว · ใบรับเงินยังต้องกรอก: ${missingText(res.receipt_missing)}` : "บันทึกแล้ว · ดูตัวอย่างหรือดาวน์โหลดใบรับเงินได้เลย" });
    await reload();
    return true;
  };
  const norm = (v: unknown) => (typeof v === "string" ? v.trim() || null : v ?? null);
  const transfer = form.method === "transfer";
  const dirty = !locked && ([
    [form.id_name, it.id_name], [form.address, it.address], [form.phone.replace(/[^0-9+]/g, ""), it.phone], [form.method, it.method],
    [transfer ? form.bank_name : null, it.bank_name], [transfer ? form.account_name : null, it.account_name],
    [transfer ? form.account_no.replace(/[^0-9-]/g, "") : null, it.account_no], [form.guardian, it.guardian],
    [form.guardian ? form.guardian_name : null, it.guardian_name], [form.guardian ? form.guardian_relation : null, it.guardian_relation],
  ] as const).some(([a, b]) => norm(a) !== norm(b));
  /** Receipt from the saved data (unsaved edits are saved first, so the PDF always matches what is stored). */
  const receiptFor = async (): Promise<ReceiptItem | null> => {
    let src: ReceiptItem = it;
    if (dirty) {
      if (!(await save(false, undefined, true))) return null;
      src = { ...it, ...form, method: form.method || null, phone: form.phone.replace(/[^0-9+]/g, ""),
        bank_name: form.method === "transfer" ? form.bank_name : null, account_name: form.method === "transfer" ? form.account_name : null,
        account_no: form.method === "transfer" ? form.account_no.replace(/[^0-9-]/g, "") : null };
    }
    const miss = receiptMissing(src);
    if (miss.length) { setMissing(miss); setOpen(true); setMsg({ text: `กรอกให้ครบก่อนสร้างใบรับเงิน: ${missingText(miss)}`, bad: true }); return null; }
    return src;
  };

  const pickId = async (file: File | undefined) => {
    if (!file) return;
    setBusy("id"); setMsg(null);
    try { const path = await upload(file, "id"); set("id_copy_path", path); await save(false, { id_copy_path: path }); }
    catch (e) { setMsg({ text: e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", bad: true }); }
    setBusy("");
  };
  const pickReceipt = async (file: File | undefined) => {
    if (!file) return;
    setBusy("receipt"); setMsg(null);
    try {
      const path = await upload(file, "receipt");
      const { data, error } = await staffDb()!.rpc("gt_my_payout_receipt_v1", { p_item: it.id, p_path: path });
      if (data?.error === "MISSING") { setMissing(data.missing ?? []); throw new Error(`กรอกให้ครบก่อนแนบใบรับเงิน: ${missingText(data.missing ?? [])}`); }
      if (error || !data?.ok) throw new Error(payoutError(data?.error, error?.message));
      setMsg({ text: "แนบใบรับเงินที่ลงนามแล้ว · รอผู้จัดตรวจ" }); await reload();
    } catch (e) { setMsg({ text: e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", bad: true }); }
    setBusy("");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(evidenceText(it.kind, it.title)); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* not allowed */ }
  };
  const receipt = async (how: "pdf" | "preview") => {
    setMsg(null);
    const src = await receiptFor();
    if (!src) return;
    if (how === "preview") { setPreview(src); return; }
    setBusy("pdf");
    try { await downloadReceipt(src); } catch { setMsg({ text: "สร้างใบรับเงินไม่สำเร็จ ลองใหม่อีกครั้ง", bad: true }); }
    setBusy("");
  };

  return (
    <article className="overflow-hidden rounded-[22px] border-2 border-[#0a2456] bg-white shadow-[0_6px_20px_rgba(10,36,86,0.12)]">
      <header>
        <div className="flex items-center gap-3 bg-[#0a1f4d] px-4 py-3 sm:px-6 sm:py-4">
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[2.5px] border-[#e3b23c] text-[#e3b23c] sm:h-14 sm:w-14">
            {it.kind === "referee" ? (
              <svg viewBox="0 0 32 32" className="h-6 w-6 sm:h-8 sm:w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 15.5a6.5 6.5 0 1 0 13 0V14h11v-3.5H14.5" /><circle cx="10.5" cy="15.5" r="2" /><path d="M20 6.5l1.3-2.6M24.5 7.5l2.3-1.8M16.5 6l-.4-2.8" />
              </svg>
            ) : (
              <svg viewBox="0 0 32 32" className="h-6 w-6 sm:h-8 sm:w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 5h12v7a6 6 0 0 1-12 0V5Z" /><path d="M10 7H5.5a4.5 4.5 0 0 0 4.7 6M22 7h4.5a4.5 4.5 0 0 1-4.7 6M16 18v5M11 27h10M12.5 23h7v4h-7z" />
              </svg>
            )}
          </span>
          <h2 className="min-w-0 flex-1 text-xl font-bold text-white sm:text-2xl">{it.kind === "referee" ? "ค่าตอบแทนกรรมการ" : "เงินรางวัล"}</h2>
          <span className="shrink-0 text-xs text-[#c7d6f2] sm:text-sm">เลขที่ {it.doc_no}</span>
        </div>
        <div className="h-1.5 bg-[linear-gradient(90deg,#c9971f,#f6dc7a,#c9971f)]" />
        <div className="relative space-y-4 px-4 py-4 sm:px-6 sm:py-5">
          <span aria-hidden="true" className="absolute right-4 top-4 hidden sm:block">
            <span className="absolute right-6 top-0 block h-10 w-12 rounded-[50%] bg-[radial-gradient(circle_at_35%_30%,#5b6170,#0b0d12_65%)] shadow-md" />
            <span className="relative mt-3 block h-10 w-12 rounded-[50%] bg-[radial-gradient(circle_at_35%_30%,#fff,#e1e5ec_60%,#a9b1bf)] shadow-md" />
          </span>
          <div className="sm:pr-24">
            <p className="text-sm text-[#5b6f88]">ชื่องานแข่งขัน</p>
            <p className="break-words text-2xl font-bold leading-tight text-[#0a1f4d] sm:text-3xl">{it.title || it.tournament}</p>
            {it.detail && <p className="mt-1 text-base font-semibold text-[#14213d]">{it.detail}</p>}
          </div>
          <div className="flex items-center gap-3">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-9 w-9 shrink-0 text-[#0a1f4d]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01M16 17h.01" strokeWidth="2.6" />
            </svg>
            <div><p className="text-sm text-[#5b6f88]">{it.kind === "referee" ? "วันที่ปฏิบัติหน้าที่" : "วันที่แข่งขัน"}</p><p className="text-lg font-bold text-[#0a1f4d]">{(it.work_date ?? it.event_date) ? thaiLongDate((it.work_date ?? it.event_date)!) : "—"}</p></div>
          </div>
          <div className="h-[2px] bg-[#e3b23c]" />
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <p className="text-xl font-bold text-[#0a1f4d]">{it.kind === "referee" ? "ค่าตอบแทน" : "เงินรางวัล"}</p>
            <p className="text-right"><span className="text-4xl font-bold text-[#c9971f] sm:text-5xl">{formatBaht(it.amount).replace(/\.00$/, "")}</span> <span className="text-xl font-bold text-[#0a1f4d]">บาท</span></p>
          </div>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-xl border-2 border-[#e3b23c] bg-[#fffaf0] px-3 py-2"><dt className="text-[#7a540c]">วันที่รับเงิน</dt><dd className="text-base font-bold text-[#3d2a04]">{it.receive_date ? thaiLongDate(it.receive_date) : "ผู้จัดยังไม่กำหนด"}</dd></div>
            {it.payer_name && <div className="rounded-xl border-2 border-[#d5e2f3] bg-white px-3 py-2"><dt className="text-[var(--gt-muted)]">ผู้จ่ายเงิน</dt><dd className="text-base font-bold text-[#14213d]">{it.payer_name}</dd></div>}
          </dl>
          {cancelled ? <p className="inline-flex min-h-8 items-center rounded-full border-2 border-[#e6a3a3] bg-[#fff1f1] px-3 text-sm font-bold text-[#a1251b]">ยกเลิกรายการแล้ว</p>
            : <div className="flex flex-wrap gap-1.5"><Chip group="doc" value={it.doc_status} /><Chip group="receipt" value={it.receipt_status} /><Chip group="pay" value={it.pay_status} /></div>}
          <p className="text-xs text-[var(--gt-muted)]">ชื่องาน รายละเอียด จำนวนเงิน และวันที่รับเงิน ผู้จัดเป็นผู้กำหนด · ถ้าไม่ถูกต้องให้แจ้งผู้จัด</p>
        </div>
      </header>

      {cancelled ? (
        <div className="p-4"><p role="status" className="rounded-xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-3 text-[#7d1d15]">ผู้จัดยกเลิกรายการนี้แล้ว{it.cancel_reason ? `: “${it.cancel_reason}”` : ""} · ไม่ต้องกรอกหรือแนบเอกสาร</p></div>
      ) : <div className="space-y-4 p-4">
        {it.doc_status === "fix" && (
          <div role="alert" className="rounded-xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-3 text-[#7d1d15]">
            <p className="font-bold">ผู้จัดส่งกลับให้แก้ไข</p>
            {it.doc_note && <p className="mt-1">“{it.doc_note}”</p>}
            {it.fix_fields.length > 0 && <p className="mt-1 text-sm">ส่วนที่ต้องแก้: {it.fix_fields.map((f) => FIELD_LABEL[f as keyof typeof FIELD_LABEL] ?? f).join(" · ")}</p>}
          </div>
        )}
        {it.pay_status === "paid" && (
          <div className="rounded-xl border-2 border-[#7cc49a] bg-[#eefaf2] p-3 text-[#17643a]">
            <p className="font-bold">ผู้จัดบันทึกว่าจ่ายแล้ว</p>
            <p className="text-sm">{thaiDate(it.paid_on)} · {formatBaht(it.paid_amount)} บาท · {it.paid_method ? METHOD_LABEL[it.paid_method] : ""}</p>
            {it.transfer_proof_path && <div className="mt-2"><SignedFile path={it.transfer_proof_path} label="สลิปการโอน / ใบเสร็จ" /></div>}
          </div>
        )}

        {locked ? (
          <details className="rounded-xl border-2 border-[#d5e2f3] px-3">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold">ข้อมูลผู้รับ (ผ่านการตรวจแล้ว แก้ไขไม่ได้)</summary>
            <dl className="space-y-1 pb-3 text-sm">
              <div><dt className="inline text-[var(--gt-muted)]">ชื่อตามบัตร: </dt><dd className="inline">{it.id_name}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">ที่อยู่: </dt><dd className="inline">{it.address}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">เบอร์: </dt><dd className="inline">{it.phone}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">วิธีรับเงิน: </dt><dd className="inline">{it.method ? METHOD_LABEL[it.method] : ""}{it.method === "transfer" ? ` · ${it.bank_name} · ${it.account_name} · ${it.account_no}` : ""}</dd></div>
              {it.guardian && <div><dt className="inline text-[var(--gt-muted)]">ผู้ปกครองรับแทน: </dt><dd className="inline">{it.guardian_name} ({it.guardian_relation})</dd></div>}
            </dl>
          </details>
        ) : (
          <>
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between rounded-xl border-2 border-[#0b4f9e] bg-[#eef4ff] px-4 font-bold text-[#0b3f86]">
              <span>{it.doc_status === "review" ? "ดู / แก้ข้อมูลที่ส่งแล้ว (รอตรวจ)" : "กรอกข้อมูลผู้รับเงิน"}</span><span aria-hidden="true">{open ? "▴" : "▾"}</span>
            </button>
            {open && (
              <div className="space-y-4">
                {fromProfile && <p className="rounded-xl bg-[#eef4ff] p-3 text-sm text-[#164476]">ดึงข้อมูลเดิมจากโปรไฟล์มาให้แล้ว กรุณาตรวจให้ตรงกับบัตรประชาชนก่อนส่ง</p>}
                <label className={`block space-y-1 ${box("id_name")}`}><span className="font-semibold">ชื่อ–นามสกุลตามบัตรประชาชน</span>
                  <input className={input} value={form.id_name} onChange={(e) => set("id_name", e.target.value)} autoComplete="name" /></label>
                <label className={`block space-y-1 ${box("address")}`}><span className="font-semibold">ที่อยู่</span>
                  <textarea className={`${input} min-h-24 py-2`} value={form.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" /></label>
                <label className={`block space-y-1 ${box("phone")}`}><span className="font-semibold">เบอร์โทรศัพท์</span>
                  <input className={input} value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="tel" placeholder="08x-xxx-xxxx" /></label>
                <fieldset className={`space-y-2 ${box("method")}`}><legend className="font-semibold">วิธีรับเงิน</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(["cash", "transfer"] as const).map((m) => (
                      <label key={m} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 font-semibold ${form.method === m ? "border-[#c9971f] bg-[#fff6d8] text-[#3d2a04]" : "border-[#bcd1eb] bg-white"}`}>
                        <input type="radio" name={`method-${it.id}`} className="sr-only" checked={form.method === m} onChange={() => set("method", m)} />{m === "cash" ? "💵 เงินสด" : "🏦 โอนเงิน"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {form.method === "transfer" && (
                  <div className={`space-y-3 rounded-xl border-2 border-[#d5e2f3] p-3 ${box("bank")}`}>
                    <label className="block space-y-1"><span className="font-semibold">ธนาคาร</span>
                      <select className={input} value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)}><option value="">เลือกธนาคาร</option>{BANKS.map((b) => <option key={b}>{b}</option>)}</select></label>
                    <label className="block space-y-1"><span className="font-semibold">ชื่อบัญชี</span>
                      <input className={input} value={form.account_name} onChange={(e) => set("account_name", e.target.value)} /></label>
                    <label className="block space-y-1"><span className="font-semibold">เลขบัญชี</span>
                      <input className={input} value={form.account_no} onChange={(e) => set("account_no", e.target.value)} inputMode="numeric" placeholder="xxx-x-xxxxx-x" /></label>
                  </div>
                )}
                <div className={`space-y-2 ${box("guardian")}`}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-[#bcd1eb] px-3 font-semibold">
                    <input type="checkbox" className="h-5 w-5" checked={form.guardian} onChange={(e) => set("guardian", e.target.checked)} />ผู้ปกครองรับเงินแทน
                  </label>
                  {form.guardian && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-1"><span className="font-semibold">ชื่อผู้ปกครอง</span><input className={input} value={form.guardian_name} onChange={(e) => set("guardian_name", e.target.value)} /></label>
                      <label className="block space-y-1"><span className="font-semibold">ความสัมพันธ์</span><input className={input} value={form.guardian_relation} onChange={(e) => set("guardian_relation", e.target.value)} placeholder="เช่น บิดา มารดา" /></label>
                    </div>
                  )}
                </div>

                <section className={`space-y-3 rounded-2xl border-2 border-[#e3b23c] bg-[#fffaf0] p-3 ${flag("id_copy") ? "ring-2 ring-[#e6a3a3]" : ""}`}>
                  <h3 className="font-bold text-[#5c430c]">🪪 สำเนาบัตรประชาชนที่ลงนาม{form.guardian ? " (ของผู้ปกครองที่รับแทน)" : ""}</h3>
                  <p className="text-xs text-[#7a540c]">แยกจากใบรับเงิน · ใช้ให้ผู้จัดตรวจเอกสาร (ไม่ต้องรอตรวจก็ดาวน์โหลดใบรับเงินได้)</p>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-[#3d2a04]">
                    <li>เขียนข้อความนี้บนสำเนาบัตร:</li>
                  </ol>
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-[#c9971f] bg-white p-3">
                    <p className="min-w-0 flex-1 font-semibold">“{evidenceText(it.kind, it.title)}”</p>
                    <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl border-2 border-[#0b4f9e] bg-[#eef4ff] px-4 text-sm font-bold text-[#0b3f86]">{copied ? "✓ คัดลอกแล้ว" : "คัดลอกข้อความ"}</button>
                  </div>
                  <ol start={2} className="list-decimal space-y-1 pl-5 text-sm text-[#3d2a04]">
                    <li>เขียน <b>“สำเนาถูกต้อง”</b> ลงลายมือชื่อ และวันที่ <b>ด้วยตัวเอง</b> (ระบบไม่ลงชื่อแทน)</li>
                    <li>ถ่ายรูป แคปหน้าจอ หรือสแกนเป็น PDF แล้วแนบ (ไม่เกิน 10 MB)</li>
                  </ol>
                  {form.id_copy_path ? (
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-[#17643a]">✓ ไฟล์ที่แนบ (ตรวจก่อนส่ง)</p>
                      <SignedFile path={form.id_copy_path} label="สำเนาบัตร" big />
                      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border-2 border-[#bcd1eb] bg-white px-4 font-semibold text-[#0b4f9e]">
                        {busy === "id" ? "กำลังอัปโหลด…" : "เปลี่ยนไฟล์"}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickId(e.target.files?.[0])} />
                      </label>
                    </div>
                  ) : (
                    <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0b4f9e] bg-white px-4 font-bold text-[#0b3f86]">
                      {busy === "id" ? "กำลังอัปโหลด…" : "📎 เลือกรูป แคปหน้าจอ หรือ PDF สำเนาบัตร"}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickId(e.target.files?.[0])} />
                    </label>
                  )}
                </section>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" disabled={!!busy} onClick={() => void save(false)} className="gt-outline-btn min-h-12 font-semibold disabled:opacity-60">{busy === "save" ? "กำลังบันทึก…" : "💾 บันทึกข้อมูล"}</button>
                  <button type="button" disabled={!!busy} onClick={() => void save(true)} className="gt-cta-btn min-h-12 font-bold disabled:opacity-60">{busy === "submit" ? "กำลังส่ง…" : "ส่งให้ผู้จัดตรวจ"}</button>
                </div>
              </div>
            )}
          </>
        )}

        <section className="space-y-3 rounded-2xl border-[3px] border-[#0b3f86] bg-[#f6f9ff] p-3">
          <h3 className="text-lg font-bold text-[#0b3f86]">🧾 ใบรับเงิน A4 · {it.doc_no}</h3>
          {rMissing.length > 0
            ? <p className="rounded-xl border-2 border-[#e3b23c] bg-[#fff8e3] p-2 text-sm text-[#5c430c]">ต้องกรอกและบันทึกก่อน: <b>{missingText(rMissing)}</b></p>
            : <p className="text-sm">ข้อมูลครบแล้ว · ดาวน์โหลดหรือพิมพ์ แล้ว <b>ลงลายมือชื่อด้วยตัวเอง</b> → ถ่ายรูป หรือแคปหน้าจอ แล้วแนบด้านล่าง · เลขที่เอกสารเดิมทุกครั้งที่พิมพ์ซ้ำ</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" disabled={!!busy} onClick={() => void receipt("preview")} className="gt-outline-btn min-h-12 bg-white font-bold disabled:opacity-60">👁 ดูตัวอย่างใบรับเงิน</button>
            <button type="button" disabled={!!busy} onClick={() => void receipt("pdf")} className="gt-cta-btn min-h-12 font-bold disabled:opacity-60">{busy === "pdf" ? "กำลังสร้าง…" : "⬇ ดาวน์โหลด / พิมพ์ PDF A4"}</button>
          </div>
          <p className="text-xs text-[var(--gt-muted)]">การดาวน์โหลด พิมพ์ หรือแนบใบรับเงิน ไม่ได้แปลว่าได้รับเงินแล้ว · ผู้จัดเป็นผู้บันทึกสถานะการจ่ายเงินแยกต่างหาก</p>
          <div className="space-y-2 rounded-xl border-2 border-dashed border-[#0b4f9e] bg-white p-3">
            <p className="font-bold text-[#0b3f86]">📎 ใบรับเงินที่ลงนามแล้ว <span className="text-sm font-normal text-[var(--gt-muted)]">(คนละไฟล์กับสำเนาบัตร)</span></p>
            {it.receipt_note && it.receipt_status === "none" && <p role="alert" className="rounded-xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-2 text-sm text-[#7d1d15]">“{it.receipt_note}” · กรุณาแนบใหม่</p>}
            {it.signed_receipt_path && <div className="space-y-1"><p className="text-sm font-semibold">ไฟล์ที่แนบ{it.receipt_by_staff ? " (ผู้จัดแนบให้จากหน้างาน)" : ""}</p><SignedFile path={it.signed_receipt_path} label="ใบรับเงินที่ลงนาม" big /></div>}
            {it.receipt_status === "approved" ? <p className="text-sm font-semibold text-[#17643a]">✓ ผู้จัดตรวจใบรับเงินแล้ว</p>
              : rMissing.length > 0 ? <p className="text-sm text-[var(--gt-muted)]">แนบได้หลังกรอกข้อมูลผู้รับครบ</p> : (
              <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0b4f9e] bg-[#eef4ff] px-4 text-center font-bold text-[#0b3f86]">
                {busy === "receipt" ? "กำลังอัปโหลด…" : it.signed_receipt_path ? "🔄 เปลี่ยนไฟล์ใบรับเงินที่ลงนาม" : "📎 แนบใบรับเงินที่ลงนามแล้ว (รูป แคปหน้าจอ หรือ PDF)"}
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickReceipt(e.target.files?.[0])} />
              </label>
            )}
          </div>
        </section>
        {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "border-2 border-[#e6a3a3] bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
      </div>}
      {preview && <ReceiptPreview it={preview} onClose={() => setPreview(null)} />}
    </article>
  );
}

const STEPS: [string, string][] = [
  ["กรอกข้อมูลผู้รับ", "ชื่อ–นามสกุลตามบัตร ที่อยู่ เบอร์โทร และวิธีรับเงิน (เงินสด / โอน)"],
  ["สำเนาบัตรประชาชน", "เขียนข้อความที่ระบบให้ + “สำเนาถูกต้อง” ลงชื่อ วันที่ → ถ่ายรูป หรือแคปหน้าจอ แล้วแนบ"],
  ["ใบรับเงิน", "กดดาวน์โหลด → เซ็นชื่อ → ถ่ายรูป หรือแคปหน้าจอ แล้วแนบกลับ"],
  ["ส่งให้ผู้จัดตรวจ", "ถ้าต้องแก้ จะมีกรอบแดงบอกช่องที่ต้องแก้"],
  ["รอรับเงิน", "เมื่อผู้จัดจ่ายแล้ว จะเห็นสลิปการโอนในหน้านี้"],
];

function HowTo() {
  return (
    <section aria-labelledby="payout-howto" className="space-y-3 rounded-[22px] border-[3px] border-[#e3b23c] bg-[#fffaf0] p-4">
      <h2 id="payout-howto" className="text-lg font-bold text-[#5c430c]">ทำตามนี้ 5 ขั้น · ใช้ทั้งนักกีฬาและกรรมการ</h2>
      <ol className="space-y-2">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0b3f86] font-bold text-white">{i + 1}</span>
            <span className="min-w-0"><b className="text-[#14213d]">{t}</b><span className="block text-sm text-[#3d2a04]">{d}</span></span>
          </li>
        ))}
      </ol>
      <p className="rounded-xl border-2 border-[#0b4f9e] bg-white p-3 text-sm text-[#14213d]">👨‍👩‍👧 <b>นักกีฬาเด็ก:</b> ติ๊ก “ผู้ปกครองรับเงินแทน” แล้วใช้<b>บัตรประชาชนของผู้ปกครอง</b> และให้ผู้ปกครองเซ็นใบรับเงิน</p>
    </section>
  );
}
