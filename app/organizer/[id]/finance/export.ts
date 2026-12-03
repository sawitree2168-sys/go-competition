"use client";

import { ALL_CATS, INCOME_CATS, baht, catLabel, shortThaiDate, statusLabel, summarize } from "@/lib/finance.mjs";
import { thaiDate } from "@/lib/division-display";
import type { EventInfo, Row } from "./types";

/**
 * ส่งออกรายงานสรุปรายรับ–ค่าใช้จ่าย
 * - ใช้ทุกรายการตามขอบเขตที่เลือก (ก่อนแบ่งหน้าในตาราง) ไม่ใช่เฉพาะ 10 แถวบนจอ
 * - PDF / PNG: จัดหน้า A4 ทีละหน้าจาก DOM ที่วัดความสูงจริง ไม่ตัดแถวข้ามหน้า
 *   หัวรายงาน + หัวตารางซ้ำทุกหน้า และเลขหน้า แล้วถ่ายภาพทีละหน้า
 *   (ไม่สร้างภาพยาวผืนเดียว ซึ่งเกินขนาด canvas ของมือถือ ทำให้ได้แค่หน้าแรกหรือดาวน์โหลดไม่ขึ้น)
 * - PNG หลายหน้า → รวมเป็น ZIP
 */

export type Scope = { rows: Row[]; label: string; all: boolean };
export type ExportResult = { file: string; rows: number; pages?: number };

const W = 794, H = 1123, PAD = 40; // A4 @ 96 dpi
const NAVY = "#0b2a5c", BLUE = "#0b3d91", GOLD = "#c9982a";
const FONT_BODY = "Sarabun, Prompt, sans-serif", FONT_UI = "Prompt, sans-serif", FONT_HEAD = "Kanit, Prompt, sans-serif";
const INCOME_IDS = INCOME_CATS.map((c: { id: string }) => c.id);

export const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/\s+/g, " ").trim().slice(0, 120);

function download(blob: Blob, name: string) {
  if (!blob.size) throw new Error("ไฟล์ว่าง สร้างไม่สำเร็จ");
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href; a.download = name; a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 120_000);
}

async function fontsReady() {
  const want = ["400 16px Sarabun", "600 16px Sarabun", "500 16px Kanit", "600 16px Kanit", "400 16px Prompt", "500 16px Prompt"];
  await Promise.all(want.map((f) => document.fonts.load(f, "กขค 0123").catch(() => [])));
  await document.fonts.ready;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: Partial<CSSStyleDeclaration> = {}, text?: string) {
  const e = document.createElement(tag);
  Object.assign(e.style, style);
  if (text != null) e.textContent = text;
  return e;
}

const money = (n: number) => `${n < 0 ? "−" : ""}${baht(Math.abs(n))}`;

