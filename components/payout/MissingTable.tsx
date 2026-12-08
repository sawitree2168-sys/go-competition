"use client";

// ตารางสถานะ "โอนเงิน × เอกสาร" 4 กลุ่ม + บันทึกเป็น PNG / PDF (ส่งในกลุ่มไลน์ได้)
// มีแค่ชื่อ รุ่น จำนวนเงิน และสิ่งที่ขาด — ไม่มีเลขบัญชี เบอร์ ที่อยู่
import { useRef, useState } from "react";
import { capture } from "@/app/institution/_ui/ShareSave";
import { saveFile } from "@/lib/save-file";
import { thaiDate, type PayoutItem } from "@/components/payout/bits";
import { payoutMissing, shortDivision } from "@/lib/payout-missing.mjs";
import { formatBaht } from "@/lib/payout-docs.mjs";

export type StatusGroup = "paid_ok" | "paid_missing" | "unpaid_missing" | "ok_unpaid";
export const STATUS_GROUPS: { key: StatusGroup; label: string; icon: string; tone: string }[] = [
  { key: "paid_ok", label: "โอนแล้ว · เอกสารครบ", icon: "✅", tone: "#17643a" },
  { key: "paid_missing", label: "โอนแล้ว · เอกสารไม่ครบ", icon: "⚠️", tone: "#a1251b" },
  { key: "unpaid_missing", label: "ยังไม่โอน · เอกสารไม่ครบ", icon: "📄", tone: "#a1251b" },
  { key: "ok_unpaid", label: "เอกสารครบ · ยังไม่โอน", icon: "💸", tone: "#7a540c" },
];
export const statusGroupOf = (it: PayoutItem): StatusGroup => {
  const ok = payoutMissing(it).length === 0, paid = it.pay_status === "paid";
  return paid ? (ok ? "paid_ok" : "paid_missing") : (ok ? "ok_unpaid" : "unpaid_missing");
};

const KIND_SHORT: Record<string, string> = { prize: "นักกีฬา", referee: "กรรมการ", staff: "สต๊าฟ" };
const KIND_ORDER: Record<string, number> = { prize: 0, referee: 1, staff: 2 };
const COLS = [["account", "บัญชีรับเงิน"], ["id_copy", "สำเนาบัตร"], ["receipt", "ใบรับเงิน (ลงนาม)"]] as const;
const sortRows = (list: PayoutItem[]) => [...list].sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9)
  || shortDivision(a.detail).localeCompare(shortDivision(b.detail), "th") || (a.id_name || a.recipient_label).localeCompare(b.id_name || b.recipient_label, "th"));
const safe = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 120);

function Mark({ miss }: { miss: boolean }) {
  return miss
    ? <span className="inline-flex min-w-[54px] items-center justify-center rounded-full border-2 border-[#e6a3a3] bg-[#fff1f1] px-2 py-0.5 text-[13px] font-bold text-[#a1251b]">✗ ขาด</span>
    : <span className="inline-flex min-w-[54px] items-center justify-center rounded-full border-2 border-[#7cc49a] bg-[#eefaf2] px-2 py-0.5 text-[13px] font-bold text-[#17643a]">✓</span>;
}

