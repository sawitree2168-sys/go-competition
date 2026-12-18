import {publicDb} from '@/app/tournaments/[id]/_ui/data';
import {NEWS_COLUMNS, normalizePost, sortPosts, type NewsPost} from './site-news-posts';

/** Published managed posts (server). null = table unreachable → callers keep their old fallback. */
export async function loadNewsPosts(): Promise<NewsPost[] | null> {
  const db = publicDb();
  if (!db) return null;
  const {data, error} = await db.from('gt_site_news_v1').select(NEWS_COLUMNS)
    .eq('status', 'published').is('deleted_at', null).limit(500);
  if (error) return null;
  return sortPosts((data ?? []).map(r => normalizePost(r as Record<string, unknown>)));
}
