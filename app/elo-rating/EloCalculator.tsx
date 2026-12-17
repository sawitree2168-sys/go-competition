"use client";
import {useState} from "react";
const fmt=(n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:2});
export default function EloCalculator(){
 const [mine,setMine]=useState("10"),[other,setOther]=useState("10"),[division,setDivision]=useState("9");
 const valid=mine.trim()!==""&&other.trim()!==""&&Number.isFinite(Number(mine))&&Number.isFinite(Number(other))&&Number(mine)>=0&&Number(other)>=0;
 const a=valid?Number(mine):0,b=valid?Number(other):0,m=division==="19"?1:.25;
 const step=Math.min(9,Math.floor(Math.abs(a-b)/50));
 const win=(10+(a<b?step:-step))*m,loss=(10+(a>b?step:-step))*m;
 const floor=a>=10?10:0;
 const result=Math.max(floor,a-loss);
 return <section className="elo-panel" aria-labelledby="elo-example">
 <h2 id="elo-example">ลองคำนวณคะแนน · 1 กระดาน</h2><p>ตัวอย่าง: ลูกแข่ง 9×9 มีคะแนน 10 พบคู่แข่งคะแนน 10</p>
 <div className="elo-inputs">
 <label>รุ่นแข่งขัน<select value={division} onChange={e=>setDivision(e.target.value)}><option value="9">Friendship 9×9</option><option value="13">Friendship 13×13</option><option value="19">12–1 คิว</option></select></label>
 <label>คะแนนของลูก<input type="number" min="0" step="any" value={mine} onChange={e=>setMine(e.target.value)}/></label>
 <label>คะแนนคู่แข่ง<input type="number" min="0" step="any" value={other} onChange={e=>setOther(e.target.value)}/></label>
 </div>
 {valid?<div className="elo-outcomes" aria-live="polite">
 <article className="elo-win"><h3>🏆 ถ้าชนะ</h3><strong>+{fmt(win)} คะแนน</strong><p>คะแนนใหม่</p><b>{fmt(a+win)}</b></article>
 <article className="elo-loss"><h3>ถ้าแพ้</h3><strong>−{fmt(loss)} คะแนน</strong><p>{result>a-loss?"รักษาฐานขั้นต่ำ "+floor+" คะแนน":"คะแนนใหม่"}</p><b>{fmt(result)}</b></article>
 </div>:<p role="status">กรุณากรอกคะแนนทั้งสองฝ่ายเป็นตัวเลขตั้งแต่ 0 ขึ้นไป</p>}
 <p className="elo-note">ตัวคูณ ×{m} · ตัวอย่างสมมติแข่งเพียง 1 กระดานในรายการจริง ระบบรวมผลทุกรอบก่อนปรับคะแนนขั้นต่ำ</p>
 <button className="elo-reset" type="button" onClick={()=>{setMine("10");setOther("10");setDivision("9")}}>เริ่มตัวอย่างใหม่</button>
 </section>
}