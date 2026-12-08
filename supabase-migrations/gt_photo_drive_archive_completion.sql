alter table public.gt_photo_inbox_v1 add column if not exists drive_archived_at timestamptz;
create index if not exists gt_photo_inbox_drive_pending_idx on public.gt_photo_inbox_v1(created_at) where drive_archived_at is null and status <> 'uploading';
