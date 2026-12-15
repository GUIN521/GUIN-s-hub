// P6 Markdown editor: split live preview (DOMPurify), toolbar, image upload, meta, draft/publish/unpublish.
import { supabase } from '../../../src/js/supabase.js';
import DOMPurify from 'dompurify';
import { createRenderer } from '../../../src/js/markdown.js';
import { esc, toast } from '../crud.js';
const render = createRenderer(DOMPurify);
export async function renderEditor(out, id) {
  const [cats, tags, post, pt] = await Promise.all([
    supabase.from('categories').select('*').order('sort'),
    supabase.from('tags').select('*'),
    id ? supabase.from('posts').select('*').eq('id', id).single() : Promise.resolve({ data: null }),
    id ? supabase.from('post_tags').select('tag_id').eq('post_id', id) : Promise.resolve({ data: [] }),
  ]);
  if (post.error) { out.innerHTML = '<p class="muted">' + esc(post.error.message) + '</p>'; return; }
  const m = post.data || { title: '', slug: '', excerpt: '', content_md: '', cover_url: '', category_id: '', published_at: '', is_pinned: false, status: 'draft' };
  let selTags = (pt.data || []).map((r) => r.tag_id);
  let pid = id;
  const draw = () => {
    out.innerHTML = '<section class="panel"><h2>' + (pid ? '编辑文章' : '新建文章') + ' <span class="chip">' + esc(m.status) + '</span></h2>' +
      '<form data-meta class="editor-meta">' +
      '<label class="field"><span>标题</span><input name="title" value="' + esc(m.title) + '" required></label>' +
      '<label class="field"><span>slug（唯一）</span><input name="slug" value="' + esc(m.slug) + '" required></label>' +
      '<label class="field"><span>摘要</span><input name="excerpt" value="' + esc(m.excerpt) + '"></label>' +
      '<label class="field"><span>分类</span><select name="category_id"><option value="">（无）</option>' + cats.data.map((c) => '<option value="' + c.id + '"' + (m.category_id === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>标签（多选）</span><select name="tags" multiple size="4">' + tags.data.map((t) => '<option value="' + t.id + '"' + (selTags.includes(t.id) ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>封面 URL</span><input name="cover_url" value="' + esc(m.cover_url || '') + '"></label>' +
      '<label class="field"><span>发布时间</span><input name="published_at" type="datetime-local" value="' + esc(m.published_at ? String(m.published_at).slice(0, 16) : '') + '"></label>' +
      '<label class="field"><span>置顶</span><input type="checkbox" name="is_pinned"' + (m.is_pinned ? ' checked' : '') + ' style="width:auto"></label>' +
      '</form>' +
      '<div class="editor-toolbar">' +
      [['**', '粗体'], ['*', '斜体'], ['## ', '标题'], ['- ', '列表'], ['> ', '引用'], ['`', '行内代码'], ['[链接](url)', '链接'], ['| a | b |\n|---|---|\n| 1 | 2 |', '表格']].map(([sn, lb]) => '<button class="btn" type="button" data-sn="' + esc(sn) + '">' + lb + '</button>').join('') +
      '<button class="btn" type="button" data-img>插入图片</button><input type="file" data-imgfile accept="image/jpeg,image/png,image/webp" hidden>' +
      '</div>' +
      '<div class="editor-split"><textarea data-md rows="20" placeholder="Markdown…">' + esc(m.content_md) + '</textarea><div class="editor-preview article-body" data-preview></div></div>' +
      '<div class="editor-actions"><button class="btn" data-draft>存草稿</button> <button class="btn" data-publish>发布</button> <button class="btn danger" data-unpublish>下架</button> <a class="btn" href="#/posts">返回列表</a></div>' +
      '</section>';
    const ta = out.querySelector('[data-md]');
    const pv = out.querySelector('[data-preview]');
    const preview = () => { pv.innerHTML = render(ta.value).html; };
    preview();
    let deb; ta.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(preview, 200); });
    out.querySelectorAll('[data-sn]').forEach((b) => b.addEventListener('click', () => {
      const s = ta.selectionStart, e = ta.selectionEnd;
      ta.value = ta.value.slice(0, s) + b.dataset.sn + ta.value.slice(e);
      ta.focus(); preview();
    }));
    out.querySelector('[data-img]').addEventListener('click', () => out.querySelector('[data-imgfile]').click());
    out.querySelector('[data-imgfile]').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 2097152) return toast('图片需 ≤2MB', 'err');
      const path = Date.now() + '-' + f.name.replace(/[^\w.\-]/g, '_');
      const { error } = await supabase.storage.from('post-images').upload(path, f, { contentType: f.type });
      if (error) return toast('上传失败：' + error.message, 'err');
      const url = supabase.storage.from('post-images').getPublicUrl(path).data.publicUrl;
      ta.value += '\n![image](' + url + ')\n'; preview(); toast('图片已插入', 'ok');
    });
    const save = async (status) => {
      const fd = new FormData(out.querySelector('[data-meta]'));
      m.title = fd.get('title'); m.slug = fd.get('slug'); m.excerpt = fd.get('excerpt');
      m.category_id = fd.get('category_id') || null; m.cover_url = fd.get('cover_url') || null;
      m.is_pinned = fd.has('is_pinned'); m.content_md = ta.value;
      m.published_at = fd.get('published_at') ? new Date(fd.get('published_at')).toISOString() : null;
      m.status = status;
      if (status === 'published' && !m.published_at) m.published_at = new Date().toISOString();
      selTags = Array.from(out.querySelector('[name=tags]').selectedOptions).map((o) => o.value);
      const payload = { title: m.title, slug: m.slug, excerpt: m.excerpt, content_md: m.content_md, cover_url: m.cover_url, category_id: m.category_id, is_pinned: m.is_pinned, published_at: m.published_at, status: m.status };
      const q = pid ? supabase.from('posts').update(payload).eq('id', pid) : supabase.from('posts').insert(payload).select();
      const { data, error } = await q;
      if (error) return toast('保存失败：' + error.message, 'err');
      if (!pid) pid = data[0].id;
      await supabase.from('post_tags').delete().eq('post_id', pid);
      if (selTags.length) await supabase.from('post_tags').insert(selTags.map((t) => ({ post_id: pid, tag_id: t })));
      if (status === 'published' || status === 'unpublished') {
        const { error: fnErr } = await supabase.functions.invoke('rebuild', { body: { trigger: status } });
        if (fnErr) toast('已保存但触发重建失败：' + fnErr.message, 'err');
      }
      toast(status === 'published' ? '已发布，已触发重建' : status === 'unpublished' ? '已下架，已触发重建' : '草稿已保存', 'ok');
      draw();
    };
    out.querySelector('[data-draft]').addEventListener('click', () => save('draft'));
    out.querySelector('[data-publish]').addEventListener('click', () => save('published'));
    out.querySelector('[data-unpublish]').addEventListener('click', () => save('unpublished'));
  };
  draw();
}