'use client';
import { useState } from 'react';

/** Shows the original logo; if it can't load, tries the site's backup copy, then just the name. */
export function SponsorLogo({ src, fallback, name }: { src: string; fallback?: string; name: string }) {
  const [current, setCurrent] = useState(src);
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return <img src={current} alt={name} loading="lazy" referrerPolicy="no-referrer"
    onError={() => { if (fallback && current !== fallback) setCurrent(fallback); else setHidden(true); }} />;
}
