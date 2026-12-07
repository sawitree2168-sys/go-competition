-- ภัทรดนัย จิรโชติตระกูล (Think Kub, ZEER GO KYU WAR 2026) is kyu K1498 = GO313260826.
-- His web account had taken GO243260826, which belongs to ภัทรดนัย จิระโชติตระกูล (K2040).
-- Organizer confirmed on 7 Dec 2026.
insert into gt_private.go_id_reissue_log_v1 (athlete_id, old_go_id, new_go_id, full_name, action, note)
select id, go_id, 'GO313260826', full_name, 'link_original',
       'ZEER 7 ธ.ค.: บัญชีใช้ GO ID ของ ภัทรดนัย จิระโชติตระกูล (K2040) ผิดคน ครูเล็กยืนยันว่าเป็น K1498 GO313260826'
from public.gt_athletes where id = '1ad2edc4-e858-4e38-90c5-5b86ca7a9f33' and go_id = 'GO243260826';

update public.gt_athletes set go_id = 'GO313260826'
where id = '1ad2edc4-e858-4e38-90c5-5b86ca7a9f33' and go_id = 'GO243260826';

-- the old record keeps its owner's spelling
update public.gt_history_people set full_name = 'ภัทรดนัย จิระโชติตระกูล' where go_id = 'GO243260826';

-- K1498 now reaches the right GO ID through the registry; drop the wrong link added earlier today
delete from gt_private.kyu_go_link_v1 where kyu_no = 'K1498' and go_id = 'GO243260826';
