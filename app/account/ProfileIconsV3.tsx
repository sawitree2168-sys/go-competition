/* Crisp line icons for the V3 athlete profile (approved mockup, 7 ธ.ค. 2569).
   Drawn as SVG so they stay sharp at every size; colour comes from CSS `color`. */
import type { ReactElement } from "react";

export type V3IconName =
  | "match" | "win" | "lose" | "rate" | "history" | "achievement" | "certificate" | "prize"
  | "bank" | "document" | "team" | "portfolio" | "school" | "academy" | "pencil" | "person" | "chart";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const T = { fill: "currentColor", fillOpacity: 0.16 };

const PATHS: Record<V3IconName, ReactElement> = {
  match: <g {...S}><rect x="3.5" y="3.5" width="17" height="17" rx="2" {...T} stroke="currentColor" /><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /></g>,
  win: <g {...S}><path d="M7 4h10v4.5a5 5 0 0 1-10 0z" {...T} stroke="currentColor" /><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 3.6M17 6h2.5a2.5 2.5 0 0 1-2.6 3.6M12 13.5V17M8.5 20h7M9.5 17h5v3h-5z" /></g>,
  lose: <g {...S}><circle cx="12" cy="12" r="8.5" {...T} stroke="currentColor" /><path d="m9 9 6 6M15 9l-6 6" strokeWidth="2" /></g>,
  rate: <g {...S}><circle cx="12" cy="12" r="8.5" {...T} stroke="currentColor" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><path d="m12 12 6.5-6.5M16 5.5h2.5V8" /></g>,
  history: <g {...S}><rect x="3.5" y="5" width="17" height="15" rx="2" {...T} stroke="currentColor" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /><path d="M7.5 13h1.5M11.3 13h1.5M15 13h1.5M7.5 16.3h1.5M11.3 16.3h1.5" strokeWidth="2" /></g>,
  achievement: <g {...S}><path d="M8.5 4h7v4.2a3.5 3.5 0 0 1-7 0z" {...T} stroke="currentColor" /><path d="M8.5 5.5H7a1.8 1.8 0 0 0 1.8 2.6M15.5 5.5H17a1.8 1.8 0 0 1-1.8 2.6M12 11.7v2.8M9.7 17h4.6M10.5 14.5h3V17h-3z" /><path d="M5.2 8.5c-1.4 2.6-1 6 1.6 8.3M18.8 8.5c1.4 2.6 1 6-1.6 8.3M4.6 11.6l1.6.6M4.9 14.6l1.7-.1M19.4 11.6l-1.6.6M19.1 14.6l-1.7-.1" /></g>,
  certificate: <g {...S}><rect x="3" y="4.5" width="18" height="12.5" rx="1.6" {...T} stroke="currentColor" /><path d="M6.5 8.3h8M6.5 11.3h5" /><circle cx="16.5" cy="14.5" r="2.6" fill="var(--v3-bg, #fff)" /><path d="m15.3 16.8-.8 3.7 2-1 2 1-.8-3.7" /></g>,
  prize: <g {...S}><ellipse cx="9" cy="15.5" rx="5.5" ry="2.2" {...T} stroke="currentColor" /><path d="M3.5 15.5v2.6c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2v-2.6" /><ellipse cx="15" cy="7" rx="5.5" ry="2.2" {...T} stroke="currentColor" /><path d="M9.5 7v6.2M20.5 7v6c0 1.1-2 2-4.6 2.2M9.5 9.8c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2" /></g>,
  bank: <g {...S}><path d="M3 9.2 12 4l9 5.2z" {...T} stroke="currentColor" /><path d="M5 9.5v8M9.7 9.5v8M14.3 9.5v8M19 9.5v8M3.5 17.7h17M3 20.5h18" /></g>,
  document: <g {...S}><path d="M6 3.5h8.5L19 8v12.5H6z" {...T} stroke="currentColor" /><path d="M14.5 3.5V8H19M9 12h7M9 15h7M9 18h4.5" /></g>,
  team: <g {...S}><circle cx="12" cy="7.5" r="3" {...T} stroke="currentColor" /><circle cx="5.6" cy="9.5" r="2.3" /><circle cx="18.4" cy="9.5" r="2.3" /><path d="M6.8 19.5a5.2 5.2 0 0 1 10.4 0M1.8 18.5a4 4 0 0 1 5-3.7M22.2 18.5a4 4 0 0 0-5-3.7" /></g>,
  portfolio: <g {...S}><path d="M12 6.5C9.8 5 6.7 4.6 3.5 5v13.5c3.2-.4 6.3 0 8.5 1.5 2.2-1.5 5.3-1.9 8.5-1.5V5c-3.2-.4-6.3 0-8.5 1.5z" {...T} stroke="currentColor" /><path d="M12 6.5V20" /></g>,
  school: <g {...S}><path d="M8 20.5V9.5L12 6l4 3.5v11" {...T} stroke="currentColor" /><path d="M2.5 20.5h19M3.5 20.5v-7H8M20.5 20.5v-7H16M12 6V2.8l3 .9-3 .9M10.5 20.5v-3.5h3v3.5M5.3 16h1M17.7 16h1" /><circle cx="12" cy="11.5" r="1.4" /></g>,
  academy: <g {...S}><path d="M2 9.5 12 5l10 4.5-10 4.5z" {...T} stroke="currentColor" /><path d="M6 11.3v4.4c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.4M20 10.4v5" /><circle cx="20" cy="16.4" r="1" fill="currentColor" /></g>,
  pencil: <g {...S}><path d="M15.5 4.5 19.5 8.5 8.5 19.5H4.5v-4z" {...T} stroke="currentColor" /><path d="m13 7 4 4" /></g>,
  person: <g {...S}><circle cx="12" cy="8" r="3.8" fill="currentColor" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0z" fill="currentColor" /></g>,
  chart: <g fill="currentColor"><rect x="3.5" y="13" width="4" height="7.5" rx="1" /><rect x="10" y="9" width="4" height="11.5" rx="1" /><rect x="16.5" y="4.5" width="4" height="16" rx="1" /></g>,
};

