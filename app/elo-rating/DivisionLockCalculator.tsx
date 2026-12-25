"use client";
import {useEffect,useRef,useState} from "react";
const DAY=86400000;
const LOCK_DAYS=10;
function dateValue(s:string):number|null{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
 const t=Date.parse(s+"T00:00:00Z");
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;
}
const thai=(t:number)=>new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(t));
export default function DivisionLockCalculator(){
 const [event,setEvent]=useState("2026-12-05");
 const [achieved,setAchieved]=useState("2026-11-25");
 const [reported,setReported]=useState("2026-11-25");
 const [showResult,setShowResult]=useState(false);
 const [sound,setSound]=useState(true);
 const soundRef=useRef(true);
 const audio=useRef<AudioContext|null>(null);
 const toneKind=useRef<"success"|"change"|"review">("success");
 function unlockAudio(){
  if(!soundRef.current)return;
  try{
   const C=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
   if(!C)return;
   if(!audio.current||audio.current.state==="closed")audio.current=new C();
   if(audio.current.state==="suspended")void audio.current.resume().catch(()=>{});
  }catch{/* Audio is optional. */}
 }
 function play(kind:"success"|"change"|"review"|"close"){
  const ctx=audio.current;
  if(!soundRef.current||!ctx||ctx.state!=="running")return;
  try{
   // Original short chimes: bright mallet/bell timbre, soft attack and decay.
   const notes: [number,number,number][] = kind==="success"
    ? [[659.25,0,.16],[783.99,.075,.18],[1046.50,.15,.22],[1318.51,.23,.34],[1046.50,.23,.34]]
    :kind==="change"?[[587.33,0,.18],[880,.115,.27]]
    :kind==="review"?[[523.25,0,.15],[440,.14,.21]]
    :[[880,0,.075]];
   const start=ctx.currentTime+.015;
   notes.forEach(([hz,offset,duration])=>{
    const t=start+offset;
    const voices=kind==="success"?[[1,.052],[2,.013],[3,.004]]:kind==="close"?[[1,.018]]:[[1,.041],[2,.006]];
    voices.forEach(([ratio,level])=>{
     const osc=ctx.createOscillator(),gain=ctx.createGain();
     const decay=ratio===1?duration:duration*.58;
     osc.type="sine";osc.frequency.value=hz*ratio;
     gain.gain.setValueAtTime(.0001,t);
     gain.gain.exponentialRampToValueAtTime(level,t+.009);
     gain.gain.exponentialRampToValueAtTime(.0001,t+decay);
     osc.connect(gain);gain.connect(ctx.destination);
     osc.onended=()=>{osc.disconnect();gain.disconnect();};
     osc.start(t);osc.stop(t+decay+.012);
    });
   });
  }catch{/* Never block calculator if audio fails. */}
 }
 useEffect(()=>{try{const saved=localStorage.getItem("gt-elo-lock-sound");if(saved==="off"){soundRef.current=false;setSound(false);}}catch{}return()=>{if(audio.current){void audio.current.close().catch(()=>{});audio.current=null;}};},[]);
 function toggleSound(){
  const next=!soundRef.current;soundRef.current=next;setSound(next);
  try{localStorage.setItem("gt-elo-lock-sound",next?"on":"off");}catch{}
  if(next){unlockAudio();}
 }
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const lastInput=useRef<HTMLElement|null>(null);
 const changed=useRef(false);
 useEffect(()=>{
  const node=dialog.current;
  if(!node)return;
  if(showResult&&!node.open){node.showModal();play(toneKind.current);}
  if(!showResult&&node.open)node.close();
 },[showResult]);
 function closeResult(){play("close");setShowResult(false);}
 function changeDate(setter:(v:string)=>void,value:string,target:HTMLElement){unlockAudio();changed.current=true;lastInput.current=target;setter(value);}

 const e=dateValue(event),a=dateValue(achieved),r=dateValue(reported);
 const lock=e===null?null:e-LOCK_DAYS*DAY;
 const remaining=e===null||a===null?null:(e-a)/DAY;
 const valid=e!==null&&a!==null&&r!==null&&r>=a&&a<e&&r<e;
 const late=valid&&lock!==null&&a!<lock&&r!>=lock;
 useEffect(()=>{
  if(!changed.current)return;
  changed.current=false;
  if(!valid)return;
  // Let the native mobile date picker finish closing before opening the dialog.
  const timer=window.setTimeout(()=>setShowResult(true),300);
  return ()=>window.clearTimeout(timer);
 },[event,achieved,reported,valid]);
 toneKind.current=!valid||late?"review":remaining!<=LOCK_DAYS?"success":"change";
 const status=!valid?"ตรวจสอบวันที่":late?"ให้ผู้จัดตรวจสอบการแจ้งล่าช้า":remaining!<=LOCK_DAYS?"แข่งขันรุ่นเดิมได้":"เปลี่ยนรุ่นหากมีที่ว่าง";
 return <section className="elo-panel" aria-labelledby="division-lock-title">
 <h2 id="division-lock-title">กติกาเปลี่ยนรุ่น · 10 วันก่อนแข่งขัน</h2>
 <p>ใช้กับผู้ที่ได้รับรางวัลอันดับ 1–3 ตามเกณฑ์เลื่อนระดับ หรือสอบผ่านวัดระดับที่ได้รับการรับรอง หลังยืนยันสมัครแล้ว ต้องแจ้งผู้จัดทันที</p>
 <div className="elo-outcomes" style={{marginTop:12}}>
 <article className="elo-win"><h3>มากกว่า 10 วัน</h3><strong>เปลี่ยนรุ่น</strong><p>หากรุ่นใหม่มีที่ว่าง</p></article>
 <article style={{background:"#fff8e7",borderColor:"#c9a34c",color:"#12376b"}}><h3>ภายใน 10 วัน</h3><strong>ล็อกรุ่นเดิม</strong><p>ต้องแจ้งผู้จัดตามจริง</p></article></div>
 <p className="elo-note">ไม่แจ้งข้อมูลอาจถูก Challenge · รายการถัดไปสมัครตามระดับใหม่ · คะแนน RATING POINT อย่างเดียวไม่บังคับเปลี่ยนรุ่น</p>
 <h2 style={{marginTop:18}}>ทดลองนับวันก่อนแข่งขัน</h2><p>ตัวอย่าง ZEER GO KYU WAR 2026 หรือเลือกวันของรายการอื่นได้</p>
 <div onPointerDown={unlockAudio} onKeyDown={unlockAudio} className="elo-inputs" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,180px),1fr))"}}>
 <label style={{gridColumn:"auto"}}>วันแข่งขัน<input type="date" value={event} onChange={v=>changeDate(setEvent,v.target.value,v.currentTarget)}/></label>
 <label>วันที่ได้รับรางวัล / ผ่านสอบ<input type="date" value={achieved} onChange={v=>changeDate(setAchieved,v.target.value,v.currentTarget)}/></label>
 <label>วันที่แจ้งผู้จัด<input type="date" value={reported} onChange={v=>changeDate(setReported,v.target.value,v.currentTarget)}/></label>
 </div>
 <div style={{display:"flex",justifyContent:"flex-end",margin:"0 0 10px"}}>
 <button type="button" aria-pressed={sound} onClick={toggleSound} style={{display:"inline-flex",gap:7,alignItems:"center",minHeight:44,padding:"7px 12px",border:"1px solid #b7cbe4",borderRadius:10,background:"#f1f6ff",color:"#12376b",fontSize:14,fontWeight:700,cursor:"pointer"}}><span aria-hidden="true">{sound?"🔊":"🔇"}</span>เสียง: {sound?"เปิด":"ปิด"}</button>
 </div>
 <button ref={trigger} type="button" onClick={()=>{unlockAudio();lastInput.current=trigger.current;setShowResult(true);}} style={{width:"100%",minHeight:46,marginBottom:12,background:"#12376b",color:"#fff",border:"1px solid #b99137",borderRadius:10,fontWeight:700,fontSize:16,cursor:"pointer"}}>ดูผลการคำนวณ</button>
 <dialog ref={dialog} aria-labelledby="elo-lock-result-title" onClose={()=>lastInput.current?.focus({preventScroll:true})} onCancel={e=>{e.preventDefault();closeResult();}} onClick={e=>{if(e.target===e.currentTarget)closeResult();}} className="elo-lock-dialog">
 <div className="elo-lock-popup">
 <button type="button" aria-label="ปิดผลการคำนวณ" onClick={closeResult} className="elo-lock-close">×</button>
 <div className="elo-lock-emblem" data-state={!valid||late?"review":remaining!<=LOCK_DAYS?"locked":"change"} aria-hidden="true">{!valid||late?"!":remaining!<=LOCK_DAYS?"✓":"↗"}</div>
 <p style={{fontWeight:700,color:"#8a6722",fontSize:12,letterSpacing:1}}>GO TOURNAMENT · ผลการคำนวณ</p>
 <h3 id="elo-lock-result-title" style={{color:"#12376b",fontSize:"clamp(21px,5vw,30px)",lineHeight:1.35,fontWeight:700,margin:"10px 0"}}>{status}</h3>
 <p style={{color:"#36506b",fontSize:14,lineHeight:1.6}}>{!valid?"ตรวจสอบวันที่ทั้งสามช่องให้ถูกต้อง":late?"ได้รับระดับใหม่ก่อนช่วงล็อก แต่แจ้งภายหลัง ให้ผู้จัดตรวจสอบ":remaining!<=LOCK_DAYS?"อยู่ในช่วงล็อกรุ่น 10 วัน ต้องแจ้งผู้จัดทันที และใช้ระดับใหม่ในรายการถัดไป":"ยังไม่เข้าสู่ช่วงล็อก หากรุ่นใหม่เต็ม ให้ผู้จัดพิจารณา"}</p>
 <div style={{background:"#edf5ff",borderRadius:10,padding:10,margin:"14px 0",fontSize:14,lineHeight:1.6,color:"#12376b"}}>เริ่มล็อกรุ่น: <b>{lock===null?"—":thai(lock)}</b><br/>วันที่ได้รับระดับใหม่: {remaining===null?"—":remaining>0?"ก่อนแข่ง "+remaining+" วัน":remaining===0?"วันแข่งขัน":"หลังแข่งขัน "+(-remaining)+" วัน"}</div>
 <button type="button" autoFocus onClick={closeResult} style={{width:"100%",minHeight:44,background:"#12376b",color:"#fff",borderRadius:10,border:"1px solid #bf9c49",fontWeight:700,cursor:"pointer"}}>รับทราบ</button>
 <p style={{fontSize:11,color:"#52677f",marginTop:10}}>ผลจำลอง ไม่ใช่การอนุมัติสิทธิ์แข่งขัน</p>
 </div>
 </dialog>
 <style>{`
 .elo-lock-dialog{position:fixed;inset:0;margin:auto;padding:0;border:0;background:transparent;width:min(92vw,420px);max-height:85dvh;overflow:auto;border-radius:20px;color:#12376b;z-index:9999}
 .elo-lock-dialog::backdrop{background:rgba(7,26,55,.66);backdrop-filter:blur(3px)}
 .elo-lock-popup{position:relative;text-align:center;background:#fff;border:2px solid #caa34f;border-radius:20px;padding:24px 18px 18px;box-shadow:0 16px 48px rgba(8,30,66,.28);animation:eloLockPop .42s cubic-bezier(.18,.8,.32,1.25) both}
 .elo-lock-close{position:absolute;top:7px;right:8px;background:#edf4ff;border-radius:50%;width:34px;height:34px;color:#12376b;font-size:24px;line-height:1;border:1px solid #b7cbe4;cursor:pointer}
 .elo-lock-emblem{display:grid;place-items:center;margin:0 auto 12px;width:68px;height:68px;border-radius:50%;background:#e4f6e9;color:#177445;border:2px solid #b5dfbf;font-size:38px;font-weight:700;animation:eloLockIcon .55s .08s cubic-bezier(.18,.8,.32,1.25) both}
 .elo-lock-emblem[data-state=review]{background:#fff3dd;color:#995d16;border-color:#e2bb77}
 .elo-lock-emblem[data-state=change]{background:#eaf2ff;color:#12376b;border-color:#b7cbe4}
 @keyframes eloLockPop{0%{opacity:0;transform:scale(.72) translateY(28px)}70%{opacity:1;transform:scale(1.035) translateY(0)}100%{opacity:1;transform:scale(1) translateY(0)}}
 @keyframes eloLockIcon{from{transform:scale(.65);opacity:0}to{transform:scale(1);opacity:1}}
 @media(prefers-reduced-motion:reduce){.elo-lock-popup,.elo-lock-emblem{animation:none}}
 `}</style>
 <div aria-live="polite" style={{background:"#f0f6ff",border:"1px solid #b7cbe4",borderRadius:12,padding:14,textAlign:"center"}}>
 <p>เริ่มล็อกรุ่น: <b>{lock===null?"—":thai(lock)}</b></p>
 <p>วันที่ได้รับระดับใหม่: {remaining===null?"—":remaining>0?"ก่อนแข่ง "+remaining+" วัน":remaining===0?"วันแข่งขัน":"หลังวันแข่งขัน "+(-remaining)+" วัน"}</p>
 <h3 style={{fontSize:20,fontWeight:700,margin:"8px 0"}}>{status}</h3>
 <p style={{fontSize:13}}>{!valid?"ระบุวันที่ให้ครบ โดยวันแจ้งต้องไม่ก่อนวันได้รับระดับใหม่ และทั้งสองวันต้องก่อนวันแข่งขัน":late?"การแจ้งในช่วงล็อกรุ่นไม่รับรองสิทธิ์ยกเว้นย้อนหลัง หากได้รับระดับใหม่ก่อนช่วงล็อก":remaining!<=LOCK_DAYS?"อยู่ในช่วงล็อกรุ่น ต้องแจ้งทันที และใช้ระดับใหม่ในรายการถัดไป":"หากรุ่นใหม่เต็ม ให้ผู้จัดพิจารณาตามกติกา"}</p></div>
 <p className="elo-note">นับตามวันปฏิทินไทย รวมวันที่เหลือพอดี 10 วัน · เครื่องคำนวณนี้เป็นตัวอย่าง ไม่เปลี่ยนทะเบียนสมัครและไม่ใช่การอนุมัติสิทธิ์</p>
 <button className="elo-reset" type="button" onClick={()=>{changed.current=false;setShowResult(false);setEvent("2026-12-05");setAchieved("2026-11-25");setReported("2026-11-25")}}>เริ่มตัวอย่างใหม่</button>
 </section>;
}
