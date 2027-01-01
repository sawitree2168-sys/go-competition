import Link from "next/link";

/** ใบเสร็จค่าสมัครของใบสมัครหนึ่งใบ: ออกเองเมื่อผู้จัดยืนยันรับเงิน */
export default function EntryReceiptLink({ receipt }: { receipt: { no: string; code: string } }) {
  return (
    <Link href={`/receipt/${receipt.code}`} className="flex w-full items-center gap-3 rounded-2xl border-2 border-[#d5a42c] bg-[#fff8e3] px-3 py-2.5 text-[#0b1f45] hover:bg-[#fff1c9] sm:w-auto">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-9 w-9 shrink-0 rounded-xl bg-[#0a2f6e] p-1.5 text-[#ffe09a]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3v18l2.500-1.600L10 21l2-1.600L14 21l2.500-1.600L19 21V3l-2.500 1.600L14 3l-2 1.600L10 3 7.500 4.600 5 3Z" /><path d="M9 10h6M9 14h4" /></svg>
      <span className="min-w-0 flex-1 leading-snug"><b className="block text-[17px]">ใบเสร็จรับเงิน</b><span className="gt-num block text-sm text-[#4c6283]">{receipt.no}</span></span>
      <span className="shrink-0 font-bold text-[#0b4fb3]">ดู →</span>
    </Link>
  );
}