export function V3Icon({ name, className = "v3-ic" }: { name: V3IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>{PATHS[name]}</svg>;
}

/** Laurel branch beside the ATHLETE PROFILE title and inside the rank badge. Mirror with `flip`. */
export function Laurel({ flip = false, className = "v3-laurel" }: { flip?: boolean; className?: string }) {
  // Leaves sit along a quadratic stem P0 → P2 (bottom → top), alternating outside / inside.
  const P0 = [28, 47], P1 = [4, 30], P2 = [20, 4];
  const leaves = Array.from({ length: 8 }, (_, i) => {
    const t = 0.1 + i * 0.115, u = 1 - t;
    const x = u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0], y = u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1];
    const dx = 2 * u * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]), dy = 2 * u * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90 + (i % 2 ? 38 : -38);
    const side = i % 2 ? 1 : -1, nx = (-dy / Math.hypot(dx, dy)) * 3.4 * side, ny = (dx / Math.hypot(dx, dy)) * 3.4 * side;
    const cx = (x + nx).toFixed(2), cy = (y + ny).toFixed(2), r = 1 - i * 0.045;
    return <ellipse key={i} cx={cx} cy={cy} rx={(2.6 * r).toFixed(2)} ry={(5.6 * r).toFixed(2)} transform={`rotate(${ang.toFixed(1)} ${cx} ${cy})`} />;
  });
  return (
    <svg viewBox="0 0 40 50" aria-hidden="true" focusable="false" className={className} style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <defs><linearGradient id="v3-laurel-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff1b8" /><stop offset=".5" stopColor="#e2b24a" /><stop offset="1" stopColor="#a8741a" /></linearGradient></defs>
      <path d="M28 47Q4 30 20 4" fill="none" stroke="url(#v3-laurel-g)" strokeWidth="1.6" strokeLinecap="round" />
      <g fill="url(#v3-laurel-g)">{leaves}</g>
    </svg>
  );
}
