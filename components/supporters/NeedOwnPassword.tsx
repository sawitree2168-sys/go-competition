import Link from "next/link";
/** Shown to accounts that still use the shared default password. */
export default function NeedOwnPassword() {
  return <section className="su-msg"><b>ตั้งรหัสผ่านของคุณเองก่อนนะคะ</b>
    <p style={{ margin: "6px 0 12px" }}>บัญชีนี้ยังใช้รหัสเริ่มต้นที่คนอื่นอาจรู้ สลิปมีชื่อ–นามสกุลของคุณ เราจึงขอให้เปลี่ยนรหัสก่อน เพื่อให้มีแค่คุณที่เปิดดูได้</p>
    <Link href="/account" className="su-btn">ไปตั้งรหัสผ่าน</Link>
    <p style={{ marginTop: 10, fontSize: 14 }}>อยู่ที่หัวข้อ “รหัสผ่านและการกู้บัญชี” ในหน้าบัญชีของฉัน</p></section>;
}
