'use client';
import { useEffect, useRef, useState } from 'react';
import { SAMPLE_LABEL, trackSponsor, videoEmbed, type Sponsor } from '@/lib/sponsors';
import { SponsorLogo } from './SponsorLogo';

/** One tap on a logo opens this: company, products, services, video and the official website. */
export function SponsorModal({ sponsor, onClose, preview = false }: { sponsor: Sponsor | null; onClose: () => void; preview?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (sponsor && !d.open) { d.showModal(); setPlaying(false); if (!preview) trackSponsor([sponsor.id], 'detail'); }
    if (!sponsor && d.open) d.close();
  }, [sponsor, preview]);
  const embed = sponsor ? videoEmbed(sponsor.video) : null;
  const blocks = sponsor ? ([['เกี่ยวกับบริษัท', sponsor.description], ['สินค้า', sponsor.products], ['บริการ', sponsor.services]] as const).filter(([, v]) => v.trim()) : [];
  return (
    <dialog ref={ref} className="sp-modal" aria-labelledby="sp-modal-title" onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      {sponsor && <div className="sp-modal-card">
        <button type="button" className="sp-modal-x" aria-label="ปิด" onClick={onClose}>×</button>
        <div className="sp-modal-head">
          <div className="sp-modal-logo"><SponsorLogo src={sponsor.logo} fallback={sponsor.fallback} name={sponsor.name} /></div>
          <div>
            <p className="sp-eyebrow">ผู้สนับสนุนอย่างเป็นทางการ</p>
            <h2 id="sp-modal-title">{sponsor.name}</h2>
            {sponsor.sample && <span className="sp-chip">{SAMPLE_LABEL}</span>}
          </div>
        </div>
        <div className="sp-modal-body">
          {blocks.map(([label, value]) => <section key={label}><h3>{label}</h3><p>{value}</p></section>)}
          {!blocks.length && <p className="sp-muted">ยังไม่มีรายละเอียดบริษัท สินค้า และบริการ — รอข้อมูลจากผู้สนับสนุน</p>}
          {sponsor.video && <section><h3>วิดีโอ</h3>
            {embed ? (playing
              ? <div className="sp-video"><iframe src={embed} title={`วิดีโอ ${sponsor.name}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /></div>
              : <button type="button" className="sp-video sp-video-play" onClick={() => { setPlaying(true); if (!preview) trackSponsor([sponsor.id], 'video'); }}><span aria-hidden>▶</span> ดูวิดีโอ</button>)
              : <a className="sp-btn-outline" href={sponsor.video} target="_blank" rel="noopener noreferrer" onClick={() => { if (!preview) trackSponsor([sponsor.id], 'video'); }}>▶ เปิดวิดีโอ</a>}
          </section>}
        </div>
        <div className="sp-modal-foot">
          {(() => {
            const links = ([['เว็บไซต์ Official', sponsor.website, 'sp-btn-gold'], ['เพจ Facebook', sponsor.facebook, 'sp-btn-outline'], ['ติดต่อแอดมิน (LINE)', sponsor.line, 'sp-btn-outline']] as const).filter(([, url]) => url);
            if (!links.length) return <span className="sp-muted">ยังไม่มีลิงก์เว็บไซต์</span>;
            return <div className="sp-links">{links.map(([label, url, cls]) =>
              <a key={label} className={cls} href={url} target="_blank" rel="noopener noreferrer" onClick={() => { if (!preview) trackSponsor([sponsor.id], 'website'); }}>{label} ↗</a>)}</div>;
          })()}
          <button type="button" className="sp-btn-outline" onClick={onClose}>ปิด</button>
        </div>
      </div>}
    </dialog>
  );
}
