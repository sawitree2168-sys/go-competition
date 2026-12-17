// ELO V1 read-only chronological replay, scores stored in quarter-point units.
// Input: audited eligible rows ordered by event date, event ID, match ID.
// Seed is provisional: weakest rank of strongest first-event eligible division.
// No publication or mutation of athlete profiles.
function replay(rows){
 const ratings=new Map(), seeds=new Map(), ledger=[], events=[], groups=new Map(), seen=new Set();
 for(const row of rows){
  if(seen.has(row.id)||!row.a_go||!row.b_go||row.a_go===row.b_go||![row.a_go,row.b_go].includes(row.w_go)||![10,20,70,280,450,650,850].includes(row.seed))throw Error("Invalid match or duplicate ID");
  seen.add(row.id);
  const key=row.event_date+"|"+row.event_id;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 for(const [key, games] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
  const first=new Map(), pre=new Map(), delta=new Map(), stats=new Map();
  for(const g of games)for(const id of [g.a_go,g.b_go])first.set(id,Math.max(first.get(id)||0,g.seed*4));
  let newPlayers=0;
  for(const [id,seed] of first){
   if(!ratings.has(id)){ratings.set(id,seed);seeds.set(id,{seed:seed/4,event:key});newPlayers++;}
   pre.set(id,ratings.get(id));delta.set(id,0);stats.set(id,{wins:0,losses:0});
  }
  for(const g of games){
   const win=g.w_go,lose=win===g.a_go?g.b_go:g.a_go;
   const w=pre.get(win),l=pre.get(lose);
   const step=Math.min(9,Math.floor(Math.abs(w-l)/200));
   const change=(10+(w<l?step:w>l?-step:0))*(g.seed<=20?1:4);
   delta.set(win,delta.get(win)+change);delta.set(lose,delta.get(lose)-change);
   stats.get(win).wins++;stats.get(lose).losses++;
  }
  let raw=0,adjustment=0;
  for(const [id,before] of pre){
   const d=delta.get(id),floor=before>=40?40:0,after=Math.max(floor,before+d);
   raw+=d;adjustment+=after-before-d;ratings.set(id,after);
   ledger.push({event:key,go_id:id,before:before/4,delta:d/4,floor_adjustment:(after-before-d)/4,after:after/4,...stats.get(id)});
  }
  if(raw!==0)throw Error("Unbalanced event "+key);
  events.push({event:key,games:games.length,players:pre.size,newPlayers,raw:raw/4,floorAdjustment:adjustment/4});
 }
 const final=[...ratings].map(([go_id,score])=>({go_id,score:score/4,...seeds.get(go_id)})).sort((a,b)=>b.score-a.score||a.go_id.localeCompare(b.go_id));
 return {events,ledger,final};
}

export {replay};
