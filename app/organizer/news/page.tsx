"use client";
/* eslint-disable @next/next/no-img-element -- admin thumbnails of uploaded/Drive images */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import Gate from "../_lib/Gate";
import { isPlatformAdmin, staffDb, useStaff } from "../_lib/staff";
import NewsArticle from "@/components/NewsArticle";
import { thaiDate } from "@/lib/division-display";
import {
  CATEGORY_LABEL, DEFAULT_COVER, NEWS_COLUMNS, STATUS_LABEL, imageFromInput, linkFromInput, normalizePost, postHref, sortPosts,
  type NewsCategory, type NewsPost, type NewsSection, type NewsStatus,
} from "@/lib/site-news-posts";

// จัดการข่าวสาร (18 ธ.ค. 2569) — เจ้าของระบบเท่านั้น · เพิ่ม แก้ไข ลบ ซ่อน ปักหมุด เผยแพร่ เปลี่ยนภาพปก ดูตัวอย่าง
// ภาพอัปโหลดเก็บใน gt-site-assets/news/<ปี>/<รหัสข่าว>/ · หน้าเว็บอัปเดตเองภายใน ~1 นาที ไม่ต้อง deploy

const field = "min-h-11 w-full rounded-xl border border-[var(--gt-line)] bg-white px-3 text-base";
const area = "min-h-28 w-full rounded-xl border border-[var(--gt-line)] bg-white px-3 py-2 text-base leading-relaxed";
const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
type Draft = Omit<NewsPost, "published_at" | "deleted_at" | "updated_at" | "legacy_key"> & { isNew: boolean };
const blankSection = (): NewsSection => ({ heading: "", text: "", image: "", image_alt: "" });
const blank = (): Draft => ({
  id: crypto.randomUUID(), isNew: true, title: "", summary: "", body: "", sections: [], category: "announcement", news_date: today(),
  link_url: "", link_label: "", cover_url: "", cover_alt: "", status: "draft", pinned: false,
});

export default function NewsAdminPage() {
  return <Gate><NewsAdmin /></Gate>;
}

/** Shrink to ≤2000px WebP in the browser so files stay small and tidy; fall back to the original file. */
async function toWebp(file: File): Promise<{ blob: Blob; ext: string; type: string }> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, "image/webp", 0.88));
    if (blob && blob.type === "image/webp") return { blob, ext: "webp", type: "image/webp" };
  } catch { /* use original */ }
  const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as Record<string, string>)[file.type];
  if (!ext) throw new Error("รองรับเฉพาะไฟล์ภาพ JPG, PNG หรือ WebP");
  return { blob: file, ext, type: file.type };
}

