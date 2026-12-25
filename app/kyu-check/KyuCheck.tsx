"use client";

import NameNotFound from "@/components/NameNotFound";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { thaiDate } from "@/lib/division-display";

type Result = { e: string; d: string | null; t: string; p: number | null; s: number | null };
type Person = {
  kyu_no: string; name: string; kyu_level: string | null; rec_level: string | null; rec_label: string | null; updated: string | null;
  one_step: { required: number; reason: { e: string | null; d: string | null; t: string } } | null;
  results: Result[];
};
type Status = { last_ok: string | null; people: number };

const LABEL = ["กระดาน 9×9", "กระดาน 13×13", "9–12 คิว", "7–8 คิว", "5–6 คิว", "3–4 คิว", "1–2 คิว", "ดั้ง"];
const eventName = (e: string) => e.replace(/\s*\([^)]*\)\s*$/, "").trim();

export default function KyuCheck() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    staffDb()?.rpc("gt_kyu_sync_status_v1").then(({ data }) => setStatus((data ?? null) as Status | null), () => setStatus(null));
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.replace(/\s/g, "").length < 3) { queueMicrotask(() => setRows(null)); return; }
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      const { data } = await staffDb()!.rpc("gt_public_kyu_lookup_v1", { p_query: term });
      if (live) { setRows((data ?? []) as Person[]); setBusy(false); }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  return (
    <div className="mt-5 space-y-4">
      <label className="block space-y-1">
        <span className="text-sm font-bold">ชื่อ–นามสกุล หรือเลขที่คิว (เช่น K1600)</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="พิมพ์อย่างน้อย 3 ตัวอักษร" autoFocus
          className="min-h-12 w-full rounded-xl border-2 border-[#c9d6ea] bg-white px-3 text-base text-black focus:border-[#0b3f86] focus:outline-none" />
      </label>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-extrabold">กติกาเลื่อนรุ่น (งานที่ใช้กติกานี้)</p>
        <p className="mt-1">ได้ <b>ที่ 1–3</b> ในรุ่นไหน รายการต่อไปต้องแข่ง<b>รุ่นที่สูงขึ้น 1 ขั้น</b> เช่น ได้ที่ 1 รุ่น 7–8 คิว → รายการต่อไปแข่งรุ่น 5–6 คิว · ได้ที่ 2 รุ่นกระดาน 13×13 → แข่งรุ่น 9–12 คิว (19×19)</p>
        <p className="mt-1">ผู้จัดแต่ละงานอาจใช้กติกาต่างกัน (บางงานใช้ “ระดับที่ควรแข่ง” ของทำเนียบสมาคม) · ตอนสมัครในเว็บนี้ ระบบจะเตือนตามกติกาของงานนั้น</p>
      </section>

      {busy && <p className="text-sm text-[#556]">กำลังค้นหา…</p>}
      {rows && rows.length === 0 && !busy && <NameNotFound name={q} hint="ลองพิมพ์แค่ชื่อจริง หรือเลขที่คิว" onSearchAgain={() => { setQ(""); document.querySelector<HTMLInputElement>("label input")?.focus(); }} />}

      <ul className="space-y-3">
        {(rows ?? []).map((p) => {
          const podium = p.results.filter((r) => r.p !== null && r.p <= 3);
          return (
            <li key={p.kyu_no} className="rounded-2xl border border-[#d6e0f0] bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-lg font-extrabold">{p.name}</h2>
                <span className="text-sm text-[#556]">เลขที่ {p.kyu_no}{p.kyu_level ? ` · ระดับ ${p.kyu_level} คิว` : ""}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-[#f3f7fd] p-3">
                  <p className="text-sm text-[#556]">กติกาเลื่อนรุ่น 1 ขั้น · ควรแข่ง</p>
                  <p className="text-xl font-extrabold">{p.one_step ? LABEL[p.one_step.required] : "ตามระดับของตัวเอง"}</p>
                  {p.one_step && <p className="mt-1 text-sm">เพราะได้ {p.one_step.reason.t}{p.one_step.reason.e ? ` · ${eventName(p.one_step.reason.e)}` : ""}{p.one_step.reason.d ? ` (${thaiDate(p.one_step.reason.d)})` : ""}</p>}
                </div>
                <div className="rounded-xl bg-[#fff8e6] p-3">
                  <p className="text-sm text-[#556]">ระดับที่ควรแข่งในทำเนียบสมาคม</p>
                  <p className="text-xl font-extrabold">{p.rec_label ?? p.rec_level ?? "—"}</p>
                  {p.updated && <p className="mt-1 text-sm text-[#556]">อัปเดตในทำเนียบ {p.updated}</p>}
                </div>
              </div>
              {p.results.length > 0 && (
                <details className="mt-3" open={podium.length > 0}>
                  <summary className="cursor-pointer text-sm font-bold text-[#0b3f86]">ผลงานล่าสุด ({p.results.length})</summary>
                  <ul className="mt-2 space-y-1 text-sm">
                    {p.results.map((r, i) => (
                      <li key={i} className={`rounded-lg px-3 py-2 ${r.p !== null && r.p <= 3 ? "bg-[#fff3d6]" : "bg-[#f6f8fb]"}`}>
                        <b>{r.t}</b> <span className="text-[#556]">· {eventName(r.e)}{r.d ? ` · ${thaiDate(r.d)}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>

      <p className="text-sm text-[#556]">
        ข้อมูลจากทำเนียบคิวสมาคม{status?.last_ok ? ` · อัปเดตล่าสุด ${new Date(status.last_ok).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}` : ""}
        {status?.people ? ` · ${status.people.toLocaleString("th-TH")} คน` : ""} · ผลที่เพิ่งแข่งอาจยังไม่อยู่ในทำเนียบ ถ้าสงสัย ถามผู้จัดการแข่งขัน
      </p>
    </div>
  );
}
