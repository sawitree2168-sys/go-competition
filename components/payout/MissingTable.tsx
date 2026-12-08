"use client";

// ตาราง "ใครยังส่งเอกสารไม่ครบ" + บันทึกเป็นรูป PNG (ส่งในกลุ่มไลน์ได้) — มีแค่ชื่อ รุ่น และสิ่งที่ขาด ไม่มีเลขบัญชี เบอร์ ที่อยู่
import { useRef, useState } from "react";
import { capture } from "@/app/institution/_ui/ShareSave";
import { saveFile } from "@/lib/save-file";
import type { PayoutItem } from "@/components/payout/bits";
import { payoutMissing, shortDivision } from "@/lib/payout-missing.mjs";

const KIND_SHORT: Record<string, string> = { prize: "นักกีฬา", referee: "กรรมการ", staff: "สต๊าฟ" };
const KIND_ORDER: Record<string, number> = { prize: 0, referee: 1, staff: 2 };
const COLS = [["account", "บัญชีรับเงิน"], ["id_copy", "สำเนาบัตร"], ["receipt", "ใบรับเงิน (ลงนาม)"]] as const;

function Mark({ miss }: { miss: boolean }) {
  return miss
    ? <span className="inline-flex min-w-[54px] items-center justify-center rounded-full border-2 border-[#e6a3a3] bg-[#fff1f1] px-2 py-0.5 text-[13px] font-bold text-[#a1251b]">✗ ขาด</span>
    : <span className="inline-flex min-w-[54px] items-center justify-center rounded-full border-2 border-[#7cc49a] bg-[#eefaf2] px-2 py-0.5 text-[13px] font-bold text-[#17643a]">✓</span>;
}

export default function MissingTable({ items, title, onClose }: { items: PayoutItem[]; title: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const rows = [...items].sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9)
    || shortDivision(a.detail).localeCompare(shortDivision(b.detail), "th") || (a.id_name || a.recipient_label).localeCompare(b.id_name || b.recipient_label, "th"));
  const when = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const count = (k: string) => rows.filter((i) => payoutMissing(i).includes(k)).length;

  const save = async () => {
    if (!ref.current || busy) return;
    setBusy(true); setNote("");
    try {
      saveFile(await capture(ref.current), `ยังส่งเอกสารไม่ครบ ${title}.png`.replace(/[<>:"/\\|?*]/g, "-"));
      setNote("บันทึกรูปแล้ว ✓ ส่งในกลุ่มไลน์ได้เลย");
    } catch { setNote("บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || rows.length === 0} onClick={() => void save()} className="min-h-12 rounded-xl bg-[#0b3f86] px-4 font-bold text-white disabled:opacity-50">{busy ? "กำลังสร้างรูป…" : "🖼 บันทึกตารางเป็นรูป PNG"}</button>
        <button type="button" onClick={onClose} className="gt-outline-btn min-h-12 px-4">ปิดตาราง</button>
        {note && <span role="status" className="self-center text-sm font-semibold text-[#17643a]">{note}</span>}
      </div>
      <div className="overflow-x-auto rounded-2xl border-2 border-[var(--gt-gold)]">
        <div ref={ref} className="min-w-[640px] bg-white p-4 font-['Prompt',sans-serif] text-[#0b2a5c]">
          <div className="mb-3 border-b-4 border-[#d4a634] pb-2">
            <p className="text-[13px] font-bold tracking-wide text-[#a0781a]">GO TOURNAMENT · เอกสารการรับเงิน</p>
            <h3 className="text-xl font-bold">รายชื่อที่ยังส่งเอกสารไม่ครบ · {title}</h3>
            <p className="text-sm text-[#47607f]">{rows.length} คน · ขาดบัญชี {count("account")} · ขาดสำเนาบัตร {count("id_copy")} · ขาดใบรับเงิน {count("receipt")} · ข้อมูล ณ {when}</p>
          </div>
          {rows.length === 0 ? <p className="py-6 text-center text-lg font-bold text-[#17643a]">✅ ทุกคนส่งเอกสารครบแล้ว</p> : (
            <table className="w-full border-collapse text-[14px]">
              <thead>
                <tr className="bg-[#0b3f86] text-white">
                  <th className="border border-[#0b3f86] px-2 py-1.5 text-center">#</th>
                  <th className="border border-[#0b3f86] px-2 py-1.5 text-left">ชื่อ–นามสกุล</th>
                  <th className="border border-[#0b3f86] px-2 py-1.5 text-left">ประเภท / รุ่น</th>
                  {COLS.map(([k, l]) => <th key={k} className="border border-[#0b3f86] px-2 py-1.5 text-center">{l}</th>)}
                  <th className="border border-[#0b3f86] px-2 py-1.5 text-center">โอนเงิน</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((it, n) => {
                  const m = payoutMissing(it);
                  return (
                    <tr key={it.id} className={n % 2 ? "bg-[#f5f8fd]" : "bg-white"}>
                      <td className="border border-[#c9d4e5] px-2 py-1.5 text-center tabular-nums">{n + 1}</td>
                      <td className="border border-[#c9d4e5] px-2 py-1.5 font-semibold">{it.id_name || it.recipient_label}{it.go_id && <span className="block text-[12px] font-normal text-[#47607f]">{it.go_id}</span>}</td>
                      <td className="border border-[#c9d4e5] px-2 py-1.5">{KIND_SHORT[it.kind] ?? it.kind}{it.kind === "prize" ? ` · ${shortDivision(it.detail)}` : it.detail ? ` · ${it.detail}` : ""}</td>
                      {COLS.map(([k]) => <td key={k} className="border border-[#c9d4e5] px-2 py-1.5 text-center"><Mark miss={m.includes(k)} /></td>)}
                      <td className="border border-[#c9d4e5] px-2 py-1.5 text-center text-[13px] font-semibold">{it.pay_status === "paid" ? <span className="text-[#17643a]">💸 โอนแล้ว</span> : <span className="text-[#7a540c]">รอโอน</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-[13px] text-[#47607f]">ส่งเอกสารได้ที่ go-competition.vercel.app → เข้าสู่ระบบ → บัญชีของฉัน → เอกสารการรับเงิน · “รอตรวจ” ถือว่าส่งแล้ว</p>
        </div>
      </div>
    </div>
  );
}
