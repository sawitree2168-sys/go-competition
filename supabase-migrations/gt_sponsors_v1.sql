-- Website sponsor system (owner request, 17 Dec 2026). Separate from competitions, athletes and ELO: touches no existing table.
-- Two sets of the same shape: 'draft' (admin edits + previews) and 'published' (what visitors see). Publishing copies draft → published.
-- First data = sample copied from the TGS sheet "TGS 2026 - Sponsors" (read only; the sheet and Drive files are never changed).

create table if not exists public.gt_sponsor_sets_v1 (
  state text primary key check (state in ('draft','published')),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items)='array' and jsonb_array_length(items)<=60 and octet_length(items::text)<300000),
  note text not null default '',
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  published_at timestamptz
);
alter table public.gt_sponsor_sets_v1 enable row level security;
revoke all on public.gt_sponsor_sets_v1 from anon, authenticated;
grant select on public.gt_sponsor_sets_v1 to anon, authenticated;
drop policy if exists sponsor_sets_public_read on public.gt_sponsor_sets_v1;
create policy sponsor_sets_public_read on public.gt_sponsor_sets_v1 for select to anon using (state='published');
drop policy if exists sponsor_sets_member_read on public.gt_sponsor_sets_v1;
create policy sponsor_sets_member_read on public.gt_sponsor_sets_v1 for select to authenticated
  using (state='published' or (select public.gt_is_platform_admin_v1()));

-- Daily counters (counted per view / per click, not per person).
create table if not exists public.gt_sponsor_stats_v1 (
  day date not null,
  sponsor_id text not null check (length(sponsor_id) between 1 and 80),
  kind text not null check (kind in ('impression','detail','website','video')),
  n bigint not null default 0,
  primary key (day, sponsor_id, kind)
);
alter table public.gt_sponsor_stats_v1 enable row level security;
revoke all on public.gt_sponsor_stats_v1 from anon, authenticated;

