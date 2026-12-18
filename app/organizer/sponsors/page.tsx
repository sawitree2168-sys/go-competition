"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import Gate from "../_lib/Gate";
import { isPlatformAdmin, staffDb, useStaff } from "../_lib/staff";
import { SponsorBand } from "@/components/sponsors/SponsorStrip";
import { SponsorDirectory } from "@/components/sponsors/SponsorDirectory";
import { SponsorLogo } from "@/components/sponsors/SponsorLogo";
import { isShowing, logoFromInput, normalizeSponsors, SAMPLE_LABEL, SAMPLE_SPONSORS, safeHttps, type Sponsor } from "@/lib/sponsors";

// จัดการผู้สนับสนุนเว็บไซต์ (owner request, 17 Dec 2026) — platform admin only.
// Edit the draft → preview → publish. Visitors only ever see the published set.
// Separate from competition sponsors and Admin Assist (on hold).

type SetRow = { state: "draft" | "published"; items: unknown; revision: number; updated_at: string; published_at: string | null };
type Stat = { id: string; kind: "impression" | "detail" | "website" | "video"; n: number };

const input = "min-h-11 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] px-3 text-base";
const area = "min-h-24 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] px-3 py-2 text-base";
const ACCEPTED: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** datetime-local (Thai time) ⇄ ISO */
const toLocal = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 7 * 3600e3).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(`${v}:00+07:00`).toISOString() : null);
const thai = (iso: string | null) => (iso ? new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }) : "—");

export default function SponsorsAdminPage() {
  return <Gate><SponsorsAdmin /></Gate>;
}

