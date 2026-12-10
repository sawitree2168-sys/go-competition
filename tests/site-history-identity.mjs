import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
const source=fs.readFileSync('lib/athlete-site-profile.ts','utf8');
const fragment=source.slice(source.indexOf('export async function historyGoId')).replace('export async function','async function');
const code=ts.transpileModule(fragment,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
function resolver(results){const calls=[];const fn=new Function('publicDb',code+';return historyGoId;')(()=>({rpc:async(name)=>{calls.push(name);return results[name]??{data:null,error:null};}}));return {fn,calls};}
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const own=resolver({gt_athlete_history_go_id_v1:{data:null,error:null},gt_athlete_public_v1:{data:[{go_id:'GO004031226'}],error:null}});
assert.equal(await own.fn(id),'GO004031226','existing account ID works without a history registry row or first login');
assert.deepEqual(own.calls,['gt_athlete_history_go_id_v1','gt_athlete_public_v1'],'identity resolution only reads existing IDs');
const legacy=resolver({gt_athlete_history_go_id_v1:{data:'GO654321',error:null}});assert.equal(await legacy.fn(id),'GO654321');assert.equal(legacy.calls.length,1);
const invalid=resolver({});assert.equal(await invalid.fn('not-a-uuid'),null);assert.equal(invalid.calls.length,0);
const missing=resolver({gt_athlete_public_v1:{data:[],error:null}});assert.equal(await missing.fn(id),null);
const error=resolver({gt_athlete_history_go_id_v1:{data:null,error:{message:'unavailable'}}});await assert.rejects(()=>error.fn(id),/GO ID/);
console.log('Site identity: existing GO ID without history/login, preserved legacy link, unknown ID, invalid ID and database error passed');
