"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { divisionLabel, divisionSortValue } from "@/lib/division-display";
import { useEventDay } from "./EventDay";

/**
 * 🆘 แก้ปัญหาหน้างาน (ครูเล็ก 1 Dec 2026): one button per thing that goes wrong on competition day.
 * Tap a case → short steps → pick the division → straight to the tab with the right button.
 */
type Tab = "rounds" | "pools" | "standings" | null;
type Case = { icon: string; title: string; steps: string[]; tab: Tab; hash?: string };

const CASES: Case[] = [
  { icon: "⏰", title: "มาสาย / ยังไม่มานั่งโต๊ะ", tab: "rounds",
    steps: ["แท็บ “จับคู่ / ลงผล” → กล่อง “ยังไม่มา รอบที่ …”", "มาแล้ว (ไม่เกิน 15 นาที) กด “มาแล้ว” → แข่งตามปกติ"] },
  { icon: "🚫", title: "ไม่มาเกิน 15 นาที", tab: "rounds",
    steps: ["กล่อง “ยังไม่มา” → กด “คู่ชนะบาย” ข้างชื่อคนที่ไม่มา", "คู่แข่งได้ 1 แต้ม · ไม่ต้องจับคู่ใหม่"] },
  { icon: "👥", title: "ไม่มาทั้งคู่", tab: "rounds",
    steps: ["กล่อง “ยังไม่มา” → กด “ไม่มาทั้งคู่”", "ทั้งสองคนได้ 0 แต้ม"] },
  { icon: "❓", title: "ไม่มาแล้วหายไป (ก่อนจับคู่รอบถัดไป)", tab: "rounds",
    steps: ["กล่อง “ไม่มาแข่งรอบที่ …” ขึ้นก่อนจับคู่รอบถัดไป", "มาแล้ว กด “มาแข่งรอบ …” · ไม่มาแน่ กด “ตัดชื่อ”"] },
  { icon: "🏃", title: "ขอถอนตัว / ขอกลับก่อน", tab: "pools",
    steps: ["แท็บ “รายชื่อ / สาย” → ปุ่ม ✏️ ข้างชื่อ → “ถอนตัว”", "แต้มที่ได้แล้วยังอยู่ · ไม่ถูกจับคู่อีก", "ถ้าจับคู่รอบนั้นไปแล้ว กด “คู่ชนะบาย” ที่โต๊ะนั้นด้วย"] },
  { icon: "↔️", title: "สมัครผิดรุ่น", tab: "pools",
    steps: ["เปิดรุ่นที่สมัครผิด → แท็บ “รายชื่อ / สาย” → ✏️ ข้างชื่อ", "เลือกรุ่นที่ถูก → “ย้ายรุ่น” (ได้เฉพาะคนที่ยังไม่ได้แข่ง)", "จับคู่แล้วแต่ยังไม่มีผล: กด “ยกเลิกคู่รอบนี้” ก่อน"] },
  { icon: "↩️", title: "ถอนตัวผิดคน / ขอกลับมาแข่ง", tab: "pools",
    steps: ["แท็บ “รายชื่อ / สาย” → รายการ “ถอนตัวแล้ว” → “คืนชื่อ”", "ได้เข้าคู่ตั้งแต่รอบถัดไป"] },
  { icon: "✍️", title: "ลงผลผิด", tab: "rounds",
    steps: ["แท็บ “จับคู่ / ลงผล” → โต๊ะที่ผิด → “แก้ผล”", "แก้ได้เฉพาะรอบล่าสุด ก่อนจับคู่รอบถัดไป"] },
  { icon: "🔁", title: "จับคู่ผิด / อยากจับใหม่", tab: "rounds",
    steps: ["ยังไม่มีผลสักโต๊ะ: กด “ยกเลิกคู่รอบนี้” แล้วจับคู่ใหม่", "มีผลแล้ว: ยกเลิกไม่ได้ ใช้ “คู่ชนะบาย” / “แก้ผล” แทน"] },
  { icon: "⚫", title: "อยากสลับสีดำ–ขาว", tab: "rounds",
    steps: ["ก่อนกดประกาศคู่: ในร่างคู่ กดปุ่ม ⇄ ที่โต๊ะนั้น", "ประกาศแล้ว: ยกเลิกคู่รอบนี้ (ถ้ายังไม่มีผล) แล้วจับใหม่"] },
  { icon: "🔀", title: "แบ่งสาย / มีคนเพิ่มหลังแบ่งสาย", tab: "pools",
    steps: ["แท็บ “รายชื่อ / สาย” → จำนวนสาย → “สุ่มสาย” → “บันทึกสายนี้”", "ทำก่อนจับคู่รอบ 1 เท่านั้น (จับคู่แล้วสายถูกล็อก)"] },
  { icon: "🔢", title: "แข่งครบแล้ว / เปลี่ยนจำนวนรอบ", tab: "rounds",
    steps: ["แท็บ “จับคู่ / ลงผล” → “ตั้งจำนวนรอบ” → เลือกจำนวน → บันทึก", "ห้ามกด “จับคู่รอบถัดไป” ถ้าแข่งครบแล้ว"] },
  { icon: "🖨", title: "สรุปผล / วอลลิส / พิมพ์", tab: "standings",
    steps: ["แท็บ “คะแนน” → ตาราง หรือ การ์ดรูป", "แตะตาราง = ดูเต็มจอ · PNG / PDF · “พิมพ์ / ฉายจอ” = A4 แผ่นเดียว"] },
  { icon: "⏱", title: "เวลาแข่งเปลี่ยน", tab: null, hash: "event-divisions",
    steps: ["โต๊ะกรรมการ · ทุกรุ่น → “⏱ ตั้งเวลาแข่งขันทุกรุ่น”", "แก้เวลาเริ่ม–จบ / พัก / มอบรางวัล → “บันทึกเวลา”"] },
  { icon: "🔑", title: "กรรมการเข้าระบบไม่ได้", tab: null,
    steps: ["หน้า /login พิมพ์ชื่อ-นามสกุล หรือรหัส GO · รหัสผ่าน 123456789", "เข้าแล้ว: บัญชี → “งานที่เป็นกรรมการ”", "ยังเข้าไม่ได้: ตรวจรายชื่อที่ “จัดการกรรมการ”"] },
];

