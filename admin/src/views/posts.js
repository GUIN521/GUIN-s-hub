import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';
import { renderEditor } from './editor.js';
import { POST_STATUS, pairs, label } from '../labels.js';
export async function renderPosts(out) {
  let q = '', status = '';
  const load = async () => { const r = await supabase.from('posts').select('id,title,slug,status,is_pinned,published_at').order('created_at', { ascending: false }); if (r.error) throw r.error; return r.data; };
  const draw = async () => {
    loading(out);
    let rows; try { rows = await load(); } catch (e) { return fail(out, e); }
    const hit = rows.filter((r) => (!status || r.status === status) && (!q || (r.title + r.slug).toLowerCase().includes(q)));
    out.innerHTML = '<section class="panel"><h2>博客文章</h2><p class="muted intro">网站上的博客文章在这里写。草稿只在后台可见；点「发布」后网站会自动更新，文章才会出现在网站上。</p>' +
      '<div class="filter-bar"><button class="btn" data-new>写新文章</button>' +
      '<select data-status aria-label="按状态筛选"><option value="">全部状态</option>' + pairs(POST_STATUS).map(([v, l]) => '<option value="' + v + '"' + (v === status ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      '<input data-q type="search" placeholder="搜索标题" value="' + esc(q) + '" aria-label="搜索文章"></div>' +
      '<table class="table"><tr><th>标题</th><th>状态</th><th>置顶</th><th>发布时间</th><th>操作</th></tr>' +
      (hit.length ? hit.map((r) => '<tr><td>' + esc(r.title) + '</td><td>' + esc(label(POST_STATUS, r.status)) + '</td><td>' + (r.is_pinned ? '是' : '') + '</td><td>' + esc(String(r.published_at || '').slice(0, 10)) + '</td><td><button class="btn" data-edit="' + r.id + '">编辑</button> <button class="btn danger" data-del="' + r.id + '">删除</button></td></tr>').join('') : '<tr><td class="muted" colspan="5">' + (rows.length ? '没有符合条件的文章。' : '还没有文章，点上面的「写新文章」开始。') + '</td></tr>') +
      '</table></section>';
    out.querySelector('[data-new]').addEventListener('click', () => renderEditor(out, null));
    out.querySelector('[data-status]').addEventListener('change', (e) => { status = e.target.value; draw(); });
    out.querySelector('[data-q]').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
    out.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => renderEditor(out, b.dataset.edit)));
    out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('删除后文章内容无法找回。如果只是不想让它显示，建议用「下架」。确认删除吗？'))) return;
      const { error } = await supabase.from('posts').delete().eq('id', b.dataset.del);
      toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
      if (!error) draw();
    }));
  };
  await draw();
}
