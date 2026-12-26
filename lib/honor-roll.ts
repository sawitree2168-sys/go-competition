/**
 * ผู้ก่อตั้งและผู้อาวุโสหมากล้อมไทย — owner's list and wording (ครูเล็ก 26 ธ.ค. 2569). People are chosen by the owner, never by the system.
 * Sources: thaigo.org (history, executive committee), cpall.co.th "วันหมากล้อมไทย 2569", mgronline 9600000043265, gotomanager 103624, PIM Journal 274904, dailynews 5839378 (president).
 * Order set by the owner: president right after the founder.
 * `photo`: only a file the person or the association allowed us to use, placed in public/honor/.
 */
export type HonorPerson = { goId: string; name: string; dan: string; role: string; story: string; photo?: string };

export const HONOR_ROLL: HonorPerson[] = [
  { goId: "GO1250826", name: "โฆษา อารียา", dan: "ดั้งอันดับ 1 · เลขดั้ง 1 · 6 ดั้ง", role: "ครูของผู้ก่อตั้ง",
    story: "อาจารย์โฆษาเป็นครูสอนหนังสือชาวไทยในญี่ปุ่น ฝีมือหมากล้อมถึงแชมป์จังหวัดนารา ท่านถ่ายทอดวิชาให้คุณก่อศักดิ์ และความรู้นั้นเองที่ต่อยอดมาเป็นสมาคมหมากล้อมของไทย" },
  { goId: "GO2250826", photo: "/honor/korsak.webp", name: "ก่อศักดิ์ ไชยรัศมีศักดิ์", dan: "เลขดั้ง 2 · 7 ดั้ง", role: "ผู้ก่อตั้ง",
    story: "คุณก่อศักดิ์ตั้งชมรมหมากล้อมขึ้นเมื่อ 25 สิงหาคม 2536 วันแรก ๆ มีสมาชิกราว 10–15 คน ท่านออกค่าหนังสือและอุปกรณ์เอง จากชั้นสองของร้านเซเว่นฯ กลายเป็นสมาคมระดับประเทศ" },
  { goId: "GO888250826", photo: "/honor/committee/wichian.webp", name: "วิเชียร จึงวิโรจน์", dan: "เลขดั้ง 888 · 1 ดั้ง", role: "นายกสมาคม",
    story: "คุณวิเชียรเป็นนายกสมาคมคนปัจจุบัน ท่านวางแผนพัฒนาหมากล้อมไทยไว้ 5 ด้าน ตั้งแต่ชวนคนรุ่นใหม่มาเล่น ไปจนถึงปั้นนักกีฬาดาวรุ่ง" },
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
/** `goId`: Go players only, opens their profile. `photo`: "/honor/committee/<file>.webp", 4:5, allowed photos only. */
export const COMMITTEE: { role: string; name: string; dan?: string; goId?: string; photo?: string }[] = [
  { role: "ผู้ก่อตั้งสมาคม", name: "ก่อศักดิ์ ไชยรัศมีศักดิ์", dan: "เลขดั้ง 2 · 7 ดั้ง", goId: "GO2250826", photo: "/honor/korsak.webp" },
  { role: "นายกสมาคม", name: "วิเชียร จึงวิโรจน์", dan: "เลขดั้ง 888 · 1 ดั้ง", goId: "GO888250826", photo: "/honor/committee/wichian.webp" },
  { role: "อุปนายก", name: "สุวิทย์ กิ่งแก้ว", photo: "/honor/committee/suwit.webp" },
  { role: "อุปนายก", name: "วันทนีย์ นามะสนธิ", photo: "/honor/committee/wantanee.webp" },
  { role: "อุปนายก", name: "ณรงค์ศักดิ์ ภูมิศรีสอาด", photo: "/honor/committee/narongsak.webp" },
  { role: "อุปนายก", name: "บัญญัติ คำนูญวัฒน์", photo: "/honor/committee/banyat.webp" },
  { role: "เลขาธิการ", name: "โตมร จันทรา", photo: "/honor/committee/tomorn.webp" },
  { role: "ปฏิคม", name: "จารุณี ดาวเล็ก", photo: "/honor/committee/jarunee.webp" },
  { role: "ประชาสัมพันธ์", name: "ธานี ลิมปนารมณ์", photo: "/honor/committee/thanee.webp" },
  { role: "นายทะเบียน", name: "ดิษฐพร ดีวัฒนกุล", photo: "/honor/committee/ditthaporn.webp" },
  { role: "เหรัญญิก", name: "อิศราชัย นวพาณิชย์เจริญ", photo: "/honor/committee/issarachai.webp" },
  { role: "กรรมการ", name: "สุรพล อินทรเทศ", dan: "เลขดั้ง 17 · 1 ดั้ง", goId: "GO17250826", photo: "/honor/surapol.webp" },
  { role: "กรรมการ", name: "ภภัสสร ธนสร", photo: "/honor/committee/papatsorn.webp" },
  { role: "กรรมการ", name: "นัฐพล กิติไพศาลนนท์", dan: "เลขดั้ง 23 · 5 ดั้ง · ดั้งเพชร", goId: "GO23250826", photo: "/honor/committee/nattapon.webp" },
  { role: "กรรมการ", name: "สุภกิจ เจริญกุล", dan: "เลขดั้ง 7 · 3 ดั้ง", goId: "GO7250826", photo: "/honor/committee/supakit.webp" },
  { role: "กรรมการ", name: "สราวุฒิ เลิศธนพันธุ์", dan: "เลขดั้ง 6 · 4 ดั้ง", goId: "GO6250826", photo: "/honor/committee/sarawut.webp" },
  { role: "กรรมการ", name: "วีรโชติ งามจรัสศรีวิชัย", dan: "เลขดั้ง 3 · 5 ดั้ง", goId: "GO3250826", photo: "/honor/committee/weerachot.webp" },
  { role: "กรรมการ", name: "หัสดินทร์ เอกสิงหชัย", dan: "เลขดั้ง 5 · 5 ดั้ง", goId: "GO5250826", photo: "/honor/committee/hatsadin.webp" },
  { role: "กรรมการ", name: "รัชชยุต ภูวัชร์เตชากร", dan: "เลขดั้ง 58 · 4 ดั้ง", goId: "GO58250826", photo: "/honor/committee/ratchayut.webp" },
  { role: "กรรมการ", name: "สัจจา ชัยภิบาล", dan: "เลขดั้ง 176 · 3 ดั้ง", goId: "GO176250826", photo: "/honor/committee/sajja.webp" },
];
