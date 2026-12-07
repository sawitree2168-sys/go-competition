"use client";
/* eslint-disable @next/next/no-img-element -- generated canvas previews */

// ใบประกาศกรรมการ / สต๊าฟ ในโปรไฟล์นักกีฬา (บัญชีที่ผูกกับนักกีฬาคนนี้เคยเป็นกรรมการหรือสต๊าฟของงานที่ผู้จัดเปิดให้ดาวน์โหลดแล้ว)
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { thaiDate } from "@/lib/division-display";
import { crewKindLabel, crewRoleLine, downloadCrewCertificate, drawCrewCertificate, type CrewCert } from "./crew-certificate";

const keyOf = (c: CrewCert) => `${c.tournament_id}|${c.kind}`;

export default function CrewCertificates({ certs, athleteId }: { certs: CrewCert[]; athleteId: string }) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<CrewCert | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const host = typeof window === "undefined" ? "" : window.location.host;

  useEffect(() => {
    let live = true;
    (async () => {
      for (const c of certs) {
        const cv = document.createElement("canvas");
        await drawCrewCertificate(cv, c, window.location.host, 0.4);
        if (!live) return;
        const url = cv.toDataURL("image/jpeg", 0.85);
        setThumbs((t) => ({ ...t, [keyOf(c)]: url }));
      }
    })();
    return () => { live = false; };
  }, [certs]);

  if (!certs.length) return null;
  const download = async (c: CrewCert, kind: "pdf" | "png") => {
    setBusy(`${keyOf(c)}|${kind}`); setErr("");
    try { await downloadCrewCertificate(c, host, kind, athleteId); } catch { setErr("สร้างไฟล์ไม่สำเร็จ กรุณาลองใหม่"); }
    setBusy("");
  };

  return (
    <section className="gt-card relative overflow-hidden border-2 border-[#e3b23c] p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full border-[2.5px] border-[#e3b23c] bg-[#0a1f4d] text-xl sm:h-14 sm:w-14">🏅</span>
        <div className="mr-auto min-w-0">
          <h2 className="text-2xl font-bold sm:text-3xl">ใบประกาศกรรมการ / สต๊าฟ</h2>
          <p className="text-sm text-[var(--gt-muted)] sm:text-base">จากงานที่ปฏิบัติหน้าที่กรรมการหรือทีมงาน</p>
        </div>
      </div>
      <ul className="mt-4 grid gap-3 lg:grid-cols-2">
        {certs.map((c) => (
          <li key={keyOf(c)} className="grid gap-3 rounded-2xl border border-[var(--gt-line)] p-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center">
            <button type="button" onClick={() => setPreview(c)} aria-label={`ดูตัวอย่าง${crewKindLabel(c.kind)} ${c.title}`} className="overflow-hidden rounded-lg border border-[var(--gt-line)] bg-white shadow-sm">
              {thumbs[keyOf(c)] ? <img src={thumbs[keyOf(c)]} alt="" className="block aspect-[2000/1414] w-full object-contain" />
                : <span className="grid aspect-[2000/1414] w-full place-items-center text-sm text-[#5a6e8f]">กำลังสร้างตัวอย่าง…</span>}
            </button>
            <div className="min-w-0 space-y-2">
              <span className={`inline-flex rounded-full border px-3 py-0.5 text-sm font-bold ${c.kind === "referee" ? "border-[#8fb3ea] bg-[#e8f0fd] text-[#0b3f86]" : "border-[#e3b23c] bg-[#fff3d6] text-[#7a540c]"}`}>{c.kind === "referee" ? "⚖️ " : "🧢 "}{crewKindLabel(c.kind)}</span>
              <p className="text-lg font-semibold leading-snug">{c.title}</p>
              <p className="text-sm text-[var(--gt-muted)]">{[thaiDate(c.event_date), crewRoleLine(c)].filter(Boolean).join("  |  ")}</p>
              <div className="grid grid-cols-3 gap-2">
                <button type="button" onClick={() => setPreview(c)} className="gt-cta-btn min-h-10 px-2 text-sm">ดูตัวอย่าง</button>
                {(["pdf", "png"] as const).map((k) => (
                  <button key={k} type="button" disabled={Boolean(busy)} onClick={() => void download(c, k)} className="gt-outline-btn min-h-10 px-2 text-sm font-medium disabled:opacity-60">
                    {busy === `${keyOf(c)}|${k}` ? "กำลังสร้าง…" : `⬇ ${k.toUpperCase()}`}
                  </button>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {err && <p role="alert" className="mt-3 text-sm text-[var(--gt-bad)]">{err}</p>}
      {preview && <Preview c={preview} host={host} busy={busy} onClose={() => setPreview(null)} onDownload={download} />}
    </section>
  );
}

function Preview({ c, host, busy, onClose, onDownload }: { c: CrewCert; host: string; busy: string; onClose: () => void; onDownload: (c: CrewCert, k: "pdf" | "png") => void }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const cv = document.createElement("canvas");
    void drawCrewCertificate(cv, c, host, 0.8).then(() => setSrc(cv.toDataURL("image/jpeg", 0.9)));
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [c, host, onClose]);
  const target = (document.querySelector(".gt") as HTMLElement | null) ?? document.body;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${crewKindLabel(c.kind)} ${c.title}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={onClose}>
      <div className="w-full max-w-5xl space-y-3 rounded-2xl bg-[var(--gt-surface)] p-3 shadow-2xl sm:p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <p className="mr-auto min-w-0 truncate font-semibold">{crewKindLabel(c.kind)} · {c.title}</p>
          <button type="button" onClick={onClose} aria-label="ปิด" className="grid h-11 w-11 place-items-center rounded-full border border-[var(--gt-line)] text-xl">×</button>
        </div>
        <div className="overflow-hidden rounded-lg border border-[var(--gt-line)] bg-white">
          {src ? <img src={src} alt={`${crewKindLabel(c.kind)}ของ ${c.name}`} className="block aspect-[2000/1414] w-full object-contain" /> : <p className="grid aspect-[2000/1414] place-items-center text-[#5a6e8f]">กำลังสร้าง…</p>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          {(["pdf", "png"] as const).map((k) => (
            <button key={k} type="button" onClick={() => onDownload(c, k)} disabled={Boolean(busy)} className="gt-cta-btn inline-flex min-h-12 items-center justify-center gap-2 px-5 disabled:opacity-60">
              {busy.endsWith(`|${k}`) ? "กำลังสร้าง…" : `⬇ ดาวน์โหลด ${k.toUpperCase()}`}
            </button>
          ))}
        </div>
      </div>
    </div>, target);
}
