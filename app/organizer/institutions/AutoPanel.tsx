"use client";

import { useCallback, useEffect, useState } from "react";
import AutoFeed from "@/components/AutoFeed";
import { staffDb } from "../_lib/staff";
import css from "./invites.module.css";

type Waiting = { academy_id: string; academy: string; user_id: string; role: "manager" | "teacher"; solo: boolean; since: string; name: string; auto_at: string | null; blocked: boolean };
type Alert = { user_id: string; name: string; why: "resets" | "joins" | "claim"; n: number; academy_id: string | null; academy: string | null };
const left = (iso: string) => {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
  return d > 1 ? `ระบบจะอนุมัติเองใน ${d} วัน` : "ระบบจะอนุมัติเองภายในวันนี้";
};

/** The system runs by itself; this shows only what is abnormal, who is waiting, and everything that can be undone. */
export default function AutoPanel({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = useState<Waiting[] | null>(null);
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [turn, setTurn] = useState(0);
  const load = useCallback(async () => {
    const db = staffDb()!;
    const [w, a] = await Promise.all([db.rpc("gt_platform_unverified_staff_v1"), db.rpc("gt_auto_attention_v1")]);
    if (w.error || a.error) { setMsg("โหลดสถานะระบบไม่สำเร็จ กรุณาลองใหม่"); return; }
    setRows((w.data ?? []) as Waiting[]); setAlerts((a.data ?? []) as Alert[]);
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  async function act(fn: string, args: Record<string, unknown>, ask: string, done: string) {
    if (busy || (ask && !window.confirm(ask))) return;
    setBusy(true); setMsg("");
    const { data, error } = await staffDb()!.rpc(fn, args);
    setBusy(false);
    setMsg(error || !data?.ok ? "ทำรายการไม่สำเร็จ กรุณาลองใหม่" : data.resets ? `${done} · คืนรหัสผ่านเดิมให้ ${data.resets} คน` : done);
    await load(); setTurn((t) => t + 1); onChanged();
  }
  const stop = (u: { user_id: string; name: string }) => act("gt_auto_stop_person_v1", { p_user: u.user_id }, `ระงับ ${u.name}?\nจะถูกเอาออกจากทุกสถาบัน และรหัสผ่านที่คนนี้รีเซ็ตใน 30 วันจะกลับเป็นรหัสเดิม`, `ระงับ ${u.name} แล้ว`);

  return (<>
    {msg && <p role="status" className={css.note}>{msg}</p>}
    {alerts && (alerts.length ? (
      <section className={css.alert} aria-label="เรื่องที่ต้องดู">
        <h2>มี {alerts.length} เรื่องที่ต้องดู</h2>
        <ul>{alerts.map((a) => <li key={a.why + a.user_id + a.academy_id}>
          <p><b>{a.name}</b> {a.why === "resets" ? `รีเซ็ตรหัสผ่านคนอื่น ${a.n} ครั้งใน 1 วัน` : a.why === "joins" ? `เข้าร่วม ${a.n} สถาบันใน 7 วัน` : `แจ้งว่าเป็นเจ้าของ ${a.academy}`}</p>
          <div>{a.why === "claim" ? <>
            <button type="button" disabled={busy} className={css.go} onClick={() => void act("gt_academy_swap_owner_v1", { p_academy: a.academy_id, p_to: a.user_id }, `สลับให้ ${a.name} เป็นเจ้าของ ${a.academy}?\nเจ้าของเดิมจะเป็นครู ย้อนกลับได้`, "สลับเจ้าของแล้ว")}>สลับให้</button>
            <button type="button" disabled={busy} onClick={() => void act("gt_academy_dismiss_claim_v1", { p_academy: a.academy_id, p_user: a.user_id }, "", "ไม่สลับ เก็บเรื่องแล้ว")}>ไม่สลับ</button>
          </> : <button type="button" disabled={busy} className={css.stop} onClick={() => void stop(a)}>ระงับคนนี้</button>}</div>
        </li>)}</ul>
      </section>
    ) : <p className={css.fine}><b>✓ ระบบทำงานเอง ไม่มีเรื่องต้องดู</b><span>ครูใหม่ใช้งานได้ทันที และได้สิทธิ์รีเซ็ตรหัสเองเมื่อครบ 3 วัน ถ้าผิดกดย้อนกลับด้านล่างได้</span></p>)}

    {!!rows?.length && <details className={css.verify}>
      <summary><span>ครูใหม่ยังไม่ครบ 3 วัน {rows.length} คน<small>ไม่ต้องทำอะไรก็ได้ หรือกดอนุมัติเลยถ้ารู้จัก</small></span></summary>
      <ul>{rows.map((r) => <li key={r.user_id + r.academy_id}>
        <div><b>{r.name}</b><small>{r.solo ? "ครูอิสระ" : `${r.academy} · ${r.role === "manager" ? "เจ้าของ" : "ครู"}`}</small>
          <small>{r.blocked ? "ไม่ให้สิทธิ์รีเซ็ตรหัส" : r.auto_at ? left(r.auto_at) : "เป็นนักเรียนของที่นี่ด้วย ระบบจึงไม่อนุมัติเอง"}</small></div>
        <button type="button" disabled={busy} onClick={() => void act("gt_academy_verify_staff_v1", { p_academy: r.academy_id, p_user: r.user_id, p_on: true }, "", `อนุมัติ ${r.name} แล้ว`)}>อนุมัติเลย</button>
      </li>)}</ul>
    </details>}
    <AutoFeed title="สิ่งที่เกิดขึ้นล่าสุด" reload={turn} onChanged={() => { void load(); onChanged(); }} />
  </>);
}
