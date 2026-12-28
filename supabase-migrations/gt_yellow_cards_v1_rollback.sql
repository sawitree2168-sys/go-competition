-- ถอดระบบใบเหลือง (ประวัติใบเหลืองหายไปด้วย · ผลแข่งที่ลงไปแล้วไม่เปลี่ยน)
begin;
do $do$
declare f text; v text;
begin
  foreach f in array array['public.gt_referee_board_v1(text,text,uuid)', 'public.gt_staff_match_log_v1(uuid)'] loop
    v := pg_get_functiondef(f::regprocedure);
    execute replace(v, $q$'yellow', gt_private.yellow_cards_json_v1(p_division), $q$, '');
  end loop;
end $do$;
drop trigger if exists gt_matches_yellow_card_clean_v1 on public.gt_matches;
drop function if exists public.gt_referee_yellow_card_v1(text, text, uuid, text, text, integer), public.gt_referee_yellow_card_undo_v1(text, text, bigint),
  public.gt_staff_yellow_card_settings_v1(uuid), public.gt_staff_set_yellow_cards_v1(uuid, boolean),
  public.gt_staff_yellow_card_v1(uuid, text, text, integer), public.gt_staff_yellow_card_undo_v1(bigint),
  gt_private.yellow_card_give_v1(uuid, text, text, integer, uuid, text), gt_private.yellow_card_undo_v1(bigint, boolean, uuid, text),
  gt_private.yellow_card_test_clean_v1(), gt_private.yellow_cards_json_v1(uuid);
drop table if exists public.gt_yellow_cards_v1;
alter table public.gt_tournaments drop column if exists yellow_cards_enabled;
commit;
