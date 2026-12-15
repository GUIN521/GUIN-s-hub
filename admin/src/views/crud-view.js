// Generic admin CRUD view factory: list + create/edit form + confirm-delete + toast/loading.
import { supabase } from '../../../src/js/supabase.js';
import { esc, toast, confirmDialog, loading, fail } from '../crud.js';
export function makeCrudView(cfg) {
  return async (out) => {
    let editing = null;
    let rows = [];
    const load = async () => { const r = await supabase.from(cfg.table).select('*').order(cfg.order || 'sort', { ascending: true }); if (r.error) throw r.error; rows = r.data; };
    const input = (f, val) => {
      const v = val ?? '';
      if (f.type === 'textarea') return '<textarea name="' + f.name + '" rows="3">' + esc(v) + '</textarea>';
      if (f.type === 'select') return '<select name="' + f.name + '">' + f.options.map((o) => '<option value="' + o + '"' + (v === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
      if (f.type === 'checkbox') return '<input type="checkbox" name="' + f.name + '"' + (v ? ' checked' : '') + ' style="width:auto">';
      return '<input name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' + (f.required ? ' required' : '') + '>';
    };
    const draw = () => {
      const cur = editing ? rows.find((r) => r.id === editing) : null;
      out.innerHTML = '<section class="panel"><h2>' + cfg.title + '</h2>' +
        '<table class="table"><tr>' + cfg.columns.map((c) => '<th>' + c + '</th>').join('') + '<th>操作</th></tr>' +
        rows.map((r) => '<tr>' + cfg.columns.map((c) => '<td>' + esc(Array.isArray(r[c]) ? r[c].join(', ') : typeof r[c] === 'boolean' ? (r[c] ? '是' : '否') : (r[c] ?? '')) + '</td>').join('') + '<td><button class="btn" data-edit="' + r.id + '">编辑</button> <button class="btn danger" data-del="' + r.id + '">删除</button></td></tr>').join('') +
        '</table><h3>' + (cur ? '编辑' : '新建') + '</h3><form data-crud>' +
        cfg.fields.map((f) => '<label class="field"><span>' + f.label + '</span>' + input(f, cur ? cur[f.name] : f.default) + '</label>').join('') +
        '<button class="btn" type="submit">' + (cur ? '保存修改' : '创建') + '</button> ' + (cur ? '<button class="btn" type="button" data-cancel>取消编辑</button>' : '') +
        '</form></section>';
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
        toast(error ? '失败：' + error.message : '已保存', error ? 'err' : 'ok');
        if (!error) { editing = null; await load(); draw(); }
      });
      out.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { editing = b.dataset.edit; draw(); }));
      out.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await confirmDialog('删除后不可恢复，确认删除该条「' + cfg.title + '」？'))) return;
        const { error } = await supabase.from(cfg.table).delete().eq('id', b.dataset.del);
        toast(error ? '删除失败：' + error.message : '已删除', error ? 'err' : 'ok');
        if (!error) { await load(); draw(); }
      }));
      const cancel = out.querySelector('[data-cancel]');
      if (cancel) cancel.addEventListener('click', () => { editing = null; draw(); });
    };
    loading(out);
    try { await load(); draw(); } catch (e) { fail(out, e); }
  };
}