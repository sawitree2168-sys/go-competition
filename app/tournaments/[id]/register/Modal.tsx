"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** กล่องข้อความกลางจอ. Opens after a tap, so it is only ever drawn in the browser. */
export default function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null, root = document.documentElement, was = root.style.overflow;
    box.current?.focus(); root.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); root.style.overflow = was; back?.focus?.(); };
  }, []);
  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/60 p-4">
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className="w-full max-w-md overflow-hidden rounded-3xl bg-[var(--gt-surface)] text-[var(--gt-ink)] shadow-2xl outline-none">{children}</div>
    </div>,
    (document.querySelector(".gt") as HTMLElement | null) ?? document.body,
  );
}