export default function HelpDesk({ eventId }: { eventId: string }) {
  const day = useEventDay();
  const [open, setOpen] = useState<number | null>(null);
  const divisions = [...(day?.rows ?? [])].sort((a, b) => divisionSortValue(a.name) - divisionSortValue(b.name));
  const c = open === null ? null : CASES[open];
  const detail = useRef<HTMLDivElement>(null);
  // on a phone the steps open below 15 buttons: bring them into view
  useEffect(() => { if (open !== null) detail.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [open]);

  return (
    <section id="help-desk" aria-label="แก้ปัญหาหน้างาน" className="space-y-3 rounded-2xl border-[3px] border-[#c62828] bg-[var(--gt-surface)] p-3 shadow-sm">
      <h2 className="text-lg font-bold text-[#b71c1c]">🆘 แก้ปัญหาหน้างาน <span className="text-sm font-normal text-[var(--gt-muted)]">แตะเรื่องที่เกิด</span></h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {CASES.map((x, i) => (
          <button key={x.title} type="button" aria-pressed={open === i} onClick={() => setOpen(open === i ? null : i)}
            className={`flex min-h-14 items-center gap-2 rounded-xl border-2 px-2 py-1.5 text-left text-sm font-semibold leading-snug ${open === i ? "border-[#c62828] bg-[#fdecec]" : "border-[var(--gt-line)] bg-white"}`}>
            <span aria-hidden="true" className="text-xl">{x.icon}</span><span>{x.title}</span>
          </button>
        ))}
      </div>
      {c && (
        <div ref={detail} role="region" aria-label={c.title} className="space-y-3 rounded-xl border-2 border-[#c62828] bg-[#fff7f7] p-3">
          <p className="text-base font-bold">{c.icon} {c.title}</p>
          <ol className="list-decimal space-y-1 pl-5 text-sm">{c.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          {c.tab ? (
            <div>
              <p className="mb-1.5 text-sm font-semibold">เลือกรุ่น → ไปที่ปุ่มนั้นเลย</p>
              <div className="flex flex-wrap gap-2">
                {divisions.map((d) => (
                  <Link key={d.id} href={`/organizer/${eventId}/${d.id}?tab=${c.tab}`}
                    className="inline-flex min-h-11 items-center rounded-xl bg-[#0b5bd3] px-3 text-sm font-bold text-white">{divisionLabel(d.name)} ›</Link>
                ))}
              </div>
            </div>
          ) : c.hash ? (
            <a href={`#${c.hash}`} onClick={() => setOpen(null)} className="inline-flex min-h-11 items-center rounded-xl bg-[#0b5bd3] px-4 text-sm font-bold text-white">ไปที่โต๊ะกรรมการ ›</a>
          ) : (
            <Link href={`/organizer/${eventId}/referees`} className="inline-flex min-h-11 items-center rounded-xl bg-[#0b5bd3] px-4 text-sm font-bold text-white">ไปหน้าจัดการกรรมการ ›</Link>
          )}
        </div>
      )}
    </section>
  );
}