function SponsorsAdmin() {
  const staff = useStaff();
  const allowed = isPlatformAdmin(staff);
  const [draft, setDraft] = useState<Sponsor[]>([]);
  const [published, setPublished] = useState<Sponsor[]>([]);
  const [meta, setMeta] = useState<{ revision: number; updated: string; published: string | null } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [view, setView] = useState<"edit" | "preview" | "stats">("edit");

  const load = useCallback(async () => {
    const r = await staffDb()!.from("gt_sponsor_sets_v1").select("state,items,revision,updated_at,published_at");
    if (r.error) { setMissing(true); setNote({ text: "ยังเปิดตารางผู้สนับสนุนในฐานข้อมูลไม่ได้ — หน้าเว็บใช้ข้อมูลสำรอง (15 รายการจาก TGS) ไปก่อน", bad: true }); return; }
    const rows = (r.data ?? []) as SetRow[];
    const d = rows.find(x => x.state === "draft"), p = rows.find(x => x.state === "published");
    if (!d) { setMissing(true); return; }
    setMissing(false);
    setDraft(normalizeSponsors(d.items));
    setPublished(p ? normalizeSponsors(p.items) : []);
    setMeta({ revision: d.revision, updated: d.updated_at, published: p?.published_at ?? null });
    setDirty(false);
  }, []);
  useEffect(() => { if (allowed) queueMicrotask(load); }, [allowed, load]);

  const changedFromLive = useMemo(() => JSON.stringify(draft) !== JSON.stringify(published), [draft, published]);
  if (!allowed) return <p className="gt-card mt-6 p-6 text-center">หน้านี้สำหรับเจ้าของระบบเท่านั้น</p>;

  const patch = (id: string, p: Partial<Sponsor>) => { setDraft(list => list.map(s => (s.id === id ? { ...s, ...p } : s))); setDirty(true); };
  const move = (i: number, dir: -1 | 1) => { setDraft(list => { const a = [...list]; const j = i + dir; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; }); setDirty(true); };
  const remove = (s: Sponsor) => { if (!window.confirm(`ลบ "${s.name}" ออกจากฉบับร่าง?\n(หน้าเว็บจริงยังไม่เปลี่ยนจนกว่าจะกดเผยแพร่)`)) return; setDraft(list => list.filter(x => x.id !== s.id)); setDirty(true); };
  const add = () => {
    const id = `sp-${crypto.randomUUID().slice(0, 8)}`;
    setDraft(list => [...list, { id, name: "", logo: "", website: "", description: "", products: "", services: "", video: "", enabled: false, startsAt: null, endsAt: null }]);
    setOpenId(id); setDirty(true);
  };

  async function save(): Promise<number | null> {
    if (!meta) return null;
    const bad = draft.find(s => !s.name.trim() || !s.logo);
    if (bad) { setNote({ text: `กรุณาใส่ชื่อและโลโก้ให้ครบ (${bad.name || "รายการใหม่"})`, bad: true }); setOpenId(bad.id); return null; }
    setBusy(true); setNote(null);
    const r = await staffDb()!.rpc("gt_sponsor_save_draft_v1", { p_items: draft, p_revision: meta.revision });
    setBusy(false);
    if (r.error) { setNote({ text: "บันทึกไม่สำเร็จ: " + r.error.message, bad: true }); return null; }
    setMeta(m => (m ? { ...m, revision: r.data as number, updated: new Date().toISOString() } : m));
    setDirty(false); setNote({ text: "บันทึกฉบับร่างแล้ว — ดูพรีวิวแล้วกด “เผยแพร่ขึ้นเว็บไซต์” เมื่อพร้อม" });
    return r.data as number;
  }

  async function publish() {
    if (!meta) return;
    let revision = meta.revision;
    if (dirty) { const saved = await save(); if (saved === null) return; revision = saved; }
    const showing = draft.filter(s => isShowing(s)).length;
    if (!window.confirm(`เผยแพร่ผู้สนับสนุน ${draft.length} รายการ (แสดงตอนนี้ ${showing} รายการ) ขึ้นเว็บไซต์จริง?`)) return;
    setBusy(true);
    const r = await staffDb()!.rpc("gt_sponsor_publish_v1", { p_revision: revision });
    setBusy(false);
    if (r.error) { setNote({ text: "เผยแพร่ไม่สำเร็จ: " + r.error.message, bad: true }); return; }
    await load();
    setNote({ text: "เผยแพร่แล้ว — ผู้เข้าชมจะเห็นรายการใหม่เมื่อเปิดหน้าเว็บครั้งถัดไป (หน้ารวมผู้สนับสนุนอัปเดตภายใน 1 นาที)" });
  }

  async function importSheet() {
    setBusy(true); setNote(null);
    try {
      const r = await fetch("/api/sponsors/tgs-sheet", { cache: "no-store" });
      const j = await r.json() as { ok: boolean; items?: Sponsor[]; error?: string };
      if (!j.ok || !j.items) throw new Error(j.error || "เปิดชีตไม่ได้");
      const have = new Set(draft.flatMap(s => [s.id, s.driveFileId].filter(Boolean) as string[]));
      const fresh = normalizeSponsors(j.items).filter(s => !have.has(s.id) && !(s.driveFileId && have.has(s.driveFileId)));
      if (!fresh.length) setNote({ text: `ชีต TGS มี ${j.items.length} รายการ — ทุกรายการมีอยู่ในฉบับร่างแล้ว ไม่มีอะไรต้องเพิ่ม` });
      else { setDraft(list => [...list, ...fresh.map(s => ({ ...s, enabled: false }))]); setDirty(true); setNote({ text: `เพิ่ม ${fresh.length} รายการจากชีต TGS ไว้ท้ายรายการ (ยังปิดแสดงอยู่ ตรวจแล้วค่อยเปิด)` }); }
    } catch (e) { setNote({ text: (e as Error).message + " — ข้อมูลที่บันทึกไว้ยังใช้งานได้ตามปกติ", bad: true }); }
    setBusy(false);
  }

  return (
    <div className="sp-admin space-y-4">
      <header className="sp-admin-hero">
        <div>
          <p className="sp-eyebrow">ผู้ดูแลระบบ</p>
          <h1>จัดการผู้สนับสนุนเว็บไซต์</h1>
          <p>แก้ไขในฉบับร่าง → ดูพรีวิว → กดเผยแพร่ หน้าเว็บจริงจะเปลี่ยนเมื่อกดเผยแพร่เท่านั้น</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/sponsors" target="_blank" className="sp-btn-outline">เปิดหน้าผู้สนับสนุน ↗</Link>
          <Link href="/organizer/platform" className="sp-btn-outline">กลับหน้าเจ้าของระบบ</Link>
        </div>
      </header>

      {meta && <div className="sp-status" role="status">
        <span>ฉบับร่างแก้ล่าสุด <b>{thai(meta.updated)}</b></span>
        <span>เผยแพร่ล่าสุด <b>{thai(meta.published)}</b></span>
        <span className={dirty || changedFromLive ? "sp-pill-warn" : "sp-pill-ok"}>{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : changedFromLive ? "ฉบับร่างยังไม่ได้เผยแพร่" : "ตรงกับหน้าเว็บจริง"}</span>
      </div>}
      {note && <p role={note.bad ? "alert" : "status"} className={note.bad ? "sp-note-bad" : "sp-note-ok"}>{note.text}</p>}
      {missing && <p className="sp-note-bad">ฐานข้อมูลผู้สนับสนุนยังไม่พร้อม — หน้าเว็บแสดง 15 รายการจากข้อมูลสำรองที่ติดมากับเว็บไปก่อน ส่วนการแก้ไข เผยแพร่ และสถิติ จะใช้ได้เมื่อสร้างตารางเสร็จ</p>}

      <nav className="sp-tabs" aria-label="มุมมอง">
        {([["edit", "แก้ไขรายการ"], ["preview", "พรีวิวก่อนเผยแพร่"], ["stats", "สถิติ"]] as const).map(([k, label]) =>
          <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={view === k ? "sp-btn-gold" : "sp-btn-outline"}>{label}</button>)}
      </nav>

      {view === "edit" && <section className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="sp-btn-outline" onClick={add} disabled={busy || missing || draft.length >= 60}>+ เพิ่มผู้สนับสนุน</button>
          <button type="button" className="sp-btn-outline" onClick={importSheet} disabled={busy || missing}>นำเข้ารายการใหม่จากชีต TGS</button>
          <button type="button" className="sp-btn-outline" onClick={() => void save()} disabled={busy || missing || !dirty}>{busy ? "กำลังบันทึก…" : "บันทึกฉบับร่าง"}</button>
          <button type="button" className="sp-btn-gold" onClick={publish} disabled={busy || missing || (!dirty && !changedFromLive)}>เผยแพร่ขึ้นเว็บไซต์</button>
          <button type="button" className="sp-btn-outline" onClick={load} disabled={busy}>โหลดล่าสุด</button>
        </div>
        <ol className="space-y-2">
          {draft.map((s, i) => <SponsorEditor key={s.id} s={s} index={i} total={draft.length} open={openId === s.id}
            onToggle={() => setOpenId(openId === s.id ? null : s.id)} onPatch={p => patch(s.id, p)} onMove={d => move(i, d)} onRemove={() => remove(s)} />)}
        </ol>
        {!draft.length && !missing && <p className="gt-card p-4">ยังไม่มีรายการ — กด “เพิ่มผู้สนับสนุน” หรือ “นำเข้ารายการใหม่จากชีต TGS”</p>}
      </section>}

      {view === "preview" && <section className="space-y-4">
        <p className="sp-note-ok">พรีวิวฉบับร่าง (รวมที่ยังไม่บันทึก) · แสดงเฉพาะรายการที่เปิดอยู่และอยู่ในช่วงเวลาแสดงผล ณ ตอนนี้ · การกดในพรีวิวไม่นับสถิติ</p>
        <h2 className="text-lg font-bold">แถบผู้สนับสนุนท้ายทุกหน้า</h2>
        {draft.filter(s => isShowing(s)).length ? <SponsorBand items={draft.filter(s => isShowing(s))} preview /> : <p className="gt-card p-4">ไม่มีรายการที่จะแสดงตอนนี้</p>}
        <h2 className="text-lg font-bold">หน้ารวมผู้สนับสนุน</h2>
        <div className="sp-page sp-page-preview"><SponsorDirectory items={draft} preview /></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="sp-btn-gold" onClick={publish} disabled={busy || missing || (!dirty && !changedFromLive)}>เผยแพร่ขึ้นเว็บไซต์</button></div>
      </section>}

      {view === "stats" && <Stats sponsors={draft.length ? draft : published} disabled={missing} />}
    </div>
  );
}

