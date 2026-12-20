"use client";

// รายงานส่งโรงเรียน: 1 งาน = 1 แผ่น A4 เฉพาะนักเรียนของเรา · ครูบันทึกเป็น PDF / รูป หรือแชร์ไปไลน์
import { useMemo, useRef, useState } from "react";
import FitZoom from "@/components/FitZoom";
import { saveFile } from "@/lib/save-file";
import { selectCls, type Rec, type Student } from "./bits";
import ShareSave, { capture } from "./ShareSave";
import css from "./SchoolReport.module.css";

const day = (d: string | null) => d ? new Date(`${d.slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "long", year: "numeric" }) : "";
const PER_PAGE = 15;

export default function SchoolReport({ name, students, records }: { name: string; students: Student[]; records: Rec[] }) {
  const events = useMemo(() => {
    const m = new Map<string, { id: string; title: string; date: string | null; rows: Rec[] }>();
    for (const r of records) { const e = m.get(r.tournament_id) ?? { id: r.tournament_id, title: r.title, date: r.date, rows: [] }; e.rows.push(r); m.set(r.tournament_id, e); }
    return [...m.values()].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  }, [records]);
  const [picked, setPicked] = useState("");
  const [teacher, setTeacher] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const sheet = useRef<HTMLDivElement>(null);
  const ev = events.find((e) => e.id === picked) ?? events[0];
  const names = useMemo(() => new Map(students.map((s) => [s.id, s.name])), [students]);
  const rows = useMemo(() => (ev?.rows ?? []).filter((r) => names.has(r.athlete_id))
    .sort((a, b) => a.division.localeCompare(b.division, "th", { numeric: true }) || (a.pos ?? 999) - (b.pos ?? 999)), [ev, names]);

  if (!ev) return <section className={css.box}><h2>รายงานส่งโรงเรียน</h2><p>ยังไม่มีผลการแข่งขันของนักเรียน · ถ้านักเรียนลงแข่งในชื่ออื่น ให้เพิ่มรายชื่อที่เมนู “นักกีฬา” ก่อน ผลจะขึ้นที่นี่เอง</p></section>;
  const pages = Array.from({ length: Math.max(1, Math.ceil(rows.length / PER_PAGE)) }, (_, i) => rows.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  const people = new Set(rows.map((r) => r.athlete_id)).size;
  const wins = rows.reduce((n, r) => n + r.wins, 0), games = rows.reduce((n, r) => n + r.games, 0);
  const top = rows.filter((r) => r.pos && r.pos <= 3 && r.games > 0).length;
  const file = `รายงานผลการแข่งขัน ${name} ${ev.title}`;

  const pdf = async () => {
    if (!sheet.current || busy) return;
    setBusy(true); setNote("");
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const papers = [...sheet.current.querySelectorAll<HTMLElement>("[data-paper]")];
      for (const [i, el] of papers.entries()) {
        const url = URL.createObjectURL(await capture(el));
        const img = new Image(); img.src = url; await img.decode();
        if (i) doc.addPage();
        const w = Math.min(210, 297 * img.naturalWidth / img.naturalHeight);
        doc.addImage(img, "PNG", (210 - w) / 2, 0, w, w * img.naturalHeight / img.naturalWidth);
        URL.revokeObjectURL(url);
      }
      saveFile(doc.output("blob"), `${file.replace(/[<>:"/\\|?*]/g, "-").slice(0, 120)}.pdf`);
      setNote("บันทึก PDF แล้ว");
    } catch { setNote("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy(false);
  };

  return (
    <section className={css.box} aria-labelledby="school-report">
      <h2 id="school-report">รายงานส่งโรงเรียน</h2>
      <p>เลือกงาน ใส่ชื่อครูผู้ดูแล แล้วบันทึกส่งโรงเรียนได้เลย</p>
      <div className={css.fields}>
        <label>รายการแข่งขัน<select className={selectCls} value={ev.id} onChange={(e) => setPicked(e.target.value)}>{events.map((e) => <option key={e.id} value={e.id}>{e.title}{e.date ? ` · ${day(e.date)}` : ""}</option>)}</select></label>
        <label>ครูผู้ดูแล (ไม่บังคับ)<input value={teacher} onChange={(e) => setTeacher(e.target.value)} maxLength={80} placeholder="ชื่อ-นามสกุลครู" /></label>
      </div>
      <div className={css.actions}>
        <button type="button" onClick={() => void pdf()} disabled={busy}>{busy ? "กำลังสร้าง PDF…" : "บันทึก PDF (A4)"}</button>
        <ShareSave target={sheet} filename={file} shareLabel="ส่งไลน์" text={`รายงานผลการแข่งขันหมากล้อม ${name}\n${ev.title} ${day(ev.date)}\nนักเรียน ${people} คน ชนะ ${wins} จาก ${games} เกม${top ? ` ติดอันดับ 1–3 จำนวน ${top} รายการ` : ""}`} />
      </div>
      {note && <p role="status"><b>{note}</b></p>}
      <div className={css.view}><FitZoom minWidth={760}><div ref={sheet} className={css.papers}>
        {pages.map((list, p) => <div key={p} data-paper className={css.paper}>
          <header><small>GO TOURNAMENT</small><h3>รายงานผลการแข่งขันหมากล้อม</h3><b>{name}</b></header>
          <dl><div><dt>รายการแข่งขัน</dt><dd>{ev.title}</dd></div><div><dt>วันที่แข่งขัน</dt><dd>{day(ev.date) || "-"}</dd></div>
            <div><dt>สรุป</dt><dd>นักเรียน {people} คน · ชนะ {wins} จาก {games} เกม{top ? ` · ติดอันดับ 1–3 จำนวน ${top} รายการ` : ""}</dd></div></dl>
          <table><thead><tr><th>ที่</th><th>ชื่อ-นามสกุล</th><th>รุ่น</th><th>ชนะ</th><th>แพ้</th><th>อันดับ</th></tr></thead>
            <tbody>{list.map((r, i) => <tr key={r.athlete_id + r.division_id}><td>{p * PER_PAGE + i + 1}</td><td>{names.get(r.athlete_id)}</td><td>{r.division}</td>
              {r.games ? <><td>{r.wins}</td><td>{r.losses}</td><td className={r.pos && r.pos <= 3 ? css.top : undefined}>{r.pos ? `${r.pos}${r.field ? ` / ${r.field}` : ""}` : "-"}</td></> : <td colSpan={3}>ยังไม่มีผล</td>}</tr>)}</tbody></table>
          {p === pages.length - 1 && <footer><span>ลงชื่อ ............................................<br />({teacher.trim() || "............................................"})<br />ครูผู้ดูแล</span></footer>}
          <i>ข้อมูลจาก go-competition.vercel.app{pages.length > 1 ? ` · หน้า ${p + 1}/${pages.length}` : ""}</i>
        </div>)}
      </div></FitZoom></div>
    </section>
  );
}
