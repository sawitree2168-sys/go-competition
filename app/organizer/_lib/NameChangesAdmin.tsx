"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "./staff";

type Change = { id: number; athlete_id: string; go_id: string; current: string; old: string; new: string; at: string; source: "self" | "revert"; reverted: boolean; latest: boolean };

const when = (iso: string) => new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * ประวัติที่นักกีฬาแก้ชื่อเอง · ผู้จัดเห็นเฉพาะนักกีฬาที่ลงงานของทีมตัวเอง เจ้าของระบบเห็นทั้งหมด
 * กด "ย้อนกลับ" = ใช้ชื่อเดิม (ย้อนได้เฉพาะการแก้ครั้งล่าสุดของคนนั้น)
 */
export default function NameChangesAdmin() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Change[] | null>(null);
  const [busy, setBusy] = useState(0);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async (term: string) => {
    const { data, error } = await staffDb()!.rpc("gt_admin_athlete_name_changes_v1", { p_query: term || null });
    if (error) { setErr(error.message.includes("ORGANIZER_LOCKED") ? "ส่วนผู้จัดถูกล็อก" : "โหลดไม่สำเร็จ"); setRows([]); return; }
    setErr(""); setRows((data ?? []) as Change[]);
  }, []);
  useEffect(() => { const t = setTimeout(() => { void load(q.trim()); }, 300); return () => clearTimeout(t); }, [q, load]);

  const revert = async (c: Change) => {
    if (!window.confirm(`ย้อนชื่อของ ${c.current}\nกลับเป็น “${c.old}” ?`)) return;
    setBusy(c.id); setMsg(""); setErr("");
    const { error } = await staffDb()!.rpc("gt_admin_athlete_name_revert_v1", { p_id: c.id });
    setBusy(0);
    if (error) { setErr(error.message.replace(/^.*?:\s*/, "") || "ย้อนกลับไม่สำเร็จ"); return; }
    setMsg(`ย้อนชื่อกลับเป็น “${c.old}” แล้ว`);
    await load(q.trim());
  };

  return (
    <section className="gt-card space-y-3 p-4" aria-labelledby="name-changes-h">
      <div>
        <h2 id="name-changes-h" className="font-bold">นักกีฬาแก้ชื่อเอง</h2>
        <p className="text-sm text-[var(--gt-muted)]">นักกีฬาแก้ชื่อ–นามสกุลได้เองที่หน้า “บัญชีของฉัน” · ถ้าแก้ผิด กด “ย้อนกลับ” เพื่อใช้ชื่อเดิม</p>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นชื่อ หรือรหัส GO"
        className="min-h-12 w-full rounded-xl border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 text-base" />
      {rows === null && <p className="text-sm text-[var(--gt-muted)]">กำลังโหลด…</p>}
      {rows && rows.length === 0 && !err && <p className="text-sm text-[var(--gt-muted)]">ยังไม่มีการแก้ชื่อ</p>}
      <ul className="space-y-2">
        {(rows ?? []).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--gt-line)] p-3">
            <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <span className="block break-words"><s className="text-[var(--gt-muted)]">{c.old}</s> → <b>{c.new}</b></span>
              <span className="block text-sm text-[var(--gt-muted)]">{c.go_id} · {when(c.at)} · {c.source === "revert" ? "ผู้จัดย้อนกลับ" : "นักกีฬาแก้เอง"}{c.reverted && c.source === "self" ? " · ย้อนกลับแล้ว" : ""}</span>
            </span>
            {c.source === "self" && c.latest && !c.reverted && (
              <button type="button" onClick={() => revert(c)} disabled={busy === c.id} className="gt-outline-btn min-h-11 px-4 text-sm font-semibold">
                {busy === c.id ? "กำลังย้อน…" : "↺ ย้อนกลับ"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {msg && <p role="status" className="text-sm font-semibold text-[var(--gt-good,#1e7b3c)]">✓ {msg}</p>}
      {err && <p role="alert" className="text-sm font-semibold text-[var(--gt-bad)]">{err}</p>}
    </section>
  );
}