function SponsorEditor({ s, index, total, open, onToggle, onPatch, onMove, onRemove }: {
  s: Sponsor; index: number; total: number; open: boolean; onToggle: () => void;
  onPatch: (p: Partial<Sponsor>) => void; onMove: (d: -1 | 1) => void; onRemove: () => void;
}) {
  const [logoText, setLogoText] = useState(s.driveFileId ? `https://drive.google.com/file/d/${s.driveFileId}/view` : s.logo);
  const [logoNote, setLogoNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const live = isShowing(s);
  const applyLogo = (v: string) => {
    setLogoText(v);
    const r = logoFromInput(v);
    if (!r) { setLogoNote("ใส่ลิงก์ Google Drive, รหัสไฟล์ Drive หรือ URL รูปที่ขึ้นต้นด้วย https://"); return; }
    setLogoNote(""); onPatch({ logo: r.logo, driveFileId: r.driveFileId, fallback: r.driveFileId && r.driveFileId === s.driveFileId ? s.fallback : undefined });
  };
  async function upload(file: File) {
    const ext = ACCEPTED[file.type];
    if (!ext || file.size > 5 * 1024 * 1024) { setLogoNote("เลือกไฟล์ PNG, JPG หรือ WebP ขนาดไม่เกิน 5 MB (ใช้ไฟล์โลโก้ต้นฉบับ ไม่ใช่ภาพแคปหน้าจอ)"); return; }
    setUploading(true); setLogoNote("");
    const bucket = staffDb()!.storage.from("gt-site-assets");
    const path = `sponsor-logos/${crypto.randomUUID()}.${ext}`;
    const r = await bucket.upload(path, file, { contentType: file.type, upsert: false });
    setUploading(false);
    if (r.error) { setLogoNote("อัปโหลดไม่สำเร็จ กรุณาลองอีกครั้ง"); return; }
    const url = bucket.getPublicUrl(path).data.publicUrl;
    setLogoText(url); onPatch({ logo: url, driveFileId: undefined, fallback: undefined });
  }
  return (
    <li className={`sp-edit ${open ? "is-open" : ""}`}>
      <div className="sp-edit-row">
        <span className="sp-edit-no">{index + 1}</span>
        <span className="sp-edit-logo">{s.logo ? <SponsorLogo key={s.logo} src={s.logo} fallback={s.fallback} name={s.name || "โลโก้"} /> : <span className="sp-muted">ไม่มีโลโก้</span>}</span>
        <span className="sp-edit-name"><b>{s.name || "ผู้สนับสนุนใหม่"}</b>
          <small>{live ? "● แสดงอยู่" : s.enabled ? "◷ นอกช่วงเวลาแสดง" : "○ ปิดอยู่"}{s.sample ? ` · ${SAMPLE_LABEL}` : ""}</small></span>
        <span className="sp-edit-actions">
          <label className="sp-switch"><input type="checkbox" checked={s.enabled} onChange={e => onPatch({ enabled: e.target.checked })} /> แสดง</label>
          <button type="button" className="sp-mini" aria-label="เลื่อนขึ้น" disabled={index === 0} onClick={() => onMove(-1)}>↑</button>
          <button type="button" className="sp-mini" aria-label="เลื่อนลง" disabled={index === total - 1} onClick={() => onMove(1)}>↓</button>
          <button type="button" className="sp-mini" aria-expanded={open} onClick={onToggle}>{open ? "ปิด" : "แก้ไข"}</button>
        </span>
      </div>
      {open && <div className="sp-edit-form">
        <label>ชื่อผู้สนับสนุน *<input className={input} maxLength={120} value={s.name} onChange={e => onPatch({ name: e.target.value })} /></label>
        <label>โลโก้ * (ลิงก์ Google Drive / URL รูป)<input className={input} value={logoText} onChange={e => applyLogo(e.target.value)} placeholder="https://drive.google.com/file/d/…/view" /></label>
        <div className="sp-edit-upload">
          <label className="sp-btn-outline">{uploading ? "กำลังอัปโหลด…" : "อัปโหลดไฟล์โลโก้ใหม่"}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={uploading} onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} /></label>
          {logoNote && <span className="sp-note-bad">{logoNote}</span>}
        </div>
        <label>เว็บไซต์ Official<input className={input} value={s.website} onChange={e => onPatch({ website: e.target.value })} onBlur={e => onPatch({ website: safeHttps(e.target.value) })} placeholder="https://" /></label>
        <label>เพจ Facebook<input className={input} value={s.facebook ?? ""} onChange={e => onPatch({ facebook: e.target.value })} onBlur={e => onPatch({ facebook: safeHttps(e.target.value) || undefined })} placeholder="https://www.facebook.com/…" /></label>
        <label>ติดต่อแอดมิน (LINE)<input className={input} value={s.line ?? ""} onChange={e => onPatch({ line: e.target.value })} onBlur={e => onPatch({ line: safeHttps(e.target.value) || undefined })} placeholder="https://lin.ee/…" /></label>
        <label>วิดีโอ (YouTube / Facebook / Vimeo)<input className={input} value={s.video} onChange={e => onPatch({ video: e.target.value })} onBlur={e => onPatch({ video: safeHttps(e.target.value) })} placeholder="https://www.youtube.com/watch?v=…" /></label>
        <label className="sm:col-span-2">เกี่ยวกับบริษัท<textarea className={area} maxLength={3000} value={s.description} onChange={e => onPatch({ description: e.target.value })} /></label>
        <label>สินค้า<textarea className={area} maxLength={2000} value={s.products} onChange={e => onPatch({ products: e.target.value })} /></label>
        <label>บริการ<textarea className={area} maxLength={2000} value={s.services} onChange={e => onPatch({ services: e.target.value })} /></label>
        <label>เริ่มแสดง (เวลาไทย · เว้นว่าง = ทันที)<input type="datetime-local" className={input} value={toLocal(s.startsAt)} onChange={e => onPatch({ startsAt: fromLocal(e.target.value) })} /></label>
        <label>สิ้นสุดการแสดง (เว้นว่าง = ไม่มีกำหนด)<input type="datetime-local" className={input} value={toLocal(s.endsAt)} onChange={e => onPatch({ endsAt: fromLocal(e.target.value) })} /></label>
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          {s.sample && <label className="sp-switch"><input type="checkbox" checked={!!s.sample} onChange={e => onPatch({ sample: e.target.checked })} /> ติดป้าย “{SAMPLE_LABEL}”</label>}
          {s.source && <span className="sp-muted text-sm">ที่มา: {s.source}</span>}
          <button type="button" className="sp-btn-danger ml-auto" onClick={onRemove}>ลบรายการนี้</button>
        </div>
      </div>}
    </li>
  );
}

