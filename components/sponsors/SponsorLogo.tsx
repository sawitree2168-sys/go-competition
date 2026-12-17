'use client';
import { useState } from 'react';

/** Original logo from Google Drive; if it can't load, the site's backup copy; then just the name. */
export function SponsorLogo({ src, fallback, name, className }: { src: string; fallback?: string; name: string; className?: string }) {
  const [current, setCurrent] = useState(src);
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`sp-logo-text ${className ?? ''}`}>{name}</span>;
  return <img src={current} alt={name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={className} draggable={false}
    onError={() => { if (fallback && current !== fallback) setCurrent(fallback); else setFailed(true); }} />;
}
