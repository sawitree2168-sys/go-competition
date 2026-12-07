-- ปกป้อง ยงกุลวณิช (Think Kub) = K0043 = GO128260826; his web record (not yet claimed) had a new GO018041226.
insert into gt_private.go_id_reissue_log_v1 (athlete_id, old_go_id, new_go_id, full_name, action, note)
select id, go_id, 'GO128260826', full_name, 'link_original',
       'ZEER 7 ธ.ค.: ใช้ GO ID เดิมจากทะเบียน (K0043) ครูเล็กยืนยันว่าเป็นคนเดียวกัน'
from public.gt_athletes where id = '2a15001d-1119-4311-ae64-deae2fa50e2a' and go_id = 'GO018041226' and claimed_by is null;
update public.gt_athletes set go_id = 'GO128260826'
where id = '2a15001d-1119-4311-ae64-deae2fa50e2a' and go_id = 'GO018041226' and claimed_by is null;
delete from gt_private.kyu_go_link_v1 where kyu_no = 'K0043' and go_id = 'GO018041226';
