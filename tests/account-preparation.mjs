import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../supabase/functions/prepare-athlete-accounts/index.ts', import.meta.url), 'utf8').replace(/^import .*createClient.*;\n/m, ''), {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const tournament='11111111-1111-4111-8111-111111111111';
function fixture({owner=true, signed=true, linked=false, failLink=false, uncertainLink=false, outsider=false, validJob=true}={}) {
  let handler, created=0, deleted=0, sessions=0;
  const a={id:'22222222-2222-4222-8222-222222222222',go_id:'GO004031226',full_name:'Test Athlete',claimed_by:linked?'existing':null};
  const users=new Map(linked?[['existing',{id:'existing',email:'existing@example.invalid'}]]:[]);
  const admin={
    from(table) {
      const q={select(){return q;},eq(){return q;},in(){return q;},
        async maybeSingle(){return {data:owner?{role:'owner'}:null,error:null};},
        async single(){return {data:{...a},error:null};},
        then(resolve){resolve({data:table==='gt_registrations'?(outsider?[]:[{athlete_id:a.id}]):[{...a}],error:null});}};
      return q;
    },
    async rpc(name) {
      if(name==='gt_easy_account_v1') return {data:{kind:'athlete'},error:null};
      if(name==='gt_athlete_identify_v1') return {data:{full_name:a.full_name},error:null};
      if(name==='gt_athlete_login_lookup_v1') return {data:[{...a,user_id:a.claimed_by}],error:null};
      if(name==='gt_easy_default_password_v1') return {data:'fixture-only-default',error:null};
      if(name==='gt_complete_prepared_athlete_v1') {
        if(uncertainLink) a.claimed_by='new';
        if(failLink || uncertainLink) return {error:Error('failure')};
        a.claimed_by='new';return {data:true,error:null};
      }
      if(name==='gt_take_account_preparation_job_v1') return {data:validJob?{tournament_id:tournament,go_ids:[a.go_id]}:null,error:null};
      if(name==='gt_finish_account_preparation_job_v1') return {data:null,error:null};
      throw Error('Unexpected RPC '+name);
    },
    auth:{async getUser(){return {data:{user:signed?{id:'owner'}:null},error:null};},
      async signInWithPassword(){sessions++;throw Error('Must never sign in');},
      admin:{async getUserById(id){return {data:{user:users.get(id)},error:null};},
        async createUser(){created++;const user={id:'new'};users.set('new',user);return {data:{user},error:null};},
        async deleteUser(id){deleted++;users.delete(id);return {error:null};}}}
  };
  runInContext(source,createContext({Deno:{env:{get(){return 'fixture';}},serve(h){handler=h;}},createClient:()=>admin,crypto:globalThis.crypto,Response,JSON,Date,Set,Error}));
  return {a,async call(body){const res=await handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify(body)}));return {status:res.status,body:await res.json()};},stats:()=>({created,deleted,sessions})};
}
const input={action:'prepare',tournament_id:tournament,go_ids:['GO004031226']};
for(const opts of [{signed:false},{owner:false}]) {
  const f=fixture(opts);assert.equal((await f.call(input)).status,opts.signed===false?401:403);assert.equal(f.stats().created,0);
}
{
  const f=fixture();const preview=await f.call({...input,action:'preview'});assert.equal(preview.body.results[0].status,'unprepared');assert.equal(f.stats().created,0);
  const result=await f.call(input);assert.equal(result.body.results[0].status,'prepared');assert.deepEqual(f.stats(),{created:1,deleted:0,sessions:0});
  assert.equal((await f.call(input)).body.results[0].status,'ready');assert.equal(f.stats().created,1);
  assert.ok(!JSON.stringify(result).includes('fixture-only-default'));
}
{
  const f=fixture({linked:true});assert.equal((await f.call(input)).body.results[0].status,'ready');assert.equal(f.stats().created,0);
}
for(const overrides of [{go_ids:['GO004031226','GO004031226']},{go_ids:Array(11).fill('GO004031226')},{tournament_id:'bad'}]) {
  const f=fixture();assert.equal((await f.call({...input,...overrides})).status,400);assert.equal(f.stats().created,0);
}
{
  const f=fixture({outsider:true});assert.equal((await f.call(input)).status,400);assert.equal(f.stats().created,0);
}
{
  const f=fixture({failLink:true});assert.equal((await f.call(input)).body.results[0].status,'needs_review');assert.equal(f.stats().deleted,1);
}
{
  const f=fixture({uncertainLink:true});assert.equal((await f.call(input)).body.results[0].status,'needs_review');assert.equal(f.stats().deleted,0);
}
{
  const job={action:'run_job',job_id:tournament,job_token:'a'.repeat(64)};
  const f=fixture({signed:false});assert.equal((await f.call(job)).body.results[0].status,'prepared');assert.equal(f.stats().sessions,0);
  const invalid=fixture({signed:false,validJob:false});assert.equal((await invalid.call(job)).status,409);assert.equal(invalid.stats().created,0);
}
console.log('Account preparation: authorization, preview, idempotency, target validation, rollback, uncertain results and job restrictions passed.');
