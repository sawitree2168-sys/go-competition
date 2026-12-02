import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import MyPayouts from "./MyPayouts";

export const metadata: Metadata = { title: "เอกสารการรับเงิน · GO TOURNAMENT", robots: { index: false, follow: false } };

export default function AccountPayoutsPage() {
  return (
    <div className="min-h-screen">
      <Shell fullWidth>
        <SiteBar />
        <main className="mx-auto w-full max-w-2xl px-3 py-4 sm:px-6 sm:py-6"><MyPayouts /></main>
      </Shell>
    </div>
  );
}
