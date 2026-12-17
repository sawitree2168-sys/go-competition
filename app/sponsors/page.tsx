import type { Metadata } from 'next';
import { Shell } from '@/app/tournaments/[id]/_ui/chrome';
import SiteBar from '@/app/tournaments/[id]/_ui/SiteBar';
import { SiteFooter } from '@/components/SiteDesign';
import '../tournaments/directory.css';
import { SponsorDirectory } from '@/components/sponsors/SponsorDirectory';
import { fetchPublishedSponsors } from '@/lib/sponsors';

export const metadata: Metadata = {
  title: 'ผู้สนับสนุน · GO TOURNAMENT',
  description: 'รวมผู้สนับสนุนอย่างเป็นทางการของ GO TOURNAMENT — กดโลโก้เพื่อดูรายละเอียดบริษัท สินค้า บริการ วิดีโอ และเว็บไซต์',
};

// Public page, no login. The list is refreshed at most once a minute.
export const revalidate = 60;

export default async function SponsorsPage() {
  const { items } = await fetchPublishedSponsors();
  return (
    <div className="min-h-screen">
      <Shell wide>
        <div className="gt-dash gt-directory relative left-1/2 -mb-10 min-h-screen w-screen -translate-x-1/2 overflow-hidden pb-12">
          <SiteBar current="/sponsors" />
          <main className="sp-page">
            <header className="sp-hero">
              <p className="sp-eyebrow">GO TOURNAMENT</p>
              <h1>ผู้สนับสนุนอย่างเป็นทางการ</h1>
              <p>ขอบคุณผู้สนับสนุนทุกท่านที่ร่วมพัฒนาวงการหมากล้อมไทย · กดโลโก้เพื่อดูรายละเอียด</p>
            </header>
            <SponsorDirectory items={items} />
          </main>
          <SiteFooter />
        </div>
      </Shell>
    </div>
  );
}
