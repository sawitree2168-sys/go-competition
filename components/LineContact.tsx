import { OpenChatButton } from "./LiveMatchStatus";
import styles from "./LiveMatchStatus.module.css";
import { ADMIN_LINE_URL } from "@/lib/line-links";

/** ติดต่อแอดมิน (LINE OA) + เข้ากลุ่ม OpenChat ของงาน. The OpenChat button is hidden when the event has no link. */
export default function LineContact({ openChatUrl, openChatName, className = "", stacked = false }: {
  openChatUrl?: string | null; openChatName?: string | null; className?: string;
  /** One button per row at every width, for narrow cards. */ stacked?: boolean;
}) {
  return (
    <div className={`grid gap-3 ${stacked ? "" : "sm:grid-cols-2"} ${className}`}>
      <a href={ADMIN_LINE_URL} target="_blank" rel="noopener noreferrer" className={`${styles.chat} ${styles.admin}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.500-7 8-7s8 3 8 7" /></svg>
        <span><b>ติดต่อแอดมินทาง LINE</b><small>สอบถามการสมัคร การชำระเงิน</small></span>
      </a>
      <OpenChatButton url={openChatUrl} name={openChatName} />
    </div>
  );
}
