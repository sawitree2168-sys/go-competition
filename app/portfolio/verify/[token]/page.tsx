import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { Shell } from "@/app/tournaments/[id]/_ui/chrome";
import SiteBar from "@/app/tournaments/[id]/_ui/SiteBar";
import VerifyView, { type VerifyData } from "@/components/portfolio/VerifyView";

// Public page behind the QR code on a printed portfolio. Reads only gt_portfolio_verify_v1, which returns a limited,
// verified summary of one export (no photo, institution, self-written text, contact, bank or receipt data).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ตรวจสอบพอร์ตนักกีฬา · GO TOURNAMENT", robots: { index: false, follow: false } };
const TOKEN = /^[A-Za-z0-9_-]{22,40}$/;

async function load(token: string): Promise<VerifyData | { ok: false; error: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return { ok: false, error: "NOT_CONFIGURED" };
  if (!TOKEN.test(token)) return { ok: false, error: "INVALID" };
  const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("gt_portfolio_verify_v1", { p_token: token });
  if (error) return { ok: false, error: error.code === "PGRST202" ? "NOT_READY" : "ERROR" };
  return (data ?? { ok: false, error: "INVALID" }) as VerifyData | { ok: false; error: string };
}

export default async function PortfolioVerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await load(token);
  return <div className="min-h-screen"><Shell fullWidth><SiteBar />
    <main className="mx-auto w-full max-w-3xl px-3 py-4 pb-28 sm:px-6 sm:py-6"><VerifyView data={data} /></main>
  </Shell></div>;
}
