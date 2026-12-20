import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';
import { BUCKETS, label } from '../labels.js';
const BUCKET_IDS = ['post-images', 'covers', 'avatars'];
const LIMIT = { covers: 2097152, avatars: 1048576, 'post-images': 2097152 };
export async function renderFiles(out) {
  let bucket = 'post-images';
  const draw = async () => {
    loading(out);
    const r = await supabase.storage.from(bucket).list('', { limit: 100 });
    if (r.error) return fail(out, r.error);
    out.innerHTML = '<section class="panel"><h2>图片与文件</h2><p class="muted intro">上传图片后会得到一个链接，把它粘贴到要用的地方（文章正文、封面、头像地址）。</p>' +
      '<label class="field"><span>存放位置</span><select data-bucket>' + BUCKET_IDS.map((b) => '<option value="' + b + '"' + (b === bucket ? ' selected' : '') + '>' + label(BUCKETS, b) + '（最大 ' + (LIMIT[b] / 1048576) + 'MB）</option>').join('') + '</select><small class="hint">文章里插入的图片选「文章图片」，文章封面选「封面图」。三个位置上传后得到的链接用法完全一样，分开只是为了好管理。</small></label>' +
      '<label class="field"><span>选择图片</span><input type="file" data-file accept="image/jpeg,image/png,image/webp"><small class="hint">只支持 jpg / png / webp 格式。</small></label>' +
      '<button class="btn" data-upload>上传</button>' +
      '<h3>已上传的文件</h3>' +
      '<table class="table"><tr><th>文件名</th><th>链接</th><th>操作</th></tr>' +
      (r.data.length ? r.data.map((o) => '<tr><td>' + esc(o.name) + '</td><td><a href="' + esc(supabase.storage.from(bucket).getPublicUrl(o.name).data.publicUrl) + '" target="_blank" rel="noopener noreferrer">打开图片</a></td><td><button class="btn danger" data-del="' + esc(o.name) + '">删除</button></td></tr>').join('') : '<tr><td class="muted" colspan="3">这个位置还没有文件。</td></tr>') +
      '</table></section>';
    out.querySelector('[data-bucket]').addEventListener('change', (e) => { bucket = e.target.value; draw(); });
    out.querySelector('[data-upload]').addEventListener('click', async () => {
      const f = out.querySelector('[data-file]').files[0];
      if (!f) return toast('先选择一张图片', 'err');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast('只支持 jpg / png / webp 格式', 'err');
      if (f.size > LIMIT[bucket]) return toast('图片太大了，请压缩到 ' + (LIMIT[bucket] / 1048576) + 'MB 以内', 'err');
      const path = Date.now() + '-' + f.name.replace(/[^\w.\-]/g, '_');
      const { error } = await supabase.storage.from(bucket).upload(path, f, { contentType: f.type });
      toast(error ? '上传失败：' + error.message : '已上传，点表格里的「打开图片」可以复制图片链接', error ? 'err' : 'ok');
      if (!error) draw();
    });
    out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('删除图片「' + b.dataset.del + '」？删掉后，正在使用这张图的地方会显示不出来，且不可恢复。'))) return;
      const { error } = await supabase.storage.from(bucket).remove([b.dataset.del]);
      toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
      if (!error) draw();
    }));
  };
  await draw();
}
