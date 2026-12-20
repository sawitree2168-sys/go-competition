"use client";

import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { portalError } from "@/lib/institution-portal.mjs";
import { inputCls } from "./bits";

type Inst = { name: string; academy_id: string | null; entrants: number };
type Kind="school"|"academy"|"solo";
const KINDS:[Kind,string,string,string][]=[
 ["school","🎒","ครูโรงเรียน","พานักเรียนมาแข่ง ดูผลและทำรายงานส่งโรงเรียน"],
 ["academy","🏫","ครู / เจ้าของสถาบัน","ดูแลนักเรียนในสถาบันสอนหมากล้อม"],
 ["solo","👩‍🏫","ครูอิสระ","สอนเอง ไม่ได้สังกัดที่ไหน"],
];
export default function Join({ onJoined, onCancel }: { admin: boolean; onJoined:(id:string)=>void; onCancel?:()=>void }) {
  const [q,setQ]=useState("");
  const [list,setList]=useState<Inst[]|null>(null);
  const [selected,setSelected]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [kind,setKind]=useState<Kind>("school");
  const school=kind==="school",word=school?"โรงเรียน":"สถาบัน";
  const createCoach=async()=>{
    if(busy)return;
    setBusy(true);setError("");setMessage("");
    const db=staffDb();
    if(!db){setBusy(false);setError("ระบบยังไม่พร้อมใช้งาน");return;}
    const {data,error:err}=await db.rpc("gt_my_coach_workspace_v1");
    setBusy(false);
    if(err||!data?.ok){setError(data?.error==="EMAIL_UNVERIFIED"?"กรุณายืนยันบัญชีอีเมลก่อนเปิดพื้นที่ครูอิสระ":"เปิดพื้นที่ครูอิสระไม่สำเร็จ กรุณาลองใหม่");return;}
    onJoined(data.academy_id);
  };
  useEffect(()=>{
    let active=true;
    const t=setTimeout(async()=>{
      const db=staffDb();if(!db)return;
      const {data,error:err}=await db.rpc("gt_institutions_v1",{p_query:q.trim()||null});
      if(active)setList(err?[]:(data??[]) as Inst[]);
    },q?300:0);
    return()=>{active=false;clearTimeout(t);};
  },[q]);
  // The institution given at sign-up (invite link) is already filled in.
  useEffect(()=>{
    let active=true;
    void staffDb()?.auth.getSession().then(({data})=>{const m=data.session?.user.user_metadata;const name=String(m?.institution??"").trim();if(!active||onCancel)return;if(name)setQ(v=>v||name);if(m?.teacher_kind==="owner")setKind("academy");else if(m?.teacher_kind==="coach")setKind(name?"academy":"solo");});
    return()=>{active=false;};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  },[]);
  const typed=q.trim().replace(/\s+/g," ");
  const existing=list?.find(a=>a.name.toLocaleLowerCase()===typed.toLocaleLowerCase());
  const exact=existing?.academy_id?existing.name:"";
  useEffect(()=>{if(exact)queueMicrotask(()=>setSelected(v=>v||exact));},[exact]);
  const knownName=Boolean(list?.some(a=>a.name===selected));
  const isExisting=Boolean(list?.find(a=>a.name===selected)?.academy_id);
  const join=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(!selected||busy||message)return;
    setBusy(true);setError("");
    try{
      const db=staffDb();if(!db)throw Error("ระบบยังไม่พร้อม กรุณาลองใหม่");
      const {data,error:err}=await db.rpc("gt_academy_join_v1",{p_name:selected,p_role:knownName?"teacher":"manager"});
      if(err||!data?.ok) {
        const reason=data?.error==="EMAIL_UNVERIFIED"?"กรุณายืนยันอีเมลของบัญชีก่อน":data?.error==="REVOKED"?"บัญชีนี้ถูกยกเลิกสิทธิ์สถาบันแล้ว":portalError(data?.error);
        setError(reason);return;
      }
      if(data.status==="pending"){
        setMessage(`ส่งคำขอเข้าร่วม “${selected}” สำเร็จแล้ว · ไม่ต้องกดสมัครซ้ำ หากสถาบันมีเจ้าของที่ยืนยันแล้ว เจ้าของสามารถอนุมัติครูได้เอง ส่วนชื่อสถาบันเดิมที่ยังไม่มีเจ้าของยืนยันจะต้องตรวจสอบสิทธิ์ก่อน`);
        return;
      }
      setMessage("เข้าใช้งานได้แล้ว");
      onJoined(data.academy_id);
    }catch(x){setError(x instanceof Error?x.message:"เชื่อมต่อไม่สำเร็จ กรุณาลองอีกครั้ง");}
    finally{setBusy(false);}
  };
  return <div className="mx-auto max-w-2xl py-5">
    <form onSubmit={join} className="space-y-5 rounded-2xl border-2 border-[#b7cdeb] bg-white p-5 shadow-md sm:p-7">
      <div className="rounded-xl border-b-4 border-[#e6ba5e] bg-[#0864c5] p-5 text-white">
        <h1 className="text-2xl font-bold">คุณครูสอนที่ไหน?</h1>
        <p className="mt-1 text-base">ทำครั้งเดียว แล้วดูผลของนักเรียนได้ทันที ไม่ต้องมีโปรไฟล์นักกีฬา</p>
      </div>
      <div role="radiogroup" aria-label="ประเภทคุณครู" className="grid gap-2 sm:grid-cols-3">
        {KINDS.map(([k,icon,title,sub])=><button key={k} type="button" role="radio" aria-checked={kind===k} onClick={()=>{setKind(k);setError("");}}
          className={`flex min-h-16 items-center gap-3 rounded-xl border-2 px-3 py-2 text-left sm:block sm:py-3 ${kind===k?"border-[#d7a42f] bg-[#fff8e3]":"border-[#c6d9ef] bg-white"}`}>
          <span className="text-2xl" aria-hidden="true">{icon}</span><span><b className="block text-base">{title}</b><span className="block text-sm text-[#3d5576]">{sub}</span></span></button>)}
      </div>
      {kind==="solo"?<>
        <p className="rounded-xl bg-[#edf5ff] p-3 text-base text-[#345778]">เปิดพื้นที่ของตัวเอง แล้วเพิ่มนักเรียนด้วยชื่อหรือรหัส GO ไม่เปลี่ยนชื่อสังกัดของนักเรียนในการแข่งขัน</p>
        {error&&<p role="alert" className="rounded-xl border border-[#eeb0b0] bg-[#fff2f2] p-3 text-sm text-[#aa2222]">{error}</p>}
        <button type="button" disabled={busy} onClick={()=>void createCoach()} className="min-h-14 w-full rounded-xl bg-[#0c61c3] px-5 text-lg font-bold text-white disabled:opacity-60">{busy?"กำลังเปิด…":"เปิดพื้นที่ครูอิสระ"}</button>
      </>:<>
      <label htmlFor="institute-search" className="block font-bold">ชื่อ{word}
       <input id="institute-search" type="search" value={q} onChange={e=>{setQ(e.target.value);setSelected("");setMessage("");}} className={`${inputCls} mt-2 border-2 border-[#b7cdeb]`} placeholder={school?"พิมพ์ชื่อโรงเรียน":"พิมพ์ชื่อสถาบันที่สอน"} autoComplete="off"/>
      </label>
      <div role="radiogroup" aria-label={`เลือก${word}`} className="max-h-72 space-y-2 overflow-y-auto">
        {list===null?<p role="status" className="text-sm">กำลังค้นหารายชื่อ…</p>:<>
          {list.map(i=><label key={i.name} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${selected===i.name?"border-[#0e67cb] bg-[#e9f3ff]":"border-[#d4e1f3]"}`}>
            <input type="radio" name="academy" checked={selected===i.name} onChange={()=>setSelected(i.name)} className="h-5 w-5 accent-[#0e67cb]"/>
            <span className="min-w-0 flex-1 font-semibold">{i.name}</span>
            {i.entrants>0&&<span className="text-xs text-[#526a89]">{i.entrants} นักกีฬา</span>}
          </label>)}
          {typed.length>=2&&!existing&&<label className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-3 ${selected===typed?"border-[#0e67cb] bg-[#e9f3ff]":"border-[#dfc67a]"}`}>
            <input type="radio" name="academy" checked={selected===typed} onChange={()=>setSelected(typed)} className="h-5 w-5 accent-[#0e67cb]"/>
            <span>+ เพิ่ม{word}ใหม่: <b>{typed}</b></span>
          </label>}
        </>}
      </div>
      <p className="rounded-xl bg-[#edf5ff] p-3 text-sm text-[#345778]">{isExisting?
        "กดยืนยันแล้วเข้าใช้งานได้ทันที":
        knownName ? "พบชื่อนี้ในผลการแข่งขันเดิม กดยืนยันแล้วจะเห็นนักเรียนที่เคยลงแข่งในชื่อนี้" :
        selected ? `${word}ใหม่ในระบบ กดยืนยันแล้วเพิ่มนักเรียนได้ที่เมนู “นักกีฬา”` : `เลือกชื่อ${word}จากรายการ ถ้าไม่มี พิมพ์ชื่อเต็มแล้วกดเพิ่มใหม่`}</p>
      {message&&<div role="status" aria-live="polite" className="rounded-xl border-2 border-[#81c5a5] bg-[#effaf4] p-4 text-[#1a6039]"><b>✓ บันทึกสำเร็จ</b><p className="mt-1 text-sm">{message}</p></div>}
      {error&&<p role="alert" className="rounded-xl border border-[#eeb0b0] bg-[#fff2f2] p-3 text-sm text-[#aa2222]">{error}</p>}
      <button type="submit" disabled={!selected||busy||Boolean(message)} className="min-h-14 w-full rounded-xl bg-[#0c61c3] px-5 text-lg font-bold text-white disabled:opacity-60">{busy?"กำลังบันทึก…":message?"ส่งคำขอแล้ว":"ยืนยันและไปต่อ"}</button>
      </>}
      {onCancel&&<button type="button" onClick={onCancel} className="min-h-11 w-full text-sm font-semibold text-[#0a58b2] underline">กลับหน้าสถาบัน</button>}
    </form>
  </div>;
}
