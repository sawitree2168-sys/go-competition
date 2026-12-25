"use client";
/* eslint-disable @next/next/no-img-element -- private signed QR image and local badges */
import Link from "next/link";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import NeedOwnPassword from "@/components/supporters/NeedOwnPassword";
import { checkSlip, useMySupporter, type Mine } from "@/components/supporters/my-supporter";
import { badgeSrc, glowFor, levelFor, thb } from "@/lib/supporters.mjs";

const BUCKET = "gt-payment-slips";
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export default function GiveForm() {
  const { state, load } = useMySupporter();
  return <>
    <header className="su-hero"><h1>ร่วมสนับสนุน</h1></header>
    <div className="su-body">
      <Link href="/supporters" className="font-semibold underline">← กลับหน้าระดับผู้สนับสนุน</Link>
      {state === "loading" ? <p role="status">กำลังโหลด…</p>
        : state === "out" ? <div className="su-step"><p>เข้าสู่ระบบก่อน เพื่อให้ XP และตราขึ้นในชื่อของคุณ</p><Link href="/login?next=/supporters/give" className="su-btn">เข้าสู่ระบบ</Link></div>
        : state === "error" ? <p role="alert" className="su-msg">ระบบนี้ยังไม่เปิดใช้งาน</p>
        : state.open && state.locked ? <NeedOwnPassword />
        : <>{state.open ? <Form mine={state} reload={load} /> : <p className="su-msg">ยังไม่เปิดรับการสนับสนุน เร็ว ๆ นี้</p>}
          {state.gifts.length > 0 && <Link href="/account/supporter" className="gt-outline-btn flex min-h-12 items-center justify-center font-semibold">ดูสลิปที่เคยส่ง ({state.gifts.length})</Link>}
        </>}
    </div>
  </>;
}