function Stats({ sponsors, disabled }: { sponsors: Sponsor[]; disabled: boolean }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<{ from: string; rows: Stat[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (disabled) return;
    let live = true;
    void staffDb()!.rpc("gt_sponsor_stats_summary_v1", { p_days: days }).then(r => {
      if (!live) return;
      if (r.error) setError("โหลดสถิติไม่ได้: " + r.error.message); else { setError(""); setData(r.data as { from: string; rows: Stat[] }); }
    });
    return () => { live = false; };
  }, [days, disabled]);
  const byId = new Map<string, Record<Stat["kind"], number>>();
  for (const r of data?.rows ?? []) { const m = byId.get(r.id) ?? { impression: 0, detail: 0, website: 0, video: 0 }; m[r.kind] = Number(r.n); byId.set(r.id, m); }
  const names = new Map([...SAMPLE_SPONSORS, ...sponsors].map(s => [s.id, s.name]));
  const ids = [...new Set([...sponsors.map(s => s.id), ...byId.keys()])];
  const total = (k: Stat["kind"]) => ids.reduce((a, id) => a + (byId.get(id)?.[k] ?? 0), 0);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[7, 30, 90, 365].map(d => <button key={d} type="button" aria-pressed={days === d} className={days === d ? "sp-btn-gold" : "sp-btn-outline"} onClick={() => setDays(d)}>{d === 365 ? "1 ปี" : `${d} วัน`}</button>)}
      </div>
      <p className="sp-muted text-sm">นับต่อครั้ง (คนเดิมดูซ้ำนับเพิ่ม) · การแสดงโลโก้ = จำนวนครั้งที่หน้าเว็บแสดงแถบ/หน้ารวมผู้สนับสนุน · กดลิงก์ = กดปุ่มเว็บไซต์ เพจ Facebook หรือ LINE · วิดีโอ = กดเล่นวิดีโอ{data ? ` · ตั้งแต่ ${new Date(data.from).toLocaleDateString("th-TH", { dateStyle: "medium" })}` : ""}</p>
      {disabled && <p className="sp-note-bad">สถิติจะเริ่มนับเมื่อสร้างตารางในฐานข้อมูลเสร็จ</p>}
      {error && <p className="sp-note-bad">{error}</p>}
      <div className="sp-stat-cards">
        {([["impression", "การแสดงโลโก้"], ["detail", "กดดูรายละเอียด"], ["website", "กดลิงก์เว็บ/เพจ/LINE"], ["video", "ดูวิดีโอ"]] as const).map(([k, l]) =>
          <div key={k} className="sp-stat"><span>{l}</span><b>{total(k).toLocaleString("th-TH")}</b></div>)}
      </div>
      <div className="overflow-x-auto"><table className="sp-table">
        <thead><tr><th>ผู้สนับสนุน</th><th>แสดงโลโก้</th><th>ดูรายละเอียด</th><th>กดลิงก์</th><th>ดูวิดีโอ</th></tr></thead>
        <tbody>{ids.map(id => { const m = byId.get(id); return <tr key={id}><td>{names.get(id) ?? id}</td><td>{(m?.impression ?? 0).toLocaleString("th-TH")}</td><td>{(m?.detail ?? 0).toLocaleString("th-TH")}</td><td>{(m?.website ?? 0).toLocaleString("th-TH")}</td><td>{(m?.video ?? 0).toLocaleString("th-TH")}</td></tr>; })}</tbody>
      </table></div>
    </section>
  );
}