function GroupTable({ g, rows }: { g: (typeof STATUS_GROUPS)[number]; rows: PayoutItem[] }) {
  const sum = rows.reduce((n, i) => n + Number(i.amount), 0);
  return (
    <section className="space-y-1.5">
      <h4 className="flex flex-wrap items-baseline gap-x-3 border-l-[6px] pl-2 text-lg font-bold" style={{ borderColor: g.tone, color: g.tone }}>
        <span>{g.icon} {g.label}</span><span className="text-sm font-semibold text-[#47607f]">{rows.length} คน · {formatBaht(sum)} บาท</span>
      </h4>
      {rows.length === 0 ? <p className="rounded-lg bg-[#f5f8fd] p-3 text-center text-sm text-[#47607f]">— ไม่มีรายชื่อในกลุ่มนี้ —</p> : (
        <table className="w-full border-collapse text-[14px]">
          <thead>
            <tr className="bg-[#0b3f86] text-white">
              <th className="border border-[#0b3f86] px-2 py-1.5 text-center">#</th>
              <th className="border border-[#0b3f86] px-2 py-1.5 text-left">ชื่อ–นามสกุล</th>
              <th className="border border-[#0b3f86] px-2 py-1.5 text-left">ประเภท / รุ่น</th>
              <th className="border border-[#0b3f86] px-2 py-1.5 text-right">จำนวนเงิน</th>
              {COLS.map(([k, l]) => <th key={k} className="border border-[#0b3f86] px-2 py-1.5 text-center">{l}</th>)}
              <th className="border border-[#0b3f86] px-2 py-1.5 text-center">โอนเงิน</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((it, n) => {
              const m = payoutMissing(it);
              return (
                <tr key={it.id} className={n % 2 ? "bg-[#f5f8fd]" : "bg-white"} style={{ breakInside: "avoid" }}>
                  <td className="border border-[#c9d4e5] px-2 py-1.5 text-center tabular-nums">{n + 1}</td>
                  <td className="border border-[#c9d4e5] px-2 py-1.5 font-semibold">{it.id_name || it.recipient_label}{it.go_id && <span className="block text-[12px] font-normal text-[#47607f]">{it.go_id}</span>}</td>
                  <td className="border border-[#c9d4e5] px-2 py-1.5">{KIND_SHORT[it.kind] ?? it.kind}{it.kind === "prize" ? ` · ${shortDivision(it.detail)}` : it.detail ? ` · ${it.detail}` : ""}</td>
                  <td className="border border-[#c9d4e5] px-2 py-1.5 text-right tabular-nums">{formatBaht(it.amount)}</td>
                  {COLS.map(([k]) => <td key={k} className="border border-[#c9d4e5] px-2 py-1.5 text-center"><Mark miss={m.includes(k)} /></td>)}
                  <td className="border border-[#c9d4e5] px-2 py-1.5 text-center text-[13px] font-semibold">{it.pay_status === "paid"
                    ? <span className="text-[#17643a]">💸 โอนแล้ว{it.paid_on ? <span className="block font-normal">{thaiDate(it.paid_on)}</span> : null}</span>
                    : <span className="text-[#7a540c]">รอโอน</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** แบ่งรูปยาวเป็นหน้า A4 แนวนอน (ตัดตรงช่องว่างระหว่างแถวเมื่อทำได้) */
async function savePdf(el: HTMLElement, name: string) {
  const { toCanvas } = await import("html-to-image");
  await document.fonts.ready;
  const width = Math.max(el.clientWidth, el.scrollWidth), height = el.scrollHeight;
  const canvas = await toCanvas(el, { width, height, backgroundColor: "#ffffff", pixelRatio: Math.min(2, 12000 / Math.max(width, height)),
    style: { width: `${width}px`, maxWidth: "none", height: `${height}px`, maxHeight: "none", overflow: "visible" },
    filter: (node) => !(node instanceof HTMLElement && node.dataset.exportIgnore === "true") });
  const scale = canvas.height / height;
  // where rows end (CSS px from the top) — page breaks prefer these lines
  const top = el.getBoundingClientRect().top;
  const cuts = Array.from(el.querySelectorAll("tr, section, [data-break]")).map((r) => (r.getBoundingClientRect().bottom - top) * scale).sort((a, b) => a - b);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
  const pw = 297, ph = 210, margin = 8, iw = pw - margin * 2, ih = ph - margin * 2;
  const pagePx = Math.floor(canvas.width * ih / iw);
  let y = 0, page = 0;
  while (y < canvas.height - 2) {
    let end = Math.min(canvas.height, y + pagePx);
    if (end < canvas.height) { const c = cuts.filter((v) => v > y + pagePx * 0.5 && v <= end).pop(); if (c) end = Math.round(c); }
    const slice = document.createElement("canvas"); slice.width = canvas.width; slice.height = end - y;
    slice.getContext("2d")!.drawImage(canvas, 0, y, canvas.width, end - y, 0, 0, canvas.width, end - y);
    if (page++) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, iw, (end - y) * iw / canvas.width, undefined, "FAST");
    pdf.setFontSize(8); pdf.setTextColor(120); pdf.text(`${page}`, pw - margin, ph - 3, { align: "right" });
    y = end;
  }
  saveFile(pdf.output("blob"), `${safe(name)}.pdf`);
}

export default function MissingTable({ items, title, initial = "all", onClose }: { items: PayoutItem[]; title: string; initial?: StatusGroup | "all"; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<StatusGroup | "all">(initial);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const live = items.filter((i) => !i.cancelled_at);
  const by = (k: StatusGroup) => sortRows(live.filter((i) => statusGroupOf(i) === k));
  const groups = STATUS_GROUPS.filter((g) => pick === "all" || g.key === pick);
  const when = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const name = `${pick === "all" ? "สถานะเอกสารและการโอน" : STATUS_GROUPS.find((g) => g.key === pick)!.label} ${title}`;

  const save = async (kind: "png" | "pdf") => {
    if (!ref.current || busy) return;
    setBusy(kind); setNote("");
    try {
      if (kind === "png") saveFile(await capture(ref.current), `${safe(name)}.png`);
      else await savePdf(ref.current, name);
      setNote(`บันทึก ${kind.toUpperCase()} แล้ว ✓`);
    } catch { setNote("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy("");
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="group" aria-label="เลือกกลุ่ม">
        {[{ key: "all" as const, label: "ทั้ง 4 กลุ่ม", icon: "📊" }, ...STATUS_GROUPS].map((g) => (
          <button key={g.key} type="button" aria-pressed={pick === g.key} onClick={() => setPick(g.key)}
            className={`flex min-h-12 flex-col items-start justify-center rounded-xl border-2 px-3 py-1 text-left text-sm ${pick === g.key ? "border-[#0b3f86] bg-[#0b3f86] text-white" : "border-[var(--gt-line)] bg-white hover:border-[#0b3f86]"}`}>
            <span className="font-semibold">{g.icon} {g.label}</span>
            <span className="text-lg font-bold tabular-nums">{g.key === "all" ? live.length : by(g.key).length} คน</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!!busy} onClick={() => void save("png")} className="min-h-12 rounded-xl bg-[#0b3f86] px-4 font-bold text-white disabled:opacity-50">{busy === "png" ? "กำลังสร้างรูป…" : "🖼 บันทึก PNG"}</button>
        <button type="button" disabled={!!busy} onClick={() => void save("pdf")} className="min-h-12 rounded-xl bg-[#a1251b] px-4 font-bold text-white disabled:opacity-50">{busy === "pdf" ? "กำลังสร้าง PDF…" : "📄 บันทึก PDF"}</button>
        <button type="button" onClick={onClose} className="gt-outline-btn min-h-12 px-4">ปิดตาราง</button>
        {note && <span role="status" className="self-center text-sm font-semibold text-[#17643a]">{note}</span>}
      </div>
      <div className="overflow-x-auto rounded-2xl border-2 border-[var(--gt-gold)]">
        <div ref={ref} className="min-w-[760px] space-y-4 bg-white p-4 font-['Prompt',sans-serif] text-[#0b2a5c]">
          <div className="border-b-4 border-[#d4a634] pb-2" data-break>
            <p className="text-[13px] font-bold tracking-wide text-[#a0781a]">GO TOURNAMENT · เอกสารการรับเงิน</p>
            <h3 className="text-xl font-bold">{pick === "all" ? "สถานะเอกสารและการโอนเงิน" : STATUS_GROUPS.find((g) => g.key === pick)!.label} · {title}</h3>
            <p className="text-sm text-[#47607f]">{STATUS_GROUPS.map((g) => `${g.label} ${by(g.key).length}`).join(" · ")} · ข้อมูล ณ {when}</p>
          </div>
          {groups.map((g) => <GroupTable key={g.key} g={g} rows={by(g.key)} />)}
          <p className="text-[13px] text-[#47607f]" data-break>“เอกสารครบ” = บัญชีรับเงิน สำเนาบัตร และใบรับเงินที่ลงนาม ส่งครบแล้ว (“รอตรวจ” ถือว่าส่งแล้ว) · ส่งเอกสารได้ที่ go-competition.vercel.app → เข้าสู่ระบบ → บัญชีของฉัน → เอกสารการรับเงิน</p>
        </div>
      </div>
    </div>
  );
}
