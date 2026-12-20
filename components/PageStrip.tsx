"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BackLink from "./BackLink";
import MenuIcon from "./MenuIcon";
import { EyeIcon, usePublicVisits } from "./PublicVisits";
import { visitNumber, visitSection } from "@/lib/public-visits";
import css from "./PageStrip.module.css";

/** Where "ย้อนกลับ" goes when this page was the first one opened (shared link, LINE). */
function parentOf(path: string) {
  if (/^\/tournaments\/[^/]+\/.+/.test(path)) return path.split("/").slice(0, 3).join("/");
  if (/^\/login\/.+/.test(path)) return "/login";
  if (/^\/(account\/.+|my-applications)/.test(path)) return "/account";
  const parent = path.match(/^\/(tournaments|news|results|stats|elo-rating)\/.+/)?.[1];
  return parent ? `/${parent}` : /^\/athletes\/.+/.test(path) ? "/dan" : "/";
}

/** Thin row under the site bar of every page: back, home, and (public pages only) how often this section was opened. */
export default function PageStrip() {
  const path = usePathname() ?? "/";
  const { data } = usePublicVisits();
  // Sign-in, account and role pages: back and home only, never a visit count.
  const own = /^\/(referee|account|my-applications|institution|login|signup)(\/|$)/.test(path);
  if (/^\/(organizer|register|menu|preview)(\/|$)/.test(path) || /^\/tournaments\/[^/]+\/register/.test(path)) return null;
  const home = path === "/", all = path === "/stats/visits";
  const event = path.match(/^\/tournaments\/[0-9a-f-]{36}/)?.[0];
  const section = all || own ? null : visitSection(path);
  // An event has its own count (from 100 views); every other page shows the count of its section.
  const n = event ? data?.pages[event] : data?.groups.find((g) => g.key === section?.key)?.n;
  const label = event ? "งานนี้" : section?.label;
  const count = n && label ? <><EyeIcon className={css.eye} /><span className={css.text}><span>{label}</span> <b><i>เข้าชม </i>{visitNumber(n)} ครั้ง</b></span></> : null;
  return (
    <div className={`${css.strip} gt-page-strip`}>
      <div>
        {home ? <span className={css.count}>{count}</span> : <nav aria-label="ย้อนกลับและหน้าแรก">
          <BackLink href={parentOf(path)} label="← ย้อนกลับ" />
          <Link href="/"><MenuIcon name="home" />หน้าแรก</Link>
        </nav>}
        {home ? data && <Link href="/stats/visits" prefetch={false} className={css.count}><span className={css.text}><span>ทั้งเว็บ</span> <b>{visitNumber(data.total)} ครั้ง ›</b></span></Link>
          : count && <Link href="/stats/visits" prefetch={false} className={css.count} aria-label={`${label} เข้าชม ${visitNumber(n!)} ครั้ง ดูสถิติทั้งเว็บ`}>{count}</Link>}
      </div>
    </div>
  );
}
