"use client";

import { useCallback, useEffect, useState } from "react";
import LiveMatchStatus, { type LiveRow } from "@/components/LiveMatchStatus";
import { DEFAULT_REMINDER, LIVE_DEFAULTS, openChatUrl } from "@/lib/live-match.mjs";
import { ErrorNote, staffDb, useAction } from "../_lib/staff";

type Settings = Omit<typeof LIVE_DEFAULTS, "reminder_text" | "openchat_name" | "openchat_url"> & { reminder_text: string | null; openchat_name: string | null; openchat_url: string | null };
type Flag = "enabled" | "show_message" | "show_table" | "notify_3" | "notify_2" | "notify_1" | "notify_complete" | "notify_new_round" | "openchat_enabled";
const FLAGS: [Flag, string][] = [
  ["show_message", "แสดงข้อความแจ้งสถานะ"], ["show_table", "แสดงหมายเลขโต๊ะที่ยังไม่แจ้งผล"],
  ["notify_3", "แจ้งเมื่อเหลือ 3 คู่"], ["notify_2", "แจ้งเมื่อเหลือ 2 คู่"], ["notify_1", "แจ้งเมื่อเหลือ 1 คู่"],
  ["notify_complete", "แจ้งเมื่อผลครบทุกคู่"], ["notify_new_round", "แจ้งเมื่อประกาศรอบใหม่"],
];
const sample = (o: Partial<LiveRow>): LiveRow => ({ division_id: "sample", pool: "", round: 3, planned: 5, total: 20, reported: 12, review: 0, pending: 8, byes: 1, pending_board: null, started: true, confirmed: false, published_at: null, updated_at: null, ...o });
const SAMPLES: [string, LiveRow | null][] = [
  ["ยังไม่เริ่ม", null], ["ประกาศรอบใหม่", sample({ reported: 0, pending: 20, started: false })], ["กำลังแข่ง", sample({})],
  ["เหลือ 3 คู่", sample({ reported: 17, pending: 3 })], ["เหลือ 2 คู่", sample({ reported: 18, pending: 2 })], ["เหลือ 1 คู่", sample({ reported: 19, pending: 1, pending_board: 7 })],
  ["ผลครบ", sample({ reported: 20, pending: 0 })], ["ยืนยันผลแล้ว", sample({ reported: 20, pending: 0, confirmed: true })], ["จบการแข่งขัน", sample({ round: 5, reported: 20, pending: 0 })],
];

