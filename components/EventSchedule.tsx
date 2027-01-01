"use client";

import { useRef } from "react";
import ShareSave from "@/app/institution/_ui/ShareSave";
import NewsShare from "@/components/NewsShare";
import { thaiDate } from "@/lib/division-display";
import type { EventInfo } from "@/app/tournaments/[id]/_ui/data";

/** กำหนดการ (gt_tournaments.schedule_items): บันทึกเป็นรูป หรือแชร์ไป LINE / Facebook ได้ */
export default function EventSchedule({ event }: { event: Pick<EventInfo, "title" | "event_date" | "venue" | "schedule_items"> }) {
  const sheet = useRef<HTMLDivElement>(null);
  const items = event.schedule_items ?? [];
  return (
    <section id="schedule" aria-label="กำหนดการแข่งขัน" className="scroll-mt-4 overflow-hidden rounded-2xl border-2 border-[#0a3b86] bg-white text-[#0b1f45]">
      <div ref={sheet} className="bg-white">
        <header className="bg-[#0a2f6e] px-4 py-4 text-center text-white">
          <h2 className="text-2xl font-bold text-[#ffe09a]">กำหนดการแข่งขัน</h2>
          <p className="mt-1 text-lg font-bold leading-snug">{event.title}</p>
          <p className="mt-1">{thaiDate(event.event_date) ?? "รอประกาศวันแข่งขัน"}{event.venue && <span className="block">{event.venue}</span>}</p>
        </header>
        {items.length ? (
          <ul className="divide-y-2 divide-[#d5e2f6]">
            {items.map((s) => (
              <li key={s.title} className="grid gap-x-4 gap-y-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                <div><p className="text-xl font-bold">{s.title}</p>{s.rounds && <p className="text-[#4c6283]">{s.rounds}</p>}</div>
                <p className="rounded-xl bg-[#eaf2ff] px-4 py-2 sm:min-w-44"><span className="block text-sm text-[#4c6283]">เวลาแข่ง</span><b className="whitespace-nowrap text-xl text-[#0b4fb3]">{s.time}</b></p>
                {s.award && <p className="rounded-xl bg-[#fff3cd] px-4 py-2 sm:min-w-44"><span className="block text-sm text-[#6b5312]">มอบรางวัล</span><b className="whitespace-nowrap text-xl">{s.award}</b></p>}
              </li>
            ))}
          </ul>
        ) : <p className="p-6 text-center text-[#4c6283]">รอผู้จัดประกาศตารางเวลาแข่งขันและมอบรางวัล</p>}
        {items.length > 0 && <p className="border-t-2 border-[#d5a42c] px-4 py-2 text-center text-sm text-[#4c6283]">go-competition.vercel.app</p>}
      </div>
      {items.length > 0 && (
        <div className="space-y-2 bg-[#f4f8ff] p-4">
          <ShareSave target={sheet} filename={`กำหนดการ ${event.title}`} text={`กำหนดการ ${event.title}`} shareLabel="แชร์รูปกำหนดการ" />
          <NewsShare title={`กำหนดการ ${event.title}`} hash="#schedule" bare />
        </div>
      )}
    </section>
  );
}
