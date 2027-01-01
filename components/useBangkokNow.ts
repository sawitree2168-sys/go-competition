"use client";
import { useSyncExternalStore } from "react";
import { bangkokNow } from "@/lib/open-time.mjs";

const every15s = (tick: () => void) => { const t = window.setInterval(tick, 15000); return () => window.clearInterval(t); };
const now = () => bangkokNow();

/** Bangkok time "YYYY-MM-DDTHH:MM", kept current so a waiting page opens by itself. `server` is used for the first render. */
export const useBangkokNow = (server = "") => useSyncExternalStore(every15s, now, () => server);
