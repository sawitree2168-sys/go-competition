import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import ReceiptView from "./ReceiptView";

export const metadata: Metadata = { title: "ใบเสร็จรับเงิน · GO TOURNAMENT", robots: { index: false, follow: false } };

/** ลิงก์ที่ผู้จัดส่งให้ครู: ดู / ดาวน์โหลดใบเสร็จรับเงินค่าสมัคร (ไม่ต้องเข้าสู่ระบบ) */
export default async function ReceiptPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <PublicPage icon="documents" title="ใบเสร็จรับเงิน" sub="ค่าสมัครเข้าร่วมการแข่งขัน">
      <ReceiptView code={code} />
    </PublicPage>
  );
}