insert into public.gt_sponsor_sets_v1(state, items, note, published_at)
values ('published', '[{"id":"tgs-sp006","name":"TGS","logo":"https://drive.google.com/thumbnail?id=1j0E6_LtHZMYC6kwzQkEPBJBTX-6oQ5Qt&sz=w500","driveFileId":"1j0E6_LtHZMYC6kwzQkEPBJBTX-6oQ5Qt","fallback":"/sponsors/sponsor-1.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP006"},{"id":"tgs-sp007","name":"สมาคมกีฬาหมากล้อมแห่งประเทศไทย","logo":"https://drive.google.com/thumbnail?id=1EQmhcjzDj7K3oRVFLMRxYORA-rO-Mesx&sz=w500","driveFileId":"1EQmhcjzDj7K3oRVFLMRxYORA-rO-Mesx","fallback":"/sponsors/sponsor-7.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP007"},{"id":"tgs-sp005","name":"TGA","logo":"https://drive.google.com/thumbnail?id=1h1RovM6kSOfSPBS47I20RfezwGVO7Eux&sz=w500","driveFileId":"1h1RovM6kSOfSPBS47I20RfezwGVO7Eux","fallback":"/sponsors/sponsor-6.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP005"},{"id":"tgs-sp004","name":"TGF","logo":"https://drive.google.com/thumbnail?id=1T6pOyf5tTcCk57ja1f2TVG1Sy8DykM0B&sz=w500","driveFileId":"1T6pOyf5tTcCk57ja1f2TVG1Sy8DykM0B","fallback":"/sponsors/sponsor-5.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP004"},{"id":"tgs-sp003","name":"ห้างทองไทยนิรันดร์","logo":"https://drive.google.com/thumbnail?id=1iWwOox3dwIcxfXnX5NYGbEQLnBCH6HW0&sz=w500","driveFileId":"1iWwOox3dwIcxfXnX5NYGbEQLnBCH6HW0","fallback":"/sponsors/sponsor-4.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP003"},{"id":"tgs-sp001","name":"เรือนเพชร","logo":"https://drive.google.com/thumbnail?id=1rswkA94XL9MA5vHwv1659tvijiQwfxXP&sz=w500","driveFileId":"1rswkA94XL9MA5vHwv1659tvijiQwfxXP","fallback":"/sponsors/sponsor-2.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP001"},{"id":"tgs-sp002","name":"CP ALL","logo":"https://drive.google.com/thumbnail?id=1_Xot4sxeoqbP9FK_hSvOB5oNexw_2mfJ&sz=w500","driveFileId":"1_Xot4sxeoqbP9FK_hSvOB5oNexw_2mfJ","fallback":"/sponsors/sponsor-3.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP002"},{"id":"tgs-sp008","name":"BIGBEE","logo":"https://drive.google.com/thumbnail?id=1mU1vg7D2bDZc4WpEX_bSAHtjidglfAzP&sz=w500","driveFileId":"1mU1vg7D2bDZc4WpEX_bSAHtjidglfAzP","fallback":"/sponsors/sponsor-8.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP008"},{"id":"tgs-sp009","name":"Bitcoin Addict Thailand","logo":"https://drive.google.com/thumbnail?id=1SkT1yrWvcsoyFlTX9H7adni_RfHCKzW9&sz=w500","driveFileId":"1SkT1yrWvcsoyFlTX9H7adni_RfHCKzW9","fallback":"/sponsors/sponsor-9.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP009"},{"id":"tgs-sp010","name":"OnDemand","logo":"https://drive.google.com/thumbnail?id=1XO-MY0vfqHodp4VWZSfAiiAPqWD1VoV2&sz=w500","driveFileId":"1XO-MY0vfqHodp4VWZSfAiiAPqWD1VoV2","fallback":"/sponsors/sponsor-10.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP010"},{"id":"tgs-sp011","name":"Kitty Kawaii","logo":"https://drive.google.com/thumbnail?id=14Qu39h9RCjV--rJnHggQ_wttXgq6TSmF&sz=w500","driveFileId":"14Qu39h9RCjV--rJnHggQ_wttXgq6TSmF","fallback":"/sponsors/sponsor-11.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP011"},{"id":"tgs-sp012","name":"MIDASSOFT","logo":"https://drive.google.com/thumbnail?id=1-IdI4Uop05giZ-fmFrUnAVf792gQhR88&sz=w500","driveFileId":"1-IdI4Uop05giZ-fmFrUnAVf792gQhR88","fallback":"/sponsors/sponsor-12.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP012"},{"id":"tgs-sp013","name":"Quill","logo":"https://drive.google.com/thumbnail?id=1DHavCxmdq88fSejS6wjpwVThUEaw9bOp&sz=w500","driveFileId":"1DHavCxmdq88fSejS6wjpwVThUEaw9bOp","fallback":"/sponsors/sponsor-13.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP013"},{"id":"tgs-sp014","name":"COTTO","logo":"https://drive.google.com/thumbnail?id=1iP1H93iM1dr8uk6v7gwgUJMkFaUpCGhi&sz=w500","driveFileId":"1iP1H93iM1dr8uk6v7gwgUJMkFaUpCGhi","fallback":"/sponsors/sponsor-14.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP014"},{"id":"tgs-sp015","name":"ReadyPlanet","logo":"https://drive.google.com/thumbnail?id=16B4zQ1PDoZ4Cano_P6zsFZsYNX51Ozv6&sz=w500","driveFileId":"16B4zQ1PDoZ4Cano_P6zsFZsYNX51Ozv6","fallback":"/sponsors/sponsor-15.webp","website":"","description":"","products":"","services":"","video":"","enabled":true,"startsAt":null,"endsAt":null,"sample":true,"source":"TGS 2026 - Sponsors · SP015"}]'::jsonb, 'ข้อมูลตัวอย่างจาก TGS', now())
on conflict (state) do nothing;
insert into public.gt_sponsor_sets_v1(state, items, note)
select 'draft', items, note from public.gt_sponsor_sets_v1 where state='published'
on conflict (state) do nothing;

