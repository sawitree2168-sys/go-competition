"use client";
/* Owner tools for parent result photos: alert counts, close-name decisions, download all waiting photos,
   and the workflow buttons (กำลังทำวอลล์ลิสต์ / ขอภาพใหม่ / ไม่อนุมัติ) for one submission. */
import { useCallback, useEffect, useState } from "react";
import JSZip from "jszip";
import { staffDb } from "../_lib/staff";
import { RESEND_REASONS } from "@/lib/photo-workflow";

type Alerts = { pending: number; processing: number; more_divisions: number; name_reviews: number };
type Review = { id: string; event: string | null; event_id: string; division: string; name: string; dan: string | null; candidates: { go_id: string; name: string }[] };
type Item = { id: string; event_name: string; files: { path: string; name: string; drive_file_id?: string; storage_pruned_at?: string }[]; status: string };

export function PhotoAlerts({ items, reload }: { items: Item[]; reload: () => void }) {
  const [alerts, setAlerts] = useState<Alerts | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const fetchAll = useCallback(() => {
    const db = staffDb()!;
    return Promise.all([db.rpc("gt_admin_photo_alerts_v1"), db.rpc("gt_admin_name_reviews_v1")]);
  }, []);
  const load = useCallback(async () => {
    const [a, r] = await fetchAll();
    setAlerts(a.data as Alerts | null);
    setReviews((r.data ?? []) as Review[]);
  }, [fetchAll]);
  useEffect(() => {
    let live = true;
    void fetchAll().then(([a, r]) => { if (live) { setAlerts(a.data as Alerts | null); setReviews((r.data ?? []) as Review[]); } });
    return () => { live = false; };
  }, [fetchAll, items]);

  async function decide(id: string, goId: string | null) {
    if (!window.confirm(goId ? `ยืนยันว่าเป็นคนเดียวกับ ${goId}?` : "ยืนยันสร้างนักกีฬาใหม่ พร้อม GO ID ใหม่?")) return;
    setBusy(id);
    const r = await staffDb()!.rpc("gt_admin_name_review_decide_v1", { p_id: id, p_go_id: goId });
    setBusy("");
    setMsg(r.error ? `บันทึกไม่ได้: ${r.error.message}` : `บันทึกแล้ว • ${r.data.go_id} • สถิติอัปเดตแล้ว`);
    await load();
  }

  async function downloadWaiting() {
    const waiting = items.filter(i => i.status === "pending" || i.status === "processing");
    if (!waiting.length) { setMsg("ไม่มีภาพที่รออยู่"); return; }
    setBusy("zip");
    const zip = new JSZip();
    const lines: string[] = [];
    for (const it of waiting) {
      const folder = `${it.event_name.replace(/[\\/:*?"<>|]/g, " ").slice(0, 60) || "ไม่ระบุรายการ"}_${it.id.slice(0, 8)}`;
      lines.push(`${folder}\t${it.id}`);
      for (const [n, f] of it.files.entries()) {
        if (f.drive_file_id) zip.file(`${folder}/${n+1}_Google_Drive.url`, `[InternetShortcut]\nURL=https://drive.google.com/file/d/${encodeURIComponent(f.drive_file_id)}/view\n`);
        if (f.storage_pruned_at) continue;
        const s = await staffDb()!.storage.from("gt-result-intake").download(f.path);
        if (s.data) zip.file(`${folder}/${n + 1}.${f.path.split(".").pop()}`, s.data);
      }
    }
    zip.file("รายการ.txt", lines.join("\n"));
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ภาพผลที่รอ_${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setBusy("");
    setMsg(`รวมแล้ว ${waiting.length} เรื่อง • ภาพที่ย้ายแล้วมีลิงก์ส่วนตัว Google Drive ในชุดนี้`);
    reload();
  }

  const chip = (n: number | undefined, label: string, tone: string) =>
    <span className={`rounded-xl px-3 py-2 text-sm font-bold ${n ? tone : "bg-slate-100 text-slate-500"}`}>{label} {n ?? 0}</span>;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2" aria-label="แจ้งเตือนแอดมิน">
      <span className="text-lg" aria-hidden="true">🔔</span>
      {chip(alerts?.pending, "ภาพใหม่รอตรวจ", "bg-blue-600 text-white")}
      {chip(alerts?.processing, "กำลังทำวอลล์ลิสต์", "bg-amber-500 text-white")}
      {chip(alerts?.name_reviews, "ชื่อใกล้เคียงรอยืนยัน", "bg-red-600 text-white")}
      {chip(alerts?.more_divisions, "ผู้ปกครองบอกว่ายังมีรุ่นอื่น", "bg-purple-600 text-white")}
    </div>
    <button type="button" disabled={busy === "zip"} onClick={() => void downloadWaiting()} className="gt-outline-btn min-h-11 px-4 font-semibold">
      {busy === "zip" ? "กำลังรวมไฟล์…" : "⬇ ดาวน์โหลดภาพที่รอทั้งหมด (.zip)"}
    </button>
    {reviews.length > 0 && <div className="space-y-3 rounded-2xl border-2 border-red-300 bg-red-50 p-3">
      <h3 className="font-bold text-red-800">ชื่อใกล้เคียงกับในระบบ • กรุณาเลือก</h3>
      <p className="text-sm">ผลของคนอื่นในรุ่นอัปเดตไปแล้ว เหลือเฉพาะชื่อเหล่านี้ที่รอครูยืนยัน</p>
      {reviews.map(r => <div key={r.id} className="space-y-2 rounded-xl bg-white p-3">
        <p><b>{r.name}</b>{r.dan ? ` • ดั้ง ${r.dan}` : ""}<br /><small className="text-slate-600">{r.event ?? r.event_id} • รุ่น {r.division}</small></p>
        <div className="flex flex-wrap gap-2">
          {r.candidates.map(c => <button key={c.go_id} type="button" disabled={busy === r.id} onClick={() => void decide(r.id, c.go_id)}
            className="min-h-11 rounded-lg border-2 border-green-600 px-3 text-left text-sm">คนเดียวกับ <b>{c.name}</b><br /><small>{c.go_id}</small></button>)}
          <button type="button" disabled={busy === r.id} onClick={() => void decide(r.id, null)} className="min-h-11 rounded-lg border-2 border-blue-600 px-3 text-sm font-semibold">คนใหม่ (สร้าง GO ID)</button>
        </div>
      </div>)}
    </div>}
    {msg && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm">{msg}</p>}
  </div>;
}

export function WorkflowButtons({ item, onDone }: { item: Item & { status: string }; onDone: (msg: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function set(status: string) {
    setBusy(true);
    const r = await staffDb()!.rpc("gt_photo_workflow_set_v1", { p_id: item.id, p_status: status, p_reasons: status === "needs_resend" ? reasons : [], p_note: note });
    setBusy(false);
    if (r.error) return onDone(r.error.message.includes("REASON") ? "กรุณาเลือกเหตุผลอย่างน้อย 1 ข้อ" : `บันทึกไม่ได้: ${r.error.message}`);
    setAsking(false); setReasons([]); setNote("");
    onDone(status === "needs_resend" ? "แจ้งผู้ปกครองให้ส่งใหม่แล้ว พร้อมตัวอย่างวอลล์ลิสต์" : status === "processing" ? "เปลี่ยนเป็น กำลังทำวอลล์ลิสต์ • แจ้งผู้ปกครองแล้ว" : "บันทึกแล้ว");
  }
  return <div className="space-y-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-3">
    <h4 className="font-bold">สถานะงาน • แจ้งผู้ปกครองอัตโนมัติ</h4>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => void set("processing")} className="min-h-11 rounded-lg bg-amber-500 px-3 font-semibold text-white">ภาพใช้ได้ • กำลังทำวอลล์ลิสต์</button>
      <button type="button" disabled={busy} onClick={() => setAsking(!asking)} className="min-h-11 rounded-lg border-2 border-red-500 bg-white px-3 font-semibold text-red-700">ขอภาพใหม่</button>
    </div>
    {asking && <div className="space-y-2 rounded-lg bg-white p-3">
      <p className="text-sm font-semibold">เหตุผล (ผู้ปกครองจะเห็นพร้อมภาพตัวอย่างวอลล์ลิสต์)</p>
      {RESEND_REASONS.map(x => <label key={x} className="flex min-h-10 items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={reasons.includes(x)} onChange={e => setReasons(e.target.checked ? [...reasons, x] : reasons.filter(r => r !== x))} />{x}</label>)}
      <textarea className="block w-full rounded border p-2 text-sm" rows={2} maxLength={500} placeholder="ข้อความเพิ่มเติมถึงผู้ปกครอง (ไม่บังคับ)" value={note} onChange={e => setNote(e.target.value)} />
      <button type="button" disabled={busy} onClick={() => void set("needs_resend")} className="min-h-11 w-full rounded-lg bg-red-600 font-semibold text-white">ส่งแจ้งเตือนให้ผู้ปกครองส่งใหม่</button>
    </div>}
    <p className="text-xs text-slate-600">เมื่อ Claude นำวอลล์ลิสต์เข้าระบบแล้ว สถานะจะเป็น “เข้าสถิติแล้ว” และแจ้งนักกีฬาทุกคนในรุ่นอัตโนมัติ</p>
  </div>;
}

/** แก้ชื่อเครดิตขอบคุณ (ข่าวอัปเดตสถิติ) ของภาพที่ส่งมา */
export function CreditEdit({ item, onDone }: { item: { id: string; credit_name?: string | null; credit_kind?: string | null; credit_hidden?: boolean | null }; onDone: (msg: string) => void }) {
  const [name, setName] = useState(item.credit_name ?? "");
  const [kind, setKind] = useState(item.credit_kind === "teacher" ? "teacher" : "parent");
  const [hidden, setHidden] = useState(Boolean(item.credit_hidden));
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await staffDb()!.rpc("gt_admin_photo_credit_v1", { p_id: item.id, p_name: name, p_kind: kind, p_hidden: hidden });
    setBusy(false);
    onDone(r.error || !r.data?.ok ? "บันทึกเครดิตไม่ได้" : "บันทึกชื่อเครดิตแล้ว");
  }
  const shown = hidden || !name.trim() ? (kind === "teacher" ? "คุณครูท่านหนึ่ง" : "ผู้ปกครองท่านหนึ่ง") : name.trim();
  return <div className="space-y-2 rounded-xl border-2 border-amber-300 bg-amber-50 p-3">
    <h4 className="font-bold">♥ เครดิตขอบคุณ (ขึ้นในหน้าข่าวอัปเดตสถิติเมื่อเข้าสถิติแล้ว)</h4>
    <div className="flex flex-wrap gap-2">{([["parent", "ผู้ปกครอง"], ["teacher", "คุณครู"]] as const).map(([v, t]) =>
      <label key={v} className="flex min-h-10 items-center gap-2 rounded-lg border bg-white px-3 text-sm"><input type="radio" checked={kind === v} onChange={() => setKind(v)} />{t}</label>)}</div>
    <input className="block min-h-11 w-full rounded border bg-white px-2" maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="ชื่อที่แสดง (แก้คำสะกดได้)" />
    <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} /> ไม่แสดงชื่อ</label>
    <p className="text-sm">จะแสดงว่า: <b>♥ ขอบคุณข้อมูลจาก {shown}</b></p>
    <button type="button" disabled={busy} onClick={() => void save()} className="min-h-11 rounded-lg bg-amber-600 px-4 font-semibold text-white">บันทึกเครดิต</button>
  </div>;
}
