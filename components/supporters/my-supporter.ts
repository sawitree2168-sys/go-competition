"use client";
import { useCallback, useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";

export type Gift = { id: string; amount: number; status: "pending" | "confirmed" | "rejected"; note: string; created_at: string; slip_path: string };
export type Mine = { open: boolean; locked: boolean; qr_path: string | null; account_label: string; display_name: string; anonymous: boolean; total: number; gifts: Gift[] };
export type MineState = "loading" | "out" | "error" | Mine;

/** The signed-in person's own supporter record. */
export function useMySupporter() {
  const [state, setState] = useState<MineState>("loading");
  const load = useCallback(async () => {
    const db = staffDb();
    const session = (await db?.auth.getSession())?.data.session;
    if (!db || !session) { setState("out"); return; }
    const r = await db.rpc("gt_my_supporter_v1");
    setState(r.error ? "error" : (r.data as Mine));
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  return { state, load };
}

export type CheckResult = { status: Gift["status"]; note?: string };
/** Ask the server to check one waiting slip now. Always safe to call: it does nothing when automatic checking is off. */
export async function checkSlip(id: string): Promise<CheckResult> {
  try {
    const token = (await staffDb()?.auth.getSession())?.data.session?.access_token;
    if (!token) return { status: "pending" };
    const res = await fetch("/api/supporters/check", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    const data = await res.json() as CheckResult;
    return res.ok && data.status ? data : { status: "pending" };
  } catch { return { status: "pending" }; }
}
