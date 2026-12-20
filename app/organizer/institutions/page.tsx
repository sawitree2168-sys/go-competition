"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import Gate from "../_lib/Gate";
import { ErrorNote, isPlatformAdmin, staffDb, useStaff } from "../_lib/staff";
import { generalInvite, inviteMessage, inviteState, type InviteAcademy, type InviteState } from "@/lib/institution-invite";
import AutoPanel from "./AutoPanel";
import css from "./invites.module.css";

// เชิญสถาบัน (owner request, 20 Dec 2026) — platform admin only. The owner sends every message herself;
// the page only prepares the text and remembers who was invited.

const TABS: [InviteState, string][] = [["todo", "รอเชิญ"], ["invited", "เชิญแล้ว"], ["using", "มีครูแล้ว"], ["skip", "ไม่ต้องเชิญ"]];
const day = (iso: string) => new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

export default function InstitutionsPage() {
  return <Gate><Institutions /></Gate>;
}

function Institutions() {
  const allowed = isPlatformAdmin(useStaff());
  const [rows, setRows] = useState<InviteAcademy[] | null>(null);
  const [tab, setTab] = useState<InviteState>("todo");
  const [every, setEvery] = useState(false);
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [turn, setTurn] = useState(0);

  const load = useCallback(async () => {
    const { data, error: e } = await staffDb()!.rpc("gt_platform_academy_invites_v1");
    if (e) { setError("โหลดรายชื่อสถาบันไม่สำเร็จ กรุณาลองใหม่"); return; }
    setError(""); setRows(data as InviteAcademy[]);
  }, []);
  useEffect(() => { if (allowed) queueMicrotask(() => void load()); }, [allowed, load]);

  const groups = useMemo(() => {
    const g: Record<InviteState, InviteAcademy[]> = { todo: [], invited: [], using: [], skip: [] };
    for (const r of rows ?? []) g[inviteState(r)].push(r);
    return g;
  }, [rows]);

  if (!allowed) return <p className="gt-card mt-6 p-6 text-center">หน้านี้สำหรับเจ้าของระบบเท่านั้น</p>;

  // To invite: institutions whose students have competed on this site come first; the rest are behind one button.
  const term = q.trim().toLowerCase();
  const found = groups[tab].filter((r) => r.name.toLowerCase().includes(term));
  const active = tab === "todo" && !every && !term ? found.filter((r) => r.kids > 0 || r.signups.length > 0) : found;
  const hidden = found.length - active.length;
  const url = (r: InviteAcademy) => `${window.location.origin}/signup?type=institution&a=${r.id}`;
  const text = (r: InviteAcademy) => inviteMessage(r, url(r), `${window.location.origin}/institution`);

  async function mark(r: InviteAcademy, status: "invited" | "skip" | null) {
    setBusy(r.id);
    const { data, error: e } = await staffDb()!.rpc("gt_platform_mark_academy_invite_v1", { p_academy: r.id, p_status: status });
    if (e || !data?.ok) setError("บันทึกสถานะไม่สำเร็จ กรุณาลองใหม่"); else await load();
    setBusy("");
  }
  async function send(r: InviteAcademy) {
    setNote(null);
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ text: text(r) });
      else { await navigator.clipboard.writeText(text(r)); setNote({ id: r.id, text: "คัดลอกข้อความแล้ว นำไปวางในไลน์ได้เลย" }); }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote({ id: r.id, text: "ส่งข้อความไม่สำเร็จ ลองกดดูข้อความแล้วคัดลอกเอง" });
      return;
    }
    await mark(r, "invited");
  }
  const common = () => generalInvite(`${window.location.origin}/signup?type=institution`, `${window.location.origin}/institution`);
  async function sendAll() {
    setNote(null);
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ text: common() });
      else { await navigator.clipboard.writeText(common()); setNote({ id: "all", text: "คัดลอกข้อความแล้ว นำไปวางในกลุ่มไลน์ได้เลย" }); }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) { setPreview("all"); setNote({ id: "all", text: "ส่งไม่สำเร็จ คัดลอกข้อความด้านล่างแทนได้" }); }
    }
  }
  async function makeOwner(r: InviteAcademy, s: InviteAcademy["staff"][number]) {
    const old = r.staff.find((x) => x.role === "manager");
    if (!window.confirm(`ให้ ${s.name} เป็นเจ้าของ ${r.name}?${old ? `\n${old.name} จะเป็นครู` : ""}\nย้อนกลับได้ในรายการด้านบน`)) return;
    setBusy(r.id);
    const { data, error: e } = await staffDb()!.rpc("gt_academy_swap_owner_v1", { p_academy: r.id, p_to: s.user_id });
    if (e || !data?.ok) setError("ตั้งเจ้าของไม่สำเร็จ กรุณาลองใหม่"); else { await load(); setTurn((t) => t + 1); }
    setBusy("");
  }

  return (
    <div className={css.page}>
      <header>
        <Link href="/organizer/platform" className={css.back}>← ผู้ดูแลระบบ</Link>
        <h1>สถาบันและครู</h1>
      </header>
      <AutoPanel key={turn} onChanged={() => void load()} />
      <section className={css.one}>
        <h2>ชวนครูทุกสถาบันพร้อมกัน</h2>
        <p>ส่งข้อความเดียวเข้ากลุ่มไลน์ ครูแต่ละคนสมัครและเลือกสถาบันเอง</p>
        <div className={css.actions}>
          <button type="button" className={css.send} onClick={() => void sendAll()}>ส่งข้อความเดียวถึงทุกสถาบัน</button>
          <button type="button" aria-expanded={preview === "all"} onClick={() => setPreview(preview === "all" ? "" : "all")}>ดูข้อความ</button>
        </div>
        {note?.id === "all" && <p role="status" className={css.note}>{note.text}</p>}
        {preview === "all" && <pre className={css.message}>{common()}</pre>}
      </section>
      <ErrorNote text={error} />
      {!rows ? <p role="status" className="gt-card p-6 text-center">กำลังโหลดรายชื่อสถาบัน…</p> : <details className={css.all}>
        <summary><span>รายชื่อสถาบันทั้งหมด {rows.length} แห่ง<small>ส่งทีละแห่ง หรือสลับเจ้าของ</small></span></summary>
        <div><div className={css.tabs} role="group" aria-label="สถานะการเชิญ">{TABS.map(([k, label]) => {
          const n = k === "todo" ? groups.todo.filter((r) => r.kids > 0 || r.signups.length > 0).length : groups[k].length;
          return <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setTab(k); setEvery(false); }}>{label}<b>{n}</b></button>;
        })}</div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อสถาบัน" aria-label="ค้นหาชื่อสถาบัน" className={css.search} />
        {!active.length && <p className="gt-card p-6 text-center">{term ? "ไม่พบชื่อที่ค้นหา" : tab === "todo" ? "เชิญครบทุกสถาบันที่มีเด็กลงแข่งแล้ว" : "ยังไม่มีสถาบันในกลุ่มนี้"}</p>}
        <ul className={css.list}>{active.map((r) => {
          const owner = r.staff.some((s) => s.role === "manager");
          return <li key={r.id} className={css.row}>
            <div className={css.info}>
              <h2>{r.name}</h2>
              <p>{r.kids ? `${r.event} · เด็ก ${r.kids} คน` : "ยังไม่มีเด็กลงแข่งในเว็บนี้"}{r.certs_waiting > 0 && <span> · ใบประกาศยังไม่โหลด {r.certs_waiting} จาก {r.certs} ใบ</span>}</p>
              {r.invite === "invited" && r.invite_at && <p className={css.sent}>เชิญแล้ว {day(r.invite_at)}{(r.invite_times ?? 1) > 1 ? ` · รวม ${r.invite_times} ครั้ง` : ""}</p>}
              {r.signups.map((s) => <p key={s.email} className={css.stuck}><b>{s.name || s.email}</b> สมัครไว้ {day(s.at)} {s.confirmed ? "แต่ยังไม่ได้เลือกสถาบัน" : "แต่ยังไม่ได้กดยืนยันในอีเมล"} ({s.email})</p>)}
              {r.staff.map((s) => <p key={s.user_id} className={css.staff}><span>{s.name} · {s.role === "manager" ? "เจ้าของ" : "ครู"}</span>{s.role === "teacher" && <button type="button" disabled={!!busy} onClick={() => void makeOwner(r, s)}>{owner ? "สลับเป็นเจ้าของ" : "ตั้งเป็นเจ้าของ"}</button>}</p>)}
            </div>
            {tab !== "using" && <div className={css.actions}>
              {tab !== "skip" && <button type="button" className={css.send} disabled={!!busy} onClick={() => void send(r)}>{tab === "invited" ? "ส่งอีกครั้ง" : "ส่งข้อความเชิญ"}</button>}
              <button type="button" aria-expanded={preview === r.id} onClick={() => setPreview(preview === r.id ? "" : r.id)}>ดูข้อความ</button>
              {tab === "todo" && <button type="button" disabled={!!busy} onClick={() => void mark(r, "skip")}>ไม่ต้องเชิญ</button>}
              {tab !== "todo" && <button type="button" disabled={!!busy} onClick={() => void mark(r, null)}>ย้ายกลับไปรอเชิญ</button>}
            </div>}
            {note?.id === r.id && <p role="status" className={css.note}>{note.text}</p>}
            {preview === r.id && <pre className={css.message}>{text(r)}</pre>}
          </li>;
        })}</ul>
        {hidden > 0 && <button type="button" className={css.more} onClick={() => setEvery(true)}>ดูสถาบันที่ยังไม่มีเด็กลงแข่งอีก {hidden} แห่ง</button>}</div>
      </details>}
    </div>
  );
}
