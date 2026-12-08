import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'node:crypto';

export const runtime = 'nodejs';
export const maxDuration = 60;
const ROOT = '1LHpv80OiFCqnx_vfey-mrZ0dwzG0Gjyq';
const BUCKET = 'gt-result-intake';
const UUID = /^[a-f0-9-]{36}$/;
const PATH = /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/;
type Photo = { path: string; name: string; drive_file_id?: string; storage_pruned_at?: string; drive_sha256?: string };
function authorized(req: NextRequest) {
  const secret = process.env.GT_INTAKE_DRIVE_BRIDGE_KEY;
  const got = req.headers.get('x-drive-bridge-key') ?? '';
  return Boolean(secret && Buffer.byteLength(got) === Buffer.byteLength(secret) && timingSafeEqual(Buffer.from(got), Buffer.from(secret)));
}
function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}
function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
/** Private worker only. Sends short-lived source links, never receipt or user-auth tokens. */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return reply({ error: 'Unauthorized' }, 401);
  const db = client(); if (!db) return reply({ error: 'Not configured' }, 503);
  const { data, error } = await db.from('gt_photo_inbox_v1').select('id,event_name,files').neq('status', 'uploading').is('drive_archived_at', null).order('created_at', { ascending: true }).limit(10000);
  if (error) return reply({ error: 'Queue unavailable' }, 503);
  const files = [];
  for (const row of data ?? []) {
    for (const file of row.files as Photo[]) {
      if (file.storage_pruned_at || !PATH.test(file.path) || !file.path.startsWith(row.id + '/')) continue;
      const signed = await db.storage.from(BUCKET).createSignedUrl(file.path, 600);
      if (!signed.data?.signedUrl) continue;
      files.push({ id: row.id, event: row.event_name, path: file.path, name: file.name, drive_file_id: file.drive_file_id ?? null, source: signed.data.signedUrl });
      if (files.length === 3) return reply({ root: ROOT, files });
    }
  }
  return reply({ root: ROOT, files });
}
/** Record a verified Drive copy before releasing its temporary source storage. */
export async function POST(req: NextRequest) {
  if (!authorized(req)) return reply({ error: 'Unauthorized' }, 401);
  const db = client(); if (!db) return reply({ error: 'Not configured' }, 503);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: 'Bad JSON' }, 400); }
  const { id, path, drive_file_id, sha256, size, root } = body;
  if (typeof id !== 'string' || !UUID.test(id) || typeof path !== 'string' || !PATH.test(path) || !path.startsWith(id + '/') || typeof drive_file_id !== 'string' || !/^[A-Za-z0-9_-]{10,150}$/.test(drive_file_id) || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(size) || Number(size) < 1 || Number(size) > 10485760 || root !== ROOT) return reply({ error: 'Invalid copy' }, 400);
  const { data: row, error } = await db.from('gt_photo_inbox_v1').select('files,updated_at').eq('id', id).neq('status', 'uploading').single();
  if (error || !row) return reply({ error: 'Not found' }, 404);
  const files = row.files as Photo[], index = files.findIndex(f => f.path === path);
  if (index < 0) return reply({ error: 'Not found' }, 404);
  if (files[index].storage_pruned_at) return reply({ ok: true, already_archived: true });
  const source = await db.storage.from(BUCKET).download(path);
  if (!source.data) return reply({ error: 'Source unavailable; retained metadata' }, 409);
  const bytes = Buffer.from(await source.data.arrayBuffer());
  if (bytes.length !== size || createHash('sha256').update(bytes).digest('hex') !== sha256) return reply({ error: 'Checksum mismatch; source retained' }, 409);
  const previous = JSON.stringify(files);
  files[index] = { ...files[index], drive_file_id, drive_sha256: sha256 };
  const saved = await db.from('gt_photo_inbox_v1').update({ files }).eq('id', id).filter('files', 'eq', previous).select('id');
  if (saved.error || !saved.data?.length) return reply({ error: 'Record changed; retry without deleting source' }, 409);
  const removed = await db.storage.from(BUCKET).remove([path]);
  if (removed.error) return reply({ ok: true, source_retained: true });
  const withCopy = JSON.stringify(files);
  files[index] = { ...files[index], storage_pruned_at: new Date().toISOString() };
  await db.from('gt_photo_inbox_v1').update({ files, ...(files.every(f => f.storage_pruned_at) ? { drive_archived_at: new Date().toISOString() } : {}) }).eq('id', id).filter('files', 'eq', withCopy);
  return reply({ ok: true, archived: true });
}
