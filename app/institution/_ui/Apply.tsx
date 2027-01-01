"use client";

import Link from "next/link";
import EntryReceiptLink from "@/components/fee/EntryReceiptLink";
import { APPLICATION_STATUS, PAYMENT_STATUS, amountDue, baht } from "@/lib/institution-portal.mjs";
import { Chip, Empty, SectionTitle, type Application, type Overview } from "./bits";
import GroupApply, { type Sample } from "./GroupApply";

const thDate = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "");

/** Group entry, then the entries sent so far with their status and receipts. */
export default function Apply({ sample, ...p }: { ov: Overview; apps: Application[]; canEdit: boolean; reload: () => Promise<void>; sample?: Sample }) {
  return (
    <div className="space-y-5">
      <div id="apply-top" className="scroll-mt-4"><SectionTitle>สมัครแข่งขันหลายคน</SectionTitle></div>
      <GroupApply {...p} sample={sample} />
      <PayList apps={p.apps} />
    </div>
  );
}

function PayList({ apps }: { apps: Application[] }) {
  const due = amountDue(apps);
  const m = new Map<string, { title: string; date: string | null; items: Application[] }>();
  for (const a of apps) {
    if (!m.has(a.tournament_id)) m.set(a.tournament_id, { title: a.title, date: a.date, items: [] });
    m.get(a.tournament_id)!.items.push(a);
  }
  const groups = [...m.entries()];
  return (
    <section id="pay-list" className="gt-card space-y-4 p-4 sm:p-6" aria-labelledby="pay-h">
      <div className="flex flex-wrap items-end gap-3">
        <h3 id="pay-h" className="text-xl font-bold">รายการสมัครและชำระเงิน</h3>
        {due > 0 && <p className="ml-auto">ค้างชำระ <b className="gt-num text-xl text-[var(--gt-warn)]">{baht(due)}</b></p>}
      </div>
      {groups.length ? groups.map(([id, g]) => {
        const sum = g.items.filter((i) => i.status !== "rejected").reduce((s, i) => s + (Number(i.fee) || 0), 0);
        return (
          <div key={id} className="overflow-hidden rounded-xl border border-[var(--gt-line)]">
            <div className="flex flex-wrap items-center gap-2 bg-[var(--gt-cta-soft)] px-4 py-2.5">
              <Link href={`/tournaments/${id}`} className="font-semibold hover:underline">{g.title}</Link>
              <span className="text-sm text-[var(--gt-muted)]">{thDate(g.date)}</span>
              <span className="ml-auto text-sm">{g.items.length} คน · {baht(sum)}</span>
            </div>
            <ul className="divide-y divide-[var(--gt-line)]">
              {g.items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 basis-40"><span className="font-medium">{a.name}</span> <span className="text-[var(--gt-muted)]">· {a.division}</span></span>
                  <span className="gt-num text-[var(--gt-muted)]">#{a.reference}</span>
                  <Chip tone={a.status === "approved" ? "win" : a.status === "rejected" ? "loss" : "wait"}>{a.status === "pending" && (a.reserve ?? 0) > 0 ? `สำรองที่ ${a.reserve}` : APPLICATION_STATUS[a.status]}</Chip>
                  {a.self && <Chip tone="info">สมัครเอง</Chip>}
                  {a.receipt && <EntryReceiptLink receipt={a.receipt} />}
                  {a.status === "approved" && <Chip tone={a.payment === "verified" || a.payment === "waived" ? "win" : "info"}>{PAYMENT_STATUS[(a.payment ?? "pending") as keyof typeof PAYMENT_STATUS]}</Chip>}
                </li>
              ))}
            </ul>
          </div>
        );
      }) : <Empty>ยังไม่มีใบสมัครจากสถาบันนี้</Empty>}
    </section>
  );
}
