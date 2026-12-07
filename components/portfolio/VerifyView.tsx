/** QR verification result (presentation only; data shape = gt_portfolio_verify_v1). Plain until the design arrives. */
export type VerifyData = { ok: true; created_at: string; fingerprint: string; note: string;
  athlete: { id: string; go_id: string | null; name: string; level: { label?: string | null; dan_number?: number | null } | null };
  events: { title: string; date: string | null; division: string; wins: number; losses: number; draws: number; placing: { place: number; players: number } | null }[];
  certificates: { title: string; date: string | null; division: string; kind: string; pos: number | null; medal: string | null; number: string | null }[] };

const thDate = (d: string | null) => d ? new Date(`${d.slice(0, 10)}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "—";
const MEDAL: Record<string, string> = { gold: "เหรียญทอง", silver: "เหรียญเงิน", bronze: "เหรียญทองแดง" };
const award = (c: VerifyData["certificates"][number]) => c.medal ? MEDAL[c.medal] ?? c.medal : c.pos ? `อันดับ ${c.pos}` : c.kind === "participation" ? "เข้าร่วมการแข่งขัน" : c.kind;
const FAIL: Record<string, string> = {
  REVOKED: "เจ้าของเอกสารปิดลิงก์ตรวจสอบนี้แล้ว หรือลิงก์ไม่ถูกต้อง", INVALID: "ลิงก์ตรวจสอบไม่ถูกต้อง",
  NOT_READY: "ระบบตรวจสอบยังไม่เปิดใช้งาน", NOT_CONFIGURED: "ระบบยังไม่ได้ตั้งค่า", ERROR: "ตรวจสอบไม่สำเร็จ ลองใหม่อีกครั้ง",
};

export default function VerifyView({ data }: { data: VerifyData | { ok: false; error: string } }) {
  if (!data.ok) return <section className="grid gap-2 rounded-xl border border-red-200 bg-red-50 p-4" data-verify="fail">
    <h1 className="text-lg font-bold text-red-900">ตรวจสอบเอกสารไม่ได้</h1><p className="text-red-800">{FAIL[data.error] ?? FAIL.ERROR}</p></section>;
  const w = data.events.reduce((s, e) => s + Number(e.wins), 0), l = data.events.reduce((s, e) => s + Number(e.losses), 0);
  return <div className="grid gap-4" data-verify="ok">
    <section className="grid gap-1 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="font-bold text-emerald-800">✓ เอกสารนี้สร้างจากระบบ GO TOURNAMENT</p>
      <h1 className="text-xl font-bold text-[#0a1f4d]">{data.athlete.name}</h1>
      <p className="text-sm text-[#3f5677]">รหัส GO {data.athlete.go_id ?? "—"} · ระดับฝีมือ {data.athlete.level?.label ?? "ยังไม่ระบุ"}</p>
      <p className="text-sm text-[#3f5677]">สร้างเอกสารเมื่อ {new Date(data.created_at).toLocaleString("th-TH", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Bangkok" })} · รหัสตรวจสอบ {data.fingerprint.slice(0, 12)}</p>
      <p className="text-sm text-[#3f5677]">ข้อมูล ณ วันที่สร้าง: {new Set(data.events.map((e) => e.title + e.date)).size} รายการ · ชนะ {w} แพ้ {l} กระดาน</p>
    </section>
    <section className="grid gap-2 rounded-xl border border-[#c9d7ea] bg-white p-4"><h2 className="font-bold text-[#0a1f4d]">ผลการแข่งขันที่ตรวจสอบแล้ว</h2>
      <ul className="grid gap-1 text-sm">{data.events.map((e, i) => <li key={i} className="rounded-lg border border-[#e1e9f4] p-2"><b className="text-[#0a1f4d]">{e.title}</b><br />
        <span className="text-[#3f5677]">{thDate(e.date)} · {e.division} · ชนะ {e.wins} แพ้ {e.losses}{Number(e.draws) ? ` เสมอ ${e.draws}` : ""}{e.placing ? ` · อันดับ ${e.placing.place}/${e.placing.players}` : ""}</span></li>)}</ul></section>
    {data.certificates.length > 0 && <section className="grid gap-2 rounded-xl border border-[#c9d7ea] bg-white p-4"><h2 className="font-bold text-[#0a1f4d]">ใบประกาศในระบบ</h2>
      <ul className="grid gap-1 text-sm">{data.certificates.map((c, i) => <li key={i} className="rounded-lg border border-[#e1e9f4] p-2"><b className="text-[#0a1f4d]">{c.title}</b><br />
        <span className="text-[#3f5677]">{c.division} · {award(c)}{c.number ? ` · เลขที่ ${c.number}` : ""}</span></li>)}</ul></section>}
    <p className="text-xs text-[#5b6f8c]">{data.note} · ข้อมูลที่ผู้สมัครกรอกเองและภาพกิจกรรมไม่แสดงในหน้านี้</p>
  </div>;
}
