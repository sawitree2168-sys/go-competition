import { PageTemplateProvider } from "@/components/templates/PageTemplates";
import type { Metadata } from "next";
import MobileNav from "@/components/MobileNav";
import InstitutionReturn from "@/components/InstitutionReturn";
import ModeSwitcher from "@/components/ModeSwitcher";
import UsageTracker from "@/components/UsageTracker";
import SponsorStrip from "@/components/sponsors/SponsorStrip";
// Prompt (Google Fonts, OFL-1.1) served from this site via @fontsource: Thai + Latin, 400 / 500 / 600.
import "@fontsource/prompt/400.css";
import "@fontsource/prompt/500.css";
import "@fontsource/prompt/600.css";
import "./globals.css";
import "@fontsource/prompt/700.css";
import "./competition/competition.css";
import "./site-design.css";
import "@/components/sponsors/sponsors.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://go-competition.vercel.app"),
  title: "GO TOURNAMENT | การแข่งขันหมากล้อม",
  description: "ติดตามรายการแข่งขันหมากล้อม สมัครแข่งขัน และดูผลการแข่งขัน",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className="h-full antialiased">
      <body className="min-h-full flex flex-col"><PageTemplateProvider><ModeSwitcher />{children}<SponsorStrip /><InstitutionReturn /><MobileNav /><UsageTracker /></PageTemplateProvider></body>
    </html>
  );
}
