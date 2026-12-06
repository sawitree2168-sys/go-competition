"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { pageFeature, track } from "@/lib/track";

/** Counts one view each time a public page is opened (also when moving between pages inside the site). */
export default function UsageTracker() {
  const path = usePathname();
  useEffect(() => {
    const feature = path ? pageFeature(path) : null;
    if (feature) track(feature, { path });
  }, [path]);
  return null;
}
