/* eslint-disable @next/next/no-img-element -- decorative PNGs from /public/profile-ui once delivered */
import { PROFILE_ASSETS, assetUrl, type ProfileAsset } from "@/lib/profile-assets";

type P = { className?: string };
const s = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Icon = {
  home: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" /></svg>,
  trophy: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8.5 20.5h7M9.5 17h5" /></svg>,
  certificate: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z" /><path d="M14 3v5h5M8.5 12.5h7M8.5 16h5" /></svg>,
  money: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><ellipse cx="12" cy="6" rx="7" ry="2.8" /><path d="M5 6v4c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 10v4c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-4M5 14v4c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-4" /></svg>,
  institution: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><circle cx="12" cy="7.5" r="2.8" /><circle cx="5.5" cy="9" r="2.2" /><circle cx="18.5" cy="9" r="2.2" /><path d="M7 19.5c.4-3.3 2.3-5.3 5-5.3s4.6 2 5 5.3M1.8 18.5c.3-2.3 1.6-3.7 3.7-3.7M22.2 18.5c-.3-2.3-1.6-3.7-3.7-3.7" /></svg>,
  chart: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="M3.5 20.5h17M5 16l4.5-5 3.5 3 6-7" /><path d="M15 7h4v4" /></svg>,
  user: ({ className = "h-4 w-4" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20.5c.6-4 3.6-6.4 7.5-6.4s6.9 2.4 7.5 6.4" /></svg>,
  school: ({ className = "h-4 w-4" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-5h6v5M10 11h4" /></svg>,
  id: ({ className = "h-4 w-4" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.6 1.6-2.4 3-2.4s2.5.8 3 2.4M14.5 10h4M14.5 13.5h3" /></svg>,
  edit: ({ className = "h-4 w-4" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="m15 4 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-4-4L5 15z" /></svg>,
  x: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s} strokeWidth={2.4}><circle cx="12" cy="12" r="9" /><path d="m8.5 8.5 7 7M15.5 8.5l-7 7" /></svg>,
  bars: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor"><rect x="4" y="13" width="4" height="7" rx="1" /><rect x="10" y="9" width="4" height="11" rx="1" /><rect x="16" y="4.5" width="4" height="15.5" rx="1" /></svg>,
  award: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><circle cx="12" cy="9" r="5.5" /><path d="m12 6.3.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 8.4l2-.3z" fill="currentColor" stroke="none" /><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7" /></svg>,
  check: ({ className = "h-5 w-5" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor"><circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></svg>,
  portfolio: ({ className = "h-6 w-6" }: P) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...s}><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z" /><path d="M14 3v5h5" /><circle cx="12" cy="13" r="2.6" /><path d="M8.5 18.5c.6-1.6 1.8-2.4 3.5-2.4s2.9.8 3.5 2.4" /></svg>,
};

/** Solid gold / silver / bronze cup (CSS-free SVG) — swapped for 08/09/10-trophy-*.png when delivered. */
export function Cup({ tone, className = "h-6 w-6" }: { tone: "gold" | "silver" | "bronze"; className?: string }) {
  const asset: ProfileAsset = tone === "gold" ? "trophyGold" : tone === "silver" ? "trophySilver" : "trophyBronze";
  const url = assetUrl(PROFILE_ASSETS[asset]);
  if (url) return <img src={url} alt="" aria-hidden="true" className={`${className} object-contain`} />;
  const [a, b, c] = tone === "gold" ? ["#ffe07a", "#efbf35", "#a8760c"] : tone === "silver" ? ["#f4f6f9", "#bcc4cf", "#6c7684"] : ["#f6c08f", "#cd7f3a", "#7b4313"];
  const id = `cup-${tone}`;
  return <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset=".55" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient></defs>
    <path d="M9 4h14v7a7 7 0 0 1-14 0z" fill={`url(#${id})`} stroke={c} strokeWidth="1" />
    <path d="M9 6.5H5.5a4.5 4.5 0 0 0 4.4 5.3M23 6.5h3.5a4.5 4.5 0 0 1-4.4 5.3" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
    <path d="M14 18h4v4h-4z" fill={b} /><rect x="10" y="22" width="12" height="3" rx="1" fill={c} /><rect x="8.5" y="25" width="15" height="3.5" rx="1.2" fill="#2b2b2b" />
    <path d="m16 7.2 1.2 2.4 2.6.4-1.9 1.8.45 2.6L16 13.2l-2.35 1.2.45-2.6-1.9-1.8 2.6-.4z" fill="#fff" fillOpacity=".85" />
  </svg>;
}

/** Tab / section icon: the delivered PNG when ready, otherwise the crisp SVG stand-in. */
export function TabIcon({ name, className = "h-6 w-6" }: { name: "home" | "trophy" | "certificate" | "money" | "institution" | "portfolio"; className?: string }) {
  const map = { home: "iconHome", trophy: "iconTrophy", certificate: "iconCertificate", money: "iconMoney", institution: "iconInstitution" } as const;
  const asset = name in map ? PROFILE_ASSETS[map[name as keyof typeof map]] : null;
  const url = asset ? assetUrl(asset) : null;
  if (url) return <img src={url} alt="" aria-hidden="true" className={`${className} object-contain`} />;
  const C = Icon[name];
  return <C className={className} />;
}
