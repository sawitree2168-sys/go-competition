"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { Chip, SignedFile, thaiDate, withPrizeTransfer, type PayoutItem } from "@/components/payout/bits";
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
    setState({ uid: data.uid, prefill: data.prefill ?? {}, items: ((data.items ?? []) as PayoutItem[]).map(withPrizeTransfer) });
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
    if (miss.length) { setMissing(miss); setMsg({ text: `กรอกให้ครบก่อนสร้างใบรับเงิน: ${missingText(miss)}`, bad: true }); return null; }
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
  const [downloaded, setDownloaded] = useState(() => { try { return localStorage.getItem(`payout-dl-${it.id}`) === "1"; } catch { return false; } });
  const has = (v: unknown) => String(v ?? "").trim() !== "";
  const dirty1 = !locked && ([[form.id_name, it.id_name], [form.address, it.address], [form.phone.replace(/[^0-9+]/g, ""), it.phone], [form.guardian, it.guardian],
    [form.guardian ? form.guardian_name : null, it.guardian_name], [form.guardian ? form.guardian_relation : null, it.guardian_relation]] as const).some(([a, b]) => norm(a) !== norm(b));
  const dirty2 = !locked && ([[form.method, it.method], [transfer ? form.bank_name : null, it.bank_name], [transfer ? form.account_name : null, it.account_name],
    [transfer ? form.account_no.replace(/[^0-9-]/g, "") : null, it.account_no]] as const).some(([a, b]) => norm(a) !== norm(b));
  const s1 = locked || (!dirty1 && !["id_name", "address", "phone", "guardian"].some((f) => rMissing.includes(f)) && has(it.id_name));
  const s2 = locked || (!dirty2 && !["method", "bank"].some((f) => rMissing.includes(f)) && has(it.method));
  const s3 = locked || !!it.id_copy_path;
  const s5 = !!it.signed_receipt_path && it.receipt_status !== "none" || it.receipt_status === "approved";
  const s4 = s1 && s2 && rMissing.length === 0 && (downloaded || s5);
  const s6 = locked || ((it.doc_status === "review" || it.doc_status === "approved") && !dirty);
  const s7 = it.pay_status === "paid";
  const done = [s1, s2, s3, s4, s5, s6, s7];
  const current = done.findIndex((d) => !d);
  const receipt = async (how: "pdf" | "preview") => {
    setMsg(null);
    const src = await receiptFor();
    if (!src) return;
    if (how === "preview") { setPreview(src); return; }
    setBusy("pdf");
    try { await downloadReceipt(src); setDownloaded(true); try { localStorage.setItem(`payout-dl-${it.id}`, "1"); } catch { /* storage off */ } } catch { setMsg({ text: "สร้างใบรับเงินไม่สำเร็จ ลองใหม่อีกครั้ง", bad: true }); }
    setBusy("");
  };

  return (
    <article className="overflow-hidden rounded-[22px] border-2 border-[#0a2456] bg-white shadow-[0_6px_20px_rgba(10,36,86,0.12)]">
      <header>
        <div className="flex items-center gap-3 bg-[#0a1f4d] px-4 py-3 sm:px-6 sm:py-4">
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[2.5px] border-[#e3b23c] text-[#e3b23c] sm:h-14 sm:w-14">
            {it.kind !== "prize" ? (
              <svg viewBox="0 0 32 32" className="h-6 w-6 sm:h-8 sm:w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 15.5a6.5 6.5 0 1 0 13 0V14h11v-3.5H14.5" /><circle cx="10.5" cy="15.5" r="2" /><path d="M20 6.5l1.3-2.6M24.5 7.5l2.3-1.8M16.5 6l-.4-2.8" />
              </svg>
            ) : (
              <svg viewBox="0 0 32 32" className="h-6 w-6 sm:h-8 sm:w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 5h12v7a6 6 0 0 1-12 0V5Z" /><path d="M10 7H5.5a4.5 4.5 0 0 0 4.7 6M22 7h4.5a4.5 4.5 0 0 1-4.7 6M16 18v5M11 27h10M12.5 23h7v4h-7z" />
              </svg>
            )}
          </span>
          <h2 className="min-w-0 flex-1 text-xl font-bold text-white sm:text-2xl">{it.kind === "staff" ? "ค่าตอบแทนสต๊าฟ" : it.kind === "referee" ? "ค่าตอบแทนกรรมการ" : "เงินรางวัล"}</h2>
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
            <div><p className="text-sm text-[#5b6f88]">{it.kind !== "prize" ? "วันที่ปฏิบัติหน้าที่" : "วันที่แข่งขัน"}</p><p className="text-lg font-bold text-[#0a1f4d]">{(it.work_date ?? it.event_date) ? thaiLongDate((it.work_date ?? it.event_date)!) : "—"}</p></div>
          </div>
          <div className="h-[2px] bg-[#e3b23c]" />
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <p className="text-xl font-bold text-[#0a1f4d]">{it.kind !== "prize" ? "ค่าตอบแทน" : "เงินรางวัล"}</p>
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
            <p className="font-bold">{it.paid_source === "prize" ? "ผู้จัดโอนเงินรางวัลแล้ว" : "ผู้จัดบันทึกว่าจ่ายแล้ว"}</p>
            <p className="text-sm">{thaiDate(it.paid_on)} · {formatBaht(it.paid_amount)} บาท · {it.paid_method ? METHOD_LABEL[it.paid_method] : ""}</p>
            {it.transfer_proof_path && <div className="mt-2"><SignedFile path={it.transfer_proof_path} bucket={it.transfer_proof_bucket} label="สลิปการโอน / ใบเสร็จ" /></div>}
          </div>
        )}

        {it.filled_by_staff && !cancelled && <p className="rounded-xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] p-3 text-sm font-semibold">✍ ผู้จัดได้รับหลักฐานที่ส่งมาทางไลน์ และบันทึกให้ในระบบแล้ว{locked ? " — ไม่ต้องส่งซ้ำ" : " · ส่วนที่ยังขาดกรอกเพิ่มได้ด้านล่าง"}</p>}
        {locked && (
          <details className="rounded-xl border-2 border-[#7cc49a] bg-[#eefaf2] px-3">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold text-[#17643a]">✓ ข้อมูลผู้รับ (ผ่านการตรวจแล้ว แก้ไขไม่ได้)</summary>
            <dl className="space-y-1 pb-3 text-sm">
              <div><dt className="inline text-[var(--gt-muted)]">ชื่อตามบัตร: </dt><dd className="inline">{it.id_name}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">ที่อยู่: </dt><dd className="inline">{it.address}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">เบอร์: </dt><dd className="inline">{it.phone}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">วิธีรับเงิน: </dt><dd className="inline">{it.method ? METHOD_LABEL[it.method] : ""}{it.method === "transfer" ? ` · ${it.bank_name} · ${it.account_name} · ${it.account_no}` : ""}</dd></div>
              {it.guardian && <div><dt className="inline text-[var(--gt-muted)]">ผู้ปกครองรับแทน: </dt><dd className="inline">{it.guardian_name} ({it.guardian_relation})</dd></div>}
            </dl>
          </details>
        )}

        <ProgressBar done={done} />

        {!locked && <>
          <Step n={1} done={done[0]} current={current === 0} title="กรอกข้อมูลผู้รับเงิน" hint="พิมพ์ชื่อให้ตรงกับบัตรประชาชน ใส่ที่อยู่ เบอร์โทร ถ้าผู้ปกครองรับเงินแทนให้ติ๊กช่อง แล้วกดบันทึก">
            {fromProfile && <p className="rounded-xl bg-[#eef4ff] p-3 text-sm text-[#164476]">ระบบดึงข้อมูลเดิมมาให้แล้ว กรุณาตรวจให้ตรงกับบัตรประชาชน</p>}
            <label className={`block space-y-1 ${box("id_name")}`}><span className="font-semibold">ชื่อ–นามสกุลตามบัตรประชาชน{form.guardian ? " (ของนักกีฬา)" : ""}</span>
              <input className={input} value={form.id_name} onChange={(e) => set("id_name", e.target.value)} autoComplete="name" /></label>
            <label className={`block space-y-1 ${box("address")}`}><span className="font-semibold">ที่อยู่</span>
              <textarea className={`${input} min-h-24 py-2`} value={form.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" /></label>
            <label className={`block space-y-1 ${box("phone")}`}><span className="font-semibold">เบอร์โทรศัพท์</span>
              <input className={input} value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="tel" placeholder="08x-xxx-xxxx" /></label>
            <div className={`space-y-2 ${box("guardian")}`}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-[#bcd1eb] bg-white px-3 font-semibold">
                <input type="checkbox" className="h-5 w-5" checked={form.guardian} onChange={(e) => set("guardian", e.target.checked)} />ผู้ปกครองรับเงินแทน (นักกีฬาเด็ก)
              </label>
              {form.guardian && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1"><span className="font-semibold">ชื่อ–นามสกุลผู้ปกครอง</span><input className={input} value={form.guardian_name} onChange={(e) => set("guardian_name", e.target.value)} /></label>
                  <label className="block space-y-1"><span className="font-semibold">เกี่ยวข้องเป็น</span><input className={input} value={form.guardian_relation} onChange={(e) => set("guardian_relation", e.target.value)} placeholder="เช่น บิดา มารดา" /></label>
                </div>
              )}
            </div>
            <SaveStep busy={busy} onClick={() => void save(false)} label="บันทึกขั้นที่ 1" />
          </Step>

          <Step n={2} done={done[1]} current={current === 1} title="เลือกวิธีรับเงิน" hint="เลือกเงินสดหรือโอนเงิน ถ้าโอนให้ใส่ธนาคารและเลขบัญชี แล้วกดบันทึก">
            <fieldset className={`space-y-2 ${box("method")}`}><legend className="sr-only">วิธีรับเงิน</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["cash", "transfer"] as const).map((m) => (
                  <label key={m} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 font-semibold ${form.method === m ? "border-[#c9971f] bg-[#fff6d8] text-[#3d2a04]" : "border-[#bcd1eb] bg-white"}`}>
                    <input type="radio" name={`method-${it.id}`} className="sr-only" checked={form.method === m} onChange={() => set("method", m)} />{m === "cash" ? "💵 เงินสด" : "🏦 โอนเงิน"}
                  </label>
                ))}
              </div>
            </fieldset>
            {form.method === "transfer" && (
              <div className={`space-y-3 rounded-xl border-2 border-[#d5e2f3] bg-white p-3 ${box("bank")}`}>
                <label className="block space-y-1"><span className="font-semibold">ธนาคาร</span>
                  <select className={input} value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)}><option value="">เลือกธนาคาร</option>{BANKS.map((b) => <option key={b}>{b}</option>)}</select></label>
                <label className="block space-y-1"><span className="font-semibold">ชื่อบัญชี</span>
                  <input className={input} value={form.account_name} onChange={(e) => set("account_name", e.target.value)} /></label>
                <label className="block space-y-1"><span className="font-semibold">เลขบัญชี</span>
                  <input className={input} value={form.account_no} onChange={(e) => set("account_no", e.target.value)} inputMode="numeric" placeholder="xxx-x-xxxxx-x" /></label>
              </div>
            )}
            <SaveStep busy={busy} onClick={() => void save(false)} label="บันทึกขั้นที่ 2" />
          </Step>

          <Step n={3} done={done[2]} current={current === 2} title={`แนบสำเนาบัตรประชาชน${form.guardian ? " (ของผู้ปกครอง)" : ""}`} hint="เขียนข้อความด้านล่างบนสำเนาบัตร เขียน “สำเนาถูกต้อง” ลงชื่อ ลงวันที่ แล้วถ่ายรูปแนบ">
            <div className={`space-y-3 ${flag("id_copy") ? "rounded-xl ring-2 ring-[#e6a3a3]" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-[#c9971f] bg-white p-3">
                <p className="min-w-0 flex-1 font-semibold">“{evidenceText(it.kind, it.title)}”</p>
                <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl border-2 border-[#0b4f9e] bg-[#eef4ff] px-4 text-sm font-bold text-[#0b3f86]">{copied ? "✓ คัดลอกแล้ว" : "คัดลอกข้อความ"}</button>
              </div>
              {form.id_copy_path ? (
                <div className="space-y-2">
                  <SignedFile path={form.id_copy_path} label="สำเนาบัตร" big />
                  <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border-2 border-[#bcd1eb] bg-white px-4 font-semibold text-[#0b4f9e]">
                    {busy === "id" ? "กำลังอัปโหลด…" : "เปลี่ยนรูป"}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickId(e.target.files?.[0])} />
                  </label>
                </div>
              ) : (
                <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0b4f9e] bg-white px-4 text-center font-bold text-[#0b3f86]">
                  {busy === "id" ? "กำลังอัปโหลด…" : "📎 กดเพื่อแนบรูปสำเนาบัตร"}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickId(e.target.files?.[0])} />
                </label>
              )}
            </div>
          </Step>
        </>}

        <Step n={4} done={done[3]} current={current === 3} title="ดาวน์โหลดใบรับเงิน แล้วเซ็นชื่อ" hint={`พิมพ์ใบรับเงิน แล้ว${it.guardian ? "ผู้ปกครอง" : ""}เซ็นชื่อด้วยปากกา`}>
          {rMissing.length > 0
            ? <p className="rounded-xl border-2 border-[#e3b23c] bg-[#fff8e3] p-3 text-sm text-[#5c430c]">ทำขั้นที่ 1–2 ให้เสร็จก่อน · ยังขาด: <b>{missingText(rMissing)}</b></p>
            : <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" disabled={!!busy} onClick={() => void receipt("preview")} className="gt-outline-btn min-h-12 bg-white font-bold disabled:opacity-60">👁 ดูตัวอย่าง</button>
                <button type="button" disabled={!!busy} onClick={() => void receipt("pdf")} className="gt-cta-btn min-h-12 font-bold disabled:opacity-60">{busy === "pdf" ? "กำลังสร้าง…" : "⬇ ดาวน์โหลดใบรับเงิน"}</button>
              </div>}
          <p className="text-xs text-[var(--gt-muted)]">เลขที่ {it.doc_no} · พิมพ์ซ้ำได้ เลขที่เดิม</p>
        </Step>

        <Step n={5} done={done[4]} current={current === 4} title="แนบใบรับเงินที่เซ็นแล้ว" hint="ถ่ายรูปใบรับเงินที่เซ็นแล้ว แล้วกดแนบ (คนละรูปกับสำเนาบัตร)">
          {it.receipt_note && it.receipt_status === "none" && <p role="alert" className="rounded-xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-2 text-sm text-[#7d1d15]">“{it.receipt_note}” · กรุณาแนบใหม่</p>}
          {it.signed_receipt_path && <div className="space-y-1">{it.receipt_by_staff && <p className="text-sm font-semibold">ผู้จัดแนบให้จากหน้างาน</p>}<SignedFile path={it.signed_receipt_path} label="ใบรับเงินที่ลงนาม" big /></div>}
          {it.receipt_status === "approved" ? <p className="text-sm font-semibold text-[#17643a]">✓ ผู้จัดตรวจใบรับเงินแล้ว</p>
            : rMissing.length > 0 ? <p className="text-sm text-[var(--gt-muted)]">แนบได้หลังทำขั้นที่ 1–2 เสร็จ</p> : (
            <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0b4f9e] bg-white px-4 text-center font-bold text-[#0b3f86]">
              {busy === "receipt" ? "กำลังอัปโหลด…" : it.signed_receipt_path ? "🔄 เปลี่ยนรูปใบรับเงิน" : "📎 กดเพื่อแนบรูปใบรับเงินที่เซ็นแล้ว"}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickReceipt(e.target.files?.[0])} />
            </label>
          )}
        </Step>

        {!locked && (
          <Step n={6} done={done[5]} current={current === 5} title="กดส่งให้ผู้จัดตรวจ" hint="ทำครบทุกขั้นแล้ว กดปุ่มด้านล่าง ถ้ามีช่องไหนต้องแก้ จะมีกรอบแดงบอก">
            <button type="button" disabled={!!busy} onClick={() => void save(true)} className="gt-cta-btn min-h-14 w-full text-lg font-bold disabled:opacity-60">{busy === "submit" ? "กำลังส่ง…" : it.doc_status === "review" ? "ส่งอีกครั้ง (มีการแก้ไข)" : "📨 ส่งให้ผู้จัดตรวจ"}</button>
          </Step>
        )}

        <Step n={locked ? 6 : 7} done={done[6]} current={current === 6} title="รอรับเงิน" hint="เมื่อผู้จัดจ่ายแล้ว ขั้นนี้จะขึ้นติ๊กถูก และเห็นสลิปการโอนด้านบน">
          <p className="text-xs text-[var(--gt-muted)]">การดาวน์โหลดหรือแนบใบรับเงิน ไม่ได้แปลว่าได้รับเงินแล้ว · ผู้จัดเป็นผู้บันทึกสถานะการจ่ายเงิน</p>
        </Step>
        {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "border-2 border-[#e6a3a3] bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
      </div>}
      {preview && <ReceiptPreview it={preview} onClose={() => setPreview(null)} />}
    </article>
  );
}

/** One numbered step: instruction on top, its fields below, green ✓ when finished. */
function Step({ n, title, hint, done, current, children }: { n: number; title: string; hint: string; done: boolean; current: boolean; children?: ReactNode }) {
  const tone = done ? "border-[#2e9d5b] bg-[#f1fbf4]" : current ? "border-[#e3b23c] bg-[#fffaf0] shadow-[0_0_0_3px_rgba(227,178,60,0.25)]" : "border-[#d5e2f3] bg-white";
  return (
    <section aria-label={`ขั้นที่ ${n} ${title}${done ? " (เสร็จแล้ว)" : ""}`} className={`space-y-3 rounded-2xl border-[3px] p-3 sm:p-4 ${tone}`}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg font-bold ${done ? "bg-[#2e9d5b] text-white" : current ? "bg-[#0b3f86] text-white" : "bg-[#e3ebf6] text-[#47607f]"}`}>
          {done ? "✓" : n}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold leading-snug text-[#0a1f4d]">ขั้นที่ {n} · {title}</h3>
          <p className="text-sm text-[#3d4f66]">{hint}</p>
        </div>
        {done && <span className="shrink-0 rounded-full bg-[#2e9d5b] px-2.5 py-1 text-xs font-bold text-white">เสร็จแล้ว ✓</span>}
        {!done && current && <span className="shrink-0 rounded-full bg-[#e3b23c] px-2.5 py-1 text-xs font-bold text-[#3d2a04]">ทำขั้นนี้</span>}
      </div>
      {children}
    </section>
  );
}

function SaveStep({ busy, onClick, label }: { busy: string; onClick: () => void; label: string }) {
  return <button type="button" disabled={!!busy} onClick={onClick} className="gt-cta-btn min-h-12 w-full font-bold disabled:opacity-60">{busy === "save" ? "กำลังบันทึก…" : `💾 ${label}`}</button>;
}

function ProgressBar({ done }: { done: boolean[] }) {
  const n = done.filter(Boolean).length;
  return (
    <div className="space-y-1">
      <p className="text-sm font-bold text-[#0a1f4d]">ทำแล้ว {n} จาก {done.length} ขั้น</p>
      <div className="flex gap-1" aria-hidden="true">{done.map((d, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${d ? "bg-[#2e9d5b]" : "bg-[#d5e2f3]"}`} />)}</div>
    </div>
  );
}
