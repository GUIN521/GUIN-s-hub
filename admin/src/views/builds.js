import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, loading, fail } from '../crud.js';
import { label, BUILD_TRIGGER, BUILD_STATUS } from '../labels.js';
const when = (s) => esc(String(s || '').slice(0, 16).replace('T', ' '));
export async function renderBuilds(out) {
  loading(out);
  const r = await supabase.from('site_builds').select('*').order('started_at', { ascending: false }).limit(20);
  if (r.error) return fail(out, r.error);
  out.innerHTML = '<section class="panel"><h2>更新记录</h2><p class="muted intro">每次发布或下架文章，网站都会自动重新生成一次，这里列出每次的结果。显示「进行中」时，稍等一会儿再点下面的按钮刷新。</p><p><button class="btn" data-refresh>刷新结果</button></p>' +
    (r.data.length ? '<table class="table"><tr><th>原因</th><th>结果</th><th>开始</th><th>结束</th><th>说明</th></tr>' + r.data.map((b) => '<tr><td>' + esc(label(BUILD_TRIGGER, b.trigger)) + '</td><td>' + esc(label(BUILD_STATUS, b.status)) + '</td><td>' + when(b.started_at) + '</td><td>' + when(b.finished_at) + '</td><td>' + esc(b.error || '') + '</td></tr>').join('') + '</table>' : '<p class="muted">还没有记录。</p>') +
    '</section>';
  out.querySelector('[data-refresh]').addEventListener('click', async () => {
    const { data, error } = await supabase.functions.invoke('build-status');
    toast(error ? '刷新失败：' + error.message : '最新结果：' + label(BUILD_STATUS, data && data.status), error ? 'err' : 'ok');
    renderBuilds(out);
  });
}
