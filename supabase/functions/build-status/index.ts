// P6/P8 build status: admin-only (caller JWT via is_admin RPC); poll GitHub run; update site_builds via admin session.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = new Set([
  'https://losseaist.cn',
  'https://www.losseaist.cn',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
]);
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

  const body = await req.json().catch(() => ({}));
  const owner = Deno.env.get('GH_OWNER'), repo = Deno.env.get('GH_REPO'), pat = Deno.env.get('GH_PAT');
  if (!owner || !repo || !pat) return json(req, { error: 'missing github config' }, 500);

  let row: { id: string; started_at: string; status?: string; deploy_url?: string | null } | null = null;
  if (body.build_id) {
    const { data } = await user.from('site_builds').select('id,started_at,status,deploy_url').eq('id', body.build_id).maybeSingle();
    row = data;
    if (row && (row.status === 'success' || row.status === 'failed')) {
      return json(req, { status: row.status, run_url: row.deploy_url || null, build_id: row.id });
    }
  }
  if (!row) {
    const { data: rows } = await user.from('site_builds').select('id,started_at').in('status', ['pending', 'running']).order('started_at', { ascending: false }).limit(20);
    row = rows && rows[0] ? rows[0] : null;
  }

  let r: Response;
  try {
    r = await fetchWithTimeout(
      'https://api.github.com/repos/' + owner + '/' + repo + '/actions/workflows/deploy.yml/runs?per_page=20',
      { headers: { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'User-Agent': 'guinsoo-rebuild' } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json(req, { error: 'github request failed: ' + msg }, 504);
  }
  if (!r.ok) {
    return json(req, { error: 'github api error ' + r.status }, 502);
  }

  const j = await r.json().catch(() => null);
  if (!j || !Array.isArray(j.workflow_runs)) {
    return json(req, { error: 'invalid github response' }, 502);
  }
  const runs = j.workflow_runs;
  if (!runs.length) return json(req, { status: 'none', build_id: row ? row.id : null });
  let run = runs[0];
  if (row) {
    // A run is registered a moment after the dispatch; never treat an old run as this build's result.
    const since = new Date(row.started_at).getTime() - 120000;
    const match = runs.find((x: { created_at: string }) => new Date(x.created_at).getTime() >= since);
    if (!match) return json(req, { status: 'pending', run_url: null, build_id: row.id });
    run = match;
  }
  const st = run.status !== 'completed' ? 'running' : (run.conclusion === 'success' ? 'success' : 'failed');
  if (row) await user.from('site_builds').update({ status: st, finished_at: st === 'running' ? null : new Date().toISOString(), error: st === 'failed' ? 'workflow failed: ' + run.html_url : null, deploy_url: run.html_url }).eq('id', row.id);
  return json(req, { status: st, run_url: run.html_url, build_id: row ? row.id : null });
});
