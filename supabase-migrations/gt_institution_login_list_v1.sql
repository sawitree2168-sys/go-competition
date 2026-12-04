-- รายชื่อสถาบันให้เลือกในหน้าเข้าสู่ระบบสถาบัน (/institution)
-- คืนเฉพาะชื่อสถาบันที่เปิดใช้งาน (ข้อมูลเดียวกับที่ gt_easy_suggest_v1 เปิดให้ค้นอยู่แล้ว) ไม่มีข้อมูลส่วนตัว
create or replace function public.gt_institution_login_list_v1()
returns table(name text)
language sql
stable
security definer
set search_path = public
as $$
  select a.name
  from gt_academies a
  where a.status = 'active' and coalesce(a.workspace_type, 'academy') = 'academy'
  order by lower(a.name)
$$;
revoke all on function public.gt_institution_login_list_v1() from public;
grant execute on function public.gt_institution_login_list_v1() to anon, authenticated;
