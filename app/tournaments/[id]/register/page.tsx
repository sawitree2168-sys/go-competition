import { loadSystemFee } from "@/lib/system-fee";
import EventNavigation from "@/components/EventNavigation";
import Link from "next/link";
import type { Metadata } from "next";
import { Shell } from "../_ui/chrome";
import SiteBar from "../_ui/SiteBar";
import { loadEventPage, loadLiveStatus, publicDb } from "../_ui/data";
import LineContact from "@/components/LineContact";
import RegisterFlow from "./RegisterFlow";
import { hasPrizes, type PrizeBoard } from "@/components/EventPrizes";
import type { Policy } from "@/app/my-applications/MyApplications";
import { nameKey } from "@/lib/register-form.mjs";
import { divisionKey } from "@/lib/division-display";

export const revalidate = 30;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { event } = await loadEventPage(publicDb(), id);
  return { title: event ? `สมัครแข่งขัน · ${event.title}` : "สมัครแข่งขัน" };
}

// สมัครแข่งขัน (design 16 Nov 2026): poster → new athlete / existing athlete → division → pay + slip → confirm.
export default async function RegisterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ division?: string }> }) {
  const { id } = await params;
  const { division } = await searchParams;
  const db = publicDb();
  const [{ event, divisions, entrants }, pay, eventText, policy, prizeBoard, systemFee, liveStatus] = await Promise.all([
    loadEventPage(db, id),
    db ? db.rpc("gt_event_payment_public_v1", { p_tournament: id }).then((r) => (r.error ? null : r.data), () => null) : null,
    db ? db.from("gt_tournaments").select("refund_policy_text,pool_policy_text").eq("id", id).maybeSingle()
      .then((r) => (r.error ? null : (r.data as { refund_policy_text: string | null; pool_policy_text: string | null } | null)), () => null) : null,
    db ? db.rpc("gt_event_change_policy_v1", { p_tournament: id }).then((r) => (r.error ? null : (r.data as Policy | null)), () => null) : null,
    db ? db.rpc("gt_public_prizes_v1", { p_tournament: id }).then((r) => (r.error ? null : (r.data as PrizeBoard)), () => null) : null,
    loadSystemFee(db, id),
    loadLiveStatus(db, id),
  ]);
  const order = new Map(divisions.map((d, i) => [d.id, i]));
  const prizes = (prizeBoard?.divisions ?? []).filter(hasPrizes).sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  const payReady = Boolean(pay) || divisions.every((d) => !d.entry_fee_thb || Number(d.entry_fee_thb) === 0);
  const sheetNames: Record<string, string[]> = {};
  for (const d of divisions) sheetNames[d.id] = entrants.filter((e) => divisionKey(e.division_name) === divisionKey(d.name)).map((e) => nameKey(e.full_name));

  return (
    <Shell wide>
      <div className="relative left-1/2 w-screen -translate-x-1/2"><SiteBar current="/tournaments" /><EventNavigation eventId={id} current="register" /></div>
      {/* Light mode: soft board picture behind the top of the page (hidden in dark mode). */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 h-56 w-screen -translate-x-1/2 bg-[url(/profile-hero-m.png)] bg-[length:auto_100%] bg-[position:right_top] bg-no-repeat opacity-[var(--gt-page-deco)] [mask-image:linear-gradient(#000_60%,transparent)] sm:h-72 sm:bg-[url(/profile-hero.webp)] sm:bg-cover" />
      <main className="relative mx-auto max-w-3xl px-3 pt-4 sm:px-4">
        {event ? (
          <RegisterFlow
            event={{ id: event.id, title: event.title, event_date: event.event_date, poster_url: event.poster_url, venue: event.venue ?? null,
              mode: event.registration_mode ?? "web", url: event.registration_url ?? null,
              open: event.registration_open_date, openTime: event.registration_open_time ?? null, close: event.registration_close_date }}
            initialDivision={divisions.some((d) => d.id === division) ? division : undefined}
            payReady={payReady} sheetNames={sheetNames} refund={{ text: eventText?.refund_policy_text ?? null, policy }} poolText={eventText?.pool_policy_text ?? null} prizes={prizes} systemFee={systemFee.system} friendshipDiscount={systemFee.friendshipDiscount} kyuSingle={systemFee.kyuSingle}
            divisions={divisions.map((d) => ({ id: d.id, name: d.name, fee: d.entry_fee_thb === null ? null : Number(d.entry_fee_thb), seats: d.seats_limit }))}
          />
        ) : (
          <div className="gt-card mt-6 p-8 text-center">
            <h1 className="text-xl font-bold">ไม่พบรายการแข่งขันนี้</h1>
            <p className="mt-2 text-sm text-[var(--gt-muted)]">รายการนี้อาจยังไม่เผยแพร่ หรือลิงก์ไม่ถูกต้อง</p>
            <Link href="/register" className="gt-cta-btn mt-5 inline-flex min-h-12 items-center px-5">ดูรายการที่เปิดรับสมัคร</Link>
          </div>
        )}
        {event && (
          <section className="mt-8" aria-label="ติดต่อสอบถาม">
            <h2 className="text-lg font-bold">มีคำถามเรื่องการสมัคร</h2>
            <LineContact openChatUrl={liveStatus?.settings.openchat_url} openChatName={liveStatus?.settings.openchat_name} className="mt-2" />
          </section>
        )}
      </main>
    </Shell>
  );
}
