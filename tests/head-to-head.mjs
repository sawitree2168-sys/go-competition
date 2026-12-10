import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=ts.transpileModule(fs.readFileSync('lib/head-to-head.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {meetingGames,meetingStats,meetingPercent,pairGoGames}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const game=(id,outcome,kind='played',event_year=2026,opponent_go_id='GO2')=>({id,outcome,kind,event_year,opponent_go_id});
const sourceGames=[game('1','win'),game('1','win'),game('2','loss'),game('3','draw'),game('4','win','walkover'),game('5','pending'),game('6','win','bye'),game('7','win','played',2025),game('8','win','played',2026,'GO3')];
const filtered=meetingGames(sourceGames,'GO2','2026');
assert.equal(filtered.length,6);assert.deepEqual(meetingStats(filtered),{played:3,wins:1,losses:1,draws:1,excluded:3});
assert.equal(meetingStats(meetingGames(sourceGames,'GO2','all')).played,4);
assert.equal(meetingStats(meetingGames(sourceGames,'GO99','all')).played,0);assert.equal(meetingPercent(0,0),'—');
assert.equal(meetingPercent(6,10),'60%');assert.equal(meetingPercent(3,10),'30%');assert.equal(meetingPercent(1,10),'10%');
const pairGames = [
  { id: 'pair-1', event_year: 2026, players: ['A', 'B'], opponents: ['C', 'D'] },
  { id: 'pair-2', event_year: 2025, players: ['A', 'C'], opponents: ['B', 'D'] },
];
assert.deepEqual(pairGoGames(pairGames, '2026'), [pairGames[0]]);
assert.deepEqual(pairGoGames(pairGames, 'all'), pairGames);
assert.deepEqual(pairGoGames(pairGames, '2024'), []);
console.log('Head-to-head: deduplication, opponent/year filtering, W/L/D, exclusions and percentages passed');

const personCode=ts.transpileModule(fs.readFileSync('lib/meeting-person.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {meetingPerson}=await import('data:text/javascript;base64,'+Buffer.from(personCode).toString('base64'));
assert.equal(meetingPerson([],{go_id:'GO123456',full_name:'Existing public athlete',photo:null},'GO123456').full_name,'Existing public athlete','a public athlete need not be in the legacy search registry');
assert.equal(meetingPerson([],{go_id:'GO654321',full_name:'Same name'},'GO123456'),null,'never infer a different identity by name');
assert.equal(meetingPerson([],null,'GO123456'),null);
console.log('Meeting selection: exact public GO ID fallback, wrong identity and missing profile passed');
