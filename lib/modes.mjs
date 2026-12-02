// "สลับโหมด": which roles a signed-in account may switch between, built only from gt_my_access_v1
// (computed on the server from the account's own user id: claimed athlete, academy staff rows, referee
// assignments, organiser membership). Every page still checks its own permission on the server; this list
// only decides what the switcher offers.

export const MODE_STORAGE_KEY = "gt-mode-v1";

/** Order and Thai labels of the four modes. */
export const MODES = [
  { id: "athlete", label: "นักกีฬา", icon: "athlete" },
  { id: "institution", label: "สถาบัน", icon: "school" },
  { id: "referee", label: "กรรมการ", icon: "results" },
  { id: "organizer", label: "ผู้จัดการแข่งขัน", icon: "trophy" },
];
export const MODE_LABEL = Object.fromEntries(MODES.map((m) => [m.id, m.label]));

const thaiDate = (d) => {
  if (!d) return "";
  const t = new Date(`${String(d).slice(0, 10)}T00:00:00+07:00`);
  return Number.isNaN(t.getTime()) ? "" : t.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
};

/**
 * @param {any} access result of gt_my_access_v1 (null when signed out)
 * @returns {{id: string, label: string, icon: string, items: {key: string, label: string, sub: string, href: string, referee?: string}[]}[]}
 */
export function modesFromAccess(access) {
  if (!access || !access.user_id) return [];
  const out = [];
  const a = access.athlete;
  if (a && a.id) out.push({ key: `athlete:${a.id}`, mode: "athlete", label: a.name || "โปรไฟล์ของฉัน", sub: a.go_id || "", href: "/account" });
  for (const ac of access.academies ?? []) {
    if (!ac || ac.academy_status === "archived") continue;
    if (ac.status !== "active" && ac.status !== "pending") continue;
    const role = ac.role === "manager" ? "เจ้าของสถาบัน" : ac.role === "teacher" ? "ครู" : "";
    out.push({ key: `institution:${ac.id}`, mode: "institution", label: ac.name, sub: [role, ac.status === "pending" ? "รออนุมัติ" : ""].filter(Boolean).join(" · "),
      href: `/institution?academy=${encodeURIComponent(ac.id)}` });
  }
  for (const r of access.referee ?? []) {
    if (!r || !r.access_id) continue;
    out.push({ key: `referee:${r.access_id}`, mode: "referee", label: r.title, sub: thaiDate(r.event_date), href: "/account#referee", referee: r.access_id });
  }
  if (access.platform_role) out.push({ key: "organizer:platform", mode: "organizer", label: "ทุกรายการแข่งขัน", sub: "ผู้ดูแลระบบ", href: "/organizer" });
  for (const o of access.organizers ?? []) {
    if (!o || o.status !== "active") continue;
    out.push({ key: `organizer:org:${o.id}`, mode: "organizer", label: o.name, sub: "ทีมผู้จัด", href: "/organizer" });
  }
  for (const e of access.events ?? []) {
    if (!e || !e.id) continue;
    out.push({ key: `organizer:event:${e.id}`, mode: "organizer", label: e.title, sub: ["แอดมินจับคู่ประจำงาน", thaiDate(e.event_date)].filter(Boolean).join(" · "), href: `/organizer/${encodeURIComponent(e.id)}` });
  }
  return MODES.map((m) => ({ ...m, items: out.filter((i) => i.mode === m.id).map((i) => { const rest = { ...i }; delete rest.mode; return rest; }) })).filter((m) => m.items.length);
}

/** Mode shown by the page itself (so a refresh or a typed URL always shows the right mode). */
export function modeForPath(pathname, search = "") {
  const p = String(pathname || "/");
  if (/^\/institution(\/|$)/.test(p)) {
    const academy = new URLSearchParams(search).get("academy");
    return { mode: "institution", key: academy ? `institution:${academy}` : null };
  }
  if (/^\/organizer(\/|$)/.test(p)) {
    const m = p.match(/^\/organizer\/([0-9a-f-]{36})(\/|$)/i);
    return { mode: "organizer", key: m ? `organizer:event:${m[1]}` : null };
  }
  if (/^\/referee(\/|$)/.test(p)) return { mode: "referee", key: null };
  if (/^\/account(\/photo|\/prizes)?\/?$/.test(p) || p.startsWith("/account/photo")) return { mode: "athlete", key: null };
  return null;
}

/**
 * Current mode + item: the page's own mode first, then the one remembered on this browser for this account,
 * always limited to what the account may use.
 * @param {ReturnType<typeof modesFromAccess>} modes
 * @param {{mode: string, key: string|null}|null} fromPath
 * @param {{user?: string, mode?: string, key?: string}|null} saved
 * @param {string} user
 */
export function currentMode(modes, fromPath, saved, user) {
  const find = (mode) => modes.find((m) => m.id === mode);
  const pick = (m, key) => (key && m.items.find((i) => i.key === key)) || m.items[0];
  const mine = saved && saved.user === user ? saved : null;
  if (fromPath) {
    const m = find(fromPath.mode);
    if (!m) return null;
    const key = fromPath.key || (mine && mine.mode === m.id ? mine.key : null);
    return { mode: m, item: pick(m, key) };
  }
  if (mine) {
    const m = find(mine.mode);
    if (m) return { mode: m, item: pick(m, mine.key) };
  }
  return null;
}

/** Remembered page after signing in (null when nothing usable is remembered). */
export function rememberedDestination(access, saved) {
  if (!access?.user_id || !saved || saved.user !== access.user_id) return null;
  const modes = modesFromAccess(access);
  if (modes.length < 2) return null;
  const m = modes.find((x) => x.id === saved.mode);
  if (!m) return null;
  const item = m.items.find((i) => i.key === saved.key) || m.items[0];
  return item.referee ? "/account#referee" : item.href;
}

export function readSavedMode() {
  try { const v = JSON.parse(localStorage.getItem(MODE_STORAGE_KEY) ?? "null"); return v && typeof v === "object" ? v : null; } catch { return null; }
}
export function saveMode(user, mode, key) {
  try { localStorage.setItem(MODE_STORAGE_KEY, JSON.stringify({ user, mode, key: key ?? null, at: Date.now() })); } catch { /* private mode */ }
}
