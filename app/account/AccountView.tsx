"use client";

import AccountDashboard from "./AccountDashboard";
import ChooseAcademy from "@/components/ChooseAcademy";
import ProfileV3 from "./ProfileV3";
import AthleteProfileHelp from "@/components/AthleteProfileHelp";
import Link from "next/link";
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import { MEMBER_ROLES } from "@/lib/auth-routing.mjs";
import { KIND_LABEL } from "@/lib/easy-auth.mjs";
import Welcome from "@/app/login/_ui/Welcome";
import { RefereeEvents, type RefEvent } from "./RefereeEvents";
import { RefereePayCards } from "./RefereePayCards";
import { PrizeMoneyCards } from "./PrizeMoneyCards";
import { MyCrewCertificates } from "./MyCrewCertificates";
import MyRoles from "./MyRoles";
import NameEditor from "./NameEditor";
import IdentityAsk, { type IdentityQuestion } from "./IdentityAsk";
import { examPasses } from "@/lib/kyu-exams.mjs";
import { examBadge, loadDanExam } from "@/lib/dan-exam";
import MyNotifications from "./MyNotifications";
import type { HistoryStats } from "@/lib/central-history";
import { modesFromAccess } from "@/lib/modes.mjs";

type Easy = { kind: string; name: string; using_default: boolean; has_recovery: boolean } | null;
type Athlete = { id: string; go_id: string; name: string; rank: string | null; has_profile: boolean };
type Me = { email: string; name: string; role: string; institution: string | null; staff: boolean; academies: number; academyNames: string[]; easy: Easy; referee: RefEvent[]; events: { id: string; title: string }[]; athlete: Athlete | null; multi: boolean };
type AthleteDetails = { athleteId: string; photo: string | null; rank: string | null; history: HistoryStats | null; school: string | null; academies: string[]; exam: string | null };
type Summary = { stats: HistoryStats | null; level: string | null; rank: string | null; division_kyu: number | null; institution: string | null };
type DisplayLevel = { dan: boolean; dan_rank: string | null; kyu: number | null };