function NewsAdmin() {
  const staff = useStaff();
  const allowed = isPlatformAdmin(staff);
  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [filter, setFilter] = useState<"all" | NewsStatus>("all");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [backup, setBackup] = useState<{ last: string | null; items: Map<string, Backup> } | null>(null);

  const load = useCallback(async () => {
    const r = await staffDb()!.from("gt_site_news_v1").select(NEWS_COLUMNS).is("deleted_at", null).limit(1000);
    if (r.error) { setNote({ text: "เปิดรายการข่าวไม่ได้: " + r.error.message, bad: true }); return; }
    setPosts(sortPosts((r.data ?? []).map(x => normalizePost(x as Record<string, unknown>))));
    const b = await staffDb()!.rpc("gt_admin_news_backup_v1");
    if (!b.error && b.data) {
      const d = b.data as { last_backup_at: string | null; items: Backup[] };
      setBackup({ last: d.last_backup_at, items: new Map(d.items.map(i => [i.news_id, i])) });
    }
  }, []);
  useEffect(() => { if (allowed) queueMicrotask(load); }, [allowed, load]);

  const counts = useMemo(() => ({ all: posts.length, published: posts.filter(p => p.status === "published").length, draft: posts.filter(p => p.status === "draft").length, hidden: posts.filter(p => p.status === "hidden").length }), [posts]);
  if (!allowed) return <p className="gt-card mt-6 p-6 text-center">หน้านี้สำหรับเจ้าของระบบเท่านั้น</p>;

  async function patch(p: NewsPost, values: Partial<NewsPost>, done: string) {
    setBusy(true); setNote(null);
    const r = await staffDb()!.from("gt_site_news_v1").update(values).eq("id", p.id).select("id");
    setBusy(false);
    if (r.error || !r.data?.length) { setNote({ text: "บันทึกไม่สำเร็จ: " + (r.error?.message ?? "ไม่มีสิทธิ์"), bad: true }); return; }
    setNote({ text: done + " · หน้าเว็บจะอัปเดตภายในประมาณ 1 นาที" });
    await load();
  }

  async function save(d: Draft, status: NewsStatus) {
    const title = d.title.trim();
    if (title.length < 3) { setNote({ text: "กรุณาใส่หัวข้อข่าว (อย่างน้อย 3 ตัวอักษร)", bad: true }); return; }
    const link = linkFromInput(d.link_url ?? ""), cover = imageFromInput(d.cover_url ?? "");
    if (link === null) { setNote({ text: "ลิงก์อ่านเพิ่มเติมต้องขึ้นต้นด้วย https:// หรือ / (หน้าในเว็บ)", bad: true }); return; }
    if (cover === null) { setNote({ text: "ภาพปกต้องเป็นไฟล์ที่อัปโหลด ลิงก์ Google Drive หรือลิงก์ https://", bad: true }); return; }
    const twin = posts.find(p => p.id !== d.id && sameTitle(p.title, title));
    if (twin && !confirm(`มีข่าวหัวข้อเดียวกันอยู่แล้ว (“${twin.title}” · ${STATUS_LABEL[twin.status]})\nต้องการบันทึกข่าวนี้ต่อหรือไม่?`)) return;
    const sections: NewsSection[] = [];
    for (const s of d.sections) {
      const image = imageFromInput(s.image);
      if (image === null) { setNote({ text: `ภาพในหัวข้อ "${s.heading || "ไม่มีชื่อ"}" ใช้ไม่ได้`, bad: true }); return; }
      if (s.heading.trim() || s.text.trim() || image) sections.push({ heading: s.heading.trim(), text: s.text.trim(), image, image_alt: s.image_alt.trim() });
    }
    const row = {
      title, summary: d.summary.trim(), body: d.body.trim(), sections, category: d.category, news_date: d.news_date || today(),
      link_url: link || null, link_label: (d.link_label ?? "").trim() || null, cover_url: cover || null, cover_alt: (d.cover_alt ?? "").trim() || null,
      status, pinned: d.pinned,
    };
    setBusy(true); setNote(null);
    const db = staffDb()!.from("gt_site_news_v1");
    const r = d.isNew ? await db.insert({ id: d.id, ...row }).select("id") : await db.update(row).eq("id", d.id).select("id");
    setBusy(false);
    if (r.error || !r.data?.length) { setNote({ text: "บันทึกไม่สำเร็จ: " + (r.error?.message ?? "ไม่มีสิทธิ์"), bad: true }); return; }
    setEdit(null); setPreview(false);
    setNote({ text: status === "published" ? "เผยแพร่ข่าวแล้ว · หน้าเว็บจะแสดงภายในประมาณ 1 นาที" : status === "hidden" ? "บันทึกแล้ว (ซ่อนอยู่)" : "บันทึกฉบับร่างแล้ว (ยังไม่แสดงบนเว็บ)" });
    await load();
  }

  const shown = posts.filter(p => filter === "all" || p.status === filter);
  const dupOf = duplicates(posts);
  async function retry(p: NewsPost) {
    setBusy(true); setNote(null);
    const r = await staffDb()!.rpc("gt_admin_news_backup_retry_v1", { p_news: p.id });
    setBusy(false);
    setNote(r.error ? { text: "สั่งลองใหม่ไม่สำเร็จ: " + r.error.message, bad: true } : { text: "ใส่คิวสำรองใหม่แล้ว · ตัวสำรองจะทำงานภายในประมาณ 5 นาที" });
    await load();
  }
  async function copyLink(p: NewsPost) {
    const url = location.origin + postHref(p);
    try { await navigator.clipboard.writeText(url); setNote({ text: "คัดลอกลิงก์ข่าวแล้ว: " + url }); }
    catch { prompt("คัดลอกลิงก์ข่าว", url); }
  }
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-3 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border-2 border-[#d6ac4c] bg-[linear-gradient(135deg,#0a2759,#1459a8)] p-5 text-white">
        <div>
          <p className="text-sm text-[#ffdf89]">ผู้ดูแลระบบ</p>
          <h1 className="text-2xl font-extrabold !text-white">จัดการข่าวสาร</h1>
          <p className="text-sm text-blue-100">เพิ่ม แก้ไข ซ่อน ปักหมุด เผยแพร่ข่าวได้เอง · ข่าวสรุปผล/รับสมัคร/ดั้งใหม่ ยังขึ้นอัตโนมัติเหมือนเดิม</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => { setEdit(blank()); setPreview(false); setNote(null); }} className="gt-gold-btn inline-flex min-h-11 items-center px-4 font-bold">+ เพิ่มข่าวใหม่</button>
          <Link href="/news" target="_blank" className="inline-flex min-h-11 items-center rounded-xl border border-white/60 px-4 font-semibold !text-white">เปิดหน้าข่าว ↗</Link>
        </div>
      </header>

      {note && <p role={note.bad ? "alert" : "status"} className={`rounded-xl border-2 p-3 font-semibold ${note.bad ? "border-red-300 bg-red-50 text-red-800" : "border-green-300 bg-green-50 text-green-800"}`}>{note.text}</p>}

      {edit ? <Editor d={edit} set={setEdit} preview={preview} setPreview={setPreview} busy={busy} setBusy={setBusy} setNote={setNote} onSave={save} onCancel={() => { setEdit(null); setPreview(false); }} />
        : <section className="space-y-3">
          <div className="site-operation-nav" role="group" aria-label="กรองสถานะ">
            {(["all", "published", "draft", "hidden"] as const).map(k => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === "all" ? "ทั้งหมด" : STATUS_LABEL[k]} ({counts[k]})</button>)}
          </div>
          <BackupBanner backup={backup} />
          {dupOf.size > 0 && <p role="alert" className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 font-semibold text-amber-900">⚠️ พบข่าวที่อาจซ้ำกัน {dupOf.size} รายการ (หัวข้อหรือภาพปกเดียวกัน) — ตรวจรายการที่มีป้าย “อาจซ้ำ” แล้วลบหรือซ่อนรายการที่ไม่ใช้</p>}
          {!shown.length && <p className="gt-card p-8 text-center">ยังไม่มีข่าวในหมวดนี้ — กด “+ เพิ่มข่าวใหม่”</p>}
          {shown.map(p => <article key={p.id} className="gt-card grid gap-3 p-3 sm:grid-cols-[180px_1fr]">
            <img src={p.cover_url || DEFAULT_COVER} alt="" className="aspect-video w-full rounded-xl border border-[var(--gt-line)] bg-blue-50 object-cover" />
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`rounded-full px-3 py-0.5 font-bold ${p.status === "published" ? "bg-green-100 text-green-800" : p.status === "draft" ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700"}`}>{STATUS_LABEL[p.status]}</span>
                {p.pinned && <span className="rounded-full bg-[#ffe27a] px-3 py-0.5 font-bold text-[#0b3a8c]">📌 ปักหมุด</span>}
                <span className="rounded-full bg-blue-50 px-3 py-0.5 text-blue-900">{CATEGORY_LABEL[p.category]}</span>
                <span className="text-slate-600">{thaiDate(p.news_date)}</span>
                <BackupChip b={backup?.items.get(p.id)} />
                {dupOf.has(p.id) && <span className="rounded-full bg-amber-200 px-3 py-0.5 font-bold text-amber-900">⚠️ อาจซ้ำกับ “{dupOf.get(p.id)}”</span>}
              </div>
              <h2 className="text-lg font-bold leading-snug text-[#0b2f66]">{p.title}</h2>
              {p.summary && <p className="line-clamp-2 text-sm text-slate-600">{p.summary}</p>}
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} className="gt-cta-btn min-h-11 px-4 font-semibold" onClick={() => { setEdit({ ...p, link_url: p.link_url ?? "", link_label: p.link_label ?? "", cover_url: p.cover_url ?? "", cover_alt: p.cover_alt ?? "", isNew: false }); setPreview(false); setNote(null); }}>แก้ไข</button>
                {p.status !== "published"
                  ? <button disabled={busy} className="gt-gold-btn min-h-11 px-4 font-semibold" onClick={() => patch(p, { status: "published" }, "เผยแพร่แล้ว")}>เผยแพร่</button>
                  : <button disabled={busy} className="gt-outline-btn min-h-11 px-4 font-semibold" onClick={() => patch(p, { status: "hidden" }, "ซ่อนข่าวแล้ว")}>ซ่อน</button>}
                <button disabled={busy} className="gt-outline-btn min-h-11 px-4 font-semibold" onClick={() => patch(p, { pinned: !p.pinned }, p.pinned ? "เลิกปักหมุดแล้ว" : "ปักหมุดแล้ว (แสดงเป็นข่าวแรก)")}>{p.pinned ? "เลิกปักหมุด" : "📌 ปักหมุด"}</button>
                {p.status === "published" && <Link href={postHref(p)} target="_blank" className="gt-outline-btn inline-flex min-h-11 items-center px-4 font-semibold">ดูบนเว็บ ↗</Link>}
                <button disabled={busy} className="gt-outline-btn min-h-11 px-4 font-semibold" onClick={() => copyLink(p)}>🔗 คัดลอกลิงก์</button>
                {(() => { const b = backup?.items.get(p.id); const href = b?.folder_id ? `https://drive.google.com/drive/folders/${b.folder_id}` : p.cover_url || null;
                  return href && <a href={href} target="_blank" rel="noopener noreferrer" className="gt-outline-btn inline-flex min-h-11 items-center px-4 font-semibold">{b?.folder_id ? "📁 เปิดภาพใน Drive ↗" : "🖼 เปิดภาพต้นฉบับ ↗"}</a>; })()}
                {(backup?.items.get(p.id)?.failed ?? 0) > 0 && <button disabled={busy} className="min-h-11 rounded-xl border border-amber-400 bg-amber-50 px-4 font-semibold text-amber-900" onClick={() => retry(p)}>↻ ลองสำรองใหม่</button>}
                <button disabled={busy} className="min-h-11 rounded-xl border border-red-300 px-4 font-semibold text-red-700" onClick={() => { if (confirm(`ลบข่าว “${p.title}” ?\nข่าวจะหายจากหน้าเว็บและรายการนี้`)) void patch(p, { deleted_at: new Date().toISOString(), status: "hidden", pinned: false }, "ลบข่าวแล้ว"); }}>ลบ</button>
              </div>
            </div>
          </article>)}
        </section>}
    </div>
  );
}

