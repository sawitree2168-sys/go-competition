"use client";

import { useEffect, useState } from "react";
import { liveMessage, livePercent, openChatUrl } from "@/lib/live-match.mjs";
import styles from "./LiveMatchStatus.module.css";

/** Public counts from gt_public_live_status_v1. Guide: docs/LIVE_MATCH_STATUS_V1.md */
export type LiveRow = {
  division_id: string; pool: string; round: number; planned: number; total: number; reported: number; review: number; pending: number; byes: number;
  pending_board: number | null; started: boolean; confirmed: boolean; published_at: string | null; updated_at: string | null;
};
export type LiveSettings = {
  enabled: boolean; show_message: boolean; show_table: boolean; notify_3: boolean; notify_2: boolean; notify_1: boolean;
  notify_complete: boolean; notify_new_round: boolean; reminder_text: string | null; openchat_url: string | null; openchat_name: string | null;
};
export type LiveStatusData = { now: string; settings: LiveSettings; rows: LiveRow[] };

const time = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }) : null;

export function OpenChatButton({ url, name, className = "" }: { url: string | null | undefined; name?: string | null; className?: string }) {
  const href = openChatUrl(url);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${styles.chat} ${className}`} data-export-ignore="true">
      <svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 4c-5 0-9 3-9 7 0 3.500 3 6.300 7 6.900V21l4-3.200c4.100-.6 7-3.300 7-6.800 0-4-4-7-9-7Z" /></svg>
      <span><b>LINE OpenChat — สอบถามและติดต่อกรรมการ</b>{name && <small>{name}</small>}</span>
    </a>
  );
}

/** One division's progress: a compact row per pool. Updates with the page (no extra requests, no popup). */
export default function LiveMatchStatus({ data, divisionId, eventTitle, divisionName, eventDate, pool = null, compact = false }: {
  compact?: boolean; data: LiveStatusData | null; divisionId: string; eventTitle: string; divisionName: string; eventDate: string | null; pool?: string | null;
}) {
  const [now, setNow] = useState(() => (data ? Date.parse(data.now) : 0));
  // "ประกาศแล้ว" turns into "กำลังแข่งขัน" by time, so the clock ticks once a minute on this device.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0), every = window.setInterval(tick, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(every); };
  }, []);
  if (!data) return null;
  const { settings } = data;
  const all = data.rows.filter((r) => r.division_id === divisionId);
  const rows: (LiveRow | null)[] = all.length ? all.filter((r) => pool === null || r.pool === pool) : [null];
  const chat = <OpenChatButton url={settings.openchat_url} name={settings.openchat_name} />;
  if (!settings.enabled) return openChatUrl(settings.openchat_url) ? <div className={styles.only}>{chat}</div> : null;
  return (
    <section className={`${styles.box} ${compact ? styles.compact : ""}`} aria-label="สถานะการแข่งขัน" data-export-ignore="true">
      <header className={styles.head}><strong>สถานะการแข่งขัน</strong><span>{eventTitle} · {divisionName}</span></header>
      {rows.map((r) => {
        const m = liveMessage(r, settings, { now, eventDate });
        const pct = r ? livePercent(r) : 0;
        return (
          <div key={r?.pool ?? "none"} className={styles.row} data-tone={m.tone} data-state={m.state}>
            {r && <>
              <p className={styles.round}><b>{r.pool ? `สาย ${r.pool} · ` : ""}รอบที่ {r.round}</b><span>ทั้งหมด {r.total} คู่{r.byes > 0 ? ` · บาย ${r.byes} คน` : ""}</span></p>
              <p className={styles.counts}>
                <span data-kind="done">แจ้งผลแล้ว <b>{r.reported}</b></span>
                <span data-kind={r.pending ? "wait" : "zero"}>รอผล <b>{r.pending}</b></span>
                {r.review > 0 && <span data-kind="wait">รอตรวจสอบ <b>{r.review}</b></span>}
                <span className={styles.pct}>{pct}%</span>
              </p>
              <div className={styles.bar} role="progressbar" aria-label={`ความคืบหน้ารอบที่ ${r.round}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
            </>}
            {m.text && <p className={styles.message} role="status" aria-live="polite">{m.text}{m.note && <small>{m.note}</small>}</p>}
            {r?.updated_at && <p className={styles.time}>ข้อมูลล่าสุด {time(r.updated_at)} น.</p>}
          </div>
        );
      })}
      {chat}
    </section>
  );
}
