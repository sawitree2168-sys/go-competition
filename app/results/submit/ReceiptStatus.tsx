"use client";
import Link from "next/link";
import { STATUS_LABEL, STATUS_TONE, STEPS, stepIndex, thaiDateTime, type PhotoReceipt } from "@/lib/photo-workflow";
import { historyWallHref } from "@/lib/history-wall-href";
import { NotEnoughExample, WallExample } from "./SubmitParts";

/** Progress of one submission: steps, "not instant" notice, resend reasons with the correct example. */
export function ReceiptStatus({ r, onResend }: { r: PhotoReceipt; onResend?: () => void }) {
  const resend = r.status === "needs_resend";
  const done = r.status === "imported" || r.status === "approved";
  const at = stepIndex(r.status);
  return <div className="space-y-4 text-left">
    <div className="flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-3 py-1 text-sm font-bold ${STATUS_TONE[r.status] ?? "bg-slate-100"}`}>{STATUS_LABEL[r.status] ?? "รอตรวจ"}</span>
      <small className="text-[var(--gt-muted)]">อัปเดต {thaiDateTime(r.updated_at)}</small>
    </div>
    {!resend && r.status !== "rejected" && <ol className="grid grid-cols-3 gap-1 text-center text-xs">
      {STEPS.map((s, i) => <li key={s.key} className={`rounded-lg border-2 px-1 py-2 ${i <= at ? "border-[#0b3a8c] bg-[#0b3a8c] font-bold text-white" : "border-blue-200 bg-white text-[var(--gt-muted)]"}`}>
        <span className="block text-base">{i < at || done ? "✓" : i + 1}</span>{s.label}</li>)}
    </ol>}
    {!done && !resend && r.status !== "rejected" && <p className="rounded-xl bg-amber-50 p-3 text-sm">
      ⏳ ผลจะ<b>ยังไม่ขึ้นทันที</b> ผู้ดูแลนำภาพเข้าระบบเป็นรอบ เมื่อเข้าสถิติแล้วจะแจ้งในหน้านี้
      และใน<b>การแจ้งเตือนของบัญชีนักกีฬา</b> (ถ้าส่งตอนเข้าสู่ระบบ)
    </p>}
    {resend && <div className="space-y-3 rounded-2xl border-2 border-red-300 bg-red-50 p-3">
      <p className="font-bold text-red-800">ภาพที่ส่งมายังใช้ทำวอลล์ลิสต์ไม่ได้ เพราะ</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">{r.reasons.map(x => <li key={x}>{x}</li>)}{r.admin_note && <li>{r.admin_note}</li>}</ul>
      <p className="text-sm font-semibold">ต้องส่งแบบนี้ค่ะ 👇</p>
      <WallExample />
      <NotEnoughExample />
      {onResend && <button type="button" onClick={onResend} className="gt-cta-btn min-h-12 w-full">ส่งภาพใหม่ของรายการนี้</button>}
    </div>}
    {r.status === "rejected" && r.admin_note && <p className="rounded-xl bg-slate-100 p-3 text-sm">{r.admin_note}</p>}
    {done && r.history_event_id && <div className="space-y-2 rounded-xl bg-green-50 p-3">
      <p className="font-semibold text-green-800">เข้าสถิติแล้ว นักกีฬาทุกคนในรุ่นได้สถิติจากรายการนี้แล้วค่ะ 🎉</p>
      <div className="flex flex-wrap gap-2">{(r.imported_divisions.length ? r.imported_divisions : [null]).map(d =>
        <Link key={d ?? "all"} href={historyWallHref(r.history_event_id!, d)} className="gt-outline-btn inline-flex min-h-11 items-center px-3">ดูวอลล์ลิสต์{d ? ` ${d}` : ""} →</Link>)}</div>
    </div>}
  </div>;
}

/** Receipts remembered on this phone — a simple inbox for parents who did not sign in. */
export function MyReceipts({ items, onOpen }: { items: PhotoReceipt[]; onOpen: (r: PhotoReceipt) => void }) {
  if (!items.length) return null;
  return <section className="gt-card space-y-3 p-4">
    <h2 className="font-bold text-[#0b3a8c]">ภาพที่เคยส่งจากเครื่องนี้</h2>
    <ul className="space-y-2">{items.map(r => <li key={r.id}>
      <button type="button" onClick={() => onOpen(r)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border-2 border-blue-100 bg-white px-3 py-2 text-left">
        <span className="min-w-0 flex-1"><b className="block break-words">{r.event || "ส่งภาพผลการแข่งขัน"}</b>
          <small className="text-[var(--gt-muted)]">{r.divisions.join(", ")} • {thaiDateTime(r.created_at)}</small></span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_TONE[r.status] ?? ""}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
      </button></li>)}</ul>
  </section>;
}
