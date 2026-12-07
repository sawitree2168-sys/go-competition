"use client";
/**
 * Portfolio settings / editor (owner only). Plain layout until the owner's Design Reference arrives.
 * Logic lives in lib/portfolio/* (model, autosave, api); the document itself is components/portfolio/PortfolioDocument.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import PortfolioDocument from "@/components/portfolio/PortfolioDocument";
import { awardOf } from "@/lib/certificate.mjs";
import { saveFile } from "@/lib/save-file";
import { certDivision } from "@/app/athletes/[id]/certificate-draw";
import { usePortfolioAutosave, type SaveState } from "@/lib/portfolio/autosave";
import { fetchPortfolioPdf, portfolioApi, signedPhotoUrls, uploadPortfolioPhoto, verifyUrl, type ExportSummary } from "@/lib/portfolio/api";
import { EDU_LEVELS, LIMITS, PURPOSES, type EduLevel, type Purpose } from "@/lib/portfolio/constants";
import { SECTIONS, buildPortfolioModel, certKey, eventKey, type PortfolioRecord, type PortfolioSettings, type Verified } from "@/lib/portfolio/model";
import { errorText } from "./texts";

const STEPS = ["วัตถุประสงค์", "ส่วนที่แสดง", "เลือกผลงาน", "ภาพกิจกรรม", "ข้อมูลเพิ่มเติม", "ตรวจสอบ / ดาวน์โหลด"] as const;
const box = "grid gap-3 rounded-xl border border-[#c9d7ea] bg-white p-4";
const input = "min-h-11 w-full rounded-lg border border-[#94b2d7] px-2 text-base";
const btn = "min-h-11 rounded-lg px-4 font-bold";
const thDate = (d: string | null) => d ? new Date(`${d.slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "—";

function SaveBadge({ state, savedAt, onOverwrite, onReload, onRetry }: { state: SaveState; savedAt: Date | null; onOverwrite: () => void; onReload: () => void; onRetry: () => void }) {
  if (state === "conflict") return <div role="alert" className="grid gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
    พอร์ตนี้ถูกแก้ไขจากอุปกรณ์อื่นหลังจากที่คุณเปิดหน้านี้
    <div className="grid grid-cols-2 gap-2"><button type="button" className={`${btn} bg-[#0754b8] text-white`} onClick={onOverwrite}>ใช้ข้อมูลในเครื่องนี้</button>
      <button type="button" className={`${btn} border border-[#94b2d7]`} onClick={onReload}>โหลดฉบับล่าสุด</button></div></div>;
  const text = { saved: savedAt ? `บันทึกอัตโนมัติแล้ว ${savedAt.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}` : "บันทึกแล้ว",
    dirty: "มีการแก้ไข · กำลังรอบันทึก", saving: "กำลังบันทึก…", error: "บันทึกไม่สำเร็จ", offline: "ออฟไลน์ · เก็บร่างไว้ในเครื่องนี้แล้ว" }[state];
  return <p className="flex items-center gap-2 text-sm" aria-live="polite" data-save-state={state}>
    <span className={state === "saved" ? "text-emerald-700" : state === "error" || state === "offline" ? "text-red-700" : "text-[#3f5677]"}>{text}</span>
    {(state === "error" || state === "offline") && <button type="button" className="font-bold text-[#0754b8] underline" onClick={onRetry}>ลองอีกครั้ง</button>}
  </p>;
}

export default function PortfolioEditor({ id }: { id: string }) {
  const [data, setData] = useState<{ portfolio: PortfolioRecord; verified: Verified } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { void portfolioApi.get(id).then((r) => r.ok ? setData({ portfolio: r.portfolio, verified: r.verified }) : setError(r.error)); }, [id]);
  if (error) return <div className="grid gap-3"><Link href="/account/portfolio" className="text-sm font-semibold text-[#0754b8]">← พอร์ตของฉัน</Link>
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorText(error)}</p></div>;
  if (!data) return <p className="text-sm text-[#3f5677]">กำลังโหลด…</p>;
  return <Editor initial={data.portfolio} verified={data.verified} />;
}

function Editor({ initial, verified }: { initial: PortfolioRecord; verified: Verified }) {
  const { record: r, update, state, savedAt, flush, overwrite, reload } = usePortfolioAutosave(initial);
  const [step, setStep] = useState(0);
  const st = r.settings ?? {};
  const set = (s: Partial<PortfolioSettings>) => update({ settings: s });
  const level = EDU_LEVELS.find((l) => l.id === r.edu_level);

  // photo preview URLs (private bucket → short signed URLs)
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const photoPaths = (st.photos ?? []).map((p) => p.path).join("|");
  useEffect(() => { const paths = photoPaths ? photoPaths.split("|") : []; if (paths.length) void signedPhotoUrls(paths).then(setPhotoUrls); }, [photoPaths]);
  const model = useMemo(() => buildPortfolioModel(verified, r, (p) => photoUrls[p] ?? null), [verified, r, photoUrls]);

  return <div className="grid gap-4" data-portfolio-editor>
    <header className="grid gap-1">
      <Link href="/account/portfolio" className="text-sm font-semibold text-[#0754b8]">← พอร์ตของฉัน</Link>
      <input aria-label="ชื่อพอร์ต" value={r.title} maxLength={120} onChange={(e) => update({ title: e.target.value })} className="rounded-lg border border-transparent px-1 text-xl font-bold text-[#0a1f4d] hover:border-[#c9d7ea] focus:border-[#94b2d7]" />
      <SaveBadge state={state} savedAt={savedAt} onOverwrite={() => void overwrite()} onReload={() => void reload()} onRetry={() => void flush()} />
    </header>

    <nav aria-label="ขั้นตอน" className="grid grid-cols-3 gap-1 sm:grid-cols-6">
      {STEPS.map((s, i) => <button key={s} type="button" aria-current={step === i ? "step" : undefined} onClick={() => setStep(i)}
        className={`min-h-11 rounded-lg px-1 text-sm font-semibold ${step === i ? "bg-[#0754b8] text-white" : "border border-[#c9d7ea] bg-white text-[#12335e]"}`}>{i + 1}. {s}</button>)}
    </nav>

    {step === 0 && <section className={box} aria-label="วัตถุประสงค์และการศึกษา">
      <label className="grid gap-1 text-sm">วัตถุประสงค์ของพอร์ต
        <select className={input} value={r.purpose} onChange={(e) => update({ purpose: e.target.value as Purpose })}>{PURPOSES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">ระดับการศึกษาที่สมัคร
          <select className={input} value={r.edu_level ?? ""} onChange={(e) => update({ edu_level: (e.target.value || null) as EduLevel | null, target_grade: null })}>
            <option value="">— ไม่ระบุ —</option>{EDU_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
        <label className="grid gap-1 text-sm">ชั้น / ชั้นปี
          {level && level.grades.length ? <select className={input} value={r.target_grade ?? ""} onChange={(e) => update({ target_grade: e.target.value || null })}>
            <option value="">— ไม่ระบุ —</option>{level.grades.map((g) => <option key={g} value={g}>{g}</option>)}</select>
            : <input className={input} value={r.target_grade ?? ""} maxLength={60} onChange={(e) => update({ target_grade: e.target.value || null })} placeholder="เช่น หลักสูตร / แผนการเรียน" />}</label>
      </div>
      <label className="grid gap-1 text-sm">สถานศึกษาที่สมัคร
        <input className={input} value={r.school_name ?? ""} maxLength={160} onChange={(e) => update({ school_name: e.target.value || null })} placeholder="ชื่อโรงเรียน / มหาวิทยาลัย" /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">คณะ (ถ้ามี)<input className={input} value={r.faculty ?? ""} maxLength={120} onChange={(e) => update({ faculty: e.target.value || null })} /></label>
        <label className="grid gap-1 text-sm">สาขา / โครงการ (ถ้ามี)<input className={input} value={r.program ?? ""} maxLength={120} onChange={(e) => update({ program: e.target.value || null })} /></label>
        <label className="grid gap-1 text-sm">ปีการศึกษา<input className={input} value={r.academic_year ?? ""} maxLength={10} inputMode="numeric" onChange={(e) => update({ academic_year: e.target.value || null })} placeholder="เช่น 2570" /></label>
      </div>
      <p className="text-sm text-[#3f5677]">หน้าปกจะแสดง: <b>{model.coverLine || "—"}</b></p>
    </section>}

    {step === 1 && <section className={box} aria-label="ส่วนที่แสดงในพอร์ต">
      <fieldset className="grid gap-2"><legend className="mb-1 font-bold text-[#0a1f4d]">ส่วนที่แสดงในเอกสาร</legend>
        {SECTIONS.map((s) => <label key={s.key} className="flex min-h-11 items-center gap-3 rounded-lg border border-[#e1e9f4] px-3">
          <input type="checkbox" className="h-5 w-5" checked={st.sections?.[s.key] !== false} onChange={(e) => set({ sections: { ...st.sections, [s.key]: e.target.checked } })} />{s.label}</label>)}
      </fieldset>
      <fieldset className="grid gap-2"><legend className="mb-1 font-bold text-[#0a1f4d]">ข้อมูลส่วนตัวบนเอกสาร</legend>
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-[#e1e9f4] px-3"><input type="checkbox" className="h-5 w-5" checked={st.show_institution !== false} onChange={(e) => set({ show_institution: e.target.checked })} />แสดงสังกัด / สถาบัน{verified.athlete.institution ? ` (${verified.athlete.institution})` : ""}</label>
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-[#e1e9f4] px-3"><input type="checkbox" className="h-5 w-5" checked={st.cover_photo !== "none"} onChange={(e) => set({ cover_photo: e.target.checked ? "profile" : "none" })} />ใช้รูปโปรไฟล์บนหน้าปก</label>
      </fieldset>
      <p className="text-sm text-[#3f5677]">เอกสารนี้ไม่แสดงข้อมูลบัญชีธนาคาร เลขบัตรประชาชน เบอร์โทร หรือเอกสารรับเงินในทุกกรณี · จำนวนหน้าขึ้นกับข้อมูลจริง (ตอนนี้ {model.pages.length} หน้า)</p>
    </section>}

    {step === 2 && <Works r={r} verified={verified} set={set} />}
    {step === 3 && <Photos st={st} set={set} urls={photoUrls} onUploaded={(p, u) => setPhotoUrls((x) => ({ ...x, [p]: u }))} />}

    {step === 4 && <section className={box} aria-label="ข้อมูลเพิ่มเติม">
      <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">ข้อมูลส่วนนี้ผู้สมัครกรอกเอง เอกสารจะระบุชัดเจนว่า &quot;ไม่ใช่ข้อมูลที่ระบบตรวจสอบ&quot;</p>
      {([["education", "การศึกษาปัจจุบัน"], ["training", "การฝึกซ้อม"], ["coach", "ผู้ฝึกสอน / สถาบันที่ฝึก"], ["goals", "เป้าหมาย"], ["extra", "ข้อมูลเพิ่มเติม"]] as const).map(([k, label]) =>
        <label key={k} className="grid gap-1 text-sm">{label}
          <textarea className={`${input} min-h-24 py-2`} maxLength={800} value={st.about?.[k] ?? ""} onChange={(e) => set({ about: { ...st.about, [k]: e.target.value } })} /></label>)}
    </section>}

    {step === 5 && <Review r={r} model={model} verified={verified} flush={flush} saving={state} set={set} />}

    <div className="grid grid-cols-2 gap-2">
      <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className={`${btn} border border-[#94b2d7] bg-white disabled:opacity-40`}>ย้อนกลับ</button>
      <button type="button" disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)} className={`${btn} bg-[#0754b8] text-white disabled:opacity-40`}>ถัดไป</button>
    </div>
  </div>;
}

function Works({ r, verified, set }: { r: PortfolioRecord; verified: Verified; set: (s: Partial<PortfolioSettings>) => void }) {
  const st = r.settings ?? {};
  const all = useMemo(() => [...verified.events].sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? ""))), [verified.events]);
  const chosen = st.events ?? all.map(eventKey);
  const move = (k: string, d: -1 | 1) => { const a = [...chosen]; const i = a.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set({ events: a }); };
  const toggle = (k: string, on: boolean) => set({ events: on ? [...chosen, k] : chosen.filter((x) => x !== k) });
  const ready = verified.certificates.filter((c) => awardOf(c).ready);
  const certChosen = st.certificates ?? ready.filter((c) => awardOf(c).template === "award").map(certKey);
  const ordered = [...chosen.map((k) => all.find((e) => eventKey(e) === k)).filter((e) => !!e), ...all.filter((e) => !chosen.includes(eventKey(e)))];
  return <section className={box} aria-label="เลือกผลงาน">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-[#0a1f4d]">ผลการแข่งขันที่ตรวจสอบแล้ว ({chosen.length}/{all.length})</h2>
      <div className="flex gap-2"><button type="button" className="text-sm font-bold text-[#0754b8]" onClick={() => set({ events: null })}>เลือกทั้งหมด</button>
        <button type="button" className="text-sm font-bold text-[#0754b8]" onClick={() => set({ events: [] })}>ไม่เลือก</button></div></div>
    <p className="text-sm text-[#3f5677]">สถิติรวมในเอกสารนับจากผลทั้งหมดเสมอ การเลือกมีผลเฉพาะรายการในตารางประวัติ · ใช้ลูกศรเพื่อเรียงลำดับ</p>
    {all.length === 0 ? <p className="text-sm text-[#3f5677]">ยังไม่มีผลการแข่งขันที่ตรวจสอบแล้ว</p> :
      <ul className="grid gap-1">{ordered.map((e) => { const k = eventKey(e); const on = chosen.includes(k); return <li key={k} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 rounded-lg border border-[#e1e9f4] p-2">
        <input type="checkbox" className="h-5 w-5" checked={on} onChange={(x) => toggle(k, x.target.checked)} aria-label={`เลือก ${e.title} ${e.division}`} />
        <div className="min-w-0 text-sm"><b className="block text-[#0a1f4d]">{e.title}</b><span className="text-[#3f5677]">{thDate(e.date)} · {e.division} · ชนะ {e.wins} แพ้ {e.losses}{e.placing ? ` · อันดับ ${e.placing.place}/${e.placing.players}` : ""}</span></div>
        {on && <div className="flex gap-1"><button type="button" aria-label="เลื่อนขึ้น" className="h-11 w-11 rounded-lg border border-[#c9d7ea]" onClick={() => move(k, -1)}>↑</button>
          <button type="button" aria-label="เลื่อนลง" className="h-11 w-11 rounded-lg border border-[#c9d7ea]" onClick={() => move(k, 1)}>↓</button></div>}
      </li>; })}</ul>}
    <h2 className="mt-2 font-bold text-[#0a1f4d]">ใบประกาศ ({certChosen.length}/{ready.length})</h2>
    {ready.length === 0 ? <p className="text-sm text-[#3f5677]">ยังไม่มีใบประกาศที่ออกแล้วในระบบ</p> :
      <ul className="grid gap-1">{ready.map((c) => { const k = certKey(c); const on = certChosen.includes(k); return <li key={k}>
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-[#e1e9f4] p-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={on}
          onChange={(x) => set({ certificates: x.target.checked ? [...certChosen, k] : certChosen.filter((y) => y !== k) })} />
          <span><b className="text-[#0a1f4d]">{c.title}</b><br />{certDivision(c)} · {awardOf(c).type}{c.number ? ` · ${c.number}` : ""}</span></label></li>; })}</ul>}
  </section>;
}

function Photos({ st, set, urls, onUploaded }: { st: PortfolioSettings; set: (s: Partial<PortfolioSettings>) => void; urls: Record<string, string>; onUploaded: (path: string, url: string) => void }) {
  const photos = st.photos ?? [];
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setMsg(null); setBusy(true);
    const next = [...photos];
    for (const f of Array.from(files)) {
      if (next.length >= LIMITS.photos) { setMsg(`ใส่ได้สูงสุด ${LIMITS.photos} ภาพ`); break; }
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setMsg("รองรับเฉพาะ JPG, PNG, WEBP"); continue; }
      if (f.size > LIMITS.photoBytes) { setMsg("ไฟล์ต้องไม่เกิน 8 MB"); continue; }
      try { const path = await uploadPortfolioPhoto(f); onUploaded(path, URL.createObjectURL(f)); next.push({ path, caption: "", consent: false }); }
      catch { setMsg("อัปโหลดไม่สำเร็จ ลองอีกครั้ง"); }
    }
    set({ photos: next }); setBusy(false);
  };
  const patch = (i: number, p: Partial<NonNullable<PortfolioSettings["photos"]>[number]>) => set({ photos: photos.map((x, j) => j === i ? { ...x, ...p } : x) });
  return <section className={box} aria-label="ภาพกิจกรรม">
    <p className="text-sm text-[#3f5677]">ภาพเก็บในพื้นที่ส่วนตัวของบัญชี เห็นได้เฉพาะเจ้าของ · เอกสารจะใส่เฉพาะภาพที่ติ๊ก &quot;อนุญาตให้ใช้ในเอกสาร&quot; · ไม่แสดงในหน้า QR ตรวจสอบ</p>
    <label className={`${btn} grid cursor-pointer place-items-center bg-[#0754b8] text-white ${busy || photos.length >= LIMITS.photos ? "pointer-events-none opacity-50" : ""}`}>
      {busy ? "กำลังอัปโหลด…" : `+ เพิ่มภาพ (${photos.length}/${LIMITS.photos})`}
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /></label>
    {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    <ul className="grid gap-2 sm:grid-cols-2">{photos.map((p, i) => <li key={p.path} className="grid gap-2 rounded-lg border border-[#e1e9f4] p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
      {urls[p.path] ? <img src={urls[p.path]} alt="" className="aspect-[4/3] w-full rounded object-cover" /> : <div className="aspect-[4/3] w-full rounded bg-[#eef3fa]" />}
      <input className={input} placeholder="คำบรรยายภาพ" maxLength={120} value={p.caption ?? ""} onChange={(e) => patch(i, { caption: e.target.value })} />
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={p.consent} onChange={(e) => patch(i, { consent: e.target.checked })} />อนุญาตให้ใช้ในเอกสาร (บุคคลในภาพยินยอมแล้ว)</label>
      <button type="button" className="min-h-11 rounded-lg border border-[#94b2d7] text-sm text-[#7d1d15]" onClick={() => set({ photos: photos.filter((_, j) => j !== i) })}>นำภาพออก</button>
    </li>)}</ul>
  </section>;
}

function Review({ r, model, verified, flush, saving, set }: { r: PortfolioRecord; model: ReturnType<typeof buildPortfolioModel>; verified: Verified; flush: () => Promise<boolean>; saving: SaveState; set: (s: Partial<PortfolioSettings>) => void }) {
  const [exports, setExports] = useState<ExportSummary[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => { const x = await portfolioApi.exports(r.id); setExports(x.ok ? x.exports : []); }, [r.id]);
  useEffect(() => { void load(); }, [load]);
  const confirmed = r.settings?.guardian_consent === true;

  const create = async () => {
    setMsg(null); setBusy("export");
    if (!(await flush())) { setBusy(null); setMsg("บันทึกการแก้ไขล่าสุดไม่สำเร็จ ลองอีกครั้ง"); return; }
    const x = await portfolioApi.exportNow(r.id);
    setBusy(null);
    if (!x.ok) { setMsg(errorText(x.error)); return; }
    await load(); setMsg("สร้างเอกสารแล้ว ดาวน์โหลดได้จากรายการด้านล่าง");
  };
  const download = async (e: ExportSummary) => {
    setMsg(null); setBusy(e.id);
    const x = await fetchPortfolioPdf(e.id);
    setBusy(null);
    // the file is ready but could not be fetched into the page: open the signed link (it downloads as an attachment)
    if (!x.ok) { if (x.url) { window.location.assign(x.url); return; } setMsg(errorText(x.error)); return; }
    saveFile(x.blob, x.name);
  };
  const link = async (e: ExportSummary, on: boolean) => {
    if (!on && !window.confirm("ปิดลิงก์ตรวจสอบ? QR บนเอกสารที่พิมพ์ไปแล้วจะสแกนไม่ได้อีก")) return;
    setBusy(`link-${e.id}`); const x = await portfolioApi.link(e.id, on); setBusy(null);
    if (!x.ok) setMsg(errorText(x.error)); else void load();
  };
  const print = () => { document.body.classList.add("pf-printing"); window.print(); setTimeout(() => document.body.classList.remove("pf-printing"), 500); };

  return <section className="grid gap-4" aria-label="ตรวจสอบและดาวน์โหลด">
    <div className={box}>
      <h2 className="font-bold text-[#0a1f4d]">สร้างเอกสาร</h2>
      <p className="text-sm text-[#3f5677]">ระบบจะดึงผลการแข่งขันที่ตรวจสอบแล้วล่าสุด รวมกับการตั้งค่าของคุณ แล้วสร้างเป็นเอกสารฉบับหนึ่ง (แก้ไขย้อนหลังไม่ได้ ต้องการเปลี่ยนให้สร้างฉบับใหม่)</p>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={confirmed} onChange={(e) => set({ guardian_consent: e.target.checked })} />
        ข้าพเจ้ายืนยันว่าข้อมูลที่กรอกเองเป็นความจริง และได้รับความยินยอมจากผู้ปกครองแล้ว (กรณีผู้สมัครอายุต่ำกว่า 18 ปี)</label>
      <button type="button" onClick={create} disabled={!confirmed || busy !== null || saving === "conflict"} className={`${btn} bg-[#0754b8] text-white disabled:opacity-50`}>{busy === "export" ? "กำลังสร้าง…" : "สร้างเอกสารฉบับใหม่"}</button>
      {msg && <p role="status" className="text-sm text-[#12335e]">{msg}</p>}
    </div>

    <div className={box}>
      <h2 className="font-bold text-[#0a1f4d]">เอกสารที่สร้างแล้ว</h2>
      {exports === null ? <p className="text-sm text-[#3f5677]">กำลังโหลด…</p> : exports.length === 0 ? <p className="text-sm text-[#3f5677]">ยังไม่ได้สร้างเอกสาร</p> :
        <ul className="grid gap-2">{exports.map((e) => { const live = e.links.find((l) => !l.revoked_at); return <li key={e.id} className="grid gap-2 rounded-lg border border-[#e1e9f4] p-3">
          <div className="text-sm"><b className="text-[#0a1f4d]">ฉบับวันที่ {new Date(e.created_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}</b>
            <span className="block text-[#3f5677]">รหัสตรวจสอบ {e.fingerprint.slice(0, 12)} · {live ? `ลิงก์ QR เปิดอยู่ (เปิดดู ${live.views} ครั้ง)` : "ลิงก์ QR ปิดอยู่ — เอกสารจะไม่มี QR"}</span></div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button type="button" className={`${btn} bg-[#0754b8] text-white disabled:opacity-50`} disabled={busy !== null} onClick={() => download(e)}>{busy === e.id ? "กำลังสร้าง PDF…" : "ดาวน์โหลด PDF"}</button>
            <button type="button" className={`${btn} border border-[#94b2d7] disabled:opacity-50`} disabled={busy !== null} onClick={() => link(e, !live)}>{live ? "ปิดลิงก์ QR" : "เปิดลิงก์ QR"}</button>
            {live && <a className={`${btn} grid place-items-center border border-[#94b2d7]`} href={verifyUrl(live.token)} target="_blank" rel="noopener">เปิดหน้าตรวจสอบ</a>}
          </div>
        </li>; })}</ul>}
      <p className="text-xs text-[#5b6f8c]">ในแอป LINE / Facebook ระบบจะให้เลือก &quot;บันทึก / แชร์ไฟล์&quot; หรือเปิดใน Safari / Chrome</p>
    </div>

    <div className={box}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-[#0a1f4d]">ตัวอย่างเอกสาร ({model.pages.length} หน้า)</h2>
        <button type="button" onClick={print} className={`${btn} border border-[#94b2d7]`}>พิมพ์ / บันทึกเป็น PDF จากเบราว์เซอร์</button></div>
      <p className="text-xs text-[#5b6f8c]">ตัวอย่างนี้ยังไม่มี QR — QR จะอยู่ในไฟล์ PDF ของฉบับที่เปิดลิงก์ไว้</p>
      <div className="overflow-x-auto rounded-lg bg-[#e9eef6]"><PortfolioDocument model={model} certs={verified.certificates} verifyUrl={null} createdAt={new Date().toISOString()} /></div>
    </div>
  </section>;
}
