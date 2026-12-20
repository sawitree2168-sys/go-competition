"use client";

import { useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { authErrorMessage } from "@/lib/auth-routing.mjs";

/** "ส่งอีเมลยืนยันอีกครั้ง" สำหรับคนที่สมัครแล้วแต่ยังไม่ได้กดลิงก์ในอีเมล */
export default function ResendConfirm({ email }: { email: string }) {
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");
  const send = async () => {
    setState("busy"); setError("");
    const { error: e } = await staffDb()!.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/login/continue` } });
    if (e) { setState(""); setError(authErrorMessage(e.message)); return; }
    setState("sent");
  };
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => void send()} disabled={state !== ""} className="gt-outline-btn min-h-12 w-full font-semibold disabled:opacity-60">
        {state === "busy" ? "กำลังส่ง…" : state === "sent" ? "✓ ส่งแล้ว เปิดอีเมลฉบับล่าสุด" : "ส่งอีเมลยืนยันอีกครั้ง"}</button>
      {state === "sent" && <p role="status" className="text-sm">ส่งไปที่ <b className="break-all">{email}</b> · ถ้าไม่เจอ ดูในกล่อง Junk / Spam แล้วกดลิงก์ในอีเมล</p>}
      {error && <p role="alert" className="text-sm text-[var(--gt-bad,#a1251b)]">{error}</p>}
    </div>
  );
}
