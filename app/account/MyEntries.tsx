"use client";

// รายการที่สมัครแข่งในบัญชีนี้: รุ่น สถานะ และใบเสร็จ (เฉพาะงานที่ยังไม่แข่ง หรือมีใบเสร็จ)
import Link from "next/link";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import EntryReceiptLink from "@/components/fee/EntryReceiptLink";
import { applicationStatus, thaiShort } from "@/lib/application-changes.mjs";
import { divisionLabel } from "@/lib/division-display";

type Entry = {
  id: string; full_name: string; title: string; event_date: string | null; division: string;
  status: "pending" | "approved" | "rejected"; registration: string | null; payment: string | null; paid: boolean; fee: number | null;
  reserve?: number; receipt?: { no: string; code: string } | null;
};
const TONE: Record<string, string> = {
  ok: "bg-[var(--gt-win-bg)] text-[var(--gt-win-ink)]",
  wait: "bg-[var(--gt-warn-soft)] text-[var(--gt-warn)]",
};

export default function MyEntries() {
  const [items, setItems] = useState<Entry[]>([]);
  useEffect(() => {
    let live = true;
    staffDb()?.rpc("gt_my_applications_v1").then(({ data }) => {
      if (!live) return;
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      setItems(((data ?? []) as Entry[]).filter((a) => a.receipt || (a.status !== "rejected" && (!a.event_date || a.event_date >= today))));
    });
    return () => { live = false; };
  }, []);
  if (!items.length) return null;
  return (
    <section className="gt-card space-y-3 p-4 sm:p-5" aria-labelledby="my-entries">
      <h2 id="my-entries" className="text-lg font-bold">รายการที่สมัครแข่ง</h2>
      <ul className="space-y-3">
        {items.map((a) => {
          const st = applicationStatus(a);
          return (
            <li key={a.id} className="space-y-2 rounded-xl border border-[var(--gt-line)] p-3">
              <p className="font-bold">{a.title}</p>
              <p className="text-sm text-[var(--gt-muted)]">{a.event_date ? thaiShort(a.event_date) : ""}</p>
              <p>{a.full_name} · <b className="text-[var(--gt-cta)]">{divisionLabel(a.division)}</b></p>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-2xl px-3 py-1 text-sm font-semibold ${TONE[st.tone] ?? "bg-[var(--gt-surface-2)]"}`}>{st.label}</span>
                {a.receipt && <EntryReceiptLink receipt={a.receipt} />}
              </div>
            </li>
          );
        })}
      </ul>
      <Link href="/my-applications" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--gt-brand)] underline">ถอนตัว / เปลี่ยนรุ่น →</Link>
    </section>
  );
}
