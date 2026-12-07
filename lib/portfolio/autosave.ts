"use client";
/**
 * Autosave for the Portfolio editor (logic only — no markup).
 * - edits are debounced and saved with the stored version (optimistic lock); "conflict" = saved on another device
 * - every edit is also kept in this browser (localStorage) so a dropped connection never loses work
 * - flush() saves immediately (used before creating an export)
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { portfolioApi } from "./api";
import type { PortfolioRecord } from "./model";

export type SaveState = "saved" | "dirty" | "saving" | "conflict" | "error" | "offline";
const DELAY = 1200;
const draftKey = (id: string) => `gt-portfolio-draft:${id}`;

/** The editable part of a portfolio, as sent to gt_my_portfolio_save_v1. */
export const editable = (r: PortfolioRecord) => ({ title: r.title, purpose: r.purpose, edu_level: r.edu_level, target_grade: r.target_grade,
  academic_year: r.academic_year, school_name: r.school_name, faculty: r.faculty, program: r.program, settings: r.settings });

function readDraft(id: string): { version: number; record: PortfolioRecord } | null {
  try { const raw = localStorage.getItem(draftKey(id)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function writeDraft(id: string, version: number, record: PortfolioRecord) {
  try { localStorage.setItem(draftKey(id), JSON.stringify({ version, record })); } catch { /* storage full or blocked: server save still runs */ }
}
function clearDraft(id: string) { try { localStorage.removeItem(draftKey(id)); } catch { /* ignore */ } }

export function usePortfolioAutosave(initial: PortfolioRecord) {
  const id = initial.id;
  // a newer unsaved draft from this browser (same base version) wins over the server copy
  const [record, setRecord] = useState<PortfolioRecord>(() => {
    const d = typeof window === "undefined" ? null : readDraft(id);
    return d && d.version === initial.version ? { ...d.record, version: initial.version } : initial;
  });
  const [state, setState] = useState<SaveState>(() => (typeof window !== "undefined" && readDraft(id)?.version === initial.version ? "dirty" : "saved"));
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const version = useRef(initial.version);
  const latest = useRef(record);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<boolean> | null>(null);
  const pending = useRef(state === "dirty");

  const saveNow = useCallback(async (): Promise<boolean> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (inflight.current) await inflight.current;
    if (!pending.current) return true;
    pending.current = false;
    setState("saving");
    const run = (async () => {
      const r = await portfolioApi.save(id, editable(latest.current), version.current);
      if (r.ok) {
        version.current = r.version;
        if (!pending.current) { clearDraft(id); setState("saved"); } else setState("dirty");
        setSavedAt(new Date());
        return true;
      }
      pending.current = true;
      setState(r.error === "CONFLICT" ? "conflict" : r.error === "OFFLINE" || r.error === "Failed to fetch" ? "offline" : "error");
      return false;
    })();
    inflight.current = run;
    try { return await run; } finally { inflight.current = null; }
  }, [id]);

  const update = useCallback((patch: Partial<PortfolioRecord> | ((r: PortfolioRecord) => PortfolioRecord)) => {
    setRecord((cur) => {
      const next = typeof patch === "function" ? patch(cur) : { ...cur, ...patch, settings: { ...cur.settings, ...(patch.settings ?? {}) } };
      latest.current = next;
      writeDraft(id, version.current, next);
      return next;
    });
    pending.current = true;
    setState((s) => (s === "conflict" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void saveNow(); }, DELAY);
  }, [id, saveNow]);

  // retry after a dropped connection; save before the tab is hidden or closed
  useEffect(() => {
    const online = () => { if (pending.current) void saveNow(); };
    const hide = () => { if (document.visibilityState === "hidden" && pending.current) void saveNow(); };
    window.addEventListener("online", online); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("online", online); document.removeEventListener("visibilitychange", hide); };
  }, [saveNow]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  /** Conflict: keep this device's edits by saving them over the newer server version. */
  const overwrite = useCallback(async () => {
    const r = await portfolioApi.get(id);
    if (!r.ok) { setState("error"); return false; }
    version.current = r.portfolio.version; pending.current = true;
    return saveNow();
  }, [id, saveNow]);
  /** Conflict: discard this device's edits and load the server copy. */
  const reload = useCallback(async () => {
    const r = await portfolioApi.get(id);
    if (!r.ok) { setState("error"); return false; }
    clearDraft(id); version.current = r.portfolio.version; latest.current = r.portfolio; pending.current = false;
    setRecord(r.portfolio); setState("saved");
    return true;
  }, [id]);

  return { record, update, state, savedAt, flush: saveNow, overwrite, reload };
}
