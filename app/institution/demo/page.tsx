import {redirect} from "next/navigation";

// หน้าตัวอย่างเดิมแสดงรายชื่อจริงของสถาบัน — ส่งไปหน้าตัวอย่างกลางที่ใช้ข้อมูลสมมติแทน
export default function InstitutionDemoRedirect(){
 redirect("/institution/preview");
}
