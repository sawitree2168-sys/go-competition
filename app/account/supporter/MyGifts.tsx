"use client";
/* eslint-disable @next/next/no-img-element -- private signed images */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import MySupporterCard from "@/components/supporters/MySupporterCard";
import NeedOwnPassword from "@/components/supporters/NeedOwnPassword";
import { checkSlip, useMySupporter, type Gift } from "@/components/supporters/my-supporter";
import { thb } from "@/lib/supporters.mjs";

const STATUS = { pending: "รอตรวจสอบ", confirmed: "ยืนยันแล้ว", rejected: "ไม่ผ่าน" };

/** The signed-in person's own gifts and slips. Nobody else can open this data (enforced in the database). */
export default function MyGifts() {
  const { state, load } = useMySupporter();
  const checked = useRef(false);
  // Slips still waiting (the bank had not confirmed them yet) are checked once more when the page is opened.
  useEffect(() => {
    if (checked.current || typeof state !== "object" || state.locked) return;
    checked.current = true;
    const waiting = state.gifts.filter((g) => g.status === "pending");
    if (!waiting.length) return;
    void Promise.all(waiting.map((g) => checkSlip(g.id))).then((r) => { if (r.some((x) => x.status !== "pending")) void load(); });
  }, [state, load]);
  return <>
    <header className="su-hero"><h1>การสนับสนุนของฉัน</h1><p>เห็นได้เฉพาะคุณ และแอดมินที่ตรวจเงินเข้า</p></header>
    <div className="su-body">
      <Link href="/account" className="font-semibold underline">← บัญชีของฉัน</Link>
      {state === "loading" ? <p role="status">กำลังโหลด…</p>
        : state === "out" ? <div className="su-step"><p>เข้าสู่ระบบก่อน เพื่อดูสลิปที่เคยส่ง</p><Link href="/login?next=/account/supporter" className="su-btn">เข้าสู่ระบบ</Link></div>
        : state === "error" ? <p role="alert" className="su-msg bad">โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่</p>
        : state.locked ? <NeedOwnPassword />
        : <><MySupporterCard open={state.open} />
          <section><h2>สลิปที่เคยส่ง</h2>{state.gifts.length ? <ul className="su-hist">{state.gifts.map((g) => <Row key={g.id} g={g} />)}</ul> : <p className="mt-2">ยังไม่มีรายการ</p>}</section></>}
    </div>
  </>;
}

function Row({ g }: { g: Gift }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const toggle = async () => {
    if (url) { setUrl(""); return; }
    const { data } = await staffDb()!.storage.from("gt-payment-slips").createSignedUrl(g.slip_path, 300);
    setError(!data?.signedUrl); setUrl(data?.signedUrl ?? "");
  };
  return <li>
    <span>{new Date(g.created_at).toLocaleDateString("th-TH", { dateStyle: "medium", timeZone: "Asia/Bangkok" })}<br /><b>{thb(g.amount)} บาท</b></span>
    <span style={{ textAlign: "right" }}>{STATUS[g.status]}<br /><button type="button" className="min-h-11 font-semibold underline" aria-expanded={!!url} onClick={() => void toggle()}>{url ? "ซ่อนสลิป" : "ดูสลิป"}</button></span>
    {g.note && <span style={{ width: "100%" }}>{g.note}</span>}
    {error && <span role="alert" style={{ width: "100%" }}>เปิดสลิปไม่ได้ กรุณาลองใหม่</span>}
    {url && <img src={url} alt={`สลิป ${thb(g.amount)} บาท`} className="su-slip" />}
  </li>;
}
