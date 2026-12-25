import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import MyGifts from "./MyGifts";
import "@/components/supporters/supporters.css";

export const metadata: Metadata = { title: "การสนับสนุนของฉัน · GO TOURNAMENT", robots: { index: false, follow: false } };

export default function MySupporterPage() {
  return <div className="min-h-screen"><Shell wide>
    <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar /></div>
    <main className="su"><MyGifts /></main>
  </Shell></div>;
}
