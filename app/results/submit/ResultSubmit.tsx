"use client";
/* eslint-disable @next/next/no-img-element -- local previews and approved illustration */

import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SectionHeading } from "@/components/SiteDesign";
import StatsUpdatesLink from "@/components/StatsUpdatesLink";
import { historyWallHref } from "@/lib/history-wall-href";
import { staffDb } from "@/app/organizer/_lib/staff";
import {
  COMMON_DIVISIONS, Coverage, DivisionChips, EventChoice, EventPicker, More, MoreQuestion, NotEnoughExample,
  ReceivedList, StepTitle, WallExample, divisionKey,
} from "./SubmitParts";
import { MyReceipts, ReceiptStatus } from "./ReceiptStatus";
import { receiptStoreKeys, type PhotoReceipt } from "@/lib/photo-workflow";

type Evidence = { id: string; file: File; url: string };
type Receipt = { id: string; token: string; status: string; data?: PhotoReceipt | null };
type Pending = { id: string; token: string; files: { id: string; path: string; name: string }[] };
type Context = { id: string; title: string; division: string; divisions: string[]; athletes: string[] };
const FORMATS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const statusLabels: Record<string, string> = {
  uploading: "ยังส่งภาพไม่ครบ",
  pending: "รับภาพแล้ว • รอผู้ดูแลตรวจสอบ",
  draft: "กำลังตรวจข้อมูลฉบับร่าง",
  approved: "อนุมัติผลแล้ว",
  rejected: "ผู้ดูแลไม่อนุมัติ",
};
const control = "mt-1 block min-h-11 w-full rounded-lg border border-[var(--gt-line)] bg-[var(--gt-surface)] px-3 text-base";
const UUID = /^[a-f0-9-]{36}$/;

function db(token?: string) {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: token ? { "x-gt-upload-token": token } : {} },
  });
}