/** Signed-in member's page: role, GO ID for athletes, and where to go next. */
export default function AccountView() {
  const [me, setMe] = useState<Me | null | "out" | "error">(null);
  const [details, setDetails] = useState<AthleteDetails | null>(null);
  const [question, setQuestion] = useState<IdentityQuestion | null>(null);

  useEffect(() => {
    const db = staffDb();
    if (!db) { queueMicrotask(() => setMe("out")); return; }
    let active = true;
    db.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const u = data.session?.user;
      if (!u) { setMe("out"); return; }
      const { data: access, error } = await db.rpc("gt_my_access_v1");
      if (!active) return;
      if (error) { setMe("error"); return; }
      const meta = (u.user_metadata ?? {}) as Record<string, string | null>;
      const athlete: Athlete | null = access?.athlete ?? null;
      setMe({
        email: u.email ?? "", name: access?.easy?.name || meta.display_name || meta.full_name || meta.name || (u.email ?? "").split("@")[0],
        easy: access?.easy ?? null, referee: access?.referee ?? [], events: access?.events ?? [],
        role: meta.member_role ?? "", institution: meta.institution ?? null,
        staff: Boolean(access?.platform_role) || ((access?.organizers ?? []) as { status: string }[]).some((o) => o.status === "active") || (access?.events ?? []).length > 0,
        academies: ((access?.academies ?? []) as unknown[]).length,
        academyNames: ((access?.academies ?? []) as { name: string; academy_status?: string }[]).filter((x) => x.academy_status !== "archived").map((x) => x.name.replace(/ · [0-9a-f]{8}$/, "")),
        athlete,
        multi: modesFromAccess(access).length > 1,
      });
      if (!athlete) return;
      // Results under the same name that may be theirs; asked first, and never blocks the page.
      void Promise.resolve(db.rpc("gt_my_identity_question_v2")).then(({ data: ask, error: failed }) => { if (active && !failed && ask?.events?.length) setQuestion(ask as IdentityQuestion); }).catch(() => {});
      const [photo, level, history, summary, academies, kyu, danExam] = await Promise.all([
        db.rpc("gt_my_photo_v1"),
        db.rpc("gt_my_level_v1"),
        db.rpc("gt_history_stats_v1", { p_go_ids: [athlete.go_id], p_year: null }),
        // Same numbers as the public profile page (central history + this site's results).
        fetch(`/api/athletes/summary?id=${athlete.id}`).then((r) => (r.ok ? r.json() as Promise<Summary> : null)).catch(() => null),
        db.rpc("gt_my_student_academies_v1"),
        db.rpc("gt_kyu_placings_by_go_v1", { p_go_id: athlete.go_id }),
        loadDanExam(db, athlete.go_id),
      ]);
      const lv = level.data as DisplayLevel | null;
      const central = (history.data?.[athlete.go_id] ?? null) as HistoryStats | null;
      const stats = summary?.stats && summary.stats.games >= (central?.games ?? 0) ? summary.stats : central;
      const rank = (lv?.dan && lv.dan_rank) || (lv?.kyu != null ? `${lv.kyu} คิว` : null)
        || summary?.level || athlete.rank || summary?.rank
        || (summary?.division_kyu != null ? `${summary.division_kyu} คิว` : null);
      if (active) setDetails({
        athleteId: athlete.id,
        photo: photo.data?.athlete_id === athlete.id ? photo.data.photo : null,
        rank: rank || null,
        history: stats && stats.games > 0 ? stats : central,
        school: summary?.institution ?? null,
        academies: !academies.error && academies.data?.ok ? (academies.data.mine as {name:string}[]).map(a=>a.name) : [],
        exam: examBadge(danExam, kyu.error ? null : examPasses(kyu.data?.results).at(-1)?.kyu),
      });
    });
    return () => { active = false; };
  }, []);

  if (me === null) return <p className="py-16 text-center text-[var(--gt-muted)]" role="status">กำลังโหลด…</p>;
  if (me === "error") return <div className="gt-card space-y-3 p-4" role="alert">
    <h1 className="text-xl font-bold">โหลดข้อมูลบัญชีไม่สำเร็จ</h1>
    <p>กรุณาลองโหลดหน้าใหม่อีกครั้งค่ะ</p>
    <button type="button" onClick={() => window.location.reload()} className="gt-outline-btn min-h-11 px-4">โหลดหน้าใหม่</button>
  </div>;
  if (me === "out") {
    return (
      <div className="gt-card space-y-4 p-6 text-center">
        <h1 className="text-2xl font-bold">ยังไม่ได้เข้าสู่ระบบ</h1>
        <Link href="/login?next=/account" className="gt-cta-btn flex min-h-12 items-center justify-center">เข้าสู่ระบบ</Link>
      </div>
    );
  }

  const roleLabel = (me.easy && (KIND_LABEL as Record<string, string>)[me.easy.kind]) || MEMBER_ROLES.find((r) => r.id === me.role)?.label || "สมาชิก";
  // Several roles: this page is the athlete mode; the other roles' tools open from "สลับโหมด" at the top.
  const athleteMode = me.multi && !!me.athlete;
  const showReferee = me.referee.length > 0 && (!athleteMode || (typeof window !== "undefined" && window.location.hash === "#referee"));
  const canResetOthers = (me.staff || me.academies > 0) && !athleteMode;
  const needsAthleteHelp = !me.athlete && [me.role, me.easy?.kind].some(role => role === "athlete" || role === "parent");
  const signOut = async () => { await staffDb()?.auth.signOut(); window.location.assign("/"); };
  const next: { title: string; body: string; href?: string; cta?: string }[] = [];
  if (me.staff && !athleteMode) next.push({ title: "หน้าผู้จัดการแข่งขัน", body: "จัดการรายการแข่งขัน จับคู่ ลงผล กรรมการ และใบสมัคร", href: "/organizer", cta: "ไปหน้าผู้จัด →" });
  else if (me.role === "organizer") next.push({ title: "รอเปิดสิทธิ์ผู้จัด", body: "แจ้งเจ้าของระบบ GO TOURNAMENT ให้เพิ่มอีเมลนี้เป็นผู้จัด แล้วเข้าสู่ระบบใหม่" });
  if ((me.academies || me.role === "teacher") && !athleteMode) next.push({ title: "หน้าสถาบัน", body: "ดูแลนักเรียน ติดตามผล สถิติ และสมัครแข่งแบบกลุ่ม", href: "/institution", cta: me.academies ? "ไปหน้าสถาบัน →" : "เลือกสถาบันของคุณ →" });
  if (!me.athlete) {
    next.push({ title: "ส่งผลการแข่งขันรายการอื่น", body: "แนบใบจับคู่ทุกรอบและผลอันดับของทุกรุ่น ผลจะขึ้นในสถิติของนักกีฬาหลังแอดมินตรวจ", href: "/results/submit", cta: "ส่งผลการแข่งขัน →" });
    next.push({ title: "การแข่งขันทั้งหมด", body: "ดูรายการ สมัครแข่งขัน ติดตามผล", href: "/tournaments", cta: "ดูการแข่งขัน →" });
  }

  const recovery = me.easy && <Welcome inline who={{ role_label: roleLabel, name: me.name, has_recovery: me.easy.has_recovery }} onDone={() => {}} />;
  const displayEmail = /@(athlete|easy)\.go-tournament\.invalid$/.test(me.email) ? "" : me.email;

  const roles = <MyRoles athlete={!!me.athlete} academies={me.academyNames} referee={me.referee.length} organizer={me.staff} folded={!!me.athlete && !me.multi} />;

  if (!me.athlete) return <AccountDashboard roles={roles}
    name={me.name} role={me.easy ? roleLabel : me.staff ? "ผู้จัด / ผู้ดูแลระบบ" : roleLabel}
    email={displayEmail} institution={me.institution} staff={me.staff}
    academy={Boolean(me.academies || me.role === "teacher")} canResetOthers={canResetOthers}
    usingDefault={Boolean(me.easy?.using_default)} recovery={recovery} signOut={signOut}
    notifications={<MyNotifications />} athleteHelp={needsAthleteHelp ? <AthleteProfileHelp signedIn /> : null}
    referee={<>{showReferee && <div id="referee"><RefereeEvents events={me.referee} /></div>}<RefereePayCards /></>}
    pendingOrganizer={me.role === "organizer" && !me.staff}
  />;

  return (
    <div className="space-y-4">
      {question?.status === "open" && <div className="pb-5"><IdentityAsk question={question} /></div>}
      {me.athlete ? (
        <MyAthleteProfile athlete={me.athlete} details={details?.athleteId === me.athlete.id ? details : null}
          below={roles} roles={["นักกีฬา",
            ...(me.referee.length > 0 && me.easy?.kind !== "referee" ? ["กรรมการ"] : []),
            ...(me.events.length > 0 ? ["แอดมินจับคู่ประจำงาน"] : []),
            ...new Set([...(details?.athleteId === me.athlete.id ? details.academies : []), ...(me.institution ? [me.institution] : [])])]} />
      ) : <section className="gt-card p-5">
        <p className="text-sm text-[var(--gt-muted)]">บัญชีของฉัน</p>
        <h1 className="text-2xl font-bold">{me.name}</h1>
        <p className="mt-1 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-[var(--gt-cta)] px-3 py-0.5 font-semibold text-white">{me.easy ? roleLabel : me.staff ? "ผู้จัด / ผู้ดูแลระบบ" : roleLabel}</span>
          {me.referee.length > 0 && me.easy?.kind !== "referee" && <span className="rounded-full bg-[var(--gt-cta-soft)] px-3 py-0.5">กรรมการ</span>}
          {me.events.length > 0 && <span className="rounded-full bg-[var(--gt-cta-soft)] px-3 py-0.5">แอดมินจับคู่ประจำงาน</span>}
          {me.institution && <span className="rounded-full bg-[var(--gt-cta-soft)] px-3 py-0.5">{me.institution}</span>}
        </p>
        {displayEmail && <p className="mt-2 text-sm text-[var(--gt-muted)]">{displayEmail}</p>}
      </section>}
      <MyNotifications />
      {question && question.status !== "open" && <IdentityAsk question={question} />}
      {me.athlete && <NameEditor onSaved={(name) => setMe((m) => (m && typeof m === "object" && m.athlete ? { ...m, name, athlete: { ...m.athlete, name } } : m))} />}
      {needsAthleteHelp && <AthleteProfileHelp signedIn />}
      {!me.athlete && !needsAthleteHelp && <Link href="/login/guide#athlete-profile-help" className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-[var(--gt-brand)] underline">หาโปรไฟล์นักกีฬาไม่เจอ?</Link>}
      {/* ประวัติเงินรางวัลนักกีฬา (own account only) — separate from ค่าตอบแทนกรรมการ below */}
      {me.athlete && <PrizeMoneyCards />}
      {me.athlete && <section className="gt-card flex flex-wrap items-center justify-between gap-3 p-4"><div><h2 className="font-bold">การสนับสนุนของฉัน</h2><p className="text-sm text-[var(--gt-muted)]">ระดับผู้สนับสนุน เกียรติบัตร และสลิปที่เคยส่ง · เห็นได้เฉพาะคุณ</p></div><Link href="/account/supporter" className="gt-outline-btn inline-flex min-h-11 items-center px-5 font-semibold">เปิดดู →</Link></section>}
      {showReferee && <div id="referee" className="scroll-mt-4"><RefereeEvents events={me.referee} /></div>}
      {/* ค่าตอบแทนกรรมการ (own account only) — shown in the referee part, also for past events no longer in the list above */}
      {(!athleteMode || (typeof window !== "undefined" && window.location.hash === "#referee")) && <RefereePayCards />}
      {me.athlete && <MyCrewCertificates athleteId={me.athlete.id} />}
      {!me.athlete && <section className="gt-card p-5">
        <h2 className="font-bold">เอกสารการรับเงิน</h2>
        <p className="mt-1 text-sm text-[var(--gt-muted)]">ค่าตอบแทนกรรมการ / เงินรางวัล · กรอกข้อมูลผู้รับ แนบสำเนาบัตร และดาวน์โหลดใบรับเงิน</p>
        <Link href="/account/payouts" className="gt-outline-btn mt-3 inline-flex min-h-11 items-center px-5 font-semibold">เปิดเอกสารการรับเงิน →</Link>
      </section>}
      {!me.athlete && <LinkAthleteCard />}
      {!me.athlete && me.easy?.using_default && (
        <p className="rounded-xl border border-[#e9c68a] bg-[#fff9eb] p-3 text-sm">ยังใช้รหัสเริ่มต้นอยู่ · เปลี่ยนรหัสได้ที่ “รหัสผ่านและการกู้บัญชี” ด้านล่าง (ไม่บังคับ)</p>
      )}
      {next.map((n) => (
        <section key={n.title} className="gt-card p-5">
          <h2 className="font-bold">{n.title}</h2>
          <p className="mt-1 text-sm text-[var(--gt-muted)]">{n.body}</p>
          {n.href && <Link href={n.href} className="gt-cta-btn mt-3 inline-flex min-h-11 items-center px-5">{n.cta}</Link>}
        </section>
      ))}
      {!me.athlete && <section className="gt-card p-5">
        <h2 className="font-bold">สถานะการสมัคร</h2>
        <p className="mt-1 text-sm text-[var(--gt-muted)]">ใบสมัครแข่งขันในบัญชีนี้ · ขอถอนตัว เปลี่ยนคน หรือเปลี่ยนรุ่นตามเงื่อนไขของผู้จัด</p>
        <Link href="/my-applications" className="gt-outline-btn mt-3 inline-flex min-h-11 items-center px-5 font-semibold">ดูสถานะการสมัคร</Link>
      </section>}
      {me.athlete && (recovery || displayEmail) && (
        <details className="gt-card px-4 sm:px-5">
          <summary className="min-h-12 cursor-pointer py-3 font-bold">ตั้งค่าบัญชี{recovery && <span className="ml-1 text-sm font-normal text-[var(--gt-muted)]">รหัสผ่านและการกู้บัญชี</span>}</summary>
          {me.easy?.using_default && <p className="mt-2 text-sm text-[var(--gt-muted)]">บัญชีนี้ยังใช้รหัสเริ่มต้นอยู่</p>}
          {displayEmail && <p className="mt-2 break-words text-sm text-[var(--gt-muted)]">{displayEmail}</p>}
          <div className="mb-4 mt-3">{recovery}</div>
        </details>
      )}
      {!me.athlete && recovery && (
        <section className="gt-card p-5">
          <h2 className="font-bold">รหัสผ่านและการกู้บัญชี</h2>
          <p className="mt-1 text-sm text-[var(--gt-muted)]">เปลี่ยนรหัสผ่าน และบันทึกเบอร์โทร + วันเกิด ไว้ตั้งรหัสใหม่เองเมื่อลืม</p>
          <div className="mt-3">{recovery}</div>
        </section>
      )}
      {canResetOthers && (
        <section className="gt-card p-5">
          <h2 className="font-bold">รีเซ็ตรหัสให้นักเรียน / ครู</h2>
          <p className="mt-1 text-sm text-[var(--gt-muted)]">นักเรียนหรือครูในสถาบันลืมรหัส กดรีเซ็ตกลับเป็นรหัสเริ่มต้นได้ทันที ไม่ต้องรอแอดมิน</p>
          <Link href="/account/reset" className="gt-outline-btn mt-3 inline-flex min-h-11 items-center px-5 font-semibold">รีเซ็ตรหัสผ่าน →</Link>
        </section>
      )}
      <ChooseAcademy/>
      <button type="button" onClick={signOut} className={me.athlete ? "gt-outline-btn min-h-11 px-4 text-sm font-semibold" : "gt-outline-btn min-h-12 w-full font-semibold"}>ออกจากระบบ</button>
    </div>
  );
}

