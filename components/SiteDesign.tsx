import Link from "next/link";
import MenuIcon, { type MenuIconName } from "./MenuIcon";

export function PageHero({ title, sub }: { title: string; sub?: string }) {
  return <section className="site-hero"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div></section>;
}
/** Reuse the existing homepage artwork, without cropping or stretching. */
export function AthleteHomeBanner() {
  return <section aria-label="GO TOURNAMENT" className="w-full overflow-hidden bg-[#eaf2fc]"><picture><img src="/banners/go-tournament-home.png" alt="GO TOURNAMENT" width={2048} height={684} className="block h-auto w-full" fetchPriority="high" /></picture></section>;
}
const mobileFooterLinks = [
  ["/tournaments", "รายการแข่งขัน", "trophy"],
  ["/results", "ผลการแข่งขัน", "stats"],
  ["/dan", "ทำเนียบนักกีฬา", "athlete"],
  ["/gallery", "อัลบั้มภาพ", "camera"],
  ["/faq", "วิธีใช้งาน", "book"],
  ["/about", "ติดต่อเรา", "chat"],
] as const;

export function SiteFooter() {
  return <footer className="site-footer gt-footer">
    <style>{`
      .gt-footer .gt-footer-mobile{display:none}
      @media screen and (max-width:767px){
        .gt-directory.gt-directory-home:has(> .gt-footer){padding-bottom:0!important;margin-bottom:0!important}
        .gt > .pb-10:has(> :last-child > .gt-footer:last-child){padding-bottom:0!important}
        .site-footer.gt-footer{background:#06194c!important;border-top:3px solid #ebc348;margin-top:22px;color:#fff}
        .site-footer.gt-footer::after,.gt-footer .gt-footer-desktop{display:none}
        .gt-footer .gt-footer-mobile{display:block;padding:0 clamp(12px,4.3vw,22px);max-width:560px}
        .gt-footer-mobile strong{display:flex;align-items:center;gap:10px;color:white;font-size:17px;line-height:1.3;padding:15px 0 13px}
        .gt-footer-mobile .stones{display:flex;align-items:center}
        .gt-footer-mobile .stones:before,.gt-footer-mobile .stones:after{content:"";width:21px;height:21px;border-radius:50%;background:radial-gradient(circle at 32% 25%,#828895,#191b22 38%,#040507 75%);box-shadow:0 2px 4px #0005}
        .gt-footer-mobile .stones:after{margin-left:-5px;margin-top:3px;background:radial-gradient(circle at 35% 22%,white,#e8ebf0 56%,#979eaf)}
        .gt-footer .gt-footer-mobile nav{display:grid;grid-template-columns:1fr 1fr;margin:0;padding:7px 0;gap:0 10px;border-block:1px solid #ffffff40}
        .gt-footer .gt-footer-mobile nav a{display:flex;align-items:center;gap:clamp(6px,2vw,11px);min-height:46px;font-size:clamp(13px,3.8vw,16px);font-weight:500;line-height:1.45;color:#fff!important;text-decoration:none}
        .gt-footer-mobile a:focus-visible{outline:2px solid #ffd458;outline-offset:1px}
        .gt-footer-mobile a:active{background:#ffffff18}
        .gt-footer-mobile a svg{width:22px;height:22px;flex-shrink:0;color:#ffd458!important}
        .gt-footer-mobile small{display:block;text-align:center;font-size:12px;color:#d5e2ff;padding:11px 0 13px}
      }
    `}</style>
    <div className="gt-footer-desktop"><strong>⚫⚪ GO TOURNAMENT</strong><p>ร่วมสร้างฐานข้อมูลและติดตามผลงานนักกีฬาหมากล้อม</p><nav aria-label="ลิงก์ท้ายเว็บไซต์"><Link href="/about">เกี่ยวกับและติดต่อ</Link><Link href="/faq">วิธีใช้งาน</Link><Link href="/results/submit">ส่งภาพผลการแข่งขัน</Link></nav></div>
    <div className="gt-footer-mobile">
      <strong><span className="stones" aria-hidden="true"/>GO TOURNAMENT</strong>
      <nav aria-label="ลิงก์ท้ายเว็บไซต์บนมือถือ">
        {mobileFooterLinks.map(([href,label,icon])=><Link href={href} key={href}>
          {icon==="camera"||icon==="book"||icon==="chat" ?
            <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" fill="none">
              {icon==="camera"?<><path d="M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/></>:
               icon==="book"?<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>:
               <path d="M5 17Q2 15 2 11C2 1 22 1 22 11q0 9-13 8l-6 2Z"/>}
            </svg> : <MenuIcon name={icon}/>}
          {label}
        </Link>)}
      </nav>
      <small>© {new Date().getFullYear()} GO TOURNAMENT</small>
    </div>
  </footer>;
}
export function SectionHeading({ children, icon="trophy" }: { children: React.ReactNode; icon?: MenuIconName }) {
  return <h2 className="site-section-title"><MenuIcon name={icon}/>{children}</h2>;
}
export function SiteShortcuts() {
 const links = [{href:"/tournaments",label:"การแข่งขัน",icon:"trophy"},{href:"/results",label:"ผลการแข่งขัน",icon:"stats"},{href:"/dan",label:"ทำเนียบนักกีฬา",icon:"athlete"},{href:"/go-fan",label:"GO FAN",icon:"entrants"}] as const;
 return <nav className="site-shortcuts" aria-label="บริการหลัก">{links.map(x=><Link key={x.href} href={x.href}><MenuIcon name={x.icon}/><strong>{x.label}</strong><span>›</span></Link>)}</nav>;
}
