"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
export type EventSection = "info" | "register" | "entrants" | "pairings" | "standings" | "prizes" | "announcements" | "photos";
export default function EventNavigation({ eventId, current, onSelect }: { eventId: string; current: EventSection; onSelect?: (section: "pairings" | "standings" | "announcements") => void }) {
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = menu.current, item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && item) nav.scrollTo({ left: Math.max(0, item.offsetLeft - nav.offsetLeft - 12), behavior: "smooth" });
  }, [current]);
  const base = `/tournaments/${eventId}`;
  const items: { id: EventSection; label: string; href: string }[] = [
    { id: "info", label: "ข้อมูลงาน", href: base },
    { id: "register", label: "สมัครแข่งขัน", href: `${base}/register` },
    { id: "entrants", label: "รายชื่อนักกีฬา", href: `${base}/entrants` },
    { id: "pairings", label: "จับคู่และผลรายรอบ", href: `${base}/competition?tab=pairings` },
    { id: "standings", label: "อันดับ", href: `${base}/competition?tab=standings` },
    { id: "prizes", label: "รางวัล", href: `${base}/prizes` },
    { id: "announcements", label: "ประกาศ", href: `${base}/competition?tab=announcements` },
    { id: "photos", label: "📸 รูปภาพ", href: `${base}/photos` },
  ];
  return <div className="gt-event-navigation">
    <div id="event-institution-return" />
    <nav ref={menu} aria-label="เมนูงานแข่งขัน"><ul>{items.map(item => <li key={item.id}>
      <Link href={item.href} aria-current={current === item.id ? "page" : undefined} onClick={event => {
        if (onSelect && (item.id === "pairings" || item.id === "standings" || item.id === "announcements") && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
          event.preventDefault(); onSelect(item.id);
        }
      }}>{item.label}</Link>
    </li>)}</ul></nav>
  </div>;
}
