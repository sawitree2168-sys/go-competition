"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { DEFAULT_TEMPLATE, PAGE_TEMPLATES, TEMPLATE_KEY, normalizeTemplates, savePageTemplate, templateById } from "@/lib/page-templates.mjs";
import "./templates.css";

type Scope = "dashboard" | "profile" | "institution";
type Preferences = Record<Scope, string>;
type State = { userId: string | null; values: Preferences; loaded: boolean; error: string };
const empty = () => normalizeTemplates(null) as Preferences;
const Context = createContext<{ state: State; reload: () => Promise<void>; save: (scope: Scope, id: string) => Promise<void> } | null>(null);
const labels: Record<Scope, string> = { dashboard: "แดชบอร์ด", profile: "โปรไฟล์", institution: "หน้าสถาบัน" };

export function PageTemplateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ userId: null, values: empty(), loaded: false, error: "" });
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const seq = ++generation.current;
    const db = staffDb();
    if (!db) { setState({ userId: null, values: empty(), loaded: true, error: "" }); return; }
    const { data, error } = await db.auth.getUser();
    if (seq !== generation.current) return;
    if (error) {
      setState(previous => ({ ...previous, loaded: true, error: previous.userId ? "โหลดเทมเพลตไม่สำเร็จ กรุณาลองใหม่" : "" }));
      return;
    }
    setState({ userId: data.user?.id ?? null, values: normalizeTemplates(data.user?.user_metadata?.[TEMPLATE_KEY]) as Preferences, loaded: true,
      error: "" });
  }, []);
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(window.location.search);
    const embeddedPreview = window.self !== window.top && PAGE_TEMPLATES.some(t => t.id === query.get("gt_template_preview"));
    if (embeddedPreview) document.body.inert = true;
    queueMicrotask(() => { if (active) void reload(); });
    const subscription = staffDb()?.auth.onAuthStateChange((event, session) => {
      ++generation.current;
      setState({ userId: session?.user.id ?? null, values: normalizeTemplates(session?.user.user_metadata?.[TEMPLATE_KEY]) as Preferences, loaded: true, error: "" });
      if (session && event !== "USER_UPDATED") queueMicrotask(() => { if (active) void reload(); });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- generation is a request counter, not a DOM ref.
    return () => { if (embeddedPreview) document.body.inert = false; active = false; ++generation.current; subscription?.data.subscription.unsubscribe(); };
  }, [reload]);
  const save = async (scope: Scope, id: string) => {
    const db = staffDb();
    if (!db || !state.userId) throw new Error("กรุณาเข้าสู่ระบบก่อนเลือกเทมเพลต");
    const userId = state.userId;
    const values = await savePageTemplate(db, userId, scope, id) as Preferences;
    setState(previous => previous.userId === userId ? { ...previous, values } : previous);
  };
  return <Context.Provider value={{ state, reload, save }}>{children}</Context.Provider>;
}

export function TemplateSurface({ scope, children }: { scope: Scope; children: ReactNode }) {
  const context = useContext(Context);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = query.get("gt_template_preview");
    if (window.self !== window.top && query.get("gt_template_scope") === scope && PAGE_TEMPLATES.some(t => t.id === id)) {
      queueMicrotask(() => setPreview(id));
    }
  }, [scope]);
  const id = preview ?? context?.state.values[scope] ?? DEFAULT_TEMPLATE;
  const template = templateById(id);
  return <section className="gt-template-surface" data-template-scope={scope} data-page-template={template.id} data-template-layout={template.layout} style={{ "--page-template-banner": `url("${template.banner}")` } as CSSProperties}>
    {!preview && context?.state.loaded && context.state.userId && <TemplatePicker scope={scope} current={id} />}
    <div className="gt-template-content" inert={preview ? true : undefined}>{children}</div>
  </section>;
}

function TemplatePicker({ scope, current }: { scope: Scope; current: string }) {
  const context = useContext(Context)!;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState(current);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const open = () => {
    setSelected(current); setError(""); setMessage("");
    setSource(window.location.pathname + window.location.search);
    dialog.current?.showModal();
  };
  const close = () => { if (!busy) { dialog.current?.close(); trigger.current?.focus(); } };
  const previewUrl = () => {
    const url = new URL(source || "/account", "https://preview.invalid");
    url.searchParams.set("gt_template_preview", selected);
    url.searchParams.set("gt_template_scope", scope);
    return url.pathname + url.search;
  };
  return <>
    <div className="gt-template-toolbar">{context.state.error && <span role="alert">{context.state.error}<button type="button" onClick={() => void context.reload()}>ลองใหม่</button></span>}<button ref={trigger} type="button" onClick={open}>เปลี่ยนเทมเพลต</button><span role="status">{message || `แบบปัจจุบัน: ${templateById(current).name}`}</span></div>
    <dialog ref={dialog} className="gt-template-dialog" aria-label={`เลือกเทมเพลต${labels[scope]}`} onCancel={event => { event.preventDefault(); close(); }}>
      <header><div><h2>เทมเพลต{labels[scope]}</h2><p>เปลี่ยนเฉพาะมุมมองของบัญชีคุณ · พรีวิวก่อนใช้</p></div><button type="button" disabled={busy} onClick={close} aria-label="ปิดหน้าต่างเลือกเทมเพลต">✕</button></header>
      <div className="gt-template-options" role="group" aria-label="แบบเทมเพลต">{PAGE_TEMPLATES.map(t => <button key={t.id} type="button" disabled={busy} aria-pressed={selected === t.id} onClick={() => { setSelected(t.id); setError(""); }}><strong>{t.name}</strong><span>{t.description}</span>{current === t.id && <small>ใช้อยู่</small>}</button>)}</div>
      <div className="gt-template-device" role="group" aria-label="ขนาดพรีวิว"><button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>มือถือ</button><button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>คอมพิวเตอร์</button><span>เลื่อนดูตัวอย่างได้</span></div>
      <div className="gt-template-preview" data-device={device}>
        {source && <iframe key={`${selected}-${device}`} title={`พรีวิว${templateById(selected).name}บน${device === "mobile" ? "มือถือ" : "คอมพิวเตอร์"}`} src={previewUrl()} tabIndex={-1} sandbox="allow-scripts allow-same-origin" />}
      </div>
      <p className="gt-template-preview-note">ตัวอย่างสำหรับดูรูปแบบ ปุ่มภายในพรีวิวจะไม่ทำรายการ</p>
      {error && <p role="alert" className="gt-template-error">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>ยกเลิก</button><button type="button" disabled={busy} onClick={() => setSelected(DEFAULT_TEMPLATE)}>เลือกแบบเริ่มต้น</button><button type="button" className="gt-template-apply" disabled={busy || selected === current} onClick={async () => {
        setBusy(true); setError("");
        try { await context.save(scope, selected); setMessage(`ใช้${templateById(selected).name}แล้ว`); dialog.current?.close(); trigger.current?.focus(); }
        catch (e) { setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ กรุณาลองใหม่"); }
        finally { setBusy(false); }
      }}>{busy ? "กำลังบันทึก…" : "ใช้แบบนี้"}</button></footer>
    </dialog>
  </>;
}
