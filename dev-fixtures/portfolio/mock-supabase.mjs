// Local stand-in for Supabase (auth, the two portfolio RPCs, private storage) so the real
// app/api/portfolio/pdf route can be exercised end to end without touching the production database.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = 54329, BASE = `http://localhost:${PORT}`;
const DIR = path.dirname(new URL(import.meta.url).pathname);
const OWNER = { token: "tok-owner", uid: "11111111-1111-4111-8111-111111111111" };
const OTHER = { token: "tok-other", uid: "22222222-2222-4222-8222-222222222222" };
const local = (u) => u ? `${BASE}/files/photo1.jpg` : null;
function fix(file) {
  const v = JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));
  v.athlete.photo = local(v.athlete.photo);
  for (const c of v.certificates) { c.template.bg = `${BASE}/files/cert-bg.jpg`; c.template.bg_participation = `${BASE}/files/cert-bg.jpg`; }
  return v;
}
const self = (over) => ({ id: "p1", title: "Athlete Portfolio", purpose: "sports_quota", edu_level: "lower_secondary", target_grade: "ม.1",
  academic_year: "2570", school_name: "โรงเรียนตัวอย่างวิทยา", faculty: null, program: "ห้องเรียนพิเศษกีฬา", version: 3,
  settings: { show_institution: true, photos: [{ path: `portfolios/${OWNER.uid}/a1.jpg`, caption: "ภาพกิจกรรม (ภาพทดสอบ)", consent: true },
    { path: `portfolios/${OWNER.uid}/a2.jpg`, caption: "ไม่ยินยอม — ต้องไม่แสดง", consent: false }],
    about: { training: "ข้อความทดสอบ: ฝึกซ้อมสัปดาห์ละ 3 วัน", goals: "ข้อความทดสอบ: เป้าหมายระดับดั้ง" } }, ...over });
const EXPORTS = {
  "aaaaaaaa-0000-4000-8000-000000000001": { owner: OWNER.uid, pf: "p1", created: "2026-12-07T04:10:00Z", link: "TestToken_abcdefghijklmnop12", v: fix("verified-than.json"), self: self({ edu_level: "upper_secondary", target_grade: "ม.4" }) },
  "aaaaaaaa-0000-4000-8000-000000000002": { owner: OWNER.uid, link: null, v: fix("verified-tp.json"), self: self({ edu_level: "primary", target_grade: "ป.4", school_name: null }) },
};
const store = new Map(); const pdfPath = {}; const log = [];
const who = (req) => { const t = (req.headers.authorization || "").replace(/^Bearer\s+/i, ""); return t === OWNER.token ? OWNER : t === OTHER.token ? OTHER : null; };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "*" };
const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json", ...CORS }); res.end(JSON.stringify(body)); };
// owner portfolios for the editor UI tests
const PORT_DB = { p1: { ...self({ id: "p1", title: "Portfolio · โควตานักกีฬา ม.4", edu_level: "upper_secondary", target_grade: "ม.4" }), updated_at: "2026-12-07T03:00:00Z", owner: OWNER.uid, verified: "verified-than.json" } };
let privacy = true; const LINKS = { TestToken_abcdefghijklmnop12: "aaaaaaaa-0000-4000-8000-000000000001" }; const VIEWS = {};
let nextExport = 3;
const body = (req) => new Promise((r) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => r(Buffer.concat(c))); });

