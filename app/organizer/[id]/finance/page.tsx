"use client";

import "@fontsource/kanit/500.css";
import "@fontsource/kanit/600.css";
import "@fontsource/sarabun/400.css";
import "@fontsource/sarabun/600.css";
import "./finance.css";
import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Gate from "../../_lib/Gate";
import { ErrorNote, staffDb, useAction, useStaff } from "../../_lib/staff";
import { thaiDate } from "@/lib/division-display";
import { ALL_CATS, EXPENSE_CATS, INCOME_CATS, baht, catLabel, catShort, shortThaiDate, statusLabel, summarize } from "@/lib/finance.mjs";
import EntryForm from "./EntryForm";
import { exportExcel, exportPdf, exportPng, type ExportResult, type Scope } from "./export";
import { F, today, type EventInfo, type Row, type Slip } from "./types";
import OrganizerShell from "../../_lib/OrganizerShell";

export type { EventInfo, Row, Slip } from "./types";
type Data = { event: EventInfo; entries: Omit<Row, "key" | "linked">[]; linked: Omit<Row, "linked" | "entry_date">[] };
type Sum = ReturnType<typeof summarize>;

const PAGE = 10;
const num = (v: unknown) => (v == null ? null : Number(v));
const card = "rounded-2xl border border-[#dbe3ef] bg-white shadow-[0_1px_3px_rgba(11,42,92,0.08)]";

export default function FinancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="finance"><Finance id={id} /></OrganizerShell></Gate>;
}

