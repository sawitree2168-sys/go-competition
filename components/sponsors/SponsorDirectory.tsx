'use client';
import { useEffect, useState } from 'react';
import { isShowing, SAMPLE_LABEL, trackSponsor, type Sponsor } from '@/lib/sponsors';
import { SponsorLogo } from './SponsorLogo';
import { SponsorModal } from './SponsorModal';

/** All sponsors as cards; tap one to open its details. Used by /sponsors and by the admin preview. */
export function SponsorDirectory({ items, preview = false }: { items: Sponsor[]; preview?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState<Sponsor | null>(null);
  useEffect(() => { queueMicrotask(() => setNow(Date.now())); }, []);
  const showing = now === null ? items.filter(s => s.enabled) : items.filter(s => isShowing(s, now));
  useEffect(() => { if (!preview && now !== null && showing.length) trackSponsor(showing.map(s => s.id), 'impression'); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [now, preview]);
  if (!showing.length) return <p className="sp-empty">ยังไม่มีผู้สนับสนุนที่แสดงในช่วงเวลานี้</p>;
  return <>
    {showing.some(s => s.sample) && <p className="sp-note"><span className="sp-chip">{SAMPLE_LABEL}</span> รายชื่อและโลโก้ชุดแรกนำมาจากชีต TGS 2026 - Sponsors และไฟล์โลโก้ต้นฉบับใน Google Drive ของ TGS</p>}
    <ul className="sp-grid">
      {showing.map(s => <li key={s.id}>
        <button type="button" className="sp-tile" onClick={() => setOpen(s)} aria-label={`ดูรายละเอียด ${s.name}`}>
          <span className="sp-tile-logo"><SponsorLogo src={s.logo} fallback={s.fallback} name={s.name} /></span>
          <span className="sp-tile-name">{s.name}</span>
          <span className="sp-tile-more">ดูรายละเอียด</span>
        </button>
      </li>)}
    </ul>
    <SponsorModal sponsor={open} onClose={() => setOpen(null)} preview={preview} />
  </>;
}
