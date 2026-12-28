/**
 * ผู้ก่อตั้งและผู้อาวุโสหมากล้อมไทย — owner's list and wording (ครูเล็ก 26 ธ.ค. 2569). People are chosen by the owner, never by the system.
 * Sources: thaigo.org (history, executive committee), cpall.co.th "วันหมากล้อมไทย 2569", mgronline 9600000043265, gotomanager 103624, PIM Journal 274904, dailynews 5839378 (president).
 * Order set by the owner: president right after the founder.
 * `photo`: only a file the person or the association allowed us to use, placed in public/honor/.
 */
import { proExaminer } from "@/lib/pro-examiners";

export type HonorPerson = { goId: string; name: string; danNo: number; dan: string; role: string; story?: string; photo?: string };

export const HONOR_ROLL: HonorPerson[] = [
  { goId: "GO1250826", photo: "/honor/khosa.webp", name: "โฆษา อารียา", danNo: 1, dan: "6 ดั้ง", role: "ครูของผู้ก่อตั้ง",
    story: "อาจารย์โฆษาเป็นครูสอนหนังสือชาวไทยในญี่ปุ่น ฝีมือหมากล้อมถึงแชมป์จังหวัดนารา ท่านถ่ายทอดวิชาให้คุณก่อศักดิ์ และความรู้นั้นเองที่ต่อยอดมาเป็นสมาคมหมากล้อมของไทย" },
  { goId: "GO2250826", photo: "/honor/korsak.webp", name: "ก่อศักดิ์ ไชยรัศมีศักดิ์", danNo: 2, dan: "7 ดั้ง", role: "ผู้ก่อตั้ง",
    story: "คุณก่อศักดิ์ตั้งชมรมหมากล้อมขึ้นเมื่อ 25 สิงหาคม 2536 วันแรก ๆ มีสมาชิกราว 10–15 คน ท่านออกค่าหนังสือและอุปกรณ์เอง จากชั้นสองของร้านเซเว่นฯ กลายเป็นสมาคมระดับประเทศ" },
  { goId: "GO888250826", photo: "/honor/committee/wichian.webp", name: "วิเชียร จึงวิโรจน์", danNo: 888, dan: "1 ดั้ง", role: "นายกสมาคม",
    story: "คุณวิเชียรเป็นนายกสมาคมคนปัจจุบัน ท่านวางแผนพัฒนาหมากล้อมไทยไว้ 5 ด้าน ตั้งแต่ชวนคนรุ่นใหม่มาเล่น ไปจนถึงปั้นนักกีฬาดาวรุ่ง" },
  { goId: "GO17250826", photo: "/honor/surapol.webp", name: "สุรพล อินทรเทศ", danNo: 17, dan: "1 ดั้ง", role: "“อาจารย์ขวด” · ครูผู้ร่วมบุกเบิก",
    story: "คนในวงการเรียกท่านว่า “อาจารย์ขวด” ท่านยืนสอนหมากล้อมเคียงข้างคุณก่อศักดิ์ และวันนี้ยังทำหน้าที่กรรมการสมาคม" },
  { goId: "GO3250826", photo: "/honor/committee/weerachot.webp", name: "วีรโชติ งามจรัสศรีวิชัย", danNo: 3, dan: "5 ดั้ง", role: "ประธาน TGF · กรรมการสมาคม" },
  { goId: "GO5250826", photo: "/honor/committee/hatsadin.webp", name: "หัสดินทร์ เอกสิงหชัย", danNo: 5, dan: "5 ดั้ง", role: "กรรมการสมาคม" },
  { goId: "GO6250826", photo: "/honor/committee/sarawut.webp", name: "สราวุฒิ เลิศธนพันธุ์", danNo: 6, dan: "4 ดั้ง", role: "ประธาน TGA · กรรมการสมาคม" },
  { goId: "GO7250826", photo: "/honor/committee/supakit.webp", name: "สุภกิจ เจริญกุล", danNo: 7, dan: "3 ดั้ง", role: "กรรมการสมาคม" },
  { goId: "GO23250826", photo: "/honor/committee/nattapon.webp", name: "นัฐพล กิติไพศาลนนท์", danNo: 23, dan: "5 ดั้ง · ดั้งเพชร", role: "กรรมการสมาคม" },
  { goId: "GO58250826", photo: "/honor/committee/ratchayut.webp", name: "รัชชยุต ภูวัชร์เตชากร", danNo: 58, dan: "4 ดั้ง", role: "กรรมการสมาคม" },
  { goId: "GO176250826", photo: "/honor/committee/sajja.webp", name: "สัจจา ชัยภิบาล", danNo: 176, dan: "3 ดั้ง", role: "กรรมการสมาคม" },
];

