"use client";

// หน้าตรวจดีไซน์ "สมัครแข่งขันหลายคน" ด้วยข้อมูลตัวอย่าง: nothing is saved or sent.
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import Apply from "../../_ui/Apply";
import type { Overview } from "../../_ui/bits";
import type { Sample } from "../../_ui/GroupApply";

const student = (id: string, name: string, rank: string | null) => ({ id, name, rank, nickname: null, photo: null, go_id: null, added: true });
const ov: Overview = {
  academy: { id: "sample", name: "สถาบันตัวอย่าง" }, access: "active", role: "manager", records: [], tracking: [],
  students: [student("1", "นักเรียน ตัวอย่างหนึ่ง", "5 คิว"), student("2", "นักเรียน ตัวอย่างสอง", "11 คิว"), student("3", "นักเรียน ตัวอย่างสาม", "15 คิว"),
    student("4", "นักเรียน ตัวอย่างสี่", "3 คิว"), student("5", "นักเรียน ตัวอย่างห้า", "8 คิว"), student("6", "นักเรียน ตัวอย่างหก", null)],
};
const names: [string, number][] = [["1–2 คิว", 32], ["3–4 คิว", 20], ["5–6 คิว", 12], ["7–8 คิว", 0], ["9–12 คิว", 9], ["เฟรนชิพ 9×9", 40], ["เฟรนชิพ 13×13", 44]];
const sample: Sample = {
  events: [{ id: "sample", title: "ZEER GO KYU WAR 2027 GO@LOVE", date: "2027-02-14", close: "2027-02-09", system_fee: 30, pair_discount: 200, kyu_single: true,
    divisions: names.map(([name], i) => ({ id: `d${i}`, name, fee: 500, seats: 32 })) }],
  pay: { bank_name: "ธนาคารตัวอย่าง", account_name: "ชื่อบัญชีตัวอย่าง", account_number: "000-0-00000-0", qr_url: null },
  seats: Object.fromEntries(names.map(([, left], i) => [`d${i}`, left])),
};

export default function ApplyPreview() {
  return (
    <Shell wide>
      <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar current="/institution" /></div>
      <main className="mx-auto max-w-3xl space-y-4 px-3 pb-10 pt-4 sm:px-4">
        <p role="status" className="rounded-xl border-2 border-[#e0bf72] bg-[#fff9e8] px-4 py-3 text-sm font-semibold text-[#745018]">หน้าตัวอย่าง ลองกดได้ ไม่มีการส่งใบสมัครจริง</p>
        <Apply ov={ov} apps={[]} canEdit reload={async () => {}} sample={sample} />
      </main>
    </Shell>
  );
}
