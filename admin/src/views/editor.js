// Markdown editor: split live preview (DOMPurify), toolbar, image upload, meta fields with hints, draft/publish/unpublish.
import { supabase } from '../../../src/js/supabase.js';
import DOMPurify from 'dompurify';
import { createRenderer } from '../../../src/js/markdown.js';
import { esc, toast } from '../crud.js';
import { fld, POST_STATUS, label } from '../labels.js';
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
  let saving = false;
  let waitToken = 0;
  const draw = () => {
    out.innerHTML = '<section class="panel"><h2>' + (pid ? '编辑文章' : '写新文章') + ' <span class="chip">' + esc(label(POST_STATUS, m.status)) + '</span></h2>' +
      '<form data-meta class="editor-meta">' +
      fld('标题', '<input name="title" value="' + esc(m.title) + '" required placeholder="文章的题目">', '显示在文章页最上方和博客列表里。') +
      fld('网址别名', '<input name="slug" value="' + esc(m.slug) + '" required placeholder="my-first-post">', '文章链接里 /blog/ 后面的一段。只用英文、数字和连字符，每篇文章都不能重复。') +
      fld('摘要', '<input name="excerpt" value="' + esc(m.excerpt) + '" placeholder="一两句话概括这篇文章">', '显示在博客列表的文章卡片上。') +
      fld('分类', '<select name="category_id"><option value="">（不选）</option>' + (cats.data || []).map((c) => '<option value="' + c.id + '"' + (m.category_id === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>', '决定文章出现在哪个分类页。分类在「分类与标签」里管理。') +
      fld('标签', '<select name="tags" multiple size="4">' + (tags.data || []).map((t) => '<option value="' + t.id + '"' + (selTags.includes(t.id) ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('') + '</select>', '可以多选，按住 Ctrl 再点选。显示在文章末尾。') +
      fld('封面图片地址', '<input name="cover_url" value="' + esc(m.cover_url || '') + '" placeholder="https://…（可留空）">', '可选。填图片链接，会显示在正文上方。') +
      fld('发布时间', '<input name="published_at" type="datetime-local" value="' + esc(m.published_at ? String(m.published_at).slice(0, 16) : '') + '">', '决定文章在列表里的先后，越新越靠前。不填就按点「发布」的那一刻算。') +
      fld('置顶', '<input type="checkbox" name="is_pinned"' + (m.is_pinned ? ' checked' : '') + ' style="width:auto">', '勾选后这篇文章排在博客列表最前面。') +
      '</form>' +
      '<div class="editor-toolbar">' +
      [['**', '粗体'], ['*', '斜体'], ['## ', '标题'], ['- ', '列表'], ['> ', '引用'], ['`', '行内代码'], ['[链接](url)', '链接'], ['| a | b |\n|---|---|\n| 1 | 2 |', '表格']].map(([sn, lb]) => '<button class="btn" type="button" data-sn="' + esc(sn) + '">' + lb + '</button>').join('') +
      '<button class="btn" type="button" data-img>插入图片</button><input type="file" data-imgfile accept="image/jpeg,image/png,image/webp" hidden>' +
      '</div>' +
      '<div class="editor-split"><textarea data-md rows="20" placeholder="在这里用 Markdown 写正文，右边会实时显示效果……">' + esc(m.content_md) + '</textarea><div class="editor-preview article-body" data-preview></div></div>' +
      '<div class="editor-actions"><button class="btn" data-draft>存草稿</button> <button class="btn" data-publish>发布</button> <button class="btn danger" data-unpublish>下架</button> <a class="btn" href="#/posts">返回文章列表</a></div>' +
      '<p class="hint">存草稿：只有后台能看到。发布：文章出现在网站上，网站自动更新。下架：文章从网站上撤下，内容保留，以后可以再发布。工具栏的「插入图片」会先上传图片，再帮你把图片写进正文。</p>' +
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
    // After publishing, the site is rebuilt in the background (~30-60s).
    // Poll the build status so the editor can tell the user when it is really done.
    const waitForBuild = async (token, buildId) => {
      // GitHub needs a few seconds to register the dispatched workflow run.
      await new Promise((r) => setTimeout(r, 12000));
      for (let i = 0; i < 30 && token === waitToken; i++) {
        const { data, error } = await supabase.functions.invoke('build-status', { body: buildId ? { build_id: buildId } : {} });
        if (token !== waitToken) return;
        if (!error && data) {
          if (data.status === 'success') { toast('网站已更新，刷新前台页面即可看到', 'ok'); return; }
          if (data.status === 'failed') { toast('网站更新失败，请到「更新记录」查看原因', 'err'); return; }
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      if (token === waitToken) toast('网站还在更新，稍后到「更新记录」点「刷新结果」', 'ok');
    };
    const save = async (status) => {
      if (saving) return;
      saving = true;
      try {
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
          // rebuild expects publish/unpublish (not the post status published/unpublished)
          const trigger = status === 'published' ? 'publish' : 'unpublish';
          const { data: fnData, error: fnErr } = await supabase.functions.invoke('rebuild', { body: { trigger } });
          if (fnErr) {
            toast('已保存，但网站更新没有触发成功：' + fnErr.message, 'err');
          } else {
            toast(status === 'published' ? '已发布，网站正在重新生成（约 30–60 秒）…' : '已下架，网站正在重新生成（约 30–60 秒）…', 'ok');
            waitToken += 1;
            waitForBuild(waitToken, fnData && fnData.build ? fnData.build.id : null);
          }
        } else {
          waitToken += 1;
          toast('草稿已保存', 'ok');
        }
        draw();
      } finally {
        saving = false;
      }
    };
    out.querySelector('[data-draft]').addEventListener('click', () => save('draft'));
    out.querySelector('[data-publish]').addEventListener('click', () => save('published'));
    out.querySelector('[data-unpublish]').addEventListener('click', () => save('unpublished'));
  };
  draw();
}
