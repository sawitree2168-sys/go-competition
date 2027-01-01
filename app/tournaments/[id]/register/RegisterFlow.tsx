"use client";
/* eslint-disable @next/next/no-img-element -- local previews and storage URLs */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBangkokNow } from "@/components/useBangkokNow";
import { openTimeText } from "@/lib/open-time.mjs";
import { staffDb } from "@/app/organizer/_lib/staff";
import PosterViewer from "@/components/PosterViewer";
import { registrationWindow } from "@/lib/competition-day.mjs";
import { divisionLabel, thaiDate } from "@/lib/division-display";
import { AllPrizes, type PrizeDivision } from "@/components/EventPrizes";
import SystemFeeBox from "@/components/fee/SystemFeeBox";
import BulletText from "@/components/BulletText";
import { keepDates } from "@/lib/thai-text.mjs";
import { PolicyText, type Policy } from "@/app/my-applications/MyApplications";
import {
  RANKS, SCHOOL_LEVELS, ageOn, nameKey, baht, checkStep1, checkStep2, divisionFit, divisionRange, firstStep, phoneDigits, reasonText, slipExt, slipProblem,
} from "@/lib/register-form.mjs";
import PhotoCropper from "../_ui/PhotoCropper";
import DivisionPicker, { divisionTitle, type Div } from "./DivisionPicker";
import Modal from "./Modal";
import NameCheck, { ProfileHelp, type Found } from "./NameCheck";
import { AcademyPicker, Avatar, BirthPicker, Ico, Label, Note, Section, Sheet, inputCls } from "./parts";

type EventProps = {
  id: string; title: string; event_date: string | null; poster_url: string | null; venue: string | null;
  mode: "web" | "external" | "closed"; url: string | null; open: string | null; openTime?: string | null; close: string | null;
};
type Payment = { bank_name: string; account_name: string; account_number: string; qr_url: string | null };
/** The event's own sentence comes first; otherwise the rules the organiser set. */
export type Refund = { text: string | null; policy: Policy | null };
type Done = { reference: string; name: string; fee: number | null; division: string; reserve: number; also: { reference: string; division: string; reserve: number } | null };

const longDate = (iso: string) => keepDates(new Date(`${iso}T12:00:00+07:00`).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace("พ.ศ. ", "").replace("ที่ ", "ที่\u00a0"));
/** What the server charges this person: gt_entry_price_v1. */
type Price = { system: number; discount: number; conflict?: boolean };
const friendly = (d: Div) => divisionRange(d.name)?.kind === "friendship";
const uuid = () => crypto.randomUUID();

export default function RegisterFlow({ event, divisions, initialDivision, payReady, sheetNames, refund, poolText, prizes, systemFee = 0, friendshipDiscount = 0, kyuSingle = false }: {
  /** รุ่นคิวสมัครได้รุ่นเดียว */
  kyuSingle?: boolean;
  event: EventProps; divisions: Div[]; initialDivision?: string;
  /** Organiser confirmed the payment account (or every division is free). */
  payReady: boolean;
  /** Names already on the organiser's sheet (Google Form), by division id, as nameKey(). */
  sheetNames: Record<string, string[]>;
  /** Withdrawal and refund terms, shown before paying. */
  refund: Refund;
  prizes: PrizeDivision[];
  /** เงื่อนไขแบ่ง 2 สาย: 1 บรรทัด = 1 ข้อ */
  poolText?: string | null;
  /** ค่าดูแลระบบ: once per person for the event. */
  systemFee?: number;
  /** ส่วนลดเมื่อสมัครเฟรนชิพครบ 2 รุ่น */
  friendshipDiscount?: number;
}) {
  const now = useBangkokNow(), today = now.slice(0, 10);
  const win = now ? registrationWindow(event.open, event.close, now, event.openTime) : "open";
  const fees = divisions.map((d) => d.fee).filter((f): f is number => f !== null);

  const closesIn = event.close && today ? Math.round((Date.parse(event.close) - Date.parse(today)) / 86400000) : null;
  const closing = event.close && win !== "ended" ? (
    <section aria-label="วันปิดรับสมัคร" className="mt-3 rounded-2xl border-2 border-[#c62828] bg-[#fff1f1] px-3 py-2.5 text-center text-[#8e1616]">
      <p className="text-sm font-semibold">ปิดรับสมัคร</p>
      <p className="text-xl font-bold leading-snug">{longDate(event.close)}</p>
      <p className="text-sm font-semibold">ถึงเวลา 23.59 น.{win === "open" && closesIn !== null ? ` · ${closesIn === 0 ? "วันนี้วันสุดท้าย" : `เหลืออีก ${closesIn} วัน`}` : ""}</p>
    </section>
  ) : null;
  const header = (
    <div>
    <section className="gt-card flex gap-3 p-3 sm:gap-4 sm:p-4">
      {event.poster_url
        ? <PosterViewer src={event.poster_url} alt={`โปสเตอร์ ${event.title}`} sizes="160px" preload className="h-40 w-28 shrink-0 rounded-xl sm:h-52 sm:w-36" />
        : <div aria-hidden="true" className="grid h-40 w-28 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#0d3f8f,#1f6fe0)] text-4xl sm:h-52 sm:w-36">🏆</div>}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-sm font-semibold text-[var(--gt-cta)]">สมัครแข่งขัน</p>
        <h1 className="text-xl font-bold leading-tight sm:text-2xl">{event.title}</h1>
        <p className="flex items-start gap-2 text-sm"><Ico name="doc" className="mt-0.5 h-4 w-4 text-[var(--gt-cta)]" /><span>วันที่จัดแข่ง: {keepDates(thaiDate(event.event_date) ?? "รอประกาศ")}</span></p>
        <p className="flex items-start gap-2 text-sm"><Ico name="school" className="mt-0.5 h-4 w-4 text-[var(--gt-cta)]" />สถานที่: {event.venue ?? "รอประกาศ"}</p>
        <p className="flex items-start gap-2 text-sm"><Ico name="trophy" className="mt-0.5 h-4 w-4 text-[var(--gt-cta)]" />แข่งขันแบบเดี่ยว แบ่งตามระดับฝีมือ · {divisions.length} รุ่น</p>
        {fees.length > 0 && <p className="flex items-start gap-2 text-sm"><Ico name="card" className="mt-0.5 h-4 w-4 text-[var(--gt-cta)]" />ค่าสมัคร: {Math.min(...fees) === Math.max(...fees) ? baht(fees[0]) : `${baht(Math.min(...fees))} – ${baht(Math.max(...fees))}`} / คน</p>}
        
      </div>
    </section>
    {closing}
    {systemFee > 0 && fees.length > 0 && <SystemFeeBox entry={Math.min(...fees)} system={systemFee} friendshipDiscount={friendshipDiscount} kyuSingle={kyuSingle} className="mt-3" />}
    {prizes.length > 0 && (
      <details className="gt-card mt-3 overflow-hidden">
        <summary className="flex min-h-14 cursor-pointer items-center gap-2.5 px-4 text-lg font-bold"><Ico name="trophy" className="h-6 w-6 text-[var(--gt-cta)]" />รางวัลการแข่งขัน<span className="ml-auto text-sm font-semibold text-[var(--gt-cta)]">แตะดู ▾</span></summary>
        <div className="px-3 pb-3"><AllPrizes divisions={prizes} /></div>
      </details>
    )}
    {poolText && (
      <details className="gt-card mt-3 overflow-hidden">
        <summary className="flex min-h-14 cursor-pointer items-center gap-2.5 px-4 text-lg font-bold"><Ico name="doc" className="h-6 w-6 text-[var(--gt-cta)]" />ถ้าคนเยอะ แบ่งเป็น 2 สาย<span className="ml-auto text-sm font-semibold text-[var(--gt-cta)]">แตะดู ▾</span></summary>
        <div className="px-4 pb-4"><BulletText text={poolText} /></div>
      </details>
    )}
    </div>
  );

  const waitPay = event.mode === "web" && win === "open" && divisions.length > 0 && !payReady;
  if (event.mode !== "web" || win !== "open" || divisions.length === 0 || waitPay) {
    const msg = waitPay
      ? event.url ? { t: "สมัครผ่าน Google Form ของผู้จัด", b: "การสมัครและชำระเงินผ่านเว็บนี้จะเปิดเมื่อผู้จัดยืนยันบัญชีรับเงินแล้ว ระหว่างนี้สมัครได้ที่แบบฟอร์มด้านล่าง รายชื่อจะขึ้นในหน้ารายชื่อผู้สมัครเช่นกัน" }
        : { t: "ยังไม่เปิดชำระเงินผ่านเว็บ", b: "ผู้จัดกำลังยืนยันบัญชีรับเงิน กรุณากลับมาอีกครั้ง หรือติดต่อผู้จัด" }
      : event.mode === "external" ? { t: "งานนี้รับสมัครผ่านช่องทางของผู้จัด", b: event.url ? "กดปุ่มด้านล่างเพื่อไปยังแบบฟอร์มสมัคร" : "ผู้จัดยังไม่ได้ใส่ลิงก์แบบฟอร์มสมัคร กรุณาติดต่อผู้จัด" }
      : event.mode === "closed" ? { t: "ปิดรับสมัครแล้ว", b: "ติดต่อผู้จัดหากมีข้อสงสัย" }
      : win === "not_yet" ? { t: "ยังไม่เปิดรับสมัคร", b: `เปิดรับสมัคร ${thaiDate(event.open) ?? event.open}${openTimeText(event.openTime)}` }
      : win === "ended" ? { t: "ปิดรับสมัครแล้ว", b: `ปิดรับสมัครเมื่อ ${thaiDate(event.close) ?? event.close}` }
      : { t: "ยังไม่มีรุ่นให้สมัคร", b: "ผู้จัดยังไม่ประกาศรุ่นการแข่งขัน" };
    return (
      <div className="space-y-4 pb-6">
        {header}
        <section className="gt-card space-y-3 p-5 text-center">
          <h2 className={win === "not_yet" ? "text-2xl font-bold" : "text-lg font-bold"}>{msg.t}</h2>
          <p className={win === "not_yet" && event.mode === "web" ? "rounded-2xl bg-[var(--gt-cta-soft)] px-3 py-3 text-xl font-bold leading-relaxed text-[var(--gt-cta)]" : "text-[var(--gt-muted)]"}>{msg.b}</p>
          {win === "not_yet" && event.mode === "web" && <p className="text-sm text-[var(--gt-muted)]">เปิดหน้านี้รอไว้ได้ ถึงเวลาแล้วฟอร์มสมัครจะขึ้นเอง</p>}
          <div className="flex flex-wrap justify-center gap-2">
            {(event.mode === "external" || waitPay) && event.url && <a href={event.url} target="_blank" rel="noopener noreferrer" className="gt-cta-btn inline-flex min-h-12 items-center px-5">สมัครผ่าน Google Form →</a>}
            <Link href={`/tournaments/${event.id}`} className="gt-outline-btn inline-flex min-h-12 items-center px-5 font-semibold">รายละเอียดงาน</Link>
          </div>
        </section>
      </div>
    );
  }
  return (
    <>
      {event.url && (
        <p className="gt-card mb-3 flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <span>สมัครได้ 2 ทาง: กรอกในหน้านี้ หรือผ่าน Google Form ของผู้จัด · รายชื่อจากทั้งสองทางรวมอยู่ในหน้ารายชื่อผู้สมัคร</span>
          <a href={event.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--gt-cta)] underline">สมัครผ่าน Google Form →</a>
        </p>
      )}
      <Flow event={event} divisions={divisions} today={today} header={header} initialDivision={initialDivision} sheetNames={sheetNames} refund={refund} prizes={prizes} systemFee={systemFee} friendshipDiscount={friendshipDiscount} />
    </>
  );
}

