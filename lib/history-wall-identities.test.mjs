import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('./history-wall-identities.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {linkWallIdentities}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const row={place:4,full_name:'นักกีฬา ก',go_id:null,points:3,sos:12,rounds:[{round:'3',token:'2+',opponent:'นักกีฬา ข',opponent_go_id:null,outcome:'win',walkover:false}]};
const wall={rows:[row],division:'รุ่นทดสอบ'};
test('explicitly reviewed source identities link exact names without changing results or input',()=>{
 const before=JSON.stringify(wall);
 const actual=linkWallIdentities(wall,[{full_name:'นักกีฬา ก',go_id:'GO123456',verified:true},{full_name:'นักกีฬา ข',go_id:'GO654321',verified:true}]);
 assert.equal(actual.rows[0].go_id,'GO123456');assert.equal(actual.rows[0].rounds[0].opponent_go_id,'GO654321');
 assert.equal(actual.rows[0].place,4);assert.equal(actual.rows[0].rounds[0].token,'2+');assert.equal(actual.rows[0].sos,12);
 assert.equal(JSON.stringify(wall),before);
});
test('duplicate and merely similar names never receive guessed IDs',()=>{
 const actual=linkWallIdentities(wall,[{full_name:'นักกีฬา ก',go_id:'GO123456'},{full_name:'นักกีฬา ก',go_id:'GO111111'},{full_name:'นักกีฬา ค',go_id:'GO654321'}]);
 assert.equal(actual.rows[0].go_id,null);assert.equal(actual.rows[0].rounds[0].opponent_go_id,null);
});
test('verified existing IDs survive ambiguity and source row order stays intact',()=>{
 const input={rows:[{...row,go_id:'GO123456'},{...row,place:9,full_name:'นักกีฬา ข',go_id:'GO654321',rounds:null}]};
 const actual=linkWallIdentities(input,[{full_name:'นักกีฬา ก',go_id:'GO111111'}]);
 assert.equal(actual.rows[0].go_id,'GO123456');assert.equal(actual.rows[0].rounds[0].opponent_go_id,'GO654321');assert.deepEqual(actual.rows.map(r=>r.place),[4,9]);
});

test('a globally unique full name alone is never sufficient evidence',()=>{const actual=linkWallIdentities(wall,[{full_name:'นักกีฬา ก',go_id:'GO123456'}]);assert.equal(actual.rows[0].go_id,null);});
