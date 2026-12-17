"use client";
import {useEffect,useState,useMemo} from "react";
import Link from "next/link";
import {publicDb} from "@/app/tournaments/[id]/_ui/data";
import {fmtScore,thaiDate} from "@/lib/elo-admin.mjs";
// One call for the whole published snapshot (names resolved in the database) — never reads draft tables.
// Dan holders are left out: this is the kyu ranking, and dan levels use the association's GAT POINT (same rule as the profile card).
type Level={label:string;kyu:number|null;source:string}|null;
type Row={go_id:string;name:string;score_q:number;published_at:string;is_dan:boolean;level:Level};
const norm=(s:string)=>s.toLowerCase().replace(/[\s\u200b-\u200d\ufeff-]+/g,"");
export default function EloRanking(){
 const [all,setAll]=useState<Row[]|null>(null),[error,setError]=useState(false),[q,setQ]=useState(""),[level,setLevel]=useState("all"),[page,setPage]=useState(1);
 useEffect(()=>{let live=true;const db=publicDb();if(!db){queueMicrotask(()=>{if(live)setError(true);});return;}
  void Promise.resolve(db.rpc("gt_public_elo_ranking_v1")).then(({data,error})=>{if(!live)return;if(error||!Array.isArray(data))setError(true);else setAll(data as Row[]);}).catch(()=>{if(live)setError(true);});
  return()=>{live=false;};},[]);
 const rows=useMemo(()=>all?.filter(r=>!r.is_dan)??null,[all]);
 const danCount=(all?.length??0)-(rows?.length??0);
 const ranked=useMemo(()=>{const list=rows??[];return list.map((r,i)=>({...r,rank:list.findIndex(x=>x.score_q===r.score_q)+1||i+1,levelLabel:r.level?.label??"ไม่ระบุ",name:r.name||r.go_id}));},[rows]);
 const levels=useMemo(()=>[...new Set(ranked.map(r=>r.levelLabel))].sort((a,b)=>(parseInt(b)||99)-(parseInt(a)||99)||a.localeCompare(b,"th")),[ranked]);
 const filtered=ranked.filter(r=>(level==="all"||r.levelLabel===level)&&(!q.trim()||norm(r.name+" "+r.go_id).includes(norm(q))));
 const pages=Math.max(1,Math.ceil(filtered.length/30)),current=Math.min(page,pages);
 return <section className="mx-auto max-w-5xl space-y-4 p-3 text-[#12376b] sm:p-5">
 <header className="rounded-2xl border-2 border-[#d4a634] bg-[#12376b] p-5 text-white"><h1 className="text-2xl font-bold text-[#ffe08a]">อันดับคะแนน ELO Rating</h1><p className="mt-2">ระดับคิว · คะแนนที่ได้รับอนุมัติให้เผยแพร่เท่านั้น</p><p className="mt-2 text-sm">ไม่ใช่อันดับ GAT POINT · คะแนนยังไม่ครบทุกรายการ ใช้ดูพัฒนาการ ไม่ใช้กำหนดรุ่น · ขึ้นระดับเมื่อได้ที่ 1–3 หรือสอบวัดระดับฝีมือผ่าน เท่านั้น</p></header>
 {error?<p role="alert" className="rounded-xl border bg-white p-4">โหลดข้อมูลไม่สำเร็จ กรุณาเปิดหน้าใหม่</p>:rows===null?<p role="status">กำลังโหลด…</p>:rows.length===0?<div className="rounded-xl border border-[#c9daee] bg-white p-6 text-center"><h2 className="font-bold">ยังไม่มีคะแนน ELO ที่เผยแพร่</h2><p className="mt-2 text-sm">อันดับจะปรากฏหลังผู้ดูแลอนุมัติชุดคะแนน</p></div>:<>
 <div className="grid grid-cols-2 gap-2 rounded-xl border bg-white p-4"><div><p className="text-sm">นักกีฬาระดับคิวในอันดับ</p><b className="text-2xl">{rows.length}</b></div><div><p className="text-sm">อัปเดตล่าสุด</p><b>{thaiDate(rows[0].published_at)}</b></div></div>
 <div className="flex flex-wrap gap-2"><input aria-label="ค้นหานักกีฬา" type="search" value={q} onChange={e=>{setQ(e.target.value);setPage(1);}} placeholder="ชื่อ หรือ GO ID" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#b7cbe4] bg-white px-3"/><select aria-label="ระดับปัจจุบัน" value={level} onChange={e=>{setLevel(e.target.value);setPage(1);}} className="min-h-11 rounded-xl border border-[#b7cbe4] bg-white px-3"><option value="all">ทุกระดับ</option>{levels.map(l=><option key={l}>{l}</option>)}</select></div>
 <p className="text-sm">พบ {filtered.length} คน · คะแนนเท่ากันใช้อันดับเดียวกัน{danCount>0&&<> · ผู้มีระดับดั้ง {danCount} คนไม่แสดงในอันดับคิว (ระดับดั้งใช้ GAT POINT ของสมาคม)</>}</p>
 <div className="overflow-hidden rounded-xl border border-[#a7c2e2] bg-white"><table className="w-full table-fixed text-left text-sm sm:text-base"><thead className="bg-[#12376b] text-white"><tr><th className="w-12 p-2 text-center">อันดับ</th><th className="p-2">นักกีฬา</th><th className="w-20 p-2 text-right sm:w-28">คะแนน</th><th className="w-20 p-2 text-center sm:w-28">ระดับปัจจุบัน</th></tr></thead><tbody>{filtered.slice((current-1)*30,current*30).map(r=><tr key={r.go_id} className="border-b border-[#c9daee] even:bg-[#eef5ff]"><td className="p-2 text-center font-bold">{r.rank}</td><td className="break-words p-2"><Link className="font-bold underline" href={"/athletes/history/"+encodeURIComponent(r.go_id)}>{r.name}</Link>{r.name!==r.go_id&&<p className="text-xs">{r.go_id}</p>}</td><td className="p-2 text-right font-bold tabular-nums">{fmtScore(r.score_q/4)}</td><td className="p-2 text-center text-xs sm:text-sm">{r.levelLabel}</td></tr>)}</tbody></table></div>
 <div className="flex items-center justify-between"><button type="button" disabled={current===1} onClick={()=>setPage(current-1)} className="min-h-11 rounded-lg border px-3 disabled:opacity-40">ก่อนหน้า</button><span>{current} / {pages}</span><button type="button" disabled={current>=pages} onClick={()=>setPage(current+1)} className="min-h-11 rounded-lg border px-3 disabled:opacity-40">ถัดไป</button></div></>}
 <Link href="/elo-rating" className="underline">กติกาและวิธีคำนวณ ELO</Link></section>;
}
