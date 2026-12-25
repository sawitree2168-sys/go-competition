-- ข่าวเปิดตัว: เปลี่ยนชื่อ ELO เป็น RATING POINT (ครูเล็ก 25 ธ.ค. 2569) · ใช้หลังเว็บขึ้นรูปใหม่ rating-point-*.jpg แล้วเท่านั้น
create or replace function pg_temp.rp(t text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(t, '/images/elo-rating-(overview|rules|progress)\.png', '/images/rating-point-\1.jpg', 'g'),
    '/images/elo-rating-cover\.jpg', '/images/rating-point-cover.jpg', 'g'), '\mELO( (Rating|RATING))?\M', 'RATING POINT', 'g')
$$;
update public.gt_site_news_v1 set title = pg_temp.rp(title), summary = pg_temp.rp(summary), body = pg_temp.rp(body), sections = pg_temp.rp(sections::text)::jsonb,
  cover_alt = pg_temp.rp(cover_alt), cover_url = pg_temp.rp(cover_url), link_label = pg_temp.rp(link_label), updated_at = now()
where legacy_key = 'elo-rating-launch';
