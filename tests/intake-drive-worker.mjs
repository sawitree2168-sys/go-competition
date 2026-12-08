import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
const code=readFileSync(new URL('../scripts/apps-script/intake-drive-worker.gs',import.meta.url),'utf8');
function run({badCopy=false,shared=false}={}) {
 const commits=[];let queues=0,creates=0;
 const bytes=[1,2,3], file={isTrashed:()=>false,getSharingAccess:()=>shared?'public':'private',getBlob:()=>({getBytes:()=>badCopy?[4]:bytes}),getId:()=> 'verified-drive-file'};
 const context={console,Date,JSON,Error,PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'test-only-key'})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
 Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,b)=>[...createHash('sha256').update(Buffer.from(b)).digest()]},
 DriveApp:{Access:{PRIVATE:'private'},getFolderById:()=>({getFoldersByName:()=>({hasNext:()=>true,next:()=>({})})}),getFileById:()=>file},
 UrlFetchApp:{fetch:(url,options)=>{
  if(url==='private-source')return {getBlob:()=>({getBytes:()=>bytes})};
  if(options.method==='post'){commits.push(JSON.parse(options.payload));return {getResponseCode:()=>200,getContentText:()=>'{"ok":true}'};}
  return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({root:'1LHpv80OiFCqnx_vfey-mrZ0dwzG0Gjyq',files:queues++?[]:[{id:'submission',path:'path',name:'image.png',drive_file_id:'existing-drive-file',source:'private-source'}]})};
 }}};
 vm.createContext(context);vm.runInContext(code,context);
 return {commits,run:()=>context.archiveIntakePhotos(),get creates(){return creates;}};
}
test('verified existing Drive copy is reused and acknowledged with SHA256',()=>{const c=run();c.run();assert.equal(c.commits.length,1);assert.equal(c.commits[0].sha256,createHash('sha256').update(Buffer.from([1,2,3])).digest('hex'));});
test('checksum mismatch never acknowledges or authorizes source removal',()=>{const c=run({badCopy:true});assert.throws(c.run,/checksum mismatch/);assert.equal(c.commits.length,0);});
test('shared Drive copy never authorizes source removal',()=>{const c=run({shared:true});assert.throws(c.run,/not private/);assert.equal(c.commits.length,0);});