function Finance({ id }: { id: string }) {
  const staff = useStaff();
  const action = useAction();
  const { setError } = action;
  const [data, setData] = useState<Data | null>(null);
  const [denied, setDenied] = useState(false);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [dir, setDir] = useState<"" | "income" | "expense">("");
  const [cat, setCat] = useState("");
  const [st, setSt] = useState<"" | "done" | "pending">("");
  const [page, setPage] = useState(1);
  const [exp, setExp] = useState<ExportState>({ phase: "idle" });
  const table = useRef<HTMLElement>(null);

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

  const rows: Row[] = useMemo(() => (data ? toRows(data) : []), [data]);
  const sum = useMemo(() => summarize(rows), [rows]);
  const base = filterRows(rows, { cat, st, q });
  const shown = filterRows(rows, { dir, cat, st, q });
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages);
  const pageRows = shown.slice((cur - 1) * PAGE, cur * PAGE);
  const open = rows.find((r) => r.key === detail) ?? null;
  const filter = (f: () => void) => { f(); setPage(1); };
  const pickCat = (c: string) => filter(() => { setCat(c); setDir(""); table.current?.scrollIntoView({ behavior: "smooth", block: "start" }); });

  const remove = async (r: Row) => {
    if (!r.id || !window.confirm(`ลบรายการ "${r.title}" ยอด ${baht(r.amount)} บาท?\nลบแล้วกู้คืนไม่ได้`)) return;
    const ok = await action.run(() => staffDb()!.rpc("gt_staff_finance_delete_v1", { p_id: r.id }));
    if (ok) { setDetail(null); setData((d) => d && { ...d, entries: d.entries.filter((e) => e.id !== r.id) }); }
  };
  const quickStatus = async (r: Row) => {
    if (!r.id) return;
    const done = r.status !== "done";
    if (!window.confirm(`เปลี่ยน "${r.title}" เป็น "${statusLabel(r.direction, done ? "done" : "pending")}"?`)) return;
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
  const filterLabel = [dir === "income" ? "รายรับ" : dir === "expense" ? "รายจ่าย" : "รายรับและรายจ่าย", cat && `หมวด ${catLabel(cat)}`,
    st && (st === "done" ? "รับแล้ว/จ่ายแล้ว" : "รอรับ/รอจ่าย"), q.trim() && `ค้นหา “${q.trim()}”`].filter(Boolean).join(" · ");
  const doExport = async (kind: ExportKind, all: boolean) => {
    if (!data || exp.phase === "busy") return;
    // Every row in scope, before table paging — never only the 10 rows on screen.
    let what = `${KIND_LABEL[kind]} · ${all ? "ทั้งหมด" : "ตามตัวกรอง"}`;
    setExp({ phase: "busy", message: `กำลังสร้างไฟล์ ${what}…` });
    try {
      // Load the whole event again first (one call, not paged), so linked amounts — fees, prizes, referee pay — are current,
      // then take every row in scope before table paging, never only the 10 rows on screen.
      const fresh = await staffDb()!.rpc("gt_staff_finance_v1", { p_tournament: id });
      if (fresh.error) throw new Error("โหลดข้อมูลล่าสุดไม่ได้: " + fresh.error.message);
      const freshRows = toRows(fresh.data as Data);
      const scope: Scope = all ? { rows: freshRows, label: "ไม่ใช้ตัวกรอง", all: true } : { rows: filterRows(freshRows, { dir, cat, st, q }), label: filterLabel, all: false };
      what += ` ${scope.rows.length} รายการ`;
      setExp({ phase: "busy", message: `กำลังสร้างไฟล์ ${what}…` });
      const base = `สรุปรายรับรายจ่าย-${data.event.title}${all ? "" : "-ตามตัวกรอง"}`;
      const run = kind === "pdf" ? exportPdf : kind === "png" ? exportPng : exportExcel;
      const out: ExportResult = await run(data.event, scope, base);
      setExp({ phase: "ok", message: `ดาวน์โหลด ${out.file} แล้ว · ${out.rows} รายการ${out.pages ? ` · ${out.pages} หน้า` : ""}` });
      if (JSON.stringify(fresh.data) !== JSON.stringify(data)) setData(fresh.data as Data);
    } catch (e) {
      setExp({ phase: "error", message: `สร้างไฟล์ ${what} ไม่สำเร็จ: ${e instanceof Error ? e.message : String(e)}`, retry: () => doExport(kind, all) });
    }
  };

  if (denied) return <div className={`mx-auto max-w-xl ${card} p-6 text-center text-black`}>
    <p className={`${F.head} text-xl font-semibold`}>🔒 เฉพาะทีมผู้จัดงาน</p>
    <p className={`${F.body} mt-2 text-base text-slate-600`}>หน้าสรุปรายรับ–ค่าใช้จ่ายเปิดได้เฉพาะเจ้าของ/แอดมินของทีมผู้จัดงานนี้ และแอดมินระบบ</p>
    <Link href={`/organizer/${id}`} className={`${F.ui} mt-4 inline-block text-[#0b4fb3] underline`}>กลับหน้ารายการ</Link>
  </div>;
  if (staff.status !== "staff" || !data) return <><ErrorNote text={action.error} /><p className={`${F.body} py-10 text-center text-slate-500`}>กำลังโหลด…</p></>;

  return (
    <div className="gt-fin pb-10 text-black">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* breadcrumb + title */}
        <nav aria-label="breadcrumb" className={`${F.ui} flex flex-wrap items-center gap-1.5 text-sm text-slate-600`}>
          <Link href="/organizer" className="hover:underline">ผู้จัดการแข่งขัน</Link><span aria-hidden>›</span>
          <Link href={`/organizer/${id}`} className="max-w-[45vw] truncate hover:underline">{data.event.title}</Link><span aria-hidden>/</span>
          <span className="font-medium text-[#0b4fb3]">การเงิน</span>
        </nav>
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="border-l-[5px] border-[#d4a634] pl-3">
            <h1 className={`${F.head} text-[26px] font-semibold leading-tight text-black sm:text-[32px]`}>สรุปรายรับ–ค่าใช้จ่าย</h1>
            <p className={`${F.body} mt-1 text-base text-slate-600`}>{data.event.title} • {thaiDate(data.event.event_date)}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <ExportMenu busy={exp.phase === "busy"} filtered={shown.length} total={rows.length} onPick={doExport} />
            <button type="button" onClick={() => setEditing("new")} className={`${F.ui} inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0b3d91] px-5 text-base font-medium text-white shadow-sm hover:bg-[#0a3278]`}>
              <span aria-hidden className="text-xl leading-none">＋</span> เพิ่มรายการ
            </button>
          </div>
        </header>
        <ErrorNote text={action.error} />
        <ExportStatus s={exp} onClose={() => setExp({ phase: "idle" })} />

        {/* 4 summary cards */}
        <section aria-label="สรุปยอด" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <SumCard icon="coins" tone="green" label="รายรับที่รับแล้ว" value={sum.incomeDone} sub={`รอรับ ${baht(sum.incomePending)}`} />
          <SumCard icon="wallet" tone="plain" label="ค่าใช้จ่ายที่จ่ายแล้ว" value={sum.expenseDone} sub={`รอจ่าย ${baht(sum.expensePending)}`} />
          <SumCard icon="wallet" tone="navy" label="เงินคงเหลือปัจจุบัน" value={sum.balance} sub="รับแล้ว − จ่ายแล้ว" />
          <SumCard icon="scale" tone="plain" label="คงเหลือเมื่อรับ–จ่ายครบ" value={sum.projected} sub="รวมรายการรอรับและรอจ่าย" />
        </section>

        {/* categories side by side */}
        <div className="grid gap-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <section className={`${card} p-4`}>
            <PanelHead icon="coins" title="รายรับตามหมวด" total={sum.income} />
            <ul className="mt-3 space-y-1.5">
              {INCOME_CATS.map((c) => (
                <li key={c.id}><button type="button" onClick={() => pickCat(c.id)} aria-pressed={cat === c.id}
                  className={`${F.ui} flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-base ${cat === c.id ? "bg-[#fdf3dc] ring-1 ring-[#d4a634]" : "bg-[#f1f4f9] hover:bg-[#e8edf6]"}`}>
                  <span>{c.label}{sum.byCat[c.id].pending > 0 && <span className={`${F.body} block text-sm text-[#a15c00]`}>รอรับ {baht(sum.byCat[c.id].pending)}</span>}</span>
                  <span className="shrink-0 tabular-nums">{baht(sum.byCat[c.id].total)} บาท</span>
                </button></li>
              ))}
            </ul>
          </section>
          <section className={`${card} p-4`}>
            <PanelHead icon="wallet" title="ค่าใช้จ่ายตามหมวด" total={sum.expense} />
            <ExpenseCats sum={sum} cat={cat} onPick={pickCat} />
          </section>
        </div>

        {/* transactions */}
        <section ref={table} className={`${card} scroll-mt-4 p-3 sm:p-4`}>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <h2 className={`${F.head} flex shrink-0 items-center gap-2 whitespace-nowrap text-[22px] font-semibold text-[#0b2a5c]`}><Icon name="doc" /> รายการรับ–จ่าย</h2>
            <div role="tablist" aria-label="ประเภท" className={`${F.ui} flex overflow-hidden rounded-xl text-base xl:ml-3 xl:shrink-0 [&>button]:flex-1 xl:[&>button]:flex-none`}>
              {([["", `ทั้งหมด ${base.length}`], ["income", "รายรับ"], ["expense", "รายจ่าย"]] as const).map(([v, label]) => (
                <button key={v} type="button" role="tab" aria-selected={dir === v} onClick={() => filter(() => setDir(v))}
                  className={`min-h-11 whitespace-nowrap px-4 ${dir === v ? "bg-[#0b3d91] font-medium text-white" : "bg-white text-black hover:bg-[#f1f4f9]"} border-l border-[#c9d4e5] first:border-l-0`}>{label}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 xl:ml-auto xl:flex xl:min-w-0 xl:flex-1 xl:justify-end">
              <label className="relative col-span-2 xl:w-60 xl:min-w-0 xl:shrink">
                <span className="sr-only">ค้นหารายการ</span>
                <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"><Icon name="search" /></span>
                <input value={q} onChange={(e) => filter(() => setQ(e.target.value))} placeholder="ค้นหารายการ"
                  className={`${F.ui} min-h-11 w-full rounded-xl border border-[#c9d4e5] bg-white pl-10 pr-3 text-base text-black placeholder:text-slate-400`} />
              </label>
              <select aria-label="หมวดหมู่" value={cat} onChange={(e) => filter(() => setCat(e.target.value))} className={`${F.ui} min-h-11 min-w-0 rounded-xl border border-[#c9d4e5] bg-white px-3 text-base text-black xl:w-44`}>
                <option value="">หมวดหมู่</option>{ALL_CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <select aria-label="สถานะ" value={st} onChange={(e) => filter(() => setSt(e.target.value as typeof st))} className={`${F.ui} min-h-11 min-w-0 rounded-xl border border-[#c9d4e5] bg-white px-3 text-base text-black xl:w-40`}>
                <option value="">สถานะ</option><option value="done">รับแล้ว / จ่ายแล้ว</option><option value="pending">รอรับ / รอจ่าย</option>
              </select>
            </div>
          </div>
          {(q || cat || st) && <p className={`${F.body} mt-2 text-base text-slate-600`}>
            กรอง: {[cat && catLabel(cat), st && (st === "done" ? "รับแล้ว/จ่ายแล้ว" : "รอรับ/รอจ่าย"), q && `“${q}”`].filter(Boolean).join(" · ")}
            <button type="button" onClick={() => filter(() => { setQ(""); setCat(""); setSt(""); })} className={`${F.ui} ml-2 text-[#0b4fb3] underline`}>ล้างตัวกรอง</button>
          </p>}

          {/* desktop / tablet table */}
          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] border-separate border-spacing-0">
              <thead className={`${F.ui} text-left text-[15px] font-medium text-black`}>
                <tr className="bg-[#e7edf7]">
                  <th scope="col" className="rounded-l-lg px-3 py-2.5 font-medium">วันที่</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">รายการ</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">หมวด</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">จำนวนเงิน</th>
                  <th scope="col" className="px-3 py-2.5 text-center font-medium">สถานะ</th>
                  <th scope="col" className="rounded-r-lg px-3 py-2.5 text-center font-medium">จัดการ</th>
                </tr>
              </thead>
              <tbody className={`${F.body} text-base`}>
                {pageRows.map((r, i) => (
                  <tr key={r.key} className={i % 2 ? "bg-[#f5f7fb]" : "bg-white"}>
                    <td className="whitespace-nowrap px-3 py-2.5">{shortThaiDate(r.entry_date)}</td>
                    <td className="px-3 py-2.5"><span className="flex items-start gap-2">
                      {r.linked ? <span title="ดึงจากระบบ" className="mt-0.5 shrink-0 text-[#0b4fb3]"><Icon name="link" /></span> : <span className="w-4 shrink-0" />}
                      <span className="min-w-0"><span className="block">{r.title}</span>{r.party && <span className="block text-[15px] text-slate-600">{r.party}</span>}</span>
                    </span></td>
                    <td className="whitespace-nowrap px-3 py-2.5">{catShort(r.category)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right"><Amount r={r} /></td>
                    <td className="px-3 py-2.5 text-center"><StatusPill r={r} /></td>
                    <td className="px-3 py-2.5 text-center"><button type="button" onClick={() => setDetail(r.key)} className={`${F.ui} whitespace-nowrap text-[15px] text-[#0b4fb3] hover:underline`}>ดูรายละเอียด ›</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* mobile list */}
          <ul className="mt-3 divide-y divide-[#e3e8f0] md:hidden">
            {pageRows.map((r) => (
              <li key={r.key}>
                <button type="button" onClick={() => setDetail(r.key)} className="flex w-full items-start gap-3 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className={`${F.body} flex items-start gap-1.5 text-[17px] leading-snug text-black`}>
                      {r.linked && <span className="mt-1 shrink-0 text-[#0b4fb3]"><Icon name="link" /></span>}<span className="break-words">{r.title}</span>
                    </span>
                    <span className={`${F.body} mt-0.5 block text-[15px] text-slate-600`}>{shortThaiDate(r.entry_date)} · {catShort(r.category)}{r.party ? ` · ${r.party}` : ""}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block"><Amount r={r} /></span>
                    <span className="mt-1 inline-block"><StatusPill r={r} /></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!pageRows.length && <p className={`${F.body} py-10 text-center text-base text-slate-500`}>ไม่พบรายการตามตัวกรอง</p>}

          <div className="mt-3 flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className={`${F.body} text-base text-slate-600`}>{shown.length ? `แสดง ${(cur - 1) * PAGE + 1}–${Math.min(cur * PAGE, shown.length)} จาก ${shown.length} รายการ` : "0 รายการ"}</p>
            {pages > 1 && <Pager page={cur} pages={pages} onPage={setPage} />}
          </div>
        </section>
        <p className={`${F.body} text-sm text-slate-500`}>🔗 = ดึงจากระบบอัตโนมัติ (ค่าสมัคร เงินรางวัล ค่ากรรมการ) ไม่นับซ้ำ · สถานะ “รับแล้ว/จ่ายแล้ว” เปลี่ยนเมื่อผู้จัดบันทึกเท่านั้น</p>
      </div>

      {open && <Detail r={open} busy={action.busy} onClose={() => setDetail(null)} onEdit={() => { setEditing(open); setDetail(null); }}
        onDelete={() => remove(open)} onToggle={() => quickStatus(open)} onSlip={() => openSlip(open.slip)} />}

      {editing && <EntryForm tournament={id} row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(e, isNew) => {
        setData((d) => d && { ...d, entries: isNew ? [...d.entries, e] : d.entries.map((x) => (x.id === e.id ? e : x)) });
        setEditing(null);
      }} />}

    </div>
  );
}

function toRows(d: Data): Row[] {
  const manual = d.entries.map((e) => ({ ...e, key: e.id!, linked: false, qty: num(e.qty), unit_price: num(e.unit_price), amount: Number(e.amount) }));
  const linked = d.linked.map((e) => ({ ...e, linked: true, entry_date: d.event.event_date, qty: num(e.qty), unit_price: num(e.unit_price), amount: Number(e.amount) }));
  return [...linked, ...manual] as Row[];
}

/** Same filter the table uses (tab, category, status, search); applied before paging. */
function filterRows(rows: Row[], f: { dir?: "" | "income" | "expense"; cat?: string; st?: "" | "done" | "pending"; q?: string }) {
  const needle = (f.q ?? "").trim().toLowerCase();
  return rows.filter((r) => (!f.dir || r.direction === f.dir) && (!f.cat || r.category === f.cat) && (!f.st || r.status === f.st)
    && (!needle || `${r.title} ${r.party ?? ""} ${r.note ?? ""} ${catLabel(r.category)}`.toLowerCase().includes(needle)));
}

function payloadOf(r: Partial<Row> & { slip_path?: string | null }) {
  return {
    category: r.category, title: r.title, qty: r.qty ?? "", unit_price: r.unit_price ?? "", amount: r.amount ?? "",
    party: r.party ?? "", status: r.status, entry_date: r.entry_date ?? "", paid_on: r.paid_on ?? "", note: r.note ?? "",
    slip_path: r.slip_path !== undefined ? r.slip_path ?? "" : r.slip?.path ?? "",
  };
}

function Amount({ r }: { r: Row }) {
  return <span className={`${F.head} text-lg font-medium tabular-nums ${r.direction === "income" ? "text-[#178a3e]" : "text-black"}`}>{r.direction === "income" ? "+" : "−"}{baht(r.amount)}</span>;
}

function StatusPill({ r }: { r: Row }) {
  const done = r.status === "done";
  return <span className={`${F.ui} inline-block whitespace-nowrap rounded-full px-3 py-0.5 text-[15px] font-medium ${done ? "bg-[#d8f0de] text-[#146c33]" : "bg-[#fde9b8] text-[#7a4a00]"}`}>{statusLabel(r.direction, r.status)}</span>;
}

function SumCard({ icon, tone, label, value, sub }: { icon: IconName; tone: "green" | "plain" | "navy"; label: string; value: number; sub: string }) {
  const navy = tone === "navy";
  return (
    <div className={`flex items-center gap-3 rounded-2xl p-4 shadow-[0_1px_3px_rgba(11,42,92,0.1)] ${navy ? "bg-[#0b3d91] text-white" : `border border-[#dbe3ef] bg-white ${tone === "green" ? "border-l-4 border-l-[#1f9d4c]" : ""}`}`}>
      <span aria-hidden className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl ${navy ? "border-r border-white/30 pr-1 text-white" : tone === "green" ? "bg-[#e3f4e8] text-[#178a3e]" : "bg-[#eef1f6] text-[#334155]"}`}><Icon name={icon} size={30} /></span>
      <div className="min-w-0">
        <p className={`${F.ui} text-[15px] font-medium ${navy ? "text-white" : "text-black"}`}>{label}</p>
        <p className={`${F.head} mt-0.5 break-words text-[26px] font-semibold leading-tight tabular-nums sm:text-[28px] ${navy ? "text-[#f5c84c]" : tone === "green" ? "text-[#178a3e]" : "text-black"}`}>
          {value < 0 ? "−" : ""}{baht(Math.abs(value))} บาท
        </p>
        <p className={`${F.body} mt-0.5 text-[15px] ${navy ? "text-white/90" : "text-slate-600"}`}>{sub}</p>
      </div>
    </div>
  );
}

function PanelHead({ icon, title, total }: { icon: IconName; title: string; total: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className={`${F.head} flex items-center gap-2 text-[20px] font-semibold text-[#0b2a5c]`}><span className="text-[#0b3d91]"><Icon name={icon} /></span>{title}</h2>
      <p className={`${F.ui} text-base`}>รวม <b className={`${F.head} text-[24px] font-semibold tabular-nums text-[#0b2a5c]`}>{baht(total)}</b> บาท</p>
    </div>
  );
}

function ExpenseCats({ sum, cat, onPick }: { sum: Sum; cat: string; onPick: (c: string) => void }) {
  const used = EXPENSE_CATS.filter((c) => sum.byCat[c.id].total > 0).sort((a, b) => sum.byCat[b.id].total - sum.byCat[a.id].total);
  const empty = EXPENSE_CATS.filter((c) => sum.byCat[c.id].total <= 0);
  const max = Math.max(1, ...used.map((c) => sum.byCat[c.id].total));
  return (
    <>
      <ul className="mt-3 space-y-2">
        {used.map((c) => { const b = sum.byCat[c.id]; return (
          <li key={c.id}><button type="button" onClick={() => onPick(c.id)} aria-pressed={cat === c.id}
            className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 text-left sm:grid-cols-[10rem_minmax(0,1fr)_auto] ${cat === c.id ? "bg-[#fdf3dc] ring-1 ring-[#d4a634]" : "hover:bg-[#f1f4f9]"}`}>
            <span className={`${F.ui} text-base`}>{c.label}</span>
            <span className={`${F.ui} text-right text-base tabular-nums sm:order-3`}>{baht(b.total)} บาท</span>
            <span className="col-span-2 h-2.5 overflow-hidden rounded-full bg-[#dfe5ef] sm:order-2 sm:col-span-1" aria-hidden>
              <span className="block h-full rounded-full bg-gradient-to-r from-[#0b3d91] to-[#2f74e0]" style={{ width: `${Math.max(4, (b.total / max) * 100)}%` }} />
            </span>
            {b.pending > 0 && <span className={`${F.body} col-span-2 text-sm text-[#a15c00] sm:order-4 sm:col-span-3`}>รอจ่าย {baht(b.pending)} บาท{b.done > 0 ? ` · จ่ายแล้ว ${baht(b.done)}` : ""}</span>}
          </button></li>
        ); })}
        {!used.length && <li className={`${F.body} py-2 text-base text-slate-500`}>ยังไม่มีค่าใช้จ่าย</li>}
      </ul>
      {empty.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
        {empty.map((c) => <button key={c.id} type="button" onClick={() => onPick(c.id)} className={`${F.ui} rounded-lg border border-[#dbe3ef] bg-[#f6f8fb] px-3 py-1.5 text-[15px] hover:bg-[#eef2f8]`}>{catShort(c.id)} <span className="ml-1 tabular-nums">0 บาท</span></button>)}
      </div>}
    </>
  );
}

type ExportKind = "pdf" | "png" | "xlsx";
type ExportState = { phase: "idle" } | { phase: "busy"; message: string } | { phase: "ok"; message: string } | { phase: "error"; message: string; retry: () => void };
const KIND_LABEL: Record<ExportKind, string> = { pdf: "PDF", png: "PNG", xlsx: "Excel" };

function ExportStatus({ s, onClose }: { s: ExportState; onClose: () => void }) {
  if (s.phase === "idle") return null;
  const tone = s.phase === "error" ? "border-[#e5a29b] bg-[#fdecea] text-[#8a1c12]" : s.phase === "ok" ? "border-[#9fd5b0] bg-[#e8f6ec] text-[#14532d]" : "border-[#bcd0ee] bg-[#eef4fd] text-[#0b2a5c]";
  return (
    <div role={s.phase === "error" ? "alert" : "status"} aria-live="polite" className={`${F.body} flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-base ${tone}`}>
      {s.phase === "busy" && <span aria-hidden className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      <span className="min-w-0 flex-1 break-words">{s.phase === "ok" ? "✓ " : s.phase === "error" ? "⚠ " : ""}{s.message}</span>
      {s.phase === "error" && <button type="button" onClick={s.retry} className={`${F.ui} min-h-11 rounded-lg bg-[#0b3d91] px-4 font-medium text-white`}>ลองใหม่</button>}
      {s.phase !== "busy" && <button type="button" onClick={onClose} aria-label="ปิดข้อความ" className="grid h-11 w-11 place-items-center rounded-lg text-lg">✕</button>}
    </div>
  );
}

function ExportMenu({ busy, filtered, total, onPick }: { busy: boolean; filtered: number; total: number; onPick: (k: ExportKind, all: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const kinds: [ExportKind, string][] = [["pdf", "รายงาน A4 หลายหน้า"], ["png", "รูปภาพ (หลายหน้า = ZIP)"], ["xlsx", "ตารางคำนวณต่อได้"]];
  const group = (all: boolean, title: string, n: number) => (
    <div className="py-1" role="group" aria-label={title}>
      <p className={`${F.ui} px-4 pb-1 pt-2 text-[15px] font-medium text-[#0b2a5c]`}>{title} <span className="font-normal text-slate-600">· {n} รายการ</span></p>
      {kinds.map(([k, hint]) => (
        <button key={k} type="button" role="menuitem" data-export={`${k}-${all ? "all" : "filtered"}`} onClick={() => { setOpen(false); onPick(k, all); }}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-[#f1f5fc] focus:bg-[#f1f5fc]">
          <span className={`${F.ui} text-base font-medium text-black`}>{KIND_LABEL[k]}</span><span className={`${F.body} text-[15px] text-slate-600`}>{hint}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen((v) => !v)}
        className={`${F.ui} inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0b3d91] bg-white px-5 text-base font-medium text-[#0b3d91] hover:bg-[#f1f5fc] disabled:cursor-wait disabled:opacity-70`}>
        <Icon name="download" /> {busy ? "กำลังสร้างไฟล์…" : "ส่งออก"} {!busy && <span aria-hidden className="text-sm">▾</span>}
      </button>
      {open && <div role="menu" className="absolute left-0 z-[60] mt-2 w-[min(20rem,calc(100vw-1.5rem))] divide-y divide-[#e3e8f0] overflow-hidden rounded-xl border border-[#dbe3ef] bg-white shadow-lg sm:left-auto sm:right-0">
        {group(false, "ตามแท็บและตัวกรองปัจจุบัน", filtered)}
        {group(true, "ส่งออกทั้งหมด (ไม่ใช้ตัวกรอง)", total)}
      </div>}
    </div>
  );
}

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  const btn = `${F.ui} grid h-11 min-w-11 place-items-center rounded-lg border border-[#c9d4e5] px-2 text-base`;
  return (
    <nav aria-label="แบ่งหน้า" className="flex items-center gap-1.5">
      <button type="button" aria-label="หน้าก่อน" disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${btn} bg-white disabled:opacity-40`}>‹</button>
      {nums.map((n, i) => <span key={n} className="flex items-center gap-1.5">
        {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-slate-500">…</span>}
        <button type="button" aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)} className={`${btn} ${n === page ? "border-[#0b3d91] bg-[#0b3d91] text-white" : "bg-white text-black"}`}>{n}</button>
      </span>)}
      <button type="button" aria-label="หน้าถัดไป" disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${btn} bg-white disabled:opacity-40`}>›</button>
    </nav>
  );
}

function Detail({ r, busy, onClose, onEdit, onDelete, onToggle, onSlip }: { r: Row; busy: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void; onToggle: () => void; onSlip: () => void }) {
  const done = r.status === "done";
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [onClose]);
  const rowsInfo: [string, string][] = [
    ["วันที่", thaiDate(r.entry_date) || "—"],
    ["ประเภท", r.direction === "income" ? "รายรับ" : "รายจ่าย"],
    ["หมวดหมู่", catLabel(r.category)],
    ...(r.qty != null && r.unit_price != null ? [["จำนวน × ราคาต่อหน่วย", `${baht(r.qty)} × ${baht(r.unit_price)} บาท`] as [string, string]] : r.linked ? [] : [["ยอด", "ยอดเหมารวม"] as [string, string]]),
    [r.direction === "income" ? "ผู้จ่ายเงิน" : "ผู้รับเงิน", r.party || "—"],
    ["วันที่ชำระ", done && r.paid_on ? thaiDate(r.paid_on) : "—"],
    ["หมายเหตุ", r.note || "—"],
    ["ที่มา", r.linked ? "ดึงจากระบบอัตโนมัติ" : "บันทึกโดยผู้จัด"],
  ];
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="รายละเอียดรายการ" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 text-black shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`${F.ui} text-sm text-slate-600`}>{r.linked ? "🔗 " : ""}{catLabel(r.category)}</p>
            <h2 className={`${F.head} text-[22px] font-semibold leading-snug`}>{r.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="ปิด" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-xl hover:bg-slate-100">✕</button>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-[#0b3d91] px-4 py-3 text-white">
          <StatusPill r={r} />
          <span className={`${F.head} text-[28px] font-semibold tabular-nums ${r.direction === "income" ? "text-[#f5c84c]" : "text-white"}`}>{r.direction === "income" ? "+" : "−"}{baht(r.amount)} <span className="text-base">บาท</span></span>
        </div>
        <dl className={`${F.body} mt-3 divide-y divide-[#e3e8f0] text-base`}>
          {rowsInfo.map(([k, v]) => <div key={k} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2"><dt className="text-slate-600">{k}</dt><dd className="break-words">{v}</dd></div>)}
        </dl>
        <div className={`${F.ui} mt-4 grid gap-2 sm:grid-cols-2`}>
          {r.slip && <button type="button" onClick={onSlip} className="min-h-12 rounded-xl border border-[#c9d4e5] px-3 text-base sm:col-span-2">📎 ดูสลิป / ใบเสร็จ</button>}
          {r.linked
            ? r.link && <Link href={r.link} className="grid min-h-12 place-items-center rounded-xl bg-[#0b3d91] px-3 text-base font-medium text-white sm:col-span-2">แก้ไข / เปลี่ยนสถานะที่หน้าต้นทาง ↗</Link>
            : <>
              <button type="button" disabled={busy} onClick={onToggle} className="min-h-12 rounded-xl border-2 border-[#d4a634] bg-[#fdf6e3] px-3 text-base font-medium disabled:opacity-50">{done ? "เปลี่ยนเป็นรอชำระ" : r.direction === "income" ? "✓ บันทึกว่ารับแล้ว" : "✓ บันทึกว่าจ่ายแล้ว"}</button>
              <button type="button" onClick={onEdit} className="min-h-12 rounded-xl bg-[#0b3d91] px-3 text-base font-medium text-white">แก้ไข</button>
              <button type="button" disabled={busy} onClick={onDelete} className="min-h-12 rounded-xl border border-[#c2410c] px-3 text-base text-[#b42318] disabled:opacity-50 sm:col-span-2">ลบรายการ</button>
            </>}
        </div>
      </div>
    </div>
  );
}

type IconName = "coins" | "wallet" | "scale" | "doc" | "link" | "search" | "download";
function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "coins": return <svg {...p}><ellipse cx="9" cy="6" rx="6" ry="2.5" /><path d="M3 6v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V6" /><path d="M3 10v4c0 1.4 2.7 2.5 6 2.5" /><ellipse cx="15.5" cy="14" rx="5.5" ry="2.3" /><path d="M10 14v4c0 1.3 2.5 2.3 5.5 2.3s5.5-1 5.5-2.3v-4" /></svg>;
    case "wallet": return <svg {...p}><path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-3" /><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v2.5" /><path d="M4 7.5h15a1 1 0 0 1 1 1V12" /><rect x="14" y="11" width="7" height="5" rx="1.2" /><circle cx="17" cy="13.5" r=".6" fill="currentColor" /></svg>;
    case "scale": return <svg {...p}><path d="M12 4v16M8 20h8M5 7h14" /><path d="m5 7-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z" /><circle cx="12" cy="4" r="1" /></svg>;
    case "doc": return <svg {...p}><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></svg>;
    case "link": return <svg {...p} width={18} height={18}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>;
    case "search": return <svg {...p} width={18} height={18}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>;
    case "download": return <svg {...p}><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 19h16" /></svg>;
  }
}
