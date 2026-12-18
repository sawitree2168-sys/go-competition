import sample from '@/data/sponsors-tgs-sample.json';

/**
 * Website sponsors (owner request, 17 Dec 2026). Separate from competitions, athletes and ELO.
 * Where the list comes from, in order:
 *   1. gt_sponsor_sets_v1 'published' in Supabase (edited and published on /organizer/sponsors)
 *   2. the copy built into the site (data/sponsors-tgs-sample.json) if the database can't be reached
 * Logos load from the original Google Drive files; each has a local backup copy in /public/sponsors.
 * The first data set is a sample copied from the TGS sheet "TGS 2026 - Sponsors" (read only).
 */
export type Sponsor = {
  id: string;
  name: string;
  logo: string;
  driveFileId?: string;
  fallback?: string;
  website: string;
  facebook?: string;
  line?: string;
  description: string;
  products: string;
  services: string;
  video: string;
  enabled: boolean;
  startsAt: string | null;
  endsAt: string | null;
  sample?: boolean;
  source?: string;
};

export const SAMPLE_SPONSORS = sample as Sponsor[];
export const SAMPLE_LABEL = 'ข้อมูลตัวอย่างจาก TGS';

const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/;
export const driveLogo = (fileId: string) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w500`;

/** Accepts a Drive share link, a Drive file id, an https image URL or a /sponsors/ backup path. */
export function logoFromInput(value: string): { logo: string; driveFileId?: string } | null {
  const v = value.trim();
  const m = v.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?id=)([A-Za-z0-9_-]{10,100})/);
  if (m) return { logo: driveLogo(m[1]), driveFileId: m[1] };
  if (DRIVE_ID.test(v) && !v.includes('.')) return { logo: driveLogo(v), driveFileId: v };
  if (/^https:\/\/\S+$/i.test(v)) return { logo: v };
  if (/^\/sponsors\/[\w.-]+$/.test(v)) return { logo: v };
  return null;
}

export const safeHttps = (v: unknown) => { const s = String(v ?? '').trim(); return /^https:\/\/\S+$/i.test(s) ? s.slice(0, 2000) : ''; };
const text = (v: unknown, max: number) => String(v ?? '').slice(0, max);
const isoOrNull = (v: unknown) => { const s = String(v ?? ''); return s && !Number.isNaN(Date.parse(s)) ? s : null; };

export function normalizeSponsor(x: Partial<Sponsor> & Record<string, unknown>): Sponsor | null {
  const name = text(x.name, 120).trim();
  const logo = String(x.logo ?? '');
  if (!x.id || !name || !(/^https:\/\//i.test(logo) || /^\/sponsors\/[\w.-]+$/.test(logo))) return null;
  return {
    id: text(x.id, 80), name, logo: logo.slice(0, 2000),
    driveFileId: x.driveFileId && DRIVE_ID.test(String(x.driveFileId)) ? String(x.driveFileId) : undefined,
    fallback: /^\/sponsors\/[\w.-]+$/.test(String(x.fallback ?? '')) ? String(x.fallback) : undefined,
    website: safeHttps(x.website), facebook: safeHttps(x.facebook) || undefined, line: safeHttps(x.line) || undefined, description: text(x.description, 3000), products: text(x.products, 2000),
    services: text(x.services, 2000), video: safeHttps(x.video), enabled: x.enabled !== false,
    startsAt: isoOrNull(x.startsAt), endsAt: isoOrNull(x.endsAt), sample: x.sample === true, source: x.source ? text(x.source, 200) : undefined,
  };
}

export function normalizeSponsors(items: unknown): Sponsor[] {
  return Array.isArray(items) ? items.map(i => normalizeSponsor((i ?? {}) as Record<string, unknown>)).filter((s): s is Sponsor => !!s).slice(0, 60) : [];
}

/** Turned on and inside its display period (dates are inclusive, Thai time is stored as ISO). */
export function isShowing(s: Sponsor, now = Date.now()) {
  if (!s.enabled) return false;
  if (s.startsAt && Date.parse(s.startsAt) > now) return false;
  if (s.endsAt && Date.parse(s.endsAt) < now) return false;
  return true;
}

/** YouTube / Facebook / Vimeo links become an embeddable player; anything else stays a link. */
export function videoEmbed(url: string): string | null {
  const u = safeHttps(url);
  if (!u) return null;
  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,20})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0`;
  if (/^https:\/\/(www\.|m\.)?facebook\.com\/.+\/(videos|reel)\/|^https:\/\/fb\.watch\//.test(u))
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u)}&show_text=false&autoplay=true`;
  const vimeo = u.match(/vimeo\.com\/(\d{5,12})/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1`;
  return null;
}

const env = () => ({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY });

/** Published list straight from the database (browser or server). Falls back to the built-in copy. */
export async function fetchPublishedSponsors(): Promise<{ items: Sponsor[]; backup: boolean }> {
  const { url, key } = env();
  try {
    if (!url || !key) throw new Error('no db');
    const res = await fetch(`${url}/rest/v1/gt_sponsor_sets_v1?state=eq.published&select=items`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000), cache: 'no-store',
    });
    if (!res.ok) throw new Error(String(res.status));
    const rows = await res.json() as { items: unknown }[];
    if (!rows.length) throw new Error('empty');
    return { items: normalizeSponsors(rows[0].items), backup: false };
  } catch {
    return { items: SAMPLE_SPONSORS, backup: true };
  }
}

export type SponsorEvent = 'impression' | 'detail' | 'website' | 'video';

/** Counts views and clicks (per view / per click, not per person). Fire-and-forget; never breaks the page. */
export function trackSponsor(ids: string[], kind: SponsorEvent) {
  try {
    const { url, key } = env();
    if (!url || !key || typeof window === 'undefined' || !ids.length) return;
    void fetch(`${url}/rest/v1/rpc/gt_sponsor_track_v1`, {
      method: 'POST', keepalive: true,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_ids: ids.slice(0, 60), p_kind: kind }),
    }).catch(() => {});
  } catch { /* counting must never break the page */ }
}
