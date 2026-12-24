// P6/P8 trigger: admin-only (caller JWT via is_admin RPC); dispatch GitHub Actions; record site_builds via admin session.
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
  // Accept both the post status names (published/unpublished) used by older admin bundles
  // and the canonical trigger names, so records always carry a valid trigger.
  const aliases: Record<string, string> = { published: 'publish', unpublished: 'unpublish' };
  const rawTrigger = String(body.trigger || '');
  const trigger = ['publish', 'unpublish', 'manual'].includes(rawTrigger) ? rawTrigger : (aliases[rawTrigger] || 'manual');
  const owner = Deno.env.get('GH_OWNER'), repo = Deno.env.get('GH_REPO'), pat = Deno.env.get('GH_PAT');
  if (!owner || !repo || !pat) return json({ error: 'missing github config' }, 500);
  const api = 'https://api.github.com/repos/' + owner + '/' + repo;
  const ghHeaders = { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'User-Agent': 'guinsoo-rebuild' };
  // Only the latest rebuild may win: cancel queued/running deploys before dispatching a new one.
  // (Doing this here avoids needing a concurrency block in the workflow file.)
  const activeRes = await fetch(api + '/actions/workflows/deploy.yml/runs?per_page=20', { headers: ghHeaders });
  if (activeRes.ok) {
    const active = await activeRes.json();
    for (const run of (active.workflow_runs || [])) {
      if (['queued', 'in_progress', 'waiting', 'pending', 'requested'].includes(run.status)) {
        await fetch(api + '/actions/runs/' + run.id + '/cancel', { method: 'POST', headers: ghHeaders });
      }
    }
  }
  const disp = await fetch(api + '/actions/workflows/deploy.yml/dispatches', {
    method: 'POST',
    headers: ghHeaders,
    body: JSON.stringify({ ref: 'main' }),
  });
  if (disp.status !== 204) return json({ error: 'dispatch failed ' + disp.status }, 502);
  const { data: row, error: be } = await user.from('site_builds').insert({ trigger, status: 'pending' }).select().single();
  if (be) return json({ error: 'record failed ' + be.message }, 500);
  return json({ ok: true, build: row });
});
