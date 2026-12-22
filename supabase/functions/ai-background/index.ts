// LCL Creative Studio — AI background generator (Supabase Edge Function "ai-background").
// The OpenAI key lives only here, as the secret OPENAI_API_KEY — never in the website or on GitHub.
// Deploy with "Verify JWT" ON: only signed-in LCL members can call it, and the database settings decide who may
// (admins only by default), the daily limit per person and the highest quality. Every call is logged in lcl_ai_usage.
// Only backgrounds are generated: player photos, logos and match text are added by the studio as separate layers.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const ORIGINS = ["https://lcl-league.github.io", "https://claude.ai"];
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const PROVIDER = Deno.env.get("AI_PROVIDER") ?? "openai";          // room for another provider later
const COST: Record<string, number> = { low: 0.013, medium: 0.05, high: 0.2 };   // rough USD per 1024x1536 image (gpt-image-1.5)

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) || /^http:\/\/localhost(:\d+)?$/.test(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

// every prompt is wrapped so the model makes a clean background with room for the studio's own layers
function wrap(prompt: string) {
  return `Cinematic sports poster BACKGROUND ONLY, portrait 4:5 composition for a cricket match poster. ${prompt}
Strict rules: no people, no players, no faces, no text, no letters, no numbers, no logos, no watermarks, no brand names.
Leave the centre and lower third clear and darker so photos and text can be placed on top. Professional broadcast-quality lighting, high detail.`;
}

async function openai(prompt: string, n: number, quality: string, model: string) {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new Error("The AI key is not set up yet (secret OPENAI_API_KEY).");
  const r = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt: wrap(prompt), n, size: "1024x1536", quality, output_format: "jpeg", output_compression: 88 }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ? `AI service: ${j.error.message}` : `AI service error ${r.status}`);
  return (j.data ?? []).map((d: any) => `data:image/jpeg;base64,${d.b64_json}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "Use POST." }, 405);
  let uid: string | null = null, body: any = {}, n = 1, quality = "medium", prompt = "";
  try {
    // who is asking
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(token);
    uid = u?.user?.id ?? null;
    if (!uid) return json(req, { error: "Please sign in again." }, 401);
    const { data: prof } = await sb.from("profiles").select("role, blocked").eq("id", uid).maybeSingle();
    if (!prof || prof.blocked) return json(req, { error: "Your account can't use this." }, 403);
    const isAdmin = prof.role === "admin";

    // settings set by admins
    const { data: st } = await sb.from("lcl_ai_settings").select("*").eq("id", 1).maybeSingle();
    const s = st ?? { enabled: true, who: "admins", daily_limit: 20, max_quality: "medium", model: "gpt-image-1.5" };
    if (!s.enabled) return json(req, { error: "AI backgrounds are switched off by the admins." }, 403);
    if (s.who === "admins" && !isAdmin) return json(req, { error: "AI backgrounds are for LCL admins at the moment." }, 403);

    // what is asked
    body = await req.json().catch(() => ({}));
    prompt = String(body.prompt ?? "").replace(/\s+/g, " ").trim().slice(0, 1200);
    if (prompt.length < 8) return json(req, { error: "Describe the background in a few words." }, 400);
    n = Math.min(3, Math.max(1, parseInt(body.n) || 1));
    const order = ["low", "medium", "high"];
    quality = order.includes(body.quality) ? body.quality : "medium";
    if (order.indexOf(quality) > order.indexOf(s.max_quality)) quality = s.max_quality;

    // daily limit (India date), counted in images
    const since = new Date(Date.now() + 5.5 * 36e5); since.setUTCHours(0, 0, 0, 0);
    const start = new Date(+since - 5.5 * 36e5).toISOString();
    const { data: used } = await sb.from("lcl_ai_usage").select("n").eq("user_id", uid).eq("ok", true).gte("at", start);
    const today = (used ?? []).reduce((a: number, r: any) => a + (r.n || 0), 0);
    if (today + n > s.daily_limit) return json(req, { error: `Daily limit reached (${s.daily_limit} AI images a day). Try again tomorrow.`, used: today, limit: s.daily_limit }, 429);

    if (PROVIDER !== "openai") throw new Error("Unknown AI provider.");
    const images = await openai(prompt, n, quality, s.model || "gpt-image-1.5");
    await sb.from("lcl_ai_usage").insert({ user_id: uid, prompt, n: images.length, quality, ok: true, cost_est: (COST[quality] ?? .05) * images.length });
    return json(req, { images, used: today + images.length, limit: s.daily_limit, quality });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 300);
    if (uid) await sb.from("lcl_ai_usage").insert({ user_id: uid, prompt, n: 0, quality, ok: false, error: msg }).then(() => null, () => null);
    return json(req, { error: msg }, 502);
  }
});
