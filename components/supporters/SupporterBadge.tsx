/* eslint-disable @next/next/no-img-element -- small local badge files */
import Link from "next/link";
import { SUPPORTER_LEVELS, badgeSrc, glowFor } from "@/lib/supporters.mjs";
import "./supporters.css";

/** Supporter badge on an athlete profile, in its own box so it is never read as a playing level. */
export default function SupporterBadge({ level }: { level: number | null }) {
  const l = level ? SUPPORTER_LEVELS[level - 1] : null;
  if (!l) return null;
  return <Link href="/supporters" className="su-badge" style={{ borderColor: l.color, boxShadow: glowFor(l.n, 0.8) }}>
    <img src={badgeSrc(l.n)} alt="" />
    <span>ผู้สนับสนุนเว็บไซต์<b>LV.{l.n} {l.name}</b>{l.th}</span>
  </Link>;
}
