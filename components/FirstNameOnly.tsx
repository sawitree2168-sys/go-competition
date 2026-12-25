import { thaiDate } from "@/lib/division-display";

/** ผลแข่งที่มีแต่ชื่อต้น: ข้อความตามที่ครูเล็กกำหนด 26 ธ.ค. 2569 */
export function FirstNameOnly({ title, date, division, name }: { title: string; date: string | null; division?: string; name: string }) {
  return <p className="break-words rounded-[14px] bg-[#fff3cf] px-3.5 py-3 text-lg leading-relaxed text-[#5c430c]">
    ในผลแข่งขันรายการ <b>{title}</b>{date ? <> วันที่ <b>{thaiDate(date)}</b></> : null}{division ? <> รุ่น <b>{division}</b></> : null} มีชื่อ <b className="inline-block max-w-full">“{name}”</b> แต่ไม่มีนามสกุล ช่วยยืนยันให้หน่อยนะคะ
  </p>;
}

export const isFirstNameOnly = (name?: string | null) => Boolean(name?.trim()) && !/\s/.test(name!.trim());
