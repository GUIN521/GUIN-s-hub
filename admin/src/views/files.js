import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';
const BUCKETS = ['covers', 'avatars', 'post-images'];
const LIMIT = { covers: 2097152, avatars: 1048576, 'post-images': 2097152 };
export async function renderFiles(out) {
  let bucket = 'post-images';
  const draw = async () => {
    loading(out);
    const r = await supabase.storage.from(bucket).list('', { limit: 100 });
    if (r.error) return fail(out, r.error);
    out.innerHTML = '<section class="panel"><h2>图片与文件</h2>' +
      '<label class="field"><span>Bucket</span><select data-bucket>' + BUCKETS.map((b) => '<option' + (b === bucket ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>上传（jpg/png/webp，≤' + (LIMIT[bucket] / 1048576) + 'MB）</span><input type="file" data-file accept="image/jpeg,image/png,image/webp"></label>' +
      '<button class="btn" data-upload>上传</button>' +
      '<table class="table"><tr><th>文件</th><th>公开 URL</th><th>操作</th></tr>' +
      r.data.map((o) => '<tr><td>' + esc(o.name) + '</td><td><a href="' + esc(supabase.storage.from(bucket).getPublicUrl(o.name).data.publicUrl) + '" target="_blank" rel="noopener noreferrer">链接</a></td><td><button class="btn danger" data-del="' + esc(o.name) + '">删除</button></td></tr>').join('') +
      '</table></section>';
    out.querySelector('[data-bucket]').addEventListener('change', (e) => { bucket = e.target.value; draw(); });
    out.querySelector('[data-upload]').addEventListener('click', async () => {
      const f = out.querySelector('[data-file]').files[0];
      if (!f) return toast('先选择文件', 'err');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return toast('仅允许 jpg/png/webp', 'err');
      if (f.size > LIMIT[bucket]) return toast('超出大小限制', 'err');
      const path = Date.now() + '-' + f.name.replace(/[^\w.\-]/g, '_');
      const { error } = await supabase.storage.from(bucket).upload(path, f, { contentType: f.type });
      toast(error ? '上传失败：' + error.message : '已上传', error ? 'err' : 'ok');
      if (!error) draw();
    });
    out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('删除文件「' + b.dataset.del + '」？不可恢复。'))) return;
      const { error } = await supabase.storage.from(bucket).remove([b.dataset.del]);
      toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
      if (!error) draw();
    }));
  };
  await draw();
}