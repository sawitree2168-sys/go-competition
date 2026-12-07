-- ผลงานจากทำเนียบคิวสมาคม บนโปรไฟล์นักกีฬา — 7 ธ.ค. 2569
-- ทำเนียบคิว (gt_private.kyu_directory_v1) เก็บอันดับ/รางวัลรายงาน ไม่มีผลรายเกม · เชื่อมกับ GO ID ด้วยเลขทะเบียนคิว (history_identity_registry_v1.legacy_id = kyu_no)
-- ไม่เชื่อมจากชื่อ · อ่านอย่างเดียว
create or replace function public.gt_kyu_placings_by_go_v1(p_go_id text) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select coalesce((select jsonb_build_object('kyu_no', d.kyu_no, 'kyu_level', d.kyu_level, 'updated', d.updated_text, 'synced_at', d.synced_at,
      'results', coalesce((select jsonb_agg(r order by r->>'d' desc nulls last) from jsonb_array_elements(d.results) r), '[]'::jsonb))
    from gt_private.history_identity_registry_v1 g join gt_private.kyu_directory_v1 d on d.kyu_no = g.legacy_id
    where upper(btrim(g.go_id)) = upper(btrim(coalesce(p_go_id, ''))) limit 1), 'null'::jsonb)
$$;
grant execute on function public.gt_kyu_placings_by_go_v1(text) to anon, authenticated;
