-- ตารางอันดับ / ใบประกาศ: คนที่ย้ายรุ่นหรือถอนตัวก่อนแข่งในรุ่นนี้ (ไม่มีเกมหรือบายในรุ่นนี้) ไม่ต้องขึ้น
-- คนที่ถอนตัวหลังแข่งไปแล้วยังอยู่ (เกมของเขานับใน SOS ของคู่แข่ง)
-- แก้เฉพาะบรรทัดสุดท้ายของ gt_division_standings_v3 (ใช้โดยตารางอันดับ, cert_rows_v2, รางวัล)
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.gt_division_standings_v3(uuid, text)'::regprocedure);
  d := replace(d, $x$from ranked r join gt_athletes a on a.id = r.aid
order by$x$, $x$from ranked r join gt_athletes a on a.id = r.aid
where not r.wd or r.b > 0
   or exists (select 1 from gt_matches m join div on m.division_id = div.id
              where m.state <> 'void' and r.aid in (m.black_athlete_id, m.white_athlete_id))
order by$x$);
  if position('where not r.wd or r.b > 0' in d) = 0 then raise exception 'standings patch did not apply'; end if;
  execute d;
end $do$;
