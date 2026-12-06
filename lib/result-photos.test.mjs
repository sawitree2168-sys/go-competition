import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const code=ts.transpileModule(await readFile(new URL('./result-photos.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {withResultPhotos}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
test('news uses current profile photos by GO ID without changing result data or source',async()=>{
 const people=[{go_id:'GO123456',full_name:'same name',photo:'old',placing:1,wins:5},{go_id:'GO234567',full_name:'same name',photo:null,placing:2,wins:4},{go_id:'source-ref',photo:'original'}];
 const events=[{title:'event',divisions:[{division:'1–2K',people}]}];
 const db={async rpc(name,args){assert.equal(name,'gt_history_primary_photos_v1');assert.deepEqual(args.p_go_ids,['GO123456','GO234567']);return {data:{GO123456:'https://photos.example/latest.jpg'}};}};
 const result=await withResultPhotos(db,events);
 assert.equal(result[0].divisions[0].people[0].photo,'https://photos.example/latest.jpg');
 assert.equal(result[0].divisions[0].people[1].photo,null);
 assert.equal(result[0].divisions[0].people[2].photo,'original');
 assert.equal(people[0].photo,'old');
 assert.equal(result[0].divisions[0].people[0].wins,5);
});
test('photo lookup batches unique IDs and retains results if the photo service fails',async()=>{
 const people=Array.from({length:205},(_,i)=>({go_id:`GO${100000+i}`,photo:'existing'}));
 const calls=[];const db={async rpc(_,args){calls.push(args.p_go_ids.length);return {error:{message:'unavailable'}};}};
 const result=await withResultPhotos(db,[{divisions:[{people:[...people,people[0]]}]}]);
 assert.deepEqual(calls,[100,100,5]);
 assert.equal(result[0].divisions[0].people.length,206);
 assert.equal(result[0].divisions[0].people[0].photo,'existing');
});