/** Lays the report out into A4 pages (measuring every row) inside `host`; returns the page elements. */
export function layoutPages(host: HTMLElement, event: EventInfo, scope: Scope) {
  const sum = summarize(scope.rows);
  const pages: HTMLElement[] = [];
  const printed = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
  const cell: Partial<CSSStyleDeclaration> = { padding: "6px 8px", borderBottom: "1px solid #e3e8f0", verticalAlign: "top", fontSize: "12.5px", lineHeight: "1.45" };
  const cols: { label: string; width?: string; align: "left" | "right" | "center" }[] = [
    { label: "วันที่", width: "72px", align: "left" }, { label: "รายการ", align: "left" }, { label: "หมวด", width: "118px", align: "left" },
    { label: "จำนวนเงิน (บาท)", width: "104px", align: "right" }, { label: "สถานะ", width: "66px", align: "center" },
  ];

  const newPage = () => {
    const page = el("div", { width: `${W}px`, height: `${H}px`, boxSizing: "border-box", padding: `${PAD}px ${PAD}px 28px`, background: "#fff", color: "#000",
      fontFamily: FONT_BODY, display: "flex", flexDirection: "column", overflow: "hidden" });
    page.dataset.page = String(pages.length + 1);
    const head = el("div", { borderBottom: `3px solid ${GOLD}`, paddingBottom: "8px", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "12px", flex: "0 0 auto" });
    const left = el("div");
    left.append(
      el("div", { fontFamily: FONT_HEAD, fontWeight: "600", fontSize: "22px", color: NAVY, lineHeight: "1.25" }, "สรุปรายรับ–ค่าใช้จ่าย"),
      el("div", { fontSize: "13px", marginTop: "2px" }, `${event.title} · ${thaiDate(event.event_date)}${event.venue ? ` · ${event.venue}` : ""}`),
    );
    const right = el("div", { textAlign: "right", fontFamily: FONT_UI, fontSize: "11.5px", color: "#334155", maxWidth: "300px" });
    right.append(el("div", { fontWeight: "500", color: NAVY }, scope.all ? "ทุกรายการของงาน" : "ตามตัวกรองที่เลือก"), el("div", {}, `${scope.label} · ${scope.rows.length} รายการ`));
    head.append(left, right);
    const body = el("div", { flex: "1 1 auto", minHeight: "0", paddingTop: "12px", overflow: "hidden" });
    const foot = el("div", { flex: "0 0 auto", display: "flex", justifyContent: "space-between", fontFamily: FONT_UI, fontSize: "10.5px", color: "#64748b", borderTop: "1px solid #e3e8f0", paddingTop: "6px", marginTop: "6px" });
    const num = el("span", { fontWeight: "500", color: "#0f172a" });
    num.dataset.pageNo = "1";
    foot.append(el("span", {}, `พิมพ์เมื่อ ${printed} · GO TOURNAMENT${event.test ? " · โหมดทดสอบ" : ""}`), num);
    page.append(head, body, foot);
    host.appendChild(page);
    pages.push(page);
    return body;
  };
  const fits = (body: HTMLElement) => body.scrollHeight <= body.clientHeight + 0.5;

  const newTable = (body: HTMLElement) => {
    const table = el("table", { width: "100%", borderCollapse: "collapse", tableLayout: "fixed" });
    const colgroup = el("colgroup");
    for (const c of cols) { const col = el("col"); if (c.width) col.style.width = c.width; colgroup.append(col); }
    const tr = el("tr");
    for (const c of cols) tr.append(el("th", { ...cell, fontFamily: FONT_UI, fontWeight: "500", fontSize: "12px", background: "#e7edf7", textAlign: c.align, borderBottom: "0" }, c.label));
    const thead = el("thead"); thead.append(tr);
    const tbody = el("tbody");
    table.append(colgroup, thead, tbody);
    body.append(table);
    return tbody;
  };

  // ---- page 1: summary cards + categories
  let body = newPage();
  const cards = el("div", { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" });
  for (const [label, value, sub, navy] of [
    ["รายรับที่รับแล้ว", sum.incomeDone, `รอรับ ${baht(sum.incomePending)} · รวม ${baht(sum.income)}`, false],
    ["ค่าใช้จ่ายที่จ่ายแล้ว", sum.expenseDone, `รอจ่าย ${baht(sum.expensePending)} · รวม ${baht(sum.expense)}`, false],
    ["เงินคงเหลือปัจจุบัน", sum.balance, "รับแล้ว − จ่ายแล้ว", true],
    ["คงเหลือเมื่อรับ–จ่ายครบ", sum.projected, "รวมรายการรอรับและรอจ่าย", false],
  ] as [string, number, string, boolean][]) {
    const c = el("div", { background: navy ? BLUE : "#fff", color: navy ? "#fff" : "#000", border: navy ? "0" : "1px solid #dbe3ef", borderTop: `4px solid ${GOLD}`, borderRadius: "10px", padding: "8px 10px" });
    c.append(el("div", { fontFamily: FONT_UI, fontSize: "11px", fontWeight: "500" }, label),
      el("div", { fontFamily: FONT_HEAD, fontWeight: "600", fontSize: "19px", color: navy ? "#f5c84c" : "#000", lineHeight: "1.3" }, `${money(value)} บาท`),
      el("div", { fontSize: "10.5px", color: navy ? "#dbe4f5" : "#475569" }, sub));
    cards.append(c);
  }
  body.append(cards);
  const catWrap = el("div", { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "10px" });
  for (const dir of ["income", "expense"] as const) {
    const box = el("div", { border: "1px solid #dbe3ef", borderRadius: "10px", padding: "8px 10px" });
    const h = el("div", { fontFamily: FONT_HEAD, fontWeight: "600", fontSize: "14px", color: NAVY, display: "flex", justifyContent: "space-between", marginBottom: "2px" });
    h.append(el("span", {}, dir === "income" ? "รายรับตามหมวด" : "ค่าใช้จ่ายตามหมวด"), el("span", {}, `${baht(dir === "income" ? sum.income : sum.expense)} บาท`));
    box.append(h);
    for (const c of ALL_CATS.filter((x: { id: string }) => INCOME_IDS.includes(x.id) === (dir === "income"))) {
      const b = sum.byCat[c.id];
      const line = el("div", { display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "11.5px", padding: "2px 0", borderBottom: "1px dashed #e3e8f0" });
      line.append(el("span", {}, `${c.label}${b.pending > 0 ? ` (${dir === "income" ? "รอรับ" : "รอจ่าย"} ${baht(b.pending)})` : ""}`), el("span", { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }, baht(b.total)));
      box.append(line);
    }
    catWrap.append(box);
  }
  body.append(catWrap);
  body.append(el("div", { fontFamily: FONT_HEAD, fontWeight: "600", fontSize: "15px", color: NAVY, margin: "12px 0 4px", borderLeft: `4px solid ${GOLD}`, paddingLeft: "8px" }, "รายการรับ–จ่าย"));

  // ---- rows: a row that would overflow moves whole to the next page (with the table header repeated)
  let tbody = newTable(body);
  scope.rows.forEach((r, i) => {
    const tr = el("tr", { background: i % 2 ? "#f5f7fb" : "#fff" });
    tr.dataset.row = String(i + 1);
    const title = el("td", { ...cell, overflowWrap: "anywhere" });
    title.append(el("div", {}, `${r.linked ? "🔗 " : ""}${r.title}`));
    const sub = [r.qty != null && r.unit_price != null ? `${baht(r.qty)} × ${baht(r.unit_price)}` : "", r.party ?? ""].filter(Boolean).join(" · ");
    if (sub) title.append(el("div", { fontSize: "11px", color: "#475569" }, sub));
    tr.append(
      el("td", { ...cell, whiteSpace: "nowrap" }, shortThaiDate(r.entry_date)),
      title,
      el("td", { ...cell, overflowWrap: "anywhere" }, catLabel(r.category)),
      el("td", { ...cell, textAlign: "right", fontFamily: FONT_HEAD, fontWeight: "500", whiteSpace: "nowrap", color: r.direction === "income" ? "#146c33" : "#000", fontVariantNumeric: "tabular-nums" },
        `${r.direction === "income" ? "+" : "−"}${baht(r.amount)}`),
      el("td", { ...cell, textAlign: "center", fontFamily: FONT_UI, fontWeight: "500", whiteSpace: "nowrap", color: r.status === "done" ? "#146c33" : "#7a4a00" }, statusLabel(r.direction, r.status)),
    );
    tbody.append(tr);
    if (!fits(body) && tbody.children.length > 1) {
      tr.remove();
      body = newPage();
      tbody = newTable(body);
      tbody.append(tr);
    }
  });
  if (!scope.rows.length) {
    const tr = el("tr"); const td = el("td", { ...cell, color: "#64748b", textAlign: "center" }, "ไม่มีรายการตามขอบเขตที่เลือก");
    td.colSpan = cols.length; tr.append(td); tbody.append(tr);
  }

  // ---- totals (moves to a new page if it would not fit)
  const totals = el("div", { marginTop: "10px", marginLeft: "auto", width: "340px", border: `1px solid ${NAVY}`, borderRadius: "10px", overflow: "hidden", fontFamily: FONT_UI, fontSize: "12.5px" });
  for (const [k, v, strong] of [
    ["รายรับรวม", sum.income, false], ["ค่าใช้จ่ายรวม", -sum.expense, false], ["สุทธิ (รายรับ − ค่าใช้จ่าย)", sum.projected, true],
    ["ค้างรับ", sum.incomePending, false], ["ค้างจ่าย", sum.expensePending, false],
  ] as [string, number, boolean][]) {
    const line = el("div", { display: "flex", justifyContent: "space-between", padding: "5px 10px", background: strong ? NAVY : "#fff", color: strong ? "#fff" : "#000", borderBottom: "1px solid #e3e8f0" });
    line.append(el("span", {}, k), el("span", { fontFamily: FONT_HEAD, fontWeight: "600", color: strong ? "#f5c84c" : "#000" }, `${money(v)} บาท`));
    totals.append(line);
  }
  totals.dataset.totals = "1";
  body.append(totals);
  if (!fits(body)) { totals.remove(); body = newPage(); body.append(totals); }

  pages.forEach((p, i) => { p.querySelector<HTMLElement>("[data-page-no]")!.textContent = `หน้า ${i + 1} / ${pages.length}`; });
  return pages;
}

async function renderPages(event: EventInfo, scope: Scope) {
  await fontsReady();
  const host = el("div", { position: "fixed", left: "-12000px", top: "0", width: `${W}px`, pointerEvents: "none" });
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);
  try {
    const pages = layoutPages(host, event, scope);
    // Test hook: lets the automated export check inspect the laid-out pages (no effect otherwise).
    (window as unknown as { __gtExportProbe?: (p: HTMLElement[]) => void }).__gtExportProbe?.(pages);
    const { toCanvas } = await import("html-to-image");
    const canvases: HTMLCanvasElement[] = [];
    // One A4 page at a time keeps each canvas small enough for phones.
    for (const p of pages) canvases.push(await toCanvas(p, { width: W, height: H, pixelRatio: 2, backgroundColor: "#ffffff" }));
    if (!canvases.length || canvases.some((c) => !c.width || !c.height)) throw new Error("สร้างภาพหน้ารายงานไม่สำเร็จ");
    return canvases;
  } finally {
    host.remove();
  }
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("สร้างภาพไม่สำเร็จ (หน่วยความจำของเครื่องไม่พอ)"))), type, q));

