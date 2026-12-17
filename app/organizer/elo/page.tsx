import type { Metadata } from "next";
import EloControlCenter from "./EloControlCenter";

export const metadata: Metadata = {
  title: "ศูนย์ควบคุม ELO Rating (แอดมิน) | GO TOURNAMENT",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <EloControlCenter />;
}