function MyAthleteProfile({ athlete, details, roles, below }: { below: React.ReactNode; athlete: Athlete; details: AthleteDetails | null; roles: string[] }) {
  const history = details?.history;
  const publicHistory = history && /^GO[0-9-]{6,24}$/.test(athlete.go_id) ? `/athletes/history/${athlete.go_id}` : null;
  const competitionProfile = athlete.has_profile ? `/athletes/${athlete.id}` : null;
  const historyHref = publicHistory ?? competitionProfile;
  return (
    <div className="space-y-3 sm:space-y-4">
      <ProfileV3 athlete={athlete} details={details} roles={roles} school={details ? details.school : undefined} below={below} />
      <Link href="/my-applications" className="gt-outline-btn inline-flex min-h-11 items-center px-4">สถานะการสมัคร</Link>
      {details && !historyHref && <p className="px-1 text-sm text-[var(--gt-muted)]">ยังไม่มีประวัติที่แสดงได้ ผลอาจอยู่ระหว่างตรวจสอบหรือยังไม่ได้เชื่อมกับรหัส GO นี้ · <Link href="/login/guide#athlete-profile-help" className="font-semibold text-[var(--gt-brand)] underline">ดูวิธีตรวจสอบ</Link></p>}
      <div className="flex flex-wrap gap-x-4 text-sm font-semibold text-[var(--gt-brand)]">
        {publicHistory && competitionProfile && <Link href={competitionProfile} className="inline-flex min-h-11 items-center underline">ผลแข่งและใบประกาศในระบบ</Link>}
        <Link href="/tournaments" className="inline-flex min-h-11 items-center underline">ดูการแข่งขัน</Link>
        <Link href="/results/submit" className="inline-flex min-h-11 items-center underline">ส่งผลการแข่งขัน</Link>
      </div>
    </div>
  );
}

/** Accounts without an athlete profile: ask the admin to link one by its GO ID (never by a similar name). */
function LinkAthleteCard() {
  return (
    <section className="gt-card p-5">
      <h2 className="font-bold">เป็นนักกีฬาด้วยหรือไม่?</h2>
      <p className="mt-1 text-sm text-[var(--gt-muted)]">เชื่อมโปรไฟล์นักกีฬาของคุณเข้ากับบัญชีนี้ด้วยรหัส GO แล้วสลับโหมดได้โดยไม่ต้องเข้าสู่ระบบใหม่ · แอดมินตรวจและยืนยันก่อนเชื่อม</p>
      <Link href="/account/link-athlete" className="gt-outline-btn mt-3 inline-flex min-h-11 items-center px-5 font-semibold">เชื่อมโปรไฟล์นักกีฬา →</Link>
    </section>
  );
}
