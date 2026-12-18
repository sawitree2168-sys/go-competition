"use client";
import {useState} from 'react';

/** ปุ่มแชร์ข่าวสำหรับผู้เข้าชม: แชร์ (เมนูของเครื่อง) · LINE · Facebook · คัดลอกลิงก์ */
export default function NewsShare({title}: {title: string}) {
  const [copied, setCopied] = useState(false);
  const url = () => location.href.split('#')[0];
  async function copy() {
    try { await navigator.clipboard.writeText(url()); }
    catch { prompt('คัดลอกลิงก์ข่าว', url()); return; }
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({title, text: title, url: url()}); return; } catch { return; } }
    void copy();
  }
  const open = (href: string) => window.open(href, '_blank', 'noopener,noreferrer');
  const btn = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-bold';
  return <div className="rounded-2xl border-2 border-[#e3c477] bg-[#fffaf0] p-4">
    <p className="mb-3 font-bold text-[#0b2f66]">ส่งข่าวนี้ให้เพื่อน ๆ และผู้ปกครอง</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button type="button" onClick={share} className={`${btn} bg-[#113671] text-white`}>📤 แชร์</button>
      <button type="button" onClick={() => open(`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url())}&text=${encodeURIComponent(title)}`)} className={`${btn} bg-[#06c755] text-white`}>LINE</button>
      <button type="button" onClick={() => open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url())}`)} className={`${btn} bg-[#1877f2] text-white`}>Facebook</button>
      <button type="button" onClick={copy} aria-live="polite" className={`${btn} border-2 border-[#113671] bg-white text-[#113671]`}>{copied ? '✓ คัดลอกแล้ว' : '🔗 คัดลอกลิงก์'}</button>
    </div>
  </div>;
}
