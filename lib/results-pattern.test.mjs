import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('./results-pattern.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {historyPattern}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const first={place:1,place_label:null,full_name:'นักกีฬา ก',go_id:'GO123456',photo:'/real.webp',wins:0,losses:1,byes:0,points:0,sos:null,sosos:0,rounds:[{round:'10',token:'2−',outcome:'loss',walkover:true}]};
const second={...first,place:2,place_label:'2',full_name:'นักกีฬา ข',go_id:'GO654321',rounds:[{round:'2',token:'BYE',outcome:'bye',walkover:false}]};
const wall={event:{title:'งานจริง',event_date:'2026-12-05'},division:'1–2 คิว',rows:[first,second]};
test('archive adapter retains explicit missing ranks, zeroes, unknowns and original photos',()=>{
 const {story}=historyPattern(wall,wall.rows);
 assert.equal(story.people[0].placing,null);assert.equal(story.people[0].photo,'/real.webp');assert.equal(story.people[0].points,0);assert.equal(story.people[0].sos,null);assert.equal(story.people[0].sosos,0);assert.equal(story.people[1].place_label,'2');
});
test('filtering keeps original round numbering and exact walkover tokens without changing source data',()=>{
 const before=JSON.stringify(wall);const {story,roundLabels}=historyPattern(wall,[first]);
 assert.deepEqual(roundLabels,['2','10']);assert.deepEqual(story.people[0].round_results,first.rounds);assert.equal(JSON.stringify(wall),before);
});
