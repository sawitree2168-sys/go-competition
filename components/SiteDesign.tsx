import Link from "next/link";
import { FooterVisits } from "./PublicVisits";
import MenuIcon, { type MenuIconName } from "./MenuIcon";

export function PageHero({ title, sub }: { title: string; sub?: string }) {
  return <section className="site-hero"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div></section>;
}
/** Reuse the existing homepage artwork, without cropping or stretching. */
export function AthleteHomeBanner({ compact = false }: { compact?: boolean }) {
  return <section aria-label="GO TOURNAMENT" className="w-full overflow-hidden bg-[#eaf2fc]"><picture><img src="/banners/go-tournament-home.png" alt="GO TOURNAMENT" width={2048} height={684} className={compact ? "block h-auto w-full object-cover object-[50%_38%] lg:h-60" : "block h-auto w-full"} fetchPriority="high" /></picture></section>;
}
const footerLinks = [
  ["/tournaments", "รายการแข่งขัน", "trophy"],
  ["/results", "ผลการแข่งขัน", "stats"],
  ["/dan", "ทำเนียบนักกีฬา", "athlete"],
  ["/gallery", "อัลบั้มภาพ", "camera"],
  ["/faq", "วิธีใช้งาน", "book"],
  ["/about", "ติดต่อเรา", "chat"],
] as const;

const renderFooterLink = ([href,label,icon]: (typeof footerLinks)[number]) =>
  <Link href={href} key={href}>
          {icon==="camera"||icon==="book"||icon==="chat" ?
            <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" fill="none">
              {icon==="camera"?<><path d="M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/></>:
               icon==="book"?<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>:
               <path d="M5 17Q2 15 2 11C2 1 22 1 22 11q0 9-13 8l-6 2Z"/>}
            </svg> : <MenuIcon name={icon}/>}
          {label}
        </Link>;

export function SiteFooter() {
  return <footer className="site-footer gt-footer">
    <style>{`
      .gt-footer .gt-footer-mobile{display:none}
      .gt-foot-visits{display:inline-flex;align-items:center;gap:8px;color:#fff!important;text-decoration:none;font-size:15px;line-height:1.5;min-height:44px}
      .gt-foot-visits svg{width:22px;height:22px;flex:none;color:#ffd458}
      .gt-foot-visits b{color:#ffd458;font-weight:600;font-size:1.15em;font-variant-numeric:tabular-nums}
      .gt-foot-visits i{font-style:normal;color:#ffd458;font-size:20px;line-height:1}
      .gt-foot-visits:focus-visible{outline:2px solid #ffd458;outline-offset:2px}
      .gt-foot-brand .gt-foot-visits{margin-top:4px;margin-left:calc(2 * clamp(18px,2vw,30px) + 6px);font-size:clamp(13px,1.1vw,16px)}
      .gt-foot-brand .gt-foot-visits+small{margin-top:0}
      .gt-footer-mobile .gt-foot-visits{display:flex;justify-content:center;min-height:48px}
      .gt-footer-mobile .gt-foot-visits+small{padding-top:0!important}
      @media screen and (min-width:768px){
        .site-footer.gt-footer{background:#06194c!important;border-top:3px solid #efc34e;isolation:isolate}
        .site-footer.gt-footer::after{display:none}
        .site-footer.gt-footer::before{content:"";position:absolute;inset:0 0 0 auto;width:22%;z-index:-1;pointer-events:none;background-image:linear-gradient(#96baff26 1px,transparent 1px),linear-gradient(90deg,#96baff26 1px,transparent 1px);background-size:34px 34px;mask-image:linear-gradient(90deg,transparent,#000)}
        .gt-footer .gt-footer-desktop{display:grid;grid-template-columns:30% 1fr;align-items:center;max-width:1440px;width:94%;padding:30px 0;min-height:184px;margin:auto}
        .gt-foot-brand{border-right:1px solid #dfbd66;display:flex;flex-direction:column;justify-content:center;min-height:108px}
        .gt-foot-brand strong{display:flex;align-items:center;color:#fff;gap:10px;font-size:clamp(16px,1.8vw,26px);white-space:nowrap;line-height:1.35}
        .gt-foot-brand small{color:#b8cff4;font-size:clamp(11px,1vw,14px);margin-top:6px;margin-left:calc(2 * clamp(18px,2vw,30px) + 6px)}
        .gt-foot-brand .stones{display:flex}
        .gt-foot-brand .stones:before,.gt-foot-brand .stones:after{content:"";width:clamp(18px,2vw,30px);aspect-ratio:1;align-self:center;border-radius:50%;background:radial-gradient(circle at 32% 25%,#828895,#191b22 38%,#040507 75%);box-shadow:0 2px 4px #0005}
        .gt-foot-brand .stones:after{margin-left:-4px;background:radial-gradient(circle at 35% 22%,white,#e8ebf0 56%,#979eaf)}
        .gt-footer .gt-footer-desktop nav{display:grid;grid-template-columns:1fr 1.27fr .8fr;gap:12px;padding-left:clamp(16px,3.5vw,62px);margin:0}
        .gt-footer-desktop nav h2{color:#ffd458!important;font-size:clamp(15px,1.45vw,18px);font-weight:600;margin:0 0 8px;line-height:1.5}
        .gt-footer-desktop nav a{display:flex;align-items:center;gap:9px;min-height:38px;font-size:clamp(14px,1.25vw,16px);color:white!important;text-decoration:none}
        .gt-footer-desktop nav svg{width:21px;height:21px;flex:none;color:#ffd458!important}
        .gt-footer-desktop nav a:is(:hover,:focus-visible){color:#ffd458!important;text-decoration:underline;text-underline-offset:4px}
        .gt-footer-desktop nav a:focus-visible{outline:2px solid #ffd458;outline-offset:2px}
        .gt-directory.gt-directory-home:has(> .gt-footer){padding-bottom:0!important;margin-bottom:0!important}
        .gt > .pb-10:has(> :last-child > .gt-footer:last-child){padding-bottom:0!important}
      }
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
    <div className="gt-footer-desktop">
      <div className="gt-foot-brand">
        <strong><span className="stones" aria-hidden="true"/>GO TOURNAMENT</strong>
        <FooterVisits/>
        <small>© {new Date().getFullYear()} GO TOURNAMENT</small>
      </div>
      <nav aria-label="ลิงก์ท้ายเว็บไซต์">
        {["การแข่งขัน","นักกีฬาและภาพกิจกรรม","ช่วยเหลือ"].map((heading,i)=>
          <div key={heading}>
            <h2>{heading}</h2>
            {footerLinks.slice(i*2,i*2+2).map(renderFooterLink)}
          </div>
        )}
      </nav>
    </div>
    <div className="gt-footer-mobile">
      <strong><span className="stones" aria-hidden="true"/>GO TOURNAMENT</strong>
      <nav aria-label="ลิงก์ท้ายเว็บไซต์บนมือถือ">
        {footerLinks.map(renderFooterLink)}
      </nav>
      <FooterVisits/>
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
