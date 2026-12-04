"use client";
import AthleteAvatar from './AthleteAvatar';
import type { DashboardDivision } from './CompetitionDashboard';
import type { Person, Standing, Match, Bye } from '@/app/tournaments/[id]/_ui/data';
import { latestPairings } from '@/lib/competition-dashboard.mjs';
import { pointsFor, resultLabel, roundsOf } from '@/lib/competition-day.mjs';
import { scoreBeforeRound, wallCell } from '@/lib/competition-report.mjs';
import './CompetitionReports.css';
type Mode = 'demo' | 'live' | 'error';
const fmt = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);
const demoPeople: Person[] = Array.from({ length: 8 }, (_, i) => ({ name: `นักกีฬาตัวอย่าง ${String(i + 1).padStart(2,'0')}`, institution: `สถาบันตัวอย่าง ${i % 2 ? 'B' : 'A'}`, rank:'5 คิว', photo:null }));
function reportData(row: DashboardDivision, demo: boolean) {
 if (!demo) return { matches:row.matches, byes:row.byes, standings:row.standings, people:new Map(row.people) };
 const ids = demoPeople.map((_,i)=>`demo-${i}`);
 const matches: Match[] = Array.from({length:Math.min(3,roundsOf(row.division))},(_,r)=>Array.from({length:4},(_,i)=>({
  id:`demo-${r}-${i}`,round_number:r+1,board_number:i+1,black_athlete_id:ids[i],white_athlete_id:ids[4+(i+r)%4],
  winner_athlete_id:r<2?ids[(i+r)%2?4+(i+r)%4:i]:null,result_code:r<2?((i+r)%2?'white_win':'black_win'):null,result_margin:null,state:r<2?'verified':'pending',pool_label:''
 }))).flat();
 const standings: Standing[] = ids.map((id,i)=>{const games=matches.filter(m=>m.state==='verified'&&(m.black_athlete_id===id||m.white_athlete_id===id));const wins=games.reduce((s,m)=>s+pointsFor(m,id),0);return {athlete_id:id,pos:0,display_name:demoPeople[i].name,institution:demoPeople[i].institution,current_rank:'5 คิว',wins,losses:games.length-wins,byes:0,score:wins,sos:0,sosos:0,pool_label:''};}).sort((a,b)=>b.score-a.score).map((s,i)=>({...s,pos:i+1}));
 return { matches, byes:[] as Bye[], standings, people:new Map(ids.map((id,i)=>[id,demoPeople[i]])) };
}
function Portrait({person}:{person:Person}) {return <div className="cr-portrait"><AthleteAvatar src={person.photo} name={person.name} variant="portrait" zoom /></div>;}
function Identity({person,id,colour,score}:{person:Person;id?:string|null;colour?:'black'|'white';score?:number}) {
 return <div className="cr-player" data-athlete-id={id ?? undefined}>
  {colour && <span className={`cr-colour ${colour}`}>{colour==='black'?'● หมากดำ':'○ หมากขาว'}</span>}
  <Portrait person={person}/><strong>{person.name}</strong><small>{person.institution || 'ไม่ระบุสถาบัน'}{person.rank?` · ${person.rank}`:''}</small>
  {score !== undefined && <span className="cr-score">คะแนนก่อนรอบ {fmt(score)}</span>}
 </div>;
}
/** แยกรายการตามสาย (A, B, …) — ถ้ามีสายเดียวคืนกลุ่มเดียวไม่มีหัวข้อ */
function byPool<T>(items:T[],poolOf:(x:T)=>string|null|undefined):{pool:string;items:T[]}[]{
 const keys=[...new Set(items.map(x=>poolOf(x)??''))].sort((a,b)=>(a===''?1:0)-(b===''?1:0)||a.localeCompare(b));
 return keys.map(k=>({pool:k,items:items.filter(x=>(poolOf(x)??'')===k)}));
}
function PoolHeading({pool,detail}:{pool:string;detail:string}){return <div className="cr-pool-heading" data-export-break="true"><span className="cr-pool-tag">{pool?`สาย ${pool}`:'ไม่ระบุสาย'}</span><small>{detail}</small></div>;}
const unknown: Person = {name:'รอรายชื่อจากผู้จัด',institution:''};
export function MatchReport({row,mode,round,pool,search,compact=false,view='cards'}:{row:DashboardDivision;mode:Mode;round:number|'latest';pool:string;search:string;compact?:boolean;view?:'cards'|'table'}) {
 if(mode==='error')return <p className="cd-message" role="status">ยังโหลดคู่แข่งขันไม่ได้ กรุณากดรีเฟรชเพื่อลองอีกครั้ง</p>;
 const data=reportData(row,mode==='demo');
 const chosen=round==='latest'?latestPairings(data.matches,data.byes,pool):{matches:data.matches.filter(m=>m.state!=='void'&&m.round_number===round&&(pool==='*'||(m.pool_label??'')===pool)),byes:data.byes.filter(b=>b.round_number===round&&(pool==='*'||(b.pool_label??'')===pool))};
 const matches=(chosen.matches as Match[]).filter(m=>`${data.people.get(m.black_athlete_id)?.name??''} ${data.people.get(m.white_athlete_id)?.name??''} ${data.people.get(m.black_athlete_id)?.institution??''} ${data.people.get(m.white_athlete_id)?.institution??''} ${m.board_number??''}`.toLowerCase().includes(search.toLowerCase()));
 const shown=compact?matches.slice(0,6):matches;
 const byes=(chosen.byes as Bye[]).filter(b=>`${data.people.get(b.athlete_id)?.name??''} ${data.people.get(b.athlete_id)?.institution??''}`.toLowerCase().includes(search.toLowerCase()));
 const groups=byPool([...shown.map(m=>({pool:m.pool_label??'',m})),...byes.map(b=>({pool:b.pool_label??'',b}))],x=>x.pool).map(g=>({pool:g.pool,matches:g.items.flatMap(x=>'m' in x&&x.m?[x.m]:[]),byes:g.items.flatMap(x=>'b' in x&&x.b?[x.b]:[])}));
 const split=groups.length>1;
 return <div className="cr-report">{mode==='demo'&&<p className="cr-demo">ตัวอย่างสำหรับเรียนรู้ · ใช้ชื่อและผลสมมติ เมื่อประกาศคู่จริง ระบบจะแสดงข้อมูลจริงแทน</p>}
 {groups.map(g=><section key={g.pool||'-'} className={split?'cr-pool-section':undefined} aria-label={split?(g.pool?`สาย ${g.pool}`:'ไม่ระบุสาย'):undefined}>
 {split&&<PoolHeading pool={g.pool} detail={`${g.matches.length} โต๊ะ${g.byes.length?` · บาย ${g.byes.length} คน`:''}`}/>}
 {view==='cards'?<div className="cr-match-grid">{g.matches.map(m=><article className="cr-match-card" key={m.id} data-export-break="true">
  <header><span><b className="cr-board">โต๊ะ {m.board_number??'–'}</b> รอบที่ {m.round_number}{m.pool_label?` · สาย ${m.pool_label}`:''}</span><strong className={m.state==='verified'?'cr-win':'cr-pending'}>{resultLabel(m)||'รอผลการแข่งขัน'}</strong></header>
  <div className="cr-versus"><Identity person={data.people.get(m.black_athlete_id)??unknown} id={m.black_athlete_id} colour="black" score={scoreBeforeRound(data.matches,data.byes,m.black_athlete_id,m.round_number,m.pool_label ?? "")}/><span className="cr-vs" aria-hidden="true">VS</span><Identity person={data.people.get(m.white_athlete_id)??unknown} id={m.white_athlete_id} colour="white" score={scoreBeforeRound(data.matches,data.byes,m.white_athlete_id,m.round_number,m.pool_label ?? "")}/></div>
 </article>)}</div>:<div className="cr-wall-scroll"><table className="cr-match-table"><thead><tr><th>โต๊ะ / รอบ</th><th>● ฝ่ายดำ</th><th>○ ฝ่ายขาว</th><th>ผลการแข่งขัน</th></tr></thead><tbody>{g.matches.map(m=><tr key={m.id}><td>โต๊ะ {m.board_number??'–'}<small>รอบ {m.round_number}{m.pool_label?` · สาย ${m.pool_label}`:''}</small></td>{[m.black_athlete_id,m.white_athlete_id].map(id=><td key={id}><div className="cr-table-player" data-athlete-id={id}><Portrait person={data.people.get(id)??unknown}/><span><strong>{data.people.get(id)?.name??unknown.name}</strong><small>{data.people.get(id)?.institution||'ไม่ระบุสถาบัน'}</small></span></div></td>)}<td className={m.state==='verified'?'cr-win':'cr-pending'}>{resultLabel(m)||'รอผลการแข่งขัน'}</td></tr>)}</tbody></table></div>}
 {g.byes.map(b=><div key={`${b.pool_label}-${b.round_number}-${b.athlete_id}`} className="cr-bye" data-export-break="true"><strong data-athlete-id={b.athlete_id}>{data.people.get(b.athlete_id)?.name??'นักกีฬา'}</strong> ได้บาย · รอบ {b.round_number}{b.pool_label?` · สาย ${b.pool_label}`:''}</div>)}
 </section>)}
 {!shown.length&&!byes.length&&<p className="cd-message">{search?'ไม่พบคู่แข่งขันที่ค้นหา':'ยังไม่มีคู่แข่งขันในรอบหรือสายที่เลือก'}</p>}
 </div>;
}
export function StandingsReport({row,mode,search='',pool='*',compact=false,view='cards'}:{row:DashboardDivision;mode:Mode;search?:string;pool?:string;compact?:boolean;view?:'cards'|'table'}) {
 if(mode==='error')return <p className="cd-message" role="status">ยังโหลดตารางอันดับไม่ได้ กรุณากดรีเฟรชเพื่อลองอีกครั้ง</p>;
 const demo=mode==='demo',data=reportData(row,demo);
 const recorded=data.standings.some(s=>s.wins+s.losses+(s.draws??0)+s.byes>0);
 const all=data.standings.filter(s=>!s.withdrawn&&(pool==='*'||(s.pool_label??'')===pool));
 const rows=all.filter(s=>(!compact||s.pos<=8)&&`${s.display_name??''} ${s.institution??''}`.toLowerCase().includes(search.toLowerCase()));
 const rounds=Array.from({length:Math.max(roundsOf(row.division),...data.matches.map(m=>m.round_number),...data.byes.map(b=>b.round_number))},(_,i)=>i+1);
 const person=(s:Standing):Person=>({name:s.display_name??'นักกีฬา',institution:s.institution??'',rank:s.current_rank,photo:data.people.get(s.athlete_id??'')?.photo});
 return <div className="cr-report">
 {demo?<p className="cr-demo">ตัวอย่างสำหรับเรียนรู้ · ชื่อและผลสมมติ ไม่ใช่ผลการแข่งขันจริง</p>:!recorded&&<p className="cr-demo">ยังไม่มีผลยืนยัน จึงยังไม่จัดอันดับการแข่งขัน</p>}
 {(()=>{const groups=byPool(rows,r=>r.pool_label);const split=groups.length>1;return groups.map(g=><section key={g.pool||'-'} className={split?'cr-pool-section':undefined} aria-label={split?(g.pool?`สาย ${g.pool}`:'ไม่ระบุสาย'):undefined}>
 {split&&<PoolHeading pool={g.pool} detail={`${g.items.length} คน`}/>}
 {view==='cards'?<div className="cr-rank-grid">{g.items.map((s,i)=><article key={`${s.pool_label}-${s.athlete_id??i}`} className={`cr-rank-card ${recorded&&s.pos<=3?`cr-top cr-top-${s.pos}`:''}`} data-export-break="true">
  <header><b className="cr-rank-badge">อันดับ {recorded?`#${s.pos}`:'–'}</b><span className="cr-wins">ชนะ {fmt(s.wins)}</span></header>
  <Identity person={person(s)} id={s.athlete_id}/>{s.pool_label&&<small>สาย {s.pool_label}</small>}
  <footer><strong>คะแนน {fmt(s.score)}</strong><span>SOS {fmt(s.sos)} · SOSOS {fmt(s.sosos)}</span></footer>
 </article>)}</div>:<div className="cr-wall-scroll" tabIndex={0} aria-label="ตารางวอลิส เลื่อนแนวนอนเพื่อดูทุกรอบ"><table className="cr-wall-table"><thead><tr><th>ที่</th><th>นักกีฬา / สถาบัน</th><th>คะแนน</th>{rounds.map(n=><th key={n}>รอบ {n}</th>)}<th>SOS</th><th>SOSOS</th></tr></thead><tbody>{g.items.map((s,i)=><tr key={`${s.pool_label}-${s.athlete_id??i}`} className={recorded&&s.pos<=3?`cr-top-row cr-place-${s.pos}`:''}>
  <td><span className="cr-position">{recorded?s.pos:'–'}</span></td><td><div className="cr-wall-name" data-athlete-id={s.athlete_id??undefined}><strong>{s.display_name??'นักกีฬา'}</strong><small>{s.institution||'ไม่ระบุสถาบัน'}{s.pool_label?` · สาย ${s.pool_label}`:''}</small></div></td><td><b className="cr-points">{fmt(s.score)}</b></td>
  {rounds.map(n=>{const cell=wallCell(data.matches,data.byes,data.standings,s.athlete_id,n,s.pool_label ?? "");return <td key={n} className={`cr-result cr-${cell.tone}`}><span title={cell.label} aria-label={`รอบ ${n} ${cell.label}`}>{cell.text}</span></td>;})}<td>{fmt(s.sos)}</td><td>{fmt(s.sosos)}</td>
 </tr>)}</tbody></table></div>}
 </section>);})()}
 {!rows.length&&<p className="cd-message">{search?'ไม่พบรายชื่อที่ค้นหา':'รอข้อมูลอันดับจากการแข่งขัน'}</p>}
 {view==='table'&&<p className="cr-legend">เลขในช่องรอบ = อันดับคู่แข่งในสายเดียวกัน · + ชนะ · − แพ้ · = เสมอ · BYE ได้บาย · จุด = รอยืนยันผล</p>}
 </div>;
}
