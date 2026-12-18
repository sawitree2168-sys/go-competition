import Link from "next/link";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import { PageHero, SiteFooter } from "./SiteDesign";
import MenuIcon, { type MenuIconName } from "./MenuIcon";

/** Frame of the simple public pages (athletes, results, stats, news, FAQ…): site bar, title, content. */
export default function PublicPage({ icon, title, sub, children, current, hero, fullWidth, lightContent }: { icon: MenuIconName; title: string; sub?: string; children: React.ReactNode; current?: string; hero?: React.ReactNode; fullWidth?: boolean; lightContent?: boolean }) {
  return (
    <Shell wide fullWidth={fullWidth}>
      <div className={fullWidth ? "site-public w-full" : "site-public relative left-1/2 w-screen -translate-x-1/2"}>
        <SiteBar current={current} />
        {hero ?? <PageHero title={title} sub={sub}/>}
        <main className={`site-public-content${lightContent ? " gt-light-zone" : ""}`}>{children}</main>
        <SiteFooter/>
      </div>
    </Shell>
  );
}

/** "Coming soon" body for menu items whose content does not exist yet. */
export function ComingSoon({ what }: { what: string }) {
  return (
    <div className="gt-card p-8 text-center">
      <p className="text-lg font-semibold">{what} กำลังจัดทำ</p>
      <p className="mt-2 text-[var(--gt-muted)]">ส่วนนี้จะเปิดให้ใช้งานเร็ว ๆ นี้</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/tournaments" className="gt-cta-btn inline-flex min-h-11 items-center px-5">ดูรายการแข่งขัน</Link>
        <Link href="/" className="gt-outline-btn inline-flex min-h-11 items-center px-5 font-semibold">กลับหน้าแรก</Link>
      </div>
    </div>
  );
}
