"use client";

import type { Ref } from "react";
import { thaiDate } from "@/lib/division-display";
import { EXPENSE_CATS, INCOME_CATS, baht, catLabel, statusLabel, type summarize } from "@/lib/finance.mjs";
import type { EventInfo, Row } from "./types";

const NAVY = "#0b2a5c", GOLD = "#c9982a";
const cell: React.CSSProperties = { padding: "5px 8px", borderBottom: "1px solid #e3e8f0", fontSize: 13, verticalAlign: "top" };
const num: React.CSSProperties = { ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };

/** A4-width (794 px) report drawn for the PDF and PNG exports. data-break marks safe page-break points. */
export default function FinanceReport({ ref, event, rows, sum }: { ref?: Ref<HTMLDivElement>; event: EventInfo; rows: Row[]; sum: ReturnType<typeof summarize> }) {
  const printed = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "long", timeStyle: "short" });
  const outstanding = rows.filter((r) => r.status === "pending");
  const section = (title: string, cats: { id: string; label: string }[], dir: "income" | "expense") => (
    <div data-break style={{ marginTop: 18 }}>
      <h2 style={{ fontFamily: "Kanit, Prompt, sans-serif", fontSize: 16, fontWeight: 700, color: NAVY, borderLeft: `5px solid ${GOLD}`, paddingLeft: 8, margin: "0 0 6px" }}>{title}</h2>
      {cats.map((c) => {
        const items = rows.filter((r) => r.category === c.id && r.direction === dir);
        const b = sum.byCat[c.id];
        return (
          <div key={c.id} data-break style={{ marginTop: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "#eef3fb" }}>
                <th style={{ ...cell, fontFamily: "Prompt, sans-serif", textAlign: "left", fontWeight: 500 }} colSpan={3}>{c.label}</th>
                <th style={{ ...num, fontFamily: "Kanit, Prompt, sans-serif", fontWeight: 600 }}>{baht(b.total)}</th>
              </tr></thead>
              <tbody>
                {items.length ? items.map((r) => <tr key={r.key} data-break>
                  <td style={cell}>{r.title}{r.party ? <div style={{ color: "#64748b", fontSize: 11 }}>{r.party}</div> : null}</td>
                  <td style={{ ...num, color: "#64748b" }}>{r.qty != null && r.unit_price != null ? `${baht(r.qty)} × ${baht(r.unit_price)}` : ""}</td>
                  <td style={{ ...cell, whiteSpace: "nowrap", color: r.status === "done" ? "#1b7a3a" : "#92400e", fontWeight: 700 }}>{statusLabel(r.direction, r.status)}</td>
                  <td style={num}>{baht(r.amount)}</td>
                </tr>) : <tr><td style={{ ...cell, color: "#94a3b8" }} colSpan={4}>— ไม่มีรายการ —</td></tr>}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );

  return (
    <div ref={ref} style={{ width: 794, background: "#fff", color: "#0f172a", padding: "36px 40px", fontFamily: "Sarabun, Prompt, sans-serif", boxSizing: "border-box" }}>
      <div data-break style={{ borderBottom: `3px solid ${GOLD}`, paddingBottom: 10 }}>
        <p style={{ margin: 0, fontSize: 12, letterSpacing: 2, color: GOLD, fontWeight: 700 }}>FINANCIAL SUMMARY</p>
        <h1 style={{ fontFamily: "Kanit, Prompt, sans-serif", margin: "4px 0 0", fontSize: 24, fontWeight: 700, color: NAVY }}>สรุปรายรับ–ค่าใช้จ่าย</h1>
        <p style={{ margin: "4px 0 0", fontSize: 14 }}>{event.title} · {thaiDate(event.event_date)}{event.venue ? ` · ${event.venue}` : ""}</p>
      </div>

      <div data-break style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginTop: 14 }}>
        {[
          ["รายรับรวม", sum.income, `รับแล้ว ${baht(sum.incomeDone)} · รอรับ ${baht(sum.incomePending)}`],
          ["ค่าใช้จ่ายรวม", sum.expense, `จ่ายแล้ว ${baht(sum.expenseDone)} · รอจ่าย ${baht(sum.expensePending)}`],
          ["ยอดคงเหลือ (เงินในมือ)", sum.balance, `ถ้ารับ/จ่ายครบ ${baht(sum.projected)}`],
          ["ยอดค้างจ่าย", sum.expensePending, `ค้างรับ ${baht(sum.incomePending)}`],
        ].map(([k, v, sub], i) => (
          <div key={k as string} style={{ background: NAVY, color: "#fff", borderRadius: 10, padding: "10px 12px", borderTop: `4px solid ${GOLD}` }}>
            <div style={{ fontSize: 11, color: "#c7d4ea" }}>{k}</div>
            <div style={{ fontFamily: "Kanit, Prompt, sans-serif", fontSize: 20, fontWeight: 600, color: i === 2 ? "#f1c75b" : "#fff", fontVariantNumeric: "tabular-nums" }}>{(v as number) < 0 ? "−" : ""}{baht(Math.abs(v as number))}</div>
            <div style={{ fontSize: 10, color: "#c7d4ea" }}>{sub}</div>
          </div>
        ))}
      </div>

      {section(`รายรับ · ${baht(sum.income)} บาท`, INCOME_CATS, "income")}
      {section(`ค่าใช้จ่าย · ${baht(sum.expense)} บาท`, EXPENSE_CATS, "expense")}

      <div data-break style={{ marginTop: 18 }}>
        <h2 style={{ fontFamily: "Kanit, Prompt, sans-serif", fontSize: 16, fontWeight: 700, color: NAVY, borderLeft: `5px solid ${GOLD}`, paddingLeft: 8, margin: "0 0 6px" }}>รายการค้างชำระ ({outstanding.length})</h2>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            {outstanding.length ? outstanding.map((r) => <tr key={r.key} data-break>
              <td style={{ ...cell, whiteSpace: "nowrap", fontWeight: 700, color: "#92400e" }}>{statusLabel(r.direction, r.status)}</td>
              <td style={cell}>{r.title}<div style={{ color: "#64748b", fontSize: 11 }}>{catLabel(r.category)}{r.party ? ` · ${r.party}` : ""}</div></td>
              <td style={num}>{baht(r.amount)}</td>
            </tr>) : <tr><td style={{ ...cell, color: "#1b7a3a" }}>ไม่มีรายการค้างชำระ ✓</td></tr>}
          </tbody>
        </table>
      </div>

      <p data-break style={{ marginTop: 20, fontSize: 10, color: "#94a3b8" }}>พิมพ์เมื่อ {printed} · GO TOURNAMENT · ยอดคงเหลือ = รายรับที่รับแล้ว − ค่าใช้จ่ายที่จ่ายแล้ว{event.test ? " · รายการนี้อยู่ในโหมดทดสอบระบบ" : ""}</p>
    </div>
  );
}
