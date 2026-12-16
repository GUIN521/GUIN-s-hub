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
  const owner = Deno.env.get('GH_OWNER'), repo = Deno.env.get('GH_REPO'), pat = Deno.env.get('GH_PAT');
  if (!owner || !repo || !pat) return json({ error: 'missing github config' }, 500);
  const r = await fetch('https://api.github.com/repos/' + owner + '/' + repo + '/actions/workflows/deploy.yml/runs?per_page=1', { headers: { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'User-Agent': 'guinsoo-rebuild' } });
  const j = await r.json();
  const run = j.workflow_runs && j.workflow_runs[0];
  if (!run) return json({ status: 'none' });
  const st = run.status !== 'completed' ? 'running' : (run.conclusion === 'success' ? 'success' : 'failed');
  const { data: row } = await user.from('site_builds').select('id').in('status', ['pending', 'running']).order('started_at', { ascending: false }).limit(1).maybeSingle();
  if (row) await user.from('site_builds').update({ status: st, finished_at: st === 'running' ? null : new Date().toISOString(), error: st === 'failed' ? 'workflow failed: ' + run.html_url : null, deploy_url: run.html_url }).eq('id', row.id);
  return json({ status: st, run_url: run.html_url });
});