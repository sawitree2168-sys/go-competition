/**
 * ผู้ก่อตั้งและผู้อาวุโสหมากล้อมไทย — owner's list and wording (ครูเล็ก 26 ธ.ค. 2569). People are chosen by the owner, never by the system.
 * Sources: thaigo.org (history, executive committee), cpall.co.th "วันหมากล้อมไทย 2569", mgronline 9600000043265, gotomanager 103624, PIM Journal 274904, dailynews 5839378 (president).
 * Order set by the owner: president right after the founder.
 * `photo`: only a file the person or the association allowed us to use, placed in public/honor/.
 */
import type { PathStep } from "@/components/GoldPath";
import { proExaminer } from "@/lib/pro-examiners";

/** `first`: one gold line on the card and profile. `year`: when the dan was awarded, from the association's registry (or another key year with its label).
 * `path`: dated steps for the profile page. Sources: PIM Journal 274904 (interviews with ก่อศักดิ์, สุรพล, วิเชียร), the association's dan registry and the owner. */
export type HonorPerson = { goId: string; name: string; danNo: number; dan: string; role: string; story?: string; photo?: string; first?: string; year?: [string, string]; path?: PathStep[] };

const DAN_YEAR = "ปีที่ได้ดั้ง";
export const HONOR_ROLL: HonorPerson[] = [
  { goId: "GO1250826", photo: "/honor/khosa.webp", name: "โฆษา อารียา", danNo: 1, dan: "6 ดั้ง", role: "ครูของผู้ก่อตั้ง",
    story: "อาจารย์โฆษาสอนหนังสืออยู่ที่ญี่ปุ่น ฝีมือหมากล้อมถึงแชมป์จังหวัดนารา ท่านเป็นครูคนแรกที่สอนคุณก่อศักดิ์อย่างจริงจัง และความรู้นั้นเองที่ต่อยอดมาเป็นสมาคมหมากล้อมของไทย",
    path: [
      { when: "ญี่ปุ่น", text: "แชมป์หมากล้อมจังหวัดนารา", note: "ระหว่างไปสอนหนังสือที่ญี่ปุ่น" },
      { when: "2525", text: "สอนคุณก่อศักดิ์จนได้ 1 ดั้ง" },
      { when: "2536", text: "วิชาของท่านต่อยอดเป็นชมรม", note: "จุดเริ่มต้นของสมาคมหมากล้อมไทย" },
    ] },
  { goId: "GO2250826", photo: "/honor/korsak.webp", name: "ก่อศักดิ์ ไชยรัศมีศักดิ์", danNo: 2, dan: "7 ดั้ง", role: "ผู้ก่อตั้ง", first: "คนไทยคนแรกที่ได้ 7 ดั้ง", year: ["2536", "ปีที่ก่อตั้ง"],
    story: "คุณก่อศักดิ์ไปแข่งขันและได้รับการเลื่อนระดับดั้ง แล้วนำหมากล้อมกลับมาเผยแพร่ในไทย ท่านตั้งชมรมเมื่อ 25 สิงหาคม 2536 วันแรก ๆ มีสมาชิกราว 10–15 คน จากชั้นสองของร้านเซเว่นฯ กลายเป็นสมาคมระดับประเทศ",
    path: [
      { when: "2525", text: "ได้ 1 ดั้ง", note: "เรียนกับอาจารย์โฆษา อารียา" },
      { when: "2526", text: "ไปทำงานที่ฮ่องกง", note: "ฝึกฝนจนได้ 5 ดั้ง" },
      { when: "2527", text: "ตัวแทนไทยแข่ง|ชิงแชมป์โลก", note: "หมากล้อมมือสมัครเล่น" },
      { when: "2536", text: "ก่อตั้งชมรมหมากล้อม", note: "25 สิงหาคม" },
      { when: "2546", text: "นายกสมาคมคนแรก" },
      { when: "2564", text: "ส่งต่อให้คุณวิเชียร", note: "รับตำแหน่ง “ผู้ก่อตั้งสมาคม”" },
      { when: "2567", text: "รองประธานสหพันธ์", note: "หมากล้อมนานาชาติ" },
    ] },
  { goId: "GO888250826", photo: "/honor/committee/wichian.webp", name: "วิเชียร จึงวิโรจน์", danNo: 888, dan: "1 ดั้ง", role: "นายกสมาคม", year: ["2565", DAN_YEAR],
    story: "คุณวิเชียรเป็นศิษย์ยุคแรกของคุณก่อศักดิ์ และเป็นนายกสมาคมคนปัจจุบัน ท่านวางแผนพัฒนาหมากล้อมไทยไว้ 5 ด้าน ตั้งแต่ชวนคนรุ่นใหม่มาเล่น ไปจนถึงปั้นนักกีฬาดาวรุ่ง",
    path: [
      { when: "ยุคแรก", text: "เรียนรู้หมากล้อม", note: "กับคุณก่อศักดิ์" },
      { when: "2564", text: "รับหน้าที่นายกสมาคม", note: "ต่อจากคุณก่อศักดิ์" },
      { when: "2565", text: "ได้ 1 ดั้ง", note: "เลขดั้ง 888" },
      { when: "วันนี้", text: "พัฒนาหมากล้อมไทย 5 ด้าน", note: "จากคนรุ่นใหม่ถึงนักกีฬาดาวรุ่ง" },
    ] },
  { goId: "GO17250826", photo: "/honor/surapol.webp", name: "สุรพล อินทรเทศ", danNo: 17, dan: "1 ดั้ง", role: "“อาจารย์ขวด” · ครูผู้ร่วมบุกเบิก", year: ["2542", DAN_YEAR],
    story: "คนในวงการเรียกท่านว่า “อาจารย์ขวด” ท่านเรียนกับคุณก่อศักดิ์ตั้งแต่ยุคแรก แล้วช่วยสอนและดูแลงานของชมรมตั้งแต่เริ่มต้นจนถึงวันนี้",
    path: [
      { when: "ยุคแรก", text: "เรียนหมากล้อม", note: "กับคุณก่อศักดิ์" },
      { when: "2536", text: "ช่วยสอนและดูแลงานชมรม", note: "ตั้งแต่วันเริ่มต้น" },
      { when: "2542", text: "ได้ 1 ดั้ง", note: "เลขดั้ง 17" },
      { when: "วันนี้", text: "กรรมการสมาคม" },
    ] },
  { goId: "GO3250826", photo: "/honor/committee/weerachot.webp", name: "วีรโชติ งามจรัสศรีวิชัย", danNo: 3, dan: "5 ดั้ง", role: "ประธาน TGF · กรรมการสมาคม", first: "ดั้งคนแรกจากการฝึกสอนในไทย", year: ["2539", DAN_YEAR],
    story: "คุณวีรโชติเป็นดั้งคนแรกที่เกิดจากการฝึกสอนในประเทศไทย หลังจากหมากล้อมเผยแพร่สู่กลุ่มนักศึกษามหาวิทยาลัย วันนี้ท่านเป็นประธานกองทุนหมากล้อม (TGF)",
    path: [
      { when: "รุ่นแรก", text: "ศิษย์รุ่นแรกในไทย", note: "ยุคเผยแพร่สู่นักศึกษามหาวิทยาลัย" },
      { when: "2539", text: "ได้ 1 ดั้ง เลขดั้ง 3", note: "ดั้งคนแรกจากการฝึกสอนในไทย" },
      { when: "วันนี้", text: "ประธานกองทุนหมากล้อม", note: "TGF และกรรมการสมาคม" },
    ] },
  { goId: "GO5250826", photo: "/honor/committee/hatsadin.webp", name: "หัสดินทร์ เอกสิงหชัย", danNo: 5, dan: "5 ดั้ง", role: "กรรมการสมาคม", year: ["2540", DAN_YEAR] },
  { goId: "GO6250826", photo: "/honor/committee/sarawut.webp", name: "สราวุฒิ เลิศธนพันธุ์", danNo: 6, dan: "4 ดั้ง", role: "ประธาน TGA · กรรมการสมาคม", year: ["2541", DAN_YEAR] },
  { goId: "GO7250826", photo: "/honor/committee/supakit.webp", name: "สุภกิจ เจริญกุล", danNo: 7, dan: "3 ดั้ง", role: "กรรมการสมาคม", year: ["2541", DAN_YEAR] },
  { goId: "GO23250826", photo: "/honor/committee/nattapon.webp", name: "นัฐพล กิติไพศาลนนท์", danNo: 23, dan: "5 ดั้ง · ดั้งเพชร", role: "กรรมการสมาคม", year: ["2543", DAN_YEAR] },
  { goId: "GO58250826", photo: "/honor/committee/ratchayut.webp", name: "รัชชยุต ภูวัชร์เตชากร", danNo: 58, dan: "4 ดั้ง", role: "กรรมการสมาคม", year: ["2545", DAN_YEAR] },
  { goId: "GO176250826", photo: "/honor/committee/sajja.webp", name: "สัจจา ชัยภิบาล", danNo: 176, dan: "3 ดั้ง · ดั้งเพชร", role: "กรรมการสมาคม", year: ["2549", DAN_YEAR] },
];

