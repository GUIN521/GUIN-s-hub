import { supabase } from '../../../src/js/supabase.js';
import { esc, loading, fail } from '../crud.js';
import { label, BUILD_TRIGGER, BUILD_STATUS } from '../labels.js';
// Shown on the overview so a first-time admin knows what to fill and in which order.
const STEPS = [
  ['#/profile', '个人资料', '站名、标语、头像、自我介绍'],
  ['#/experiences', '经历', '关于页的时间线'],
  ['#/skills', '技能', '关于页的技能卡片'],
  ['#/projects', '项目', '项目页的作品卡片'],
  ['#/taxonomy', '分类与标签', '写文章前先建好分类'],
  ['#/posts', '博客文章', '写第一篇文章并发布'],
];
const when = (s) => esc(String(s || '').slice(0, 16).replace('T', ' '));
export async function renderDashboard(out) {
  loading(out);
  const count = async (t) => { const r = await supabase.from(t).select('id', { count: 'exact', head: true }); return r.error ? '—' : r.count; };
  const [posts, projects, friends, builds] = await Promise.all([
    count('posts'), count('projects'), count('friends'),
    supabase.from('site_builds').select('trigger,status,started_at,error').order('started_at', { ascending: false }).limit(5),
  ]);
  if (builds.error) return fail(out, builds.error);
  out.innerHTML = '<section class="panel"><h2>概览</h2><div class="stats">' +
    '<div class="stat"><b>' + posts + '</b><span>篇文章</span></div>' +
    '<div class="stat"><b>' + projects + '</b><span>个项目</span></div>' +
    '<div class="stat"><b>' + friends + '</b><span>个友链</span></div>' +
    '</div><h3>第一次使用？按这个顺序填</h3><ol class="steps">' +
    STEPS.map(([href, name, desc]) => '<li><a href="' + href + '">' + name + '</a><span class="muted">：' + desc + '</span></li>').join('') +
    '</ol><h3>最近的网站更新</h3>' +
    (builds.data.length ? '<table class="table"><tr><th>原因</th><th>结果</th><th>时间</th><th>说明</th></tr>' + builds.data.map((b) => '<tr><td>' + esc(label(BUILD_TRIGGER, b.trigger)) + '</td><td>' + esc(label(BUILD_STATUS, b.status)) + '</td><td>' + when(b.started_at) + '</td><td>' + esc(b.error || '') + '</td></tr>').join('') + '</table>' : '<p class="muted">还没有更新记录。在「博客文章」里发布或下架文章后，网站会自动重新生成，记录会出现在这里。</p>') +
    '</section>';
}
