"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PanelContext } from "./FitZoom";
import { track } from "@/lib/track";
import { inAppBrowser, saveFile } from "@/lib/save-file";
import "./CompetitionPanel.css";

/** The same live content stays mounted when expanded; exports include every visible row. */
/**
 * `onClose`: the panel opens straight in full screen (e.g. from a "ดูเต็มจอ" button) and closing calls it.
 * The photo switch hides athlete pictures on screen and in the PNG / PDF at the same time.
 */
export default function CompetitionPanel({ children, directoryHeading, pageControl, className = "", title, context, onClose, actionsAtTop = false, exportWidth, exportHeader, disableDownload = false, test = false, share }: {
  directoryHeading?: ReactNode; pageControl?: ReactNode;
  children: ReactNode; className?: string; title: string; context: string; onClose?: () => void;
  actionsAtTop?: boolean; exportWidth?: number; exportHeader?: ReactNode; disableDownload?: boolean;
  /** โหมดทดลอง: a red stamp on screen and in every PNG / PDF */ test?: boolean;
  /** Optional "แชร์" button: sends the same picture as the PNG through the phone's share sheet (Facebook, LINE…). */
  share?: { text: string; url?: string };
}) {
  const [includePhotos, setIncludePhotos] = useState(true);
  const [open, setOpen] = useState(false);
  const expanded = onClose ? true : open;
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const setExpanded = (v: boolean | ((x: boolean) => boolean)) => {
    const next = typeof v === "function" ? v(expanded) : v;
    if (!next && onClose) onClose(); else setOpen(next);
  };
  const [busy, setBusy] = useState<"png" | "pdf" | "share" | null>(null);
  const [error, setError] = useState("");
  const [readyFile, setReadyFile] = useState<{ blob: Blob; url: string; name: string; format: "png" | "pdf" } | null>(null);
  useEffect(() => () => { if (readyFile) URL.revokeObjectURL(readyFile.url); }, [readyFile]);
  function offerFile(blob: Blob, name: string, format: "png" | "pdf") {
    setReadyFile({ blob, url: URL.createObjectURL(blob), name, format });
    saveFile(blob, name);
  }
  const panel = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    const focused = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    document.body.classList.add("cd-has-fullscreen");
    // A widened wrapper (translate / transform) would trap the fixed full-screen panel: lift those while open.
    const lifted: [HTMLElement, string, string][] = [];
    for (let el = panel.current?.parentElement; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.translate !== "none" || cs.transform !== "none" || cs.filter !== "none") {
        lifted.push([el, el.style.getPropertyValue("translate"), el.style.getPropertyValue("transform")]);
        el.style.setProperty("translate", "none", "important");
        el.style.setProperty("transform", "none", "important");
      }
    }
    toggle.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // A popup (round result, photo) is on top: its own keys only.
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") { if (closeRef.current) closeRef.current(); else setOpen(false); }
      if (e.key !== "Tab") return;
      const controls = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input, select, [tabindex="0"]') ?? []);
      const first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.body.classList.remove("cd-has-fullscreen");
      for (const [el, t, tf] of lifted) { el.style.removeProperty("translate"); el.style.removeProperty("transform"); if (t) el.style.setProperty("translate", t); if (tf) el.style.setProperty("transform", tf); }
      document.removeEventListener("keydown", onKey);
      focused?.focus();
    };
  }, [expanded]);

  async function download(format: "png" | "pdf" | "share") {
    if (!content.current || busy || disableDownload) return;
    setBusy(format); setError(""); setReadyFile(null);
    const report = content.current;
    let captureHost: HTMLDivElement | undefined;
    try {
      await document.fonts.ready;
      let root = report;
      if (exportWidth && report.parentElement) {
        captureHost = document.createElement("div");
        captureHost.setAttribute("aria-hidden", "true");
        captureHost.inert = true;
        Object.assign(captureHost.style, { position: "fixed", left: `-${exportWidth + 32}px`, top: "0", width: `${exportWidth}px` });
        root = report.cloneNode(true) as HTMLDivElement;
        Object.assign(root.style, { width: `${exportWidth}px`, maxWidth: "none" });
        captureHost.append(root);
        report.parentElement.append(captureHost);
      }
      // Shrunk-to-fit tables (FitZoom) are exported at their real size.
      root.classList.add("cd-exporting");
      await new Promise((resolve) => requestAnimationFrame(resolve));
      // Lazy photos below the screen never finish decoding until scrolled to: load them now, and never wait
      // more than a few seconds for one (a missing photo must not stop the download).
      await Promise.all(Array.from(root.querySelectorAll("img")).map(img => {
        img.loading = "eager";
        return Promise.race([img.decode().catch(() => undefined), new Promise(resolve => setTimeout(resolve, 4000))]);
      }));
      // A remote photo can decode on screen but still fail while embedding into the exported SVG.
      // Use the approved neutral avatar rather than an empty square in that case.
      const imagePlaceholder = await fetch("/avatars/go-approved-portrait.svg", { signal: AbortSignal.timeout(5000) })
        .then(response => { if (!response.ok) throw new Error("Avatar unavailable"); return response.text(); })
        .then(svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
        .catch(() => "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='5'%3E%3Crect width='4' height='5' fill='%23dfe9f6'/%3E%3C/svg%3E");
      const { toCanvas } = await import("html-to-image");
      const width = Math.max(root.clientWidth, root.scrollWidth);
      const height = root.scrollHeight;
      const canvas = await toCanvas(root, {
        width, height, backgroundColor: "#ffffff", pixelRatio: Math.min(2, 16000 / Math.max(width, height)),
        style: { height: `${height}px`, maxHeight: "none", overflow: "visible" },
        imagePlaceholder,
        filter: node => !(node instanceof HTMLElement && (node.dataset.exportIgnore === "true" || (!includePhotos && node.dataset.athletePhoto === "true"))),
      });
      track("report_download", { detail: { format, title: title.slice(0, 80), photos: includePhotos } });
      const filename = (test ? "ทดสอบระบบ-" : "") + (context.includes(title) ? context : `${context}-${title}`).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 160);
      if (format === "share") {
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error("PNG failed")), "image/png"));
        const file = new File([blob], `${filename}.png`, { type: "image/png" });
        const link = share?.url ? new URL(share.url, window.location.origin).toString() : window.location.href;
        const text = share?.text ?? title;
        try {
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: text, text: `${text}\n${link}` });
          else { saveFile(blob, file.name); window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`, "_blank", "noopener"); setError("บันทึกรูปแล้ว · แนบรูปในโพสต์ Facebook ที่เปิดขึ้นได้เลย"); }
        } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) throw e; }
      } else if (format === "png") {
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error("PNG failed")), "image/png"));
        offerFile(blob, `${filename}.png`, "png");
      } else {
        const { jsPDF } = await import("jspdf");
        const pdf = new jsPDF({ orientation: width > 850 ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true });
        const pageWidth = pdf.internal.pageSize.getWidth() - 16;
        const pageHeight = pdf.internal.pageSize.getHeight() - 16;
        const capacity = Math.floor(pageHeight * canvas.width / pageWidth);
        const top = root.getBoundingClientRect().top;
        const ratio = canvas.height / height;
        const boundaries = Array.from(root.querySelectorAll('tbody tr, .cd-rank-key, [data-export-break="true"]')).map(el => Math.round((el.getBoundingClientRect().bottom - top) * ratio));
        for (let y = 0, page = 0; y < canvas.height; page++) {
          const limit = Math.min(canvas.height, y + capacity);
          const candidates = boundaries.filter(n => n > y && n <= limit);
          const end = limit === canvas.height ? limit : candidates.at(-1) ?? limit;
          const slice = document.createElement("canvas"); slice.width = canvas.width; slice.height = end - y;
          const ctx = slice.getContext("2d"); if (!ctx) throw new Error("Canvas unavailable");
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, slice.width, slice.height);
          ctx.drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
          if (page) pdf.addPage();
          // JPEG keeps the PDF small enough to send in LINE (PNG pages were ~10 MB)
          pdf.addImage(slice.toDataURL("image/jpeg", 0.9), "JPEG", 8, 8, pageWidth, slice.height * pageWidth / canvas.width);
          y = end;
        }
        offerFile(pdf.output("blob"), `${filename}.pdf`, "pdf");
      }
    } catch {
      setError("ดาวน์โหลดไม่สำเร็จ กรุณาลองอีกครั้งเมื่อเชื่อมต่ออินเทอร์เน็ต ภาพนักกีฬาอาจยังโหลดไม่ครบ");
    } finally {
      captureHost?.remove();
      report.classList.remove("cd-exporting");
      setBusy(null);
    }
  }

  const downloadActions = (
    <div className="cd-download-actions" data-export-ignore="true">
      <label className="cd-export-photo-option"><input type="checkbox" aria-label="แสดงรูปนักกีฬา (บนจอและในไฟล์)" checked={includePhotos} disabled={!!busy} onChange={e => setIncludePhotos(e.target.checked)} /> แสดงรูปนักกีฬา</label>
      <button className="cd-file-button cd-file-png" type="button" aria-label="ดาวน์โหลด PNG" aria-busy={busy === "png"} disabled={!!busy || disableDownload} onClick={() => void download("png")}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" /></svg><span>{busy === "png" ? "กำลังสร้าง…" : "PNG"}</span>
      </button>
      <button className="cd-file-button cd-file-pdf" type="button" aria-label="ดาวน์โหลด PDF" aria-busy={busy === "pdf"} disabled={!!busy || disableDownload} onClick={() => void download("pdf")}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/></svg><span>{busy === "pdf" ? "กำลังสร้าง…" : "PDF"}</span>
      </button>
      {share && <button className="cd-file-button cd-file-share" type="button" aria-label="แชร์ผลการแข่งขัน" aria-busy={busy === "share"} disabled={!!busy || disableDownload} onClick={() => void download("share")}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>{busy === "share" ? "กำลังเตรียม…" : "แชร์"}</span>
      </button>}
      {readyFile && <p className="cd-export-ready" role="status">สร้าง {readyFile.format.toUpperCase()} แล้ว · <a href={readyFile.url} download={readyFile.name} onClick={event => {
        // In-app browsers retain the existing share/save sheet instead of navigating to a blob URL.
        if (inAppBrowser()) { event.preventDefault(); saveFile(readyFile.blob, readyFile.name); }
      }}>ดาวน์โหลดอีกครั้ง</a></p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );

  return <section ref={panel} className={`cd-panel cd-download-panel ${className} ${expanded ? "cd-expanded" : ""} ${includePhotos ? "" : "gt-hide-photos"}`}
    role={expanded ? "dialog" : undefined} aria-modal={expanded || undefined} aria-label={title}>
    {directoryHeading}
    <div className="cd-panel-controls" data-export-ignore="true">
      {!directoryHeading && <span>{title}</span>}
      <span className="cd-panel-buttons">
        {!actionsAtTop && <button type="button" aria-pressed={includePhotos} disabled={!!busy} onClick={() => setIncludePhotos(v => !v)}>{includePhotos ? "ซ่อนรูป" : "แสดงรูป"}</button>}
        <button ref={toggle} type="button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>{expanded ? (onClose ? "✕ ปิด" : "✕ กลับมุมมองเดิม") : directoryHeading ? "⛶ เต็มจอ" : "⛶ ดูเต็มหน้า"}</button>
      </span>
      {pageControl}
    </div>
    {actionsAtTop && downloadActions}
    <div className="cd-panel-reader"><div ref={content} className="cd-export-content">
      {exportHeader ?? <p className="cd-export-context">{context}</p>}
      {test && <TestStamp />}
      <PanelContext.Provider value={{ expanded, expand: () => setExpanded(true) }}>{children}</PanelContext.Provider>
    </div></div>
    {!actionsAtTop && downloadActions}
  </section>;
}

/** "ทดสอบระบบการแข่งขันเท่านั้น" — shown on test-mode results so a shared picture is never taken as real. */
export function TestStamp() {
  return (
    <p role="note" className="my-2 rounded-xl border-2 border-dashed border-[#c62828] bg-[#fdecec] px-3 py-2 text-center text-base font-bold text-[#b71c1c]">
      ⚠ ทดสอบระบบการแข่งขันเท่านั้น · ไม่ใช่ผลจริง
    </p>
  );
}
