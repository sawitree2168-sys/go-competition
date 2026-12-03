"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Gate from "../../_lib/Gate";
import { ErrorNote, staffDb, useAction, useStaff } from "../../_lib/staff";
import { thaiDate } from "@/lib/division-display";
import { ALL_CATS, EXPENSE_CATS, INCOME_CATS, baht, catIcon, catLabel, lineAmount, statusLabel, summarize } from "@/lib/finance.mjs";
import FinanceReport from "./FinanceReport";
import { exportExcel, exportPdf, exportPng } from "./export";

export type Slip = { bucket: string; path: string } | null;
export type Row = {
  id?: string; key: string; linked: boolean; source?: string; link?: string;
  direction: "income" | "expense"; category: string; title: string;
  qty: number | null; unit_price: number | null; amount: number; party: string | null;
  status: "done" | "pending"; entry_date: string | null; paid_on: string | null; note: string | null; slip: Slip;
};
export type EventInfo = { id: string; title: string; event_date: string | null; venue: string | null; test: boolean };
type Data = { event: EventInfo; entries: Omit<Row, "key" | "linked">[]; linked: Omit<Row, "linked" | "entry_date">[] };

const LINKED_CATS = ["entry_fee", "prize_money", "referee_pay"];
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const num = (v: unknown) => (v == null ? null : Number(v));

export default function FinancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><Finance id={id} /></Gate>;
}