function Form({ mine, reload }: { mine: Mine; reload: () => Promise<void> }) {
  const [amount, setAmount] = useState("300");
  const [name, setName] = useState(mine.display_name);
  const [anonymous, setAnonymous] = useState(mine.anonymous);
  const [adult, setAdult] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const value = Number(amount) || 0;
  const total = mine.total + value;
  const level = levelFor(total);

  useEffect(() => {
    let live = true;
    if (mine.qr_path) staffDb()?.storage.from(BUCKET).createSignedUrl(mine.qr_path, 3600).then(({ data }) => { if (live) setQr(data?.signedUrl ?? ""); });
    return () => { live = false; };
  }, [mine.qr_path]);

  async function send() {
    if (value < 1 || value > 1000000) return setMsg({ text: "กรุณาใส่จำนวนเงิน", bad: true });
    if (!file) return setMsg({ text: "กรุณาแนบรูปสลิป", bad: true });
    if (!TYPES[file.type] || file.size > 4e6) return setMsg({ text: "สลิปต้องเป็นรูป JPG, PNG หรือ WEBP ไม่เกิน 4 MB", bad: true });
    if (!anonymous && !name.trim()) return setMsg({ text: "กรุณาใส่ชื่อที่จะแสดง", bad: true });
    if (!adult) return setMsg({ text: "กรุณาติ๊กยืนยันว่าผู้โอนเป็นผู้ใหญ่หรือผู้ปกครอง", bad: true });
    setBusy(true); setMsg(null);
    try {
      const db = staffDb()!;
      const uid = (await db.auth.getSession()).data.session?.user.id;
      if (!uid) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      const path = `supporter/${uid}/${crypto.randomUUID()}.${TYPES[file.type]}`;
      const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw new Error("อัปโหลดสลิปไม่สำเร็จ กรุณาลองใหม่");
      const r = await db.rpc("gt_supporter_send_v1", { p_amount: value, p_slip: path, p_hash: hash, p_name: name.trim() || "ผู้สนับสนุน", p_anonymous: anonymous });
      if (r.error) throw new Error(r.error.message);
      setFile(null); setInputKey((k) => k + 1);
      setMsg({ text: "ได้รับสลิปแล้ว กำลังตรวจ…" });
      const check = await checkSlip((r.data as { id: string }).id);
      setMsg(check.status === "confirmed" ? { text: "ขอบคุณมากค่ะ ได้รับเงินแล้ว XP และตราของคุณเพิ่มแล้ว" }
        : check.status === "rejected" ? { text: check.note || "สลิปไม่ผ่านการตรวจ กรุณาส่งใหม่", bad: true }
        : { text: "ขอบคุณค่ะ ได้รับสลิปแล้ว เมื่อตรวจว่าเงินเข้า XP และตราจะขึ้นเอง" });
      await reload();
    } catch (e) { setMsg({ text: e instanceof Error ? e.message : String(e), bad: true }); } finally { setBusy(false); }
  }

  return <>
    <section className="su-step"><h2>1. เลือกจำนวนเงิน</h2>
      <div className="su-amounts">{[100, 300, 500, 1000, 3000, 5000].map((v) => <button key={v} type="button" aria-pressed={value === v} onClick={() => setAmount(String(v))}>{thb(v)} ฿</button>)}</div>
      <label htmlFor="su-amount">หรือใส่จำนวนเอง (บาท)</label>
      <input id="su-amount" className="su-input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))} />
      <div className="su-row su-after" style={{ borderColor: level?.color ?? "#b9c6e2", boxShadow: level ? glowFor(level.n, 0.8) : "none" }}>
        {level && <img src={badgeSrc(level.n)} alt="" />}<div><b>{level ? `หลังยืนยัน: LV.${level.n} ${level.name}` : "เริ่มมีตราที่ 100 บาท"}</b><p>ยอดสะสม {thb(mine.total)} + {thb(value)} = {thb(total)} XP</p></div>
      </div>
    </section>
    <section className="su-step"><h2>2. สแกน QR แล้วโอน</h2>
      {qr ? <img src={qr} alt="QR สำหรับโอนเงินสนับสนุน" className="su-qr" /> : <p>กำลังโหลด QR…</p>}
      {mine.account_label && <p style={{ textAlign: "center" }}>ชื่อบัญชี: <b>{mine.account_label}</b></p>}
      <p style={{ textAlign: "center" }}>นักกีฬาที่เป็นเด็ก ให้ผู้ปกครองเป็นผู้โอน</p>
    </section>
    <section className="su-step"><h2>3. แนบสลิป</h2>
      <label htmlFor="su-slip">รูปสลิปเต็มใบ เห็น QR ชัด (คนนอกดูไม่ได้)</label>
      <input key={inputKey} id="su-slip" className="su-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <p style={{ fontSize: 14 }}>เราอาจส่งรูปสลิปให้บริการตรวจสลิป EasySlip เพื่อยืนยันว่าเงินเข้าจริง</p>
    </section>
    <section className="su-step"><h2>4. ชื่อที่จะแสดง</h2>
      <label className="su-check"><input type="radio" name="su-show" checked={!anonymous} onChange={() => setAnonymous(false)} />แสดงชื่อ</label>
      {!anonymous && <input aria-label="ชื่อที่จะแสดง" className="su-input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}
      <label className="su-check"><input type="radio" name="su-show" checked={anonymous} onChange={() => setAnonymous(true)} />ไม่ประสงค์ออกนาม (ตราจะไม่ขึ้นในโปรไฟล์)</label>
      <label className="su-check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />ผู้โอนเป็นผู้ใหญ่ หรือเป็นผู้ปกครองของนักกีฬา</label>
    </section>
    {msg && <p role={msg.bad ? "alert" : "status"} className={`su-msg${msg.bad ? " bad" : ""}`}>{msg.text}</p>}
    <button type="button" className="su-btn" disabled={busy} onClick={() => void send()}>{busy ? "กำลังส่ง…" : "ส่งให้ตรวจสอบ"}</button>
  </>;
}
