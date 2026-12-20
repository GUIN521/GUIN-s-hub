import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, loading, fail } from '../crud.js';
import { fld } from '../labels.js';
// location / coords / socials also exist in the table but the site never displays them, so they are not edited here.
const FIELDS = [
  { name: 'display_name', label: '站名', required: true, hint: '显示在首页的大标题。' },
  { name: 'slogan', label: '标语', hint: '显示在首页站名下面的一句话。' },
  { name: 'avatar_url', label: '头像图片地址', placeholder: '留空使用默认头像', hint: '留空就用网站自带的头像。想换头像时，先到「图片与文件」页上传，再把得到的链接填在这里。' },
];
export async function renderProfile(out) {
  loading(out);
  const { data, error } = await supabase.from('profiles').select('*').limit(1);
  if (error) return fail(out, error);
  const p = data[0] || {};
  out.innerHTML = '<section class="panel"><h2>个人资料</h2><p class="muted intro">首页的名片和「关于我」页顶部的自我介绍。保存后刷新网站即可看到。</p><form data-profile class="form-grid">' +
    FIELDS.map((f) => fld(f.label, '<input name="' + f.name + '" value="' + esc(p[f.name] ?? '') + '"' + (f.required ? ' required' : '') + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>', f.hint)).join('') +
    fld('自我介绍', '<textarea name="bio_md" rows="8" placeholder="介绍一下自己……">' + esc(p.bio_md ?? '') + '</textarea>', '显示在「关于我」页最上方。支持 Markdown 写法：空一行就是分段，**文字** 会变粗，# 加空格开头是标题。', true) +
    '<div class="form-actions"><button class="btn" type="submit">保存</button></div></form></section>';
  out.querySelector('[data-profile]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const q = p.id ? supabase.from('profiles').update(fd).eq('id', p.id) : supabase.from('profiles').insert(fd);
    const { error: upErr } = await q;
    toast(upErr ? '保存失败：' + upErr.message : '资料已保存，刷新网站即可看到', upErr ? 'err' : 'ok');
    if (!upErr) renderProfile(out);
  });
}
