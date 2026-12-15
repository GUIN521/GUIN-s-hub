// P6 build status: admin-only; poll GitHub workflow run; update site_builds.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const supa = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
  const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: ud } = await supa.auth.getUser(jwt);
  if (!ud || !ud.user) return json({ error: 'unauthorized' }, 401);
  const { data: adm } = await supa.from('admin_users').select('user_id').eq('user_id', ud.user.id).maybeSingle();
  if (!adm) return json({ error: 'not admin' }, 403);
  const owner = Deno.env.get('GH_OWNER'), repo = Deno.env.get('GH_REPO'), pat = Deno.env.get('GH_PAT');
  const r = await fetch('https://api.github.com/repos/' + owner + '/' + repo + '/actions/workflows/deploy.yml/runs?per_page=1', { headers: { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'User-Agent': 'guinsoo-rebuild' } });
  const j = await r.json();
  const run = j.workflow_runs && j.workflow_runs[0];
  if (!run) return json({ status: 'none' });
  const st = run.status !== 'completed' ? 'running' : (run.conclusion === 'success' ? 'success' : 'failed');
  const { data: row } = await supa.from('site_builds').select('id').in('status', ['pending', 'running']).order('started_at', { ascending: false }).limit(1).maybeSingle();
  if (row) await supa.from('site_builds').update({ status: st, finished_at: st === 'running' ? null : new Date().toISOString(), error: st === 'failed' ? 'workflow failed: ' + run.html_url : null, deploy_url: run.html_url }).eq('id', row.id);
  return json({ status: st, run_url: run.html_url });
});