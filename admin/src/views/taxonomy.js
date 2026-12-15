import { makeCrudView } from './crud-view.js';
const cats = makeCrudView({ title: '分类管理', table: 'categories', order: 'sort', columns: ['name', 'slug', 'sort'], fields: [{ name: 'name', label: '名称', required: true }, { name: 'slug', label: 'slug', required: true }, { name: 'sort', label: '排序', type: 'number', default: 0 }] });
const tags = makeCrudView({ title: '标签管理', table: 'tags', order: 'name', columns: ['name', 'slug'], fields: [{ name: 'name', label: '名称', required: true }, { name: 'slug', label: 'slug', required: true }] });
export async function renderTaxonomy(out) {
  out.innerHTML = '<div data-cats></div><div data-tags></div>';
  await cats(out.querySelector('[data-cats]'));
  await tags(out.querySelector('[data-tags]'));
}