/** One row of gt_platform_academy_invites_v1 (platform admin). `event` = latest event on this site its students entered. */
export type InviteAcademy = {
  id: string; name: string; kids: number; event: string | null; event_date: string | null; certs: number; certs_waiting: number;
  invite: "invited" | "skip" | null; invite_times: number | null; invite_at: string | null;
  staff: { user_id: string; role: "manager" | "teacher"; name: string; since: string }[];
  signups: { name: string | null; email: string; confirmed: boolean; at: string }[];
};
export type InviteState = "todo" | "invited" | "using" | "skip";

export const inviteState = (r: Pick<InviteAcademy, "staff" | "invite">): InviteState => r.staff.length ? "using" : r.invite ?? "todo";

/** The teacher signs up with their own e-mail and password: no shared default password is ever put in a message. */
export function inviteMessage(r: InviteAcademy, signup: string, portal: string): string {
  const news = r.kids && r.event
    ? `นักเรียนของ${/^[A-Za-z0-9]/.test(r.name) ? " " : ""}${r.name} ลงแข่ง ${r.event} ${r.kids} คน${r.certs_waiting ? ` และยังมีใบประกาศออนไลน์รอดาวน์โหลดอยู่ ${r.certs_waiting} ใบ` : ""}\n\n`
    : "";
  return `สวัสดีค่ะ คุณครูและผู้ดูแล ${r.name}

${news}GO TOURNAMENT มีหน้าสำหรับสถาบัน ให้คุณครูดูผลแข่งของเด็กทุกคน ใบประกาศ และพัฒนาการรายคนได้ในที่เดียว จึงอยากชวนคุณครูมาใช้ค่ะ

วิธีเริ่มใช้
1. เปิดลิงก์นี้ กรอกชื่อ อีเมล และตั้งรหัสผ่านของตัวเอง
${signup}
2. กดลิงก์ยืนยันที่ส่งไปในอีเมล (ถ้าไม่เจอ ดูในจดหมายขยะ)
3. เข้าหน้าสถาบัน เลือก “${r.name}” แล้วกดยืนยัน
${portal}

ในหน้าสถาบันมีเมนู “วิธีใช้” บอกทีละขั้นค่ะ ติดตรงไหนทักมาได้เลยนะคะ
ครูเล็ก · GO TOURNAMENT`;
}

/** One message for everybody: the owner posts it once in a LINE group instead of writing to each institution. */
export const generalInvite = (signup: string, portal: string): string => `สวัสดีค่ะ คุณครูและผู้ดูแลทุกสถาบัน ทุกโรงเรียน

GO TOURNAMENT มีหน้าสำหรับครู ดูผลแข่งของนักเรียนทุกคน ใบประกาศ และทำรายงานส่งโรงเรียนได้ในที่เดียว สมัครแล้วใช้ได้เลย ไม่ต้องรออนุมัติค่ะ

วิธีเริ่มใช้
1. เปิดลิงก์นี้ กรอกชื่อ อีเมล และตั้งรหัสผ่านของตัวเอง
${signup}
2. กดลิงก์ยืนยันที่ส่งไปในอีเมล (ถ้าไม่เจอ ดูในจดหมายขยะ)
3. เข้าหน้าสถาบัน เลือกชื่อสถาบันหรือโรงเรียนของคุณครู แล้วกดยืนยัน
${portal}

ในหน้าสถาบันมีเมนู “วิธีใช้” บอกทีละขั้นค่ะ ติดตรงไหนทักมาได้เลยนะคะ
ครูเล็ก · GO TOURNAMENT`;
