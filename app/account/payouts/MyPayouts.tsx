"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { Chip, SignedFile, thaiDate, type PayoutItem } from "@/components/payout/bits";
import { downloadReceipt, printReceipt } from "@/components/payout/receipt";
import { BUCKET, FIELD_LABEL, KIND_LABEL, MAX_FILE, METHOD_LABEL, PRIVACY_NOTE, evidenceText, fileExt, formatBaht, payoutError } from "@/lib/payout-docs.mjs";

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
  const locked = it.doc_status === "approved";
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

  const save = async (submit: boolean, override?: Partial<Form>) => {
    setBusy(submit ? "submit" : "save"); setMsg(null);
    const data = { ...form, ...override };
    const { data: res, error } = await staffDb()!.rpc("gt_my_payout_save_v1", { p_item: it.id, p_data: data, p_submit: submit });
    setBusy("");
    if (error || !res?.ok) {
      if (res?.error === "MISSING") { setMissing(res.missing ?? []); setMsg({ text: `ยังขาด: ${(res.missing as string[]).map((m) => FIELD_LABEL[m as keyof typeof FIELD_LABEL] ?? m).join(" · ")}`, bad: true }); return; }
      setMsg({ text: payoutError(res?.error), bad: true }); return;
    }
    setMissing(submit ? [] : (res.missing ?? []));
    setMsg({ text: submit ? "ส่งให้ผู้จัดตรวจแล้ว" : "บันทึกร่างแล้ว" });
    await reload();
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
      if (error || !data?.ok) throw new Error(payoutError(data?.error));
      setMsg({ text: "แนบใบรับเงินที่ลงนามแล้ว · รอผู้จัดตรวจ" }); await reload();
    } catch (e) { setMsg({ text: e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", bad: true }); }
    setBusy("");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(evidenceText(it.kind, it.title)); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* not allowed */ }
  };
  const receipt = async (how: "pdf" | "print") => {
    setBusy(how);
    try { if (how === "pdf") await downloadReceipt(it); else await printReceipt(it); } catch { setMsg({ text: "สร้างใบรับเงินไม่สำเร็จ ลองใหม่อีกครั้ง", bad: true }); }
    setBusy("");
  };

  return (
    <article className="overflow-hidden rounded-[22px] border-[3px] border-[#b7d0ee] bg-white shadow-sm">
      <header className="space-y-2 border-b-[3px] border-[#e3b23c] bg-[#f6f9ff] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${it.kind === "referee" ? "bg-[#0b3f86] text-white" : "bg-[#e3b23c] text-[#3d2a04]"}`}>{KIND_LABEL[it.kind]}</span>
          <span className="text-sm text-[var(--gt-muted)]">เลขที่ {it.doc_no}</span>
        </div>
        <h2 className="text-xl font-bold text-[#0b3f86]">{it.title}</h2>
        {it.detail && <p className="text-base text-[#14213d]">{it.detail}</p>}
        <p className="text-2xl font-bold text-[#14213d]">{formatBaht(it.amount)} <span className="text-base font-semibold">บาท</span></p>
        <div className="flex flex-wrap gap-1.5"><Chip group="doc" value={it.doc_status} /><Chip group="receipt" value={it.receipt_status} /><Chip group="pay" value={it.pay_status} /></div>
        <p className="text-xs text-[var(--gt-muted)]">ชื่องาน รายละเอียด และจำนวนเงิน ผู้จัดเป็นผู้กำหนด · ถ้าไม่ถูกต้องให้แจ้งผู้จัด</p>
      </header>

      <div className="space-y-4 p-4">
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
            {it.transfer_proof_path && <div className="mt-2"><SignedFile path={it.transfer_proof_path} label="หลักฐานการโอน" /></div>}
          </div>
        )}

        {locked ? (
          <details className="rounded-xl border-2 border-[#d5e2f3] px-3">
            <summary className="min-h-12 cursor-pointer py-3 font-semibold">ข้อมูลผู้รับที่ส่งแล้ว (ผ่านการตรวจ)</summary>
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
                  <h3 className="font-bold text-[#5c430c]">แนบสำเนาบัตรประชาชนที่ลงนามแล้ว{form.guardian ? " (ของผู้ปกครองที่รับแทน)" : ""}</h3>
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-[#3d2a04]">
                    <li>เขียนข้อความนี้บนสำเนาบัตร:</li>
                  </ol>
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-dashed border-[#c9971f] bg-white p-3">
                    <p className="min-w-0 flex-1 font-semibold">“{evidenceText(it.kind, it.title)}”</p>
                    <button type="button" onClick={() => void copy()} className="min-h-11 rounded-xl border-2 border-[#0b4f9e] bg-[#eef4ff] px-4 text-sm font-bold text-[#0b3f86]">{copied ? "✓ คัดลอกแล้ว" : "คัดลอกข้อความ"}</button>
                  </div>
                  <ol start={2} className="list-decimal space-y-1 pl-5 text-sm text-[#3d2a04]">
                    <li>เขียน <b>“สำเนาถูกต้อง”</b> ลงลายมือชื่อ และวันที่ <b>ด้วยตัวเอง</b> (ระบบไม่ลงชื่อแทน)</li>
                    <li>ถ่ายรูปหรือสแกนเป็น PDF แล้วแนบ (ไม่เกิน 10 MB)</li>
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
                      {busy === "id" ? "กำลังอัปโหลด…" : "📎 เลือกรูปหรือ PDF สำเนาบัตร"}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickId(e.target.files?.[0])} />
                    </label>
                  )}
                </section>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" disabled={!!busy} onClick={() => void save(false)} className="gt-outline-btn min-h-12 font-semibold disabled:opacity-60">{busy === "save" ? "กำลังบันทึก…" : "บันทึกร่าง"}</button>
                  <button type="button" disabled={!!busy} onClick={() => void save(true)} className="gt-cta-btn min-h-12 font-bold disabled:opacity-60">{busy === "submit" ? "กำลังส่ง…" : "ส่งให้ผู้จัดตรวจ"}</button>
                </div>
              </div>
            )}
          </>
        )}

        <section className="space-y-3 rounded-2xl border-2 border-[#d5e2f3] p-3">
          <h3 className="font-bold text-[#0b3f86]">ใบรับเงิน</h3>
          {!locked ? <p className="text-sm text-[var(--gt-muted)]">ดาวน์โหลดใบรับเงินได้หลังผู้จัดตรวจเอกสารผ่าน</p> : <>
            <p className="text-sm">ดาวน์โหลดหรือพิมพ์ แล้ว <b>ลงลายมือชื่อและวันที่รับเงินจริงด้วยตัวเอง</b> จากนั้นถ่ายรูป/สแกนแนบกลับ · การดาวน์โหลดไม่ใช่การยืนยันว่าได้รับเงินแล้ว</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!!busy} onClick={() => void receipt("pdf")} className="gt-cta-btn min-h-12 font-semibold disabled:opacity-60">{busy === "pdf" ? "กำลังสร้าง…" : "⬇ ดาวน์โหลด PDF"}</button>
              <button type="button" disabled={!!busy} onClick={() => void receipt("print")} className="gt-outline-btn min-h-12 font-semibold disabled:opacity-60">🖨 พิมพ์</button>
            </div>
            {it.receipt_note && it.receipt_status === "none" && <p role="alert" className="rounded-xl border-2 border-[#e6a3a3] bg-[#fff1f1] p-3 text-sm text-[#7d1d15]">ผู้จัดส่งใบรับเงินกลับ: “{it.receipt_note}” · กรุณาแนบใหม่</p>}
            {it.signed_receipt_path && <div className="space-y-1"><p className="text-sm font-semibold">ใบรับเงินที่แนบ{it.receipt_by_staff ? " (ผู้จัดแนบให้จากหน้างาน)" : ""}</p><SignedFile path={it.signed_receipt_path} label="ใบรับเงินที่ลงนาม" /></div>}
            {it.receipt_status !== "approved" && (
              <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-[#0b4f9e] bg-white px-4 font-bold text-[#0b3f86]">
                {busy === "receipt" ? "กำลังอัปโหลด…" : it.signed_receipt_path ? "เปลี่ยนไฟล์ใบรับเงินที่ลงนาม" : "📎 แนบใบรับเงินที่ลงนามแล้ว"}
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={!!busy} onChange={(e) => void pickReceipt(e.target.files?.[0])} />
              </label>
            )}
          </>}
        </section>
        {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "border-2 border-[#e6a3a3] bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
      </div>
    </article>
  );
}
