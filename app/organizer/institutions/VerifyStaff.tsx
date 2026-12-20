"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "../_lib/staff";
import css from "./invites.module.css";

type Row = { academy_id: string; academy: string; user_id: string; role: "manager" | "teacher"; solo: boolean; since: string; name: string; athlete: string | null; go_id: string | null };
const day = (iso: string) => new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

/** ครูที่ยังรีเซ็ตรหัสนักเรียนไม่ได้ จนกว่าเจ้าของระบบหรือเจ้าของสถาบันจะอนุมัติ */
export default function VerifyStaff() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await staffDb()!.rpc("gt_platform_unverified_staff_v1");
    if (error) setMsg("โหลดรายชื่อครูรออนุมัติไม่สำเร็จ"); else setRows(data as Row[]);
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  const approve = async (r: Row) => {
    if (!window.confirm(`อนุมัติ ${r.name} (${r.academy})?\nจะรีเซ็ตรหัสผ่านของนักเรียนในสังกัดได้ อนุมัติเฉพาะคนที่รู้จักและยืนยันตัวแล้ว`)) return;
    setBusy(r.user_id + r.academy_id); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_academy_verify_staff_v1", { p_academy: r.academy_id, p_user: r.user_id, p_on: true });
    setBusy(""); setMsg(error || !data?.ok ? "อนุมัติไม่สำเร็จ กรุณาลองใหม่" : `อนุมัติ ${r.name} แล้ว`);
    await load();
  };
  if (!rows?.length) return msg ? <p role="status" className={css.note}>{msg}</p> : null;
  return (
    <details className={css.verify}>
      <summary><span>ครูรออนุมัติ {rows.length} คน<small>ยังดูผลได้ตามปกติ แต่รีเซ็ตรหัสนักเรียนไม่ได้</small></span></summary>
      {msg && <p role="status" className={css.note}>{msg}</p>}
      <ul>{rows.map((r) => <li key={r.user_id + r.academy_id}>
        <div><b>{/^GO\d+$/.test(r.name) && r.athlete ? r.athlete : r.name}</b>
          <small>{r.solo ? "ครูอิสระ" : `${r.academy} · ${r.role === "manager" ? "เจ้าของ" : "ครู"}`} · เข้ามา {day(r.since)}{r.go_id ? ` · นักกีฬา ${r.go_id}` : ""}</small></div>
        <button type="button" disabled={!!busy} onClick={() => void approve(r)}>{busy === r.user_id + r.academy_id ? "…" : "อนุมัติ"}</button>
      </li>)}</ul>
    </details>
  );
}
