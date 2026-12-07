import type { Metadata } from "next";
import RenderClient from "./RenderClient";

// Print-only page used by the server PDF route (app/api/portfolio/pdf). It never fetches anything itself:
// the route injects one export snapshot into the headless browser, so opening this URL directly shows nothing.
export const metadata: Metadata = { title: "Athlete Portfolio", robots: { index: false, follow: false } };

export default function PortfolioRenderPage() {
  return <RenderClient />;
}
