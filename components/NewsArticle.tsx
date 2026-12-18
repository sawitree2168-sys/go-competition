/* eslint-disable @next/next/no-img-element -- admin-managed news images (storage / Drive / site paths) */
import Link from 'next/link';
import {thaiDate} from '@/lib/division-display';
import NewsShare from './NewsShare';
import {CATEGORY_LABEL, DEFAULT_COVER, type NewsPost} from '@/lib/site-news-posts';

type ArticlePost = Pick<NewsPost, 'title' | 'summary' | 'body' | 'sections' | 'category' | 'news_date' | 'link_url' | 'link_label' | 'cover_url' | 'cover_alt'>;

function Paragraphs({text}: {text: string}) {
  return <>{text.split(/\n{2,}|\r?\n/).map(t => t.trim()).filter(Boolean).map((t, i) => <p key={i}>{t}</p>)}</>;
}

/** One managed news article — the public page and the admin preview render the same thing. */
export default function NewsArticle({post, preview = false}: {post: ArticlePost; preview?: boolean}) {
  const external = !!post.link_url && /^https:/i.test(post.link_url);
  const more = post.link_url && (external
    ? <a href={post.link_url} target="_blank" rel="noopener noreferrer" className="gt-cta-btn inline-flex min-h-12 items-center px-5 font-semibold">{post.link_label || 'อ่านเพิ่มเติม'} ↗</a>
    : <Link href={post.link_url} className="gt-cta-btn inline-flex min-h-12 items-center px-5 font-semibold" prefetch={false}>{post.link_label || 'อ่านเพิ่มเติม'} →</Link>);
  let n = 0;
  return <article className="gt-card news-article overflow-hidden">
    <style>{`
    .news-article .na-cover{display:block;width:100%;height:auto;max-height:520px;object-fit:contain;background:#eaf3ff;border-bottom:3px solid #d6ac4c}
    .news-article .na-body{padding:22px;display:flex;flex-direction:column;gap:16px}
    .news-article .na-meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:#536580;font-size:14px}
    .news-article .na-chip{background:#113671;color:#fff;border-radius:999px;padding:3px 12px;font-weight:600;font-size:13px}
    .news-article h2.na-title{font-size:clamp(22px,3vw,30px);font-weight:800;color:#0b2f66;line-height:1.3}
    .news-article .na-summary{font-size:18px;color:#16386c;font-weight:600;border-left:4px solid #d6ac4c;padding-left:12px}
    .news-article p{line-height:1.75;color:#1d3557}
    .news-article .na-sec{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;align-items:center;border:1px solid #cbdcf1;border-radius:16px;padding:16px;background:linear-gradient(#fff,#f5f9ff)}
    .news-article .na-sec.flip>.na-img{order:2}
    .news-article .na-sec.noimg{grid-template-columns:1fr}
    .news-article .na-img{width:100%;height:auto;border-radius:12px;border:2px solid #e3c477;background:#eaf3ff}
    .news-article .na-sec h3{font-size:20px;font-weight:800;color:#0b3a8c;margin-bottom:6px}
    @media(max-width:767px){.news-article .na-body{padding:16px}.news-article .na-sec{grid-template-columns:1fr;gap:12px;padding:12px}.news-article .na-sec.flip>.na-img{order:0}.news-article .na-summary{font-size:16px}}
    `}</style>
    <img className="na-cover" src={post.cover_url || DEFAULT_COVER} alt={post.cover_alt || post.title}/>
    <div className="na-body">
      <div className="na-meta"><span className="na-chip">{CATEGORY_LABEL[post.category] ?? 'ประกาศ'}</span><time dateTime={post.news_date}>{thaiDate(post.news_date)}</time>{preview && <span className="rounded-full bg-amber-100 px-3 py-0.5 text-amber-900">ตัวอย่างก่อนเผยแพร่</span>}</div>
      <h2 className="na-title">{post.title || 'หัวข้อข่าว'}</h2>
      {post.summary && <p className="na-summary">{post.summary}</p>}
      {post.body && <div className="space-y-3"><Paragraphs text={post.body}/></div>}
      {post.sections.filter(s => s.heading || s.text || s.image).map((s, i) => {
        const flip = s.image ? (n++ % 2 === 1) : false;
        return <section key={i} className={`na-sec${s.image ? '' : ' noimg'}${flip ? ' flip' : ''}`}>
          {s.image && <img className="na-img" src={s.image} alt={s.image_alt || s.heading || ''} loading="lazy"/>}
          <div>{s.heading && <h3>{s.heading}</h3>}<Paragraphs text={s.text}/></div>
        </section>;
      })}
      {more && <div>{more}</div>}
      {!preview && <NewsShare title={post.title}/>}
    </div>
  </article>;
}
