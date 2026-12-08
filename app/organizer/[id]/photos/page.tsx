"use client";

// อัลบั้มภาพของงานนี้: วางลิงก์โฟลเดอร์ Google Drive (+ ภาพปก) จากเมนูของงาน — ข้อมูลเดียวกับ /organizer/platform#album-admin
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import Gate from "../../_lib/Gate";
import OrganizerShell from "../../_lib/OrganizerShell";
import { staffDb, useStaff } from "../../_lib/staff";
import AlbumCard from "@/components/AlbumCard";
import { DRIVE_URL, albumDate, type Album } from "@/lib/photo-albums-shared";
import { eventEditionKey } from "@/lib/tournament-posters";

const ACCEPTED = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const FIELD = "mt-1 block min-h-11 w-full rounded-xl border-2 border-[var(--gt-line)] bg-white px-3 text-base";
type Row = Album & { published: boolean };

export default function EventPhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Gate><OrganizerShell eventId={id} active="photos"><EventPhotos id={id} /></OrganizerShell></Gate>;
}

function EventPhotos({ id }: { id: string }) {
  const staff = useStaff();
  const [ev, setEv] = useState<{ title: string; event_date: string | null } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState({ id: "", drive_url: "", cover_url: "", published: true });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(async () => {
    const db = staffDb()!;
    const t = await db.from("gt_tournaments").select("title,event_date").eq("id", id).maybeSingle();
    const e = (t.data ?? null) as { title: string; event_date: string | null } | null;
    setEv(e);
    if (!e) return;
    const r = await db.from("gt_photo_albums_v1").select("id,title,event_date,cover_url,drive_url,published").order("created_at", { ascending: false });
    const key = eventEditionKey(e.title, e.event_date);
    const mine = ((r.data ?? []) as Row[]).filter((a) => eventEditionKey(a.title, a.event_date) === key);
    setRows(mine);
    const first = mine[0];
    setForm(first ? { id: first.id, drive_url: first.drive_url, cover_url: first.cover_url ?? "", published: first.published } : { id: "", drive_url: "", cover_url: "", published: true });
  }, [id]);
  useEffect(() => { if (staff.status === "staff") queueMicrotask(() => void load()); }, [staff.status, load]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ev) return;
    const db = staffDb()!;
    const drive = form.drive_url.trim();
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
        if (up.error) throw new Error("อัปโหลดภาพปกไม่ได้ (เฉพาะผู้ดูแลระบบ)");
        cover = bucket.getPublicUrl(path).data.publicUrl;
      }
      const values = { title: ev.title, event_date: ev.event_date, cover_url: cover, drive_url: drive, published: form.published, updated_at: new Date().toISOString() };
      const r = form.id ? await db.from("gt_photo_albums_v1").update(values).eq("id", form.id).select("id") : await db.from("gt_photo_albums_v1").insert(values).select("id");
      if (r.error || !r.data?.length) throw new Error("บันทึกไม่ได้ — อัลบั้มภาพเพิ่ม/แก้ได้เฉพาะบัญชีผู้ดูแลระบบ");
      setMsg({ text: "บันทึกแล้ว ✓ ปุ่ม “📸 รูปภาพ” ขึ้นในหน้างาน หน้าข่าว และหน้าอัลบั้มภาพ (อัปเดตภายในประมาณ 1 นาที)" });
      setFile(null); setPreview(""); await load();
    } catch (cause) {
      setMsg({ text: cause instanceof Error ? cause.message : "บันทึกไม่ได้", bad: true });
    } finally { setBusy(false); }
  }

  if (staff.status !== "staff" || !ev) return <p className="py-10 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  const sample: Album = { id: "preview", title: ev.title, event_date: ev.event_date, cover_url: preview || form.cover_url || null, drive_url: form.drive_url || "https://drive.google.com/" };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <Link href={`/organizer/${id}`} className="text-sm text-[var(--gt-muted)] hover:underline">← {ev.title}</Link>
        <h1 className="mt-1 text-xl font-bold">📸 อัลบั้มภาพของงาน</h1>
        <p className="text-sm text-[var(--gt-muted)]">{ev.title}{ev.event_date ? ` • ${albumDate(ev.event_date)}` : ""} · วางลิงก์โฟลเดอร์รูปใน Google Drive แล้วกดบันทึก ปุ่ม “📸 รูปภาพ” จะขึ้นในหน้างานให้ผู้ปกครองดู/ดาวน์โหลด</p>
      </div>
      {rows.length > 0 && form.id && <p className="rounded-xl border-2 border-[#7cc49a] bg-[#eefaf2] p-3 text-sm font-semibold text-[#17643a]">✓ งานนี้มีอัลบั้มแล้ว {form.published ? "· แสดงอยู่บนเว็บ" : "· ซ่อนอยู่"} · <a href={`/tournaments/${id}/photos`} target="_blank" rel="noreferrer" className="underline">ดูหน้าที่ผู้ปกครองเห็น ↗</a></p>}
      <p className="rounded-xl bg-amber-50 p-3 text-sm">ก่อนวางลิงก์: ใน Google Drive คลิกขวาที่โฟลเดอร์ → <b>แชร์</b> → การเข้าถึงทั่วไป เลือก <b>“ทุกคนที่มีลิงก์”</b> สิทธิ์ <b>“ผู้มีสิทธิ์อ่าน”</b> → <b>คัดลอกลิงก์</b></p>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_260px]">
        <form onSubmit={save} className="gt-card space-y-3 p-4">
          <label className="block text-sm font-semibold">ลิงก์โฟลเดอร์ Google Drive
            <input className={FIELD} inputMode="url" value={form.drive_url} onChange={(e) => setForm({ ...form, drive_url: e.target.value })} placeholder="https://drive.google.com/drive/folders/…" />
          </label>
          <div className="space-y-2 text-sm">
            <p className="font-semibold">ภาพปก (ไม่บังคับ — ไม่ใส่ = ใช้ภาพเทมเพลตของโนว่า)</p>
            <input type="file" accept={Object.keys(ACCEPTED).join(",")} onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setPreview(f ? URL.createObjectURL(f) : ""); }} />
            {(form.cover_url || file) && <button type="button" className="text-red-700 underline" onClick={() => { setFile(null); setPreview(""); setForm({ ...form, cover_url: "" }); }}>ใช้ภาพเทมเพลตแทน</button>}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> แสดงบนเว็บไซต์</label>
          <button disabled={busy} className="gt-cta-btn min-h-12 w-full px-5 font-bold sm:w-auto">{busy ? "กำลังบันทึก…" : form.id ? "💾 บันทึกการแก้ไข" : "💾 เพิ่มอัลบั้มของงานนี้"}</button>
          {msg && <p role="status" className={`rounded-xl p-3 text-sm font-semibold ${msg.bad ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>{msg.text}</p>}
          <p className="text-xs text-[var(--gt-muted)]">จัดการอัลบั้มทุกงานได้ที่ <Link href="/organizer/platform#album-admin" className="underline">หน้าผู้ดูแลระบบ → อัลบั้มภาพ</Link></p>
        </form>
        <div><p className="mb-1 text-sm font-semibold">ตัวอย่างการ์ด</p><AlbumCard album={sample} /></div>
      </div>
    </div>
  );
}
