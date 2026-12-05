"use client";

// Shown only when the database is busy and there is no saved copy of this page yet.
// (When a saved copy exists, visitors keep seeing it and never land here.)
export default function EventError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <div className="gt-card mx-4 mt-6 p-8 text-center">
      <h1 className="text-xl font-bold">มีผู้เข้าชมจำนวนมาก</h1>
      <p className="mt-2 text-sm text-[var(--gt-muted)]">ระบบกำลังโหลดข้อมูล กรุณารอสักครู่แล้วกดลองใหม่</p>
      <button type="button" onClick={() => unstable_retry()} className="gt-gold-btn mt-5 inline-block px-5 py-3 text-sm">ลองใหม่</button>
    </div>
  );
}