function Flow({ event, divisions, today, header, initialDivision, sheetNames, refund, prizes, systemFee, friendshipDiscount }: { systemFee: number; friendshipDiscount: number; event: EventProps; divisions: Div[]; today: string; header: React.ReactNode; initialDivision?: string; sheetNames: Record<string, string[]>; refund: Refund; prizes: PrizeDivision[] }) {
  const [tab, setTab] = useState<"new" | "existing">("new");
  /** ขั้นเช็กชื่อ: false until the person has been looked up (and is either an existing athlete or new). */
  const [checked, setChecked] = useState(false);
  const [confirmDiv, setConfirmDiv] = useState(false);
  const [popup, setPopup] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [done, setDone] = useState<Done | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // new athlete
  const [firstName, setFirst] = useState(""); const [lastName, setLast] = useState("");
  const [birth, setBirth] = useState(""); const [phone, setPhone] = useState("");
  const [school, setSchool] = useState(""); const [level, setLevel] = useState("");
  const [academies, setAcademies] = useState<string[]>([]); const [showInAcademy, setShowInAcademy] = useState(true);
  const [rank, setRank] = useState(""); const [rankSource, setRankSource] = useState<"self" | "results">("self");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null); const [photoConsent, setPhotoConsent] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  // existing athlete
  const [found, setFound] = useState<Found | null>(null);
  // both
  const [division, setDivision] = useState(initialDivision ?? (divisions.length === 1 ? divisions[0].id : ""));
  const [slip, setSlip] = useState<{ file: File; url: string } | null>(null);
  const [accept, setAccept] = useState(false);
  const uploaded = useRef<{ photo?: string; photoBlob?: Blob; slip?: string; slipFile?: File }>({});

  const [names, setNames] = useState<string[] | null>(null);
  const [payment, setPayment] = useState<Payment | null | undefined>(undefined);
  useEffect(() => {
    const db = staffDb();
    if (!db) { queueMicrotask(() => { setNames([]); setPayment(null); }); return; }
    db.rpc("gt_academy_names_v1").then(({ data }) => setNames(((data ?? []) as unknown[]).map(String)), () => setNames([]));
    db.rpc("gt_event_payment_public_v1", { p_tournament: event.id }).then(({ data }) => setPayment((data as Payment | null) ?? null), () => setPayment(null));
  }, [event.id]);
  // Seats left by division id (people waiting for the slip check count as taken); 0 = the next entry is สำรอง 1, -1 = สำรอง 2 …
  const [seatsLeft, setSeatsLeft] = useState<Record<string, number> | null>(null);
  const loadSeats = useCallback(async () => {
    const r = await staffDb()?.rpc("gt_event_seats_left_v1", { p_tournament: event.id }).then((x) => x, () => null);
    setSeatsLeft(r && !r.error ? (r.data as Record<string, number> | null) : null);
  }, [event.id]);
  useEffect(() => { queueMicrotask(() => void loadSeats()); }, [loadSeats]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => () => { if (slip) URL.revokeObjectURL(slip.url); }, [slip]);

  const div = divisions.find((d) => d.id === division) ?? null;
  /** The other friendship division: both can be entered together with one transfer. */
  const pair = div && friendly(div) ? divisions.find((d) => d.id !== div.id && friendly(d)) ?? null : null;
  const [both, setBoth] = useState(false);
  const also = both ? pair : null;
  // Price the server gave for this person and choice (system fee once per person, friendship discount); an estimate until then.
  const [price, setPrice] = useState<Price | null>(null);
  const entryFee = (div?.fee ?? 0) + (also?.fee ?? 0);
  const { system: systemDue, discount } = price ?? { system: div ? systemFee : 0, discount: also ? friendshipDiscount : 0 };
  const fee = Math.max(0, entryFee + systemDue - discount);
  const paymentReady = Boolean(payment);
  /** 0 = there is a seat; 1, 2, 3 … = the reserve number this entry would get now. */
  const reserveOf = (id: string) => (seatsLeft?.[id] !== undefined && seatsLeft[id] <= 0 ? 1 - seatsLeft[id] : 0);
  const reserve = reserveOf(division), alsoReserve = also ? reserveOf(also.id) : 0;
  const effRank = rank || (tab === "existing" ? found?.rank ?? "" : "");
  const form = { mode: tab, firstName, lastName, birth, phone, rank: effRank, photo: Boolean(photo), photoConsent, academies, goId: found?.go_id, division, slip: Boolean(slip), accept };
  const fit = div ? divisionFit(div.name, effRank) : "unknown";
  const name = tab === "new" ? `${firstName.trim()} ${lastName.trim()}`.trim() : found?.full_name ?? "";
  const shownPhoto = tab === "new" ? photo?.url ?? null : found?.photo ?? null;
  const inst = tab === "new" ? academies.join(" • ") : found?.institution ?? "";
  // Already entered for this division through the organiser's Google Form.
  const onSheet = Boolean(name && [division, also?.id].some((id) => id && (sheetNames[id] ?? []).includes(nameKey(name))));

  const jumpTop = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  /** The reasons sit under the event details, so go to them, not to the top of the page. */
  const jumpToErrors = () => window.setTimeout(() => (errorRef.current ?? topRef.current)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  const fail = (codes: string[]) => { setErrors(codes); setConfirmDiv(false); setStep(firstStep(codes) as 1 | 2); if (codes.some((c) => ["NAME", "ATHLETE", "MODE"].includes(c))) setChecked(false); jumpToErrors(); };
  // Items fixed since the last try drop off the list; reasons only the server knows stay until the next try.
  const live = new Set([...checkStep1(form), ...(step === 2 ? checkStep2(form, { fee, paymentReady }) : []), ...(onSheet ? ["SHEET_DUPLICATE"] : [])]);
  const CLIENT = ["SHEET_DUPLICATE", "NAME", "BIRTH", "PHOTO_CONSENT", "ACADEMY", "ATHLETE", "MODE", "RANK", "PHONE", "DIVISION", "SLIP", "ACCEPT", "PAYMENT_NOT_READY"];
  const shown = errors.filter((c) => !CLIENT.includes(c) || live.has(c));
  const has = (c: string) => shown.includes(c);

  const next = async () => {
    const e = checkStep1(form);
    if (onSheet) e.push("SHEET_DUPLICATE");
    if (e.length) return fail(e);
    // Look again right before the payment step, so people know they will be a reserve before they transfer.
    setBusy(true);
    await loadSeats();
    if (systemFee > 0) {
      // Same price the server checks: the fee is charged once per person, and a second friendship division is discounted.
      const r = await staffDb()?.rpc("gt_entry_price_v1", { p_division: division, p_also: also?.id ?? null, p_go_id: tab === "existing" ? found?.go_id ?? null : null, p_name: name }).then((x) => x, () => null);
      const p = r && !r.error ? (r.data as Price | null) : null;
      if (!p) { setBusy(false); return fail(["NETWORK"]); }
      if (p.conflict) { setBusy(false); return fail(["KYU_SINGLE"]); }
      setPrice({ system: Number(p.system), discount: Number(p.discount) });
    }
    setBusy(false);
    setErrors([]); setConfirmDiv(true);
  };

  const submit = async () => {
    const e = [...checkStep1(form), ...checkStep2(form, { fee, paymentReady })];
    if (onSheet) e.push("SHEET_DUPLICATE");
    if (e.length) return fail(e);
    const db = staffDb();
    if (!db) return fail(["NETWORK"]);
    setBusy(true); setErrors([]);
    try {
      const up = uploaded.current;
      if (tab === "new" && photo && (!up.photo || up.photoBlob !== photo.blob)) {
        const path = `pending/${uuid()}.jpg`;
        const r = await db.storage.from("gt-application-photos").upload(path, photo.blob, { contentType: "image/jpeg", upsert: false });
        if (r.error) return fail(["PHOTO"]);
        up.photo = path; up.photoBlob = photo.blob;
      }
      if (fee > 0 && slip && (!up.slip || up.slipFile !== slip.file)) {
        const path = `web/${uuid()}.${slipExt(slip.file.type)}`;
        const r = await db.storage.from("gt-payment-slips").upload(path, slip.file, { contentType: slip.file.type, upsert: false });
        if (r.error) return fail(["UPLOAD"]);
        up.slip = path; up.slipFile = slip.file;
      }
      const payload = tab === "new"
        ? { mode: "new", division, first_name: firstName, last_name: lastName, birth_date: birth, phone: phoneDigits(phone), school, school_level: level,
            academies, show_in_academy: showInAcademy, rank, rank_source: rankSource, photo: photo ? up.photo : null, photo_consent: photoConsent }
        : { mode: "existing", division, go_id: found?.go_id, full_name: found?.full_name, phone: phoneDigits(phone), rank: effRank, rank_source: "self" };
      const { data, error } = await db.rpc("gt_register_v1", {
        p: { ...payload, also_division: also?.id ?? null, slip: fee > 0 ? up.slip : null, slip_mime: fee > 0 ? slip?.file.type : null, accept },
      });
      if (error) return fail(["NETWORK"]);
      if (!data?.ok) {
        const codes = (data?.errors ?? []) as string[];
        if (codes.includes("PHOTO")) { up.photo = undefined; }
        if (codes.includes("SLIP_INVALID")) { up.slip = undefined; }
        return fail(codes.length ? codes : ["NETWORK"]);
      }
      setDone({ reference: data.reference, name: data.name, fee: data.fee ?? null, division: div ? divisionTitle(div.name) : "", reserve: Number(data.reserve) || 0,
        also: data.also && also ? { reference: data.also.reference, division: divisionTitle(also.name), reserve: Number(data.also.reserve) || 0 } : null });
      setPopup(true);
      void loadSeats();
      jumpTop();
    } catch {
      fail(["NETWORK"]);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setDone(null); setPopup(false); setChecked(false); setTab("new"); setDivision(initialDivision ?? (divisions.length === 1 ? divisions[0].id : "")); setStep(1); setErrors([]); setFound(null); setFirst(""); setLast(""); setBirth(""); setPhone(""); setSchool(""); setLevel("");
    setAcademies([]); setRank(""); setPhoto(null); setPhotoConsent(false); setSlip(null); setAccept(false); setBoth(false); setPrice(null); uploaded.current = {}; jumpTop();
  };

  const at = !checked ? 1 : step === 1 ? 2 : 3;

  if (done) {
    return (
      <div ref={topRef} className="scroll-mt-4 space-y-4 pb-8">
        {popup && (
          <Modal label="สมัครสำเร็จแล้ว" onClose={() => setPopup(false)}>
            <div className={`px-5 pb-4 pt-6 text-center ${done.reserve ? "bg-[var(--gt-warn-soft)]" : "bg-[var(--gt-win-bg)]"}`}>
              <span className={`mx-auto grid h-20 w-20 place-items-center rounded-full text-white ${done.reserve ? "bg-[var(--gt-warn)]" : "bg-[var(--gt-ok)]"}`}><Ico name="check" className="h-12 w-12" /></span>
              <h2 className={`mt-3 text-3xl font-bold ${done.reserve ? "text-[var(--gt-warn)]" : "text-[var(--gt-win-ink)]"}`}>{done.reserve ? "รับใบสมัครแล้ว" : "สมัครสำเร็จแล้ว"}</h2>
              {done.reserve > 0 && <p className="mt-1 text-xl font-bold">คุณเป็นสำรองที่ {done.reserve}</p>}
            </div>
            <div className="space-y-3 p-5">
              <div className="text-center"><p className="text-lg font-bold">{done.name}</p><p className="text-2xl font-bold text-[var(--gt-cta)]">{done.division}</p><p className="mt-1">เลขอ้างอิง <b className="gt-num text-xl tracking-wider">{done.reference}</b></p>
                {done.also && <div className="mt-2 border-t border-[var(--gt-line)] pt-2"><p className="text-2xl font-bold text-[var(--gt-cta)]">{done.also.division}</p>{done.also.reserve > 0 && <p className="font-bold text-[var(--gt-warn)]">สำรองที่ {done.also.reserve}</p>}<p className="mt-1">เลขอ้างอิง <b className="gt-num text-xl tracking-wider">{done.also.reference}</b></p></div>}</div>
              <ul className="list-disc space-y-1 rounded-2xl bg-[var(--gt-surface-2)] py-3 pl-8 pr-3">
                <li><b>ไม่ต้องสมัครซ้ำ</b></li>
                {(done.fee ?? 0) > 0 && <li>ผู้จัดได้รับสลิปแล้ว กำลังรอตรวจ</li>}
                {done.reserve > 0 && <li>ถ้ามีที่ว่าง ระบบเลื่อนลำดับให้เอง</li>}
                <li>แคปหน้าจอนี้เก็บไว้</li>
              </ul>
              <button type="button" onClick={() => setPopup(false)} className="gt-cta-btn min-h-14 w-full text-xl">รับทราบ</button>
            </div>
          </Modal>
        )}
        <section role="status" className="gt-card overflow-hidden border-2 border-[var(--gt-ok)]">
          <div className="flex items-center gap-3 bg-[var(--gt-win-bg)] px-4 py-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--gt-ok)] text-white"><Ico name="check" className="h-7 w-7" /></span>
            <div>
              <h2 className="text-xl font-bold text-[var(--gt-win-ink)]">{done.reserve ? `รับสมัครแล้ว · สำรองที่ ${done.reserve}` : "สมัครสำเร็จแล้ว"}</h2>
              <p className="text-[var(--gt-win-ink)]">{(done.fee ?? 0) > 0 ? "รอตรวจสอบการชำระเงิน" : "รอผู้จัดตรวจสอบข้อมูล"}</p>
            </div>
          </div>
          <dl className="grid gap-2 p-4 text-[15px]">
            <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">เลขอ้างอิง</dt><dd className="gt-num text-right text-lg font-bold tracking-wider">{done.reference}{done.also && <><br />{done.also.reference}</>}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ผู้สมัคร</dt><dd className="text-right font-semibold">{done.name}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">รุ่นแข่งขัน</dt><dd className="text-right font-semibold">{done.division}{done.also && <><br />{done.also.division}{done.also.reserve > 0 && ` (สำรองที่ ${done.also.reserve})`}</>}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ยอดชำระ</dt><dd className="text-right font-semibold">{(done.fee ?? 0) > 0 ? `${baht(done.fee)} · แนบสลิปแล้ว` : "ไม่มีค่าสมัคร"}</dd></div>
          </dl>
          {done.reserve > 0 && (
            <div className="mx-4 mb-3 rounded-xl border border-[var(--gt-warn)] bg-[var(--gt-warn-soft)] px-3 py-2.5 text-sm">
              <p className="font-bold">ยังไม่ได้ที่แข่ง เพราะรุ่นนี้เต็มแล้ว</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>ถ้ามีคนถอนตัว ระบบเลื่อนลำดับขึ้นให้เอง</li>
                {(done.fee ?? 0) > 0 && <li>ถ้าไม่ได้ที่แข่ง <b>ขอคืนเงินเต็มจำนวนได้</b> ที่หน้าสถานะการสมัคร</li>}
              </ul>
            </div>
          )}
          <ul className="mx-4 mb-4 list-disc space-y-1 rounded-xl bg-[var(--gt-surface-2)] py-2.5 pl-8 pr-3 text-sm">
            <li>จดเลขอ้างอิงไว้ใช้ติดต่อผู้จัด</li>
            <li>เมื่อผู้จัดอนุมัติแล้ว ชื่อจะขึ้นในรายชื่อนักกีฬาของรุ่น</li>
            <li>ใบเสร็จจะออกเมื่อผู้จัดยืนยันรับชำระ</li>
          </ul>
          <div className="flex flex-wrap gap-2 px-4 pb-4">
            <Link href={`/tournaments/${event.id}`} className="gt-cta-btn inline-flex min-h-12 flex-1 items-center justify-center px-5">กลับหน้ารายการแข่งขัน</Link>
            <button type="button" onClick={reset} className="gt-outline-btn min-h-12 flex-1 px-5 font-semibold">สมัครอีกคน</button>
            <Link href={`/my-applications?name=${encodeURIComponent(done.name)}&division=${division}`} className="gt-outline-btn inline-flex min-h-12 basis-full items-center justify-center px-5 font-semibold">ดูสถานะ / ขอถอนตัว เปลี่ยนคน เปลี่ยนรุ่น</Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div ref={topRef} className="scroll-mt-4 space-y-4 pb-8">
      {header}

      <ol className="grid grid-cols-3 gap-1.5" aria-label="ขั้นตอนการสมัคร">
        {[{ n: 1, t: "เช็กชื่อ" }, { n: 2, t: "กรอกข้อมูล" }, { n: 3, t: "ชำระเงิน" }].map((s) => (
          <li key={s.n} aria-current={at === s.n ? "step" : undefined}
            className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl px-1.5 text-sm font-semibold ${at === s.n ? "bg-[var(--gt-cta)] text-white" : "bg-[var(--gt-surface)] text-[var(--gt-muted)] ring-1 ring-[var(--gt-line)]"}`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${at === s.n ? "bg-white text-[var(--gt-cta)]" : "bg-[var(--gt-surface-2)]"}`}>{at > s.n ? "✓" : s.n}</span>{s.t}
          </li>
        ))}
      </ol>

      {shown.length > 0 && (
        <div ref={errorRef} role="alert" className="gt-card flex scroll-mt-4 gap-3 border-2 border-[var(--gt-bad)] p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--gt-bad)] text-white"><Ico name="x" className="h-6 w-6" /></span>
          <div className="min-w-0">
            <p className="text-lg font-bold text-[var(--gt-bad)]">สมัครไม่สำเร็จ</p>
            <p className="text-sm">กรุณาแก้ไขรายการต่อไปนี้ แล้วกดอีกครั้ง</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[15px]">{shown.map((c) => <li key={c}>{reasonText(c)}</li>)}</ul>
          </div>
        </div>
      )}

      {!checked ? (
        <NameCheck first={firstName} last={lastName} onName={(a, b) => { setFirst(a); setLast(b); }}
          onExisting={(f) => { setTab("existing"); setFound(f); setRank(f.rank ?? ""); setErrors([]); setChecked(true); jumpTop(); }}
          onNew={(a, b) => { if (tab === "existing") setRank(""); setTab("new"); setFound(null); setFirst(a); setLast(b); setErrors([]); setChecked(true); jumpTop(); }} />
      ) : step === 1 ? (
        <>
          <section className="flex items-center gap-3 rounded-2xl border-2 border-[var(--gt-ok)] bg-[var(--gt-win-bg)] p-3">
            <div className="min-w-0 flex-1 text-[var(--gt-win-ink)]">
              <p className="text-sm">{tab === "new" ? "สมัครใหม่ในชื่อ" : "มีรายชื่อแล้ว สมัครในชื่อ"}</p>
              <p className="break-words text-lg font-bold leading-snug">{name}</p>
            </div>
            <button type="button" onClick={() => { setChecked(false); setErrors([]); jumpTop(); }} className="gt-outline-btn min-h-11 shrink-0 px-3 text-sm font-semibold">เปลี่ยนชื่อ</button>
          </section>

          {tab === "new" ? (
            <>
              <Section icon="person" title="ข้อมูลนักกีฬา">
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="flex shrink-0 flex-col items-center gap-1.5 sm:w-32">
                    <button type="button" onClick={() => document.getElementById("photo-file")?.click()} className="relative rounded-full" aria-label={photo ? "เปลี่ยนรูปนักกีฬา" : "เพิ่มรูปนักกีฬา"}>
                      <Avatar src={photo?.url ?? null} className="h-24 w-24" />
                      <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full border-2 border-[var(--gt-surface)] bg-[var(--gt-cta)] text-white"><Ico name="camera" className="h-5 w-5" /></span>
                    </button>
                    <span className="text-sm font-semibold">{photo ? "เปลี่ยนรูป" : "เพิ่มรูปนักกีฬา"}</span>
                    <span className="text-center text-xs text-[var(--gt-muted)]">(JPG/PNG ไม่เกิน 25 MB · ไม่บังคับ)</span>
                    {photo && <button type="button" onClick={() => { setPhoto(null); setPhotoConsent(false); }} className="min-h-9 text-sm text-[var(--gt-bad)] underline">ลบรูป</button>}
                    <input id="photo-file" type="file" accept="image/*" className="hidden" onChange={(e) => {
                      const f = e.target.files?.[0]; e.target.value = "";
                      if (f && f.type.startsWith("image/") && f.size <= 25 * 1024 * 1024) setCropFile(f);
                    }} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div><Label text="วันเดือนปีเกิด" required /><BirthPicker value={birth} onChange={setBirth} today={today} invalid={has("BIRTH")} /></div>
                    <div>
                      <Label text="เบอร์ติดต่อ" required htmlFor="ph" />
                      <input id="ph" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="08x-xxx-xxxx" className={inputCls} aria-invalid={has("PHONE")} />
                      {has("PHONE") ? <Note tone="bad">กรุณากรอกเบอร์ติดต่อ</Note> : <Note>เบอร์โทรและวันเกิดเห็นเฉพาะผู้จัดงานนี้ ไม่แสดงบนเว็บ</Note>}
                    </div>
                  </div>
                </div>
                {photo && (
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={photoConsent} onChange={(e) => setPhotoConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--gt-cta)]" />
                    <span>ยินยอมให้แสดงรูปนี้บนเว็บไซต์ (รายชื่อ คู่แข่งขัน และผลการแข่งขัน) · อายุต่ำกว่า 18 ปี ผู้ปกครองเป็นผู้ยินยอม</span>
                  </label>
                )}
              </Section>

              <Section icon="school" title="ข้อมูลการศึกษา">
                <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
                  <div><Label text="โรงเรียน / มหาวิทยาลัย" htmlFor="sc" /><input id="sc" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={160} placeholder="เช่น โรงเรียนตัวอย่าง" className={inputCls} /></div>
                  <div><Label text="ชั้นเรียน" htmlFor="lv" />
                    <select id="lv" value={level} onChange={(e) => setLevel(e.target.value)} className={inputCls}><option value="">เลือกชั้นเรียน</option>{SCHOOL_LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
                  </div>
                </div>
                <Note>แก้ไขได้ทุกครั้งที่สมัคร เมื่อย้ายโรงเรียน ขึ้น ม.ปลาย หรือเข้ามหาวิทยาลัย</Note>
              </Section>

              <Section icon="users" title="สถาบันที่เรียนหมากล้อม" aside="เลือกได้มากกว่า 1 สถาบัน">
                <AcademyPicker names={names} value={academies} onChange={setAcademies} />
                <label className="flex items-start gap-2.5 rounded-xl bg-[var(--gt-surface-2)] p-3">
                  <input type="checkbox" checked={showInAcademy} onChange={(e) => setShowInAcademy(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--gt-cta)]" />
                  <span><span className="block font-semibold">แสดงในรายชื่อนักเรียนของสถาบัน</span><span className="block text-sm text-[var(--gt-muted)]">ครูของสถาบันที่เลือกจะเห็นชื่อ และดูผลการแข่งขันออนไลน์ได้แบบเรียลไทม์</span></span>
                </label>
              </Section>

              <Section icon="chart" title="ระดับฝีมือ">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label text="ระดับฝีมือ" required htmlFor="rk" />
                    <select id="rk" value={rank} onChange={(e) => setRank(e.target.value)} className={inputCls} aria-invalid={has("RANK")}><option value="">เลือกระดับฝีมือ</option>{RANKS.map((r) => <option key={r}>{r}</option>)}</select>
                  </div>
                  <fieldset><legend className="mb-1.5 block font-semibold">แหล่งข้อมูลระดับฝีมือ</legend>
                    <div className="flex flex-col gap-1.5">
                      {([["self", "ระบุเอง"], ["results", "อัปเดตตามผลที่ผู้จัดรับรอง"]] as const).map(([v, l]) => (
                        <label key={v} className="flex min-h-10 items-center gap-2"><input type="radio" name="rsrc" checked={rankSource === v} onChange={() => setRankSource(v)} className="h-5 w-5 accent-[var(--gt-cta)]" />{l}</label>
                      ))}
                    </div>
                  </fieldset>
                </div>
                <Note>รุ่นแข่งขันกับระดับฝีมือแยกกัน (เช่น ลงรุ่น 5–6 คิว ระดับ 5 คิว) · เมื่อลงแข่งเปลี่ยนรุ่น ระบบอัปเดตระดับให้ตามที่ผู้จัดรับรอง</Note>
              </Section>
            </>
          ) : (
            found && <ExistingAthlete found={found} rank={effRank} setRank={setRank} phone={phone} setPhone={setPhone} errors={shown} />
          )}

          <DivisionPicker divisions={divisions} value={division} onChange={(id) => { setDivision(id); setPrice(null); }} rank={effRank} seatsLeft={seatsLeft} prizes={prizes.find((x) => x.id === division)} invalid={has("DIVISION")}
            pair={pair} both={both} onBoth={(v) => { setBoth(v); setPrice(null); }} discount={friendshipDiscount} />

          {confirmDiv && div && (
            <Modal label="ยืนยันรุ่นแข่งขัน" onClose={() => setConfirmDiv(false)}>
              <div className="space-y-3 p-5 text-center">
                <p className="text-lg font-semibold">ตรวจรุ่นแข่งขันอีกครั้ง</p>
                <p className="text-[var(--gt-muted)]">{name}{effRank ? ` · ระดับ ${effRank}` : ""}</p>
                <p className="rounded-2xl border-2 border-[var(--gt-cta)] bg-[var(--gt-cta-soft)] px-3 py-4 text-3xl font-bold leading-snug text-[var(--gt-cta)]">{divisionTitle(div.name)}{also && <><br /><span className="text-xl">และ</span><br />{divisionTitle(also.name)}</>}</p>
                {fee > 0 && <p className="text-lg">ยอดชำระ <b className="text-2xl">{baht(fee)}</b></p>}
                {fit === "out" && <p className="rounded-xl bg-[var(--gt-warn-soft)] p-2.5 font-semibold text-[var(--gt-warn)]">รุ่นนี้ไม่ตรงกับระดับ {effRank}</p>}
                {reserve > 0 && <p className="rounded-xl bg-[var(--gt-warn-soft)] p-2.5 font-semibold text-[var(--gt-warn)]">{also ? divisionTitle(div.name) : "รุ่นนี้"}เต็มแล้ว จะเป็นสำรองที่ {reserve}</p>}
                {also && alsoReserve > 0 && <p className="rounded-xl bg-[var(--gt-warn-soft)] p-2.5 font-semibold text-[var(--gt-warn)]">{divisionTitle(also.name)}เต็มแล้ว จะเป็นสำรองที่ {alsoReserve}</p>}
                <button type="button" onClick={() => { setConfirmDiv(false); setStep(2); jumpTop(); }} className="gt-cta-btn min-h-14 w-full text-lg">ถูกต้อง ไปต่อ →</button>
                <button type="button" onClick={() => setConfirmDiv(false)} className="gt-outline-btn min-h-12 w-full font-semibold">เลือกรุ่นใหม่</button>
              </div>
            </Modal>
          )}
          <button type="button" onClick={() => void next()} disabled={busy} className="gt-cta-btn flex min-h-14 w-full items-center justify-center gap-2 text-lg">
            {fee > 0 ? "ไปชำระเงิน" : "ไปขั้นต่อไป"} <span aria-hidden="true">→</span>
          </button>
        </>
      ) : (
        <PayStep
          event={event} div={div} also={also} alsoReserve={alsoReserve} entryFee={entryFee} fee={fee} systemDue={systemDue} discount={discount} payment={payment} name={name} photo={shownPhoto} rank={effRank} inst={inst}
          refund={refund} reserve={reserve} tab={tab} birth={birth} today={today} phone={phone} school={school} level={level}
          slip={slip} setSlip={(f) => setSlip(f ? { file: f, url: URL.createObjectURL(f) } : null)}
          accept={accept} setAccept={setAccept} errors={shown} busy={busy}
          onBack={() => { setStep(1); setErrors([]); jumpTop(); }} onSubmit={submit}
        />
      )}

      {cropFile && (
        <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)}
          onDone={(blob) => { setPhoto({ blob, url: URL.createObjectURL(blob) }); setCropFile(null); }} />
      )}
    </div>
  );
}

