import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { freeChecksLeft, readSlipCheck } from "@/lib/slip-check.mjs";

// ตรวจสลิปผู้สนับสนุนอัตโนมัติ (26 Dec 2026). Called by the signed-in person right after sending a slip, and again when they reopen the page.
// The result is written with the server token; the browser can never report a result itself. Uses the free SlipOK plan and stops when
// the free checks run out. Without SLIPOK_BRANCH_ID and SLIPOK_API_KEY nothing is checked and the slip waits for the admin.
export const runtime = "nodejs";
export const maxDuration = 30;
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = process.env.GT_ASSOC_SYNC_TOKEN, branch = process.env.SLIPOK_BRANCH_ID?.trim(), slipKey = process.env.SLIPOK_API_KEY?.trim();
  const auth = req.headers.get("authorization") ?? "";
  const id = String(((await req.json().catch(() => null)) as { id?: unknown } | null)?.id ?? "");
  if (!/^Bearer \S+$/.test(auth) || !/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "bad request" }, 400);
  if (!url || !key || !token || !slipKey || !/^\w{1,40}$/.test(branch ?? "")) return reply({ status: "pending" });
  // Acts as the signed-in person, so the database decides which slips they may use.
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: auth } } });
  const claim = await db.rpc("gt_supporter_auto_claim_v1", { p_token: token, p_id: id });
  if (claim.error) return reply({ error: "not allowed" }, 403);
  if (!claim.data) return reply({ status: "pending" });

  let result: ReturnType<typeof readSlipCheck> | { code: "quota" } = { code: "error" };
  const service = `https://api.slipok.com/api/line/apikey/${branch}`, headers = { "x-authorization": slipKey };
  try {
    const quota = await fetch(`${service}/quota`, { headers, signal: AbortSignal.timeout(8000) });
    const answer = quota.ok ? await quota.json().catch(() => null) : null;
    if (!answer) console.error("supporter slip check: quota answered", quota.status);
    const free = answer && freeChecksLeft(answer) > 0;
    if (answer && !free) result = { code: "quota" };
    const slip = !free ? { data: null } : await db.storage.from("gt-payment-slips").download(claim.data as string);
    if (slip.data) {
      const form = new FormData();
      form.set("files", slip.data, (claim.data as string).split("/").pop());
      form.set("log", "true");
      const res = await fetch(service, { method: "POST", headers, body: form, signal: AbortSignal.timeout(18000) });
      result = readSlipCheck(res.status, await res.json().catch(() => null));
      if (result.code === "error") console.error("supporter slip check: service answered", res.status);
    }
  } catch { console.error("supporter slip check: service not reachable"); }

  const saved = await db.rpc("gt_supporter_auto_result_v1", { p_token: token, p_id: id, p: result });
  if (saved.error) return reply({ status: "pending" });
  if ((saved.data as { status?: string }).status === "confirmed") revalidatePath("/supporters");
  return reply(saved.data);
}
