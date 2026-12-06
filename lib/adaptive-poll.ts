// Live polling that slows down when nothing changes.
//
// Public pages used to ask every 15 s for as long as a tab stayed open, even long after an event ended. On the
// Vercel plan every one of those asks counts, and on 5–6 Dec 2026 open tabs used up the month's free requests.
// Now each page starts at its normal speed, waits longer and longer while nothing changes (up to `max`), and goes
// back to full speed as soon as something changes or the person comes back to the tab.

export type PollTick = () => Promise<boolean | void>; // resolve true when something changed

export function startAdaptivePoll(tick: PollTick, { base = 15000, max = 300000, calmAfter = 4, immediate = true } = {}) {
  let stopped = false, busy = false, quiet = 0, timer: number | undefined;
  const delay = () => Math.min(max, base * 2 ** Math.floor(quiet / calmAfter));
  const schedule = () => { if (!stopped) { window.clearTimeout(timer); timer = window.setTimeout(run, delay()); } };
  const run = async () => {
    if (stopped) return;
    if (busy || document.visibilityState !== "visible") { schedule(); return; }
    busy = true;
    try { quiet = (await tick()) ? 0 : quiet + 1; }
    catch { /* the caller shows its own offline state; keep the current pace */ }
    finally { busy = false; schedule(); }
  };
  const wake = () => { if (document.visibilityState === "visible") { quiet = 0; window.clearTimeout(timer); void run(); } };
  if (immediate) void run(); else schedule();
  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);
  document.addEventListener("visibilitychange", wake);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener("focus", wake);
    window.removeEventListener("online", wake);
    document.removeEventListener("visibilitychange", wake);
  };
}
