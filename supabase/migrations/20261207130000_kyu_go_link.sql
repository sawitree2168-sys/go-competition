-- Link kyu-directory numbers to GO IDs (organizer delegated the review, 7 Dec 2026)
create table if not exists gt_private.kyu_go_link_v1 (
  kyu_no text primary key,
  go_id text not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists kyu_go_link_go_v1 on gt_private.kyu_go_link_v1 (upper(btrim(go_id)));
alter table gt_private.kyu_go_link_v1 enable row level security;
revoke all on gt_private.kyu_go_link_v1 from public, anon, authenticated;

-- 1) exact-name matches to existing GO IDs (134)
insert into gt_private.kyu_go_link_v1 (kyu_no, go_id, reason)
select k, g, 'exact_name_match' from (values ('K0002','GO1089250826'),('K0006','GO1087250826'),('K0010','GO1094250826'),('K0011','GO912250826'),('K0012','GO1082250826'),('K0015','GO1078250826'),('K0020','GO1053250826'),('K0022','GO1052250826'),('K0028','GO1041250826'),('K0033','GO1074250826'),('K0034','GO1125250826'),('K0038','GO1086250826'),('K0040','GO1040250826'),('K0044','GO1134250826'),('K0053','GO1091250826'),('K0055','GO1068250826'),('K0056','GO1084250826'),('K0058','GO1073250826'),('K0059','GO1093250826'),('K0061','GO1037250826'),('K0063','GO1122250826'),('K0065','GO1071250826'),('K0067','GO1067250826'),('K0068','GO1069250826'),('K0069','GO1104250826'),('K0070','GO1042250826'),('K0071','GO1147250826'),('K0072','GO1099250826'),('K0074','GO1044250826'),('K0077','GO1033250826'),('K0078','GO1059250826'),('K0081','GO1070250826'),('K0083','GO1137250826'),('K0091','GO1088250826'),('K0092','GO1098250826'),('K0093','GO1112250826'),('K0095','GO1054250826'),('K0096','GO1079250826'),('K0100','GO1124250826'),('K0101','GO1140250826'),('K0104','GO1047250826'),('K0106','GO1116250826'),('K0115','GO1107250826'),('K0120','GO1038250826'),('K0121','GO1045250826'),('K0122','GO1096250826'),('K0126','GO1097250826'),('K0127','GO1066250826'),('K0129','GO1123250826'),('K0135','GO1060250826'),('K0143','GO1046250826'),('K0146','GO1113250826'),('K0149','GO1064250826'),('K0160','GO1075250826'),('K0168','GO1114250826'),('K0172','GO1095250826'),('K0180','GO1090250826'),('K0183','GO1057250826'),('K0184','GO1108250826'),('K0185','GO1100250826'),('K0187','GO917250826'),('K0188','GO1056250826'),('K0189','GO1151250826'),('K0191','GO1117250826'),('K0193','GO1136250826'),('K0198','GO1039250826'),('K0199','GO1127250826'),('K0214','GO1080250826'),('K0216','GO1072250826'),('K0218','GO1121250826'),('K0221','GO1129250826'),('K0228','GO1120250826'),('K0232','GO1050250826'),('K0236','GO1036250826'),('K0244','GO1131250826'),('K0245','GO1128250826'),('K0256','GO1133250826'),('K0275','GO1149250826'),('K0276','GO1065250826'),('K0282','GO1155250826'),('K0285','GO1119250826'),('K0291','GO1058250826'),('K0297','GO1051250826'),('K0317','GO1081250826'),('K0324','GO1159250826'),('K0374','GO947250826'),('K0401','GO1105250826'),('K0526','GO1035250826'),('K0558','GO106260826'),('K0685','GO1109250826'),('K0727','GO1083250826'),('K0791','GO1126250826'),('K0952','GO1132250826'),('K1046','GO1135250826'),('K1547','GO1156250826'),('K1555','GO1085250826'),('K1556','GO1160250826'),('K1557','GO1115250826'),('K1558','GO1158250826'),('K1559','GO1001250826'),('K1560','GO1144250826'),('K1720','GO1153250826'),('K1747','GO1139250826'),('K1778','GO1034250826'),('K1786','GO1130250826'),('K1826','GO1076250826'),('K1840','GO1146250826'),('K1873','GO1102250826'),('K1875','GO1092250826'),('K1950','GO1157250826'),('K1984','GO1138250826'),('K1992','GO-347-180769'),('K2036','GO1154250826'),('K2132','GO1148250826'),('K2297','GO562280826'),('K2302','GO590280826'),('K2306','GO488280826'),('K2313','GO540280826'),('K2316','GO514280826'),('K2318','GO508280826'),('K2325','GO505280826'),('K2335','GO481280826'),('K2337','GO484280826'),('K2349','GO498280826'),('K2378','GO564280826'),('K2383','GO538280826'),('K2385','GO487280826'),('K2391','GO589280826'),('K2309','GO014011226'),('K2319','GO011011226'),('K2323','GO006011226'),('K2347','GO023011226'),('K2355','GO035011226'),('K2375','GO007031226')) v(k,g)
on conflict (kyu_no) do nothing;

