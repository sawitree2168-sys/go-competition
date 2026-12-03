"use client";

import { useState } from "react";
import { ErrorNote, staffDb, useAction } from "../../_lib/staff";
import { EXPENSE_CATS, INCOME_CATS, baht, catLabel, lineAmount, statusLabel } from "@/lib/finance.mjs";
import { F, today, type Row } from "./types";

const LINKED_CATS = ["entry_fee", "prize_money", "referee_pay"];

export default function EntryForm({ tournament, row, onClose, onSaved }: { tournament: string; row: Row | null; onClose: () => void; onSaved: (e: Row, isNew: boolean) => void }) {
  const [direction, setDirection] = useState<"income" | "expense">(row?.direction ?? "expense");
  const [f, setF] = useState(() => ({
    entry_date: row?.entry_date ?? today(), category: row?.category ?? "other_expense", title: row?.title ?? "",
    mode: row && (row.qty == null || row.unit_price == null) ? "lump" : "unit",
    qty: row?.qty != null ? String(row.qty) : "1", unit_price: row?.unit_price != null ? String(row.unit_price) : "", amount: row ? String(row.amount) : "",
    party: row?.party ?? "", status: row?.status ?? "pending", paid_on: row?.paid_on ?? "", note: row?.note ?? "",
  }));
  const [slip, setSlip] = useState<File | null>(null);
  const [keepSlip, setKeepSlip] = useState(!!row?.slip);
  const action = useAction();
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const cats = direction === "income" ? INCOME_CATS : EXPENSE_CATS;
  const total = f.mode === "unit" ? lineAmount(f.qty, f.unit_price, "") : lineAmount("", "", f.amount);
  const switchDir = (d: "income" | "expense") => { setDirection(d); set("category", d === "income" ? "other_income" : "other_expense"); };

  const save = async () => {
    if (!f.title.trim()) { action.setError("กรุณาใส่ชื่อรายการ"); return; }
    if (f.mode === "unit" ? !(Number(f.qty) > 0) || f.unit_price === "" : f.amount === "") { action.setError("กรุณาใส่จำนวนเงิน"); return; }
    let slipPath: string | null = keepSlip ? row?.slip?.path ?? null : null;
    if (slip) {
      if (slip.size > 10 * 1024 * 1024) { action.setError("ไฟล์ใหญ่เกิน 10 MB"); return; }
      const ext = slip.type === "application/pdf" ? "pdf" : slip.type === "image/png" ? "png" : slip.type === "image/webp" ? "webp" : "jpg";
      slipPath = `finance/${tournament}/${crypto.randomUUID()}.${ext}`;
      const up = await staffDb()!.storage.from("gt-finance-slips").upload(slipPath, slip, { contentType: slip.type, upsert: false });
      if (up.error) { action.setError("อัปโหลดไฟล์ไม่สำเร็จ: " + up.error.message); return; }
    }
    const data = {
      category: f.category, title: f.title, party: f.party, status: f.status, entry_date: f.entry_date, note: f.note,
      paid_on: f.status === "done" ? (f.paid_on || today()) : "",
      qty: f.mode === "unit" ? f.qty : "", unit_price: f.mode === "unit" ? f.unit_price : "", amount: f.mode === "lump" ? f.amount : String(total),
      slip_path: slipPath ?? "",
    };
    const res = await action.run(() => staffDb()!.rpc("gt_staff_finance_save_v1", { p_id: row?.id ?? null, p_tournament: tournament, p_data: data }));
    const out = res?.data as { ok: boolean; error?: string; entry?: Row } | undefined;
    if (!out) return;
    if (!out.ok) { action.setError(out.error ?? "บันทึกไม่สำเร็จ"); return; }
    onSaved(out.entry!, !row);
  };

  const input = F.body + " min-h-12 w-full text-base text-black rounded-lg border-2 border-[#c9d4e5] bg-white px-3";
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={row ? "แก้ไขรายการ" : "เพิ่มรายการ"}>
      <div className={`max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 text-black shadow-xl ${F.ui} sm:rounded-2xl`}>
        <div className="flex items-center justify-between"><h2 className={`${F.head} text-[22px] font-semibold`}>{row ? "แก้ไขรายการ" : "เพิ่มรายการ"}</h2><button type="button" onClick={onClose} aria-label="ปิด" className="h-11 w-11 rounded-full text-xl">✕</button></div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["income", "expense"] as const).map((d) => <button key={d} type="button" onClick={() => switchDir(d)} aria-pressed={direction === d}
            className={`min-h-12 rounded-xl border-2 font-bold ${direction === d ? "border-[#0b3d91] bg-[#0b3d91] text-white" : "border-[#c9d4e5]"}`}>{d === "income" ? "รายรับ" : "รายจ่าย"}</button>)}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[15px] font-medium">วันที่<input type="date" value={f.entry_date} onChange={(e) => set("entry_date", e.target.value)} className={input} /></label>
          <label className="text-[15px] font-medium">หมวดหมู่<select value={f.category} onChange={(e) => set("category", e.target.value)} className={input}>{cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}</select></label>
          <label className="text-[15px] font-medium sm:col-span-2">ชื่อรายการ{f.category.startsWith("other") && " (ระบุ)"}<input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={200} placeholder={f.category === "other_expense" ? "เช่น ค่าน้ำดื่ม ค่าเช่าสถานที่" : ""} className={input} /></label>
        </div>
        {LINKED_CATS.includes(f.category) && <p className="mt-2 rounded-lg bg-[#fdf6e3] p-2 text-xs">ระบบดึง{catLabel(f.category)}จากหน้าต้นทางมาให้อัตโนมัติแล้ว เพิ่มเองเฉพาะรายการที่<b>ไม่ได้อยู่ในระบบ</b> (เช่น รับเงินสดหน้างาน) เพื่อไม่ให้นับซ้ำ</p>}

        <div className="mt-3 grid grid-cols-2 gap-2 text-[15px]">
          {(["unit", "lump"] as const).map((m) => <button key={m} type="button" onClick={() => set("mode", m)} aria-pressed={f.mode === m}
            className={`min-h-11 rounded-lg border-2 ${f.mode === m ? "border-[#d4a634] bg-[#fdf6e3] font-bold" : "border-[#c9d4e5]"}`}>{m === "unit" ? "จำนวน × ราคาต่อหน่วย" : "ยอดเหมารวม"}</button>)}
        </div>
        {f.mode === "unit" ? <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-[15px] font-medium">จำนวน<input inputMode="decimal" value={f.qty} onChange={(e) => set("qty", e.target.value.replace(/[^0-9.]/g, ""))} className={input + " text-right"} /></label>
          <label className="text-[15px] font-medium">ราคาต่อหน่วย (บาท)<input inputMode="decimal" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value.replace(/[^0-9.]/g, ""))} className={input + " text-right"} /></label>
        </div> : <label className="mt-2 block text-[15px] font-medium">ยอดเหมารวม (บาท)<input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value.replace(/[^0-9.]/g, ""))} className={input + " text-right"} /></label>}
        <p className="mt-2 rounded-xl bg-[#0b3d91] px-4 py-3 text-right text-white">ยอดรวม <b className="ml-2 text-2xl tabular-nums text-[#f1c75b]">{baht(total)}</b> บาท</p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[15px] font-medium sm:col-span-2">{direction === "income" ? "ผู้จ่ายเงิน" : "ผู้รับเงิน"}<input value={f.party} onChange={(e) => set("party", e.target.value)} maxLength={200} className={input} /></label>
          <label className="text-[15px] font-medium">สถานะการชำระ<select value={f.status} onChange={(e) => set("status", e.target.value)} className={input}>
            <option value="pending">{statusLabel(direction, "pending")}</option><option value="done">{statusLabel(direction, "done")}</option></select></label>
          {f.status === "done" && <label className="text-[15px] font-medium">วันที่ชำระ<input type="date" value={f.paid_on || today()} onChange={(e) => set("paid_on", e.target.value)} className={input} /></label>}
          <label className="text-[15px] font-medium sm:col-span-2">หมายเหตุ<textarea value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={1000} rows={2} className={input + " py-2"} /></label>
          <div className="text-[15px] font-medium sm:col-span-2">สลิป / ใบเสร็จ (รูปหรือ PDF ไม่เกิน 10 MB)
            {keepSlip && row?.slip && !slip && <p className="mt-1 flex items-center gap-2">📎 มีไฟล์แนบแล้ว <button type="button" onClick={() => setKeepSlip(false)} className="text-[var(--gt-bad)] underline">เอาออก</button></p>}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setSlip(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-base font-normal" />
          </div>
        </div>
        <ErrorNote text={action.error} />
        <div className="sticky bottom-0 mt-4 grid grid-cols-2 gap-2 bg-white pt-2">
          <button type="button" onClick={onClose} className="min-h-12 rounded-xl border-2 border-[#c9d4e5] font-semibold">ยกเลิก</button>
          <button type="button" disabled={action.busy} onClick={save} className="min-h-12 rounded-xl bg-[#0b3d91] font-bold text-white disabled:opacity-50">{action.busy ? "กำลังบันทึก…" : "บันทึก"}</button>
        </div>
      </div>
    </div>
  );
}
