"use client";
// Live updates: ask the database for a tiny fingerprint of a division every few seconds (only while the
// page is on screen, slowing down while nothing changes) and react when it changes. Cheap for the database: one md5 per call, no rows.

import { useEffect, useRef, useState } from "react";
import { startAdaptivePoll } from "@/lib/adaptive-poll";

export type LiveStatus = { checkedAt: Date | null; offline: boolean };

/**
 * @param get     returns the current fingerprint (null = not visible / not allowed)
 * @param onChange called with the new fingerprint when it differs from the previous one (and from `initial`)
 */
export function useLiveFingerprint(get: () => Promise<string | null>, onChange: (fp: string) => void, { initial = null as string | null, interval = 10000, enabled = true, until = null as string | null } = {}) {
  const last = useRef<string | null>(initial);
  const getRef = useRef(get), changeRef = useRef(onChange);
  const [status, setStatus] = useState<LiveStatus>({ checkedAt: null, offline: false });
  useEffect(() => { getRef.current = get; changeRef.current = onChange; });

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    // Starts at `interval`, slows down to 5 minutes while nothing changes, speeds up again on a change or when
    // the viewer comes back to the tab (lib/adaptive-poll.ts).
    const halt = startAdaptivePoll(async () => {
      try {
        const fp = await getRef.current();
        if (stop) return false;
        setStatus({ checkedAt: new Date(), offline: false });
        const changed = !!fp && last.current !== null && fp !== last.current;
        if (changed) changeRef.current(fp);
        if (fp) last.current = fp;
        return changed;
      } catch {
        if (!stop) setStatus((s) => ({ ...s, offline: true }));
        return false;
      }
    }, { base: interval, until });
    return () => { stop = true; halt(); };
  }, [interval, enabled, until]);

  /** Tell the hook what the page currently shows (e.g. after a server refresh). */
  const accept = (fp: string | null) => { if (fp) last.current = fp; };
  return { status, accept };
}

/**
 * Current fingerprints for one or more divisions, from the shared CDN-cached endpoint (one database read per
 * division every few seconds for all viewers together). Throws when the server can't answer.
 */
export async function fetchLiveFp(ids: string[]): Promise<Record<string, string | null>> {
  const r = await fetch(`/api/live/fp?d=${ids.map(encodeURIComponent).join(",")}`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("live check failed");
  const body = (await r.json()) as { fp?: Record<string, string | null> };
  if (!body.fp) throw new Error("live check failed");
  return body.fp;
}

/** Ask the server to rebuild the public pages of this division on their next visit (rate-limited there). */
export function pingLive(divisionId: string) {
  try {
    void fetch("/api/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ division: divisionId }), keepalive: true }).catch(() => {});
  } catch { /* offline: the 30-second refresh still applies */ }
}

export const clock = (d: Date | null) => (d ? d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—");