function Finance({ id }: { id: string }) {
  const staff = useStaff();
  const action = useAction();
  const { setError } = action;
  const [data, setData] = useState<Data | null>(null);
  const [denied, setDenied] = useState(false);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [q, setQ] = useState("");
  const [dir, setDir] = useState<"" | "income" | "expense">("");
  const [cat, setCat] = useState("");
  const [st, setSt] = useState<"" | "done" | "pending">("");
  const [exporting, setExporting] = useState("");
  const report = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await staffDb()!.rpc("gt_staff_finance_v1", { p_tournament: id });
    if (r.error) { if (/FINANCE_ONLY/.test(r.error.message)) setDenied(true); else setError("โหลดข้อมูลการเงินไม่ได้: " + r.error.message); return; }
    setData(r.data as Data);
  }, [id, setError]);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(load); }, [staff.status, load]);
  // ยอดที่มาจากหน้าอื่น (ค่าสมัคร เงินรางวัล ค่ากรรมการ) อัปเดตเมื่อกลับมาที่แท็บนี้
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible" && staff.status === "staff") void load(); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [load, staff.status]);

  const rows: Row[] = useMemo(() => {
    if (!data) return [];
    const manual = data.entries.map((e) => ({ ...e, key: e.id!, linked: false, qty: num(e.qty), unit_price: num(e.unit_price), amount: Number(e.amount) }));
    const linked = data.linked.map((e) => ({ ...e, linked: true, entry_date: data.event.event_date, qty: num(e.qty), unit_price: num(e.unit_price), amount: Number(e.amount) }));
    return [...linked, ...manual] as Row[];
  }, [data]);
  const sum = useMemo(() => summarize(rows), [rows]);
  const shown = rows.filter((r) => (!dir || r.direction === dir) && (!cat || r.category === cat) && (!st || r.status === st)
    && (!q || `${r.title} ${r.party ?? ""} ${r.note ?? ""} ${catLabel(r.category)}`.toLowerCase().includes(q.toLowerCase())));
  const shownTotal = shown.reduce((s, r) => s + (r.direction === "income" ? r.amount : -r.amount), 0);

  const remove = async (r: Row) => {
    if (!r.id || !window.confirm(`ลบรายการ "${r.title}" ยอด ${baht(r.amount)} บาท?\nลบแล้วกู้คืนไม่ได้`)) return;
    const ok = await action.run(() => staffDb()!.rpc("gt_staff_finance_delete_v1", { p_id: r.id }));
    if (ok) setData((d) => d && { ...d, entries: d.entries.filter((e) => e.id !== r.id) });
  };
  const quickStatus = async (r: Row) => {
    if (!r.id) return;
    const done = r.status !== "done";
    const label = statusLabel(r.direction, done ? "done" : "pending");
    if (!window.confirm(`เปลี่ยน "${r.title}" เป็น "${label}"?`)) return;
    const res = await action.run(() => staffDb()!.rpc("gt_staff_finance_save_v1", { p_id: r.id, p_tournament: id, p_data: payloadOf({ ...r, status: done ? "done" : "pending", paid_on: done ? (r.paid_on ?? today()) : null }) }));
    const out = res?.data as { ok: boolean; error?: string; entry?: Row } | undefined;
    if (out && !out.ok) setError(out.error ?? "บันทึกไม่สำเร็จ");
    if (out?.ok && out.entry) setData((d) => d && { ...d, entries: d.entries.map((e) => (e.id === r.id ? out.entry! : e)) });
  };
  const openSlip = async (s: Slip) => {
    if (!s) return;
    const w = window.open("", "_blank");
    const { data: u, error } = await staffDb()!.storage.from(s.bucket).createSignedUrl(s.path, 600);
    if (error || !u) { w?.close(); setError("เปิดไฟล์แนบไม่ได้"); return; }
    if (w) w.location.replace(u.signedUrl); else window.location.assign(u.signedUrl);
  };
  const doExport = async (kind: "pdf" | "png" | "xlsx") => {
    if (!data || exporting) return;
    setExporting(kind);
    try {
      const name = `สรุปรายรับรายจ่าย-${data.event.title}`;
      if (kind === "xlsx") await exportExcel(name, data.event, rows, sum);
      else if (report.current) await (kind === "pdf" ? exportPdf : exportPng)(report.current, name);
    } catch (e) { setError("ส่งออกไฟล์ไม่สำเร็จ: " + (e instanceof Error ? e.message : String(e))); }
    setExporting("");
  };

  if (denied) return <div className="mx-auto max-w-xl rounded-2xl border-2 border-[var(--gt-gold)] bg-[var(--gt-surface)] p-6 text-center">
    <p className="text-lg font-bold">🔒 เฉพาะทีมผู้จัดงาน</p>
    <p className="mt-2 text-sm text-[var(--gt-muted)]">หน้าสรุปรายรับ–ค่าใช้จ่ายเปิดได้เฉพาะเจ้าของ/แอดมินของทีมผู้จัดงานนี้ และแอดมินระบบ</p>
    <Link href={`/organizer/${id}`} className="mt-4 inline-block underline">กลับหน้ารายการ</Link>
  </div>;
  if (staff.status !== "staff" || !data) return <><ErrorNote text={action.error} /><p className="py-10 text-center text-[var(--gt-muted)]">กำลังโหลด…</p></>;

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24">
      <div>
        <Link href={`/organizer/${id}`} className="text-sm text-[var(--gt-muted)] underline-offset-2 hover:underline">← {data.event.title}</Link>
        <h1 className="mt-1 text-xl font-bold">📊 สรุปรายรับ–ค่าใช้จ่าย</h1>
        <p className="text-sm text-[var(--gt-muted)]">{data.event.title} · {thaiDate(data.event.event_date)} · คำนวณจากรายการที่บันทึกจริง สถานะ “รับแล้ว/จ่ายแล้ว” เปลี่ยนเมื่อผู้จัดบันทึกเท่านั้น</p>
      </div>

      <section className="overflow-hidden rounded-2xl bg-[#0b2a5c] text-white shadow-md">
        <div className="grid grid-cols-2 gap-px bg-[#d4a634]/40 lg:grid-cols-4">
          <Stat label="รายรับรวม" value={sum.income} lines={[["รับแล้ว", sum.incomeDone], ["รอรับ", sum.incomePending]]} />
          <Stat label="ค่าใช้จ่ายรวม" value={sum.expense} lines={[["จ่ายแล้ว", sum.expenseDone], ["รอจ่าย", sum.expensePending]]} />
          <Stat label="ยอดคงเหลือ (เงินในมือ)" value={sum.balance} lines={[["รับแล้ว − จ่ายแล้ว", null], ["ถ้ารับ/จ่ายครบ", sum.projected]]} gold />
          <Stat label="ยอดค้างจ่าย" value={sum.expensePending} lines={[["ค้างรับ", sum.incomePending], ["รายการค้าง", rows.filter((r) => r.status === "pending").length, "รายการ"]]} warn={sum.expensePending > 0} />
        </div>
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <CatBox title="หมวดรายรับ" cats={INCOME_CATS} sum={sum} dir="income" onPick={(c) => { setCat(c); setDir(""); }} />
        <CatBox title="หมวดค่าใช้จ่าย" cats={EXPENSE_CATS} sum={sum} dir="expense" onPick={(c) => { setCat(c); setDir(""); }} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEditing("new")} className="min-h-12 flex-1 rounded-xl bg-[#0b2a5c] px-4 font-bold text-white sm:flex-none">＋ เพิ่มรายการ</button>
        <button type="button" disabled={!!exporting} onClick={() => doExport("pdf")} className="min-h-12 rounded-xl border-2 border-[#d4a634] bg-[var(--gt-gold-soft)] px-4 font-bold disabled:opacity-50">{exporting === "pdf" ? "กำลังสร้าง…" : "⬇ PDF"}</button>
        <button type="button" disabled={!!exporting} onClick={() => doExport("png")} className="min-h-12 rounded-xl border-2 border-[#d4a634] bg-[var(--gt-gold-soft)] px-4 font-bold disabled:opacity-50">{exporting === "png" ? "กำลังสร้าง…" : "⬇ PNG"}</button>
        <button type="button" disabled={!!exporting} onClick={() => doExport("xlsx")} className="min-h-12 rounded-xl border-2 border-[#d4a634] bg-[var(--gt-gold-soft)] px-4 font-bold disabled:opacity-50">{exporting === "xlsx" ? "กำลังสร้าง…" : "⬇ Excel"}</button>
      </div>
      <ErrorNote text={action.error} />

      <section className="rounded-2xl border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] p-3">
        <div className="grid gap-2 sm:grid-cols-4">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 ค้นหาชื่อรายการ / ผู้รับ–ผู้จ่าย" className="min-h-11 rounded-lg border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-3 sm:col-span-4" />
          <select value={dir} onChange={(e) => setDir(e.target.value as typeof dir)} className="min-h-11 rounded-lg border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-2">
            <option value="">รายรับและรายจ่าย</option><option value="income">เฉพาะรายรับ</option><option value="expense">เฉพาะรายจ่าย</option>
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="min-h-11 rounded-lg border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-2">
            <option value="">ทุกหมวด</option>{ALL_CATS.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
          </select>
          <select value={st} onChange={(e) => setSt(e.target.value as typeof st)} className="min-h-11 rounded-lg border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-2">
            <option value="">ทุกสถานะ</option><option value="done">รับแล้ว / จ่ายแล้ว</option><option value="pending">รอรับ / รอจ่าย</option>
          </select>
          {(q || dir || cat || st) ? <button type="button" onClick={() => { setQ(""); setDir(""); setCat(""); setSt(""); }} className="min-h-11 rounded-lg border-2 border-[var(--gt-line)] px-2 text-sm">ล้างตัวกรอง</button> : <span />}
        </div>
        <p className="mt-2 text-sm text-[var(--gt-muted)]">แสดง {shown.length} รายการ · สุทธิ <b className={shownTotal < 0 ? "text-[var(--gt-bad)]" : "text-[var(--gt-ok)]"}>{shownTotal < 0 ? "−" : ""}{baht(Math.abs(shownTotal))} บาท</b>
          {" "}· 🔗 = ดึงจากระบบอัตโนมัติ (แก้ไขที่หน้าต้นทาง)</p>

        <ul className="mt-3 divide-y divide-[var(--gt-line)]">
          {shown.map((r) => <RowItem key={r.key} r={r} busy={action.busy} onEdit={() => setEditing(r)} onDelete={() => remove(r)} onToggle={() => quickStatus(r)} onSlip={() => openSlip(r.slip)} />)}
          {!shown.length && <li className="py-8 text-center text-sm text-[var(--gt-muted)]">ไม่พบรายการตามตัวกรอง</li>}
        </ul>
      </section>

      {editing && <EntryForm tournament={id} row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(e, isNew) => {
        setData((d) => d && { ...d, entries: isNew ? [...d.entries, e] : d.entries.map((x) => (x.id === e.id ? e : x)) });
        setEditing(null);
      }} />}

      {/* รายงานสำหรับ PDF / PNG (วาดนอกจอ) */}
      <div aria-hidden="true" style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
        <FinanceReport ref={report} event={data.event} rows={rows} sum={sum} />
      </div>
    </div>
  );
}

