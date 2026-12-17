/* eslint-disable @next/next/no-img-element -- cover images come from the site's storage or the event template */
import { albumDate, type Album } from "@/lib/photo-albums-shared";
import styles from "./AlbumCard.module.css";

/** Default cover: the illustration from Nova's album card template. */
export const ALBUM_DEFAULT_COVER = "/design/album-default-cover.webp";

function Camera({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor"><path d="M9 3.5 7.6 5.5H4.5A2.5 2.5 0 0 0 2 8v10.5A2.5 2.5 0 0 0 4.5 21h15a2.5 2.5 0 0 0 2.5-2.5V8a2.5 2.5 0 0 0-2.5-2.5h-3.1L15 3.5Zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z" /></svg>;
}

/** One album card in Nova's template: cover, event name, date and the Google Drive button (opens in a new tab). */
export default function AlbumCard({ album }: { album: Album }) {
  return (
    <article className={styles.card}>
      <div className={styles.logo} aria-hidden="true"><span className={styles.stones}><i /><i /></span><b>GO</b> TOURNAMENT</div>
      <a href={album.drive_url} target="_blank" rel="noopener noreferrer" className={styles.cover} aria-label={`เปิดอัลบั้ม ${album.title} ใน Google Drive`}>
        <img src={album.cover_url || ALBUM_DEFAULT_COVER} alt="" loading="lazy" />
        <span className={styles.badge}><span className={styles.badgeIcon}><Camera /></span>อัลบั้มภาพการแข่งขัน</span>
      </a>
      <div className={styles.body}>
        <h3 className={styles.title}>{album.title}</h3>
        {album.event_date && <p className={styles.date}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /><path d="M7.5 14h1M11.5 14h1M15.5 14h1M7.5 17.5h1M11.5 17.5h1" strokeLinecap="round" /></svg>
          <span className={styles.sep} />{albumDate(album.event_date)}
        </p>}
        <p className={styles.sub}>รวมภาพบรรยากาศและความประทับใจ</p>
        <a href={album.drive_url} target="_blank" rel="noopener noreferrer" className={styles.button}>
          <Camera className={styles.btnIcon} /><span className={styles.sep} /><span className={styles.btnText}>ดูรูปภาพและดาวน์โหลด</span><span aria-hidden="true">↗</span>
        </a>
        <p className={styles.note}>เปิดอัลบั้มภาพใน Google Drive</p>
      </div>
    </article>
  );
}

export function AlbumGrid({ albums }: { albums: Album[] }) {
  return <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{albums.map(a => <AlbumCard key={a.id} album={a} />)}</div>;
}
