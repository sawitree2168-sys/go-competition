import { baht } from "@/lib/register-form.mjs";

function Case({ title, note, rows, total }: { title: string; note?: string; rows: [string, React.ReactNode][]; total: number }) {
  return (
    <div className="p-4">
      <p className="text-lg font-bold">{title}{note && <span className="ml-2 inline-block rounded-full bg-[#c62828] px-2.5 py-0.5 text-sm font-bold text-white">{note}</span>}</p>
      <dl className="mt-1 space-y-1">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd className="font-semibold">{v}</dd></div>)}
        <div className="flex items-baseline justify-between gap-3 border-t border-[#e3c477] pt-1"><dt className="font-bold">ยอดชำระ</dt><dd className="text-2xl font-bold text-[#0b4fb3]">{baht(total)}</dd></div>
      </dl>
    </div>
  );
}

/** กรอบอธิบายยอดชำระ: ค่าสมัคร + ค่าดูแลระบบ (คนละครั้งเดียวต่องาน) และส่วนลดเมื่อสมัครเฟรนชิพครบ 2 รุ่น */
export default function SystemFeeBox({ entry, system, friendshipDiscount = 0, kyuSingle = false, className = "" }: { kyuSingle?: boolean; entry: number; system: number; friendshipDiscount?: number; className?: string }) {
  if (!(system > 0)) return null;
  return (
    <section aria-label="ยอดที่ต้องชำระ" className={`overflow-hidden rounded-2xl border-[3px] border-[#d5a42c] bg-white text-[#0b1f45] ${className}`}>
      <h2 className="bg-[#fff3cd] px-4 py-2.5 text-center text-xl font-bold">ยอดที่ต้องชำระ / คน</h2>
      <div className="divide-y-[3px] divide-[#f0dfae]">
        <Case title="สมัคร 1 รุ่น" rows={[["ค่าสมัคร", baht(entry)], ["ค่าดูแลระบบ", baht(system)]]} total={entry + system} />
        {friendshipDiscount > 0 && (
          <Case title="เฟรนชิพ 2 รุ่น" note={`ลด ${baht(friendshipDiscount)}`} total={entry * 2 - friendshipDiscount + system}
            rows={[["9×9 และ 13×13", <span key="p"><s className="mr-2 font-normal text-[#6b7a90]">{baht(entry * 2)}</s>{baht(entry * 2 - friendshipDiscount)}</span>], ["ค่าดูแลระบบ", baht(system)]]} />
        )}
        {!kyuSingle && <Case title={friendshipDiscount > 0 ? "รุ่นคิว + เฟรนชิพ 1 รุ่น" : "สมัคร 2 รุ่น"} rows={[["ค่าสมัคร 2 รุ่น", baht(entry * 2)], ["ค่าดูแลระบบ", baht(system)]]} total={entry * 2 + system} />}
      </div>
      {kyuSingle && (
        <ul className="list-disc space-y-1 border-t-[3px] border-[#f0dfae] py-3 pl-9 pr-4">
          <li><b>รุ่นคิว</b> สมัครได้คนละ 1 รุ่น</li>
          <li><b>เฟรนชิพ</b> สมัครได้ทั้ง 9×9 และ 13×13</li>
        </ul>
      )}
      <div className="bg-[#eef4ff] p-4">
        <p className="font-bold">ค่าดูแลระบบ {baht(system)} คืออะไร?</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>เก็บคนละ 1 ครั้งต่องาน สมัครกี่รุ่นก็ {baht(system)}</li>
          <li>ใช้ดูแลเว็บ การรับสมัคร ผลแข่ง และประวัตินักกีฬา</li>
        </ul>
      </div>
    </section>
  );
}
