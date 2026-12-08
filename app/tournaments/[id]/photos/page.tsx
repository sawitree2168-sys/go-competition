import Link from "next/link";
import EventNavigation from "@/components/EventNavigation";
import SiteBar from "../_ui/SiteBar";
import { publicDb } from "../_ui/data";
import { AlbumGrid } from "@/components/AlbumCard";
import { albumsForEvent } from "@/lib/photo-albums";

export const revalidate = 60;

// หน้าสาธารณะ · รูปภาพ: อัลบั้ม Google Drive ของงานนี้ (จับคู่จากชื่องาน + วันที่)
export default async function EventPhotos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = publicDb();
  const event = db ? await db.from("gt_tournaments").select("title,event_date").eq("id", id).eq("published", true).maybeSingle().then(r => r.data as { title: string; event_date: string | null } | null, () => null) : null;
  const albums = event ? await albumsForEvent(event.title, event.event_date) : [];
  return <main className="min-h-screen bg-[#edf3fa] pb-24 text-[#09244e]">
    <SiteBar current="/tournaments" /><EventNavigation eventId={id} current="photos" />
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <div className="rounded-xl bg-gradient-to-r from-[#071b3e] to-[#16447f] px-5 py-7 text-white shadow">
        <p className="text-xs font-bold tracking-widest text-[#eccc7c]">PHOTO ALBUM</p>
        <h1 className="mt-2 text-2xl font-extrabold">📸 รูปภาพการแข่งขัน</h1>
        <p className="mt-2 text-sm text-blue-100">{event?.title ?? "รายการแข่งขันยังไม่เผยแพร่"}</p>
      </div>
      {albums.length ? <>
        <p className="rounded-xl bg-white p-4 text-sm shadow">กด <b>“ดูรูปภาพและดาวน์โหลด”</b> เพื่อเปิดโฟลเดอร์ Google Drive (ไม่ต้องล็อกอิน) แล้วแตะรูปที่ต้องการ → ปุ่มดาวน์โหลด ⬇</p>
        <AlbumGrid albums={albums} />
      </> : <div className="rounded-xl bg-white p-7 text-center shadow">
        <h2 className="text-lg font-bold">ยังไม่มีอัลบั้มรูปของงานนี้</h2>
        <p className="mt-1 text-sm text-[var(--gt-muted)]">ผู้จัดจะลงรูปหลังจบการแข่งขัน กลับมาดูอีกครั้งนะคะ</p>
        <Link href="/gallery" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#0754bf] px-5 text-sm font-bold text-white">ดูอัลบั้มงานอื่น ๆ</Link>
      </div>}
    </div>
  </main>;
}
