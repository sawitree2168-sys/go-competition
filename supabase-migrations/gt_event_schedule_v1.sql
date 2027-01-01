-- กำหนดการของงาน (1 Jan 2027, ครูเล็ก): shown on the event page, saved as a picture and shared. Run on production 1 Jan 2027.
-- [{"title": "Friendship 9×9", "time": "08:30–11:20 น.", "rounds": "6 รอบ", "award": "11:45 น."}] · null = รอผู้จัดประกาศ
alter table public.gt_tournaments add column if not exists schedule_items jsonb;
comment on column public.gt_tournaments.schedule_items is 'กำหนดการ: [{"title","time","rounds","award"}] · null = รอผู้จัดประกาศ';
grant select (schedule_items) on public.gt_tournaments to anon, authenticated;
