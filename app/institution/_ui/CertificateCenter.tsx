"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { awardOf } from "@/lib/certificate.mjs";
import { track } from "@/lib/track";
import { saveFile } from "@/lib/save-file";
import { certDivision, drawCertificate, downloadCertificate, langsOf, type Cert } from "@/app/athletes/[id]/certificate-draw";
import { Avatar, Chip, Empty, SectionTitle, selectCls } from "./bits";
import { DisplayModeToggle, useInstitutionDisplayMode } from "./DisplayMode";
import css from "./CertificateCenter.module.css";

/** own = downloads from the athlete's page, teacher = downloads made here for the student. */
export type CertItem = { athlete_id: string; name: string; photo: string | null; cert: Cert; group: "award" | "participation"; own: number; teacher: number; last: string | null };
type Filter = "all" | "award" | "participation" | "todo";

const key = (i: CertItem) => i.athlete_id + i.cert.division_id;
const ready = (i: CertItem) => awardOf(i.cert).ready;
const todo = (i: CertItem) => ready(i) && !i.own;
const profile = (i: CertItem) => `${window.location.origin}/athletes/${i.athlete_id}#athlete-certificates`;
const verify = (i: CertItem) => `${window.location.origin}/athletes/${i.athlete_id}`;
const day = (iso: string | null) => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "";

export function useAcademyCertificates(academyId: string) {
  const [items, setItems] = useState<CertItem[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const r = await staffDb()?.rpc("gt_academy_certificates_v1", { p_academy: academyId });
    if (!r || r.error || !r.data?.ok) { setError(r?.data?.error === "NO_ACCESS" ? "ดูใบประกาศได้เมื่อบัญชีนี้ได้รับอนุมัติสิทธิ์แล้ว" : "โหลดใบประกาศไม่สำเร็จ กรุณาลองใหม่"); return; }
    setError(""); setItems(r.data.items as CertItem[]);
  }, [academyId]);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  return { items, error, load };
}

/** One line on the overview: how many certificates nobody has downloaded yet. */
export function CertificateNotice({ academyId, onOpen }: { academyId: string; onOpen: () => void }) {
  const { items } = useAcademyCertificates(academyId);
  const all = (items ?? []).filter(ready), left = all.filter(todo).length;
  if (!all.length) return null;
  return <button type="button" onClick={onOpen} className={css.notice}>
    <span aria-hidden="true" className={css.noticeIcon}>📜</span>
    <span><b>{left ? `ใบประกาศยังไม่ได้ดาวน์โหลด ${left} ใบ` : "ดาวน์โหลดใบประกาศครบแล้ว"}</b><small>จากทั้งหมด {all.length} ใบ · ดูรายชื่อและเตือนนักเรียน</small></span>
    <i aria-hidden="true">›</i>
  </button>;
}

/** On one student's page: their certificates, newest first. Left out of the shared picture. */
export function StudentCertificates({ academyId, athleteId }: { academyId: string; athleteId: string }) {
  const { items } = useAcademyCertificates(academyId);
  const [busy, setBusy] = useState("");
  const [every, setEvery] = useState(false);
  const [failed, setFailed] = useState(false);
  const mine = (items ?? []).filter((i) => i.athlete_id === athleteId && ready(i)).sort((a, b) => (b.cert.event_date ?? "").localeCompare(a.cert.event_date ?? ""));
  if (!mine.length) return null;
  async function get(i: CertItem) {
    setBusy(key(i)); setFailed(false);
    try { await downloadCertificate(i.cert, i.name, verify(i), langsOf(i.cert).length > 1 ? "pdf" : "png", i.athlete_id, "institution", langsOf(i.cert).length > 1 ? "both" : undefined); } catch { setFailed(true); }
    setBusy("");
  }
  return <section className={css.mine} aria-label="ใบประกาศของนักเรียน" data-export-ignore="true">
    <h4>ใบประกาศ {mine.length} ใบ</h4>
    <ul>{(every ? mine : mine.slice(0, 3)).map((i) => <li key={key(i)}>
      <div><b>{awardOf(i.cert).type}</b><small>{i.cert.title} · {certDivision(i.cert)}</small></div>
      <button type="button" disabled={!!busy} onClick={() => void get(i)} aria-label={`ดาวน์โหลดใบประกาศ ${i.cert.title}`}>{busy === key(i) ? "…" : "ดาวน์โหลด"}</button>
    </li>)}</ul>
    {failed && <p role="alert">สร้างไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง</p>}
    {!every && mine.length > 3 && <button type="button" onClick={() => setEvery(true)}>ดูทั้งหมด</button>}
  </section>;
}

