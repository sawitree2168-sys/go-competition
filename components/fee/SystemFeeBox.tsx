import { baht } from "@/lib/register-form.mjs";

/** กรอบอธิบายยอดชำระ: ค่าสมัคร + ค่าดูแลระบบ (คนละครั้งเดียวต่องาน ไม่ว่าสมัครกี่รุ่น) */
export default function SystemFeeBox({ entry, system, className = "" }: { entry: number; system: number; className?: string }) {
  if (!(system > 0)) return null;
  return (
    <section aria-label="ยอดที่ต้องชำระ" className={`overflow-hidden rounded-2xl border-[3px] border-[#d5a42c] bg-white text-[#0b1f45] ${className}`}>
      <h2 className="bg-[#fff3cd] px-4 py-2.5 text-center text-lg font-bold">ยอดที่ต้องชำระ</h2>
      <div className="space-y-3 p-4">
        <dl className="space-y-1.5 text-lg">
          <div className="flex justify-between gap-3"><dt>ค่าสมัคร 1 รุ่น</dt><dd className="font-semibold">{baht(entry)}</dd></div>
          <div className="flex justify-between gap-3"><dt>ค่าดูแลระบบ</dt><dd className="font-semibold">{baht(system)}</dd></div>
          <div className="flex items-baseline justify-between gap-3 border-t-2 border-[#e3c477] pt-2"><dt className="font-bold">รวม</dt><dd className="text-3xl font-bold text-[#0b4fb3]">{baht(entry + system)}</dd></div>
        </dl>
        <div className="rounded-xl bg-[#eef4ff] p-3">
          <p className="font-bold">ค่าดูแลระบบ เก็บคนละ {system} บาท ต่อ 1 งานแข่ง</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>สมัคร 1 รุ่น: จ่าย {baht(entry + system)}</li>
            <li>สมัคร 2 รุ่น: จ่าย {baht(entry * 2 + system)} <span className="whitespace-nowrap">(ค่าระบบครั้งเดียว)</span></li>
            <li>ใช้ดูแลเว็บ การรับสมัคร ผลแข่ง และประวัตินักกีฬา</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
