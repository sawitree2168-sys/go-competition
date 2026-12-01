-- หน้าผลการแข่งขัน (current-results) selects pool_label; anon lacked the column grant (42501). Approved 1 Dec 2026.
grant select (pool_label) on public.gt_matches to anon, authenticated;
