/**
 * ผู้ก่อตั้งและผู้อาวุโสหมากล้อมไทย — owner's list and wording (ครูเล็ก 26 ธ.ค. 2569). People are chosen by the owner, never by the system.
 * Sources: thaigo.org (history, executive committee), cpall.co.th "วันหมากล้อมไทย 2569", mgronline 9600000043265, gotomanager 103624, PIM Journal 274904.
 * `photo`: only a file the person or the association allowed us to use, placed in public/honor/.
 */
export type HonorPerson = { goId: string; name: string; dan: string; role: string; story: string; photo?: string };

export const HONOR_ROLL: HonorPerson[] = [
  { goId: "GO1250826", name: "โฆษา อารียา", dan: "ดั้งอันดับ 1 · เลขดั้ง 1 · 6 ดั้ง", role: "ครูของผู้ก่อตั้ง",
    story: "อาจารย์โฆษาเป็นครูสอนหนังสือชาวไทยในญี่ปุ่น ฝีมือหมากล้อมถึงแชมป์จังหวัดนารา ท่านถ่ายทอดวิชาให้คุณก่อศักดิ์ และความรู้นั้นเองที่ต่อยอดมาเป็นสมาคมหมากล้อมของไทย" },
  { goId: "GO2250826", photo: "/honor/korsak.webp", name: "ก่อศักดิ์ ไชยรัศมีศักดิ์", dan: "เลขดั้ง 2 · 7 ดั้ง", role: "ผู้ก่อตั้ง",
    story: "คุณก่อศักดิ์ตั้งชมรมหมากล้อมขึ้นเมื่อ 25 สิงหาคม 2536 วันแรก ๆ มีสมาชิกราว 10–15 คน ท่านออกค่าหนังสือและอุปกรณ์เอง จากชั้นสองของร้านเซเว่นฯ กลายเป็นสมาคมระดับประเทศ" },
  { goId: "GO17250826", photo: "/honor/surapol.webp", name: "สุรพล อินทรเทศ", dan: "เลขดั้ง 17 · 1 ดั้ง", role: "“อาจารย์ขวด” ครูผู้ร่วมบุกเบิก",
    story: "คนในวงการเรียกท่านว่า “อาจารย์ขวด” ท่านยืนสอนหมากล้อมเคียงข้างคุณก่อศักดิ์ และวันนี้ยังทำหน้าที่กรรมการสมาคม" },
];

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
export const COMMITTEE: { role: string; name: string; dan?: string }[] = [
  { role: "ผู้ก่อตั้งสมาคม", name: "ก่อศักดิ์ ไชยรัศมีศักดิ์", dan: "7 ดั้ง" },
  { role: "นายกสมาคม", name: "วิเชียร จึงวิโรจน์", dan: "1 ดั้ง" },
  { role: "อุปนายก", name: "สุวิทย์ กิ่งแก้ว" },
  { role: "อุปนายก", name: "วันทนีย์ นามะสนธิ" },
  { role: "อุปนายก", name: "ณรงค์ศักดิ์ ภูมิศรีสอาด" },
  { role: "อุปนายก", name: "บัญญัติ คำนูญวัฒน์" },
  { role: "เลขาธิการ", name: "โตมร จันทรา" },
  { role: "ปฏิคม", name: "จารุณี ดาวเล็ก" },
  { role: "ประชาสัมพันธ์", name: "ธานี ลิมปนารมณ์" },
  { role: "นายทะเบียน", name: "ดิษฐพร ดีวัฒนกุล" },
  { role: "เหรัญญิก", name: "อิศราชัย นวพาณิชย์เจริญ" },
  { role: "กรรมการ", name: "สุรพล อินทรเทศ", dan: "1 ดั้ง" },
  { role: "กรรมการ", name: "ภภัสสร ธนสร" },
  { role: "กรรมการ", name: "นัฐพล กิติไพศาลนนท์", dan: "5 ดั้ง · ดั้งเพชร" },
  { role: "กรรมการ", name: "สุภกิจ เจริญกุล", dan: "3 ดั้ง" },
  { role: "กรรมการ", name: "สราวุฒิ เลิศธนพันธุ์", dan: "4 ดั้ง" },
  { role: "กรรมการ", name: "วีรโชติ งามจรัสศรีวิชัย", dan: "5 ดั้ง" },
  { role: "กรรมการ", name: "หัสดินทร์ เอกสิงหชัย", dan: "5 ดั้ง" },
  { role: "กรรมการ", name: "รัชชยุต ภูวัชร์เตชากร", dan: "4 ดั้ง" },
  { role: "กรรมการ", name: "สัจจา ชัยภิบาล", dan: "3 ดั้ง" },
];
