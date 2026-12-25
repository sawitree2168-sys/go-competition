"use client";
/* eslint-disable @next/next/no-img-element -- small local badge files */
import { useState } from "react";
import { SUPPORTER_LEVELS, badgeSrc, glowFor, thb } from "@/lib/supporters.mjs";

/** Eight badges with light that grows with the level; tap one to see it large. */
export default function SupporterLevels() {
  const [n, setN] = useState(8);
  const cur = SUPPORTER_LEVELS[n - 1];
  const rays = n > 5 ? `repeating-conic-gradient(from 0deg at 50% 50%, ${cur.color}40 0deg 9deg, transparent 9deg 22.5deg), ` : "";
  return <>
    <header className="su-hero">
      <h1>ระดับผู้สนับสนุนเว็บไซต์</h1>
      <p>ทุกการสนับสนุน คืออีกหนึ่งก้าวของวงการหมากล้อมไทย</p>
      <div className="su-frame" style={{ borderColor: cur.color, boxShadow: glowFor(n, 1.3) }}>
        <div className="su-light" aria-hidden="true" style={{ background: `${rays}radial-gradient(circle, ${cur.color}${n > 6 ? "bb" : n > 3 ? "99" : "5c"} 0%, transparent 70%)` }} />
        <img src={badgeSrc(n)} alt={`ตรา LV.${n} ${cur.name}`} width={240} height={240} />
      </div>
      <strong>{cur.th}</strong>
      <p className="su-min">ยอดสะสม {thb(cur.min)} บาทขึ้นไป</p>
      <p>{cur.perk}</p>
    </header>
    <section className="su-dark">
      <h2>แตะตราเพื่อดูแต่ละระดับ</h2>
      <div className="su-levels">
        {SUPPORTER_LEVELS.map((l) => <button key={l.n} type="button" aria-pressed={l.n === n} aria-label={`LV.${l.n} ${l.name} ${thb(l.min)} บาท`} onClick={() => setN(l.n)} style={{ borderColor: l.color, boxShadow: glowFor(l.n, 0.5) }}>
          <img src={badgeSrc(l.n)} alt="" /><b>LV.{l.n}</b><span>{thb(l.min)} ฿</span>
        </button>)}
      </div>
      <p className="su-small">สิทธิ์ของแต่ละระดับอาจปรับเปลี่ยนตามความเหมาะสม</p>
    </section>
  </>;
}
