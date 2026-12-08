"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { STATUS_LABEL, STATUS_TONE, thaiDateTime } from "@/lib/photo-workflow";

type Note = { id: number; kind: string; title: string; body: string; link: string | null; created_at: string; read: boolean };
type Sub = { id: string; status: string; event: string; divisions: string[]; created_at: string; updated_at: string };

const icon = (kind: string) => kind.includes("resend") ? "⚠️" : kind.includes("imported") ? "✅" : kind.includes("rejected") ? "✖️" : "📨";

/** การแจ้งเตือน (inbox) + ภาพผลที่ส่ง on the member's own page. */
export default function MyNotifications() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const db = staffDb();
    if (!db) return;
    let live = true;
    void Promise.all([db.rpc("gt_my_notifications_v1", { p_limit: 30 }), db.rpc("gt_my_photo_submissions_v1")]).then(([n, s]) => {
      if (!live) return;
      setNotes((n.data ?? []) as Note[]);
      setSubs((s.data ?? []) as Sub[]);
      if (typeof window !== "undefined" && window.location.hash === "#notifications") setOpen(true);
    });
    return () => { live = false; };
  }, []);

  if (notes === null || (!notes.length && !subs.length)) return null;
  const unread = notes.filter(n => !n.read).length;
  const markRead = async () => {
    await staffDb()?.rpc("gt_my_notifications_read_v1", { p_ids: null });
    setNotes(notes.map(n => ({ ...n, read: true })));
  };
  const shown = open ? notes : notes.slice(0, 3);

  return (
    <section id="notifications" className="gt-card scroll-mt-4 space-y-3 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-bold text-[#0b3a8c]">🔔 การแจ้งเตือน</h2>
        {unread > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{unread} ใหม่</span>}
        {unread > 0 && <button type="button" onClick={markRead} className="ml-auto min-h-10 text-sm font-semibold text-[var(--gt-brand)] underline">อ่านแล้วทั้งหมด</button>}
      </div>
      {notes.length === 0 && <p className="text-sm text-[var(--gt-muted)]">ยังไม่มีการแจ้งเตือน</p>}
      <ul className="space-y-2">{shown.map(n => {
        const body = <>
          <span aria-hidden="true" className="text-xl">{icon(n.kind)}</span>
          <span className="min-w-0 flex-1">
            <b className="block break-words">{n.title}</b>
            <span className="block break-words text-sm">{n.body}</span>
            <small className="text-[var(--gt-muted)]">{thaiDateTime(n.created_at)}</small>
          </span>
          {!n.read && <span className="mt-1 h-3 w-3 shrink-0 rounded-full bg-red-600" aria-label="ยังไม่อ่าน" />}
        </>;
        const cls = `flex gap-3 rounded-xl border-2 p-3 ${n.read ? "border-blue-100 bg-white" : "border-[#e3b23c] bg-[#fff8e6]"}`;
        return <li key={n.id}>{n.link && !n.link.startsWith("/account") ? <Link href={n.link} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
      })}</ul>
      {notes.length > 3 && <button type="button" onClick={() => setOpen(!open)} className="min-h-10 text-sm font-semibold text-[var(--gt-brand)] underline">{open ? "ย่อ" : `ดูทั้งหมด (${notes.length})`}</button>}
      {subs.length > 0 && <div className="space-y-2 border-t pt-3">
        <h3 className="font-bold">ภาพผลการแข่งขันที่ส่ง</h3>
        <ul className="space-y-2">{subs.slice(0, 10).map(s => <li key={s.id} className="flex items-center gap-2 rounded-xl bg-[var(--gt-surface-2)] px-3 py-2">
          <span className="min-w-0 flex-1"><b className="block break-words text-sm">{s.event || "ส่งภาพผลการแข่งขัน"}</b>
            <small className="text-[var(--gt-muted)]">{s.divisions.join(", ")} • {thaiDateTime(s.created_at)}</small></span>
          {s.status === "needs_resend"
            ? <Link href={`/results/submit?resend=${s.id}`} className="shrink-0 rounded-full bg-red-100 px-2 py-1 text-xs font-bold text-red-800">ต้องส่งใหม่ →</Link>
            : <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_TONE[s.status] ?? ""}`}>{STATUS_LABEL[s.status] ?? s.status}</span>}
        </li>)}</ul>
      </div>}
    </section>
  );
}
