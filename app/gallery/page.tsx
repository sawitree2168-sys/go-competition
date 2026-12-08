import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import { AlbumGrid } from "@/components/AlbumCard";
import { loadAlbums } from "@/lib/photo-albums";

export const metadata: Metadata = { title: "อัลบั้มภาพการแข่งขัน | GO TOURNAMENT" };
export const revalidate = 60;

export default async function Page() {
  const albums = await loadAlbums();
  return (
    <PublicPage icon="gallery" title="อัลบั้มภาพการแข่งขัน" sub="ดูและดาวน์โหลดภาพบรรยากาศการแข่งขันได้ฟรี" current="/gallery">
      <section className="gt-card mb-5 space-y-2 p-4 text-sm sm:text-base">
        <p className="font-bold text-[#0b3a8c]">วิธีดาวน์โหลดรูป</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>กด <b>“ดูรูปภาพและดาวน์โหลด”</b> ระบบจะเปิดโฟลเดอร์ Google Drive ในแท็บใหม่ (ไม่ต้องล็อกอิน)</li>
          <li>แตะรูปที่ต้องการ แล้วกดปุ่ม <b>ดาวน์โหลด ⬇</b> หรือ <b>⋮ → ดาวน์โหลด</b></li>
          <li>ต้องการทั้งอัลบั้ม: กด <b>“ดาวน์โหลดทั้งหมด”</b> ด้านบนของโฟลเดอร์ (บนคอม)</li>
        </ol>
      </section>
      {albums.length ? <AlbumGrid albums={albums} /> : <p className="gt-card p-8 text-center">ยังไม่มีอัลบั้มภาพ</p>}
    </PublicPage>
  );
}
