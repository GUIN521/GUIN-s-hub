// P6/P8 trigger: admin-only (caller JWT via is_admin RPC); dispatch GitHub Actions; record site_builds via admin session.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = new Set([
  'https://losseaist.cn',
  'https://www.losseaist.cn',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);
const COOLDOWN_MS = 20_000;
const GH_TIMEOUT_MS = 8_000;

function corsHeaders(req: Request) {
  const origin = req.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : 'https://losseaist.cn';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
}

function json(req: Request, b: unknown, s = 200) {
  return new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders(req), 'Content-Type': 'application/json' } });
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = GH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method not allowed' }, 405);

  const auth = req.headers.get('Authorization') || '';
  const user = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
  const { data: isAdmin, error: ie } = await user.rpc('is_admin');
  if (ie || !isAdmin) return json(req, { error: 'not admin' }, 403);

  const { data: userData } = await user.auth.getUser();
  const triggeredBy = userData && userData.user ? userData.user.id : null;

  // Cooldown guard: prevent rapid-fire cancel/dispatch loops against GitHub Actions.
  const { data: latest } = await user.from('site_builds').select('id,started_at').order('started_at', { ascending: false }).limit(1).maybeSingle();
  if (latest && latest.started_at) {
    const elapsed = Date.now() - new Date(latest.started_at).getTime();
    if (elapsed >= 0 && elapsed < COOLDOWN_MS) {
      const retryAfter = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      return json(req, { error: 'rebuild cooldown, please retry later', retry_after_s: retryAfter }, 429);
    }
  }

  const body = await req.json().catch(() => ({}));
  // Accept both the post status names (published/unpublished) used by older admin bundles
  // and the canonical trigger names, so records always carry a valid trigger.
  const aliases: Record<string, string> = { published: 'publish', unpublished: 'unpublish' };
  const rawTrigger = String(body.trigger || '');
  const trigger = ['publish', 'unpublish', 'manual'].includes(rawTrigger) ? rawTrigger : (aliases[rawTrigger] || 'manual');
  const owner = Deno.env.get('GH_OWNER'), repo = Deno.env.get('GH_REPO'), pat = Deno.env.get('GH_PAT');
  if (!owner || !repo || !pat) return json(req, { error: 'missing github config' }, 500);

  // Record first so every dispatch attempt is auditable even if GitHub fails.
  const { data: row, error: be } = await user.from('site_builds').insert({
    trigger,
    status: 'pending',
    triggered_by: triggeredBy,
  }).select().single();
  if (be) return json(req, { error: 'record failed ' + be.message }, 500);

  const api = 'https://api.github.com/repos/' + owner + '/' + repo;
  const ghHeaders = { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'User-Agent': 'guinsoo-rebuild' };

  try {
    // Only the latest rebuild may win: best-effort cancel queued/running deploys before dispatching a new one.
    const activeRes = await fetchWithTimeout(api + '/actions/workflows/deploy.yml/runs?per_page=20', { headers: ghHeaders });
    if (activeRes.ok) {
      const active = await activeRes.json();
      for (const run of (active.workflow_runs || [])) {
        if (['queued', 'in_progress', 'waiting', 'pending', 'requested'].includes(run.status)) {
          await fetchWithTimeout(api + '/actions/runs/' + run.id + '/cancel', { method: 'POST', headers: ghHeaders }).catch(() => {});
        }
      }
    }
    const disp = await fetchWithTimeout(api + '/actions/workflows/deploy.yml/dispatches', {
      method: 'POST',
      headers: ghHeaders,
      body: JSON.stringify({ ref: 'main' }),
    });
    if (disp.status !== 204) {
      await user.from('site_builds').update({ status: 'failed', finished_at: new Date().toISOString(), error: 'dispatch failed ' + disp.status }).eq('id', row.id);
      return json(req, { error: 'dispatch failed ' + disp.status, build: row }, 502);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await user.from('site_builds').update({ status: 'failed', finished_at: new Date().toISOString(), error: 'github error: ' + msg }).eq('id', row.id);
    return json(req, { error: 'github request failed: ' + msg, build: row }, 504);
  }

  return json(req, { ok: true, build: row });
});
