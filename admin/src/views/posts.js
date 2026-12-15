import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';
import { renderEditor } from './editor.js';
export async function renderPosts(out) {
  let q = '', status = '';
  const load = async () => { const r = await supabase.from('posts').select('id,title,slug,status,is_pinned,published_at').order('created_at', { ascending: false }); if (r.error) throw r.error; return r.data; };
  const draw = async () => {
    loading(out);
    let rows; try { rows = await load(); } catch (e) { return fail(out, e); }
    const hit = rows.filter((r) => (!status || r.status === status) && (!q || (r.title + r.slug).toLowerCase().includes(q)));
    out.innerHTML = '<section class="panel"><h2>博客管理</h2>' +
      '<div class="filter-bar"><button class="btn" data-new>新建文章</button>' +
      '<select data-status><option value="">全部状态</option>' + ['draft', 'published', 'unpublished'].map((s) => '<option' + (s === status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
      '<input data-q type="search" placeholder="搜索标题/slug" value="' + esc(q) + '"></div>' +
      '<table class="table"><tr><th>标题</th><th>slug</th><th>状态</th><th>置顶</th><th>发布</th><th>操作</th></tr>' +
      hit.map((r) => '<tr><td>' + esc(r.title) + '</td><td>' + esc(r.slug) + '</td><td>' + esc(r.status) + '</td><td>' + (r.is_pinned ? '是' : '') + '</td><td>' + esc(r.published_at || '') + '</td><td><button class="btn" data-edit="' + r.id + '">编辑</button> <button class="btn danger" data-del="' + r.id + '">删除</button></td></tr>').join('') +
      '</table></section>';
    out.querySelector('[data-new]').addEventListener('click', () => renderEditor(out, null));
    out.querySelector('[data-status]').addEventListener('change', (e) => { status = e.target.value; draw(); });
    out.querySelector('[data-q]').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
    out.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => renderEditor(out, b.dataset.edit)));
    out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('删除文章不可恢复（下架才保留数据）。确认删除？'))) return;
      const { error } = await supabase.from('posts').delete().eq('id', b.dataset.del);
      toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
      if (!error) draw();
    }));
  };
  await draw();
}