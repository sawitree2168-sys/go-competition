// @ts-nocheck -- Supabase Deno runtime.
// No sign-in, session creation, password reset, or existing-account reassignment.
import { createClient } from 'npm:@supabase/supabase-js@2.105.1';
const base = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(base, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (data, status=200) => Response.json(data,{status,headers:{...cors,'Cache-Control':'no-store'}});
const rpc = async (name, args) => { const r=await admin.rpc(name,args); if(r.error) throw r.error; return r.data; };
const uuid = (s) => typeof s==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

async function readiness(a) {
  if (!a.claimed_by) return 'unprepared';
  const {data,error}=await admin.auth.admin.getUserById(a.claimed_by);
  if(error || !data.user || data.user.banned_until && new Date(data.user.banned_until)>new Date()) return 'needs_review';
  const acc=await rpc('gt_easy_account_v1',{p_user:a.claimed_by});
  return acc?.kind==='athlete' ? 'ready' : 'needs_review';
}

async function prepare(a, tournament, actor) {
  const status=await readiness(a);
  if(status!=='unprepared') return {go_id:a.go_id,id:a.id,name:a.full_name,status};
  const who=await rpc('gt_athlete_identify_v1',{p_identifier:a.go_id});
  const matches=await rpc('gt_athlete_login_lookup_v1',{p_name:who.full_name || a.full_name});
  const candidate=(matches || []).find(x=>x.go_id===a.go_id);
  if(!candidate || candidate.user_id) return {go_id:a.go_id,id:a.id,name:a.full_name,status:'needs_review'};
  const password=await rpc('gt_easy_default_password_v1',{p_kind:'athlete',p_key:null});
  if(!password) throw Error('NO_DEFAULT');
  const {data,error}=await admin.auth.admin.createUser({
    email:crypto.randomUUID()+'@easy.go-tournament.invalid',email_confirm:true,password,
    user_metadata:{display_name:a.full_name,member_role:'athlete'},
  });
  if(error || !data.user) throw Error('CREATE_FAILED');
  const uid=data.user.id;
  try {
    const ok=await rpc('gt_complete_prepared_athlete_v1',{
      p_go_id:a.go_id,p_name:candidate.full_name,p_dan:candidate.dan_number || '',
      p_user:uid,p_actor:actor,p_tournament:tournament,
    });
    if(ok!==true) throw Error('LINK_FAILED');
  } catch(e) {
    // An uncertain RPC result must never cause deletion of an already-linked account.
    const check=await admin.from('gt_athletes').select('claimed_by').eq('id',a.id).single();
    if(!check.error && check.data.claimed_by!==uid) await admin.auth.admin.deleteUser(uid);
    throw e;
  }
  const {data:check,error:checkError}=await admin.auth.admin.getUserById(uid);
  const linked=await admin.from('gt_athletes').select('claimed_by').eq('id',a.id).single();
  if(checkError || !check.user || linked.error || linked.data.claimed_by!==uid) throw Error('VERIFY_FAILED');
  return {go_id:a.go_id,id:a.id,name:a.full_name,status:'prepared'};
}

Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
  if(req.method!=='POST') return reply({message:'Method not allowed'},405);
  let jobId=null;
  try {
    const raw=await req.text(); if(raw.length>16384) return reply({message:'ข้อมูลยาวเกินไป'},413);
    const b=JSON.parse(raw);
    let tournament=b.tournament_id, ids=b.go_ids, actor=null;
    if(b.action==='run_job') {
      if(!uuid(b.job_id) || typeof b.job_token!=='string' || !/^[a-f0-9]{64}$/.test(b.job_token)) return reply({message:'Unauthorized'},401);
      const job=await rpc('gt_take_account_preparation_job_v1',{p_job:b.job_id,p_token:b.job_token});
      if(!job) return reply({message:'Job expired or already used'},409);
      jobId=b.job_id; tournament=job.tournament_id; ids=job.go_ids;
    } else {
      // JWT is validated by Auth and authority comes from server-controlled staff records.
      const token=(req.headers.get('authorization') || '').replace(/^Bearer /,'');
      const {data,error}=await admin.auth.getUser(token);
      if(error || !data.user) return reply({message:'กรุณาเข้าสู่ระบบผู้ดูแล'},401);
      actor=data.user.id;
      const staff=await admin.from('gt_staff_members').select('role').eq('user_id',actor).eq('active',true).in('role',['owner','admin']).maybeSingle();
      if(staff.error || !staff.data) return reply({message:'สำหรับผู้ดูแลระบบเท่านั้น'},403);
      if(!['preview','prepare'].includes(b.action)) return reply({message:'คำขอไม่ถูกต้อง'},400);
    }
    if(!uuid(tournament) || !Array.isArray(ids) || ids.length<1 || ids.length>(b.action==='preview'?100:10) || ids.some(x=>typeof x!=='string' || !/^GO[0-9-]{4,16}$/.test(x)) || new Set(ids).size!==ids.length) return reply({message:'กรุณาระบุ GO ID ให้ถูกต้อง'},400);
    const registrations=await admin.from('gt_registrations').select('athlete_id').eq('tournament_id',tournament);
    if(registrations.error) throw registrations.error;
    const members=new Set(registrations.data.map(x=>x.athlete_id));
    const athletes=await admin.from('gt_athletes').select('id,go_id,full_name,claimed_by').in('go_id',ids);
    if(athletes.error) throw athletes.error;
    // Validate the entire batch before any account is created.
    if(athletes.data.length!==ids.length || athletes.data.some(a=>!members.has(a.id))) return reply({message:'บาง GO ID ไม่ใช่นักกีฬาในรายการนี้'},400);
    const results=[];
    for(const a of athletes.data) {
      try {
        results.push(b.action==='preview'?{go_id:a.go_id,id:a.id,name:a.full_name,status:await readiness(a)}:await prepare(a,tournament,actor));
      } catch { results.push({go_id:a.go_id,id:a.id,name:a.full_name,status:'needs_review'}); }
    }
    if(jobId) await rpc('gt_finish_account_preparation_job_v1',{p_job:jobId,p_results:results});
    return reply({results});
  } catch {
    // No credentials, tokens, or raw Auth errors in logs or responses.
    return reply({message:'เตรียมบัญชีไม่สำเร็จ กรุณาตรวจสถานะก่อนลองใหม่'},503);
  }
});
