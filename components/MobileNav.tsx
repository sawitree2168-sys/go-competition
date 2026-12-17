"use client";

import Link from "next/link";
import { useOptimistic, startTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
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
  const router = useRouter();
  const [selected, select] = useOptimistic(pathname);
  if(/^\/(organizer|referee|institution)(\/|$)/.test(pathname))return null;
  const isRanking = selected === "/dan";
  const visibleTabs = tabs;
  const active = isRanking ? rankingTab.href : selected === "/" ? "/"
    : selected.startsWith("/go-fan") ? "/go-fan"
    : selected.startsWith("/athletes") ? "/dan"
    : /^\/account(\/|$)/.test(selected) ? "/account"
    : /^\/(tournaments|results|register|competition)(\/|$)/.test(selected) ? "/tournaments"
    : "/menu";
  return (
    <nav aria-busy={selected !== pathname} aria-label="เมนูหลักบนมือถือ" className="gt-global-mobile-nav">
      {visibleTabs.map((tab) => (
        <Link key={tab.href} href={tab.href} prefetch={(tab.href === "/" || tab.href === "/go-fan") ? true : tab.href === "/account" ? false : undefined}
          onNavigate={(event) => {
            event.preventDefault();
            startTransition(() => {
              select(tab.href);
              router.push(tab.href);
            });
          }} aria-label={tab.href === "/account" ? "โปรไฟล์ของฉัน" : tab.label} aria-current={active === tab.href ? "page" : undefined}>
          <MenuIcon name={tab.icon} className="h-6 w-6" />
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
