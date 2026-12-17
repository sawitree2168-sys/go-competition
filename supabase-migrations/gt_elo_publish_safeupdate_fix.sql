-- แก้บัค 17 ธ.ค. 2569 21:08: กด "อนุมัติและเผยแพร่" แล้วขึ้น "ทำรายการไม่สำเร็จ"
-- สาเหตุ: คำขอจากเว็บ (PostgREST) เปิด safeupdate ซึ่งปฏิเสธ DELETE ที่ไม่มี WHERE → "DELETE requires a WHERE clause"
-- แก้: gt_admin_elo_publish_v1 / gt_admin_elo_unpublish_v1 ใช้ "delete ... where true" (ผลเหมือนเดิม) · รันแล้ว
do $$ declare r record; def text; begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('gt_admin_elo_publish_v1','gt_admin_elo_unpublish_v1') loop
    def := replace(pg_get_functiondef(r.oid), 'delete from public.gt_elo_published_profiles_v1;', 'delete from public.gt_elo_published_profiles_v1 where true;');
    execute def;
  end loop;
end $$;
