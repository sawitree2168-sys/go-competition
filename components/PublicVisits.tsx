"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadPublicVisits, visitNumber, type PublicVisits } from "@/lib/public-visits";

export function usePublicVisits() {
  const [state, setState] = useState<{ data: PublicVisits | null; done: boolean }>({ data: null, done: false });
  useEffect(() => { let on = true; void loadPublicVisits().then((data) => { if (on) setState({ data, done: true }); }); return () => { on = false; }; }, []);
  return state;
}
export function EyeIcon({ className = "h-5 w-5" }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
}
/** Footer line. The row keeps its height while loading, so the footer never jumps. */
export function FooterVisits() {
  const { data } = usePublicVisits();
  return <Link href="/stats/visits" className="gt-foot-visits" prefetch={false}><EyeIcon /><span>{data ? <>เข้าชมแล้ว <b>{visitNumber(data.total)}</b> ครั้ง</> : "สถิติการเข้าชม"}</span><i aria-hidden="true">›</i></Link>;
}
/** "ดูแล้ว N ครั้ง" for one event or news page; stays hidden below 100 views (the database only sends 100+). */
export function PageVisits({ path, className = "" }: { path: string; className?: string }) {
  const { data } = usePublicVisits();
  const n = data?.pages[path];
  return n ? <p className={className}><EyeIcon className="h-6 w-6 shrink-0 sm:h-7 sm:w-7" />เข้าชมแล้ว {visitNumber(n)} ครั้ง</p> : null;
}
