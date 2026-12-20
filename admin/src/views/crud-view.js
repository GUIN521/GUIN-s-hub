// Generic admin CRUD view factory: intro + table + create/edit form with hints + confirm-delete + toast/loading.
// cfg.columns: [[key, label, optionalFormatter]]; cfg.fields: [{ name, label, hint, placeholder, type, options, default, required }].
import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';
export function makeCrudView(cfg) {
  return async (out) => {
    let editing = null;
    let rows = [];
    const load = async () => { const r = await supabase.from(cfg.table).select('*').order(cfg.order || 'sort', { ascending: true }); if (r.error) throw r.error; rows = r.data; };
    const input = (f, val) => {
      const v = val ?? '';
      const ph = f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '';
      if (f.type === 'textarea') return '<textarea class="plain" name="' + f.name + '" rows="3"' + ph + '>' + esc(v) + '</textarea>';
      if (f.type === 'select') return '<select name="' + f.name + '">' + (f.options || []).map((o) => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(ov) + '"' + (String(v) === String(ov) ? ' selected' : '') + '>' + esc(ol) + '</option>'; }).join('') + '</select>';
      if (f.type === 'checkbox') return '<input type="checkbox" name="' + f.name + '"' + (v ? ' checked' : '') + ' style="width:auto">';
      return '<input name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' + (f.required ? ' required' : '') + ph + '>';
    };
    const field = (f, cur) => '<label class="field"><span>' + f.label + (f.required ? ' <b class="req">必填</b>' : '') + '</span>' + input(f, cur ? cur[f.name] : f.default) + (f.hint ? '<small class="hint">' + f.hint + '</small>' : '') + '</label>';
    const cell = (c, r) => { const v = r[c[0]]; return esc(c[2] ? c[2](v, r) : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? '是' : '否') : (v ?? '')); };
    const draw = () => {
      const cur = editing ? rows.find((r) => r.id === editing) : null;
      out.innerHTML = '<section class="panel"><h2>' + cfg.title + '</h2>' + (cfg.intro ? '<p class="muted intro">' + cfg.intro + '</p>' : '') +
        '<table class="table"><tr>' + cfg.columns.map((c) => '<th>' + c[1] + '</th>').join('') + '<th>操作</th></tr>' +
        (rows.length ? rows.map((r) => '<tr>' + cfg.columns.map((c) => '<td>' + cell(c, r) + '</td>').join('') + '<td><button class="btn" data-edit="' + r.id + '">编辑</button> <button class="btn danger" data-del="' + r.id + '">删除</button></td></tr>').join('') : '<tr><td class="muted" colspan="' + (cfg.columns.length + 1) + '">还没有内容，在下面新建第一条。</td></tr>') +
        '</table><h3>' + (cur ? '编辑' : '新建') + '</h3><form data-crud class="form-grid">' +
        cfg.fields.map((f) => field(f, cur)).join('') +
        '<div class="form-actions"><button class="btn" type="submit">' + (cur ? '保存修改' : '创建') + '</button> ' + (cur ? '<button class="btn" type="button" data-cancel>取消编辑</button>' : '') + '</div></form></section>';
      out.querySelector('[data-crud]').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {};
        for (const f of cfg.fields) {
          if (f.type === 'checkbox') payload[f.name] = fd.has(f.name);
          else if (f.type === 'number') payload[f.name] = Number(fd.get(f.name) || 0);
          else if (f.type === 'tags') payload[f.name] = String(fd.get(f.name) || '').split(',').map((s) => s.trim()).filter(Boolean);
          else if (f.type === 'date') payload[f.name] = fd.get(f.name) || null;
          else payload[f.name] = fd.get(f.name);
        }
        const q = editing ? supabase.from(cfg.table).update(payload).eq('id', editing) : supabase.from(cfg.table).insert(payload);
        const { error } = await q;
        toast(error ? '保存失败：' + error.message : editing ? '修改已保存' : '已创建', error ? 'err' : 'ok');
        if (!error) { editing = null; await load(); draw(); }
      });
      out.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { editing = b.dataset.edit; draw(); }));
      out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await confirmDialog('删除后不可恢复，确认删除这条' + cfg.item + '吗？'))) return;
        const { error } = await supabase.from(cfg.table).delete().eq('id', b.dataset.del);
        toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
        if (!error) { if (editing === b.dataset.del) editing = null; await load(); draw(); }
      }));
      const cancel = out.querySelector('[data-cancel]');
      if (cancel) cancel.addEventListener('click', () => { editing = null; draw(); });
    };
    loading(out);
    try { await load(); draw(); } catch (e) { fail(out, e); }
  };
}