function Check({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-[#c9d4e5] px-3 py-2 text-[15px]"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5 shrink-0" /><span>{label}</span></label>;
}

/** สถานะการแข่งขันสด + LINE OpenChat ของงานนี้ (gt_live_status_settings_v1). */
export default function LiveStatusSettings({ id, title }: { id: string; title: string }) {
  const [s, setS] = useState<Settings | null>(null);
  const [preview, setPreview] = useState(5);
  const [previewAt, setPreviewAt] = useState("");
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const action = useAction();
  const load = useCallback(async () => {
    const { data, error } = await staffDb()!.rpc("gt_staff_live_settings_v1", { p_tournament: id });
    if (error) { setFailed(true); return; }
    setFailed(false);
    setPreviewAt(new Date().toISOString());
    setS({ ...LIVE_DEFAULTS, ...((data as Partial<Settings> | null) ?? {}) });
  }, [id]);
  useEffect(() => { queueMicrotask(load); }, [load]);
  if (failed) return <div className="space-y-2"><ErrorNote text="โหลดการตั้งค่าไม่สำเร็จ" /><button type="button" onClick={load} className="gt-outline-btn min-h-11 px-4">ลองใหม่</button></div>;
  if (!s) return <p className="text-slate-500">กำลังโหลด…</p>;

  const patch = (p: Partial<Settings>) => { setS({ ...s, ...p }); setSaved(false); };
  const typed = Boolean(s.openchat_url?.trim());
  const link = openChatUrl(s.openchat_url);
  const save = async () => {
    setSaved(false);
    if (typed && !link) { action.setError("ลิงก์ไม่ถูกต้อง ใช้ลิงก์จาก LINE เท่านั้น เช่น https://line.me/ti/g2/…"); return; }
    const res = await action.run<{ ok: boolean }>(() => staffDb()!.rpc("gt_staff_set_live_settings_v1", { p_tournament: id, p: { ...s, openchat_enabled: s.openchat_enabled && Boolean(link) } }));
    if (!res) return;
    if (!res.data?.ok) { action.setError("บันทึกไม่สำเร็จ กรุณาตรวจลิงก์และความยาวข้อความ"); return; }
    setSaved(true);
  };
  const [, row] = SAMPLES[preview];
  const rows = row ? [{ ...row, pending_board: s.show_table ? row.pending_board : null, published_at: previewAt, updated_at: previewAt }] : [];
  const field = "mt-1 block min-h-11 w-full rounded-xl border border-[#c9d4e5] bg-white px-3 text-base text-black";

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <Check label="เปิดแสดงสถานะการแข่งขันสดในหน้าสาธารณะ" on={s.enabled} set={(v) => patch({ enabled: v })} />
        <fieldset disabled={!s.enabled} className="grid gap-2 disabled:opacity-50 sm:grid-cols-2">
          <legend className="sr-only">ข้อความที่แสดง</legend>
          {FLAGS.map(([k, label]) => <Check key={k} label={label} on={s[k]} set={(v) => patch({ [k]: v })} />)}
        </fieldset>
        <label className="block text-[15px]">ข้อความเตือนเมื่อเหลือ 1 คู่
          <input value={s.reminder_text ?? ""} maxLength={160} onChange={(e) => patch({ reminder_text: e.target.value })} placeholder={DEFAULT_REMINDER} className={field} />
        </label>
        <h3 className="pt-2 text-[17px] font-semibold text-[#0b2a5c]">LINE OpenChat</h3>
        <label className="block text-[15px]">ชื่อกลุ่ม
          <input value={s.openchat_name ?? ""} maxLength={80} onChange={(e) => patch({ openchat_name: e.target.value })} className={field} />
        </label>
        <label className="block text-[15px]">ลิงก์เชิญเข้ากลุ่ม
          <input type="url" inputMode="url" value={s.openchat_url ?? ""} maxLength={300} onChange={(e) => patch({ openchat_url: e.target.value })} placeholder="https://line.me/ti/g2/…" className={field} />
        </label>
        {typed && !link && <p className="text-sm text-[var(--gt-bad)]">ใช้ได้เฉพาะลิงก์จาก LINE (line.me หรือ lin.ee)</p>}
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="gt-outline-btn inline-flex min-h-11 items-center px-4 text-[15px]">ทดสอบลิงก์ ↗</a>}
        <Check label="แสดงปุ่ม OpenChat ในหน้าสาธารณะ" on={s.openchat_enabled} set={(v) => patch({ openchat_enabled: v })} />
        {s.openchat_enabled && !typed && <p className="text-sm text-slate-600">ยังไม่มีลิงก์ ปุ่มจะยังไม่แสดง</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={action.busy} className="gt-gold-btn min-h-12 px-6 disabled:opacity-60">{action.busy ? "กำลังบันทึก…" : "บันทึก"}</button>
          {saved && <span role="status" className="text-sm text-[var(--gt-ok)]">บันทึกแล้ว · หน้าสาธารณะอัปเดตภายใน 30 วินาที</span>}
        </div>
        <ErrorNote text={action.error} />
      </div>
      <div className="min-w-0">
        <label className="block text-[15px] font-semibold">ตัวอย่างก่อนบันทึก
          <select value={preview} onChange={(e) => setPreview(Number(e.target.value))} className={field}>{SAMPLES.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select>
        </label>
        <LiveMatchStatus key={preview} divisionId="sample" eventTitle={title} divisionName="รุ่นตัวอย่าง" eventDate={null}
          data={{ now: previewAt, rows, settings: { ...s, reminder_text: s.reminder_text?.trim() || null, openchat_url: s.openchat_enabled ? link : null } }} />
        {!s.enabled && !(s.openchat_enabled && link) && <p className="mt-3 rounded-xl border border-dashed border-[#c9d4e5] p-4 text-center text-[15px] text-slate-600">ปิดอยู่ หน้าสาธารณะจะไม่แสดงส่วนนี้</p>}
      </div>
    </div>
  );
}
