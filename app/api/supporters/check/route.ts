import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { readSlipCheck } from "@/lib/slip-check.mjs";

// ตรวจสลิปผู้สนับสนุนอัตโนมัติ (26 Dec 2026). Called by the signed-in person right after sending a slip, and again when they reopen the page.
// The result is written with the server token; the browser can never report a result itself. Without EASYSLIP_API_KEY nothing is checked
// and the slip waits for the admin.
export const runtime = "nodejs";
export const maxDuration = 30;
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = process.env.GT_ASSOC_SYNC_TOKEN, slipKey = process.env.EASYSLIP_API_KEY;
  const auth = req.headers.get("authorization") ?? "";
  const id = String(((await req.json().catch(() => null)) as { id?: unknown } | null)?.id ?? "");
  if (!/^Bearer \S+$/.test(auth) || !/^[0-9a-f-]{36}$/.test(id)) return reply({ error: "bad request" }, 400);
  if (!url || !key || !token || !slipKey) return reply({ status: "pending" });
  // Acts as the signed-in person, so the database decides which slips they may use.
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: auth } } });
  const claim = await db.rpc("gt_supporter_auto_claim_v1", { p_token: token, p_id: id });
  if (claim.error) return reply({ error: "not allowed" }, 403);
  if (!claim.data) return reply({ status: "pending" });

  let result: ReturnType<typeof readSlipCheck> = { code: "error" };
  try {
    const slip = await db.storage.from("gt-payment-slips").download(claim.data as string);
    if (slip.data) {
      const form = new FormData();
      form.set("image", slip.data, (claim.data as string).split("/").pop());
      form.set("matchAccount", "true");
      const res = await fetch("https://api.easyslip.com/v2/verify/bank", { method: "POST", headers: { Authorization: `Bearer ${slipKey}` }, body: form, signal: AbortSignal.timeout(20000) });
      result = readSlipCheck(res.status, await res.json().catch(() => null));
      if (result.code === "error") console.error("supporter slip check: service answered", res.status);
    }
  } catch { console.error("supporter slip check: service not reachable"); }

  const saved = await db.rpc("gt_supporter_auto_result_v1", { p_token: token, p_id: id, p: result });
  if (saved.error) return reply({ status: "pending" });
  if ((saved.data as { status?: string }).status === "confirmed") revalidatePath("/supporters");
  return reply(saved.data);
}
