-- ข้อความ "ถ้าคนเยอะ แบ่งเป็น 2 สาย" ของแต่ละงาน (1 บรรทัด = 1 ข้อ) · applied to production 1 Jan 2027
alter table public.gt_tournaments add column if not exists pool_policy_text text;