export async function exportPdf(event: EventInfo, scope: Scope, base: string): Promise<ExportResult> {
  const canvases = await renderPages(event, scope);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  canvases.forEach((c, i) => {
    if (i) pdf.addPage();
    pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297, undefined, "FAST");
  });
  const file = `${safeName(base)}.pdf`;
  download(pdf.output("blob"), file);
  return { file, rows: scope.rows.length, pages: canvases.length };
}

export async function exportPng(event: EventInfo, scope: Scope, base: string): Promise<ExportResult> {
  const canvases = await renderPages(event, scope);
  if (canvases.length === 1) {
    const file = `${safeName(base)}.png`;
    download(await toBlob(canvases[0], "image/png"), file);
    return { file, rows: scope.rows.length, pages: 1 };
  }
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (let i = 0; i < canvases.length; i++) zip.file(`${safeName(base)}-หน้า-${String(i + 1).padStart(2, "0")}.png`, await toBlob(canvases[i], "image/png"));
  const file = `${safeName(base)}-PNG-${canvases.length}หน้า.zip`;
  download(await zip.generateAsync({ type: "blob" }), file);
  return { file, rows: scope.rows.length, pages: canvases.length };
}

export async function exportExcel(event: EventInfo, scope: Scope, base: string): Promise<ExportResult> {
  const ExcelJS = (await import("exceljs")).default;
  const sum = summarize(scope.rows);
  const wb = new ExcelJS.Workbook();
  wb.creator = "GO TOURNAMENT";
  const NAVY_X = "FF0B2A5C";
  const head = (ws: import("exceljs").Worksheet, row: number) => {
    ws.getRow(row).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY_X } }; });
  };
  const fmt = "#,##0.00";
  const toDate = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null);

  // ---- รายการ (first sheet: every row in scope, numbers as numbers)
  const ws = wb.addWorksheet("รายการ");
  ws.columns = [
    { header: "ลำดับ", key: "no", width: 7 }, { header: "วันที่", key: "date", width: 12 }, { header: "ประเภท", key: "dir", width: 9 },
    { header: "หมวด", key: "cat", width: 24 }, { header: "รายการ", key: "title", width: 42 }, { header: "จำนวน", key: "qty", width: 9 },
    { header: "ราคาต่อหน่วย", key: "unit", width: 13 }, { header: "จำนวนเงิน", key: "amount", width: 14 }, { header: "จำนวนเงิน (+รับ / −จ่าย)", key: "signed", width: 21 },
    { header: "สถานะ", key: "status", width: 10 }, { header: "ผู้รับ/ผู้จ่ายเงิน", key: "party", width: 28 }, { header: "วันที่ชำระ", key: "paid", width: 12 },
    { header: "หมายเหตุ", key: "note", width: 32 }, { header: "ที่มา", key: "src", width: 11 },
  ];
  head(ws, 1);
  scope.rows.forEach((r, i) => ws.addRow({
    no: i + 1, date: toDate(r.entry_date), dir: r.direction === "income" ? "รายรับ" : "รายจ่าย", cat: catLabel(r.category), title: r.title,
    qty: r.qty ?? null, unit: r.unit_price ?? null, amount: Number(r.amount), signed: r.direction === "income" ? Number(r.amount) : -Number(r.amount),
    status: statusLabel(r.direction, r.status), party: r.party ?? "", paid: toDate(r.paid_on), note: r.note ?? "", src: r.linked ? "จากระบบ" : "บันทึกเอง",
  }));
  const last = scope.rows.length + 1;
  if (scope.rows.length) {
    const total = ws.addRow({ title: "รวมสุทธิ", signed: { formula: `SUM(I2:I${last})`, result: sum.projected } });
    total.font = { bold: true };
  }
  ws.getColumn("date").numFmt = "d/m/yyyy"; ws.getColumn("paid").numFmt = "d/m/yyyy";
  for (const k of ["unit", "amount", "signed"]) ws.getColumn(k).numFmt = fmt;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: `N${last}` };

  // ---- สรุป
  const s = wb.addWorksheet("สรุป");
  s.columns = [{ width: 38 }, { width: 18 }, { width: 18 }, { width: 18 }];
  s.addRow(["สรุปรายรับ–ค่าใช้จ่าย"]).font = { bold: true, size: 16, color: { argb: NAVY_X } };
  s.addRow([event.title]);
  s.addRow([`วันที่แข่งขัน ${thaiDate(event.event_date)}`]);
  s.addRow([`ขอบเขต: ${scope.all ? "ทุกรายการของงาน" : "ตามตัวกรอง"} · ${scope.label} · ${scope.rows.length} รายการ`]);
  s.addRow([]);
  const h1 = s.addRow(["รายการ", "ยอดรวม", "รับแล้ว / จ่ายแล้ว", "รอรับ / รอจ่าย"]); head(s, h1.number);
  s.addRow(["รายรับรวม", sum.income, sum.incomeDone, sum.incomePending]);
  s.addRow(["ค่าใช้จ่ายรวม", sum.expense, sum.expenseDone, sum.expensePending]);
  s.addRow(["เงินคงเหลือปัจจุบัน (รับแล้ว − จ่ายแล้ว)", sum.balance]);
  s.addRow(["คงเหลือเมื่อรับ–จ่ายครบ", sum.projected]);
  s.addRow([]);
  const h2 = s.addRow(["หมวดหมู่", "ยอดรวม", "รับแล้ว / จ่ายแล้ว", "รอรับ / รอจ่าย"]); head(s, h2.number);
  for (const c of ALL_CATS) { const b = sum.byCat[c.id]; s.addRow([`${INCOME_IDS.includes(c.id) ? "รายรับ" : "รายจ่าย"} · ${c.label}`, b.total, b.done, b.pending]); }
  s.eachRow((r, i) => { if (i > h1.number) [2, 3, 4].forEach((k) => { r.getCell(k).numFmt = fmt; }); });

  const buf = await wb.xlsx.writeBuffer();
  const file = `${safeName(base)}.xlsx`;
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), file);
  return { file, rows: scope.rows.length };
}
