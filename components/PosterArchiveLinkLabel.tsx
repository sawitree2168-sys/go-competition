"use client";

import { useLinkStatus } from "next/link";

export default function PosterArchiveLinkLabel({ className, label = "ดูวอลล์ลิสต์ →" }: { className: string; label?: string }) {
  const { pending } = useLinkStatus();

  return (
    <span className={className} data-poster-pending={pending || undefined} aria-live="polite">
      {pending ? "กำลังเปิด…" : label}
    </span>
  );
}