-- Save the draft (platform admin only). p_revision guards against two admins overwriting each other.
create or replace function public.gt_sponsor_save_draft_v1(p_items jsonb, p_revision integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'ข้อมูลไม่ถูกต้อง'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e
             where jsonb_typeof(e) <> 'object' or coalesce(e->>'id','')='' or coalesce(trim(e->>'name'),'')=''
                or coalesce(e->>'logo','') !~ '^(https://|/sponsors/)' ) then
    raise exception 'ทุกรายการต้องมีชื่อและโลโก้ (https://)';
  end if;
  update gt_sponsor_sets_v1 set items=p_items, revision=revision+1, updated_at=now(), updated_by=auth.uid()
   where state='draft' and revision=p_revision returning revision into v;
  if v is null then raise exception 'มีผู้แก้ข้อมูลแล้ว กรุณาโหลดล่าสุดก่อนแก้ต่อ'; end if;
  return v;
end $$;
revoke all on function public.gt_sponsor_save_draft_v1(jsonb, integer) from public, anon;
grant execute on function public.gt_sponsor_save_draft_v1(jsonb, integer) to authenticated;

-- Publish: copy the current draft to what visitors see.
create or replace function public.gt_sponsor_publish_v1(p_revision integer)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare d gt_sponsor_sets_v1; t timestamptz := now();
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  select * into d from gt_sponsor_sets_v1 where state='draft';
  if d.revision <> p_revision then raise exception 'ฉบับร่างมีการแก้ไขใหม่ กรุณาโหลดล่าสุดแล้วพรีวิวอีกครั้ง'; end if;
  update gt_sponsor_sets_v1 set items=d.items, note=d.note, revision=revision+1, updated_at=t, updated_by=auth.uid(), published_at=t where state='published';
  update gt_sponsor_sets_v1 set published_at=t where state='draft';
  return t;
end $$;
revoke all on function public.gt_sponsor_publish_v1(integer) from public, anon;
grant execute on function public.gt_sponsor_publish_v1(integer) to authenticated;

-- Count views / clicks from any visitor (no login). Only ids that are in the published set are counted.
create or replace function public.gt_sponsor_track_v1(p_ids text[], p_kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_kind not in ('impression','detail','website','video') or p_ids is null or cardinality(p_ids)=0 or cardinality(p_ids)>60 then return; end if;
  insert into gt_sponsor_stats_v1(day, sponsor_id, kind, n)
  select (now() at time zone 'Asia/Bangkok')::date, x.id, p_kind, 1
    from (select distinct unnest(p_ids) id) x
   where exists (select 1 from gt_sponsor_sets_v1 s, jsonb_array_elements(s.items) e where s.state='published' and e->>'id' = x.id)
  on conflict (day, sponsor_id, kind) do update set n = gt_sponsor_stats_v1.n + 1;
end $$;
revoke all on function public.gt_sponsor_track_v1(text[], text) from public;
grant execute on function public.gt_sponsor_track_v1(text[], text) to anon, authenticated;

-- Stats for the admin page.
create or replace function public.gt_sponsor_stats_summary_v1(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since date := (now() at time zone 'Asia/Bangkok')::date - greatest(1, least(coalesce(p_days,30), 3650)) + 1;
begin
  if not public.gt_is_platform_admin_v1() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  return jsonb_build_object('from', since, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('id', sponsor_id, 'kind', kind, 'n', total))
      from (select sponsor_id, kind, sum(n) total from gt_sponsor_stats_v1 where day >= since group by 1,2) t), '[]'::jsonb));
end $$;
revoke all on function public.gt_sponsor_stats_summary_v1(integer) from public, anon;
grant execute on function public.gt_sponsor_stats_summary_v1(integer) to authenticated;

-- Admin logo uploads: sponsor-logos/<uuid>.(jpg|png|webp), platform admin only.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='gt_sponsor_logo_upload_v1') then
    create policy gt_sponsor_logo_upload_v1 on storage.objects for insert to authenticated
      with check (bucket_id='gt-site-assets' and name ~ '^sponsor-logos/[0-9a-f-]{36}\.(jpg|png|webp)$' and (select public.gt_is_platform_admin_v1()));
  end if;
end $$;
