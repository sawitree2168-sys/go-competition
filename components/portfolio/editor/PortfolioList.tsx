"use client";
/**
 * My portfolios (owner only). Plain layout on purpose: the visual design is waiting for the owner's Design Reference;
 * every rule lives in lib/portfolio/* and the database, so this file can be restyled or replaced freely.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { portfolioApi, type PortfolioSummary } from "@/lib/portfolio/api";
import { EDU_LEVELS, LIMITS, PURPOSES, type Purpose } from "@/lib/portfolio/constants";
import { errorText } from "./texts";

export default function PortfolioList() {
  const router = useRouter();
  const [list, setList] = useState<PortfolioSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<Purpose>("sports_quota");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await portfolioApi.list();
    if (r.ok) { setList(r.portfolios); setError(null); } else { setList([]); setError(r.error); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    setBusy(true);
    const p = PURPOSES.find((x) => x.id === purpose)!;
    const r = await portfolioApi.save(null, { title: `Portfolio · ${p.label}`, purpose, settings: { show_institution: true } }, 0);
    setBusy(false);
    if (r.ok) router.push(`/account/portfolio/${r.id}`); else setError(r.error);
  };
  const remove = async (x: PortfolioSummary) => {
    if (!window.confirm(`ลบ "${x.title}" ใช่ไหม? เอกสารที่สร้างแล้วและลิงก์ QR จะยังตรวจสอบได้จนกว่าจะปิดลิงก์`)) return;
    const r = await portfolioApi.remove(x.id);
    if (r.ok) void load(); else setError(r.error);
  };

  return <div className="grid gap-4" data-portfolio-list>
    <header className="grid gap-1">
      <Link href="/account" className="text-sm font-semibold text-[#0754b8]">← บัญชีของฉัน</Link>
      <h1 className="text-xl font-bold text-[#0a1f4d]">พอร์ตนักกีฬา (Athlete Portfolio)</h1>
      <p className="text-sm text-[#3f5677]">สร้างแฟ้มผลงานจากผลการแข่งขันที่ระบบตรวจสอบแล้ว เลือกผลงาน ภาพ และใบประกาศ แล้วดาวน์โหลดเป็น PDF ขนาด A4</p>
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorText(error)}
      {error === "SIGNED_OUT" && <> · <Link href="/login?next=/account/portfolio" className="font-bold underline">เข้าสู่ระบบ</Link></>}</p>}

    {error !== "SIGNED_OUT" && error !== "NO_ATHLETE" && <section className="grid gap-2 rounded-xl border border-[#c9d7ea] bg-white p-4">
      <h2 className="font-bold text-[#0a1f4d]">สร้างพอร์ตใหม่</h2>
      <label className="grid gap-1 text-sm">วัตถุประสงค์
        <select value={purpose} onChange={(e) => setPurpose(e.target.value as Purpose)} className="min-h-11 rounded-lg border border-[#94b2d7] px-2">
          {PURPOSES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <button type="button" onClick={create} disabled={busy || (list?.length ?? 0) >= LIMITS.portfolios}
        className="min-h-11 rounded-lg bg-[#0754b8] px-4 font-bold text-white disabled:opacity-50">{busy ? "กำลังสร้าง…" : "สร้างพอร์ต"}</button>
      <small className="text-[#3f5677]">สร้างได้สูงสุด {LIMITS.portfolios} พอร์ต เช่น แยกตามโรงเรียนที่สมัคร</small>
    </section>}

    <section className="grid gap-2" aria-label="พอร์ตของฉัน">
      {list === null ? <p className="text-sm text-[#3f5677]">กำลังโหลด…</p>
        : list.length === 0 ? (!error && <p className="text-sm text-[#3f5677]">ยังไม่มีพอร์ต</p>)
        : list.map((x) => <article key={x.id} className="grid gap-2 rounded-xl border border-[#c9d7ea] bg-white p-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <b className="block truncate text-[#0a1f4d]">{x.title}</b>
            <span className="text-sm text-[#3f5677]">{PURPOSES.find((p) => p.id === x.purpose)?.label}
              {x.edu_level ? ` · ${EDU_LEVELS.find((l) => l.id === x.edu_level)?.label ?? ""}${x.target_grade ? ` ${x.target_grade}` : ""}` : ""}
              {x.school_name ? ` · ${x.school_name}` : ""}</span>
            <small className="block text-[#5b6f8c]">แก้ไขล่าสุด {new Date(x.updated_at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })} · สร้างเอกสารแล้ว {x.exports} ครั้ง</small>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link href={`/account/portfolio/${x.id}`} className="grid min-h-11 place-items-center rounded-lg bg-[#0754b8] px-4 font-bold text-white">แก้ไข / ดาวน์โหลด</Link>
            <button type="button" onClick={() => remove(x)} className="min-h-11 rounded-lg border border-[#94b2d7] px-4 text-[#7d1d15]">ลบ</button>
          </div>
        </article>)}
    </section>
  </div>;
}