/** ข้อมูลของคนที่กด "ใช่ ฉันเอง" (ค้นด้วยชื่อในระบบ แล้วเลือกด้วยรหัส GO) */
function ExistingAthlete({ found, rank, setRank, phone, setPhone, errors }: {
  found: Found; rank: string; setRank: (r: string) => void; phone: string; setPhone: (p: string) => void; errors: string[];
}) {
  const err = (c: string) => errors.includes(c);
  return (
    <>
        <Section icon="person" title="ข้อมูลนักกีฬาที่เลือก">
          <div className="flex items-start gap-3 sm:gap-4">
            <Avatar src={found.photo} className="h-20 w-20 sm:h-24 sm:w-24" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-xl font-bold">{found.full_name}{found.rank && <span className="rounded-full bg-[var(--gt-cta)] px-2.5 py-0.5 text-sm font-semibold text-white">{found.rank}</span>}</p>
              <p className="text-sm">รหัส GO <span className="gt-num font-semibold">{found.go_id}</span></p>
              {found.institution && <p className="flex items-center gap-1.5 text-sm"><Ico name="users" className="h-4 w-4 text-[var(--gt-cta)]" />{found.institution}</p>}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--gt-surface-2)] p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Ico name="trophy" className="h-4 w-4 text-[var(--gt-cta)]" />สถิติการแข่งขัน</p>
            <div className="mt-2 grid grid-cols-3 divide-x divide-[var(--gt-line)] text-center">
              <p><span className="block text-xs text-[var(--gt-muted)]">แข่ง</span><span className="gt-num text-xl font-bold">{found.events}</span> <span className="text-sm">รายการ</span></p>
              <p><span className="block text-xs text-[var(--gt-muted)]">ชนะ</span><span className="gt-num text-xl font-bold text-[var(--gt-ok)]">{found.wins}</span> <span className="text-sm">ครั้ง</span></p>
              <p><span className="block text-xs text-[var(--gt-muted)]">แพ้</span><span className="gt-num text-xl font-bold text-[var(--gt-bad)]">{found.losses}</span> <span className="text-sm">ครั้ง</span></p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label text="ระดับฝีมือที่ใช้แข่งครั้งนี้" required htmlFor="rk2" />
              <select id="rk2" value={rank} onChange={(e) => setRank(e.target.value)} className={inputCls} aria-invalid={err("RANK")}><option value="">เลือกระดับฝีมือ</option>{RANKS.map((r) => <option key={r}>{r}</option>)}</select>
            </div>
            <div><Label text="เบอร์ติดต่อ (สำหรับงานนี้)" required htmlFor="ph2" />
              <input id="ph2" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="08x-xxx-xxxx" className={inputCls} aria-invalid={err("PHONE")} />
            </div>
          </div>
          <ProfileHelp />
        </Section>
    </>
  );
}

