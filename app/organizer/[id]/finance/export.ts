"use client";

import { ALL_CATS, catLabel, statusLabel, type summarize } from "@/lib/finance.mjs";
import type { EventInfo, Row } from "./types";

const safeName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 120);
const WIDTH = 794; // A4 at 96 dpi
const PAGE_H = Math.round((WIDTH * 297) / 210);

function download(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = href; a.download = name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 60000);
}

async function draw(el: HTMLElement) {
  await document.fonts.ready;
  const { toCanvas } = await import("html-to-image");
  const height = el.scrollHeight;
  const canvas = await toCanvas(el, { width: WIDTH, height, pixelRatio: 2, backgroundColor: "#ffffff", style: { width: `${WIDTH}px`, height: `${height}px` } });
  return { canvas, height };
}

export async function exportPng(el: HTMLElement, name: string) {
  const { canvas } = await draw(el);
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG failed"))), "image/png"));
  download(blob, `${safeName(name)}.png`);
}

/** A4 portrait pages, broken between rows (data-break) so a line is never cut in half. */
export async function exportPdf(el: HTMLElement, name: string) {
  const top = el.getBoundingClientRect().top;
  const breaks = Array.from(el.querySelectorAll<HTMLElement>("[data-break]")).map((n) => Math.round(n.getBoundingClientRect().top - top)).sort((a, b) => a - b);
  const { canvas, height } = await draw(el);
  const scale = canvas.width / WIDTH;
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let start = 0, first = true;
  while (start < height - 2) {
    const limit = start + PAGE_H - 24;
    let end = height;
    if (limit < height) {
      const cut = breaks.filter((b) => b > start + 120 && b <= limit).pop();
      end = cut ?? limit;
    }
    const page = document.createElement("canvas");
    page.width = canvas.width; page.height = Math.ceil((end - start) * scale);
    const ctx = page.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, page.width, page.height);
    ctx.drawImage(canvas, 0, Math.floor(start * scale), canvas.width, page.height, 0, 0, page.width, page.height);
    if (!first) pdf.addPage();
    pdf.addImage(page.toDataURL("image/jpeg", 0.92), "JPEG", 0, first ? 0 : 6, 210, ((end - start) * 210) / WIDTH);
    first = false; start = end;
  }
  download(pdf.output("blob"), `${safeName(name)}.pdf`);
}

export async function exportExcel(name: string, event: EventInfo, rows: Row[], sum: ReturnType<typeof summarize>) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "GO TOURNAMENT";
  const NAVY = "FF0B2A5C", GOLD = "FFD4A634";
  const head = (ws: import("exceljs").Worksheet, row: number) => {
    ws.getRow(row).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });
  };
  const money = "#,##0.00";

  const s = wb.addWorksheet("สรุป");
  s.columns = [{ width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }];
  s.addRow(["สรุปรายรับ–ค่าใช้จ่าย"]).font = { bold: true, size: 16, color: { argb: NAVY } };
  s.addRow([event.title]); s.addRow([`วันที่แข่งขัน ${event.event_date ?? "-"}`]); s.addRow([]);
  s.addRow(["รายการ", "ยอดรวม", "รับแล้ว / จ่ายแล้ว", "รอรับ / รอจ่าย"]); head(s, 5);
  s.addRow(["รายรับรวม", sum.income, sum.incomeDone, sum.incomePending]);
  s.addRow(["ค่าใช้จ่ายรวม", sum.expense, sum.expenseDone, sum.expensePending]);
  s.addRow(["ยอดคงเหลือ (รับแล้ว − จ่ายแล้ว)", sum.balance]);
  s.addRow(["ยอดคงเหลือเมื่อรับ/จ่ายครบ", sum.projected]);
  s.addRow(["ยอดค้างจ่าย", sum.expensePending]);
  s.addRow(["ยอดค้างรับ", sum.incomePending]);
  s.addRow([]);
  const ch = s.addRow(["หมวดหมู่", "ยอดรวม", "รับแล้ว / จ่ายแล้ว", "รอรับ / รอจ่าย"]); head(s, ch.number);
  for (const c of ALL_CATS) { const b = sum.byCat[c.id]; s.addRow([`${c.id === "entry_fee" || c.id === "sponsor" || c.id === "other_income" ? "รายรับ" : "รายจ่าย"} · ${c.label}`, b.total, b.done, b.pending]); }
  s.eachRow((r, i) => { if (i > 5) [2, 3, 4].forEach((k) => { r.getCell(k).numFmt = money; }); });
  s.getCell("A8").font = { bold: true }; s.getCell("B8").font = { bold: true, color: { argb: GOLD } };

  const list = (title: string, items: Row[]) => {
    const ws = wb.addWorksheet(title);
    ws.columns = [{ header: "วันที่", width: 12 }, { header: "ประเภท", width: 9 }, { header: "หมวดหมู่", width: 24 }, { header: "ชื่อรายการ", width: 40 },
      { header: "จำนวน", width: 9 }, { header: "ราคาต่อหน่วย", width: 13 }, { header: "ยอดรวม", width: 14 }, { header: "ผู้รับ/ผู้จ่ายเงิน", width: 26 },
      { header: "สถานะ", width: 10 }, { header: "วันที่ชำระ", width: 12 }, { header: "หมายเหตุ", width: 30 }, { header: "ที่มา", width: 12 }];
    head(ws, 1);
    for (const r of items) ws.addRow([r.entry_date ?? "", r.direction === "income" ? "รายรับ" : "รายจ่าย", catLabel(r.category), r.title, r.qty ?? "", r.unit_price ?? "", r.amount,
      r.party ?? "", statusLabel(r.direction, r.status), r.paid_on ?? "", r.note ?? "", r.linked ? "จากระบบ" : "บันทึกเอง"]);
    const total = ws.addRow(["", "", "", "รวม", "", "", items.reduce((a, r) => a + r.amount, 0)]);
    total.font = { bold: true };
    ws.getColumn(6).numFmt = money; ws.getColumn(7).numFmt = money;
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  list("รายรับ", rows.filter((r) => r.direction === "income"));
  list("รายจ่าย", rows.filter((r) => r.direction === "expense"));
  list("ค้างชำระ", rows.filter((r) => r.status === "pending"));

  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${safeName(name)}.xlsx`);
}
