import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import LinkAthlete from "./LinkAthlete";

export const metadata: Metadata = { title: "เชื่อมโปรไฟล์นักกีฬา · GO TOURNAMENT", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="min-h-screen">
      <Shell fullWidth>
        <SiteBar />
        <main className="mx-auto w-full max-w-2xl px-3 py-4 sm:px-6 sm:py-6"><LinkAthlete /></main>
      </Shell>
    </div>
  );
}
