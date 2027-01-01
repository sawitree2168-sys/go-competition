import Link from "next/link";

/** ใบเสร็จค่าสมัครของใบสมัครหนึ่งใบ: ออกเองเมื่อผู้จัดยืนยันรับเงิน */
export default function EntryReceiptLink({ receipt }: { receipt: { no: string; code: string } }) {
  return (
    <Link href={`/receipt/${receipt.code}`} className="gt-outline-btn inline-flex min-h-11 items-center gap-2 px-4 text-[15px] font-semibold">
      <span aria-hidden="true">🧾</span>ดูใบเสร็จ <span className="text-sm font-normal text-[var(--gt-muted)]">{receipt.no}</span>
    </Link>
  );
}
