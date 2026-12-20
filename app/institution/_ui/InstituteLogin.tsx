"use client";
import InstitutionGuide from "./InstitutionGuide";
import Link from "next/link";
import ResendConfirm from "@/app/login/_ui/ResendConfirm";
import { callEasy } from "@/lib/easy-auth.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { staffDb, setRemember } from "@/app/organizer/_lib/staff";

export default function InstituteLogin({onSuccess}:{onSuccess:()=>Promise<void>}){
  const [user,setUser]=useState("");
  const [password,setPassword]=useState("");
  const [visible,setVisible]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [unconfirmed,setUnconfirmed]=useState("");
  const [institutes,setInstitutes]=useState<string[]>([]);
  const [listOpen,setListOpen]=useState(false);
  const [picked,setPicked]=useState("");
  const passwordRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    let alive=true;
    const db=staffDb();
    if(!db)return;
    db.rpc("gt_institution_login_list_v1").then(({data})=>{
      if(alive&&Array.isArray(data))setInstitutes(data.map((r:{name:string})=>r.name).filter(Boolean));
    });
    return()=>{alive=false;};
  },[]);
  const norm=(t:string)=>t.toLowerCase().replace(/[\s.\-_()]/g,"");
  const shown=useMemo(()=>{
    const q=norm(picked?"":user);
    return q?institutes.filter(n=>norm(n).includes(q)):institutes;
  },[institutes,user,picked]);
  const pick=(name:string)=>{setUser(name);setPicked(name);setListOpen(false);setError("");setTimeout(()=>passwordRef.current?.focus(),0);};
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(busy)return;
    setError("");setUnconfirmed("");
    const db=staffDb();
    if(!db){setError("ระบบยังไม่พร้อมใช้งาน กรุณาลองใหม่");return;}
    if(!user.trim()||!password){setError("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน");return;}
    setBusy(true);
    try{
      setRemember(true);
      const name=/^go\s*master$/i.test(user.trim())?"gomaster":user.trim().toLowerCase();
      if(name.includes("@")){
        const {error:err}=await db.auth.signInWithPassword({email:name,password});
        if(err&&/not confirmed/i.test(err.message)){setUnconfirmed(name);throw Error("ยังไม่ได้ยืนยันอีเมล กรุณากดลิงก์ยืนยันในอีเมลที่ได้รับ");}
        if(err)throw Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
      }else{
        if(name.length<2||name.length>160){setError("กรุณากรอกชื่อสถาบัน ชื่อผู้ใช้ หรืออีเมล");return;}
        const central=await callEasy("login",{identifier:user.trim(),password});
        if(central.ok&&central.data?.session){
          const {error:err}=await db.auth.setSession(central.data.session);
          if(err)throw Error("เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");
        }else if(!central.ok&&[401,404].includes(central.status)){
          const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
          const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
          if(!url||!key)throw Error("ระบบยังไม่พร้อมใช้งาน");
          const response=await fetch(`${url}/functions/v1/staff-username-login`,{
            method:"POST",headers:{"content-type":"application/json",apikey:key},
            body:JSON.stringify({username:name,password})
          });
          const data=await response.json();
          if(!response.ok||!data.session)throw Error("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
          const {error:err}=await db.auth.setSession(data.session);
          if(err)throw Error("เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");
  
        }else{
          throw Error(central.data?.need_create?"บัญชีนี้ยังไม่ได้สมัครเข้าร่วมสถาบัน กรุณากด “ยังไม่มีบัญชี สมัครที่นี่”":central.data?.message||"เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");
        }
      }
      await onSuccess();
    }catch(err){setError(err instanceof Error?err.message:"เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่");}
    finally{setBusy(false);}
  };
  return <section className="mx-auto max-w-xl overflow-hidden rounded-2xl border-2 border-[#b8cde8] bg-white shadow-lg">
    <div className="border-b-4 border-[#efc663] bg-[linear-gradient(110deg,#084caa,#003d96_55%,#042361)] px-6 py-6 text-white">
      <p className="text-sm text-[#ffdf8c]">GO TOURNAMENT · สถาบัน</p>
      <h1 className="mt-1 text-3xl font-bold">เข้าสู่ระบบครูและสถาบัน</h1>
      <p className="mt-2 text-sm">ดูผลของนักเรียนทุกคนในหน้าเดียว</p>
    </div>
    <form onSubmit={submit} className="space-y-4 p-5 sm:p-7">
      <div className="rounded-xl border border-[#c3d5ec] bg-[#edf5ff] p-3 text-sm text-[#284d7b]">
        <p><b>ครูโรงเรียน ครูสถาบัน ครูอิสระ</b> ใช้บัญชีของตัวเอง ไม่ต้องมีโปรไฟล์นักกีฬา</p>
        <p className="mt-1"><b>มีบัญชีนักกีฬาอยู่แล้ว</b> ใช้บัญชีนั้นได้เลย ไม่ต้องสมัครใหม่</p>
      </div>
      <div className="relative">
        <label htmlFor="institute-user" className="block text-base font-semibold">อีเมล / ชื่อนักกีฬา / รหัส GO / ชื่อสถาบัน</label>
        <div className="mt-2 flex overflow-hidden rounded-xl border-2 border-[#acc5e7] bg-white focus-within:border-[#1e72d4]">
          <input id="institute-user" role="combobox" aria-expanded={listOpen} aria-controls="institute-list" aria-autocomplete="list"
            autoComplete="username" autoCapitalize="none" spellCheck={false} value={user}
            onChange={e=>{setUser(e.target.value);setPicked("");setListOpen(true);}}
            onFocus={()=>setListOpen(!!user.trim())} onBlur={()=>setTimeout(()=>setListOpen(false),150)}
            placeholder="พิมพ์ หรือแตะ ▼ เลือกสถาบัน" className="min-h-14 min-w-0 flex-1 px-4 text-lg text-[#133b70]" />
          <button type="button" aria-label="เปิดรายชื่อสถาบัน" onMouseDown={e=>e.preventDefault()} onClick={()=>setListOpen(v=>!v)}
            className="min-w-14 border-l-2 border-[#d4e2f3] px-3 text-xl text-[#155eae]">{listOpen?"▲":"▼"}</button>
        </div>
        {listOpen&&institutes.length>0&&<div id="institute-list" role="listbox" aria-label="รายชื่อสถาบัน"
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-auto rounded-xl border-2 border-[#b8cde8] bg-white shadow-lg">
          <p className="sticky top-0 border-b border-[#d9e5f4] bg-[#edf5ff] px-4 py-2 text-sm font-bold text-[#284d7b]">เลือกสถาบันของคุณ ({shown.length} แห่ง)</p>
          {shown.length?shown.map(n=><button key={n} type="button" role="option" aria-selected={picked===n}
            onMouseDown={e=>e.preventDefault()} onClick={()=>pick(n)}
            className={`flex min-h-12 w-full items-center gap-3 border-b border-[#eef3fa] px-4 py-2 text-left text-base text-[#133b70] hover:bg-[#edf5ff] ${picked===n?"bg-[#fff6dc] font-bold":""}`}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0a62cf] text-sm font-bold text-white">{n.slice(0,1).toUpperCase()}</span>{n}</button>)
          :<p className="px-4 py-3 text-sm text-[#4e6282]">ไม่พบชื่อสถาบันนี้ · ถ้าเป็นครู พิมพ์ต่อได้เลย</p>}
        </div>}
        <p className="mt-2 text-sm text-[#4e6282]">{picked?`เลือกแล้ว: ${picked} · กรอกรหัสผ่านด้านล่าง`:"ครู: อีเมลที่สมัคร หรือชื่อ/รหัส GO ของบัญชีนักกีฬา · เจ้าของ: ชื่อสถาบัน"}</p>
      </div>
      <label className="block text-base font-semibold">รหัสผ่าน
        <span className="mt-2 flex overflow-hidden rounded-xl border-2 border-[#acc5e7] bg-white focus-within:border-[#1e72d4]">
          <input ref={passwordRef} type={visible?"text":"password"} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}
            className="min-h-14 min-w-0 flex-1 px-4 text-lg text-[#133b70]" placeholder="กรอกรหัสผ่าน" />
          <button type="button" onClick={()=>setVisible(v=>!v)} className="min-w-20 px-3 text-sm text-[#155eae]">{visible?"ซ่อน":"แสดง"}</button>
        </span>
      </label>
      {error&&<p role="alert" className="rounded-lg border border-[#f0a8a8] bg-[#fff0f0] p-3 text-sm text-[#a32121]">{error}</p>}
      {unconfirmed&&<ResendConfirm key={unconfirmed} email={unconfirmed}/>}
      <button type="submit" disabled={busy} className="min-h-14 w-full rounded-xl border-b-4 border-[#e6b651] bg-[#0a62cf] px-5 text-lg font-bold text-white disabled:opacity-60">{busy?"กำลังตรวจสอบ…":"เข้าสู่ระบบ"}</button>
      <Link href="/signup?type=school" className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#0a62cf] bg-white px-3 text-center font-bold text-[#0a4da5]">ยังไม่มีบัญชี สมัครที่นี่</Link>
      <Link href="/institution/preview" className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#dfb04d] bg-[#fff6dc] px-3 text-center font-bold text-[#69450d]">👁 ดูตัวอย่างหน้าสถาบันทันที (ไม่ต้องใช้รหัสผ่าน)</Link>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[#d9e5f4] pt-4 text-sm">
        <Link href="/login/forgot" className="font-semibold text-[#145db5] underline">ลืมรหัสผ่าน?</Link>
      </div>
    </form>
    <details className="mt-4 rounded-2xl border-2 border-[#b8d0ed] bg-white p-4 sm:p-5"><summary className="min-h-11 cursor-pointer py-2 text-lg font-bold text-[#0b3a8c]">หน้าสถาบันทำอะไรได้บ้าง และใช้อย่างไร</summary><div className="pt-4"><InstitutionGuide/></div></details>
  </section>;
}
