import Image from "next/image";
import type {Metadata} from "next";
import PublicPage from "@/components/PublicPage";
import MenuIcon from "@/components/MenuIcon";
import EloCalculator from "./EloCalculator";
import DivisionLockCalculator from "./DivisionLockCalculator";
import "./elo.css";
export const metadata:Metadata={title:"คะแนน ELO Rating เข้าใจง่าย · GO TOURNAMENT",description:"ทดลองคำนวณคะแนนหมากล้อม ชนะ แพ้ และฐานคะแนนขั้นต่ำ"};
export default function EloPage(){
 return <PublicPage icon="stats" title="คะแนน ELO Rating เข้าใจง่าย" current="/elo-rating" hero={<div style={{background:"#eaf3ff",borderBottom:"3px solid #d6ac4c"}}><h1 className="sr-only">ELO Rating เข้าใจง่าย</h1><Image src="/images/elo-rating-overview.png" alt="ELO Rating คืออะไร: ชนะคะแนนเพิ่ม แพ้คะแนนอาจลด เริ่มต้นที่ 0 ไม่ติดลบ และเมื่อถึง 10 แล้วจะไม่ต่ำกว่า 10" width={1536} height={1024} preload unoptimized sizes="100vw" style={{display:"block",width:"100%",height:"auto",maxWidth:1600,margin:"0 auto"}}/></div>}>
 <div className="elo-body">
 <section className="elo-panel"><h2> ELO คืออะไร?</h2><p>คะแนนที่ช่วยให้นักกีฬาและผู้ปกครองติดตามพัฒนาการจากการแข่งขันหมากล้อม ชนะแล้วคะแนนเพิ่ม แพ้แล้วคะแนนอาจลดลง แต่ทุกกระดานคือประสบการณ์</p></section>
 <div className="elo-basics"><article><MenuIcon name="trophy"/><div><b>ชนะ</b><p>คะแนนเพิ่ม</p></div></article><article><span aria-hidden="true" className="elo-down">↓</span><div><b>แพ้</b><p>คะแนนลดได้</p></div></article><article><span className="elo-shield" aria-hidden="true">10</span><div><b>ถึง 10 คะแนนแล้ว</b><p>จะไม่ลดต่ำกว่า 10</p></div></article></div>
 <Image src="/images/elo-rating-rules.png" alt="กติกา ELO สำหรับนักกีฬาระดับคิว: เริ่มต้น 0 คะแนน ไม่ติดลบ และรักษาฐาน 10 คะแนน" width={1536} height={864} unoptimized sizes="(max-width: 1100px) 100vw, 1100px" style={{display:"block",width:"100%",height:"auto",borderRadius:12}}/>
 <section className="elo-panel"><h2>ตัวอย่างสำหรับน้อง ๆ</h2><p>ถ้าลูกมี 10 คะแนน และคู่แข่งมี 10 คะแนนเท่ากัน ในรุ่น Friendship 9×9 ชนะจะมี 12.5 คะแนน หากแพ้จะยังมี 10 คะแนน เพราะระบบรักษาฐานขั้นต่ำ</p><p>ลองเปลี่ยนคะแนนและรุ่นแข่งขันในเครื่องคำนวณด้านล่างได้เลย</p></section>
 <Image src="/images/elo-rating-progress.png" alt="ตัวอย่างเส้นทางพัฒนาคะแนนจาก 0 ผ่านฐาน 10 ไปสู่ 30 และ 50 คะแนน" width={1536} height={864} unoptimized sizes="(max-width: 1100px) 100vw, 1100px" style={{display:"block",width:"100%",height:"auto",borderRadius:12}}/>
 <section className="elo-panel"><h2>ทุกกระดานคือการเรียนรู้</h2><p>ภาพเส้นทาง 0 → 10 → 30 → 50 เป็นตัวอย่างพัฒนาการ ไม่ใช่คะแนนที่ได้รับต่อกระดาน คะแนนที่เพิ่มหรือลดขึ้นอยู่กับคะแนนของคู่แข่งและรุ่นแข่งขัน ลองคำนวณจากข้อมูลของน้องด้านล่างได้เลย</p></section>
 <EloCalculator/>
 <DivisionLockCalculator/>
 <section className="elo-panel"><h2>จำง่าย ๆ</h2><div className="elo-rules"><article><b>0 คะแนน</b><p>ผู้เริ่มต้น · ไม่ติดลบ</p></article><article><b>×0.25</b><p>Friendship / ? คิว และ 15–13 คิว</p></article><article><b>×1</b><p>12–1 คิว</p></article></div><p className="elo-note">แนะนำรุ่นตามคะแนนและผลงาน ไม่ล็อกสิทธิ์สมัคร · ระดับดั้งใช้ GAT POINT ของสมาคม</p></section>
 <section className="elo-panel" aria-labelledby="elo-rank-table"><h2 id="elo-rank-table">เกณฑ์คะแนนทุกระดับคิว</h2><p>ใช้คะแนนเพื่อแนะนำระดับแข่งขัน ไม่ใช่การเลื่อนระดับที่รับรองโดยอัตโนมัติ</p><div style={{overflowX:"auto",marginTop:14,border:"1px solid #c5d5e8",borderRadius:12}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"center",fontSize:14}}><thead style={{background:"#12376b",color:"#fff",borderBottom:"3px solid #d6ac4c"}}><tr>{["ระดับ","คะแนนเริ่มต้น","ช่วงคะแนน","ตัวคูณ"].map(x=><th key={x} scope="col" style={{padding:"12px 6px",border:"1px solid #c5d5e8"}}>{x}</th>)}</tr></thead><tbody>{[0,10,20,40,70,100,140,200,280,360,450,550,650,750,850,950].map((p,i,all)=><tr key={p} style={{background:i%2?"#f0f6ff":"#fff",color:"#12376b"}}>{[i===0?"? Kyu":(16-i)+" Kyu",p.toLocaleString("en-US"),i===15?"950 ขึ้นไป":p+" – ต่ำกว่า "+all[i+1],i<4?"×0.25":"×1"].map((value,j)=><td key={j} style={{padding:"10px 6px",border:"1px solid #c5d5e8",fontWeight:j===1?700:400}}>{value}</td>)}</tr>)}</tbody></table></div><p className="elo-note">ผู้เริ่มต้น 0 คะแนน · เมื่อถึง 10 คะแนนแล้ว จะไม่ต่ำกว่า 10 · ระดับ 1 คิวไม่เลื่อนเป็นดั้งโดยอัตโนมัติ</p></section>
 <p className="elo-disclaimer">เกณฑ์ทดลอง V4 · ใช้ตารางบวก–หักที่ประยุกต์จาก GAT ไม่ใช่สูตร Elo มาตรฐาน · เครื่องคำนวณนี้ไม่บันทึกคะแนนนักกีฬา</p>
 </div></PublicPage>;
}