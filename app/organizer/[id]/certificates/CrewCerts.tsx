"use client";
/* eslint-disable @next/next/no-img-element -- certificate previews are canvas images */

// ใบประกาศกรรมการ / สต๊าฟ ของงานนี้: อัปโหลดแบบที่ออกแบบเอง (ระบบเติมชื่อ) หรือใช้แบบมาตรฐาน · เปิดให้ดาวน์โหลด → ขึ้นในโปรไฟล์นักกีฬาของคนนั้น
import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorNote, staffDb, useAction } from "../../_lib/staff";
import { CREW_DEFAULT, crewKindLabel, drawCrewCertificate, type CrewCert, type CrewKind, type CrewTemplate } from "@/app/athletes/[id]/crew-certificate";
import { pdfFirstPageToJpeg } from "./pdf-to-image";

type Person = { kind: CrewKind; user_id: string; name: string; duty?: string | null; has_profile: boolean };
type Settings = { open?: boolean; referee?: CrewTemplate | null; staff?: CrewTemplate | null };
type Ev = { title: string; event_date: string | null; venue: string | null; certificate_signers: { name: string; title: string }[] | null };
const COLORS = ["#0b2a5b", "#111111", "#7a4f00", "#9b1c1c", "#ffffff"];

export default function CrewCerts({ id, event }: { id: string; event: Ev }) {
  const [data, setData] = useState<{ settings: Settings; people: Person[] } | null | undefined>(undefined);
  const action = useAction();
  const load = useCallback(async () => {
    const { data: d, error } = await staffDb()!.rpc("gt_staff_crew_certificates_v1", { p_tournament: id });
    setData(error || !d?.ok ? null : { settings: d.settings ?? {}, people: d.people ?? [] });
  }, [id]);
  useEffect(() => { queueMicrotask(load); }, [load]);

  if (data === undefined) return <p className="text-[var(--gt-muted)]">กำลังโหลด…</p>;
  if (data === null) return <p className="rounded-xl bg-[#fff8e3] p-3 text-sm">ส่วนนี้ยังใช้ไม่ได้ (รอเปิดใช้ฐานข้อมูลใบประกาศกรรมการ / สต๊าฟ)</p>;
  const open = Boolean(data.settings.open);
  const count = (k: CrewKind) => data.people.filter((p) => p.kind === k).length;
  const noProfile = data.people.filter((p) => !p.has_profile);
  const toggle = async () => {
    const r = await action.run(() => staffDb()!.rpc("gt_staff_set_crew_certificates_open_v1", { p_tournament: id, p_open: !open }));
    if (r) await load();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--gt-muted)]">กรรมการ (ได้ค่าตอบแทนและจิตอาสา) ได้ใบประกาศแบบเดียวกัน · สต๊าฟได้ใบประกาศสต๊าฟแยกต่างหาก · อัปโหลดแบบที่ออกแบบไว้ (เว้นที่ว่างสำหรับชื่อ) ระบบเติมชื่อให้เอง · ไม่อัปโหลด = ใช้แบบมาตรฐานของเว็บ</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {(["referee", "staff"] as const).map((k) => (
          <KindEditor key={k} id={id} kind={k} event={event} saved={data.settings[k] ?? null} sample={data.people.find((p) => p.kind === k)} onSaved={load} />
        ))}
      </div>
      <div className="space-y-2 rounded-2xl border-2 border-[var(--gt-cta)] p-3">
        <p className="font-bold">ผู้ที่จะได้ใบประกาศ: ⚖️ กรรมการ {count("referee")} คน · 🧢 สต๊าฟ {count("staff")} คน</p>
        {noProfile.length > 0 && <p className="text-sm text-[#7a540c]">⚠ {noProfile.length} คนยังไม่ได้ผูกบัญชีกับโปรไฟล์นักกีฬา จึงยังไม่เห็นใบประกาศในโปรไฟล์: {noProfile.map((p) => p.name).join(" · ")}</p>}
        <button type="button" disabled={action.busy} onClick={() => void toggle()} className={`min-h-12 w-full rounded-xl px-5 font-bold sm:w-auto ${open ? "border-2 border-red-300 bg-white text-red-700" : "bg-green-700 text-white"}`}>
          {open ? "ปิดการดาวน์โหลดใบประกาศกรรมการ / สต๊าฟ" : "✓ เปิดให้กรรมการ / สต๊าฟ ดาวน์โหลด (PNG / PDF)"}
        </button>
        <p className="text-sm">{open ? "✅ เปิดอยู่ · ใบประกาศขึ้นในหน้าโปรไฟล์นักกีฬาของแต่ละคน" : "ยังปิดอยู่ · กรรมการ / สต๊าฟยังไม่เห็นใบประกาศ"}</p>
        <ErrorNote text={action.error} />
      </div>
    </div>
  );
}

