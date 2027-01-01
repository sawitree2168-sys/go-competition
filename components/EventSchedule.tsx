"use client";

import { useRef } from "react";
import ShareSave from "@/app/institution/_ui/ShareSave";
import NewsShare from "@/components/NewsShare";
import { thaiDate } from "@/lib/division-display";
import type { EventInfo } from "@/app/tournaments/[id]/_ui/data";

/** กำหนดการ (gt_tournaments.schedule_items): บันทึกเป็นรูป หรือแชร์ไป LINE / Facebook ได้ */
export default function EventSchedule({ event }: { event: Pick<EventInfo, "title" | "event_date" | "venue" | "schedule_items" | "rule_text"> }) {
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
          <ul className="divide-y-4 divide-[#0a3b86]">
            {items.map((s) => (
              <li key={s.title} className="px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h3 className="text-xl font-bold">{s.title}</h3>
                  {s.rounds && <span className="whitespace-nowrap rounded-full bg-[#ffe27a] px-3 py-0.5 font-bold">{s.rounds}</span>}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem] sm:items-center">
                  {s.slots?.length ? (
                    <dl className="overflow-hidden rounded-xl border-2 border-[#d5e2f6]">
                      {s.slots.map((t) => (
                        <div key={t.label + t.time} className={`flex items-center justify-between gap-3 px-3 py-1.5 ${t.rest ? "bg-[#fff3cd]" : "odd:bg-[#f4f8ff]"}`}>
                          <dt className={t.rest ? "font-bold" : ""}>{t.label}</dt><dd className="gt-num whitespace-nowrap font-bold text-[#0b3b86]">{t.time} น.</dd>
                        </div>
                      ))}
                    </dl>
                  ) : <p className="rounded-xl bg-[#eaf2ff] px-4 py-2"><span className="block text-sm text-[#4c6283]">เวลาแข่ง</span><b className="whitespace-nowrap text-xl text-[#0b4fb3]">{s.time}</b></p>}
                  {s.award && <p className="rounded-xl bg-[#a31515] px-4 py-2.5 text-center text-white"><span className="block text-sm">🏆 พิธีมอบรางวัล</span><b className="whitespace-nowrap text-2xl">{s.award}</b></p>}
                </div>
                {s.note && <p className="mt-2 rounded-xl bg-[#eef4ff] px-3 py-2 text-[15px]">{s.note}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="p-6 text-center text-[#4c6283]">รอผู้จัดประกาศตารางเวลาแข่งขันและมอบรางวัล</p>}
        {event.rule_text && (
          <div className="border-t-4 border-[#0a3b86] px-4 py-4">
            <h3 className="text-xl font-bold">โคมิและเวลาแข่งขัน</h3>
            <dl className="mt-2 overflow-hidden rounded-xl border-2 border-[#d5e2f6]">
              {event.rule_text.split("\n").filter((l) => l.trim()).map((l) => { const [k, ...v] = l.split(":"); return (
                <div key={l} className="flex items-center justify-between gap-3 px-3 py-1.5 odd:bg-[#f4f8ff]"><dt>{k.trim()}</dt><dd className="text-right font-bold text-[#0b3b86]">{v.join(":").trim()}</dd></div>
              ); })}
            </dl>
          </div>
        )}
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
