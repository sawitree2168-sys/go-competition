"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import OrganizerShell from "../_lib/OrganizerShell";
import { OrganizerArea } from "../_lib/lock";
import Gate from "../_lib/Gate";
import { staffDb } from "../_lib/staff";
import { Chip, SignedFile, thaiDate, withPrizeTransfer, type PayoutItem } from "@/components/payout/bits";
import ReceiptPreview from "@/components/payout/ReceiptPreview";
import EvidenceSheet from "@/components/payout/EvidenceSheet";
import StaffFill from "@/components/payout/StaffFill";
import MissingTable from "@/components/payout/MissingTable";
import { downloadReceipt, printReceipt, receiptPdfBlob } from "@/components/payout/receipt";
import { missingText, receiptMissing, thaiLongDate } from "@/lib/payout-receipt.mjs";
import { MISSING_LABEL, groupMissing, lineMessage, payoutMissing } from "@/lib/payout-missing.mjs";
import { BUCKET, DOC_STATUS, FIELD_LABEL, KIND_LABEL, MAX_FILE, METHOD_LABEL, PAY_STATUS, PRIVACY_NOTE, RECEIPT_STATUS, bahtText, fileExt, formatBaht, payoutError } from "@/lib/payout-docs.mjs";

type Ev = { id: string; title: string; event_date: string | null };
type PrizeRow = { athlete_id: string; go_id: string | null; name: string | null; paid_at: string | null; paid_amount: number | null; slip_path: string | null };
type MissFilter = "" | "missing" | "paid_missing" | "all3" | "account" | "id_copy" | "receipt";
type Cand = { referees: { user_id: string; name: string }[]; volunteers?: number; staff?: { user_id: string; name: string; duty: string | null }[]; staff_volunteers?: number; winners: { athlete_id: string; name: string; go_id: string | null; division: string; pool: string | null; place: number; cash: number; has_account: boolean }[]; title: string };

const input = "min-h-11 w-full rounded-xl border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] px-3 text-base";
const placeText = (p: number) => (p === 1 ? "ชนะเลิศ" : `รองชนะเลิศอันดับ ${p - 1}`);
const todayIso = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

export default function PayoutsPage() {
  return <Gate><Suspense fallback={null}><PayoutsArea /></Suspense></Gate>;
}

/** ส่วนผู้จัด: มีงานที่เลือก → แสดงในเมนูของงานนั้น · ไม่มี → ตรวจล็อกอย่างเดียว */
function PayoutsArea() {
  const event = useSearchParams()?.get("event");
  if (event && /^[0-9a-f-]{36}$/i.test(event)) return <OrganizerShell eventId={event} active="payouts"><Payouts /></OrganizerShell>;
  return <OrganizerArea><Payouts /></OrganizerArea>;
}

function Payouts() {
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [items, setItems] = useState<PayoutItem[]>([]);
  const [f, setF] = useState({ event: "", kind: "", doc: "", receipt: "", pay: "", q: "", miss: "" as MissFilter });
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const db = staffDb()!;
    const [e, i] = await Promise.all([db.rpc("gt_staff_payout_events_v1"), db.rpc("gt_staff_payouts_v1", { p_tournament: null })]);
    const list = (i.data?.items ?? []) as PayoutItem[];
    // โอนแล้ว + สลิป จากหน้า "รางวัล / โอนเงิน" ของแต่ละงาน (ข้อมูลเดียวกับที่ผู้จัดเห็นที่หน้านั้น)
    const tids = [...new Set(list.filter((x) => x.kind === "prize" && !x.prize_transfer).map((x) => x.tournament_id))];
    const boards = await Promise.all(tids.map((t) => db.rpc("gt_staff_prize_board_v1", { p_tournament: t }).then((r) => ({ t, rows: (Array.isArray(r.data) ? r.data : []) as PrizeRow[] }))));
    const paid = new Map<string, PrizeRow>();
    for (const b of boards) for (const r of b.rows) if (r.paid_at) {
      if (r.go_id) paid.set(`${b.t}|g|${r.go_id}`, r);
      if (r.name) paid.set(`${b.t}|n|${r.name.trim()}`, r);
    }
    const bkkDate = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10);
    setEvents((e.data ?? []) as Ev[]);
    setItems(list.map((x) => {
      const r = x.kind !== "prize" ? undefined : (x.go_id && paid.get(`${x.tournament_id}|g|${x.go_id}`)) || paid.get(`${x.tournament_id}|n|${x.recipient_label.trim()}`);
      return withPrizeTransfer(r && !x.prize_transfer ? { ...x, prize_transfer: { paid_at: r.paid_at!, paid_on: bkkDate(r.paid_at!), paid_amount: r.paid_amount, slip_path: r.slip_path } } : x);
    }));
  }, []);
  useEffect(() => {
    queueMicrotask(() => {
      const ev = new URLSearchParams(location.search).get("event");
      const kind = new URLSearchParams(location.search).get("kind");
      if (ev) setF((x) => ({ ...x, event: ev, kind: kind && kind in KIND_LABEL ? kind : x.kind }));
      void load();
    });
  }, [load]);

  const base = useMemo(() => items.filter((i) => (!f.event || i.tournament_id === f.event) && (!f.kind || i.kind === f.kind) && (!f.doc || i.doc_status === f.doc)
    && (!f.receipt || i.receipt_status === f.receipt) && (!f.pay || i.pay_status === f.pay)
    && (!f.q || `${i.recipient_label} ${i.id_name ?? ""} ${i.doc_no} ${i.go_id ?? ""}`.toLowerCase().includes(f.q.toLowerCase()))), [items, f]);
  const shown = useMemo(() => base.filter((i) => {
    if (!f.miss) return true;
    const m = payoutMissing(i);
    if (f.miss === "missing") return m.length > 0;
    if (f.miss === "paid_missing") return m.length > 0 && i.pay_status === "paid";
    if (f.miss === "all3") return m.length === 3;
    return m.includes(f.miss);
  }), [base, f.miss]);
  const sum = (list: PayoutItem[]) => list.filter((i) => !i.cancelled_at).reduce((n, i) => n + Number(i.amount), 0);

  if (events === null) return <p className="py-16 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (events.length === 0) return (
    <div className="gt-card mx-auto mt-6 max-w-lg space-y-2 p-6 text-center">
      <h1 className="text-lg font-bold">บัญชีนี้ยังไม่มีสิทธิ์จัดการเอกสารการรับเงิน</h1>
      <p className="text-sm text-[var(--gt-muted)]">เฉพาะทีมผู้จัดของรายการนั้นและผู้ดูแลระบบ (แอดมินจับคู่ประจำงานไม่เห็นเอกสารบัตรประชาชนและบัญชีธนาคาร)</p>
      <Link href="/organizer" className="gt-outline-btn inline-flex min-h-11 items-center px-4">← รายการแข่งขัน</Link>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <Link href="/organizer" className="text-sm text-[var(--gt-muted)] hover:underline">← รายการแข่งขัน</Link>
        <h1 className="mt-1 text-2xl font-bold">เอกสารการรับเงิน · ผู้รับเงิน</h1>
        <p className="mt-1 rounded-xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] p-3 text-sm font-semibold">🔒 {PRIVACY_NOTE} · เอกสารบัตรประชาชนและบัญชีธนาคารเห็นเฉพาะผู้รับเองและทีมผู้จัดของงานนั้น</p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="รายการ (ไม่นับที่ยกเลิก)" value={`${shown.filter((i) => !i.cancelled_at).length}`} />
        <Stat label="ยอดรวม (บาท)" value={formatBaht(sum(shown))} />
        <Stat label="รอตรวจ" value={`${shown.filter((i) => i.doc_status === "review" || i.receipt_status === "review").length}`} />
        <Stat label="บันทึกจ่ายแล้ว (บาท)" value={formatBaht(shown.filter((i) => i.pay_status === "paid").reduce((n, i) => n + Number(i.paid_amount ?? 0), 0))} />
      </div>

      <section className="gt-card grid gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="ตัวกรอง">
        <select aria-label="งาน" className={input} value={f.event} onChange={(e) => setF({ ...f, event: e.target.value })}><option value="">ทุกงาน</option>{events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select>
        <select aria-label="ประเภทเงิน" className={input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="">ทุกประเภทเงิน</option>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="สถานะเอกสาร" className={input} value={f.doc} onChange={(e) => setF({ ...f, doc: e.target.value })}><option value="">เอกสาร: ทั้งหมด</option>{Object.entries(DOC_STATUS).map(([k, v]) => <option key={k} value={k}>เอกสาร: {v.label}</option>)}</select>
        <select aria-label="สถานะใบรับเงิน" className={input} value={f.receipt} onChange={(e) => setF({ ...f, receipt: e.target.value })}><option value="">ใบรับเงิน: ทั้งหมด</option>{Object.entries(RECEIPT_STATUS).map(([k, v]) => <option key={k} value={k}>ใบรับเงิน: {v.label}</option>)}</select>
        <select aria-label="สถานะการจ่ายเงิน" className={input} value={f.pay} onChange={(e) => setF({ ...f, pay: e.target.value })}><option value="">จ่ายเงิน: ทั้งหมด</option>{Object.entries(PAY_STATUS).map(([k, v]) => <option key={k} value={k}>จ่ายเงิน: {v.label}</option>)}</select>
        <input aria-label="ค้นหาชื่อ" className={input} placeholder="ค้นชื่อ / เลขที่เอกสาร" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
      </section>

      <MissingPanel items={base} events={events} event={f.event} miss={f.miss} setMiss={(miss) => setF((x) => ({ ...x, miss }))} />

      <EventReceiptSettings events={events} initial={f.event} onSaved={load} />

      <button type="button" onClick={() => setAdding((v) => !v)} className="gt-cta-btn min-h-12 w-full font-bold sm:w-auto sm:px-6">{adding ? "ปิดการเพิ่มรายการ" : "+ เพิ่มรายการรับเงิน"}</button>
      {adding && <AddItems events={events} initial={f.event} onAdded={load} />}

      {shown.length === 0 ? <p className="gt-card p-6 text-center text-[var(--gt-muted)]">ไม่มีรายการตามตัวกรองนี้</p>
        : <ul className="space-y-3">{shown.map((i) => <li key={i.id}><StaffCard it={i} reload={load} /></li>)}</ul>}
    </div>
  );
}

