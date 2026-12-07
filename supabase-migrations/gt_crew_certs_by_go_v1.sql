-- ใบประกาศกรรมการ / สต๊าฟ บนหน้าโปรไฟล์ประวัติ (/athletes/history/[goId]) — 7 ธ.ค. 2569
-- โปรไฟล์ส่วนใหญ่เปิดผ่าน GO ID จึงหานักกีฬาที่ผูกบัญชีด้วย GO ID แล้วใช้ gt_athlete_crew_certificates_v1 เดิม (อ่านอย่างเดียว)
create or replace function public.gt_crew_certificates_by_go_id_v1(p_go_id text) returns jsonb
 language sql stable security definer set search_path = public, gt_private
as $$
  select coalesce((select jsonb_build_object('athlete_id', a.id, 'certs', public.gt_athlete_crew_certificates_v1(a.id)) from gt_athletes a
                   where a.claimed_by is not null and upper(btrim(a.go_id)) = upper(btrim(p_go_id))
                   order by a.created_at limit 1), jsonb_build_object('athlete_id', null, 'certs', '[]'::jsonb))
$$;
grant execute on function public.gt_crew_certificates_by_go_id_v1(text) to anon, authenticated;
