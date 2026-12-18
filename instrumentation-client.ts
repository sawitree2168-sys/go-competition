/**
 * Runs before the page becomes interactive. Older tablets (iPadOS 15–17.3, early-2022 Chrome) lack these two
 * helpers, and every browser-side data request uses them (see publicDb), so lists stayed empty there.
 * Which browsers the scripts themselves are built for is set by "browserslist" in package.json.
 */
if (typeof AbortSignal !== "undefined") {
  AbortSignal.timeout ??= (ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("The operation timed out.", "TimeoutError")), ms);
    return controller.signal;
  };
  AbortSignal.any ??= (signals: Iterable<AbortSignal>) => {
    const controller = new AbortController();
    for (const signal of signals) {
      if (signal.aborted) { controller.abort(signal.reason); break; }
      signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true, signal: controller.signal });
    }
    return controller.signal;
  };
}