/** Photo of an examiner who is also on the honour page: same dan number or exact same name, never a guess. Used only in the examiners panel, not in the directory. */
export function honorPhoto(name: string, danNo: number | null): string | null {
  const key = name.replace(/\s+/g, "");
  // Owner-approved portrait of the national coach (lib/pro-examiners.ts).
  const pro = proExaminer(name);
  if (pro) return pro.photo;
  return HONOR_ROLL.find(p => p.danNo === danNo || p.name.replace(/\s+/g, "") === key)?.photo ?? null;
}

/** Same photo on the person's own profile page, by GO ID (owner, 28 Dec 2026). Still not used in the directory lists. */
export function honorPhotoByGoId(goId: string | null | undefined): string | null {
  return goId ? HONOR_ROLL.find(p => p.goId === goId)?.photo ?? null : null;
}

export const GO_TIMELINE: [string, string][] = [
  ["2536", "ตั้งชมรมหมากล้อมที่งามดูพลี"],
  ["2537", "ย้ายไปถนนพัฒน์พงษ์ เปิดสอนสมาชิก"],
  ["2539", "เข้าเป็นกีฬาในกีฬามหาวิทยาลัย"],
  ["2544", "จดทะเบียนเป็นสมาคม"],
  ["2546", "ใช้ชื่อสมาคมกีฬาหมากล้อมแห่งประเทศไทย"],
];

/** Executive committee as listed on thaigo.org on 26 Dec 2569; surnames follow the association's dan registry. */
export const COMMITTEE_CHECKED = "26 ธ.ค. 2569";
export const COMMITTEE_URL = "https://www.thaigo.org/%e0%b8%84%e0%b8%93%e0%b8%b0%e0%b8%81%e0%b8%a3%e0%b8%a3%e0%b8%a1%e0%b8%81%e0%b8%b2%e0%b8%a3%e0%b8%9a%e0%b8%a3%e0%b8%b4%e0%b8%ab%e0%b8%b2%e0%b8%a3%e0%b8%aa%e0%b8%a1%e0%b8%b2%e0%b8%84%e0%b8%a1%e0%b8%81/";
/** Only people without a dan number: dan holders are in HONOR_ROLL. Shown as cards after the first FIRST_ROW of HONOR_ROLL and before the rest (owner, 26 Dec 2026). `photo`: "/honor/committee/<file>.webp", 4:5, allowed photos only. */
export const COMMITTEE: { role: string; name: string; photo?: string }[] = [
  { role: "อุปนายก", name: "สุวิทย์ กิ่งแก้ว", photo: "/honor/committee/suwit.webp" },
  { role: "อุปนายก", name: "วันทนีย์ นามะสนธิ", photo: "/honor/committee/wantanee.webp" },
  { role: "อุปนายก", name: "ณรงค์ศักดิ์ ภูมิศรีสอาด", photo: "/honor/committee/narongsak.webp" },
  { role: "อุปนายก", name: "บัญญัติ คำนูญวัฒน์", photo: "/honor/committee/banyat.webp" },
  { role: "เลขาธิการ", name: "โตมร จันทรา", photo: "/honor/committee/tomorn.webp" },
  { role: "ปฏิคม", name: "จารุณี ดาวเล็ก", photo: "/honor/committee/jarunee.webp" },
  { role: "ประชาสัมพันธ์", name: "ธานี ลิมปนารมณ์", photo: "/honor/committee/thanee.webp" },
  { role: "นายทะเบียน", name: "ดิษฐพร ดีวัฒนกุล", photo: "/honor/committee/ditthaporn.webp" },
  { role: "เหรัญญิก", name: "อิศราชัย นวพาณิชย์เจริญ", photo: "/honor/committee/issarachai.webp" },
  { role: "กรรมการ", name: "ภภัสสร ธนสร", photo: "/honor/committee/papatsorn.webp" },
];

export const FIRST_ROW = 4;
