/** Thai messages for server error codes of the portfolio RPCs and the PDF route. */
const TEXT: Record<string, string> = {
  NOT_READY: "ระบบ Portfolio ยังไม่เปิดใช้งานบนฐานข้อมูล (รอผู้ดูแลอนุมัติ)",
  OFFLINE: "เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง",
  SIGNED_OUT: "กรุณาเข้าสู่ระบบก่อน",
  NO_ATHLETE: "บัญชีนี้ยังไม่ได้เชื่อมกับข้อมูลนักกีฬา — เชื่อมได้ที่หน้าบัญชีของฉัน",
  NOT_FOUND: "ไม่พบพอร์ตนี้ หรือไม่ใช่ของบัญชีนี้",
  LIMIT: "ถึงจำนวนสูงสุดแล้ว ลบรายการเก่าก่อนจึงสร้างใหม่ได้",
  CONFLICT: "พอร์ตนี้ถูกแก้ไขจากอุปกรณ์อื่น",
  RENDER_FAILED: "สร้างไฟล์ PDF ไม่สำเร็จ ลองอีกครั้ง หรือใช้ปุ่มพิมพ์ / บันทึกเป็น PDF",
  UPLOAD_FAILED: "บันทึกไฟล์ PDF ไม่สำเร็จ ลองอีกครั้ง",
  DOWNLOAD_FAILED: "ดาวน์โหลดไฟล์ไม่สำเร็จ ลองอีกครั้ง",
  NOT_CONFIGURED: "ระบบยังไม่ได้ตั้งค่า",
};
export const errorText = (code: string) => TEXT[code] ?? `เกิดข้อผิดพลาด (${code})`;
