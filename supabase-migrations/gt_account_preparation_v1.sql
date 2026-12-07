-- Account preparation is distinct from an athlete's first sign-in.
-- Internal maintenance jobs are issued only through the trusted service connection.
create table gt_private.account_preparation_jobs_v1 (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.gt_tournaments(id),
  go_ids text[] not null check (cardinality(go_ids) between 1 and 10),
  token_hash text not null,
  state text not null default 'pending' check (state in ('pending','running','done')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  finished_at timestamptz,
  results jsonb
);
alter table gt_private.account_preparation_jobs_v1 enable row level security;
revoke all on gt_private.account_preparation_jobs_v1 from public, anon, authenticated;

create function public.gt_create_account_preparation_job_v1(p_tournament uuid, p_go_ids text[])
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex'); v_id uuid;
begin
  if cardinality(p_go_ids) is null or cardinality(p_go_ids) not between 1 and 10
     or array_position(p_go_ids, null) is not null
     or cardinality(p_go_ids) <> (select count(distinct g) from unnest(p_go_ids) g)
     or exists (select 1 from unnest(p_go_ids) g where not exists (
       select 1 from public.gt_athletes a join public.gt_registrations r on r.athlete_id=a.id
       where a.go_id=g and r.tournament_id=p_tournament)) then
    raise exception 'INVALID_TARGETS';
  end if;
  insert into gt_private.account_preparation_jobs_v1(tournament_id,go_ids,token_hash)
  values(p_tournament,p_go_ids,encode(extensions.digest(v_token,'sha256'),'hex')) returning id into v_id;
  return jsonb_build_object('id',v_id,'token',v_token);
end $$;

create function public.gt_take_account_preparation_job_v1(p_job uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare j gt_private.account_preparation_jobs_v1;
begin
  update gt_private.account_preparation_jobs_v1 set state='running'
  where id=p_job and state='pending' and expires_at>now()
    and token_hash=encode(extensions.digest(p_token,'sha256'),'hex') returning * into j;
  if not found then return null; end if;
  return jsonb_build_object('tournament_id',j.tournament_id,'go_ids',j.go_ids);
end $$;

create function public.gt_finish_account_preparation_job_v1(p_job uuid, p_results jsonb)
returns void language sql security definer set search_path = pg_catalog as $$
  update gt_private.account_preparation_jobs_v1 set state='done',finished_at=now(),results=p_results,
    token_hash='' where id=p_job and state='running';
$$;

-- Link and easy-account registration commit together. The existing identity guards stay in force.
create function public.gt_complete_prepared_athlete_v1(p_go_id text,p_name text,p_dan text,p_user uuid,p_actor uuid,p_tournament uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not exists(select 1 from public.gt_athletes a join public.gt_registrations r on r.athlete_id=a.id
                where a.go_id=p_go_id and r.tournament_id=p_tournament) then return false; end if;
  if not public.gt_athlete_self_register_v2(p_go_id,p_name,p_dan,p_user) then return false; end if;
  if public.gt_easy_register_v1(p_user,'athlete',p_name,null,null,null) <> 'OK' then
    raise exception 'REGISTER_FAILED';
  end if;
  perform public.gt_easy_audit_v1('prepare_athlete',p_user,p_actor,
    'Prepared without sign-in; GO ID=' || p_go_id || '; tournament=' || p_tournament::text);
  return true;
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'gt_create_account_preparation_job_v1(uuid,text[])',
    'gt_take_account_preparation_job_v1(uuid,text)',
    'gt_finish_account_preparation_job_v1(uuid,jsonb)',
    'gt_complete_prepared_athlete_v1(text,text,text,uuid,uuid,uuid)'
  ] loop
    execute format('revoke all on function public.%s from public,anon,authenticated',f);
    execute format('grant execute on function public.%s to service_role',f);
  end loop;
end $$;