/** Parents pay on the same phone, so they cannot scan the screen: save the picture, then open it in the bank's app. */
async function saveQr(url: string) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error("QR");
    const blob = await r.blob(), href = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = href; a.download = `qr-payment.${slipExt(blob.type)}`; a.click();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  } catch { window.location.assign(url); }
}

function PayStep(p: {
  refund: Refund; reserve: number;
  event: EventProps; div: Div | null; also: Div | null; alsoReserve: number; entryFee: number; fee: number; systemDue: number; discount: number; payment: Payment | null | undefined; name: string; photo: string | null; rank: string; inst: string;
  tab: "new" | "existing"; birth: string; today: string; phone: string; school: string; level: string;
  slip: { file: File; url: string } | null; setSlip: (f: File | null) => void; accept: boolean; setAccept: (v: boolean) => void;
  errors: string[]; busy: boolean; onBack: () => void; onSubmit: () => void;
}) {
  const [slipErr, setSlipErr] = useState("");
  const [sheet, setSheet] = useState<"form" | "slip" | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const age = ageOn(p.birth, p.today);
  const ready = Boolean(p.payment);
  const needPay = p.fee > 0;
  const err = (c: string) => p.errors.includes(c);
  const kb = useMemo(() => (p.slip ? `${Math.max(1, Math.round(p.slip.file.size / 1024))} KB` : ""), [p.slip]);

  return (
    <>
      <Section icon="doc" title="ตรวจสอบข้อมูลการสมัคร">
        <div className="flex items-start gap-3">
          <Avatar src={p.photo} className="h-16 w-16" />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-bold">{p.name}{p.rank && <span className="rounded-full bg-[var(--gt-cta)] px-2.5 py-0.5 text-sm font-semibold text-white">{p.rank}</span>}</p>
            {p.inst && <p className="text-sm text-[var(--gt-muted)]">สถาบัน: {p.inst}</p>}
            {p.tab === "new" && (p.school || age !== null) && <p className="text-sm text-[var(--gt-muted)]">{[p.school && `โรงเรียน: ${p.school}`, age !== null && `อายุ: ${age} ปี`].filter(Boolean).join(" | ")}</p>}
          </div>
          <button type="button" onClick={p.onBack} className="gt-outline-btn min-h-10 shrink-0 px-3 text-sm font-semibold">แก้ไข</button>
        </div>
        <dl className="grid gap-1.5 rounded-2xl bg-[var(--gt-surface-2)] p-3 text-[15px]">
          <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">รุ่นแข่งขัน</dt><dd className="text-right text-xl font-bold text-[var(--gt-cta)]">{p.div ? divisionTitle(p.div.name) : "–"}{p.also && <><br />{divisionTitle(p.also.name)}</>}</dd></div>
          <div className="flex justify-between gap-3"><dt className="shrink-0 text-[var(--gt-muted)]">รายการ</dt><dd className="text-right font-semibold">{p.event.title}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ยอดชำระ</dt><dd className="text-right text-lg font-bold text-[var(--gt-cta)]">{needPay ? baht(p.fee) : "ไม่มีค่าสมัคร"}</dd></div>
        </dl>
      </Section>

      {(p.reserve > 0 || p.alsoReserve > 0) && (
        <section role="status" className="rounded-2xl border-2 border-[var(--gt-cta)] bg-[var(--gt-cta-soft)] p-4">
          <h2 className="text-lg font-bold text-[var(--gt-cta)]">{[p.reserve > 0 && `${p.also && p.div ? divisionTitle(p.div.name) : "รุ่นนี้"}เต็มแล้ว · คุณจะเป็นสำรองที่ ${p.reserve}`, p.alsoReserve > 0 && p.also && `${divisionTitle(p.also.name)}เต็มแล้ว · คุณจะเป็นสำรองที่ ${p.alsoReserve}`].filter(Boolean).map((t) => <span key={String(t)} className="block">{t}</span>)}</h2>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>ถ้ามีคนถอนตัว ระบบเลื่อนลำดับขึ้นให้เอง</li>
            {needPay && <><li><b>ถ้าไม่ได้ที่แข่ง ได้เงินคืนเต็มจำนวน</b></li><li>ขอคืนเงินได้ จนกว่าผู้จัดจะยืนยันที่แข่งให้</li></>}
            <li>ดูลำดับล่าสุดได้ที่หน้า “สถานะการสมัคร”</li>
          </ul>
        </section>
      )}

      {needPay && (p.refund.text || p.refund.policy) && (
        <section aria-labelledby="refund-title" className="rounded-2xl border-2 border-[var(--gt-warn)] bg-[var(--gt-warn-soft)] p-4">
          <h2 id="refund-title" className="text-lg font-bold text-[var(--gt-warn)]">อ่านก่อนโอนเงิน · เงื่อนไขคืนเงิน</h2>
          {p.refund.text ? <BulletText text={p.refund.text} className="mt-2" /> : <PolicyText policy={p.refund.policy} />}
        </section>
      )}

      {needPay && (
        <Section icon="card" title="ชำระเงิน">
          {p.payment === undefined ? <p className="text-[var(--gt-muted)]" role="status">กำลังโหลดข้อมูลการชำระเงิน…</p> : !ready ? (
            <div role="alert" className="rounded-2xl border border-[var(--gt-warn)] bg-[var(--gt-warn-soft)] p-4">
              <p className="font-bold text-[var(--gt-warn)]">ผู้จัดยังไม่เปิดรับชำระเงินออนไลน์</p>
              <p className="text-sm">ยังสมัครผ่านเว็บไม่ได้จนกว่าผู้จัดจะยืนยันบัญชีรับเงิน กรุณาติดต่อผู้จัด</p>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-stretch">
                {p.payment!.qr_url ? (
                  <div className="w-full max-w-64 shrink-0 space-y-2">
                    <img src={p.payment!.qr_url} alt="QR สำหรับชำระเงิน" className="h-auto w-full rounded-2xl border border-[var(--gt-line)] bg-white p-2" />
                    <button type="button" onClick={() => void saveQr(p.payment!.qr_url!)} className="gt-outline-btn min-h-12 w-full font-semibold">บันทึกรูป QR</button>
                    <p className="text-center text-sm text-[var(--gt-muted)]">บันทึกแล้วเปิดแอปธนาคาร เลือกสแกนจากรูปในเครื่อง</p>
                  </div>
                ) : null}
                <div className="w-full min-w-0 flex-1 space-y-2">
                  <p className="text-sm text-[var(--gt-muted)]">จำนวนเงินที่ต้องชำระ</p>
                  <p className="gt-num rounded-2xl bg-[var(--gt-cta-soft)] px-4 py-2 text-center text-3xl font-bold text-[var(--gt-cta)]">{baht(p.fee)}</p>
                  {(p.systemDue > 0 || p.discount > 0) && (
                    <dl className="space-y-0.5 text-[15px]">
                      <div className="flex justify-between gap-3"><dt>ค่าสมัคร{p.also ? " 2 รุ่น" : ""}</dt><dd className="font-semibold">{baht(p.entryFee)}</dd></div>
                      {p.discount > 0 && <div className="flex justify-between gap-3 text-[#c62828]"><dt>ส่วนลดเฟรนชิพ 2 รุ่น</dt><dd className="font-semibold">−{baht(p.discount)}</dd></div>}
                      {p.systemDue > 0 && <div className="flex justify-between gap-3"><dt>ค่าดูแลระบบ</dt><dd className="font-semibold">{baht(p.systemDue)}</dd></div>}
                    </dl>
                  )}
                  <dl className="grid gap-1 text-[15px]">
                    <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ธนาคาร</dt><dd className="text-right font-semibold">{p.payment!.bank_name}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-[var(--gt-muted)]">ชื่อบัญชี</dt><dd className="text-right font-semibold">{p.payment!.account_name}</dd></div>
                    <div className="flex items-center justify-between gap-3"><dt className="text-[var(--gt-muted)]">เลขบัญชี</dt>
                      <dd className="flex items-center gap-2"><span className="gt-num font-bold">{p.payment!.account_number}</span>
                        <button type="button" onClick={() => { navigator.clipboard?.writeText(p.payment!.account_number.replace(/\D/g, "")).then(() => setCopied(true), () => {}); }} className="min-h-9 rounded-lg border border-[var(--gt-line)] px-2 text-xs font-semibold">{copied ? "คัดลอกแล้ว" : "คัดลอก"}</button></dd></div>
                  </dl>
                </div>
              </div>
              <div>
                <Label text="แนบสลิปชำระเงิน" required />
                {p.slip ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-[var(--gt-line)] p-2.5">
                    <span className="relative shrink-0">
                      {p.slip.file.type === "application/pdf"
                        ? <span className="grid h-16 w-16 place-items-center rounded-xl bg-[var(--gt-surface-2)] text-sm font-bold">PDF</span>
                        : <img src={p.slip.url} alt="สลิปที่แนบ" className="h-16 w-16 rounded-xl object-cover" />}
                      <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-[var(--gt-ok)] text-white"><Ico name="check" className="h-4 w-4" /></span>
                    </span>
                    <span className="min-w-0 flex-1"><span className="block font-semibold">สลิปที่แนบแล้ว</span><span className="block truncate text-sm text-[var(--gt-muted)]">{p.slip.file.name} ({kb})</span></span>
                    <button type="button" onClick={() => fileRef.current?.click()} className="gt-outline-btn min-h-10 shrink-0 px-3 text-sm font-semibold">เปลี่ยนรูป</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileRef.current?.click()} data-invalid={err("SLIP") || err("SLIP_INVALID")}
                    className="flex min-h-20 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--gt-cta)] bg-[var(--gt-cta-soft)] font-semibold text-[var(--gt-cta)] data-[invalid=true]:border-[var(--gt-bad)] data-[invalid=true]:text-[var(--gt-bad)]">
                    <Ico name="camera" className="h-6 w-6" />แนบรูปสลิป (JPG / PNG / PDF ไม่เกิน 10 MB)
                  </button>
                )}
                {slipErr && <Note tone="bad">{slipErr}</Note>}
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" aria-label="เลือกไฟล์สลิป" onChange={(e) => {
                  const f = e.target.files?.[0]; e.target.value = "";
                  if (!f) return;
                  const prob = slipProblem(f); setSlipErr(prob);
                  if (!prob) p.setSlip(f);
                }} />
              </div>
            </>
          )}
        </Section>
      )}

      <Section icon="doc" title={needPay ? "พรีวิวใบสมัคร / หลักฐานชำระเงิน" : "พรีวิวใบสมัคร"}>
        <div className={`grid gap-3 ${needPay ? "grid-cols-2" : ""}`}>
          <button type="button" onClick={() => setSheet("form")} className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border border-[var(--gt-line)] p-3 hover:bg-[var(--gt-surface-2)]">
            <Ico name="doc" className="h-8 w-8 text-[var(--gt-cta)]" /><span className="font-semibold">ใบสมัคร</span><span className="text-sm text-[var(--gt-cta)] underline">ดูตัวอย่าง</span>
          </button>
          {needPay && (
            <button type="button" onClick={() => setSheet("slip")} disabled={!p.slip} className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border border-[var(--gt-line)] p-3 hover:bg-[var(--gt-surface-2)] disabled:opacity-50">
              <Ico name="camera" className="h-8 w-8 text-[var(--gt-cta)]" /><span className="font-semibold">หลักฐานชำระเงิน</span><span className="text-sm text-[var(--gt-cta)] underline">{p.slip ? "ดูตัวอย่าง" : "ยังไม่แนบ"}</span>
            </button>
          )}
        </div>
        <Note>ใบเสร็จจะออกเมื่อผู้จัดยืนยันรับชำระ (ยังไม่ออกใบเสร็จในขั้นตอนนี้)</Note>
      </Section>

      <label className="gt-card flex items-start gap-3 p-4">
        <input type="checkbox" checked={p.accept} onChange={(e) => p.setAccept(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--gt-cta)]" aria-invalid={err("ACCEPT")} />
        <span>ตรวจสอบข้อมูลแล้ว และยอมรับกติกาการแข่งขัน{needPay && (p.refund.text || p.refund.policy) ? "และเงื่อนไขคืนเงิน" : ""}ของรายการนี้ · <Link href={`/tournaments/${p.event.id}#rules`} target="_blank" className="font-semibold text-[var(--gt-cta)] underline">อ่านกติกา</Link></span>
      </label>

      <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
        <button type="button" onClick={p.onBack} className="gt-outline-btn min-h-14 px-6 font-semibold">← ย้อนกลับ</button>
        <button type="button" onClick={p.onSubmit} disabled={p.busy || (needPay && p.payment === null)} className="gt-cta-btn flex min-h-14 items-center justify-center text-lg disabled:opacity-60">
          {p.busy ? "กำลังส่งใบสมัคร…" : "ยืนยันสมัครแข่งขัน"}
        </button>
      </div>
      {needPay && <p className="flex items-center justify-center gap-2 text-sm text-[var(--gt-muted)]"><Ico name="info" className="h-4 w-4" />หลังยืนยัน สถานะจะเป็น “รอตรวจสอบการชำระเงิน”</p>}

      {sheet === "form" && (
        <Sheet title="ใบสมัคร (ตัวอย่าง)" onClose={() => setSheet(null)}>
          <div className="space-y-3 rounded-2xl border border-[var(--gt-line)] p-4">
            <div className="text-center"><p className="text-sm text-[var(--gt-muted)]">ใบสมัครแข่งขัน</p><p className="text-lg font-bold">{p.event.title}</p><p className="text-sm text-[var(--gt-muted)]">{thaiDate(p.event.event_date) ?? ""}</p></div>
            <div className="flex justify-center"><Avatar src={p.photo} className="h-20 w-20" /></div>
            <dl className="grid gap-1.5 text-[15px]">
              {([
                ["ชื่อ-นามสกุล", p.name], ["ระดับฝีมือ", p.rank], ["รุ่นแข่งขัน", p.div ? divisionLabel(p.div.name) : ""],
                ["สถาบัน", p.inst || "ไม่สังกัด"], ...(p.tab === "new" ? [["อายุ", age !== null ? `${age} ปี` : ""], ["โรงเรียน", [p.school, p.level].filter(Boolean).join(" · ")]] : []),
                ["เบอร์ติดต่อ", p.phone ? `${p.phone.replace(/\D/g, "").slice(0, 3)}-xxx-${p.phone.replace(/\D/g, "").slice(-4)}` : ""],
                ["ยอดชำระ", needPay ? baht(p.fee) : "ไม่มีค่าสมัคร"],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--gt-line)] pb-1.5 last:border-0"><dt className="text-[var(--gt-muted)]">{k}</dt><dd className="text-right font-semibold">{v || "–"}</dd></div>
              ))}
            </dl>
            <p className="text-center text-xs text-[var(--gt-muted)]">เลขอ้างอิงจะออกหลังกดยืนยันสมัคร</p>
          </div>
        </Sheet>
      )}
      {sheet === "slip" && p.slip && (
        <Sheet title="หลักฐานชำระเงิน" onClose={() => setSheet(null)}>
          {p.slip.file.type === "application/pdf"
            ? <p className="text-center">ไฟล์ PDF: {p.slip.file.name} ({kb})</p>
            : <img src={p.slip.url} alt="สลิปที่แนบ" className="mx-auto max-h-[70vh] rounded-xl" />}
        </Sheet>
      )}
    </>
  );
}
