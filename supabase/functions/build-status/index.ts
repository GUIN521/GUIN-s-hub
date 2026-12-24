// P6/P8 build status: admin-only (caller JWT via is_admin RPC); poll GitHub run; update site_builds via admin session.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') || '';
  const user = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
  const { data: isAdmin, error: ie } = await user.rpc('is_admin');
  if (ie || !isAdmin) return json({ error: 'not admin' }, 403);
  const body = await req.json().catch(() => ({}));
  const owner = Deno.env.get('GH_OWNER'), repo = Deno.env.get('GH_REPO'), pat = Deno.env.get('GH_PAT');
  if (!owner || !repo || !pat) return json({ error: 'missing github config' }, 500);
  let row: { id: string; started_at: string; status?: string; deploy_url?: string | null } | null = null;
  if (body.build_id) {
    const { data } = await user.from('site_builds').select('id,started_at,status,deploy_url').eq('id', body.build_id).maybeSingle();
    row = data;
    if (row && (row.status === 'success' || row.status === 'failed')) return json({ status: row.status, run_url: row.deploy_url || null, build_id: row.id });
  }
  if (!row) {
    const { data: rows } = await user.from('site_builds').select('id,started_at').in('status', ['pending', 'running']).order('started_at', { ascending: false }).limit(20);
    row = rows && rows[0] ? rows[0] : null;
  }
  const r = await fetch('https://api.github.com/repos/' + owner + '/' + repo + '/actions/workflows/deploy.yml/runs?per_page=20', { headers: { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'User-Agent': 'guinsoo-rebuild' } });
  const j = await r.json();
  const runs = j.workflow_runs || [];
  if (!runs.length) return json({ status: 'none', build_id: row ? row.id : null });
  let run = runs[0];
  if (row) {
    // A run is registered a moment after the dispatch; never treat an old run as this build's result.
    const since = new Date(row.started_at).getTime() - 120000;
    const match = runs.find((x: { created_at: string }) => new Date(x.created_at).getTime() >= since);
    if (!match) return json({ status: 'pending', run_url: null, build_id: row.id });
    run = match;
  }
  const st = run.status !== 'completed' ? 'running' : (run.conclusion === 'success' ? 'success' : 'failed');
  if (row) await user.from('site_builds').update({ status: st, finished_at: st === 'running' ? null : new Date().toISOString(), error: st === 'failed' ? 'workflow failed: ' + run.html_url : null, deploy_url: run.html_url }).eq('id', row.id);
  return json({ status: st, run_url: run.html_url, build_id: row ? row.id : null });
});