-- 2) new GO IDs for kyu players not found anywhere (91), then duplicates share the same GO ID
do $$
declare k text; g text; d gt_private.kyu_directory_v1;
begin
  foreach k in array array['K0008','K0080','K0505','K1905','K1911','K2295','K2296','K2298','K2299','K2300','K2301','K2303','K2304','K2305','K2307','K2308','K2310','K2311','K2312','K2314','K2315','K2317','K2320','K2321','K2322','K2324','K2326','K2327','K2328','K2329','K2330','K2331','K2333','K2334','K2336','K2338','K2339','K2340','K2341','K2342','K2343','K2344','K2345','K2346','K2348','K2350','K2351','K2352','K2353','K2354','K2356','K2357','K2358','K2359','K2360','K2361','K2362','K2363','K2364','K2365','K2366','K2367','K2368','K2369','K2370','K2371','K2372','K2373','K2374','K2376','K2377','K2379','K2380','K2381','K2382','K2384','K2386','K2387','K2388','K2389','K2390','K2392','K2393','K2394','K2395','K2396','K2397','K2398','K2399','K2400','K2401'] loop
    if exists (select 1 from gt_private.history_identity_registry_v1 where legacy_id = k)
       or exists (select 1 from gt_private.kyu_go_link_v1 where kyu_no = k) then continue; end if;
    select * into d from gt_private.kyu_directory_v1 where kyu_no = k;
    if d.kyu_no is null then continue; end if;
    g := gt_private.next_go_id_v1();
    insert into gt_private.history_identity_registry_v1 (go_id, full_name, legacy_id, source_rank, source_tab, ownership_status, updated_at)
    values (g,
            case when k = 'K2320' then 'รริช อังสกุลวงศ์' else btrim(regexp_replace(replace(d.full_name, chr(8203), ''), '[[:space:]]+', ' ', 'g')) end,
            k, d.kyu_level, 'ระดับคิว (Q)', 'unverified', now());
  end loop;
end $$;

insert into gt_private.kyu_go_link_v1 (kyu_no, go_id, reason)
select v.sec, r.go_id, 'same_person_as_' || v.pri
from (values ('K2220','K0505'),('K1917','K1905'),('K1918','K1911'),('K1363','K0080')) v(sec, pri)
join gt_private.history_identity_registry_v1 r on r.legacy_id = v.pri
on conflict (kyu_no) do nothing;

-- 3) profile placings read every kyu number tied to the GO ID
create or replace function public.gt_kyu_placings_by_go_v1(p_go_id text)
 returns jsonb language sql stable security definer
 set search_path to 'public', 'gt_private'
as $function$
  with ids as (
    select g.legacy_id kyu_no from gt_private.history_identity_registry_v1 g
      where upper(btrim(g.go_id)) = upper(btrim(coalesce(p_go_id, ''))) and g.legacy_id like 'K%'
    union
    select l.kyu_no from gt_private.kyu_go_link_v1 l
      where upper(btrim(l.go_id)) = upper(btrim(coalesce(p_go_id, '')))
  ), rows as (
    select d.* from gt_private.kyu_directory_v1 d join ids on ids.kyu_no = d.kyu_no
  ), top as (select * from rows order by kyu_no desc limit 1)
  select coalesce((select jsonb_build_object('kyu_no', t.kyu_no, 'kyu_level', t.kyu_level, 'updated', t.updated_text, 'synced_at', t.synced_at,
      'results', coalesce((select jsonb_agg(x order by x->>'d' desc nulls last) from rows z, jsonb_array_elements(z.results) x), '[]'::jsonb))
    from top t), 'null'::jsonb)
$function$;
