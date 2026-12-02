"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { currentMode, modeForPath, modesFromAccess, readSavedMode, saveMode } from "@/lib/modes.mjs";
import MenuIcon, { type MenuIconName } from "./MenuIcon";

type Item = { key: string; label: string; sub: string; href: string; referee?: string };
type Mode = { id: string; label: string; icon: MenuIconName; items: Item[] };
type Loaded = { user: string; modes: Mode[] };

/**
 * "สลับโหมด" strip at the very top of every page, for accounts that hold more than one role
 * (athlete / institution / referee / organiser). Accounts with one role see nothing new.
 * The list comes from gt_my_access_v1 (server, by the signed-in user id); every page keeps its own server check,
 * so choosing a mode never grants anything.
 */
export default function ModeSwitcher() {
  const pathname = usePathname();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const load = useCallback(async () => {
    const db = staffDb();
    if (!db) return;
    const { data: s } = await db.auth.getSession();
    const user = s.session?.user.id;
    if (!user) { setLoaded(null); return; }
    const { data, error: err } = await db.rpc("gt_my_access_v1");
    if (err || !data) return;
    setLoaded({ user, modes: modesFromAccess(data) as Mode[] });
  }, []);

  useEffect(() => {
    const db = staffDb();
    if (!db) return;
    queueMicrotask(() => { void load(); });
    const { data: sub } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") void load();
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  useEffect(() => { queueMicrotask(() => { setSearch(window.location.search); setOpen(false); }); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => { removeEventListener("keydown", onKey); removeEventListener("pointerdown", onDown); };
  }, [open]);

  const modes = loaded?.modes ?? [];
  const fromPath = modeForPath(pathname, search);
  const now = loaded && modes.length > 1 ? currentMode(modes, fromPath, readSavedMode(), loaded.user) as { mode: Mode; item: Item } | null : null;

  // Opening a page of a mode (typed URL, refresh, link) makes it the remembered mode.
  const nowKey = now ? `${now.mode.id}|${now.item.key}` : "";
  useEffect(() => {
    if (!loaded || !now || !fromPath) return;
    saveMode(loaded.user, now.mode.id, now.item.key);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowKey, loaded?.user, fromPath?.mode]);

  if (!loaded || modes.length < 2 || pathname.startsWith("/login")) return null;

  const choose = async (mode: Mode, item: Item) => {
    setError("");
    if (now && now.mode.id === mode.id && now.item.key === item.key && fromPath) { setOpen(false); return; }
    saveMode(loaded.user, mode.id, item.key);
    if (item.referee) {
      setBusy(item.key);
      const { data, error: err } = await staffDb()!.rpc("gt_referee_open_mine_v1", { p_access: item.referee });
      if (err || !data?.token) { setBusy(""); setError("เปิดหน้ากรรมการไม่สำเร็จ · สิทธิ์อาจหมดแล้ว กรุณาแจ้งผู้จัด"); void load(); return; }
      try { localStorage.setItem(`gt-referee-${String(data.token).slice(0, 10)}`, data.code); } catch { /* private mode */ }
      window.location.assign(`/referee/${encodeURIComponent(data.token)}`);
      return;
    }
    setBusy(item.key);
    window.location.assign(item.href);
  };

  const signOut = async () => { await staffDb()?.auth.signOut(); window.location.assign("/"); };
  const hasAthlete = modes.some((m) => m.id === "athlete");

  return (
    <div ref={boxRef} className="gt-modebar" data-mode={now?.mode.id ?? "none"}>
      <div className="gt-modebar-inner">
        <button type="button" className="gt-modebar-btn" aria-expanded={open} aria-controls={menuId} onClick={() => { setOpen((v) => !v); if (!open) void load(); }}>
          <span className="gt-modebar-icon" aria-hidden="true"><MenuIcon name={now?.mode.icon ?? "menu"} className="h-5 w-5" /></span>
          <span className="gt-modebar-text">
            <span className="gt-modebar-kicker">โหมดปัจจุบัน</span>
            <span className="gt-modebar-current">{now ? now.mode.label : "เลือกโหมด"}{now && <span className="gt-modebar-item"> · {now.item.label}</span>}</span>
          </span>
          <span className="gt-modebar-caret" aria-hidden="true">{open ? "▴" : "▾"}</span>
          <span className="sr-only">กดเพื่อสลับโหมด</span>
        </button>
      </div>
      {open && (
        <div id={menuId} className="gt-modebar-menu" role="dialog" aria-label="สลับโหมด">
          <p className="gt-modebar-title">สลับโหมด <small>ยังอยู่ในระบบ ไม่ต้องเข้าสู่ระบบใหม่</small></p>
          {modes.map((m) => (
            <section key={m.id} className="gt-modebar-group" aria-label={m.label}>
              <h3><MenuIcon name={m.icon} className="h-4 w-4" />{m.label}</h3>
              <ul>
                {m.items.map((it) => {
                  const active = now?.mode.id === m.id && now.item.key === it.key;
                  return (
                    <li key={it.key}>
                      <button type="button" onClick={() => void choose(m, it)} disabled={!!busy} aria-current={active ? "true" : undefined} className="gt-modebar-option">
                        <span className="min-w-0">
                          <b>{m.label} — {it.label}</b>
                          {it.sub && <small>{it.sub}</small>}
                        </span>
                        <span aria-hidden="true" className="gt-modebar-mark">{busy === it.key ? "…" : active ? "✓" : "→"}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {error && <p role="alert" className="gt-modebar-error">{error}</p>}
          <div className="gt-modebar-foot">
            {!hasAthlete && <Link href="/account/link-athlete">+ เชื่อมโปรไฟล์นักกีฬาของฉัน</Link>}
            {modes.some((m) => m.id === "institution") && <Link href="/account/reset">รีเซ็ตรหัสนักเรียน / ครู</Link>}
            <button type="button" onClick={() => void signOut()}>ออกจากระบบ</button>
          </div>
        </div>
      )}
    </div>
  );
}
