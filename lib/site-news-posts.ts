// ข่าวที่แอดมินจัดการเอง (ตาราง gt_site_news_v1) — ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และเบราว์เซอร์
export type NewsCategory = 'announcement' | 'results' | 'registration' | 'article' | 'activity';
export type NewsStatus = 'draft' | 'published' | 'hidden';
export type NewsSection = { heading: string; text: string; image: string; image_alt: string };
export type NewsPost = {
  id: string; legacy_key: string | null; title: string; summary: string; body: string; sections: NewsSection[];
  category: NewsCategory; news_date: string; link_url: string | null; link_label: string | null;
  cover_url: string | null; cover_alt: string | null; status: NewsStatus; pinned: boolean;
  published_at: string | null; deleted_at: string | null; updated_at: string;
};

export const NEWS_COLUMNS = 'id,legacy_key,title,summary,body,sections,category,news_date,link_url,link_label,cover_url,cover_alt,status,pinned,published_at,deleted_at,updated_at';
export const CATEGORY_LABEL: Record<NewsCategory, string> = {
  announcement: 'ประกาศ', results: 'ผลการแข่งขัน', registration: 'รับสมัคร', article: 'บทความ', activity: 'กิจกรรม',
};
export const STATUS_LABEL: Record<NewsStatus, string> = { draft: 'ฉบับร่าง', published: 'เผยแพร่แล้ว', hidden: 'ซ่อนอยู่' };
export const DEFAULT_COVER = '/event-hero-wide.webp';

/** Public link of a managed post. */
export const postHref = (p: Pick<NewsPost, 'id'>) => `/news/post-${p.id}`;

/** Drive share link / file id → image URL that shows on the site; https or site paths pass through. */
export function imageFromInput(value: string): string | null {
  const v = value.trim();
  if (!v) return '';
  const m = v.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?id=)([A-Za-z0-9_-]{10,100})/);
  if (m) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1600`;
  if (/^https:\/\/\S+$/i.test(v) || /^\/[\w./-]+$/.test(v)) return v;
  return null;
}

/** Link field: https URL or site path. */
export function linkFromInput(value: string): string | null {
  const v = value.trim();
  if (!v) return '';
  if (/^https:\/\/\S+$/i.test(v) || /^\/\S*$/.test(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)) return 'https://' + v;
  return null;
}

export function normalizeSections(v: unknown): NewsSection[] {
  if (!Array.isArray(v)) return [];
  return v.map(x => {
    const o = (x ?? {}) as Record<string, unknown>;
    return { heading: String(o.heading ?? ''), text: String(o.text ?? ''), image: String(o.image ?? ''), image_alt: String(o.image_alt ?? '') };
  });
}

export function normalizePost(row: Record<string, unknown>): NewsPost {
  return { ...(row as unknown as NewsPost), sections: normalizeSections(row.sections), summary: String(row.summary ?? ''), body: String(row.body ?? '') };
}

/** Pinned first, then newest date, then latest edit. */
export function sortPosts<T extends Pick<NewsPost, 'pinned' | 'news_date' | 'updated_at'>>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.news_date.localeCompare(a.news_date) || b.updated_at.localeCompare(a.updated_at));
}
