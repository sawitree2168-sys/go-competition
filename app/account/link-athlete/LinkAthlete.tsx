"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";

type Found = { go_id: string; name: string; rank: string | null; linked: boolean; mine: boolean };
type Req = { id: string; go_id: string; name: string; status: "pending" | "approved" | "rejected" | "cancelled"; created_at: string; decision_note: string | null } | null;
type State = { kind: "loading" } | { kind: "out" } | { kind: "has"; name: string; go_id: string } | { kind: "ready"; req: Req };

const ERR: Record<string, string> = {
  NOT_FOUND: "ไม่พบรหัส GO นี้ในทะเบียน ตรวจตัวเลขอีกครั้ง (ดูได้จากหน้าทำเนียบนักกีฬา)",
  LINKED_ELSEWHERE: "โปรไฟล์นี้เชื่อมกับบัญชีอื่นอยู่แล้ว · ถ้าเป็นของคุณ ให้เข้าสู่ระบบด้วยบัญชีนักกีฬาเดิม (บัญชีนั้นสลับไปหน้าสถาบัน/กรรมการได้ถ้ามีสิทธิ์) หรือแจ้งแอดมิน",
  HAS_ATHLETE: "บัญชีนี้เชื่อมกับโปรไฟล์นักกีฬาแล้ว",
  PENDING: "มีคำขอที่รอแอดมินตรวจอยู่แล้ว",
  SIGNED_OUT: "กรุณาเข้าสู่ระบบก่อน",
};

