-- Free slip checking with SlipOK (owner asked for a free option, 26 Dec 2026): two more answers.
-- dup = the service has seen this slip before; quota = the free checks of this month are used up (never go over, it costs money).
do $do$
declare d text := pg_get_functiondef('public.gt_supporter_auto_result_v1(text,uuid,jsonb)'::regprocedure); a text := '  elsif v_code = ''not_found'' then';
begin
  if position('v_code = ''dup''' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'unexpected definition'; end if;
  execute replace(d, a, $x$  elsif v_code = 'dup' then
    if exists (select 1 from public.gt_supporter_gifts_v1 k where k.trans_ref = p->>'ref' and k.id <> g.id and k.status = 'confirmed') then v_new := 'rejected'; v_note := 'สลิปใบนี้เคยใช้แล้ว';
    else v_why := 'สลิปนี้เคยถูกส่งตรวจมาก่อน'; end if;
  elsif v_code = 'quota' then v_why := 'โควตาตรวจฟรีของเดือนนี้หมดแล้ว';
$x$ || a);
end $do$;
