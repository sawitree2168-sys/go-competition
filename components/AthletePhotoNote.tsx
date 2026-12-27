/** The rule shown only where athletes change the photo of their own profile (owner, 27 Dec 2026). Not for public avatars or other pages. */
export default function AthletePhotoNote({ className = "" }: { className?: string }) {
  return (
    <p data-athlete-photo-note className={`text-sm font-medium text-[var(--gt-ink)] ${className}`}>
      <span aria-hidden="true" className="font-bold text-[#d92d20]">*</span> กรุณาใช้รูปถ่ายหน้าตรงของนักกีฬาเท่านั้น <span className="whitespace-nowrap">งดรูปการ์ตูน</span>
    </p>
  );
}
