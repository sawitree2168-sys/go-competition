import type {Metadata} from "next";
import PublicPage from "@/components/PublicPage";
import MenuIcon from "@/components/MenuIcon";
import EloCalculator from "./EloCalculator";
import "./elo.css";
export const metadata:Metadata={title:"คะแนน ELO Rating เข้าใจง่าย · GO TOURNAMENT",description:"ทดลองคำนวณคะแนนหมากล้อม ชนะ แพ้ และฐานคะแนนขั้นต่ำ"};
export default function EloPage(){
 return <PublicPage icon="stats" title="คะแนน ELO Rating เข้าใจง่าย" current="/elo-rating" hero={<div className="elo-hero"><div><span>GO TOURNAMENT · ELO RATING</span><h1>คะแนน Elo <em>เข้าใจง่าย</em></h1><p>ดูพัฒนาการของนักกีฬา และแนะนำรุ่นแข่งขัน</p></div><svg viewBox="0 0 220 140" role="img" aria-label="กระดานหมากล้อมและหมากดำขาว"><rect x="30" y="9" width="132" height="132" rx="12" fill="#dba85b" stroke="#a57837" strokeWidth="3"/>{Array.from({length:9},(_,i)=><g key={i}><path d={`M${44+i*13} 23V127 M44 ${23+i*13}H148`} stroke="#805522" strokeWidth="1"/></g>)}{[[70,49],[96,75],[122,101]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="9" fill="#14243b" stroke="#071122"/>)}{[[83,49],[109,75],[96,101]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="9" fill="#fff" stroke="#c0c7d0"/>)}<path d="M174 90V48h-12l25-29 25 29h-12v42z" fill="#dfb64b" stroke="#b48a24" strokeWidth="2"/></svg></div>}>
 <div className="elo-body">
 <div className="elo-basics"><article><MenuIcon name="trophy"/><div><b>ชนะ</b><p>คะแนนเพิ่ม</p></div></article><article><span aria-hidden="true" className="elo-down">↓</span><div><b>แพ้</b><p>คะแนนลดได้</p></div></article><article><span className="elo-shield" aria-hidden="true">10</span><div><b>ถึง 10 คะแนนแล้ว</b><p>จะไม่ลดต่ำกว่า 10</p></div></article></div>
 <EloCalculator/>
 <section className="elo-panel"><h2>จำง่าย ๆ</h2><div className="elo-rules"><article><b>0 คะแนน</b><p>ผู้เริ่มต้น · ไม่ติดลบ</p></article><article><b>×0.25</b><p>Friendship / ? คิว และ 15–13 คิว</p></article><article><b>×1</b><p>12–1 คิว</p></article></div><p className="elo-note">แนะนำรุ่นตามคะแนนและผลงาน ไม่ล็อกสิทธิ์สมัคร · ระดับดั้งใช้ GAT POINT ของสมาคม</p></section>
 <p className="elo-disclaimer">เกณฑ์ทดลอง V4 · ใช้ตารางบวก–หักที่ประยุกต์จาก GAT ไม่ใช่สูตร Elo มาตรฐาน · เครื่องคำนวณนี้ไม่บันทึกคะแนนนักกีฬา</p>
 </div></PublicPage>;
}