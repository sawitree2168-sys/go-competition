/* eslint-disable @next/next/no-img-element -- original posters can be external and use native proportions */
import { automaticPoster, stockPosterUrl, type PosterChoice } from "@/lib/tournament-posters";
import styles from "./TournamentPoster.module.css";

export default function TournamentPoster({ choice, title, year, thumbnail = false, landscape = false }: { choice: PosterChoice; title: string; year?: number | null; thumbnail?: boolean; landscape?: boolean }) {
  // Pending means no administrator choice yet; visitors still see library artwork.
  const poster = choice.mode === "pending" ? automaticPoster(title, year) : choice;
  const landscapeClass = landscape ? styles.landscape : "";
  if (poster.mode === "original") {
    return <div className={`${styles.poster} ${styles.original} ${thumbnail ? styles.thumbnail : ""} ${landscapeClass}`}><img src={poster.url} alt="" loading="lazy" decoding="async" /></div>;
  }
  return (
    <div className={`${styles.poster} ${styles.stock} ${thumbnail ? styles.thumbnail : ""} ${landscapeClass}`}>
      <picture>
          {!landscape && <source media="(max-width: 639px)" srcSet={stockPosterUrl(poster.style, "mobile")} />}
          <img src={stockPosterUrl(poster.style, "desktop")} alt="" width={1600} height={900} loading="lazy" decoding="async" />
      </picture>
      {!thumbnail && <div className={styles.title} aria-hidden="true">
        {year && <span>ปี {year}</span>}
        <strong>{title}</strong>
      </div>}
    </div>
  );
}
