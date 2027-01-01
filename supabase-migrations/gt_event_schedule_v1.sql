-- กำหนดการของงาน (1 Jan 2027, ครูเล็ก): shown on the event page, saved as a picture and shared. Run on production 1 Jan 2027.
-- [{"title": "รุ่น Friendship 9×9", "time": "09.00–11.50 น.", "rounds": "แข่ง 6 รอบ", "award": "12.15 น.", "note": null,
--   "slots": [{"label": "รอบที่ 1", "time": "09.00–09.20"}, {"label": "พักกลางวัน", "time": "11.50–12.50", "rest": true}]}] · null = รอผู้จัดประกาศ
alter table public.gt_tournaments add column if not exists schedule_items jsonb;
comment on column public.gt_tournaments.schedule_items is 'กำหนดการ: [{"title","time","rounds","award"}] · null = รอผู้จัดประกาศ';
grant select (schedule_items) on public.gt_tournaments to anon, authenticated;
