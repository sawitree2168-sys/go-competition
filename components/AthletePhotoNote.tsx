/** The one rule shown under every place where an athlete photo is chosen or changed (wording asked for by the owner, 27 Dec 2026). */
export default function AthletePhotoNote({ className = "" }: { className?: string }) {
  return (
    <p data-athlete-photo-note className={`text-sm font-medium text-[var(--gt-ink)] ${className}`}>
      <span aria-hidden="true" className="font-bold text-[#d92d20]">*</span> กรุณาใช้รูปถ่ายหน้าตรงของนักกีฬาเท่านั้น <span className="whitespace-nowrap">งดรูปการ์ตูน</span>
    </p>
  );
}
