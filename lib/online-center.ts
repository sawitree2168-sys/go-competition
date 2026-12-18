// Data interface of the Online Match Center (no UI). Types + one thin function per database call.
// Guide, payloads and states: docs/ONLINE_CENTER_BACKEND_V1.md
import type { SupabaseClient } from "@supabase/supabase-js";

export type EloStatus = "rated" | "non_rated" | "pending" | "unconfirmed";
export type EloReason = "online" | "open" | "organizer_off" | "club_default" | "club_approved" | "club_pending" | "club_rejected" | "type_unknown";
/** key "event" = the whole event; other keys = division ids */
export type EloMap = Record<string, { status: EloStatus; reason: EloReason }>;
export type EventPolicy = { venue_type: "online" | "onsite" | null; platform: "ogs" | "other" | null; elo: EloMap };
export type OnlineEvents = { tournaments: string[]; history_events: string[] };
/** Extras per match id; join with Match from app/tournaments/[id]/_ui/data.ts */
export type OnlineMatchInfo = { platform: "ogs" | "other"; black_handle: string | null; white_handle: string | null; room_url: string | null; record_url: string | null };
export type MyHandle = { signed_in: boolean; has_profile: boolean; online: boolean; platform: string | null; handle: string | null; suggested: string | null };
export type MyOnlineMatch = {
  match_id: string; division_id: string; round: number; board: number | null; state: "pending" | "submitted" | "verified"; my_colour: "black" | "white";
  opponent: { athlete_id: string; name: string; handle: string | null }; platform: string; room_url: string | null; can_report: boolean;
  my_report: { i_won: boolean; game_url: string | null; at: string; returned: boolean; return_note: string | null } | null;
};
export type MatchReport = {
  match_id: string; round: number; pool: string | null; board: number | null; agreement: "one_side" | "agreed" | "conflict"; claim: "black_win" | "white_win" | null;
  reports: { side: "black" | "white"; claim: "black_win" | "white_win"; game_url: string | null; at: string }[];
};
export type PolicyInput = {
  venue_type: "online" | "onsite" | null; entry_type: "open" | "club" | null; platform?: "ogs" | "other" | null;
  elo_requested?: boolean | null; divisions?: Record<string, boolean>; reason?: string; confirm?: boolean;
};
export type StaffPolicy = {
  policy: (PolicyInput & { tournament_id: string; approval: "pending" | "approved" | "rejected" | null; request_reason: string | null; requested_at: string | null; decision_note: string | null; decided_at: string | null; updated_at: string }) | null;
  division_overrides: Record<string, boolean>; elo: EloMap; applicants: number; can_approve: boolean;
  log: { action: "set" | "approve" | "reject"; reason: string | null; before: EloMap; after: EloMap; at: string }[];
};
export type EloRequest = { tournament_id: string; title: string; event_date: string | null; reason: string | null; requested_at: string };
export type EloApprover = { user_id: string; name: string; added_at: string };
/** Every write answers { ok: true, … } or { ok: false, error: CODE, … }. Thai text for each code: onlineErrorText(). */
export type Answer<T = object> = ({ ok: true } & T) | ({ ok: false; error: string } & Record<string, unknown>);

const ERROR_TEXT: Record<string, string> = {
  LOGIN_REQUIRED: "กรุณาเข้าสู่ระบบโปรไฟล์นักกีฬาก่อน", PROFILE_REQUIRED: "บัญชีนี้ยังไม่ได้เชื่อมกับโปรไฟล์นักกีฬา", OWN_PROFILE_REQUIRED: "งานออนไลน์สมัครได้เฉพาะโปรไฟล์ของตัวเอง",
  NOT_REGISTERED: "กรุณาสมัครรายการนี้ก่อน", NOT_ONLINE: "รายการนี้ไม่ใช่การแข่งขันออนไลน์", HANDLE: "ID ไม่ถูกต้อง ใช้ 2–40 ตัวอักษร", LOCKED: "ID ของรายการนี้ยืนยันแล้ว เปลี่ยนไม่ได้",
  TAKEN: "มีผู้ใช้ ID นี้ในรายการแล้ว", NOT_YOUR_MATCH: "แจ้งผลได้เฉพาะคู่ของตัวเอง", ALREADY_CONFIRMED: "กรรมการยืนยันผลคู่นี้แล้ว", MATCH_VOID: "คู่นี้ถูกยกเลิก", INVALID_RESULT: "กรุณาเลือกผลชนะหรือแพ้",
  RESULTS_NOT_OPEN: "ยังไม่เปิดให้แจ้งผล", GAME_URL: "ลิงก์ไม่ถูกต้อง", NOT_SUBMITTED: "คู่นี้ไม่มีผลรอตรวจ", INVALID: "ข้อมูลไม่ถูกต้อง", INVALID_DIVISION: "ไม่พบรุ่นในรายการนี้", TOO_LONG: "ข้อความยาวเกินไป",
  REASON_REQUIRED: "กรุณาใส่เหตุผลอย่างน้อย 5 ตัวอักษร", RESULTS_EXIST: "มีผลการแข่งขันแล้ว เปลี่ยนประเภทออนไลน์/สถานที่จริงไม่ได้", CONFIRM_REQUIRED: "มีผู้สมัครแล้ว กรุณายืนยันการเปลี่ยนสถานะ ELO",
  ELO_ALREADY_PUBLISHED: "รายการนี้อยู่ในคะแนน ELO ที่เผยแพร่แล้ว ต้องให้แอดมินระบบตรวจสอบ", OWN_REQUEST: "อนุมัติงานที่ตัวเองจัดหรือยื่นขอไม่ได้", NOT_PENDING: "ไม่มีคำขอที่รออนุมัติ", NOT_FOUND: "ไม่พบรายการ",
};
/** Also works with a database error message, e.g. LOGIN_REQUIRED raised while signing up. */
export const onlineErrorText = (code: string | null | undefined) => Object.entries(ERROR_TEXT).find(([k]) => code === k)?.[1] ?? "ทำรายการไม่สำเร็จ กรุณาลองใหม่";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// Public (publicDb() on the server; no sign-in)
export const getEventPolicies = (db: SupabaseClient, tournamentIds: string[]) => call<Record<string, EventPolicy>>(db, "gt_public_event_policy_v1", { p_tournaments: tournamentIds });
export const getOnlineMatches = (db: SupabaseClient, divisionId: string) => call<Record<string, OnlineMatchInfo>>(db, "gt_public_online_matches_v1", { p_division: divisionId });
export const getOnlineEvents = (db: SupabaseClient) => call<OnlineEvents>(db, "gt_public_online_events_v1");

