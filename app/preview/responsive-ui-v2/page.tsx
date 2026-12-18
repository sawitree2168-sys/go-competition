"use client";

import { useState } from "react";
import styles from "./review.module.css";

const eventId = "ce1382d9-1e1f-4697-8fe4-6a1a347d91eb";
const sizes = [{ label: "มือถือจอเล็ก", width: 360 }, { label: "มือถือ", width: 390 }, { label: "มือถือจอกว้าง", width: 430 }, { label: "แท็บเล็ต", width: 820 }, { label: "แท็บเล็ตแนวนอน", width: 1024 }, { label: "คอมพิวเตอร์", width: 1440 }];

/** Review the actual public page at a real CSS viewport, without a second report implementation. */
export default function ResponsiveReview() {
  const [width, setWidth] = useState(390);
  const [tab, setTab] = useState("pairings");
  const path = tab === "home" ? "/" : tab === "directory" ? "/tournaments" : `/tournaments/${eventId}/competition?tab=${tab}`;
  return <main className={styles.review}>
    <header><h1>GO TOURNAMENT · Responsive UI V2.0</h1><p>หน้าตรวจรับ · ใช้หน้าเว็บจริงภายในกรอบตามขนาดที่เลือก</p></header>
    <nav aria-label="ขนาดหน้าจอ">{sizes.map(size => <button key={size.width} aria-pressed={width === size.width} onClick={() => setWidth(size.width)}>{size.label} · {size.width}px</button>)}</nav>
    <nav aria-label="หน้าที่ตรวจ"><button aria-pressed={tab === "home"} onClick={() => setTab("home")}>หน้าแรก · ข่าวและผลย้อนหลัง</button><button aria-pressed={tab === "directory"} onClick={() => setTab("directory")}>รายการแข่งขัน</button><button aria-pressed={tab === "pairings"} onClick={() => setTab("pairings")}>จับคู่รายรอบ</button><button aria-pressed={tab === "standings"} onClick={() => setTab("standings")}>อันดับ Wallist</button><a href={path} target="_blank" rel="noopener noreferrer">เปิดหน้าจริง ↗</a><a href="/preview/results-pattern" target="_blank" rel="noopener noreferrer">ตรวจผลรายการอื่น ↗</a></nav>
    <p>หากเลือกจอใหญ่กว่าพื้นที่นี้ ให้เลื่อนแนวนอนเพื่อดูกรอบครบ ความกว้างหน้าแข่งขันภายในยังตรงตามขนาดที่เลือก</p>
    <div className={styles.stage}><iframe key={tab} title={`หน้าเว็บ ${width}px`} src={path} style={{width}} /></div>
  </main>;
}
