"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import css from "./AutoFeed.module.css";

type Item = {
  id: number; at: string; kind: string; academy: string | null; name: string | null; actor: string | null; auto: boolean; via?: string | null;
  old: { role?: string; name?: string } | null; new: { role?: string; name?: string } | null; undone: boolean; can: boolean;
};
const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
const role = (r?: string) => r === "manager" ? "เจ้าของ" : "ครู";
const ERR: Record<string, string> = {
  TOO_OLD: "เกิน 30 วันแล้ว ย้อนรหัสผ่านเดิมไม่ได้", NAME_TAKEN: "มีสถาบันอื่นใช้ชื่อนี้อยู่แล้ว", NOT_ALLOWED: "บัญชีนี้ย้อนรายการนี้ไม่ได้", ALREADY: "รายการนี้ถูกเปลี่ยนไปแล้ว",
};

function say(i: Item): string {
  const n = i.name ?? "บัญชีนี้", by = i.auto ? "ระบบ" : i.via ? "ผู้ดูแลสั่งผ่านแชท" : i.actor, pre = i.auto ? "ระบบ" : i.via ? "ผู้ดูแลสั่งผ่านแชท: " : i.actor ? `${i.actor} ` : "";
  switch (i.kind) {
    case "join": return `${n} เข้าร่วมเป็น${role(i.new?.role)}`;
    case "approve": return `${pre}อนุมัติ ${n}`;
    case "owner": return `ระบบตั้ง ${n} เป็นเจ้าของ`;
    case "role": return `${pre}เปลี่ยน ${n} เป็น${role(i.new?.role)}`;
    case "remove": return `${pre}เอา ${n} ออก`;
    case "swap": return `สลับเจ้าของเป็น ${n}${i.old?.name ? ` (เดิม ${i.old.name})` : ""}`;
    case "claim": return `${n} แจ้งว่าเป็นเจ้าของ`;
    case "reset": return `${by ?? "ครู"} รีเซ็ตรหัสผ่านของ ${n}`;
    case "rename": return `เปลี่ยนชื่อ “${i.old?.name ?? ""}” เป็น “${i.new?.name ?? ""}”`;
    case "new_academy": return `${pre}เพิ่มสถาบันใหม่ “${i.new?.name ?? ""}”`;
    default: return n;
  }
}

/** Everything the automatic system and staff did, newest first; each row can be undone and put back. */
export default function AutoFeed({ academyId, title, reload = 0, onChanged }: { academyId?: string; title: string; reload?: number; onChanged?: () => void }) {
  const [data, setData] = useState<{ total: number; items: Item[] } | null>(null);
  const [limit, setLimit] = useState(academyId ? 5 : 8);
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data: d, error } = await staffDb()!.rpc("gt_auto_feed_v1", { p_academy: academyId ?? null, p_limit: limit });
    if (!error && d?.ok) setData(d);
  }, [academyId, limit]);
  useEffect(() => { queueMicrotask(() => void load()); }, [load, reload]);

  async function flip(i: Item) {
    const text = say(i);
    const warn = i.kind === "reset" ? "\nรหัสผ่านจะกลับเป็นรหัสเดิมก่อนรีเซ็ต และเครื่องที่เข้าอยู่จะออกจากระบบ" : i.kind === "new_academy" ? "\nสถาบันนี้จะถูกซ่อน ข้อมูลไม่ถูกลบ" : "";
    if (!i.undone && !window.confirm(`ย้อนกลับรายการนี้?\n${text}${warn}`)) return;
    setBusy(i.id); setMsg("");
    const { data: r, error } = await staffDb()!.rpc("gt_auto_undo_v1", { p_id: i.id, p_redo: i.undone });
    setBusy(0);
    setMsg(error || !r?.ok ? ERR[r?.error] ?? "ทำรายการไม่สำเร็จ กรุณาลองใหม่" : i.undone ? "เอากลับมาแล้ว" : "ย้อนกลับแล้ว");
    await load(); onChanged?.();
  }

  if (!data?.items.length) return null;
  return (
    <section className={css.feed} aria-label={title}>
      <h2>{title}</h2>
      {msg && <p role="status" className={css.msg}>{msg}</p>}
      <ul>{data.items.map((i) => (
        <li key={i.id} className={i.undone ? css.undone : undefined}>
          <div><p>{say(i)}</p><small>{!academyId && i.academy && i.kind !== "new_academy" ? `${i.academy} · ` : ""}{when(i.at)}{i.undone && i.kind !== "claim" ? " · ย้อนกลับแล้ว" : ""}</small></div>
          {i.can && !(i.undone && i.kind === "reset") && <button type="button" disabled={!!busy} onClick={() => void flip(i)}>{busy === i.id ? "…" : i.undone ? "เอากลับมา" : "ย้อนกลับ"}</button>}
        </li>))}</ul>
      {data.total > data.items.length && limit < 200 && <button type="button" className={css.more} onClick={() => setLimit(Math.min(200, limit + 20))}>ดูเพิ่ม</button>}
    </section>
  );
}