export default function CertificateCenter({ academyId, academyName }: { academyId: string; academyName: string }) {
  const { items, error, load } = useAcademyCertificates(academyId);
  const [mode, setMode] = useInstitutionDisplayMode("certificates");
  const [event, setEvent] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const events = useMemo(() => [...new Map((items ?? []).map((i) => [i.cert.tournament_id, i.cert])).values()], [items]);
  const eventId = event || events[0]?.tournament_id || "";
  const rows = useMemo(() => (items ?? []).filter((i) => i.cert.tournament_id === eventId), [items, eventId]);
  const done = rows.filter(ready);
  const count: Record<Filter, number> = { all: rows.length, award: done.filter((i) => i.group === "award").length, participation: done.filter((i) => i.group === "participation").length, todo: done.filter(todo).length };
  const shown = rows.filter((i) => filter === "all" || (filter === "todo" ? todo(i) : ready(i) && i.group === filter));
  const files = shown.filter(ready);
  const title = events.find((e) => e.tournament_id === eventId)?.title ?? "";

  const message = (list: CertItem[]) => {
    const people = [...new Map(list.map((i) => [i.athlete_id, i])).values()];
    return `📜 ใบประกาศออนไลน์ ${title}\n${people.length === 1 ? `ของ ${people[0].name} ` : ""}พร้อมให้ดาวน์โหลดแล้ว ทั้งผู้ที่ได้รับรางวัลและผู้เข้าร่วมการแข่งขัน\n\n${people.map((i, n) => `${people.length > 1 ? `${n + 1}. ${i.name}\n` : ""}${list.filter((x) => x.athlete_id === i.athlete_id).map((x) => `${certDivision(x.cert)} · ${awardOf(x.cert).type}`).join("\n")}\n${profile(i)}`).join("\n\n")}\n\nเปิดลิงก์แล้วกดดาวน์โหลดได้เลย ไม่ต้องเข้าสู่ระบบ\n${academyName}`;
  };
  async function send(list: CertItem[]) {
    const text = message(list); setNote("");
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); setNote("คัดลอกข้อความแล้ว นำไปวางในไลน์ได้เลย");
    } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) setNote("ส่งข้อความไม่สำเร็จ ลองใหม่อีกครั้ง"); }
  }
  async function one(i: CertItem) {
    setBusy(key(i)); setNote("");
    try { await downloadCertificate(i.cert, i.name, verify(i), langsOf(i.cert).length > 1 ? "pdf" : "png", i.athlete_id, "institution", langsOf(i.cert).length > 1 ? "both" : undefined); setTimeout(() => void load(), 1200); } catch { setNote("สร้างไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy("");
  }
  async function all() {
    setBusy("all"); setNote("");
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
      for (let n = 0; n < files.length; n++) {
        for (const [l, lang] of langsOf(files[n].cert).entries()) {
        const canvas = document.createElement("canvas");
        await drawCertificate(canvas, files[n].cert, files[n].name, verify(files[n]), 0.75, lang);
        const ratio = Math.min(pw / canvas.width, ph / canvas.height), w = canvas.width * ratio, h = canvas.height * ratio;
        if (n || l) pdf.addPage();
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", (pw - w) / 2, (ph - h) / 2, w, h);
        }
        setNote(`กำลังสร้าง ${n + 1}/${files.length}…`);
      }
      saveFile(pdf.output("blob"), `ใบประกาศ ${title}.pdf`.replace(/[<>:"/\\|?*]/g, "-"));
      for (const i of files) track("cert_download", { tournament: i.cert.tournament_id, athlete: i.athlete_id, detail: { grp: i.group, format: "pdf_all", by: "institution", div: i.cert.division_id } });
      setNote(`บันทึกแล้ว ${files.length} ใบ`); setTimeout(() => void load(), 1500);
    } catch { setNote("สร้างไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy("");
  }

  const state = (i: CertItem) => !ready(i) ? <Chip tone="draw">{awardOf(i.cert).type}</Chip> : i.own ? <Chip tone="win">✓ โหลดแล้ว</Chip> : <span className={css.state}><Chip tone="wait">ยังไม่โหลด</Chip>{i.teacher > 0 && <small>ครูโหลดให้แล้ว</small>}</span>;
  const actions = (i: CertItem) => ready(i) && <span className={css.actions}>
    {todo(i) && <button type="button" onClick={() => void send([i])} aria-label={`เตือน ${i.name}`}>เตือน</button>}
    <button type="button" disabled={!!busy} onClick={() => void one(i)} aria-label={`ดาวน์โหลดใบประกาศของ ${i.name}`}>{busy === key(i) ? "…" : "↓ โหลด"}</button>
  </span>;
  const award = (i: CertItem) => <span className={i.group === "award" && ready(i) ? css.award : css.part}>{ready(i) ? awardOf(i.cert).type.replace(/^รางวัล/, "🏅 ") : "รอผล"}</span>;

  return <div className="space-y-4">
    <SectionTitle right={events.length > 1 ? <select aria-label="เลือกรายการแข่งขัน" className={selectCls} value={eventId} onChange={(e) => { setEvent(e.target.value); setFilter("all"); }}>{events.map((e) => <option key={e.tournament_id} value={e.tournament_id}>{e.title}</option>)}</select> : undefined}>ใบประกาศของนักเรียน</SectionTitle>
    {error ? <p role="alert" className="gt-card p-5 text-center">{error}</p> : !items ? <p role="status" className="gt-card p-5 text-center">กำลังโหลดใบประกาศ…</p>
      : !rows.length ? <Empty>ยังไม่มีใบประกาศ · จะขึ้นเมื่อนักเรียนแข่งในรายการที่จัดผ่าน GO TOURNAMENT และผู้จัดเปิดให้ดาวน์โหลด</Empty> : <>
      <section className={`gt-card ${css.summary}`} aria-label="สรุปใบประกาศ">
        <div><h3>{title}</h3><p>{day(rows[0].cert.event_date)} · นักเรียน {new Set(rows.map((i) => i.athlete_id)).size} คน · ใบประกาศ {done.length} ใบ</p></div>
        {done.length > 0 && <div className={css.bars}>
          <Ratio a={["ได้รับรางวัล", count.award]} b={["เข้าร่วมการแข่งขัน", count.participation]} tone="award" />
          <Ratio a={["ดาวน์โหลดแล้ว", done.length - count.todo]} b={["ยังไม่ดาวน์โหลด", count.todo]} tone="done" />
        </div>}
        {count.todo > 0 && <button type="button" className={`gt-cta-btn ${css.remind}`} onClick={() => void send(done.filter(todo))}>ส่งข้อความเตือน {new Set(done.filter(todo).map((i) => i.athlete_id)).size} คนที่ยังไม่โหลด</button>}
      </section>
      <div className={css.filters} role="group" aria-label="เลือกใบประกาศ">{([["all", "ทั้งหมด"], ["award", "ได้รางวัล"], ["participation", "เข้าร่วม"], ["todo", "ยังไม่โหลด"]] as [Filter, string][]).map(([v, t]) => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)}>{t} <b>{count[v]}</b></button>)}</div>
      <div className={css.tools}><DisplayModeToggle mode={mode} onChange={setMode} />{files.length > 0 && <button type="button" disabled={!!busy} onClick={() => void all()} className="gt-outline-btn min-h-11 px-4 text-sm font-semibold disabled:opacity-60">{busy === "all" ? "กำลังสร้าง…" : `↓ PDF รวม ${files.length} ใบ`}</button>}</div>
      {note && <p role="status" className={css.note}>{note}</p>}
      {!shown.length ? <Empty>{filter === "todo" ? "ดาวน์โหลดครบทุกคนแล้ว" : "ไม่มีใบประกาศในกลุ่มนี้"}</Empty> : mode === "table"
        ? <div className={css.table}><table><thead><tr><th>นักเรียน</th><th>ใบประกาศ</th><th>สถานะ</th></tr></thead><tbody>{shown.map((i) => <tr key={key(i)}><td><b>{i.name}</b><small>{certDivision(i.cert)}</small></td><td>{award(i)}</td><td><div className={css.cell}>{state(i)}{actions(i)}</div></td></tr>)}</tbody></table></div>
        : <ul className={css.cards}>{shown.map((i) => <li key={key(i)} data-state={ready(i) && i.own ? "done" : "todo"}><Avatar src={i.photo} name={i.name} className="h-16 w-14" /><div><b>{i.name}</b><small>{certDivision(i.cert)}</small>{award(i)}</div><footer>{state(i)}{actions(i)}</footer></li>)}</ul>}
      <p className="pt-3 text-sm text-[var(--gt-muted)]">เริ่มนับการดาวน์โหลดตั้งแต่ 6 ธ.ค. 2569 · “โหลดแล้ว” หมายถึงมีผู้กดดาวน์โหลดจากหน้าโปรไฟล์ของนักเรียน</p>
    </>}
  </div>;
}

function Ratio({ a, b, tone }: { a: [string, number]; b: [string, number]; tone: "award" | "done" }) {
  const total = a[1] + b[1] || 1, pct = Math.round((a[1] / total) * 100);
  return <div className={css.ratio} data-tone={tone}>
    <div className={css.track} role="img" aria-label={`${a[0]} ${a[1]} ใบ (${pct}%) ${b[0]} ${b[1]} ใบ (${100 - pct}%)`}><i style={{ width: `${(a[1] / total) * 100}%` }} /></div>
    <p><span><i data-a />{a[0]} <b>{a[1]}</b> ({pct}%)</span><span><i />{b[0]} <b>{b[1]}</b></span></p>
  </div>;
}