function payloadOf(r: Partial<Row> & { slip_path?: string | null }) {
  return {
    category: r.category, title: r.title, qty: r.qty ?? "", unit_price: r.unit_price ?? "", amount: r.amount ?? "",
    party: r.party ?? "", status: r.status, entry_date: r.entry_date ?? "", paid_on: r.paid_on ?? "", note: r.note ?? "",
    slip_path: r.slip_path !== undefined ? r.slip_path ?? "" : r.slip?.path ?? "",
  };
}

function Stat({ label, value, lines, gold, warn }: { label: string; value: number; lines: [string, number | null, string?][]; gold?: boolean; warn?: boolean }) {
  return (
    <div className="bg-[#0b2a5c] p-4">
      <p className="text-xs font-semibold text-blue-100 sm:text-sm">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl ${gold ? "text-[#f1c75b]" : warn ? "text-[#ffb4a8]" : "text-white"}`}>
        {value < 0 ? "−" : ""}{baht(Math.abs(value))} <span className="text-sm font-semibold text-blue-100">บาท</span>
      </p>
      <dl className="mt-2 space-y-0.5 text-xs text-blue-100">
        {lines.map(([k, v, unit]) => <div key={k} className="flex justify-between gap-2"><dt>{k}</dt>{v != null && <dd className="font-semibold tabular-nums text-white">{v < 0 ? "−" : ""}{baht(Math.abs(v))} {unit ?? "บาท"}</dd>}</div>)}
      </dl>
    </div>
  );
}

function CatBox({ title, cats, sum, dir, onPick }: { title: string; cats: { id: string; label: string; icon: string }[]; sum: ReturnType<typeof summarize>; dir: "income" | "expense"; onPick: (c: string) => void }) {
  const total = dir === "income" ? sum.income : sum.expense;
  return (
    <section className="rounded-2xl border-2 border-[#d4a634] bg-[var(--gt-surface)] p-3">
      <div className="flex items-baseline justify-between"><h2 className="font-bold">{title}</h2><b className="tabular-nums text-lg">{baht(total)} บาท</b></div>
      <ul className="mt-2 space-y-1">
        {cats.map((c) => {
          const b = sum.byCat[c.id];
          return <li key={c.id}><button type="button" onClick={() => onPick(c.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--gt-gold-soft)]">
            <span className="w-6 text-center">{c.icon}</span><span className="min-w-0 flex-1 text-sm">{c.label}{b.count ? <span className="text-[var(--gt-muted)]"> · {b.count}</span> : null}</span>
            <span className="text-right text-sm tabular-nums"><b>{baht(b.total)}</b>{b.pending > 0 && <span className="block text-[11px] text-[#b45309]">{dir === "income" ? "รอรับ" : "รอจ่าย"} {baht(b.pending)}</span>}</span>
          </button></li>;
        })}
      </ul>
    </section>
  );
}

function RowItem({ r, busy, onEdit, onDelete, onToggle, onSlip }: { r: Row; busy: boolean; onEdit: () => void; onDelete: () => void; onToggle: () => void; onSlip: () => void }) {
  const done = r.status === "done";
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-base ${r.direction === "income" ? "bg-[#e3f1e6]" : "bg-[#fdf1d8]"}`}>{catIcon(r.category)}</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{r.linked && <span title="ดึงจากระบบ">🔗 </span>}{r.title}</p>
          <p className="text-xs text-[var(--gt-muted)]">
            {catLabel(r.category)}{r.qty != null && r.unit_price != null ? ` · ${baht(r.qty)} × ${baht(r.unit_price)}` : r.linked ? "" : " · ยอดเหมารวม"}
            {r.party ? ` · ${r.direction === "income" ? "ผู้จ่าย" : "ผู้รับ"}: ${r.party}` : ""}
          </p>
          <p className="text-xs text-[var(--gt-muted)]">{r.entry_date ? thaiDate(r.entry_date) : ""}{done && r.paid_on ? ` · ชำระ ${thaiDate(r.paid_on)}` : ""}{r.note ? ` · ${r.note}` : ""}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-lg font-extrabold tabular-nums ${r.direction === "income" ? "text-[#1b7a3a]" : "text-[#0b2a5c] dark:text-white"}`}>{r.direction === "income" ? "+" : "−"}{baht(r.amount)}</p>
          <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${done ? "bg-[#e3f1e6] text-[#1b7a3a]" : "bg-[#fdecc8] text-[#92400e]"}`}>{statusLabel(r.direction, r.status)}{done ? " ✓" : ""}</span>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-2 text-sm">
        {r.slip && <button type="button" onClick={onSlip} className="min-h-10 rounded-lg border border-[var(--gt-line)] px-3">📎 ดูสลิป/ใบเสร็จ</button>}
        {r.linked
          ? r.link && <Link href={r.link} className="min-h-10 rounded-lg border border-[var(--gt-line)] px-3 py-2">แก้ที่หน้าต้นทาง ↗</Link>
          : <>
            <button type="button" disabled={busy} onClick={onToggle} className="min-h-10 rounded-lg border border-[#d4a634] px-3 disabled:opacity-40">{done ? "เปลี่ยนเป็นรอ" : r.direction === "income" ? "✓ รับแล้ว" : "✓ จ่ายแล้ว"}</button>
            <button type="button" onClick={onEdit} className="min-h-10 rounded-lg border border-[var(--gt-line)] px-3">แก้ไข</button>
            <button type="button" disabled={busy} onClick={onDelete} className="min-h-10 rounded-lg border border-[var(--gt-bad)] px-3 text-[var(--gt-bad)] disabled:opacity-40">ลบ</button>
          </>}
      </div>
    </li>
  );
}

