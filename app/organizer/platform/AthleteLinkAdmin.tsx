"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "../_lib/staff";

type Item = {
  id: string; go_id: string; athlete_name: string; note: string | null; status: string; created_at: string;
  decided_at: string | null; decision_note: string | null; account_name: string; account_kind: string | null;
  account_roles: string[]; still_free: boolean;
};
const STATUS: Record<string, string> = { pending: "รอตรวจ", approved: "เชื่อมแล้ว", rejected: "ไม่อนุมัติ", cancelled: "ผู้ขอยกเลิก" };
const ERR: Record<string, string> = {
  LINKED_ELSEWHERE: "โปรไฟล์นี้เชื่อมกับบัญชีอื่นไปแล้ว ระบบไม่ย้ายให้ · ให้เจ้าตัวใช้บัญชีนักกีฬาเดิม",
  HAS_ATHLETE: "บัญชีผู้ขอเชื่อมกับนักกีฬาคนอื่นอยู่แล้ว", NOT_FOUND: "ไม่พบรหัส GO นี้ในทะเบียนแล้ว", NOT_PENDING: "คำขอนี้ถูกตัดสินไปแล้ว", NOT_ALLOWED: "เฉพาะเจ้าของระบบ",
};

/** Owner/admin confirms "this account belongs to the athlete with this GO ID" (for the mode switcher). */
export default function AthleteLinkAdmin() {
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data } = await staffDb()!.rpc("gt_athlete_link_requests_v1", { p_status: filter });
    setItems(data?.ok ? (data.items as Item[]) : []);
  }, [filter]);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);
  const decide = async (it: Item, approve: boolean) => {
    setBusy(it.id); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_athlete_link_decide_v1", { p_id: it.id, p_approve: approve, p_note: null });
    setBusy("");
    if (error || !data?.ok) { setMsg(ERR[data?.error] ?? "บันทึกไม่สำเร็จ กรุณาลองใหม่"); return; }
    setMsg(approve ? `เชื่อม ${it.athlete_name} กับบัญชี ${it.account_name} แล้ว` : "บันทึกว่าไม่อนุมัติแล้ว");
    await load();
  };
  return (
    <section id="athlete-links" className="gt-card scroll-mt-24 space-y-3 p-4" aria-labelledby="athlete-links-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="athlete-links-h" className="mr-auto font-bold">คำขอเชื่อมโปรไฟล์นักกีฬา (สลับโหมด)</h2>
        <button type="button" aria-pressed={filter === "pending"} onClick={() => setFilter("pending")} className="gt-outline-btn min-h-11 px-3 text-sm">รอตรวจ</button>
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className="gt-outline-btn min-h-11 px-3 text-sm">ทั้งหมด</button>
      </div>
      <p className="text-sm text-[var(--gt-muted)]">ครู/สถาบัน/กรรมการ/ผู้จัดที่เป็นนักกีฬาด้วย ขอเชื่อมบัญชีกับรหัส GO ของตัวเอง · ระบบจับคู่ด้วยรหัส GO ตรงทุกตัวเท่านั้น · ไม่ย้ายโปรไฟล์ที่มีเจ้าของแล้ว · ไม่เปลี่ยนรหัสผ่าน</p>
      {items === null ? <p className="text-[var(--gt-muted)]">กำลังโหลด…</p> : items.length === 0 ? <p className="text-[var(--gt-muted)]">ไม่มีคำขอ</p> : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className="rounded-xl border-2 border-[var(--gt-line)] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold">{it.athlete_name} <span className="font-normal text-[var(--gt-muted)]">· {it.go_id}</span></p>
                  <p className="text-sm">ขอโดยบัญชี: <b>{it.account_name}</b>{it.account_roles.length ? ` (${it.account_roles.join(", ")})` : ""}</p>
                  {it.note && <p className="text-sm text-[var(--gt-muted)]">“{it.note}”</p>}
                  <p className="text-xs text-[var(--gt-muted)]">{new Date(it.created_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })} · {STATUS[it.status] ?? it.status}</p>
                  {it.status === "pending" && !it.still_free && <p className="text-sm text-[var(--gt-bad)]">{ERR.LINKED_ELSEWHERE}</p>}
                </div>
                {it.status === "pending" && (
                  <div className="flex gap-2">
                    <button type="button" disabled={!!busy || !it.still_free} onClick={() => void decide(it, true)} className="min-h-11 rounded-xl bg-green-700 px-4 font-semibold text-white disabled:opacity-50">ยืนยัน เชื่อม</button>
                    <button type="button" disabled={!!busy} onClick={() => void decide(it, false)} className="min-h-11 rounded-xl border border-red-400 px-4 font-semibold text-red-700">ไม่อนุมัติ</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {msg && <p role="status" className="rounded-xl bg-[var(--gt-cta-soft)] p-3 text-sm">{msg}</p>}
    </section>
  );
}
