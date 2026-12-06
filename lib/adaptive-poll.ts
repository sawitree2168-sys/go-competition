// Live polling that costs almost nothing when nobody is really watching.
//
// Public pages used to ask every 15 s for as long as a tab stayed open, even days after an event ended. Parents
// often leave the page open (forgotten, or they don't know to close it), and on the Vercel plan every ask counts:
// on 5–6 Dec 2026 open tabs used up the month's free requests and the site was paused. Now:
//   • a page starts at its normal speed and waits longer and longer while nothing changes (up to `max`);
//   • after the event day (`until`, a YYYY-MM-DD date in Bangkok time) it does not ask at all — results are final;
//   • after `idle` with no tap, scroll or key press it stops and shows a bar "แตะเพื่อดูผลล่าสุด";
//   • a change, a tap, or coming back to the tab brings it straight back to full speed.

export type PollTick = () => Promise<boolean | void>; // resolve true when something changed

type Options = { base?: number; max?: number; calmAfter?: number; immediate?: boolean; idle?: number; until?: string | null };

const bangkokToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** True when the event day (Bangkok time) is over, so live data can no longer change. */
export function eventOver(until: string | null | undefined) {
  return !!until && /^\d{4}-\d{2}-\d{2}/.test(until) && until.slice(0, 10) < bangkokToday();
}

// One shared "paused" bar for every poll on the page.
let paused = 0;
function pausedBar(show: boolean) {
  paused = Math.max(0, paused + (show ? 1 : -1));
  let bar = document.getElementById("gt-poll-paused");
  if (!paused) { bar?.remove(); return; }
  if (bar) return;
  bar = document.createElement("button");
  bar.id = "gt-poll-paused";
  bar.setAttribute("type", "button");
  bar.setAttribute("role", "status");
  bar.textContent = "⏸ หยุดอัปเดตอัตโนมัติแล้ว · แตะเพื่อดูผลล่าสุด";
  Object.assign(bar.style, {
    position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "84px", zIndex: "60", maxWidth: "92vw",
    minHeight: "48px", padding: "10px 18px", borderRadius: "999px", border: "2px solid #c9971f", background: "#fff6d8",
    color: "#3d2a04", font: "600 15px/1.3 Prompt, system-ui, sans-serif", boxShadow: "0 6px 18px rgba(10,36,86,.25)", cursor: "pointer",
  });
  document.body.appendChild(bar);
}

const ACTIVITY = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

export function startAdaptivePoll(tick: PollTick, { base = 15000, max = 300000, calmAfter = 4, immediate = true, idle = 20 * 60_000, until = null }: Options = {}) {
  if (eventOver(until)) return () => {}; // results are final: never ask
  let stopped = false, busy = false, quiet = 0, sleeping = false, lastActive = Date.now(), timer: number | undefined;
  const delay = () => Math.min(max, base * 2 ** Math.floor(quiet / calmAfter));
  const schedule = () => { if (!stopped && !sleeping) { window.clearTimeout(timer); timer = window.setTimeout(run, delay()); } };
  const run = async () => {
    if (stopped || sleeping) return;
    if (Date.now() - lastActive > idle) { sleeping = true; window.clearTimeout(timer); pausedBar(true); return; }
    if (busy || document.visibilityState !== "visible") { schedule(); return; }
    busy = true;
    try { quiet = (await tick()) ? 0 : quiet + 1; }
    catch { /* the caller shows its own offline state; keep the current pace */ }
    finally { busy = false; schedule(); }
  };
  const wake = () => {
    if (stopped || document.visibilityState !== "visible") return;
    lastActive = Date.now();
    if (sleeping) { sleeping = false; pausedBar(false); }
    quiet = 0; window.clearTimeout(timer); void run();
  };
  // Light touches (scrolling, typing) only keep the page awake; they don't trigger an extra check.
  const touch = () => { lastActive = Date.now(); if (sleeping) wake(); };
  if (immediate) void run(); else schedule();
  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  for (const e of ACTIVITY) window.addEventListener(e, touch, { passive: true });
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    if (sleeping) pausedBar(false);
    window.removeEventListener("focus", wake);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
    for (const e of ACTIVITY) window.removeEventListener(e, touch);
  };
}
