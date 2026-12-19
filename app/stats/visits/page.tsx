import type { Metadata } from "next";
import PublicPage from "@/components/PublicPage";
import VisitsBoard from "./VisitsBoard";

export const metadata: Metadata = { title: "สถิติการเข้าชมเว็บไซต์ | GO TOURNAMENT" };
export default function VisitsPage() {
  return <PublicPage icon="stats" title="สถิติการเข้าชมเว็บไซต์" sub="ยอดรวมการเปิดดูแต่ละส่วนของเว็บ" current="/stats"><VisitsBoard /></PublicPage>;
}