function ImageField({ label, value, onChange, postId, busy, setBusy, setNote, name }: {
  label: string; value: string; onChange: (v: string) => void; postId: string; name: string;
  busy: boolean; setBusy: (b: boolean) => void; setNote: (n: { text: string; bad?: boolean } | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  async function upload(file: File) {
    setUploading(true); setBusy(true); setNote(null);
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error("ไฟล์ใหญ่เกิน 25MB");
      const img = await toWebp(file);
      if (img.blob.size > 6 * 1024 * 1024) throw new Error("ไฟล์ใหญ่เกิน 6MB หลังย่อขนาด");
      const path = `news/${new Date().getFullYear()}/${postId}/${name}-${Date.now().toString(36)}.${img.ext}`;
      const bucket = staffDb()!.storage.from("gt-site-assets");
      const r = await bucket.upload(path, img.blob, { contentType: img.type, upsert: false });
      if (r.error) throw new Error(r.error.message);
      onChange(bucket.getPublicUrl(path).data.publicUrl);
      setNote({ text: "อัปโหลดภาพแล้ว · กดบันทึกเพื่อใช้ภาพนี้" });
    } catch (e) { setNote({ text: "อัปโหลดไม่สำเร็จ: " + (e as Error).message, bad: true }); }
    setUploading(false); setBusy(false);
  }
  const shown = imageFromInput(value);
  return <div className="space-y-2">
    <span className="block font-semibold">{label}</span>
    <div className="flex flex-wrap items-start gap-3">
      {shown ? <img src={shown} alt="" className="h-24 w-40 rounded-lg border border-[var(--gt-line)] bg-blue-50 object-cover" /> : <span className="grid h-24 w-40 place-items-center rounded-lg border border-dashed border-[var(--gt-line)] text-sm text-slate-500">ยังไม่มีภาพ</span>}
      <div className="flex flex-col gap-2">
        <label className="gt-cta-btn inline-flex min-h-11 cursor-pointer items-center px-4 font-semibold">{uploading ? "กำลังอัปโหลด…" : value ? "เปลี่ยนภาพ (อัปโหลด)" : "อัปโหลดภาพ"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} /></label>
        {value && <button type="button" className="gt-outline-btn min-h-11 px-4" onClick={() => onChange("")}>นำภาพออก</button>}
      </div>
    </div>
    <input className={field} value={value} onChange={e => onChange(e.target.value)} placeholder="หรือวางลิงก์ภาพ / ลิงก์ Google Drive (03 NEWS & ARTICLES)" aria-label={label + " (ลิงก์)"} />
  </div>;
}

function Editor({ d, set, preview, setPreview, busy, setBusy, setNote, onSave, onCancel }: {
  d: Draft; set: (d: Draft) => void; preview: boolean; setPreview: (b: boolean) => void; busy: boolean; setBusy: (b: boolean) => void;
  setNote: (n: { text: string; bad?: boolean } | null) => void; onSave: (d: Draft, s: NewsStatus) => void; onCancel: () => void;
}) {
  const up = (v: Partial<Draft>) => set({ ...d, ...v });
  const sec = (i: number, v: Partial<NewsSection>) => up({ sections: d.sections.map((s, j) => j === i ? { ...s, ...v } : s) });
  const move = (i: number, by: number) => { const a = [...d.sections]; const [x] = a.splice(i, 1); a.splice(i + by, 0, x); up({ sections: a }); };
  const previewPost = { ...d, cover_url: imageFromInput(d.cover_url ?? "") || null, link_url: linkFromInput(d.link_url ?? "") || null, sections: d.sections.map(s => ({ ...s, image: imageFromInput(s.image) || "" })) };
  const actions = <div className="flex flex-wrap gap-2">
    <button disabled={busy} className="gt-gold-btn min-h-12 px-5 font-bold" onClick={() => onSave(d, "published")}>{d.status === "published" ? "บันทึก (เผยแพร่อยู่)" : "บันทึกและเผยแพร่"}</button>
    {d.status !== "published" && <button disabled={busy} className="gt-cta-btn min-h-12 px-5 font-semibold" onClick={() => onSave(d, d.status === "hidden" ? "hidden" : "draft")}>บันทึก{d.status === "hidden" ? " (ซ่อนไว้)" : "ฉบับร่าง"}</button>}
    {d.status === "published" && <button disabled={busy} className="gt-outline-btn min-h-12 px-5 font-semibold" onClick={() => onSave(d, "hidden")}>บันทึกและซ่อน</button>}
    <button disabled={busy} className="gt-outline-btn min-h-12 px-5 font-semibold" onClick={() => setPreview(!preview)}>{preview ? "กลับไปแก้ไข" : "👁 ดูตัวอย่างก่อนเผยแพร่"}</button>
    <button disabled={busy} className="min-h-12 px-4 text-slate-600 underline" onClick={onCancel}>ยกเลิก</button>
  </div>;
  if (preview) return <section className="space-y-4">{actions}<NewsArticle post={previewPost} preview />{actions}</section>;
  return <section className="gt-card space-y-5 p-4 sm:p-6">
    <h2 className="text-xl font-bold text-[#0b2f66]">{d.isNew ? "เพิ่มข่าวใหม่" : "แก้ไขข่าว"}</h2>
    <label className="block space-y-1"><span className="font-semibold">หัวข้อข่าว *</span><input className={field} value={d.title} maxLength={200} onChange={e => up({ title: e.target.value })} placeholder="เช่น เปิดรับสมัคร…" /></label>
    <div className="grid gap-4 sm:grid-cols-3">
      <label className="block space-y-1"><span className="font-semibold">วันที่ข่าว</span><input type="date" className={field} value={d.news_date} onChange={e => up({ news_date: e.target.value })} /></label>
      <label className="block space-y-1"><span className="font-semibold">ประเภทข่าว</span><select className={field} value={d.category} onChange={e => up({ category: e.target.value as NewsCategory })}>{(Object.keys(CATEGORY_LABEL) as NewsCategory[]).map(k => <option key={k} value={k}>{CATEGORY_LABEL[k]}</option>)}</select></label>
      <label className="flex items-center gap-3 self-end rounded-xl border border-[var(--gt-line)] p-3"><input type="checkbox" className="size-5" checked={d.pinned} onChange={e => up({ pinned: e.target.checked })} /><span className="font-semibold">📌 ปักหมุดไว้บนสุด</span></label>
    </div>
    <label className="block space-y-1"><span className="font-semibold">สรุปสั้น (แสดงบนการ์ดข่าว)</span><textarea className={area} rows={2} maxLength={600} value={d.summary} onChange={e => up({ summary: e.target.value })} /></label>
    <ImageField label="ภาพปก" name="cover" value={d.cover_url ?? ""} onChange={v => up({ cover_url: v })} postId={d.id} busy={busy} setBusy={setBusy} setNote={setNote} />
    <label className="block space-y-1"><span className="font-semibold">คำอธิบายภาพปก (สำหรับผู้พิการทางสายตา)</span><input className={field} value={d.cover_alt ?? ""} maxLength={300} onChange={e => up({ cover_alt: e.target.value })} /></label>
    <label className="block space-y-1"><span className="font-semibold">รายละเอียด</span><textarea className={area} rows={6} maxLength={20000} value={d.body} onChange={e => up({ body: e.target.value })} placeholder="ขึ้นบรรทัดใหม่ = ย่อหน้าใหม่" /></label>

    <fieldset className="space-y-3 rounded-2xl border-2 border-[#e3c477] p-3 sm:p-4">
      <legend className="px-2 font-bold text-[#0b3a8c]">หัวข้อย่อย + ภาพประกอบ (ภาพจะวางสลับซ้าย–ขวาอัตโนมัติ)</legend>
      {d.sections.map((s, i) => <div key={i} className="space-y-3 rounded-xl border border-[var(--gt-line)] bg-[#f5f9ff] p-3">
        <div className="flex flex-wrap items-center gap-2"><strong>หัวข้อที่ {i + 1}</strong>
          <button type="button" className="gt-outline-btn min-h-10 px-3" disabled={i === 0} onClick={() => move(i, -1)}>↑ ขึ้น</button>
          <button type="button" className="gt-outline-btn min-h-10 px-3" disabled={i === d.sections.length - 1} onClick={() => move(i, 1)}>↓ ลง</button>
          <button type="button" className="ml-auto min-h-10 rounded-xl border border-red-300 px-3 text-red-700" onClick={() => up({ sections: d.sections.filter((_, j) => j !== i) })}>นำหัวข้อนี้ออก</button></div>
        <input className={field} value={s.heading} maxLength={150} onChange={e => sec(i, { heading: e.target.value })} placeholder="ชื่อหัวข้อ" aria-label={`ชื่อหัวข้อที่ ${i + 1}`} />
        <textarea className={area} rows={3} value={s.text} onChange={e => sec(i, { text: e.target.value })} placeholder="ข้อความ" aria-label={`ข้อความหัวข้อที่ ${i + 1}`} />
        <ImageField label="ภาพประกอบ (ไม่ใส่ก็ได้)" name={`section-${i + 1}`} value={s.image} onChange={v => sec(i, { image: v })} postId={d.id} busy={busy} setBusy={setBusy} setNote={setNote} />
      </div>)}
      {d.sections.length < 20 && <button type="button" className="gt-outline-btn min-h-11 px-4 font-semibold" onClick={() => up({ sections: [...d.sections, blankSection()] })}>+ เพิ่มหัวข้อย่อย</button>}
    </fieldset>

    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-1"><span className="font-semibold">ลิงก์อ่านเพิ่มเติม (ไม่ใส่ก็ได้)</span><input className={field} value={d.link_url ?? ""} onChange={e => up({ link_url: e.target.value })} placeholder="/elo-rating หรือ https://…" /></label>
      <label className="block space-y-1"><span className="font-semibold">ข้อความบนปุ่มลิงก์</span><input className={field} value={d.link_label ?? ""} maxLength={60} onChange={e => up({ link_label: e.target.value })} placeholder="อ่านเพิ่มเติม" /></label>
    </div>
    <p className="text-sm text-slate-600">ภาพที่อัปโหลดย่อเป็น WebP อัตโนมัติ และเก็บเป็นระเบียบในคลังภาพเว็บไซต์ news/ปี/รหัสข่าว · ภาพที่อยู่ใน Google Drive (แชร์ “ทุกคนที่มีลิงก์”) วางลิงก์ได้เลย</p>
    {actions}
  </section>;
}

type Backup = { news_id: string; total: number; done: number; failed: number; pending: number; folder_id: string | null; cover_file_id: string | null; error: string | null };

const normTitle = (t: string) => t.replace(/[\s"'“”‘’!?.,:;()\-–—]/g, "").toLowerCase();
function sameTitle(a: string, b: string) { return normTitle(a) === normTitle(b); }
/** Posts sharing a title or a cover image with another post → id → the other post's title. */
function duplicates(posts: NewsPost[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of posts) for (const b of posts) {
    if (a.id === b.id || out.has(a.id)) continue;
    if (sameTitle(a.title, b.title) || (a.cover_url && a.cover_url === b.cover_url)) out.set(a.id, b.title);
  }
  return out;
}

function BackupChip({ b }: { b?: Backup }) {
  if (!b || b.total === 0) return <span className="rounded-full bg-slate-100 px-3 py-0.5 text-slate-600">ไม่มีภาพให้สำรอง</span>;
  if (b.failed > 0) return <span title={b.error ?? ""} className="rounded-full bg-red-100 px-3 py-0.5 font-bold text-red-800">Drive: สำรองไม่สำเร็จ {b.failed} ภาพ</span>;
  if (b.done >= b.total) return <span className="rounded-full bg-green-100 px-3 py-0.5 font-bold text-green-800">Drive: สำรองครบ {b.done}/{b.total} ✓</span>;
  return <span className="rounded-full bg-sky-100 px-3 py-0.5 font-bold text-sky-800">Drive: รอสำรอง {b.total - b.done} ภาพ</span>;
}

function BackupBanner({ backup }: { backup: { last: string | null; items: Map<string, Backup> } | null }) {
  if (!backup) return null;
  const waiting = [...backup.items.values()].reduce((n, b) => n + Math.max(0, b.total - b.done), 0);
  if (!waiting) return <p className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm text-green-900">✓ ภาพข่าวทั้งหมดสำรองไว้ใน Google Drive (03 NEWS &amp; ARTICLES) แล้ว</p>;
  return <p className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900">
    ภาพรอสำรองเข้า Google Drive {waiting} ภาพ · {backup.last ? `สำรองล่าสุด ${new Date(backup.last).toLocaleString("th-TH")}` : "ตัวสำรองยังไม่เคยทำงาน"}
    {" — ถ้าเกินครึ่งชั่วโมงแล้วยังไม่ขึ้น ให้ตรวจตัวสำรอง (Apps Script setupNews) ตามคู่มือ docs/NEWS_WORKFLOW_V2.md"} · ข่าวบนเว็บแสดงตามปกติระหว่างรอ
  </p>;
}
