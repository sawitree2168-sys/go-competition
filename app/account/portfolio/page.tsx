import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import PortfolioList from "@/components/portfolio/editor/PortfolioList";

export const metadata: Metadata = { title: "พอร์ตนักกีฬา · GO TOURNAMENT", robots: { index: false, follow: false } };

export default function AccountPortfolioPage() {
  return <div className="min-h-screen"><Shell fullWidth><SiteBar />
    <main className="mx-auto w-full max-w-3xl px-3 py-4 pb-28 sm:px-6 sm:py-6"><PortfolioList /></main>
  </Shell></div>;
}
