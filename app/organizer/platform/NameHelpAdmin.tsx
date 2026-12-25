"use client";

import { useCallback, useEffect, useState } from "react";
import { staffDb } from "../_lib/staff";

type Help = { id: number; name: string; phone: string; candidates: { go_id: string; name: string; events: number }[]; status: "open" | "same" | "new"; go_id: string | null; at: string };

/** นักกีฬาที่กด "ไม่แน่ใจ" ตอนสมัคร: ครูโทรถาม แล้วเลือกว่าเป็นคนเดิมหรือคนใหม่ */
export default function NameHelpAdmin() {
  const [items, setItems] = useState<Help[]>([]);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ id: number; go: string | null; text: string } | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const { data } = await staffDb()!.rpc("gt_admin_name_help_v1");
    setItems((data as Help[] | null) ?? []);
  }, []);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);
  const decide = async () => {
    if (!ask) return;
    setBusy(true); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_admin_name_help_decide_v1", { p_id: ask.id, p_go_id: ask.go });
    setBusy(false); setAsk(null);
    setMsg(error || !data?.ok ? "บันทึกไม่สำเร็จ กรุณาลองใหม่" : `บันทึกแล้ว · แจ้งนักกีฬาให้ใช้รหัส ${data.go_id}`);
    await load();
  };
  if (!items.length) return null;
  const open = items.filter((i) => i.status === "open");
  const btn = "gt-outline-btn min-h-12 w-full px-3 text-left font-semibold";
  return <section id="name-help" className="gt-card scroll-mt-24 space-y-3 p-4" aria-labelledby="name-help-h">
    <h2 id="name-help-h" className="text-xl font-bold">นักกีฬาขอให้ช่วยตรวจชื่อ ({open.length})</h2>
    <ul className="grid gap-3 lg:grid-cols-2">{open.map((h) => <li key={h.id} className="space-y-2 rounded-2xl border-2 border-[var(--gt-line)] p-3.5">
      <p className="text-lg font-bold">{h.name}</p>
      <a href={`tel:${h.phone}`} className="inline-flex min-h-11 items-center font-semibold underline">โทร {h.phone}</a>
      {ask?.id === h.id ? <div className="space-y-2 rounded-xl bg-[var(--gt-cta-soft)] p-3"><p className="font-semibold">{ask.text}</p>
        <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void decide()} className="gt-cta-btn min-h-12 flex-1 font-semibold">ใช่</button><button type="button" disabled={busy} onClick={() => setAsk(null)} className="gt-outline-btn min-h-12 flex-1 font-semibold">ยังไม่ทำ</button></div></div>
        : <>{h.candidates.map((c) => <button key={c.go_id} type="button" className={btn} onClick={() => setAsk({ id: h.id, go: c.go_id, text: `${h.name} คือ ${c.name} (${c.go_id}) ใช่ไหมคะ` })}>คนเดียวกับ {c.name} · {c.go_id}{c.events ? ` · ${c.events} งาน` : ""}</button>)}
          <button type="button" className={btn} onClick={() => setAsk({ id: h.id, go: null, text: `${h.name} เป็นคนใหม่ ออก GO ID ใหม่ ใช่ไหมคะ` })}>คนใหม่ ออก GO ID</button></>}
    </li>)}</ul>
    {items.length > open.length && <details><summary className="min-h-11 cursor-pointer content-center font-semibold">ตรวจแล้ว ({items.length - open.length})</summary>
      <ul className="space-y-1 text-sm">{items.filter((i) => i.status !== "open").map((h) => <li key={h.id}>{h.name} · {h.go_id} · {h.status === "new" ? "คนใหม่" : "คนเดิม"}</li>)}</ul></details>}
    {msg && <p role="status" className="rounded-xl bg-[var(--gt-cta-soft)] p-3">{msg}</p>}
  </section>;
}
