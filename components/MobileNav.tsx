"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import MenuIcon, { type MenuIconName } from "./MenuIcon";

const tabs: { label: string; href: string; icon: MenuIconName }[] = [
  { label: "หน้าแรก", href: "/", icon: "home" },
  { label: "แข่งขัน", href: "/tournaments", icon: "trophy" },
  { label: "GO FAN", href: "/go-fan", icon: "fan" },
  { label: "ทำเนียบ", href: "/dan", icon: "athlete" },
  { label: "โปรไฟล์", href: "/account", icon: "athlete" },
  { label: "เมนู", href: "/menu", icon: "menu" },
];

const rankingTab = { href: "/dan" } as const;

/** A single persistent navigation bar, shared by every mobile page. */
export default function MobileNav() {
  const pathname = usePathname();
  if(/^\/(organizer|referee|institution)(\/|$)/.test(pathname))return null;
  const isRanking = pathname === "/dan";
  const visibleTabs = tabs;
  const active = isRanking ? rankingTab.href : pathname === "/" ? "/"
    : pathname.startsWith("/go-fan") ? "/go-fan"
    : pathname.startsWith("/athletes") ? "/dan"
    : /^\/account(\/|$)/.test(pathname) ? "/account"
    : /^\/(tournaments|results|register|competition)(\/|$)/.test(pathname) ? "/tournaments"
    : "/menu";
  return (
    <nav aria-label="เมนูหลักบนมือถือ" className="gt-global-mobile-nav">
      {visibleTabs.map((tab) => (
        <Link key={tab.href} href={tab.href} prefetch={tab.href === "/account" ? false : undefined} aria-label={tab.href === "/account" ? "โปรไฟล์ของฉัน" : tab.label} aria-current={active === tab.href ? "page" : undefined}>
          <MenuIcon name={tab.icon} className="h-6 w-6" />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
