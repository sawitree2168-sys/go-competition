-- Organizer confirmed 7 Dec 2026: correct spelling is อิสราภรณ์ (ส), as on her web account
update gt_private.history_identity_registry_v1 set full_name = 'อิสราภรณ์ เชื้อคำ', updated_at = now() where go_id = 'GO199280826' and full_name = 'อิศราภรณ์ เชื้อคำ';
update public.gt_history_people set full_name = 'อิสราภรณ์ เชื้อคำ' where go_id = 'GO199280826' and full_name = 'อิศราภรณ์ เชื้อคำ';
