import { keepDates } from "@/lib/thai-text.mjs";

/** ข้อความหลายบรรทัด → รายการเป็นข้อ ๆ. One line = one bullet; "หัวข้อ: ผล" puts the outcome in bold on its own line. */
export default function BulletText({ text, className = "" }: { text: string; className?: string }) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <ul className={`list-disc space-y-2 pl-5 ${className}`}>
      {lines.map((line) => {
        const at = line.indexOf(": ");
        return at < 0 ? <li key={line}>{keepDates(line)}</li>
          : <li key={line}>{keepDates(line.slice(0, at))}<b className="block">{keepDates(line.slice(at + 2))}</b></li>;
      })}
    </ul>
  );
}