function KindEditor({ id, kind, event, saved, sample, onSaved }: { id: string; kind: CrewKind; event: Ev; saved: CrewTemplate | null; sample?: Person; onSaved: () => Promise<void> }) {
  const [t, setT] = useState<CrewTemplate | null>(saved);
  const [src, setSrc] = useState("");
  const [note, setNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const action = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const changed = JSON.stringify(t) !== JSON.stringify(saved);

  useEffect(() => {
    let live = true;
    const c: CrewCert = { tournament_id: id, title: event.title, event_date: event.event_date, venue: event.venue, organizer: null, kind,
      duty: kind === "staff" ? sample?.duty ?? "ลงทะเบียน" : null, name: sample?.name ?? "ชื่อ นามสกุล ตัวอย่าง", signers: event.certificate_signers ?? [], template: t, number: "GTC-1A2B3C4D" };
    const cv = document.createElement("canvas");
    const timer = setTimeout(() => void drawCrewCertificate(cv, c, location.host, 0.5).then(() => { if (live) setSrc(cv.toDataURL("image/jpeg", 0.85)); }), 120);
    return () => { live = false; clearTimeout(timer); };
  }, [t, id, kind, event, sample]);

  const set = <K extends keyof CrewTemplate>(k: K, v: CrewTemplate[K]) => { setNote(""); setT((x) => (x ? { ...x, [k]: v } : x)); };
  const upload = async (picked: File) => {
    let f = picked;
    action.setError(""); setNote("");
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
      if (f.size > 20 * 1024 * 1024) return action.setError("ไฟล์ PDF ต้องไม่เกิน 20 MB");
      setUploading(true);
      try { f = await pdfFirstPageToJpeg(f); } catch { setUploading(false); return action.setError("เปิดไฟล์ PDF ไม่ได้ ลองส่งออกเป็นรูป JPG/PNG แทน"); }
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 8 * 1024 * 1024) { setUploading(false); return action.setError("ไฟล์ต้องเป็น PDF หรือรูป JPG / PNG / WEBP ไม่เกิน 8 MB"); }
    const db = staffDb()!;
    setUploading(true);
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `certificate-bg/${id}/${crypto.randomUUID()}.${ext}`;
    const up = await db.storage.from("gt-site-assets").upload(path, f, { contentType: f.type, upsert: false });
    setUploading(false);
    if (up.error) return action.setError("อัปโหลดรูปไม่สำเร็จ");
    const url = db.storage.from("gt-site-assets").getPublicUrl(path).data.publicUrl;
    setT((x) => ({ ...CREW_DEFAULT, ...(x ?? {}), bg: url }));
  };
  const save = async (next: CrewTemplate | null) => {
    setNote("");
    const res = await action.run<{ ok: boolean; error?: string }>(() => staffDb()!.rpc("gt_staff_set_crew_certificate_v1", { p_tournament: id, p_kind: kind, p_template: next }));
    if (!res) return;
    if (!res.data?.ok) return action.setError("บันทึกไม่สำเร็จ (รูปต้องอัปโหลดจากหน้านี้)");
    if (!next) setT(null);
    setNote(next ? "บันทึกแล้ว" : "กลับไปใช้แบบมาตรฐานของเว็บแล้ว");
    await onSaved();
  };
  const slider = (label: string, k: "name_y" | "role_y" | "size", min: number, max: number, step: number) => t && (
    <label className="block text-sm"><span className="font-semibold">{label}</span>
      <input type="range" min={min} max={max} step={step} value={t[k]} onChange={(e) => set(k, Number(e.target.value))} className="block w-full accent-[var(--gt-cta)]" /></label>
  );

  return (
    <section className={`space-y-3 rounded-2xl border-2 p-3 ${kind === "referee" ? "border-[#8fb3ea]" : "border-[#e3b23c]"}`}>
      <h3 className="text-lg font-bold">{kind === "referee" ? "⚖️ " : "🧢 "}{crewKindLabel(kind)}</h3>
      <div className="overflow-hidden rounded-lg border border-[var(--gt-line)] bg-white">
        {src ? <img src={src} alt={`ตัวอย่าง${crewKindLabel(kind)}`} className="block w-full object-contain" /> : <p className="grid aspect-[2000/1414] place-items-center text-sm text-[var(--gt-muted)]">กำลังสร้างตัวอย่าง…</p>}
      </div>
      <p className="text-xs text-[var(--gt-muted)]">{t ? "ใช้แบบที่อัปโหลด" : "แบบมาตรฐานของเว็บ"} · ตัวอย่างใช้ชื่อ{sample ? `ของ ${sample.name}` : "สมมติ"}</p>
      <input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
      <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="gt-cta-btn min-h-11 w-full px-4 text-sm disabled:opacity-50">{uploading ? "กำลังอัปโหลด…" : t ? "เปลี่ยนไฟล์แบบ" : "＋ อัปโหลดแบบที่ออกแบบเอง (PDF / รูป)"}</button>
      {t && <div className="space-y-2">
        {slider("ตำแหน่งชื่อ (บน ↕ ล่าง)", "name_y", 0.1, 0.9, 0.005)}
        {slider("ขนาดชื่อ", "size", 40, 200, 2)}
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={t.role} onChange={(e) => set("role", e.target.checked)} />พิมพ์บรรทัดหน้าที่ใต้ชื่อ ({kind === "referee" ? "“กรรมการตัดสิน”" : "“สต๊าฟ · หน้าที่”"})</label>
        {t.role && slider("ตำแหน่งบรรทัดหน้าที่", "role_y", 0.1, 0.95, 0.005)}
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">สีตัวอักษร</span>
          {COLORS.map((c) => <button key={c} type="button" aria-label={`สี ${c}`} onClick={() => set("color", c)} style={{ background: c }} className={`h-9 w-9 rounded-full border-2 ${t.color === c ? "border-[var(--gt-cta)] ring-2 ring-[var(--gt-gold)]" : "border-[#c6d3e6]"}`} />)}
        </div>
      </div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={action.busy || !changed || !t} onClick={() => void save(t)} className="min-h-11 rounded-xl bg-[#0b3f86] px-4 font-bold text-white disabled:opacity-50">บันทึกแบบนี้</button>
        {saved && <button type="button" disabled={action.busy} onClick={() => { if (window.confirm("กลับไปใช้แบบมาตรฐานของเว็บ?")) void save(null); }} className="gt-outline-btn min-h-11 px-4 text-sm">ใช้แบบมาตรฐาน</button>}
      </div>
      {note && <p role="status" className="text-sm font-semibold text-[#17643a]">✓ {note}</p>}
      <ErrorNote text={action.error} />
    </section>
  );
}
