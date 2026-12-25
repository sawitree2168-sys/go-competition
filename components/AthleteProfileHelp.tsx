import Link from "next/link";

/** หาโปรไฟล์ไม่เจอ: สั้นที่สุดเท่าที่ทำตามได้ (ครูเล็ก 25 ธ.ค. 2569) */
export default function AthleteProfileHelp({ signedIn = false, photo = false }: { signedIn?: boolean; photo?: boolean }) {
  return (
    <section id="athlete-profile-help" className="space-y-3 rounded-2xl border border-amber-400 bg-[var(--gt-surface,#fff)] p-4 sm:p-5">
      <h2 className="text-lg font-bold">{signedIn ? "ยังไม่เห็นโปรไฟล์นักกีฬา?" : "ไม่พบชื่อ?"}</h2>
      <ol className="list-decimal space-y-1.5 pl-5 text-base leading-relaxed">
        <li>ค้นด้วยชื่อจริงอย่างเดียว แล้วจดรหัส GO</li>
        <li>{signedIn ? "ออกจากระบบ แล้วเข้าใหม่ด้วยรหัส GO" : "เข้าสู่ระบบด้วยรหัส GO"}</li>
        <li>ไม่พบเลย กด “ยังไม่เคยแข่ง สมัครใหม่”</li>
      </ol>
      <div className="flex flex-wrap gap-2 text-base font-semibold">
        <Link href="/dan" className="inline-flex min-h-11 items-center rounded-xl bg-[#1653ac] px-3 text-white">ค้นหาชื่อ</Link>
        <Link href={photo ? "/login?next=/account/photo" : "/login?next=/account"} className="inline-flex min-h-11 items-center rounded-xl border border-blue-300 px-3">เข้าสู่ระบบ</Link>
        <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl border border-blue-300 px-3">ยังไม่เคยแข่ง สมัครใหม่</Link>
      </div>
    </section>
  );
}
