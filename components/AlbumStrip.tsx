import Link from "next/link";
import { AlbumGrid } from "./AlbumCard";
import { loadAlbums } from "@/lib/photo-albums";

/** Home page: the latest competition photo albums. Shows nothing until the first album is added. */
export default async function AlbumStrip() {
  const albums = await loadAlbums(4);
  if (!albums.length) return null;
  return (
    <section className="my-8 space-y-3" aria-labelledby="albums-h">
      <div className="flex items-center gap-2">
        <h2 id="albums-h" className="site-section-title flex-1">📸 อัลบั้มภาพการแข่งขัน</h2>
        <Link href="/gallery" className="shrink-0 font-semibold text-[var(--gt-brand)] underline">ดูทั้งหมด →</Link>
      </div>
      <AlbumGrid albums={albums} />
    </section>
  );
}
