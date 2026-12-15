import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, loading, fail } from '../crud.js';
export async function renderBuilds(out) {
  loading(out);
  const r = await supabase.from('site_builds').select('*').order('started_at', { ascending: false }).limit(20);
  if (r.error) return fail(out, r.error);
  out.innerHTML = '<section class="panel"><h2>构建记录</h2><p><button class="btn" data-refresh>刷新状态</button></p><p class="muted">触发链：发布/下架 → Edge Function → GitHub Actions → Cloudflare Pages。</p>' +
    (r.data.length ? '<table class="table"><tr><th>触发</th><th>状态</th><th>开始</th><th>结束</th><th>错误</th></tr>' + r.data.map((b) => '<tr><td>' + esc(b.trigger) + '</td><td>' + esc(b.status) + '</td><td>' + esc(b.started_at) + '</td><td>' + esc(b.finished_at || '') + '</td><td>' + esc(b.error || '') + '</td></tr>').join('') + '</table>' : '<p class="muted">暂无记录。</p>') +
    '</section>';
  out.querySelector('[data-refresh]').addEventListener('click', async () => {
    const { data, error } = await supabase.functions.invoke('build-status');
    toast(error ? '刷新失败：' + error.message : '状态：' + (data && data.status), error ? 'err' : 'ok');
    renderBuilds(out);
  });
}