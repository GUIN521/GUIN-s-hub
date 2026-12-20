import { supabase } from '../../../src/js/supabase.js';
import { esc, loading, fail } from '../crud.js';
export async function renderDashboard(out) {
  loading(out);
  const count = async (t) => { const r = await supabase.from(t).select('id', { count: 'exact', head: true }); return r.error ? '—' : r.count; };
  const [posts, projects, friends, builds] = await Promise.all([
    count('posts'), count('projects'), count('friends'),
    supabase.from('site_builds').select('trigger,status,started_at,error').order('started_at', { ascending: false }).limit(5),
  ]);
  if (builds.error) return fail(out, builds.error);
  out.innerHTML = '<section class="panel"><h2>Dashboard</h2><div class="stats">' +
    '<div class="stat"><b>' + posts + '</b><span>文章</span></div>' +
    '<div class="stat"><b>' + projects + '</b><span>项目</span></div>' +
    '<div class="stat"><b>' + friends + '</b><span>友链</span></div>' +
    '</div><h3>最近构建</h3>' +
    (builds.data.length ? '<table class="table"><tr><th>触发</th><th>状态</th><th>时间</th><th>错误</th></tr>' + builds.data.map((b) => '<tr><td>' + esc(b.trigger) + '</td><td>' + esc(b.status) + '</td><td>' + esc(b.started_at) + '</td><td>' + esc(b.error || '') + '</td></tr>').join('') + '</table>' : '<p class="muted">暂无构建记录。在博客里发布或下架文章后会自动触发部署。</p>') +
    '</section>';
}