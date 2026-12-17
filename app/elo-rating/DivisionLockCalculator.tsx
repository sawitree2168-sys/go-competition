"use client";
import {useState} from "react";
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
 const e=dateValue(event),a=dateValue(achieved),r=dateValue(reported);
 const lock=e===null?null:e-LOCK_DAYS*DAY;
 const remaining=e===null||a===null?null:(e-a)/DAY;
 const valid=e!==null&&a!==null&&r!==null&&r>=a&&a<e&&r<e;
 const late=valid&&lock!==null&&a!<lock&&r!>=lock;
 const status=!valid?"ตรวจสอบวันที่":late?"ให้ผู้จัดตรวจสอบการแจ้งล่าช้า":remaining!<=LOCK_DAYS?"แข่งขันรุ่นเดิมได้":"เปลี่ยนรุ่นหากมีที่ว่าง";
 return <section className="elo-panel" aria-labelledby="division-lock-title">
 <h2 id="division-lock-title">กติกาเปลี่ยนรุ่น · 10 วันก่อนแข่งขัน</h2>
 <p>ใช้กับผู้ที่ได้รับรางวัลอันดับ 1–3 ตามเกณฑ์เลื่อนระดับ หรือสอบผ่านวัดระดับที่ได้รับการรับรอง หลังยืนยันสมัครแล้ว ต้องแจ้งผู้จัดทันที</p>
 <div className="elo-outcomes" style={{marginTop:12}}>
 <article className="elo-win"><h3>มากกว่า 10 วัน</h3><strong>เปลี่ยนรุ่น</strong><p>หากรุ่นใหม่มีที่ว่าง</p></article>
 <article style={{background:"#fff8e7",borderColor:"#c9a34c",color:"#12376b"}}><h3>ภายใน 10 วัน</h3><strong>ล็อกรุ่นเดิม</strong><p>ต้องแจ้งผู้จัดตามจริง</p></article></div>
 <p className="elo-note">ไม่แจ้งข้อมูลอาจถูก Challenge · รายการถัดไปสมัครตามระดับใหม่ · คะแนน ELO อย่างเดียวไม่บังคับเปลี่ยนรุ่น</p>
 <h2 style={{marginTop:18}}>ทดลองนับวันก่อนแข่งขัน</h2><p>ตัวอย่าง ZEER GO KYU WAR 2026 หรือเลือกวันของรายการอื่นได้</p>
 <div className="elo-inputs" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,180px),1fr))"}}>
 <label style={{gridColumn:"auto"}}>วันแข่งขัน<input type="date" value={event} onChange={v=>setEvent(v.target.value)}/></label>
 <label>วันที่ได้รับรางวัล / ผ่านสอบ<input type="date" value={achieved} onChange={v=>setAchieved(v.target.value)}/></label>
 <label>วันที่แจ้งผู้จัด<input type="date" value={reported} onChange={v=>setReported(v.target.value)}/></label>
 </div>
 <div aria-live="polite" style={{background:"#f0f6ff",border:"1px solid #b7cbe4",borderRadius:12,padding:14,textAlign:"center"}}>
 <p>เริ่มล็อกรุ่น: <b>{lock===null?"—":thai(lock)}</b></p>
 <p>วันที่ได้รับระดับใหม่: {remaining===null?"—":remaining>0?"ก่อนแข่ง "+remaining+" วัน":remaining===0?"วันแข่งขัน":"หลังวันแข่งขัน "+(-remaining)+" วัน"}</p>
 <h3 style={{fontSize:20,fontWeight:700,margin:"8px 0"}}>{status}</h3>
 <p style={{fontSize:13}}>{!valid?"ระบุวันที่ให้ครบ โดยวันแจ้งต้องไม่ก่อนวันได้รับระดับใหม่ และทั้งสองวันต้องก่อนวันแข่งขัน":late?"การแจ้งในช่วงล็อกรุ่นไม่รับรองสิทธิ์ยกเว้นย้อนหลัง หากได้รับระดับใหม่ก่อนช่วงล็อก":remaining!<=LOCK_DAYS?"อยู่ในช่วงล็อกรุ่น ต้องแจ้งทันที และใช้ระดับใหม่ในรายการถัดไป":"หากรุ่นใหม่เต็ม ให้ผู้จัดพิจารณาตามกติกา"}</p></div>
 <p className="elo-note">นับตามวันปฏิทินไทย รวมวันที่เหลือพอดี 10 วัน · เครื่องคำนวณนี้เป็นตัวอย่าง ไม่เปลี่ยนทะเบียนสมัครและไม่ใช่การอนุมัติสิทธิ์</p>
 <button className="elo-reset" type="button" onClick={()=>{setEvent("2026-12-05");setAchieved("2026-11-25");setReported("2026-11-25")}}>เริ่มตัวอย่างใหม่</button>
 </section>;
}