function EntryForm({ tournament, row, onClose, onSaved }: { tournament: string; row: Row | null; onClose: () => void; onSaved: (e: Row, isNew: boolean) => void }) {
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

  const input = "min-h-11 w-full rounded-lg border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-3";
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={row ? "แก้ไขรายการ" : "เพิ่มรายการ"}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-[var(--gt-surface)] p-4 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{row ? "แก้ไขรายการ" : "เพิ่มรายการ"}</h2><button type="button" onClick={onClose} aria-label="ปิด" className="h-11 w-11 rounded-full text-xl">✕</button></div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["income", "expense"] as const).map((d) => <button key={d} type="button" onClick={() => switchDir(d)} aria-pressed={direction === d}
            className={`min-h-12 rounded-xl border-2 font-bold ${direction === d ? "border-[#0b2a5c] bg-[#0b2a5c] text-white" : "border-[var(--gt-line)]"}`}>{d === "income" ? "รายรับ" : "รายจ่าย"}</button>)}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">วันที่<input type="date" value={f.entry_date} onChange={(e) => set("entry_date", e.target.value)} className={input} /></label>
          <label className="text-sm">หมวดหมู่<select value={f.category} onChange={(e) => set("category", e.target.value)} className={input}>{cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}</select></label>
          <label className="text-sm sm:col-span-2">ชื่อรายการ{f.category.startsWith("other") && " (ระบุ)"}<input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={200} placeholder={f.category === "other_expense" ? "เช่น ค่าน้ำดื่ม ค่าเช่าสถานที่" : ""} className={input} /></label>
        </div>
        {LINKED_CATS.includes(f.category) && <p className="mt-2 rounded-lg bg-[var(--gt-gold-soft)] p-2 text-xs">ระบบดึง{catLabel(f.category)}จากหน้าต้นทางมาให้อัตโนมัติแล้ว เพิ่มเองเฉพาะรายการที่<b>ไม่ได้อยู่ในระบบ</b> (เช่น รับเงินสดหน้างาน) เพื่อไม่ให้นับซ้ำ</p>}

        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          {(["unit", "lump"] as const).map((m) => <button key={m} type="button" onClick={() => set("mode", m)} aria-pressed={f.mode === m}
            className={`min-h-11 rounded-lg border-2 ${f.mode === m ? "border-[#d4a634] bg-[var(--gt-gold-soft)] font-bold" : "border-[var(--gt-line)]"}`}>{m === "unit" ? "จำนวน × ราคาต่อหน่วย" : "ยอดเหมารวม"}</button>)}
        </div>
        {f.mode === "unit" ? <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-sm">จำนวน<input inputMode="decimal" value={f.qty} onChange={(e) => set("qty", e.target.value.replace(/[^0-9.]/g, ""))} className={input + " text-right"} /></label>
          <label className="text-sm">ราคาต่อหน่วย (บาท)<input inputMode="decimal" value={f.unit_price} onChange={(e) => set("unit_price", e.target.value.replace(/[^0-9.]/g, ""))} className={input + " text-right"} /></label>
        </div> : <label className="mt-2 block text-sm">ยอดเหมารวม (บาท)<input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value.replace(/[^0-9.]/g, ""))} className={input + " text-right"} /></label>}
        <p className="mt-2 rounded-xl bg-[#0b2a5c] px-4 py-3 text-right text-white">ยอดรวม <b className="ml-2 text-2xl tabular-nums text-[#f1c75b]">{baht(total)}</b> บาท</p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">{direction === "income" ? "ผู้จ่ายเงิน" : "ผู้รับเงิน"}<input value={f.party} onChange={(e) => set("party", e.target.value)} maxLength={200} className={input} /></label>
          <label className="text-sm">สถานะการชำระ<select value={f.status} onChange={(e) => set("status", e.target.value)} className={input}>
            <option value="pending">{statusLabel(direction, "pending")}</option><option value="done">{statusLabel(direction, "done")}</option></select></label>
          {f.status === "done" && <label className="text-sm">วันที่ชำระ<input type="date" value={f.paid_on || today()} onChange={(e) => set("paid_on", e.target.value)} className={input} /></label>}
          <label className="text-sm sm:col-span-2">หมายเหตุ<textarea value={f.note} onChange={(e) => set("note", e.target.value)} maxLength={1000} rows={2} className={input + " py-2"} /></label>
          <div className="text-sm sm:col-span-2">สลิป / ใบเสร็จ (รูปหรือ PDF ไม่เกิน 10 MB)
            {keepSlip && row?.slip && !slip && <p className="mt-1 flex items-center gap-2">📎 มีไฟล์แนบแล้ว <button type="button" onClick={() => setKeepSlip(false)} className="text-[var(--gt-bad)] underline">เอาออก</button></p>}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setSlip(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" />
          </div>
        </div>
        <ErrorNote text={action.error} />
        <div className="sticky bottom-0 mt-4 grid grid-cols-2 gap-2 bg-[var(--gt-surface)] pt-2">
          <button type="button" onClick={onClose} className="min-h-12 rounded-xl border-2 border-[var(--gt-line)] font-semibold">ยกเลิก</button>
          <button type="button" disabled={action.busy} onClick={save} className="min-h-12 rounded-xl bg-[#0b2a5c] font-bold text-white disabled:opacity-50">{action.busy ? "กำลังบันทึก…" : "บันทึก"}</button>
        </div>
      </div>
    </div>
  );
}
