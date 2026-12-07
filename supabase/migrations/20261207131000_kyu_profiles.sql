-- Profile pages for kyu players whose GO ID lives only in the identity registry
-- (90 GO IDs issued by kyu_go_link + 1 older registry-only GO ID).
insert into public.gt_history_people (id, go_id, full_name)
select r.go_id, r.go_id, r.full_name
from gt_private.history_identity_registry_v1 r
where (r.legacy_id like 'K%' or r.go_id in (select go_id from gt_private.kyu_go_link_v1))
  and not exists (select 1 from public.gt_history_people h where h.go_id = r.go_id or h.id = r.go_id)
  and not exists (select 1 from public.gt_athletes a where a.go_id = r.go_id);
