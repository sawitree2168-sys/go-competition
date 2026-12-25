import type { Metadata } from "next";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import GiveForm from "./GiveForm";
import "@/components/supporters/supporters.css";

export const metadata: Metadata = { title: "ร่วมสนับสนุน · GO TOURNAMENT", robots: { index: false } };

export default function GivePage() {
  return <div className="min-h-screen"><Shell wide>
    <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar current="/sponsors" /></div>
    <main className="su"><GiveForm /></main>
  </Shell></div>;
}