http.createServer(async (req, res) => {
  const u = new URL(req.url, BASE); const me = who(req); log.push(`${req.method} ${u.pathname} ${me ? me.token : "anon"}`);
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
  const args = rpc && req.method === "POST" && !["gt_my_portfolio_snapshot_v1", "gt_my_portfolio_set_pdf_v1"].includes(rpc) ? JSON.parse((await body(req)).toString() || "{}") : null;
  if (rpc === "gt_portfolio_verify_v1") {
    const ex = EXPORTS[LINKS[args.p_token]]; if (!ex || ex.link !== args.p_token) return json(res, 200, { ok: false, error: "REVOKED" });
    VIEWS[args.p_token] = (VIEWS[args.p_token] ?? 0) + 1; const { photo, institution, ...athlete } = ex.v.athlete;
    return json(res, 200, { ok: true, created_at: "2026-12-07T04:10:00Z", fingerprint: "3f9a1c0d7be24e51a0c4", athlete,
      events: ex.v.events.map(({ title, date, division, wins, losses, draws, placing }) => ({ title, date, division, wins, losses, draws, placing })),
      certificates: ex.v.certificates.map((c) => ({ title: c.title, date: c.event_date, division: c.division, kind: c.kind, pos: c.pos, medal: c.medal, number: c.number })),
      note: "ข้อมูลจากผลการแข่งขันที่บันทึกในระบบ GO TOURNAMENT ณ วันที่สร้างเอกสาร ไม่ใช่การรับรองจากสถานศึกษา" });
  }
  if (rpc === "gt_public_athlete_affiliation_v1") return json(res, 200, privacy ? { show: true, academies: [] } : { show: false, academies: [] });
  if (rpc && rpc.startsWith("gt_my_") && !["gt_my_portfolio_snapshot_v1", "gt_my_portfolio_set_pdf_v1"].includes(rpc)) {
    if (!me) return json(res, 401, { code: "42501", message: "permission denied for function " + rpc });
    const mine = Object.values(PORT_DB).filter((p) => p.owner === me.uid && !p.deleted);
    const strip = ({ owner, verified, deleted, ...p }) => p;
    switch (rpc) {
      case "gt_my_privacy_v1": return json(res, 200, { ok: true, show_institution: privacy });
      case "gt_my_privacy_set_v1": privacy = args.p_show_institution; return json(res, 200, { ok: true, show_institution: privacy });
      case "gt_my_portfolios_v1": return json(res, 200, me === OWNER ? { ok: true, athlete_id: "fe41f424-a914-46e2-9ad2-0d27589e4635", portfolios: mine.map((p) => ({ ...strip(p), exports: Object.values(EXPORTS).filter((e) => e.pf === p.id).length })) } : { ok: false, error: "NO_ATHLETE" });
      case "gt_my_portfolio_get_v1": { const p = PORT_DB[args.p_id]; if (!p || p.owner !== me.uid || p.deleted) return json(res, 200, { ok: false, error: "NOT_FOUND" }); return json(res, 200, { ok: true, portfolio: strip(p), verified: fix(p.verified) }); }
      case "gt_my_portfolio_save_v1": {
        if (!args.p_id) { if (mine.length >= 20) return json(res, 200, { ok: false, error: "LIMIT" }); const id = "p" + (Object.keys(PORT_DB).length + 1);
          PORT_DB[id] = { ...self({ id, title: args.p_data.title, purpose: args.p_data.purpose, edu_level: null, target_grade: null, school_name: null, program: null, academic_year: null, settings: args.p_data.settings ?? {} }), version: 1, updated_at: new Date().toISOString(), owner: me.uid, verified: "verified-than.json" };
          return json(res, 200, { ok: true, id, version: 1 }); }
        const p = PORT_DB[args.p_id]; if (!p || p.owner !== me.uid) return json(res, 200, { ok: false, error: "NOT_FOUND" });
        if (p.version !== args.p_version) return json(res, 200, { ok: false, error: "CONFLICT" });
        Object.assign(p, args.p_data, { version: p.version + 1, updated_at: new Date().toISOString() }); log.push("SAVED v" + p.version + " " + JSON.stringify(args.p_data));
        return json(res, 200, { ok: true, id: p.id, version: p.version });
      }
      case "gt_my_portfolio_delete_v1": { const p = PORT_DB[args.p_id]; if (p && p.owner === me.uid) p.deleted = true; return json(res, 200, { ok: !!p }); }
      case "gt_my_portfolio_export_v1": { const p = PORT_DB[args.p_id]; if (!p || p.owner !== me.uid) return json(res, 200, { ok: false, error: "NOT_FOUND" });
        const eid = `aaaaaaaa-0000-4000-8000-00000000000${nextExport++}`; EXPORTS[eid] = { owner: me.uid, pf: p.id, link: null, v: fix(p.verified), self: JSON.parse(JSON.stringify(strip(p))), created: new Date().toISOString() };
        return json(res, 200, { ok: true, export_id: eid, fingerprint: "c0ffee1234567890abcd", created_at: EXPORTS[eid].created }); }
      case "gt_my_portfolio_exports_v1": return json(res, 200, { ok: true, exports: Object.entries(EXPORTS).filter(([, e]) => e.pf === args.p_id && e.owner === me.uid).sort((a, b) => String(b[1].created).localeCompare(String(a[1].created))).map(([id, e]) => ({ id, created_at: e.created, fingerprint: "c0ffee1234567890abcd",
        links: Object.entries(LINKS).filter(([, x]) => x === id).map(([token]) => ({ token, revoked_at: e.link === token ? null : "2026-12-07T05:00:00Z", views: VIEWS[token] ?? 0 })) })) });
      case "gt_my_portfolio_link_v1": { const e = EXPORTS[args.p_export]; if (!e || e.owner !== me.uid) return json(res, 200, { ok: false, error: "NOT_FOUND" });
        if (!args.p_on) { e.link = null; return json(res, 200, { ok: true }); } const token = "Tok" + Math.random().toString(36).slice(2).padEnd(24, "x").slice(0, 24); LINKS[token] = args.p_export; e.link = token; return json(res, 200, { ok: true, token }); }
      default: return json(res, 200, null);
    }
  }
  if (rpc === "gt_my_portfolio_snapshot_v1" || rpc === "gt_my_portfolio_set_pdf_v1") { /* handled below */ }
  else if (rpc) return json(res, 200, null);
  if (u.pathname.startsWith("/files/")) { const f = path.join(DIR, path.basename(u.pathname)); res.writeHead(200, { "content-type": "image/jpeg" }); return fs.createReadStream(f).pipe(res); }
  if (u.pathname === "/__log") return json(res, 200, { log, store: [...store.keys()], pdfPath });
  if (u.pathname === "/auth/v1/user") return me ? json(res, 200, { id: me.uid, aud: "authenticated", role: "authenticated" }) : json(res, 401, { msg: "invalid JWT" });
  if (u.pathname === "/rest/v1/rpc/gt_my_portfolio_snapshot_v1") {
    if (!me) return json(res, 401, { code: "42501", message: "permission denied" });
    const { p_export } = JSON.parse(await body(req) || "{}"); const e = EXPORTS[p_export];
    if (!e || e.owner !== me.uid) return json(res, 200, { ok: false, error: "NOT_FOUND" });
    return json(res, 200, { ok: true, export_id: p_export, created_at: e.created ?? "2026-12-07T04:10:00Z", fingerprint: "3f9a1c0d7be24e51a0c4", snapshot: { verified: e.v, self: e.self }, pdf_path: pdfPath[p_export] ?? null, link: e.link });
  }
  if (u.pathname === "/rest/v1/rpc/gt_my_portfolio_set_pdf_v1") {
    if (!me) return json(res, 401, {});
    const { p_export, p_path } = JSON.parse(await body(req));
    if (!new RegExp(`^portfolios/${me.uid}/[A-Za-z0-9_-]+\\.pdf$`).test(p_path)) return json(res, 200, { ok: false, error: "BAD_PATH" });
    pdfPath[p_export] = p_path; return json(res, 200, { ok: true });
  }
  const own = (p) => me && p.startsWith(`portfolios/${me.uid}/`);
  let m;
  if (req.method === "POST" && (m = u.pathname.match(/^\/storage\/v1\/object\/sign\/gt-portfolios\/(.+)$/))) {
    const p = decodeURIComponent(m[1]); if (!own(p)) return json(res, 400, { error: "not found" });
    return json(res, 200, { signedURL: `/object/sign/gt-portfolios/${p}?token=signed` });
  }
  if (req.method === "POST" && u.pathname === "/storage/v1/object/sign/gt-portfolios") {
    const { paths } = JSON.parse(await body(req));
    return json(res, 200, paths.map((p) => own(p) ? { path: p, signedURL: `/object/sign/gt-portfolios/${p}?token=signed`, error: null } : { path: p, signedURL: null, error: "not found" }));
  }
  if (req.method === "GET" && (m = u.pathname.match(/^\/storage\/v1\/object\/sign\/gt-portfolios\/(.+)$/))) {
    const p = decodeURIComponent(m[1]);
    if (p.endsWith(".jpg")) { res.writeHead(200, { "content-type": "image/jpeg" }); return fs.createReadStream(path.join(DIR, "photo1.jpg")).pipe(res); }
    const f = store.get(p); if (!f) return json(res, 404, {});
    res.writeHead(200, { ...CORS, "content-type": "application/pdf", "content-disposition": `attachment; filename="${u.searchParams.get("download") || "file.pdf"}"` }); return res.end(f);
  }
  if (req.method === "POST" && (m = u.pathname.match(/^\/storage\/v1\/object\/gt-portfolios\/(.+)$/))) {
    const p = decodeURIComponent(m[1]); if (!own(p)) return json(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
    if (store.has(p)) return json(res, 400, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
    store.set(p, await body(req)); return json(res, 200, { Key: `gt-portfolios/${p}` });
  }
  json(res, 404, { error: "mock: not handled", path: u.pathname });
}).listen(PORT, () => console.log("mock supabase on", PORT));