// Athlete (signed-in browser client: staffDb())
export const getMyHandle = (db: SupabaseClient, tournamentId: string) => call<MyHandle>(db, "gt_my_event_handle_v1", { p_tournament: tournamentId });
export const setMyHandle = (db: SupabaseClient, tournamentId: string, handle: string) => call<Answer<{ handle: string }>>(db, "gt_my_set_event_handle_v1", { p_tournament: tournamentId, p_handle: handle });
export const getMyOnlineMatches = (db: SupabaseClient, tournamentId: string) => call<MyOnlineMatch[]>(db, "gt_my_online_matches_v1", { p_tournament: tournamentId });
export const reportMyResult = (db: SupabaseClient, matchId: string, iWon: boolean, gameUrl?: string) => call<Answer<{ status: "waiting_review" }>>(db, "gt_my_report_result_v1", { p_match: matchId, p_i_won: iWon, p_game_url: gameUrl?.trim() || null });
export const setMyRoom = (db: SupabaseClient, matchId: string, url: string) => call<Answer<{ room_url: string }>>(db, "gt_my_set_room_v1", { p_match: matchId, p_url: url });

// Staff / referee. To confirm a result use the existing gt_staff_record_result_v1 or gt_referee_record_result_v2.
export const getMatchReports = (db: SupabaseClient, divisionId: string) => call<MatchReport[]>(db, "gt_staff_match_reports_v1", { p_division: divisionId });
export const getRefereeReports = (db: SupabaseClient, token: string, code: string, divisionId: string) => call<Answer<{ reports: MatchReport[] }>>(db, "gt_referee_match_reports_v1", { p_token: token, p_code: code, p_division: divisionId });
export const returnReport = (db: SupabaseClient, matchId: string, note: string) => call<Answer>(db, "gt_staff_return_report_v1", { p_match: matchId, p_note: note });
export const setMatchLinks = (db: SupabaseClient, matchId: string, room: string | null, record: string | null) => call<Answer>(db, "gt_staff_set_match_links_v1", { p_match: matchId, p_room: room, p_record: record });
export const setAthleteHandle = (db: SupabaseClient, tournamentId: string, athleteId: string, handle: string, reason: string) => call<Answer<{ handle: string }>>(db, "gt_staff_set_event_handle_v1", { p_tournament: tournamentId, p_athlete: athleteId, p_handle: handle, p_reason: reason });

// Organizer (unlocked organizer area) / platform admin
export const getStaffPolicy = (db: SupabaseClient, tournamentId: string) => call<StaffPolicy>(db, "gt_staff_event_policy_v1", { p_tournament: tournamentId });
export const saveEventPolicy = (db: SupabaseClient, tournamentId: string, input: PolicyInput) => call<Answer<{ elo: EloMap; approval: string | null }>>(db, "gt_staff_set_event_policy_v1", { p_tournament: tournamentId, p: input });
// getEloRequests + decideEloRequest: platform admin or an appointed helper. The helper list: platform admin only.
export const getEloApprovers = (db: SupabaseClient) => call<EloApprover[]>(db, "gt_admin_elo_approvers_v1");
export const setEloApprover = (db: SupabaseClient, userId: string, on: boolean) => call<Answer>(db, "gt_admin_set_elo_approver_v1", { p_user: userId, p_on: on });
export const getEloRequests = (db: SupabaseClient) => call<EloRequest[]>(db, "gt_admin_elo_requests_v1");
export const decideEloRequest = (db: SupabaseClient, tournamentId: string, approve: boolean, note: string) => call<Answer<{ elo: EloMap }>>(db, "gt_admin_decide_elo_request_v1", { p_tournament: tournamentId, p_approve: approve, p_note: note });