export default function ResultSubmit({ context, initialAthlete, initialTitle = "", initialUnit = "" }: { context: Context | null; initialAthlete: string; initialTitle?: string; initialUnit?: string }) {
  const [files, setFiles] = useState<Evidence[]>([]);
  const [athlete, setAthlete] = useState(initialAthlete);
  const [event, setEvent] = useState(initialTitle);
  const [division, setDivision] = useState(context?.division ?? "");
  const [scope] = useState<"athlete" | "division">("division");
  const [multipleDivisions, setMultipleDivisions] = useState(false);
  const [note, setNote] = useState("");
  const [credit, setCredit] = useState({ name: "", kind: "parent" as "parent" | "teacher", hidden: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [picked, setPicked] = useState<EventChoice | null>(null);
  const [coverageState, setCoverageState] = useState<{ key: string; data: Coverage | null }>({ key: "", data: null });
  const [divisions, setDivisions] = useState<string[]>(initialUnit ? [initialUnit] : []);
  const [more, setMore] = useState<More>("unknown");
  const [moreNote, setMoreNote] = useState("");
  const [mine, setMine] = useState<PhotoReceipt[]>([]);
  const [eventDate, setEventDate] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef<Pending | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const activeUrls = urls.current;
    return () => activeUrls.forEach(URL.revokeObjectURL);
  }, []);

  const searchEvents = useCallback(async (q: string) => {
    const { data } = await db().rpc("gt_photo_event_search_v1", { p_q: q });
    return (data ?? []) as EventChoice[];
  }, []);

  const loadCoverage = useCallback(async (title: string, historyId: string | null) => {
    const { data } = await db().rpc("gt_photo_event_coverage_v1", { p_event: title, p_history_event_id: historyId });
    return (data ?? null) as Coverage | null;
  }, []);

  const coverageKey = `${event.trim()}|${picked?.history_id ?? ""}`;
  const coverage = coverageState.key === coverageKey ? coverageState.data : null;
  const coverageLoading = event.trim().length >= 3 && coverageState.key !== coverageKey;
  useEffect(() => {
    if (context) return;
    const title = event.trim();
    if (title.length < 3) return;
    let live = true;
    const key = `${title}|${picked?.history_id ?? ""}`;
    const t = setTimeout(() => {
      void loadCoverage(title, picked?.history_id ?? null).then(c => { if (live) setCoverageState({ key, data: c }); });
    }, picked ? 0 : 600);
    return () => { live = false; clearTimeout(t); };
  }, [context, event, picked, loadCoverage]);

  const fetchReceipt = useCallback(async (id: string, token: string) => {
    const { data } = await db().rpc("gt_photo_receipt_v2", { p_id: id, p_token: token });
    return (data ?? null) as PhotoReceipt | null;
  }, []);

  /** Re-open a receipt's event and divisions for sending again (from "ส่งภาพใหม่"). */
  const prefillFrom = useCallback((r: PhotoReceipt) => {
    urls.current.forEach(URL.revokeObjectURL);
    urls.current.clear();
    pending.current = null;
    setReceipt(null);
    setFiles([]);
    setEvent(r.event);
    setPicked(r.history_event_id ? { title: r.event, history_id: r.history_event_id, date: null } : null);
    setDivisions(r.divisions.filter(d => !r.imported_divisions.includes(d)));
    setMore("unknown");
    setMoreNote("");
    setNote(`ส่งภาพใหม่แทนรหัส ${r.id}`);
    history.replaceState(null, "", location.pathname);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    const id = params.get("receipt");
    const token = params.get("key");
    const stored = receiptStoreKeys();
    const resend = new URLSearchParams(location.search).get("resend");
    if (stored.length) void db().rpc("gt_photo_receipts_v1", { p_items: stored }).then(({ data }) => {
      const list = ((data ?? []) as PhotoReceipt[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
      setMine(list);
      const again = resend && UUID.test(resend) ? list.find(r => r.id === resend) : null;
      if (again && !id) prefillFrom(again);
    });
    // Signed-in senders: "ต้องส่งใหม่" from the account inbox works on any phone.
    const signed = staffDb();
    if (resend && UUID.test(resend) && !id && signed && !stored.some(r => r.id === resend)) {
      void signed.rpc("gt_my_photo_submissions_v1").then(({ data }) => {
        const r = ((data ?? []) as PhotoReceipt[]).find(x => x.id === resend);
        if (r) prefillFrom(r);
      });
    }
    if (!id || !token || !UUID.test(id) || !UUID.test(token)) return;
    void fetchReceipt(id, token).then(data => {
      if (data) {
        setReceipt({ id, token, status: data.status, data });
      } else setError("ไม่พบข้อมูลรับเรื่อง หรือลิงก์ไม่ถูกต้อง");
    });
  }, [fetchReceipt, prefillFrom, context]);

  const missing = context ? [] : [
    event.trim().length < 3 && "ชื่อรายการ",
    !divisions.length && "รุ่นในภาพ",
    !files.length && "ภาพผลการแข่งขัน",
  ].filter(Boolean) as string[];
  const receivedKeys = new Set((coverage?.divisions ?? []).map(d => divisionKey(d.name)));
  const divisionOptions = (() => {
    const out: string[] = [];
    const add = (d: string) => { if (!out.some(o => divisionKey(o) === divisionKey(d))) out.push(d); };
    (coverage?.divisions ?? []).forEach(d => add(d.name));
    if (!coverage?.history_id && !out.length) COMMON_DIVISIONS.forEach(add);
    return out;
  })();

  function resetForNext(keepEvent: boolean) {
    urls.current.forEach(URL.revokeObjectURL);
    urls.current.clear();
    pending.current = null;
    setReceipt(null);
    setFiles([]);
    setDivisions([]);
    setMultipleDivisions(false);
    setMore("unknown");
    setMoreNote("");
    setNote("");
    if (!keepEvent) { setEvent(""); setPicked(null); setEventDate(""); }
    history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function add(list: FileList | null) {
    if (!list) return;
    setError("");
    const next: Evidence[] = [];
    for (const file of Array.from(list)) {
      if (!Object.hasOwn(FORMATS, file.type)) {
        setError("รองรับภาพ JPG PNG และ WebP กรุณาแปลงภาพ HEIC ก่อนส่ง");
        continue;
      }
      if (!file.size || file.size > 10 * 1024 * 1024) {
        setError("แต่ละภาพต้องมีขนาดไม่เกิน 10 MB");
        continue;
      }
      if (files.length + next.length >= 12) {
        setError("รอบนี้รับได้ 12 ภาพ เก็บภาพที่รับไว้แล้วค่ะ กรุณากดส่งชุดนี้ก่อน แล้วกด ‘ส่งภาพต่อของรุ่นเดิม’ เพื่อส่งภาพที่เหลือในรอบใหม่");
        break;
      }
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      next.push({ id: crypto.randomUUID(), file, url });
    }
    setFiles([...files, ...next]);
  }

  function remove(file: Evidence) {
    URL.revokeObjectURL(file.url);
    urls.current.delete(file.url);
    setFiles(files.filter(row => row.id !== file.id));
    if (pending.current?.files.some(row => row.id === file.id)) pending.current = null;
  }

  async function send(form: React.FormEvent) {
    form.preventDefault();
    if (!files.length || (context && scope === "athlete" && !athlete.trim())) {
      setError(files.length ? "กรุณากรอกชื่อนักกีฬา" : "กรุณาแนบภาพอย่างน้อย 1 ภาพ");
      return;
    }
    if (!context && missing.length) {
      setError(`ยังขาด: ${missing.join(" • ")}`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      let submission = pending.current;
      if (!submission) {
        const token = crypto.randomUUID();
        const result = context
          ? await db().rpc("gt_photo_intake_history_v1", {
              p_token: token, p_event_id: context.id, p_division: division, p_scope: scope, p_athlete: scope === "athlete" ? athlete : "", p_note: note,
            })
          : await (staffDb() ?? db()).rpc("gt_photo_intake_start_v2", {
              p_token: token, p_event: event, p_history_event_id: picked?.history_id ?? null, p_divisions: divisions,
              p_more: more, p_more_note: more === "yes" ? moreNote : "", p_athlete: athlete,
              p_note: [eventDate && !picked?.history_id ? `วันที่แข่งขัน: ${eventDate}` : "", note].filter(Boolean).join("\n"),
            });
        if (result.error || !result.data) throw new Error(result.error?.message);
        submission = { id: result.data, token, files: [] };
        pending.current = submission;
        // ชื่อเครดิตขอบคุณในข่าวอัปเดตสถิติ (ไม่บังคับ · ถ้าบันทึกไม่ได้ก็ส่งภาพต่อได้)
        await db(token).rpc("gt_photo_set_credit_v1", { p_id: result.data, p_token: token, p_name: credit.hidden ? "" : credit.name, p_kind: credit.kind, p_hidden: credit.hidden || !credit.name.trim() }).then(() => undefined, () => undefined);
      }
      const client = db(submission.token);
      for (const [index, file] of files.entries()) {
        if (submission.files.some(saved => saved.id === file.id)) continue;
        setProgress(`กำลังส่งภาพ ${index + 1}/${files.length}…`);
        const extension = FORMATS[file.file.type as keyof typeof FORMATS];
        const path = `${submission.id}/${file.id}.${extension}`;
        const { error } = await client.storage.from("gt-result-intake").upload(path, file.file, { contentType: file.file.type, upsert: false });
        if (error && !["409", "Duplicate"].includes(error.statusCode ?? "")) throw error;
        submission.files.push({ id: file.id, path, name: file.file.name.slice(0, 200) });
      }
      const { id, token } = submission;
      const result = await client.rpc("gt_photo_intake_finish_v1", {
        p_id: id, p_token: token, p_files: submission.files.map(({ path, name }) => ({ path, name })),
      });
      if (result.error) {
        const check = await db().rpc("gt_photo_receipt_v1", { p_id: id, p_token: token });
        if (!check.data || check.data.status === "uploading") throw result.error;
      }
      setReceipt({ id, token, status: "pending" });
      void fetchReceipt(id, token).then(data => { if (data) setReceipt({ id, token, status: data.status, data }); });
      if (!context && event.trim().length >= 3) { const key = coverageKey; void loadCoverage(event.trim(), picked?.history_id ?? null).then(c => setCoverageState({ key, data: c })); }
      history.replaceState(null, "", `#receipt=${id}&key=${token}`);
      try { localStorage.setItem(`gt-photo-receipt:${id}`, token); } catch {}
      pending.current = null;
    } catch (cause) {
      const message = (cause as { message?: string }).message ?? "";
      setError(message.includes("TOO_MANY")
        ? "มีการส่งจำนวนมาก กรุณารอสักครู่แล้วลองอีกครั้ง"
        : "ส่งยังไม่สำเร็จ ภาพที่เลือกยังอยู่ กรุณาลองอีกครั้ง");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  if (receipt) return (
    <section className="gt-card mx-auto max-w-2xl space-y-5 p-6 text-center">
      {receipt.data?.status === "needs_resend" ? <h2 className="text-2xl font-bold text-red-800">ยังต้องส่งภาพใหม่ค่ะ</h2> : <>
        <img src="/design/thank-you.webp" width="240" height="220" alt="เด็กชายและเด็กหญิงชิบิไหว้ขอบคุณ" className="mx-auto h-auto w-52" />
        <h2 className="text-2xl font-bold">ขอบคุณสำหรับข้อมูลการแข่งขัน</h2>
      </>}
      {receipt.data?.event && <p className="break-words font-semibold">{receipt.data.event}{receipt.data.divisions.length ? ` • ${receipt.data.divisions.join(", ")}` : ""}</p>}
      {receipt.data ? <div role="status"><ReceiptStatus r={receipt.data} onResend={() => prefillFrom(receipt.data!)} /></div>
        : <p role="status" className="rounded-xl bg-blue-50 p-4">{statusLabels[receipt.status] ?? "รอตรวจสอบ"}</p>}
      <p className="text-sm">รหัสรับข้อมูล {receipt.id}</p>
      {!context && event.trim().length >= 3 && receipt.data?.status !== "needs_resend" && <div className="space-y-3 text-left">
        <p className="break-words text-center font-semibold">{event}</p>
        <ReceivedList coverage={coverage} loading={false} sending={[]} />
        {more !== "no" && <p className="rounded-xl bg-amber-50 p-3 text-center">รู้เฉพาะรุ่นของลูกก็ช่วยได้ค่ะ หากมีภาพของรุ่นเดิมเหลืออยู่ ส่งต่อในรอบใหม่ได้ หรือจะช่วยส่งรุ่นของเพื่อนด้วยก็ได้</p>}
      </div>}
      <p className="text-sm text-[var(--gt-muted)]">เก็บลิงก์หน้านี้ไว้เพื่อตรวจสถานะ ลิงก์มีรหัสส่วนตัวสำหรับใบรับเรื่องนี้</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button className="gt-outline-btn min-h-11 px-5" onClick={async () => {
          const data = await fetchReceipt(receipt.id, receipt.token);
          if (data) {
            setReceipt({ ...receipt, status: data.status, data });
          }
        }}>ตรวจสถานะ</button>
        {!context && event.trim().length >= 3 ? <>
          <button className="gt-cta-btn min-h-11 px-5" onClick={() => {
            const previous = [...divisions]; const previousId = receipt.id;
            resetForNext(true); setDivisions(previous); setMultipleDivisions(previous.length > 1);
            setNote(`ส่งภาพต่อของรุ่นเดิม จากรหัส ${previousId}`);
          }}>ส่งภาพต่อของรุ่นเดิม</button>
          <button className="gt-outline-btn min-h-11 px-5" onClick={() => resetForNext(true)}>ส่งอีกรุ่นของงานนี้</button>
          <button className="gt-outline-btn min-h-11 px-5" onClick={() => resetForNext(false)}>ส่งรายการอื่น</button>
        </> : <button className="gt-cta-btn min-h-11 px-5" onClick={() => {
          resetForNext(true);
          setNote(`ส่งภาพเพิ่มเติมจากรหัส ${receipt.id}`);
        }}>ส่งภาพเพิ่มเติม</button>}
      </div>
    </section>
  );

  const uploadBox = (
    <>
          <div className="space-y-2 rounded-xl border border-dashed border-blue-400 bg-[var(--gt-surface-2)] p-3 text-center">
            <p>ถ่ายรูปหรือแคปหน้าจอตารางผลทั้งรุ่น ให้เห็นรายชื่อและผลทุกรอบ</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => camera.current?.click()} className="gt-cta-btn min-h-11 px-4">ถ่ายรูป</button>
              <button type="button" onClick={() => picker.current?.click()} className="gt-outline-btn min-h-11 px-4">เลือกรูปจากเครื่อง</button>
            </div>
            <p className="text-xs text-[var(--gt-muted)]">แนบเพิ่มหรือถ่ายเพิ่มได้เรื่อย ๆ • รอบละ 12 ภาพ ภาพละไม่เกิน 10 MB • JPG / PNG / WebP</p>
          </div>
          <input ref={camera} className="hidden" type="file" accept={Object.keys(FORMATS).join(",")} capture="environment" onChange={e => { add(e.target.files); e.target.value = ""; }} />
          <input ref={picker} className="hidden" type="file" accept={Object.keys(FORMATS).join(",")} multiple onChange={e => { add(e.target.files); e.target.value = ""; }} />
          {files.length > 0 && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm font-semibold">แนบแล้ว {files.length}/12 ภาพ{files.length === 12 ? " · ครบจำนวนต่อรอบแล้ว ส่งชุดนี้ก่อน แล้วส่งภาพที่เหลือในรอบใหม่ได้ค่ะ" : " · กดถ่ายรูปหรือเลือกรูปเพื่อเพิ่มได้ ภาพเดิมยังอยู่"}</p>}
          {files.length > 0 && <div className="grid grid-cols-3 gap-3">{files.map(file => (
            <div className="relative" key={file.id}>
              <img src={file.url} alt={file.file.name} className="h-28 w-full rounded-xl border object-contain" />
              <button type="button" aria-label={`ลบภาพ ${file.file.name}`} className="absolute right-0 top-0 min-h-9 min-w-9 rounded-full bg-red-700 text-white" onClick={() => remove(file)}>×</button>
            </div>
          ))}</div>}
    </>
  );
  const noteBox = (
          <label className="block text-sm font-semibold">ข้อความเพิ่มเติม (ไม่บังคับ)
            <textarea className={`${control} py-2`} maxLength={1400} rows={3} value={note} onChange={e => { pending.current = null; setNote(e.target.value); }} />
          </label>
  );
  const creditBox = (
    <div className="space-y-3 rounded-2xl border border-[#d4a634] bg-white p-4">
      <p className="text-sm text-[var(--gt-muted)]">เมื่อผลเข้าสถิติแล้ว หน้า <Link href="/stats/updates" className="underline">ข่าวอัปเดตสถิติ</Link> จะขึ้นว่า “ขอบคุณข้อมูลจาก …” (ไม่บังคับ)</p>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-sm font-semibold">ผู้ส่งเป็น</legend>
        {([["parent", "ผู้ปกครอง"], ["teacher", "คุณครู"]] as const).map(([v, t]) => (
          <label key={v} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${credit.kind === v ? "border-[#0b3f86] bg-[#eef3fb]" : "border-[var(--gt-line)] bg-white"}`}>
            <input type="radio" name="credit-kind" checked={credit.kind === v} onChange={() => { pending.current = null; setCredit({ ...credit, kind: v }); }} />{t}</label>
        ))}
      </fieldset>
      <label className="block text-sm font-semibold">ชื่อที่ต้องการให้แสดง
        <input className={control} maxLength={60} disabled={credit.hidden} value={credit.name} placeholder={credit.kind === "teacher" ? "เช่น ครูนก · สถาบัน…" : "เช่น คุณแม่น้องภูมิ"}
          onChange={e => { pending.current = null; setCredit({ ...credit, name: e.target.value }); }} />
      </label>
      {!credit.hidden && <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-[var(--gt-muted)]">แตะเพื่อเติม:</span>
        {(credit.kind === "teacher" ? ["ครู", "คุณครู"] : ["คุณแม่น้อง", "คุณพ่อน้อง", "คุณ"]).map(x => (
          <button key={x} type="button" onClick={() => { pending.current = null; setCredit({ ...credit, name: x }); }} className="min-h-9 rounded-full border border-[var(--gt-line)] bg-[var(--gt-surface-2)] px-3 text-sm font-semibold">{x}…</button>
        ))}
      </div>}
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5" checked={credit.hidden} onChange={e => { pending.current = null; setCredit({ ...credit, hidden: e.target.checked }); }} />
        ไม่ประสงค์ออกนาม (ขึ้นว่า “{credit.kind === "teacher" ? "คุณครูท่านหนึ่ง" : "ผู้ปกครองท่านหนึ่ง"}”)
      </label>
      <p className="rounded-xl border border-dashed border-[#e7b93e] bg-[#fffaf0] px-3 py-2 text-sm font-bold">♥ ขอบคุณข้อมูลจาก {credit.hidden || !credit.name.trim() ? (credit.kind === "teacher" ? "คุณครูท่านหนึ่ง" : "ผู้ปกครองท่านหนึ่ง") : credit.name.trim()}</p>
      <p className="text-xs text-[var(--gt-muted)]">ขึ้นแค่ชื่อที่พิมพ์ ไม่แสดงเบอร์โทรหรือบัญชีผู้ใช้ · แอดมินแก้คำสะกดก่อนเผยแพร่ได้</p>
    </div>
  );
  const sendBlock = (
    <>
      {!context && event.trim().length >= 3 && divisions.length > 0 && files.length > 0 && <div className="rounded-xl border border-[#d4a634] bg-[#fffaf0] p-4 text-sm" aria-label="ตรวจข้อมูลก่อนส่ง"><b>ตรวจข้อมูลก่อนส่ง</b><p className="break-words">{event} · {divisions.join(" / ")}</p><p>{files.length} ภาพ · ส่งเฉพาะรุ่นที่เลือก ไม่ใช่การยืนยันว่าครบทั้งงาน</p></div>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!context && missing.length > 0 && !error && <p className="text-sm text-[var(--gt-muted)]">ยังขาด: {missing.join(" • ")}</p>}
      <button disabled={busy || !files.length || (!context && missing.length > 0)} className="gt-cta-btn min-h-11 w-full text-base disabled:opacity-50">{busy ? progress || "กำลังส่ง…" : "ส่งข้อมูล"}</button>
    </>
  );
  const aside = (
    <aside className="space-y-4">
      <section className="gt-card p-5">
        <SectionHeading icon="documents">หลังส่งข้อมูล</SectionHeading>
        <p>เก็บลิงก์ใบรับเรื่องไว้ตรวจสถานะ ภาพจะเก็บเป็นส่วนตัว ผู้ดูแลจะตรวจสอบและอนุมัติก่อนเพิ่มเข้าสถิติค่ะ</p>
      </section>
      <Link href="/stats/updates" className="gt-card block p-5 no-underline">
        <p className="font-bold text-[#17643a]">✓ เช็กก่อนส่ง</p>
        <p className="text-sm">ดูรุ่นที่มีผู้แจ้งข้อมูลแล้ว และช่วยส่งรุ่นที่ยังไม่อยู่ในรายชื่อ ที่หน้า “อัปเดตสถิติจากผู้ปกครองและคุณครู” →</p>
      </Link>
      {context && <Link href={historyWallHref(context.id, division)} className="inline-flex min-h-11 items-center underline underline-offset-4">← กลับไปดูวอลล์ลิสต์</Link>}
    </aside>
  );

  if (!context) return (
    <div className="grid w-full gap-4 text-sm lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-3">
      <StatsUpdatesLink />
      <details className="gt-card overflow-hidden px-3" aria-label="ประชาสัมพันธ์ร่วมส่งผลการแข่งขัน"><summary className="cursor-pointer py-3 font-semibold">ดูภาพประชาสัมพันธ์ร่วมส่งผลการแข่งขัน</summary>
        <a href="/design/result-submit-poster.webp" target="_blank" rel="noopener" aria-label="เปิดภาพประชาสัมพันธ์ขนาดใหญ่">
          <img src="/design/result-submit-poster.webp" alt="ร่วมด้วยช่วยกัน เติมสถิติการแข่งขันของลูก ๆ ส่งภาพวอลล์ลิสต์ที่อ่านชัด พร้อมชื่อรายการ วันที่ และรุ่นแข่งขัน" width={1122} height={1402} className="mx-auto mb-3 block h-auto w-full max-w-xl rounded-xl" />
        </a>
        </details>
      <div className="rounded-xl border border-[#d4a634] bg-[#fffaf0] p-3 text-[#0b2a5c]">
        <p className="font-bold">ส่งรุ่นของลูกก็ได้ หรือช่วยส่งของเพื่อนด้วยก็ได้ค่ะ</p>
        <p className="mt-1 text-sm">ขอภาพตารางผลทั้งรุ่นที่เห็นรายชื่อและผลทุกรอบ ไม่ใช้ใบประกาศหรือภาพรับรางวัลแทนตารางผล</p>
        <a href="#submit-form" className="gt-cta-btn mt-3 flex min-h-11 items-center justify-center">เริ่มส่งตารางผล ↓</a>
      </div>
      <MyReceipts items={mine} onOpen={r => {
        const key = receiptStoreKeys().find(k => k.id === r.id)?.key;
        if (!key) return;
        setReceipt({ id: r.id, token: key, status: r.status, data: r });
        history.replaceState(null, "", `#receipt=${r.id}&key=${key}`);
        window.scrollTo({ top: 0 });
      }} />
      <form id="submit-form" onSubmit={send} className="gt-card scroll-mt-20 space-y-4 p-3 sm:p-4 lg:p-5">
        <SectionHeading icon="upload">ส่งตารางผลการแข่งขัน</SectionHeading>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <section className="space-y-3">
            <StepTitle n={1}>รายการแข่งขัน</StepTitle>
            <EventPicker value={event} picked={picked} search={searchEvents}
              onType={v => { pending.current = null; setPicked(null); setEvent(v); }}
              onPick={c => { pending.current = null; setPicked(c); setEvent(c.title); }} />
            {event.trim().length >= 3 && !picked?.history_id && <label className="block text-sm font-semibold">วันที่แข่งขัน (ถ้าทราบ)
              <input type="date" className={control} value={eventDate} max={new Date().toISOString().slice(0, 10)} onChange={e => { pending.current = null; setEventDate(e.target.value); }} />
            </label>}
            {event.trim().length >= 3 && <ReceivedList coverage={coverage} loading={coverageLoading} sending={divisions} />}
          </section>
          <section className="space-y-3">
            <StepTitle n={2}>ส่งข้อมูลรุ่นไหน</StepTitle>
            <p className="text-sm text-[var(--gt-muted)]">ส่งรุ่นของลูกเพียงรุ่นเดียวได้ ไม่จำเป็นต้องรู้ทุกรุ่นของงานค่ะ</p>
            <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="sr-only">จำนวนรุ่นที่ต้องการส่ง</legend>{[[false,"ส่งรุ่นเดียว เช่น รุ่นของลูก"],[true,"มีหลายรุ่น ช่วยส่งของเพื่อนด้วย"]].map(([value,label]) => <label key={String(value)} className={`flex min-h-11 items-center gap-2 rounded-xl border p-3 ${multipleDivisions === value ? "border-blue-700 bg-blue-50" : "border-slate-200"}`}><input type="radio" name="division-count" checked={multipleDivisions === value} onChange={() => { pending.current = null; setMultipleDivisions(Boolean(value)); if (!value) setDivisions(divisions.slice(0,1)); }}/>{label}</label>)}</fieldset>
            <p className="text-sm">{multipleDivisions ? "เลือกเฉพาะรุ่นที่มีภาพแนบ ถ้าแบ่งส่งทีละรุ่นได้ จะช่วยให้ตรวจง่ายขึ้นค่ะ" : "เลือกรุ่นตามหัวตาราง ถ้าไม่ทราบ กด ‘ไม่ทราบชื่อรุ่น’ ได้เลย"}</p>
            {!coverage?.divisions.length && <p className="text-xs text-slate-600">ตัวเลือกด้านล่างเป็นตัวอย่างชื่อรุ่น ไม่ใช่รายชื่อรุ่นทั้งหมดของงาน หากไม่ตรงกับภาพ ให้พิมพ์ชื่อรุ่นเพิ่มค่ะ</p>}
            <DivisionChips options={divisionOptions} received={receivedKeys} selected={divisions}
              onChange={v => { pending.current = null; setDivisions(multipleDivisions ? v : v.slice(-1)); }} />
          </section>
          <section className="space-y-3">
            <StepTitle n={3}>แนบภาพตารางผลทั้งรุ่น</StepTitle>
            {uploadBox}
            <details className="rounded-lg border border-blue-200 px-3"><summary className="cursor-pointer py-3 font-semibold">ดูตัวอย่างตารางผลที่ถูกต้อง</summary><div className="space-y-3 pb-3"><WallExample /><NotEnoughExample /></div></details>
          </section>
          <details className="rounded-lg border border-blue-200 px-3"><summary className="cursor-pointer py-3 font-semibold">ข้อมูลเพิ่มเติมและเครดิต (ไม่บังคับ)</summary><section className="space-y-3 pb-3">
            <details className="rounded-xl border border-blue-100 px-3 pb-1"><summary className="cursor-pointer py-3 font-semibold">ทราบชื่อรุ่นอื่นในงานนี้? แจ้งเพิ่มได้ (ไม่บังคับ)</summary>
            <p className="my-2 text-sm">ไม่ต้องตอบแทนทั้งงานค่ะ ถ้าไม่ทราบ ข้ามส่วนนี้ได้เลย</p>
            <MoreQuestion value={more} note={moreNote} onChange={v => { pending.current = null; setMore(v); }} onNote={v => { pending.current = null; setMoreNote(v); }} />
            </details>
          </section>
          <section className="space-y-3">
            <h3 className="font-bold">ชื่อนักกีฬาและข้อความ (ไม่บังคับ)</h3>
            <label className="block text-sm font-semibold">ชื่อนักกีฬาของคุณ
              <input className={control} maxLength={160} value={athlete} onChange={e => { pending.current = null; setAthlete(e.target.value); }} />
            </label>
            {noteBox}
          </section>
          <section className="space-y-3">
            <h3 className="font-bold">ชื่อที่ให้ขึ้นเครดิตขอบคุณ (ไม่บังคับ)</h3>
            {creditBox}
          </section></details>
        </fieldset>
        {sendBlock}
      </form>
      </div>
      {aside}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
      <form onSubmit={send} className="gt-card space-y-5 p-5">
        <SectionHeading icon="upload">ส่งตารางผลการแข่งขัน</SectionHeading>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {context && (
            <div className="space-y-3 rounded-xl border border-[var(--gt-line)] p-3">
              <p className="break-words font-semibold">{context.title}</p>
              <label className="block text-sm font-semibold">รุ่นแข่งขัน
                <select className={control} value={division} onChange={e => {
                  pending.current = null;
                  setDivision(e.target.value);
                  setAthlete("");
                }}>{context.divisions.map(name => <option key={name}>{name}</option>)}</select>
              </label>
              <p className="text-sm">ส่งตารางของรุ่นนี้ได้เลย ไม่ต้องรู้รุ่นอื่น แนบภาพทั้งรุ่น ไม่ใช่เฉพาะแถวของลูกค่ะ</p>
            </div>
          )}
          {scope === "athlete" && (
            <label className="block text-sm font-semibold">
              {context ? "ชื่อนักกีฬา" : "ชื่อนักกีฬา (ไม่บังคับ)"}
              <input className={control} maxLength={160} value={athlete} required={Boolean(context)}
                list={context?.division === division ? "known-athletes" : undefined}
                onChange={e => { pending.current = null; setAthlete(e.target.value); }} />
              {context?.division === division && <datalist id="known-athletes">{[...new Set(context.athletes)].map(name => <option key={name} value={name} />)}</datalist>}
              {context && <span className="mt-1 block font-normal text-[var(--gt-muted)]">พิมพ์ชื่อเต็มได้หากชื่อตกหล่นในวอลล์ลิสต์</span>}
            </label>
          )}
          {uploadBox}
          {noteBox}
          {creditBox}
        </fieldset>
        {sendBlock}
      </form>
      {aside}
    </div>
  );
}
