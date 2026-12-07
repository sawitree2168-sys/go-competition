"use client";

import { useState } from "react";
import { isPlatformAdmin, staffDb, useStaff } from "../_lib/staff";

type Row = { id: string; go_id: string; name: string; status: "unprepared" | "ready" | "prepared" | "needs_review" };
const labels: Record<Row["status"], string> = { unprepared: "ยังไม่ได้เตรียมบัญชี", ready: "บัญชีพร้อมแล้ว", prepared: "เตรียมบัญชีสำเร็จ", needs_review: "ต้องตรวจสอบ" };

export default function PrepareAthleteAccounts({ tournamentId }: { tournamentId: string }) {
  const staff = useStaff();
  const [input, setInput] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  if (!isPlatformAdmin(staff)) return null;
  const ids = [...new Set(input.toUpperCase().match(/GO[0-9-]{4,16}/g) ?? [])];

  async function call(action: "preview" | "prepare", goIds: string[]) {
    const db = staffDb();
    if (!db) throw Error("ระบบยังไม่พร้อม");
    const { data, error: failure } = await db.functions.invoke("prepare-athlete-accounts", { body: { action, tournament_id: tournamentId, go_ids: goIds } });
    if (failure || !Array.isArray(data?.results)) throw Error("ดำเนินการไม่สำเร็จ กรุณาตรวจสถานะอีกครั้ง");
    return data.results as Row[];
  }

  async function preview() {
    setBusy(true); setError(""); setProgress(""); setRows([]);
    try {
      if (ids.length < 1 || ids.length > 100) throw Error("วางรายชื่อที่มี GO ID จำนวน 1–100 คน");
      setRows(await call("preview", ids));
    } catch (e) { setError(e instanceof Error ? e.message : "ตรวจสอบไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function prepare() {
    const pending = rows.filter(r => r.status === "unprepared");
    setBusy(true); setError("");
    try {
      for (let i = 0; i < pending.length; i += 10) {
        setProgress(`กำลังเตรียมบัญชี ${i + 1}–${Math.min(i + 10, pending.length)} จาก ${pending.length} คน`);
        const result = await call("prepare", pending.slice(i, i + 10).map(r => r.go_id));
        setRows(current => current.map(row => result.find(r => r.go_id === row.go_id) ?? row));
      }
      setProgress("ดำเนินการครบแล้ว ตรวจผลรายคนด้านล่าง");
    } catch (e) { setError(e instanceof Error ? e.message : "เตรียมบัญชีไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  return <section className="rounded-2xl border-2 border-[#2f6fc4] bg-white p-4 text-[#173861] sm:p-6" aria-labelledby="prepare-accounts-title">
    <h2 id="prepare-accounts-title" className="text-xl font-bold">เตรียมบัญชีนักกีฬา</h2>
    <p className="mt-2">เตรียมบัญชีและผูกกับโปรไฟล์เดิม เพื่อให้นักกีฬาใช้ชื่อหรือ GO ID กับรหัสเริ่มต้นเข้าใช้งานได้ภายหลัง</p>
    <p className="mt-2 text-sm">การเตรียมบัญชีจะไม่บันทึกว่านักกีฬาเข้าสู่ระบบแล้ว บัญชีที่ผูกไว้แล้วจะคงเดิม</p>
    <label className="mt-4 block font-semibold" htmlFor="prepare-go-ids">รายชื่อหรือ GO ID ที่ต้องการเตรียมบัญชี (ไม่เกิน 100 คน)</label>
    <textarea id="prepare-go-ids" value={input} disabled={busy} onChange={e => { setInput(e.target.value); setRows([]); setProgress(""); }} rows={4} className="mt-2 w-full rounded-xl border-2 border-[#97b5dc] p-3 text-base" placeholder="วางรายชื่อพร้อม GO ID จากประกาศได้เลย" />
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button disabled={busy || !ids.length} onClick={preview} className="min-h-12 rounded-xl bg-[#1556b8] px-5 font-semibold text-white disabled:opacity-50">ตรวจสอบ {ids.length} คน</button>
      {rows.some(r => r.status === "unprepared") && <button disabled={busy} onClick={prepare} className="min-h-12 rounded-xl bg-[#e7be52] px-5 font-semibold text-[#173861] disabled:opacity-50">เตรียมบัญชี {rows.filter(r => r.status === "unprepared").length} คน</button>}
    </div>
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    {progress && <p role="status" className="mt-3">{progress}</p>}
    {rows.length > 0 && <>
      <p className="mt-4 font-semibold">บัญชีพร้อม {rows.filter(r => ["ready", "prepared"].includes(r.status)).length} / {rows.length} คน · ต้องตรวจสอบ {rows.filter(r => r.status === "needs_review").length} คน</p>
      <ul className="mt-3 max-h-96 space-y-2 overflow-auto">{rows.map(row => <li key={row.go_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c5d5ea] p-3">
        <a href={`/athletes/${row.id}`} target="_blank" rel="noreferrer" className="font-semibold underline">{row.name} · {row.go_id}</a>
        <span className={row.status === "needs_review" ? "text-red-700" : "text-[#245b38]"}>{labels[row.status]}</span>
      </li>)}</ul>
    </>}
  </section>;
}
