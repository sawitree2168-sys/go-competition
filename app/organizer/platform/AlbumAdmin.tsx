"use client";
/* Owner tool: อัลบั้มภาพการแข่งขัน — add / edit / hide album cards (cover, event name, date, Google Drive folder link). */
import { useCallback, useEffect, useState } from "react";
import { SectionHeading } from "@/components/SiteDesign";
import AlbumCard from "@/components/AlbumCard";
import { DRIVE_URL, albumDate, type Album } from "@/lib/photo-albums-shared";
import { staffDb } from "../_lib/staff";

const ACCEPTED = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const FIELD = "mt-1 block min-h-11 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface)] px-3";
type Row = Album & { published: boolean; sort_order: number };
const EMPTY = { id: "", title: "", event_date: "", cover_url: "", drive_url: "", published: true };

export default function AlbumAdmin() {
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [events, setEvents] = useState<{ title: string; date: string | null }[]>([]);

  const fetchRows = useCallback(async () => {
    const r = await staffDb()!.from("gt_photo_albums_v1").select("id,title,event_date,cover_url,drive_url,published,sort_order")
      .order("event_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
    return (r.data ?? []) as Row[];
  }, []);
  useEffect(() => {
    let live = true;
    void fetchRows().then(r => { if (live) setRows(r); });
    const db = staffDb()!;
    void Promise.all([db.rpc("gt_history_event_list_v1"), db.from("gt_tournaments").select("title,event_date").eq("published", true)]).then(([h, t]) => {
      if (!live) return;
      const seen = new Set<string>(), out: { title: string; date: string | null }[] = [];
      for (const e of [...((t.data ?? []) as { title: string; event_date: string | null }[]), ...((h.data ?? []) as { title: string; event_date: string | null }[])]) {
        const k = `${e.title}|${e.event_date}`;
        if (!seen.has(k)) { seen.add(k); out.push({ title: e.title, date: e.event_date }); }
      }
      setEvents(out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")));
    });
    return () => { live = false; };
  }, [fetchRows]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function edit(r: Row) {
    setForm({ id: r.id, title: r.title, event_date: r.event_date ?? "", cover_url: r.cover_url ?? "", drive_url: r.drive_url, published: r.published });
    setFile(null); setPreview(""); setMsg(null);
    document.getElementById("album-admin")?.scrollIntoView({ behavior: "smooth" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const db = staffDb();
    if (!db) return;
    const title = form.title.trim(), drive = form.drive_url.trim();
    if (title.length < 2) return setMsg({ text: "กรุณาใส่ชื่องาน", bad: true });
    if (!DRIVE_URL.test(drive)) return setMsg({ text: "ลิงก์ต้องเป็นโฟลเดอร์ Google Drive (ขึ้นต้นด้วย https://drive.google.com/)", bad: true });
    setBusy(true); setMsg(null);
    try {
      let cover = form.cover_url.trim() || null;
      if (file) {
        const ext = ACCEPTED[file.type as keyof typeof ACCEPTED];
        if (!ext || file.size > 6 * 1024 * 1024) throw new Error("ภาพปกต้องเป็น JPG, PNG หรือ WebP ขนาดไม่เกิน 6 MB");
        const path = `photo-albums/${crypto.randomUUID()}.${ext}`;
        const bucket = db.storage.from("gt-site-assets");
        const up = await bucket.upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw new Error("อัปโหลดภาพปกไม่ได้ กรุณาลองอีกครั้ง");
        cover = bucket.getPublicUrl(path).data.publicUrl;
      }
      const values = { title, event_date: form.event_date || null, cover_url: cover, drive_url: drive, published: form.published, updated_at: new Date().toISOString() };
      const r = form.id ? await db.from("gt_photo_albums_v1").update(values).eq("id", form.id) : await db.from("gt_photo_albums_v1").insert(values);
      if (r.error) throw new Error("บันทึกไม่ได้ กรุณาตรวจข้อมูลแล้วลองอีกครั้ง");
      setMsg({ text: form.id ? "บันทึกการแก้ไขแล้ว • หน้าเว็บอัปเดตภายในประมาณ 1 นาที" : "เพิ่มอัลบั้มแล้ว • หน้าเว็บอัปเดตภายในประมาณ 1 นาที" });
      setForm(EMPTY); setFile(null); setPreview("");
      setRows(await fetchRows());
    } catch (cause) {
      setMsg({ text: cause instanceof Error ? cause.message : "บันทึกไม่ได้", bad: true });
    } finally { setBusy(false); }
  }

  async function toggle(r: Row) {
    const res = await staffDb()!.from("gt_photo_albums_v1").update({ published: !r.published, updated_at: new Date().toISOString() }).eq("id", r.id);
    setMsg(res.error ? { text: "เปลี่ยนสถานะไม่ได้", bad: true } : { text: r.published ? `ซ่อน “${r.title}” แล้ว` : `แสดง “${r.title}” แล้ว` });
    setRows(await fetchRows());
  }

  const sample: Album = { id: "preview", title: form.title.trim() || "ชื่องาน", event_date: form.event_date || null, cover_url: preview || form.cover_url || null, drive_url: form.drive_url || "https://drive.google.com/" };

  return (
    <section id="album-admin" className="gt-card scroll-mt-4 space-y-4 p-5">
      <SectionHeading icon="gallery">อัลบั้มภาพการแข่งขัน</SectionHeading>
      <p className="rounded-xl bg-amber-50 p-3 text-sm">
        ก่อนวางลิงก์: ใน Google Drive คลิกขวาที่โฟลเดอร์ → <b>แชร์</b> → การเข้าถึงทั่วไป เลือก <b>“ทุกคนที่มีลิงก์”</b> สิทธิ์ <b>“ผู้มีสิทธิ์อ่าน”</b> → <b>คัดลอกลิงก์</b>
        (ผู้ชมจะดูและดาวน์โหลดได้ แต่แก้ไขหรือลบไม่ได้)
      </p>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <form onSubmit={save} className="space-y-3">
          <h3 className="font-bold">{form.id ? "แก้ไขอัลบั้ม" : "เพิ่มอัลบั้มใหม่"}</h3>
          <label className="block text-sm font-semibold">เลือกงานแข่งขัน (แนะนำ — อัลบั้มจะขึ้นในหน้างานนั้น หน้าข่าว และคลังโปสเตอร์ให้อัตโนมัติ)
            <select className={FIELD} value="" onChange={e => { const ev = events[Number(e.target.value)]; if (ev) setForm({ ...form, title: ev.title, event_date: ev.date ?? "" }); }}>
              <option value="">— เลือกจากรายการแข่งขันในระบบ —</option>
              {events.map((ev, i) => <option key={i} value={i}>{ev.title}{ev.date ? ` • ${albumDate(ev.date)}` : ""}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">ชื่องาน
            <input className={FIELD} maxLength={200} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="เช่น ZEER GO KYU WAR 2026" />
            <span className="mt-1 block font-normal text-[var(--gt-muted)]">ชื่องานและวันที่ต้องตรงกับในระบบ อัลบั้มจึงจะไปขึ้นในหน้างานนั้น</span>
          </label>
          <label className="block text-sm font-semibold">วันที่จัดงาน
            <input type="date" className={FIELD} value={form.event_date} onChange={e => setForm({ ...form, event_date: e.target.value })} />
          </label>
          <label className="block text-sm font-semibold">ลิงก์โฟลเดอร์ Google Drive
            <input className={FIELD} inputMode="url" value={form.drive_url} onChange={e => setForm({ ...form, drive_url: e.target.value })} placeholder="https://drive.google.com/drive/folders/…" />
          </label>
          <div className="space-y-2 text-sm">
            <p className="font-semibold">ภาพปก (ไม่บังคับ — ถ้าไม่ใส่ ใช้ภาพเทมเพลตของโนว่า)</p>
            <input type="file" accept={Object.keys(ACCEPTED).join(",")} onChange={e => {
              const f = e.target.files?.[0] ?? null; setFile(f); setPreview(f ? URL.createObjectURL(f) : "");
            }} />
            {(form.cover_url || file) && <button type="button" className="text-red-700 underline" onClick={() => { setFile(null); setPreview(""); setForm({ ...form, cover_url: "" }); }}>ใช้ภาพเทมเพลตแทน</button>}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /> แสดงบนเว็บไซต์
          </label>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className="gt-cta-btn min-h-12 px-5">{busy ? "กำลังบันทึก…" : form.id ? "บันทึกการแก้ไข" : "เพิ่มอัลบั้ม"}</button>
            {form.id && <button type="button" className="gt-outline-btn min-h-12 px-5" onClick={() => { setForm(EMPTY); setFile(null); setPreview(""); }}>ยกเลิก</button>}
          </div>
          {msg && <p role="status" className={`rounded-xl p-3 text-sm ${msg.bad ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>{msg.text}</p>}
        </form>
        <div><p className="mb-1 text-sm font-semibold">ตัวอย่างการ์ด</p><AlbumCard album={sample} /></div>
      </div>
      {rows.length > 0 && <div className="space-y-2">
        <h3 className="font-bold">อัลบั้มทั้งหมด ({rows.length})</h3>
        <ul className="space-y-2">{rows.map(r => <li key={r.id} className={`flex flex-wrap items-center gap-2 rounded-xl border p-3 ${r.published ? "bg-white" : "bg-slate-100 opacity-80"}`}>
          <span className="min-w-0 flex-1"><b className="block break-words">{r.title}</b><small className="text-[var(--gt-muted)]">{albumDate(r.event_date) || "ไม่ระบุวันที่"} • {r.published ? "แสดงอยู่" : "ซ่อนอยู่"}</small></span>
          <a href={r.drive_url} target="_blank" rel="noopener noreferrer" className="text-sm underline">เปิด Drive</a>
          <button type="button" onClick={() => edit(r)} className="gt-outline-btn min-h-10 px-3 text-sm">แก้ไข</button>
          <button type="button" onClick={() => void toggle(r)} className="gt-outline-btn min-h-10 px-3 text-sm">{r.published ? "ซ่อน" : "แสดง"}</button>
        </li>)}</ul>
      </div>}
    </section>
  );
}
