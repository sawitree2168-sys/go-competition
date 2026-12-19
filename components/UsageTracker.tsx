"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { markInAppNav } from "./BackLink";
import { pageFeature, track } from "@/lib/track";

/** Counts one view each time a public page is opened (also when moving between pages inside the site). */
export default function UsageTracker() {
  const path = usePathname();
  const before = useRef(path);
  useEffect(() => {
    if (before.current !== path) { before.current = path; markInAppNav(); }
    const feature = path ? pageFeature(path) : null;
    if (feature) track(feature, { path });
  }, [path]);
  return null;
}