export const honorPerson = (goId: string | null | undefined): HonorPerson | null => HONOR_ROLL.find((p) => p.goId === goId) ?? null;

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

export const GO_TIMELINE: PathStep[] = [
  { when: "2526", text: "เข้าร่วมเวทีโลก", note: "สมาชิกสหพันธ์หมากล้อมนานาชาติ" },
  { when: "2536", text: "ตั้งชมรมหมากล้อม", note: "25 สิงหาคม โดยคุณก่อศักดิ์" },
  { when: "2539", text: "เข้ากีฬามหาวิทยาลัย", note: "เป็นกีฬาแข่งขันอย่างเป็นทางการ" },
  { when: "2546", text: "เป็นสมาคมกีฬาหมากล้อม", note: "แห่งประเทศไทย" },
  { when: "2551", text: "เข้ากีฬาเยาวชนแห่งชาติ", note: "ที่อุบลราชธานี" },
  { when: "2558", text: "เจ้าภาพชิงแชมป์โลก", note: "ประเภทมือสมัครเล่น ที่กรุงเทพฯ" },
  { when: "2569", text: "“โปรล้อม” อคิรา นุ้ยบุตร", note: "มืออาชีพคนแรกของไทย" },
];

/** Executive committee as listed on thaigo.org on 26 Dec 2569; surnames follow the association's dan registry. */
export const COMMITTEE_CHECKED = "26 ธ.ค. 2569";
export const COMMITTEE_URL = "https://www.thaigo.org/%e0%b8%84%e0%b8%93%e0%b8%b0%e0%b8%81%e0%b8%a3%e0%b8%a3%e0%b8%a1%e0%b8%81%e0%b8%b2%e0%b8%a3%e0%b8%9a%e0%b8%a3%e0%b8%b4%e0%b8%ab%e0%b8%b2%e0%b8%a3%e0%b8%aa%e0%b8%a1%e0%b8%b2%e0%b8%84%e0%b8%a1%e0%b8%81/";
/** Only people without a dan number: dan holders are in HONOR_ROLL. Order set by the owner (26 Dec 2026): after president and อาจารย์ขวด, before the other dan holders. `photo`: "/honor/committee/<file>.webp", 4:5, allowed photos only. */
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

/** Founder's teacher, founder, president, อาจารย์ขวด. */
export const FIRST_ROW = 4;