/** Ask the admin to link this account to an athlete profile, by exact GO ID only. */
export default function LinkAthlete() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [goId, setGoId] = useState("");
  const [note, setNote] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const db = staffDb();
    if (!db) { setState({ kind: "out" }); return; }
    const { data: s } = await db.auth.getSession();
    if (!s.session) { setState({ kind: "out" }); return; }
    const [{ data: access }, { data: req }] = await Promise.all([db.rpc("gt_my_access_v1"), db.rpc("gt_my_athlete_link_v1")]);
    if (access?.athlete) { setState({ kind: "has", name: access.athlete.name, go_id: access.athlete.go_id }); return; }
    setState({ kind: "ready", req: (req ?? null) as Req });
  }, []);
  useEffect(() => { queueMicrotask(() => { void load(); }); }, [load]);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(""); setFound(null);
    if (!goId.trim()) return;
    setBusy(true);
    const { data, error } = await staffDb()!.rpc("gt_athlete_link_lookup_v1", { p_go_id: goId });
    setBusy(false);
    if (error || !data?.ok) { setMsg(ERR[data?.error] ?? "ค้นหาไม่สำเร็จ กรุณาลองใหม่"); return; }
    setFound(data as Found);
  };
  const send = async () => {
    if (!found) return;
    setBusy(true); setMsg("");
    const { data, error } = await staffDb()!.rpc("gt_athlete_link_request_v1", { p_go_id: found.go_id, p_note: note });
    setBusy(false);
    if (error || !data?.ok) { setMsg(ERR[data?.error] ?? "ส่งคำขอไม่สำเร็จ กรุณาลองใหม่"); return; }
    setFound(null); setGoId(""); setNote("");
    await load();
  };
  const cancel = async () => { setBusy(true); await staffDb()!.rpc("gt_athlete_link_cancel_v1"); setBusy(false); await load(); };

  if (state.kind === "loading") return <p role="status" className="py-16 text-center text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (state.kind === "out") return <div className="gt-card space-y-3 p-6 text-center"><h1 className="text-xl font-bold">กรุณาเข้าสู่ระบบก่อน</h1><Link href="/login?next=/account/link-athlete" className="gt-cta-btn inline-flex min-h-12 items-center px-6">เข้าสู่ระบบ</Link></div>;
  if (state.kind === "has") return <div className="gt-card space-y-3 p-6">
    <h1 className="text-xl font-bold">บัญชีนี้เชื่อมกับโปรไฟล์นักกีฬาแล้ว</h1>
    <p><b>{state.name}</b> · {state.go_id}</p>
    <Link href="/account" className="gt-cta-btn inline-flex min-h-11 items-center px-5">ไปโปรไฟล์นักกีฬา →</Link>
  </div>;

  const req = state.req;
  return (
    <div className="space-y-4">
      <section className="gt-card border-t-4 border-t-[var(--gt-cta)] p-5">
        <h1 className="text-xl font-bold sm:text-2xl">เชื่อมโปรไฟล์นักกีฬากับบัญชีนี้</h1>
        <p className="mt-2 text-[var(--gt-muted)]">สำหรับครู เจ้าของสถาบัน กรรมการ หรือผู้จัดที่เป็นนักกีฬาด้วย · กรอก<b>รหัส GO</b>ของตัวเอง แอดมินจะตรวจและยืนยันก่อนเชื่อม (ระบบไม่เชื่อมจากชื่อที่คล้ายกัน) · รหัสผ่านเดิมไม่เปลี่ยน</p>
      </section>

      {req?.status === "pending" ? (
        <section className="gt-card space-y-3 border-2 border-[#e3b23c] p-5" role="status">
          <h2 className="text-lg font-bold">ส่งคำขอแล้ว · รอแอดมินยืนยัน</h2>
          <p><b>{req.name}</b> · {req.go_id}</p>
          <p className="text-sm text-[var(--gt-muted)]">เมื่อแอดมินยืนยัน ปุ่ม “โหมดปัจจุบัน” ด้านบนจะมีโหมดนักกีฬาให้เลือกทันที</p>
          <button type="button" onClick={() => void cancel()} disabled={busy} className="gt-outline-btn min-h-11 px-4 font-semibold">ยกเลิกคำขอ</button>
        </section>
      ) : (
        <section className="gt-card space-y-4 p-5">
          {req?.status === "rejected" && <p className="rounded-xl border border-[var(--gt-bad)] p-3 text-sm">คำขอครั้งก่อน ({req.go_id}) ไม่ผ่านการยืนยัน{req.decision_note ? ` · ${req.decision_note}` : ""} · ส่งใหม่ได้</p>}
          <form onSubmit={lookup} className="space-y-2">
            <label htmlFor="go-id" className="block font-semibold">รหัส GO ของคุณ</label>
            <div className="flex gap-2">
              <input id="go-id" value={goId} onChange={(e) => setGoId(e.target.value)} inputMode="text" autoComplete="off" placeholder="เช่น GO41250826" className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-[var(--gt-line)] px-3 text-lg" />
              <button type="submit" disabled={busy || !goId.trim()} className="gt-cta-btn min-h-12 px-5 disabled:opacity-60">ตรวจ</button>
            </div>
            <Link href="/dan" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--gt-brand)] underline">ไม่ทราบรหัส GO? ค้นที่ทำเนียบนักกีฬา</Link>
          </form>
          {found && (
            <div className="space-y-3 rounded-2xl border-2 border-[var(--gt-cta)] bg-[var(--gt-cta-soft)] p-4">
              <p className="text-sm text-[var(--gt-muted)]">พบในทะเบียน</p>
              <p className="text-xl font-bold">{found.name}</p>
              <p className="text-sm">{found.go_id}{found.rank ? ` · ${found.rank}` : ""}</p>
              {found.mine ? <p>โปรไฟล์นี้เป็นของบัญชีนี้อยู่แล้ว</p> : found.linked ? <p role="alert" className="text-[var(--gt-bad)]">{ERR.LINKED_ELSEWHERE}</p> : <>
                <label htmlFor="note" className="block text-sm font-semibold">ข้อความถึงแอดมิน (ไม่บังคับ)</label>
                <input id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="เช่น เป็นครูสถาบัน GO MASTER และลงแข่งในชื่อนี้" className="min-h-11 w-full rounded-xl border-2 border-[var(--gt-line)] px-3" />
                <button type="button" onClick={() => void send()} disabled={busy} className="gt-cta-btn min-h-12 w-full font-semibold disabled:opacity-60">ใช่ นี่คือฉัน · ส่งให้แอดมินยืนยัน</button>
              </>}
            </div>
          )}
          {msg && <p role="alert" className="rounded-xl border border-[var(--gt-bad)] p-3 text-sm text-[var(--gt-bad)]">{msg}</p>}
        </section>
      )}
      <Link href="/account" className="inline-flex min-h-11 items-center font-semibold text-[var(--gt-brand)] underline">← บัญชีของฉัน</Link>
    </div>
  );
}
