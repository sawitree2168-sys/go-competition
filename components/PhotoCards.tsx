/* eslint-disable @next/next/no-img-element -- athlete photos come from arbitrary storage URLs */

import {ResultsContent} from './ResultsPattern';
import {resultStory} from '@/lib/results-pattern';
import { DEFAULT_ATHLETE_PHOTO as DEFAULT_AVATAR } from "@/lib/athlete-photo.mjs";

/**
 * การ์ดรูปนักกีฬา (ครูเล็ก 30 Nov 2026, after the Super Series example): one card per player with a big
 * portrait. "results" = อันดับ #n (gold / silver / bronze for 1–3), ชนะ x, คะแนน · SOS; "roster" = who is
 * playing (ลำดับ #n, level). Photos carry data-athlete-photo so the panel's ซ่อนรูป switch hides them too.
 */
export type PhotoCard = {
  key: string; no: number; name: string; institution?: string | null; rank?: string | null; photo?: string | null;
  wins?: number; score?: string; sos?: string; withdrawn?: boolean;
};


/** Thai names wrap only between first name and surname, never inside a word. */
const words = (text: string) => text.split(/\s+/).map((w, i) => <span key={i} className="inline-block max-w-full whitespace-nowrap">{w}{"\u00a0"}</span>);

export default function PhotoCards({ items, mode }: { items: PhotoCard[]; mode: "results" | "roster" }) {
  if(mode === "results")return <ResultsContent story={resultStory('ผลการแข่งขัน','ผลการแข่งขัน',items.map(a=>({placing:a.no,go_id:'',athlete_id:null,full_name:a.name,institution:a.institution,photo:a.photo,withdrawn:a.withdrawn,wins:a.wins??0,wins_unknown:a.wins==null,losses_unknown:true,losses:0,byes:0,points:a.score==null?null:Number(a.score),sos:a.sos==null?null:Number(a.sos)})))} showControls={false} showHeading={false}/>;
  return (
    <ul className="grid grid-cols-2 gap-2.5 p-2.5 sm:grid-cols-3 sm:gap-4 sm:p-4 lg:grid-cols-4">
      {items.map((a) => {
        const top = undefined;
        return (
          <li key={a.key} className={`flex min-w-0 flex-col rounded-2xl border-2 bg-white p-2.5 shadow-[0_2px_8px_rgba(8,41,87,.06)] sm:p-3 ${top ? "border-[#e8c66a]" : "border-[#dbe5f2]"} ${a.withdrawn ? "opacity-60" : ""}`}>
            <div className="mb-2 flex items-center justify-between gap-1">
              <span className={`gt-num rounded-lg px-2 py-0.5 text-xs font-bold sm:text-sm ${top ?? "bg-[#eef3fa] text-[#0b3a7a]"}`}>
                {a.withdrawn ? "ถอนตัว" : `ลำดับ #${a.no}`}
              </span>
              {mode === "roster" && a.rank && <span className="rounded-full bg-[#eef3fa] px-2 py-0.5 text-xs font-bold text-[#0b3a7a]">{a.rank}</span>}
            </div>
            <div data-athlete-photo="true" className="mb-2 aspect-[4/5] overflow-hidden rounded-xl bg-[linear-gradient(180deg,#e9f1fb,#d5e3f4)]">
              <img src={a.photo || DEFAULT_AVATAR} alt="" loading="lazy"
                onError={(e) => { if (!e.currentTarget.src.endsWith(DEFAULT_AVATAR)) e.currentTarget.src = DEFAULT_AVATAR; }}
                className={`h-full w-full ${a.photo ? "object-cover" : "object-cover"}`} />
            </div>
            <p className="text-[15px] font-bold leading-snug text-[#0d2547] sm:text-base">{words(a.name)}</p>
            {a.institution && <p className="mt-0.5 break-words text-xs text-[#5b6f88] sm:text-sm">{a.institution}</p>}

          </li>
        );
      })}
    </ul>
  );
}
