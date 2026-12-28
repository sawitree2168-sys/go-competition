import type { HonorPerson } from "@/lib/honor-roll";
import GoldPath from "./GoldPath";

/** Profile header of a person on the honour page: dan number, level and key year. Never win/loss. */
export function HonorFacts({ p }: { p: HonorPerson }) {
  const cells: [string, string][] = [[String(p.danNo), "เลขดั้ง"], [p.dan.split(" ")[0], p.dan.includes("เพชร") ? "ดั้งเพชร" : "ดั้ง"], ...(p.year ? [p.year] : [])];
  return (
    <div className="mt-3 lg:mt-0">
      {p.first && <p className="mb-2.5 border-y border-white/30 py-1.5 text-center text-[clamp(15px,4.5vw,19px)] font-bold text-[#ffe08a]">{p.first}</p>}
      <div className={`grid gap-2 text-center ${cells.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {cells.map(([v, t]) => <div key={t} className="rounded-xl bg-white py-2"><b className="block text-[26px] leading-tight tabular-nums text-[#0f3570]">{v}</b><span className="text-[13px] font-bold text-[#41556f]">{t}</span></div>)}
      </div>
    </div>
  );
}

export function HonorStory({ p }: { p: HonorPerson }) {
  if (!p.story) return null;
  return (
    <div id="honor-story" className="scroll-mt-4 space-y-3 lg:space-y-5">
      <section aria-labelledby="honor-story-title" className="rounded-2xl border-[3px] border-[#e3b84a] bg-gradient-to-b from-[#fffdf6] to-[#fff3d2] p-4 lg:p-6">
        <h2 id="honor-story-title" className="text-lg font-bold text-[#7a5200] lg:text-xl">เรื่องราวของท่าน</h2>
        <p className="mt-1 text-[16px] leading-[1.8] text-[#102c5d] lg:text-lg">{p.story}</p>
      </section>
      {p.path && <GoldPath id="honor-path" title="เส้นทางของท่าน" steps={p.path} />}
    </div>
  );
}
