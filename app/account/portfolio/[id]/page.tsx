import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import PortfolioEditor from "@/components/portfolio/editor/PortfolioEditor";

export const metadata: Metadata = { title: "แก้ไขพอร์ตนักกีฬา · GO TOURNAMENT", robots: { index: false, follow: false } };

export default async function AccountPortfolioEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className="min-h-screen"><Shell fullWidth><SiteBar />
    <main className="mx-auto w-full max-w-4xl px-3 py-4 pb-28 sm:px-6 sm:py-6"><PortfolioEditor id={id} /></main>
  </Shell></div>;
}
