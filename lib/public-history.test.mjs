import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

async function loadTs(file, replacements = {}) {
  let code = ts.transpileModule(await readFile(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022},
  }).outputText;
  for (const [from,to] of Object.entries(replacements)) code=code.replaceAll(from,to);
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}
const {mergeWebIntoHistory}=await loadTs('./profile-merge.ts');
const {loadCurrentResults}=await loadTs('./current-results.ts', {
  './competition-dashboard.mjs':new URL('./competition-dashboard.mjs',import.meta.url).href,
});
const web={name:'นักกีฬา',photo:null,goId:'GO123456',athleteId:'player'};
const row={kind:'match',tournament_id:'event',title:'Tournament',event_date:'2026-12-05',division_id:'9',division_name:'9×9',round_number:1,opponent_id:'opponent',opponent_name:'คู่แข่ง',winner_id:'player',result_code:'black_win',state:'verified'};

test('profile combines latest games, excludes byes/pending from win rate and preserves different divisions',()=>{
 const profile=mergeWebIntoHistory(null,{...web,rows:[row,{...row,division_id:'13',division_name:'13×13'},row,{...row,round_number:2,kind:'bye'},{...row,round_number:3,state:'pending'}]});
 assert.equal(profile.games.length,4);
 assert.equal(profile.stats.games,2);
 assert.equal(profile.stats.wins,2);
 assert.equal(profile.stats.events,1);
 assert.equal(profile.stats.win_percent,100);
});
test('imported history and live results do not count the same event/division/round twice',()=>{
 const first=mergeWebIntoHistory(null,{...web,rows:[row]});
 first.games[0].event_id='association:event';
 const merged=mergeWebIntoHistory(first,{...web,rows:[row,{...row,division_id:'13',division_name:'13×13'}]});
 assert.equal(merged.stats.games,2);
 assert.equal(merged.stats.wins,2);
 assert.equal(merged.stats.events,1);
});

test('public results use board RPC and respect each pool round count',async()=>{
 const rounds={A:4,B:5};const calls=[];
 const board=Object.entries(rounds).flatMap(([pool,n])=>Array.from({length:n},(_,i)=>({kind:'match',round_number:i+1,pool_label:pool,state:'verified'})));
 const db={from(table){assert.equal(table,'gt_divisions','never read restricted raw match tables');return {select(){return this;},eq(){return this;},async limit(){return {data:[{id:'division',name:'9–12 คิว',total_rounds:5,pool_total_rounds:{A:4},gt_tournaments:{id:'event',title:'ZEER',event_date:'2026-12-05'}}]};}};},async rpc(name,args){calls.push(name);if(name==='gt_division_photos_v1')return {data:[{athlete_id:'player',photo:'https://photos.example/latest.jpg'}]};if(name==='gt_division_board_v2')return {data:board};assert.equal(name,'gt_division_standings_v3');return {data:[{athlete_id:'player',pos:1,display_name:'นักกีฬา',wins:rounds[args.p_pool],losses:0,draws:0,byes:0,withdrawn:false}]};}};
 const results=await loadCurrentResults(db);
 assert.deepEqual(results[0].divisions.map(d=>d.division),['9–12 คิว A','9–12 คิว B']);
 assert.equal(calls.filter(n=>n==='gt_division_board_v2').length,1);
 assert.equal(results[0].divisions[0].people[0].photo,'https://photos.example/latest.jpg');
 board.at(-1).state='pending';
 const partial=await loadCurrentResults(db);
 assert.deepEqual(partial[0].divisions.map(d=>d.division),['9–12 คิว A']);
});
