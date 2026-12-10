/** Workflow (สถานะงาน) of result photos sent by parents. Shared by the submit page, account inbox and admin. */
export type PhotoReceipt = {
  id: string; status: string; files: number; created_at: string; updated_at: string; admin_note: string | null;
  reasons: string[]; event: string; divisions: string[]; imported_divisions: string[]; history_event_id: string | null;
};

export const STEPS = [
  { key: "pending", label: "ส่งแล้ว รอตรวจ" },
  { key: "processing", label: "กำลังทำวอลล์ลิสต์" },
  { key: "imported", label: "เข้าสถิติแล้ว" },
] as const;

export const STATUS_LABEL: Record<string, string> = {
  uploading: "ยังส่งภาพไม่ครบ",
  pending: "ส่งแล้ว • รอตรวจ",
  processing: "กำลังทำวอลล์ลิสต์",
  needs_resend: "ต้องส่งภาพใหม่",
  imported: "เข้าสถิติแล้ว ✓",
  draft: "กำลังตรวจ",
  approved: "อนุมัติแล้ว • กำลังตรวจการเข้าสถิติ",
  rejected: "ใช้ภาพนี้ไม่ได้",
};

export const STATUS_TONE: Record<string, string> = {
  pending: "bg-blue-100 text-blue-900", processing: "bg-amber-100 text-amber-900", draft: "bg-amber-100 text-amber-900",
  needs_resend: "bg-red-100 text-red-800", rejected: "bg-slate-200 text-slate-700",
  imported: "bg-green-100 text-green-800", approved: "bg-green-100 text-green-800", uploading: "bg-slate-100 text-slate-700",
};

/** Ready-made reasons the admin ticks for "ขอภาพใหม่". */
export const RESEND_REASONS = [
  "ส่งเฉพาะผลของลูก ต้องการตารางผลทั้งรุ่น (วอลล์ลิสต์)",
  "เป็นรูปเหรียญ / ถ้วย / ใบประกาศ ยังไม่มีตารางผล",
  "ภาพไม่ชัด อ่านชื่อหรือผลไม่ได้",
  "ไม่ครบทุกรอบ หรือไม่เห็นคะแนน",
  "ไม่เห็นชื่อรายการหรือชื่อรุ่น",
  "ภาพถูกตัด ไม่เห็นทั้งตาราง",
];

export function stepIndex(status: string) {
  if (status === "imported") return 2;
  if (status === "processing" || status === "draft" || status === "approved") return 1;
  return 0;
}

export function receiptStoreKeys(): { id: string; key: string }[] {
  try {
    const out: { id: string; key: string }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      const m = /^gt-photo-receipt:([a-f0-9-]{36})$/.exec(k);
      const v = m ? localStorage.getItem(k) : null;
      if (m && v && /^[a-f0-9-]{36}$/.test(v)) out.push({ id: m[1], key: v });
    }
    return out.slice(-30);
  } catch { return []; }
}

export const thaiDateTime = (s: string) => new Date(s).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