/** สรุปว่าใครยังขาดอะไร (บัญชีรับเงิน / สำเนาบัตร / ใบรับเงิน) + คัดลอกรายชื่อไปแจ้งกลุ่มไลน์ */
function MissingPanel({ items, events, event, miss, setMiss }: { items: PayoutItem[]; events: Ev[]; event: string; miss: MissFilter; setMiss: (m: MissFilter) => void }) {
  const [copied, setCopied] = useState("");
  const [table, setTable] = useState(false);
  const live = items.filter((i) => !i.cancelled_at);
  const groups = groupMissing(live);
  const missing = live.filter((i) => payoutMissing(i).length > 0);
  const count = (k: "account" | "id_copy" | "receipt") => live.filter((i) => payoutMissing(i).includes(k)).length;
  const paidMissing = missing.filter((i) => i.pay_status === "paid");
  const title = events.find((e) => e.id === event)?.title ?? "เอกสารการรับเงิน";
  const copy = async (list: PayoutItem[], tag: string) => {
    const text = lineMessage(list, { title, link: `${location.origin}/account/payouts` });
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove();
    }
    setCopied(tag); setTimeout(() => setCopied(""), 2500);
  };
  const btn = (k: MissFilter, label: string, n: number) => (
    <button key={k} type="button" aria-pressed={miss === k} onClick={() => setMiss(miss === k ? "" : k)}
      className={`flex min-h-12 flex-col items-start justify-center rounded-xl border-2 px-3 py-1 text-left ${miss === k ? "border-[#0b3f86] bg-[#0b3f86] text-white" : "border-[var(--gt-line)] bg-white hover:border-[#0b3f86]"}`}>
      <span className="text-xs font-semibold opacity-80">{label}</span><span className="text-xl font-bold tabular-nums">{n} คน</span>
    </button>
  );
  return (
    <section className="gt-card space-y-3 border-2 border-[#e6a3a3] p-4" aria-label="เอกสารที่ยังขาด">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">📋 ใครยังขาดเอกสารอะไร {missing.length === 0 ? <span className="text-[#17643a]">· ✓ ครบทุกคน</span> : <span className="text-[#a1251b]">· {missing.length} คน</span>}</h2>
        {miss && <button type="button" onClick={() => setMiss("")} className="gt-outline-btn min-h-10 px-3 text-sm">ล้างตัวกรองนี้</button>}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {btn("missing", "ยังไม่ครบ (ทั้งหมด)", missing.length)}
        {btn("paid_missing", "💸 โอนแล้ว แต่เอกสารไม่ครบ", paidMissing.length)}
        {btn("all3", "ขาดทั้ง 3 อย่าง", live.filter((i) => payoutMissing(i).length === 3).length)}
        {btn("account", `ขาด${MISSING_LABEL.account}`, count("account"))}
        {btn("id_copy", `ขาด${MISSING_LABEL.id_copy}`, count("id_copy"))}
        {btn("receipt", `ขาด${MISSING_LABEL.receipt}`, count("receipt"))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={missing.length === 0} onClick={() => void copy(live, "all")} className="min-h-12 rounded-xl bg-[#06c755] px-4 font-bold text-white disabled:opacity-50">{copied === "all" ? "✓ คัดลอกแล้ว — วางในกลุ่มไลน์ได้เลย" : `📋 คัดลอกรายชื่อทุกคนที่ยังขาด (${missing.length}) ไปแจ้งไลน์`}</button>
        <button type="button" aria-pressed={table} onClick={() => setTable((v) => !v)} className="min-h-12 rounded-xl border-2 border-[#0b3f86] bg-white px-4 font-bold text-[#0b3f86]">📊 {table ? "ซ่อนตาราง" : "ตารางสถานะ โอนเงิน × เอกสาร (PNG / PDF)"}</button>
        {paidMissing.length > 0 && <button type="button" onClick={() => void copy(paidMissing, "paid")} className="min-h-12 rounded-xl border-2 border-[#06c755] bg-white px-4 font-bold text-[#067a36]">{copied === "paid" ? "✓ คัดลอกแล้ว" : `📋 คัดลอกเฉพาะคนที่โอนแล้ว (${paidMissing.length})`}</button>}
      </div>
      {table && <MissingTable title={title} items={live} initial={miss === "paid_missing" ? "paid_missing" : "all"} onClose={() => setTable(false)} />}
      {groups.length > 0 && <details className="rounded-xl bg-[#fafcff] p-3 text-sm">
        <summary className="cursor-pointer font-semibold">ดูตัวอย่างรายชื่อตามกลุ่ม</summary>
        <div className="mt-2 space-y-2">{groups.map((g) => (
          <div key={g.label}><p className="font-bold">{g.label} — {g.items.length} คน</p>
            <p className="text-[var(--gt-muted)]">{g.items.map((i: PayoutItem) => `${i.id_name || i.recipient_label}${i.pay_status === "paid" ? " 💸" : ""}`).join(" · ")}</p></div>
        ))}</div>
      </details>}
      <p className="text-xs text-[var(--gt-muted)]">ข้อความที่คัดลอกมีแค่ชื่อ รุ่น และสิ่งที่ต้องส่ง ไม่มีเลขบัญชี เบอร์ หรือที่อยู่ · “รอตรวจ” = ส่งแล้ว ไม่นับว่าขาด · 💸 = โอนเงินแล้ว (จากหน้ารางวัล / โอนเงิน)</p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border-2 border-[var(--gt-line)] bg-[var(--gt-surface)] p-3"><p className="text-sm text-[var(--gt-muted)]">{label}</p><p className="text-xl font-bold tabular-nums">{value}</p></div>;
}

type EvSettings = { payer_name: string; payer_detail: string; payer_signer: string; receive_date: string; work_date: string; organizer_name: string; event_date: string | null };

/** Per-event receipt header: payer, payer's printed name, receive date and work/competition date (separate from the document date). */
function EventReceiptSettings({ events, initial, onSaved }: { events: Ev[]; initial: string; onSaved: () => Promise<void> }) {
  const [ev, setEv] = useState(initial || events[0]?.id || "");
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<EvSettings | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  useEffect(() => { if (initial) queueMicrotask(() => setEv(initial)); }, [initial]);
  useEffect(() => {
    let live = true;
    if (!ev || !open) return;
    staffDb()!.rpc("gt_staff_payout_event_get_v2", { p_tournament: ev }).then(({ data }) => {
      if (!live) return;
      if (!data?.ok) { setS(null); setMsg({ text: payoutError(data?.error), bad: true }); return; }
      setMsg(null);
      setS({ payer_name: data.payer_name ?? "", payer_detail: data.payer_detail ?? "", payer_signer: data.payer_signer ?? "", receive_date: data.receive_date ?? "",
        work_date: data.work_date ?? "", organizer_name: data.organizer_name ?? "", event_date: data.event_date });
    });
    return () => { live = false; };
  }, [ev, open]);
  const save = async () => {
    if (!s) return;
    const { data, error } = await staffDb()!.rpc("gt_staff_payout_event_save_v2", { p_tournament: ev, p_payer_name: s.payer_name, p_payer_detail: s.payer_detail,
      p_payer_signer: s.payer_signer, p_receive_date: s.receive_date || null, p_work_date: s.work_date || null });
    if (error || !data?.ok) { setMsg({ text: payoutError(data?.error), bad: true }); return; }
    setMsg({ text: "บันทึกแล้ว · ใบรับเงินทุกใบของงานนี้ใช้ข้อมูลใหม่ (เลขที่เอกสารเดิม)" }); await onSaved();
  };
  return (
    <section className="gt-card border-2 border-[var(--gt-line)]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-12 w-full items-center justify-between px-4 text-left font-bold">
        <span>🧾 ตั้งค่าใบรับเงินของงาน (ผู้จ่ายเงิน · วันที่รับเงิน)</span><span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && <div className="space-y-3 border-t-2 border-[var(--gt-line)] p-4">
        <label className="block space-y-1"><span className="font-semibold">งาน</span>
          <select className={input} value={ev} onChange={(e) => { setS(null); setEv(e.target.value); }}>{events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
        {!s ? <p className="text-[var(--gt-muted)]">กำลังโหลด…</p> : <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1"><span className="text-sm font-semibold">วันที่รับเงิน (พิมพ์บนใบรับเงิน)</span><input type="date" className={input} value={s.receive_date} onChange={(e) => setS({ ...s, receive_date: e.target.value })} />
              <span className="block text-xs text-[var(--gt-muted)]">{s.receive_date ? thaiLongDate(s.receive_date) : "ยังไม่กำหนด — ใบรับเงินจะเว้นช่องว่าง"}</span></label>
            <label className="block space-y-1"><span className="text-sm font-semibold">วันที่แข่งขัน / ปฏิบัติงาน</span><input type="date" className={input} value={s.work_date} onChange={(e) => setS({ ...s, work_date: e.target.value })} />
              <span className="block text-xs text-[var(--gt-muted)]">{s.work_date ? thaiLongDate(s.work_date) : s.event_date ? `ว่างไว้ = ใช้วันแข่งขัน ${thaiLongDate(s.event_date)}` : ""}</span></label>
            <label className="block space-y-1"><span className="text-sm font-semibold">ผู้จ่ายเงิน</span><input className={input} value={s.payer_name} placeholder={s.organizer_name} onChange={(e) => setS({ ...s, payer_name: e.target.value })} /></label>
            <label className="block space-y-1"><span className="text-sm font-semibold">ชื่อกำกับใต้ลายมือชื่อผู้จ่าย (ไม่บังคับ)</span><input className={input} value={s.payer_signer} placeholder="ว่างไว้ = ให้เขียนเอง" onChange={(e) => setS({ ...s, payer_signer: e.target.value })} /></label>
            <label className="block space-y-1 sm:col-span-2"><span className="text-sm font-semibold">ที่อยู่ / ติดต่อผู้จ่าย (ไม่บังคับ)</span><input className={input} value={s.payer_detail} onChange={(e) => setS({ ...s, payer_detail: e.target.value })} /></label>
          </div>
          <p className="text-xs text-[var(--gt-muted)]">วันที่รับเงินคือวันที่พิมพ์บนเอกสาร ไม่เปลี่ยนสถานะเป็น “จ่ายแล้ว” · บันทึกการจ่ายจริงที่ปุ่ม “บันทึกว่าจ่ายแล้ว” ของแต่ละคน</p>
          <button type="button" onClick={() => void save()} className="gt-cta-btn min-h-11 px-5 font-bold">บันทึกการตั้งค่า</button>
        </>}
        {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
      </div>}
    </section>
  );
}

/** Add payments from this event's referees (with an account) and cash prize winners. */
function AddItems({ events, initial, onAdded }: { events: Ev[]; initial: string; onAdded: () => Promise<void> }) {
  const [ev, setEv] = useState(initial || events[0]?.id || "");
  const [cand, setCand] = useState<Cand | null>(null);
  const [draft, setDraft] = useState<{ kind: "referee" | "staff" | "prize"; user?: string; athlete?: string; label: string; title: string; detail: string; amount: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    if (!ev) return;
    staffDb()!.rpc("gt_staff_payout_candidates_v1", { p_tournament: ev }).then(({ data }) => { if (live) setCand(data?.ok ? data as Cand : null); });
    return () => { live = false; };
  }, [ev]);
  const save = async () => {
    if (!draft) return;
    setBusy(true); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_staff_payout_upsert_v1", { p_id: null, p_tournament: ev, p_kind: draft.kind, p_user: draft.user ?? null, p_athlete: draft.athlete ?? null,
      p_label: draft.label, p_title: draft.title, p_detail: draft.detail, p_amount: Number(draft.amount) });
    setBusy(false);
    if (error || !data?.ok) { setMsg(payoutError(data?.error)); return; }
    setMsg(`เพิ่มรายการของ ${draft.label} แล้ว · เลขที่ ${data.doc_no ?? ""}`); setDraft(null); await onAdded();
  };
  return (
    <section className="gt-card space-y-3 border-2 border-[var(--gt-cta)] p-4">
      <label className="block space-y-1"><span className="font-semibold">งาน</span>
        <select className={input} value={ev} onChange={(e) => { setEv(e.target.value); setDraft(null); }}>{events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
      {!cand ? <p className="text-[var(--gt-muted)]">กำลังโหลด…</p> : <div className="grid gap-3 lg:grid-cols-3">
        <div className="space-y-2">
          <h3 className="font-bold">กรรมการของงานนี้</h3>
          {(cand.volunteers ?? 0) > 0 && <p className="text-sm text-[var(--gt-muted)]">🤝 กรรมการจิตอาสา {cand.volunteers} คนไม่แสดงในรายการนี้ (ไม่มีค่าตอบแทน) · เปลี่ยนประเภทได้ที่หน้า “จัดการกรรมการ”</p>}
          {cand.referees.length === 0 && <p className="text-sm text-[var(--gt-muted)]">ยังไม่มีกรรมการที่มีบัญชี (เพิ่มได้ที่หน้า “ตำแหน่งในงานนี้”) · กรรมการแบบลิงก์อย่างเดียวต้องมีบัญชีก่อนจึงกรอกเอกสารได้</p>}
          {cand.referees.map((r) => (
            <button key={r.user_id} type="button" onClick={() => setDraft({ kind: "referee", user: r.user_id, label: r.name, title: cand.title, detail: "กรรมการ", amount: "" })}
              className="flex min-h-12 w-full items-center justify-between rounded-xl border-2 border-[var(--gt-line)] px-3 text-left hover:border-[var(--gt-cta)]">
              <span><b>{r.name}</b> <span className="text-sm text-[var(--gt-muted)]">· {KIND_LABEL.referee}</span></span><span aria-hidden="true">＋</span>
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <h3 className="font-bold">สต๊าฟของงานนี้</h3>
          {(cand.staff_volunteers ?? 0) > 0 && <p className="text-sm text-[var(--gt-muted)]">🤝 สต๊าฟจิตอาสา {cand.staff_volunteers} คนไม่แสดงในรายการนี้</p>}
          {(cand.staff ?? []).length === 0 && <p className="text-sm text-[var(--gt-muted)]">ยังไม่มีสต๊าฟที่ได้ค่าตอบแทน (เพิ่มได้ที่หน้า “จัดการกรรมการ” ส่วนสต๊าฟ)</p>}
          {(cand.staff ?? []).map((r) => (
            <button key={r.user_id} type="button" onClick={() => setDraft({ kind: "staff", user: r.user_id, label: r.name, title: cand.title, detail: r.duty ? `สต๊าฟ · ${r.duty}` : "สต๊าฟ", amount: "" })}
              className="flex min-h-12 w-full items-center justify-between rounded-xl border-2 border-[var(--gt-line)] px-3 text-left hover:border-[var(--gt-cta)]">
              <span><b>{r.name}</b> <span className="text-sm text-[var(--gt-muted)]">· {KIND_LABEL.staff}{r.duty ? ` · ${r.duty}` : ""}</span></span><span aria-hidden="true">＋</span>
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <h3 className="font-bold">ผู้ได้เงินรางวัล (จากผลแข่ง)</h3>
          {cand.winners.length === 0 && <p className="text-sm text-[var(--gt-muted)]">ยังไม่มีผู้ได้เงินรางวัล (ตั้งเงินรางวัลที่หน้า “รางวัล / โอนเงิน”)</p>}
          {cand.winners.map((w) => (
            <button key={`${w.athlete_id}-${w.division}`} type="button" onClick={() => setDraft({ kind: "prize", athlete: w.athlete_id, label: w.name, title: cand.title, detail: `${w.division}${w.pool ? ` สาย ${w.pool}` : ""} · ${placeText(w.place)}`, amount: String(w.cash) })}
              className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border-2 border-[var(--gt-line)] px-3 text-left hover:border-[var(--gt-cta)]">
              <span><b>{w.name}</b> <span className="text-sm text-[var(--gt-muted)]">· {w.division} · {placeText(w.place)} · {formatBaht(w.cash)} บาท{w.has_account ? "" : " · ยังไม่มีบัญชีเข้าระบบ"}</span></span><span aria-hidden="true">＋</span>
            </button>
          ))}
        </div>
      </div>}
      {draft && (
        <div className="space-y-2 rounded-2xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] p-3">
          <p className="font-bold">{KIND_LABEL[draft.kind]} · {draft.label}</p>
          <label className="block space-y-1"><span className="text-sm font-semibold">ชื่องาน (แสดงบนใบรับเงิน)</span><input className={input} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
          <label className="block space-y-1"><span className="text-sm font-semibold">{draft.kind === "prize" ? "รุ่นการแข่งขันและรางวัล" : draft.kind === "staff" ? "หน้าที่สต๊าฟ" : "หน้าที่กรรมการ"}</span><input className={input} value={draft.detail} onChange={(e) => setDraft({ ...draft, detail: e.target.value })} /></label>
          <label className="block space-y-1"><span className="text-sm font-semibold">จำนวนเงิน (บาท)</span><input className={input} inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value.replace(/[^0-9.]/g, "") })} /></label>
          {Number(draft.amount) > 0 && <p className="text-sm">({bahtText(Number(draft.amount))})</p>}
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void save()} className="gt-cta-btn min-h-11 px-5 font-bold disabled:opacity-60">บันทึกรายการ</button><button type="button" onClick={() => setDraft(null)} className="gt-outline-btn min-h-11 px-4">ยกเลิก</button></div>
        </div>
      )}
      {msg && <p role="status" className="rounded-xl bg-[var(--gt-cta-soft)] p-3 text-sm">{msg}</p>}
    </section>
  );
}

function StaffCard({ it, reload }: { it: PayoutItem; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [ret, setRet] = useState<{ target: "doc" | "receipt"; note: string; fields: string[] } | null>(null);
  const [pay, setPay] = useState<{ date: string; amount: string; method: "cash" | "transfer"; proof: string } | null>(null);
  const [edit, setEdit] = useState<{ title: string; detail: string; amount: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [evidence, setEvidence] = useState(false);
  const [fill, setFill] = useState(false);
  const [sheet, setSheet] = useState<"" | "id-pdf" | "id-crop" | "receipt-pdf" | "receipt-crop">("");
  const closeSheet = useCallback(() => setSheet(""), []);
  const closeEvidence = useCallback(() => setEvidence(false), []);
  const cancelled = !!it.cancelled_at;
  const rMissing: string[] = it.receipt_missing ?? receiptMissing(it);
  const ready = rMissing.length === 0;

  const call = async (fn: string, args: Record<string, unknown>, ok: string) => {
    setMsg(null);
    const { data, error } = await staffDb()!.rpc(fn, args);
    if (error || !data?.ok) { setMsg({ text: payoutError(data?.error, error?.message), bad: true }); return false; }
    setMsg({ text: ok }); await reload(); return true;
  };
  const approveDocuments = async () => {
    if (busy) return;
    setBusy("doc-review"); setMsg(null);
    try {
      // An attached ID can exist before the recipient presses Submit. The staff
      // fill RPC validates the saved fields and records approval without editing them.
      const { data, error } = await staffDb()!.rpc("gt_staff_payout_fill_v1", {
        p_id: it.id, p_data: null, p_id_copy: null, p_receipt: null,
      });
      if (error || !data?.ok) {
        setMsg({ text: payoutError(data?.error, error?.message), bad: true });
      } else if (data.doc_status !== "approved") {
        setMsg({ text: `ยังตรวจผ่านไม่ได้ · ข้อมูลยังไม่ครบ: ${missingText(data.missing ?? [])} · กด “กรอกข้อมูล / แนบหลักฐานแทนผู้รับ” เพื่อเติมข้อมูล`, bad: true });
      } else {
        setMsg({ text: "บันทึกแล้ว ✓ ข้อมูลผู้รับและสำเนาบัตรประชาชนผ่านการตรวจ" });
      }
      if (!error && data?.ok) await reload();
    } catch {
      setMsg({ text: "บันทึกผลตรวจไม่สำเร็จ กรุณาลองอีกครั้ง", bad: true });
    } finally { setBusy(""); }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return null;
    const ext = fileExt(file);
    if (!ext) { setMsg({ text: "รองรับเฉพาะรูปภาพหรือ PDF", bad: true }); return null; }
    if (file.size > MAX_FILE) { setMsg({ text: "ไฟล์ใหญ่เกิน 10 MB", bad: true }); return null; }
    const path = `staff/${it.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await staffDb()!.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) { setMsg({ text: "อัปโหลดไม่สำเร็จ", bad: true }); return null; }
    return path;
  };
  const receipt = async (how: "pdf" | "print") => {
    setBusy(how);
    try { if (how === "pdf") await downloadReceipt(it); else await printReceipt(it); } catch { setMsg({ text: "สร้างใบรับเงินไม่สำเร็จ", bad: true }); }
    setBusy("");
  };
  const bundle = async () => {
    setBusy("zip"); setMsg(null);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const db = staffDb()!;
      const add = async (path: string | null, name: string) => {
        if (!path) return;
        const { data } = await db.storage.from(BUCKET).download(path);
        if (data) zip.file(`${name}.${path.split(".").pop()}`, data);
      };
      const lines = [
        `เลขที่เอกสาร: ${it.doc_no}`, `ประเภท: ${KIND_LABEL[it.kind]}`, `ชื่องาน: ${it.title}`, `รายละเอียด: ${it.detail ?? ""}`,
        `จำนวนเงิน: ${formatBaht(it.amount)} บาท (${bahtText(it.amount)})`, ``,
        `ชื่อตามบัตรประชาชน: ${it.id_name ?? ""}`, `ที่อยู่: ${it.address ?? ""}`, `เบอร์โทร: ${it.phone ?? ""}`,
        `วิธีรับเงิน: ${it.method ? METHOD_LABEL[it.method] : ""}${it.method === "transfer" ? ` · ${it.bank_name} · ${it.account_name} · ${it.account_no}` : ""}`,
        it.guardian ? `ผู้ปกครองรับแทน: ${it.guardian_name} (${it.guardian_relation})` : "", ``,
        `สถานะเอกสาร: ${DOC_STATUS[it.doc_status].label}`, `ใบรับเงินลงนาม: ${RECEIPT_STATUS[it.receipt_status].label}${it.receipt_by_staff ? " (ผู้จัดแนบจากหน้างาน)" : ""}`,
        `การจ่ายเงิน: ${PAY_STATUS[it.pay_status].label}${it.pay_status === "paid" ? ` · ${it.paid_on} · ${formatBaht(it.paid_amount)} บาท · ${it.paid_method ? METHOD_LABEL[it.paid_method] : ""}` : ""}`,
        ``, PRIVACY_NOTE,
      ].filter((l) => l !== undefined);
      zip.file("ข้อมูลผู้รับเงิน.txt", lines.join("\n"));
      if (ready) zip.file(`ใบรับเงิน-${it.doc_no}-ฉบับยังไม่ลงนาม.pdf`, await receiptPdfBlob(it));
      await add(it.id_copy_path, "สำเนาบัตรประชาชน");
      await add(it.signed_receipt_path, "ใบรับเงิน-ลงนามแล้ว");
      if (it.transfer_proof_path) {
        const { data } = await db.storage.from(it.transfer_proof_bucket ?? BUCKET).download(it.transfer_proof_path);
        if (data) zip.file(`สลิปการโอน.${it.transfer_proof_path.split(".").pop()}`, data);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `${it.doc_no} ${it.id_name ?? it.recipient_label}.zip`.replace(/[<>:"/\\|?*]/g, "-"); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch { setMsg({ text: "สร้างชุดเอกสารไม่สำเร็จ", bad: true }); }
    setBusy("");
  };

  return (
    <article className="gt-card overflow-hidden border-2 border-[var(--gt-line)]">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="block w-full space-y-2 p-4 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-lg font-bold">{it.id_name || it.recipient_label}{it.go_id ? <span className="ml-2 text-sm font-normal text-[var(--gt-muted)]">{it.go_id}</span> : null}</span>
          <span className="font-bold tabular-nums">{formatBaht(it.amount)} บาท</span>
        </div>
        <p className="text-sm text-[var(--gt-muted)]">{KIND_LABEL[it.kind]} · {it.title}{it.detail ? ` · ${it.detail}` : ""} · {it.doc_no}{it.has_account ? "" : " · ⚠ ผู้รับยังไม่มีบัญชีเข้าระบบ"}</p>
        {cancelled ? <p className="inline-flex min-h-8 items-center rounded-full border-2 border-[#e6a3a3] bg-[#fff1f1] px-3 text-sm font-bold text-[#a1251b]">ยกเลิกแล้ว{it.cancel_reason ? ` · ${it.cancel_reason}` : ""} · เลขนี้ไม่ถูกนำกลับมาใช้</p>
          : <div className="flex flex-wrap gap-1.5"><Chip group="doc" value={it.doc_status} /><Chip group="receipt" value={it.receipt_status} /><Chip group="pay" value={it.pay_status} />
            {it.paid_source === "prize" && <span className="inline-flex min-h-8 items-center rounded-full border-2 border-[#7cc49a] bg-[#eefaf2] px-2.5 text-sm font-semibold text-[#17643a]">💸 โอนแล้ว {formatBaht(it.paid_amount)} · {thaiDate(it.paid_on)}</span>}</div>}
        {!cancelled && (() => { const m = payoutMissing(it); return m.length === 0
          ? <p className="text-sm font-semibold text-[#17643a]">✓ ส่งเอกสารครบแล้ว{it.doc_status === "review" || it.receipt_status === "review" ? " · รอผู้จัดตรวจ" : ""}</p>
          : <p className="text-sm font-bold text-[#a1251b]">ยังขาด: {m.map((k) => MISSING_LABEL[k as keyof typeof MISSING_LABEL]).join(" · ")}</p>; })()}
      </button>
      {open && cancelled && <p className="border-t-2 border-[var(--gt-line)] p-4 text-sm text-[var(--gt-muted)]">รายการที่ยกเลิกแล้วแก้ไขหรือพิมพ์ใบรับเงินไม่ได้ · เก็บไว้เพื่อให้เลขที่เอกสารไม่ถูกนำกลับมาใช้</p>}
      {open && !cancelled && (
        <div className="space-y-4 border-t-2 border-[var(--gt-line)] p-4">
          {fill ? <StaffFill it={it} onDone={reload} onClose={() => setFill(false)} />
            : <button type="button" onClick={() => setFill(true)} className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] px-4 font-bold sm:w-auto">✍ กรอกข้อมูล / แนบหลักฐานแทนผู้รับ (ส่งมาทางไลน์)</button>}
          <section className="space-y-2">
            <h3 className="font-bold">ข้อมูลผู้รับ{it.filled_by_staff ? " · ✍ ผู้จัดกรอกแทน" : ""}{it.submitted_at ? ` · ส่งเมื่อ ${new Date(it.submitted_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}` : " · ยังไม่ได้ส่ง"}</h3>
            <dl className="grid gap-1 text-sm sm:grid-cols-2">
              <div><dt className="inline text-[var(--gt-muted)]">ชื่อตามบัตร: </dt><dd className="inline font-semibold">{it.id_name ?? "—"}</dd></div>
              <div><dt className="inline text-[var(--gt-muted)]">เบอร์: </dt><dd className="inline">{it.phone ?? "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="inline text-[var(--gt-muted)]">ที่อยู่: </dt><dd className="inline">{it.address ?? "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="inline text-[var(--gt-muted)]">วิธีรับเงิน: </dt><dd className="inline">{it.method ? METHOD_LABEL[it.method] : "—"}{it.method === "transfer" ? ` · ${it.bank_name} · ${it.account_name} · ${it.account_no}` : ""}</dd></div>
              {it.guardian && <div className="sm:col-span-2"><dt className="inline text-[var(--gt-muted)]">ผู้ปกครองรับแทน: </dt><dd className="inline">{it.guardian_name} ({it.guardian_relation})</dd></div>}
            </dl>
            {it.id_copy_path ? <>
              <SignedFile path={it.id_copy_path} label="สำเนาบัตรประชาชน" big />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setSheet("id-pdf")} className="min-h-11 rounded-xl bg-[#0b3f86] px-4 font-bold text-white">⬇ ดาวน์โหลดสำเนาบัตร (PDF)</button>
                <button type="button" onClick={() => setSheet("id-crop")} className="gt-outline-btn min-h-11 px-4 font-bold">✂ ครอป / หมุน แล้วบันทึก PDF</button>
              </div>
            </> : <p className="text-sm text-[var(--gt-muted)]">ยังไม่ได้แนบสำเนาบัตร</p>}
            {it.doc_status === "fix" && it.doc_note && <p className="rounded-xl bg-[#fff1f1] p-2 text-sm text-[#7d1d15]">ส่งกลับแล้ว: “{it.doc_note}” · {it.fix_fields.map((x) => FIELD_LABEL[x as keyof typeof FIELD_LABEL] ?? x).join(", ")}</p>}
            <div className="space-y-2 rounded-xl border-2 border-[var(--gt-line)] p-3">
              <label className="flex min-h-11 items-center gap-3 font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-green-700" checked={it.doc_status === "approved"}
                  disabled={!!busy || it.doc_status === "approved" || !it.id_copy_path}
                  onChange={(e) => { if (e.target.checked) void approveDocuments(); }} />
                ข้อมูลผู้รับและสำเนาบัตรประชาชนผ่านการตรวจแล้ว
              </label>
              <p className="text-sm text-[var(--gt-muted)]">{busy === "doc-review" ? "กำลังบันทึกผลตรวจ…" : it.doc_status === "approved" ? "✓ บันทึกผลตรวจแล้ว" : !it.id_copy_path ? "กรุณาแนบสำเนาบัตรประชาชนก่อนตรวจผ่าน" : "ตรวจข้อมูลและสำเนาบัตร แล้วติ๊กเพื่อบันทึกผลตรวจ"}</p>
              {it.receipt_status !== "approved" && it.doc_status !== "incomplete" && <button type="button" disabled={!!busy} onClick={() => setRet({ target: "doc", note: "", fields: [] })} className="min-h-11 rounded-xl border-2 border-red-300 px-4 font-semibold text-red-700">ส่งกลับให้แก้ไข</button>}
            </div>
          </section>

          <section className="space-y-2 rounded-2xl border-2 border-[var(--gt-line)] p-3">
            <h3 className="font-bold">ใบรับเงิน · {it.doc_no} · วันที่รับเงิน {it.receive_date ? thaiLongDate(it.receive_date) : "ยังไม่กำหนด"}</h3>
            {!ready ? <p className="text-sm text-[var(--gt-muted)]">ผู้รับยังกรอกไม่ครบ: {missingText(rMissing)}</p> : <>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button type="button" disabled={!!busy} onClick={() => setPreview(true)} className="gt-outline-btn min-h-11 px-4 font-semibold">👁 ดูตัวอย่าง</button>
                <button type="button" disabled={!!busy} onClick={() => void receipt("pdf")} className="gt-outline-btn min-h-11 px-4 font-semibold">⬇ PDF ใบรับเงินเปล่า (ยังไม่เซ็น)</button>
                <button type="button" disabled={!!busy} onClick={() => void receipt("print")} className="gt-outline-btn min-h-11 px-4 font-semibold">🖨 พิมพ์ให้เซ็นหน้างาน</button>
              </div>
              <p className="text-xs text-[var(--gt-muted)]">ช่องลายมือชื่อและวันที่รับเงินจริงเว้นว่าง ให้ผู้รับลงนามเอง · พิมพ์/ดาวน์โหลดไม่ได้แปลว่าจ่ายเงินแล้ว</p>
              {it.signed_receipt_path && <div className="space-y-2 rounded-xl border-2 border-[#7cc49a] bg-[#f6fcf8] p-2">
                <p className="text-sm font-bold text-[#17643a]">ใบรับเงินที่ผู้รับเซ็นแล้ว{it.receipt_by_staff ? " (ผู้จัดแนบจากหน้างาน)" : ""}</p>
                <SignedFile path={it.signed_receipt_path} label="ใบรับเงินที่ลงนาม" />
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setSheet("receipt-pdf")} className="min-h-11 rounded-xl bg-green-700 px-4 font-bold text-white">⬇ ดาวน์โหลดใบรับเงินที่เซ็นแล้ว (PDF)</button>
                  <button type="button" onClick={() => setSheet("receipt-crop")} className="gt-outline-btn min-h-11 px-4 font-bold">✂ ครอป / หมุน แล้วบันทึก PDF</button>
                </div>
              </div>}
              {it.receipt_status === "review" && <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void call("gt_staff_payout_review_v1", { p_id: it.id, p_target: "receipt", p_approve: true, p_note: null, p_fields: [] }, "ใบรับเงินผ่านการตรวจ")} className="min-h-11 rounded-xl bg-green-700 px-4 font-semibold text-white">✓ ใบรับเงินผ่าน</button>
                <button type="button" onClick={() => setRet({ target: "receipt", note: "", fields: [] })} className="min-h-11 rounded-xl border-2 border-red-300 px-4 font-semibold text-red-700">ส่งกลับให้แนบใหม่</button>
              </div>}
              {it.receipt_status !== "approved" && <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border-2 border-[var(--gt-cta)] px-4 font-semibold">
                📎 แนบใบรับเงินที่ผู้รับเซ็นหน้างาน
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={async (e) => { const p = await upload(e.target.files?.[0]); if (p) await call("gt_staff_payout_receipt_v1", { p_id: it.id, p_path: p }, "แนบใบรับเงินที่ลงนามแล้ว (ผ่านการตรวจ)"); }} />
              </label>}
            </>}
          </section>

          {ret && (
            <div className="space-y-2 rounded-2xl border-2 border-red-300 bg-[#fff6f6] p-3">
              <p className="font-bold">{ret.target === "doc" ? "ส่งเอกสารกลับให้แก้ไข" : "ส่งใบรับเงินกลับให้แนบใหม่"}</p>
              {ret.target === "doc" && <div className="flex flex-wrap gap-2">{Object.entries(FIELD_LABEL).map(([k, v]) => (
                <label key={k} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border-2 px-3 text-sm ${ret.fields.includes(k) ? "border-red-400 bg-white font-semibold" : "border-[var(--gt-line)]"}`}>
                  <input type="checkbox" checked={ret.fields.includes(k)} onChange={(e) => setRet({ ...ret, fields: e.target.checked ? [...ret.fields, k] : ret.fields.filter((x) => x !== k) })} />{v}
                </label>))}</div>}
              <textarea className={`${input} min-h-20 py-2`} placeholder="เหตุผล (ผู้รับจะเห็นข้อความนี้)" value={ret.note} onChange={(e) => setRet({ ...ret, note: e.target.value })} />
              <div className="flex gap-2">
                <button type="button" onClick={async () => { if (await call("gt_staff_payout_review_v1", { p_id: it.id, p_target: ret.target, p_approve: false, p_note: ret.note, p_fields: ret.fields }, "ส่งกลับให้ผู้รับแก้ไขแล้ว")) setRet(null); }} className="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white">ส่งกลับ</button>
                <button type="button" onClick={() => setRet(null)} className="gt-outline-btn min-h-11 px-4">ยกเลิก</button>
              </div>
            </div>
          )}

          <section className="space-y-2 rounded-2xl border-2 border-[var(--gt-gold)] bg-[var(--gt-gold-soft)] p-3">
            <h3 className="font-bold">การจ่ายเงิน</h3>
            {it.pay_status === "paid" && it.paid_source === "prize" ? <>
              <p className="rounded-xl border-2 border-[#7cc49a] bg-[#eefaf2] p-2 text-sm font-semibold text-[#17643a]">✓ โอนแล้ว {formatBaht(it.paid_amount)} บาท · {it.paid_recorded_at ? new Date(it.paid_recorded_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }) : thaiDate(it.paid_on)} · ดึงจากหน้า “รางวัล / โอนเงิน” อัตโนมัติ ไม่ต้องบันทึกซ้ำ</p>
              {it.paid_amount != null && Number(it.paid_amount) !== Number(it.amount) && <p role="alert" className="rounded-xl bg-[#fff1f1] p-2 text-sm font-semibold text-[#7d1d15]">⚠ ยอดที่โอน ({formatBaht(it.paid_amount)}) ไม่ตรงกับจำนวนเงินในเอกสาร ({formatBaht(it.amount)})</p>}
              <button type="button" onClick={() => setEvidence(true)} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#0b3f86] px-4 font-bold text-white sm:w-auto">🧾 เซฟ / พิมพ์หลักฐานการจ่าย (PDF A4)</button>
              {it.transfer_proof_path ? <SignedFile path={it.transfer_proof_path} bucket={it.transfer_proof_bucket} label="สลิปการโอน" /> : <p className="text-sm text-[#7a540c]">โอนแล้วแต่ยังไม่ได้แนบสลิปที่หน้ารางวัล</p>}
              <Link href={`/organizer/${it.tournament_id}/prizes`} className="gt-outline-btn inline-flex min-h-11 items-center px-4 text-sm">แก้สลิป / ยกเลิกโอน ที่หน้า “รางวัล / โอนเงิน” →</Link>
            </> : it.pay_status === "paid" ? <>
              <p className="text-sm">บันทึกว่าจ่ายแล้ว · {thaiDate(it.paid_on)} · <b>{formatBaht(it.paid_amount)} บาท</b> · {it.paid_method ? METHOD_LABEL[it.paid_method] : ""}</p>
              <button type="button" onClick={() => setEvidence(true)} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#0b3f86] px-4 font-bold text-white sm:w-auto">🧾 เซฟ / พิมพ์หลักฐานการจ่าย (PDF A4)</button>
              {it.transfer_proof_path ? <SignedFile path={it.transfer_proof_path} bucket={it.transfer_proof_bucket} label="สลิปการโอน / ใบเสร็จ" /> : <p className="text-sm text-[#7a540c]">ยังไม่ได้แนบสลิป · ผู้รับจะเห็นสลิปในการ์ดของตัวเองเมื่อแนบแล้ว</p>}
              <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-[#0b4f9e] bg-white px-4 text-center text-sm font-semibold text-[#0b3f86]">
                {it.transfer_proof_path ? "🔄 เปลี่ยนสลิป / ใบเสร็จ" : "📎 แนบสลิปการโอน / ใบเสร็จ"}
                <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={async (e) => {
                  const p = await upload(e.target.files?.[0]); e.target.value = "";
                  if (p) await call("gt_staff_payout_paid_v1", { p_id: it.id, p_paid: true, p_date: it.paid_on, p_amount: Number(it.paid_amount), p_method: it.paid_method, p_proof: p }, "แนบสลิปแล้ว · ผู้รับเห็นในการ์ดของตัวเอง");
                }} />
              </label>
              <button type="button" onClick={() => { if (window.confirm("ยกเลิกการบันทึกว่าจ่ายแล้ว? (สลิปที่แนบจะถูกนำออกด้วย)")) void call("gt_staff_payout_paid_v1", { p_id: it.id, p_paid: false }, "ยกเลิกการบันทึกจ่ายแล้ว"); }} className="gt-outline-btn min-h-11 px-4 text-sm">ยกเลิกการบันทึก</button>
            </> : pay ? (
              <div className="space-y-2">
                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="block text-sm font-semibold">วันที่จ่าย<input type="date" className={input} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></label>
                  <label className="block text-sm font-semibold">จำนวนเงินที่จ่าย<input className={input} inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^0-9.]/g, "") })} /></label>
                  <label className="block text-sm font-semibold">วิธี<select className={input} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value as "cash" | "transfer" })}><option value="transfer">โอนเงิน</option><option value="cash">เงินสด</option></select></label>
                </div>
                <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border-2 border-[var(--gt-cta)] bg-white px-4 text-sm font-semibold">
                  {pay.proof ? "✓ แนบสลิปแล้ว (เปลี่ยนไฟล์)" : "📎 แนบสลิปการโอน / ใบเสร็จ (ผู้รับจะเห็น)"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={async (e) => { const p = await upload(e.target.files?.[0]); if (p) setPay({ ...pay, proof: p }); }} />
                </label>
                <p className="text-xs font-semibold text-[#7a540c]">ปุ่มนี้เป็นการบันทึกข้อมูลเท่านั้น ไม่ใช่คำสั่งโอนเงิน · ให้โอนผ่านธนาคารตามปกติก่อน · บันทึกแล้วการ์ดของผู้รับจะขึ้น “ได้รับแล้ว ✓”</p>
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { if (await call("gt_staff_payout_paid_v1", { p_id: it.id, p_paid: true, p_date: pay.date, p_amount: Number(pay.amount), p_method: pay.method, p_proof: pay.proof || null }, "บันทึกว่าจ่ายแล้ว")) setPay(null); }} className="min-h-11 rounded-xl bg-[#0b3f86] px-4 font-semibold text-white">บันทึกว่าจ่ายแล้ว</button>
                  <button type="button" onClick={() => setPay(null)} className="gt-outline-btn min-h-11 px-4">ยกเลิก</button>
                </div>
              </div>
            ) : <button type="button" onClick={() => setPay({ date: todayIso(), amount: String(it.amount), method: it.method ?? "transfer", proof: "" })} className="min-h-11 rounded-xl bg-[#0b3f86] px-4 font-semibold text-white">บันทึกว่าจ่ายแล้ว…</button>}
          </section>

          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => setEvidence(true)} className="min-h-11 rounded-xl bg-[#0b3f86] px-4 font-bold text-white">🧾 หลักฐานการจ่าย · ครอป / PDF A4 / พิมพ์</button>
            <button type="button" disabled={!!busy} onClick={() => void bundle()} className="gt-outline-btn min-h-11 px-4 font-semibold">{busy === "zip" ? "กำลังรวมไฟล์…" : "⬇ ชุดเอกสารรายคน (.zip)"}</button>
            {it.pay_status !== "paid" && it.receipt_status !== "approved" && <button type="button" onClick={() => setEdit({ title: it.title, detail: it.detail ?? "", amount: String(it.amount) })} className="gt-outline-btn min-h-11 px-4">แก้ชื่องาน / รายละเอียด / จำนวนเงิน</button>}
            {it.pay_status !== "paid" && <button type="button" onClick={() => { const r = window.prompt(`ยกเลิกรายการ ${it.doc_no}? เลขนี้จะไม่ถูกนำกลับมาใช้\nเหตุผล (ไม่บังคับ):`, ""); if (r !== null) void call("gt_staff_payout_cancel_v2", { p_id: it.id, p_reason: r }, `ยกเลิก ${it.doc_no} แล้ว`); }} className="min-h-11 rounded-xl border-2 border-red-300 px-4 text-red-700">ยกเลิกรายการ</button>}
          </div>
          {edit && (
            <div className="space-y-2 rounded-2xl border-2 border-[var(--gt-line)] p-3">
              <input className={input} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} aria-label="ชื่องาน" />
              <input className={input} value={edit.detail} onChange={(e) => setEdit({ ...edit, detail: e.target.value })} aria-label="รายละเอียด" />
              <input className={input} inputMode="decimal" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value.replace(/[^0-9.]/g, "") })} aria-label="จำนวนเงิน" />
              <p className="text-xs text-[var(--gt-muted)]">ถ้าเปลี่ยนชื่องานหรือจำนวนเงิน ใบรับเงินที่แนบไว้จะถูกยกเลิก ต้องลงนามใหม่</p>
              <div className="flex gap-2">
                <button type="button" onClick={async () => { if (await call("gt_staff_payout_upsert_v1", { p_id: it.id, p_tournament: null, p_kind: null, p_user: null, p_athlete: null, p_label: null, p_title: edit.title, p_detail: edit.detail, p_amount: Number(edit.amount) }, "บันทึกแล้ว")) setEdit(null); }} className="gt-cta-btn min-h-11 px-4">บันทึก</button>
                <button type="button" onClick={() => setEdit(null)} className="gt-outline-btn min-h-11 px-4">ยกเลิก</button>
              </div>
            </div>
          )}
          {msg && <p role={msg.bad ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "bg-[#fff1f1] text-[#7d1d15]" : "bg-[#eefaf2] text-[#17643a]"}`}>{msg.text}</p>}
        </div>
      )}
      {preview && <ReceiptPreview it={it} onClose={() => setPreview(false)} />}
      {evidence && <EvidenceSheet it={it} onClose={closeEvidence} />}
      {sheet && <EvidenceSheet it={it} only={sheet.startsWith("id") ? "idCopy" : "receipt"} startCrop={sheet.endsWith("crop")} onClose={closeSheet} />}
    </article>
  );
}
