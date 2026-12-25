"use client";
/* eslint-disable @next/next/no-img-element -- small local badge files */
import Link from "next/link";
import { useState } from "react";
import { saveSupporterCertificate } from "./certificate";
import { badgeSrc, glowFor, progressFor, thb } from "@/lib/supporters.mjs";
import { useMySupporter } from "./my-supporter";

export default function MySupporterCard({ open }: { open: boolean }) {
  const { state } = useMySupporter();
  const mine = typeof state === "object" && !state.locked ? state : null;
  const p = progressFor(mine?.total ?? 0);
  const [cert, setCert] = useState<"" | "busy" | "error">("");
  const save = async () => {
    if (!mine || !p.level) return;
    setCert("busy");
    try { await saveSupporterCertificate(mine.display_name, p.level.n); setCert(""); } catch { setCert("error"); }
  };
  return <section className="su-mine" style={{ boxShadow: glowFor(p.level?.n ?? 3, 0.8) }}>
    {mine && <>
      <div className="su-row">
        {p.level && <img src={badgeSrc(p.level.n)} alt="" />}
        <div><h2>{p.level ? `ระดับของฉัน LV.${p.level.n}` : "ยังไม่มีระดับ"}</h2><p>{p.next ? `อีก ${thb(p.left)} บาท ถึง LV.${p.next.n} ${p.next.name}` : "ถึงระดับสูงสุดแล้ว ขอบคุณมากค่ะ"}</p></div>
      </div>
      <div className="su-bar" role="img" aria-label={`สะสม ${thb(mine.total)} XP`}><i style={{ width: `${p.percent}%` }} /></div>
      <div style={{ display: "flex", justifyContent: "space-between" }}><span>Supporter XP</span><b>{thb(mine.total)}{p.next ? ` / ${thb(p.next.min)}` : ""}</b></div>
    </>}
    {mine && p.level && p.level.n >= 3 && <button type="button" className="su-btn line" disabled={cert === "busy"} onClick={() => void save()}>{cert === "busy" ? "กำลังสร้าง…" : "ดาวน์โหลดเกียรติบัตรขอบคุณ"}</button>}
    {cert === "error" && <p role="alert">สร้างเกียรติบัตรไม่สำเร็จ กรุณาลองใหม่</p>}
    {!mine && <h2>ร่วมเป็นผู้สนับสนุน</h2>}
    {open ? <Link href="/supporters/give" className="su-btn">{p.level ? "อัปเลเวล" : "ร่วมสนับสนุน"}</Link> : <p>ยังไม่เปิดรับการสนับสนุน เร็ว ๆ นี้</p>}
  </section>;
}
