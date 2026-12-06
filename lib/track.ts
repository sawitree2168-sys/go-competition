// Feature usage counter (owner request, 6 Dec 2026): every page view or download is one row in
// gt_private.usage_events_v1 — counted per use, not per person. Sent straight from the browser to the database, so it
// costs no Vercel requests or CPU, and never slows the page (fire-and-forget; a failure is ignored).
type Extra = { path?: string; tournament?: string | null; athlete?: string | null; detail?: Record<string, string | number | boolean | null> };

export function track(feature: string, { path, tournament = null, athlete = null, detail = {} }: Extra = {}) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key || typeof window === "undefined") return;
    void fetch(`${url}/rest/v1/rpc/gt_track_v1`, {
      method: "POST", keepalive: true,
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_feature: feature, p_path: path ?? window.location.pathname, p_tournament: tournament, p_athlete: athlete, p_detail: detail }),
    }).catch(() => {});
  } catch { /* counting must never break the page */ }
}

/** Which public feature a page belongs to (staff pages are not counted). */
export function pageFeature(path: string): string | null {
  if (/^\/(organizer|referee|api|preview)(\/|$)/.test(path)) return null;
  if (path === "/") return "view_home";
  if (/^\/news(\/|$)/.test(path)) return "view_news";
  if (/^\/results\/history(\/|$)/.test(path)) return "view_wall_history";
  if (/^\/results(\/|$)/.test(path)) return "view_results";
  if (/^\/athletes\/.+/.test(path)) return "view_athlete_profile";
  if (/^\/(athletes|dan)(\/|$)/.test(path)) return "view_directory";
  if (/^\/stats(\/|$)/.test(path)) return "view_stats";
  if (/^\/head-to-head(\/|$)/.test(path)) return "view_head_to_head";
  if (/^\/go-fan(\/|$)/.test(path)) return "view_go_fan";
  if (/^\/tournaments\/[^/]+\/(competition|divisions)/.test(path)) return "view_live_results";
  if (/^\/tournaments(\/|$)/.test(path)) return "view_tournaments";
  if (/^\/(institution|institutions)(\/|$)/.test(path)) return "view_institution";
  if (/^\/account\/payouts/.test(path)) return "view_payout_docs";
  if (/^\/account\/prizes/.test(path)) return "view_prizes";
  if (/^\/account(\/|$)/.test(path)) return "view_account";
  if (/^\/(login|signup)(\/|$)/.test(path)) return "view_login";
  return "view_other";
}
