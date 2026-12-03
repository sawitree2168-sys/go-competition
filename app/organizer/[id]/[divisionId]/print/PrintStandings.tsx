"use client";

import { crossTable, standingRows } from "@/lib/competition-day.mjs";
import { TestStamp } from "@/components/CompetitionPanel";
import type { CrossRow, CrossMatch, CrossBye } from "../../../../tournaments/[id]/_ui/CrossTable";

type Cell = { round: number; text: string; kind: string; forfeit: boolean };
type Row = CrossRow & { no: number; cells: Cell[] };

const fmt = (n: number | string) => { const v = Number(n ?? 0); return Number.isInteger(v) ? String(v) : v.toFixed(1); };

/**
 * ตารางอันดับสำหรับพิมพ์ (ครูเล็ก 30 Nov 2026: "ใหญ่เกินไป ไม่พอดี"): plain A4 portrait sheet, every column
 * (rank, name + institution, score, round 1..n, SOS, SOSOS) always on the page, rows sized so a normal
 * division fits on one sheet. Only shown when printing; the screen keeps the big projector table.
 */
export default function PrintStandings({ title, subtitle, rows, matches, byes, rounds, medals, test = false }: {
  test?: boolean;
  title: string; subtitle?: string; rows: CrossRow[]; matches: CrossMatch[]; byes: CrossBye[]; rounds: number;
  medals?: Record<string, string>;
}) {
  const table = crossTable(standingRows(rows, matches, byes), matches, byes, rounds) as Row[];
  const roundCount = table[0]?.cells.length ?? rounds;
  const hasMedals = Boolean(medals && Object.keys(medals).length);
  // A4 = 297mm; about 250mm is left for rows after margins, title and header. Rows between 6mm and 13mm.
  const rowMm = Math.max(6, Math.min(13, 250 / Math.max(1, table.length)));
  const font = rowMm >= 10 ? 12 : rowMm >= 8 ? 10.5 : 9;
  const small = font - 2.5;
  const pill = (c: Cell) => {
    if (c.kind === "none") return "·";
    return `${c.text}${c.forfeit ? "*" : ""}`;
  };
  const tone: Record<string, string> = { win: "#0d7a3a", loss: "#b3261e", draw: "#8a6100", bye: "#0b3a7a", pending: "#7a8597" };

  return (
    <div className="gt-print-standings" style={{ fontSize: `${font}pt` }}>
      <style>{`
        .gt-print-standings { display: none; }
        @media print {
          @page { size: A4 portrait; margin: 9mm; }
          .gt-print-screen { display: none !important; }
          .gt-print-standings { display: block; color: #000; font-family: inherit; }
          .gt-print-standings table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          .gt-print-standings th, .gt-print-standings td { border: 0.6pt solid #9aa6b8; padding: 0 3px; text-align: center; vertical-align: middle; }
          .gt-print-standings thead th { background: #0b3a7a !important; color: #fff !important; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; height: 8mm; white-space: nowrap; }
          .gt-print-standings tbody tr { break-inside: avoid; }
          .gt-print-standings tbody tr:nth-child(even) td { background: #f1f5fb !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .gt-print-standings .name { text-align: left; overflow: hidden; }
          .gt-print-standings .name b, .gt-print-standings .name span { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        }
      `}</style>
      <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "3mm", borderBottom: "2pt solid #d4a63a", paddingBottom: "2mm" }}>
        <b style={{ fontSize: `${font + 5}pt`, color: "#0b3a7a" }}>{title}</b>
        {subtitle && <span style={{ fontSize: `${small + 1}pt`, color: "#555", marginLeft: "auto" }}>{subtitle}</span>}
      </div>
      {test && <TestStamp />}
      <table>
        <colgroup>
          <col style={{ width: "9mm" }} />
          <col />
          <col style={{ width: "15mm" }} />
          {Array.from({ length: roundCount }, (_, i) => <col key={i} style={{ width: `${roundCount > 7 ? 9 : 11}mm` }} />)}
          <col style={{ width: "13mm" }} />
          <col style={{ width: "16mm" }} />
          {hasMedals && <col style={{ width: "18mm" }} />}
        </colgroup>
        <thead>
          <tr>
            <th>ที่</th>
            <th style={{ textAlign: "left" }}>นักกีฬา</th>
            <th>คะแนน</th>
            {Array.from({ length: roundCount }, (_, i) => <th key={i}>ร.{i + 1}</th>)}
            <th>SOS</th>
            <th>SOSOS</th>
            {hasMedals && <th>เหรียญ</th>}
          </tr>
        </thead>
        <tbody>
          {table.map((r) => (
            <tr key={r.athlete_id} style={{ height: `${rowMm}mm`, opacity: r.withdrawn ? 0.55 : 1 }}>
              <td><b>{r.withdrawn ? "–" : r.no}</b></td>
              <td className="name">
                <b>{r.display_name ?? "—"}{r.withdrawn ? " (ถอนตัว)" : ""}</b>
                {r.institution && rowMm >= 8 && <span style={{ fontSize: `${small}pt`, color: "#555" }}>{r.institution}</span>}
              </td>
              <td><b style={{ fontSize: `${font + 1.5}pt`, color: "#0b3a7a" }}>{fmt(r.score)}</b></td>
              {r.cells.map((c) => <td key={c.round} style={{ color: tone[c.kind] ?? "#000", fontWeight: 700 }}>{pill(c)}</td>)}
              <td>{fmt(r.sos)}</td>
              <td>{fmt(r.sosos)}</td>
              {hasMedals && <td style={{ fontSize: `${small}pt` }}>{(r.athlete_id && medals?.[r.athlete_id]) || ""}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: `${small}pt`, color: "#555", marginTop: "2mm" }}>
        ตัวเลขในช่องรอบ = อันดับของคู่แข่ง · + ชนะ · − แพ้ · = เสมอ · * คู่ไม่มา (ไม่นับใน SOS) · เรียงตาม คะแนน → SOS → SOSOS
      </p>
    </div>
  );
}
