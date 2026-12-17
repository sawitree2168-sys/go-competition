'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { fetchPublishedSponsors, isShowing, SAMPLE_LABEL, trackSponsor, type Sponsor } from '@/lib/sponsors';
import { SponsorLogo } from './SponsorLogo';
import { SponsorModal } from './SponsorModal';

const HIDDEN = /^\/(sponsors|receipt|api)(\/|$)/;
const SLIDE_MS = 4000;

let cache: Promise<{ items: Sponsor[]; backup: boolean }> | null = null;
/** One request per visit, shared by every page (the strip stays mounted while moving between pages). */
export function loadSponsors() { return (cache ??= fetchPublishedSponsors()); }

/** Sponsor band shown at the end of every page — normal page flow, never covers content or menus. */
export default function SponsorStrip() {
  const path = usePathname() ?? '/';
  const [items, setItems] = useState<Sponsor[] | null>(null);
  useEffect(() => { let live = true; void loadSponsors().then(r => { if (live) setItems(r.items); }); return () => { live = false; }; }, []);
  const showing = (items ?? []).filter(s => isShowing(s));
  useEffect(() => { if (showing.length && !HIDDEN.test(path)) trackSponsor(showing.map(s => s.id), 'impression'); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, items]);
  if (HIDDEN.test(path) || !showing.length) return null;
  return <SponsorBand items={showing} />;
}

/** The band itself (also used by the admin preview with preview=true: no counting). */
export function SponsorBand({ items, preview = false, title = 'ผู้สนับสนุนอย่างเป็นทางการ' }: { items: Sponsor[]; preview?: boolean; title?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Sponsor | null>(null);
  const [paused, setPaused] = useState(false);
  const resume = useRef<number | null>(null);
  const sample = items.some(s => s.sample);

  useEffect(() => {
    if (paused || open || items.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => {
      const el = track.current;
      if (!el || document.hidden) return;
      const card = el.querySelector<HTMLElement>('.sp-card');
      const step = card ? card.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0') : el.clientWidth / 2;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step, behavior: 'smooth' });
    }, SLIDE_MS);
    return () => window.clearInterval(t);
  }, [paused, open, items.length]);

  const holdThenResume = () => {
    setPaused(true);
    if (resume.current) window.clearTimeout(resume.current);
    resume.current = window.setTimeout(() => setPaused(false), 8000);
  };
  const nudge = (dir: 1 | -1) => {
    const el = track.current; if (!el) return;
    holdThenResume();
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section className="sp-band" aria-labelledby={preview ? undefined : 'sp-band-title'} aria-label={preview ? 'ตัวอย่างแถบผู้สนับสนุน' : undefined}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="sp-band-inner">
        <div className="sp-band-head">
          <h2 id={preview ? undefined : 'sp-band-title'}><span className="sp-star" aria-hidden>★</span>{title}</h2>
          <div className="sp-band-actions">
            {sample && <span className="sp-chip">{SAMPLE_LABEL}</span>}
            <Link href="/sponsors" className="sp-link">ดูทั้งหมด →</Link>
          </div>
        </div>
        <div className="sp-band-row">
          <button type="button" className="sp-arrow" aria-label="เลื่อนไปทางซ้าย" onClick={() => nudge(-1)}>‹</button>
          <div ref={track} className="sp-track" role="list" onTouchStart={holdThenResume} onPointerDown={holdThenResume}>
            {items.map(s => (
              <div role="listitem" key={s.id} className="sp-card-wrap">
                <button type="button" className="sp-card" onClick={() => setOpen(s)} aria-label={`ดูรายละเอียด ${s.name}`}>
                  <SponsorLogo src={s.logo} fallback={s.fallback} name={s.name} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="sp-arrow" aria-label="เลื่อนไปทางขวา" onClick={() => nudge(1)}>›</button>
        </div>
      </div>
      <SponsorModal sponsor={open} onClose={() => setOpen(null)} preview={preview} />
    </section>
  );
}

