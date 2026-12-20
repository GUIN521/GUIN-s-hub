import { makeCrudView } from './crud-view.js';
const cats = makeCrudView({
  title: '分类', item: '分类', table: 'categories', order: 'sort',
  intro: '博客文章的分类，一篇文章只能属于一个分类。网站会为每个分类生成一个分类页。',
  columns: [['name', '分类名'], ['slug', '网址别名'], ['sort', '排序']],
  fields: [
    { name: 'name', label: '分类名', required: true, placeholder: '例如：安全 · CTF', hint: '显示在网站上的名字。' },
    { name: 'slug', label: '网址别名', required: true, placeholder: 'security', hint: '只用英文、数字和连字符，会成为分类页网址的一部分。' },
    { name: 'sort', label: '排序', type: 'number', default: 0, hint: '数字越小越靠前。' },
  ],
});
const tags = makeCrudView({
  title: '标签', item: '标签', table: 'tags', order: 'name',
  intro: '博客文章的标签，一篇文章可以有多个标签。网站会为每个标签生成一个标签页。',
  columns: [['name', '标签名'], ['slug', '网址别名']],
  fields: [
    { name: 'name', label: '标签名', required: true, placeholder: '例如：Python', hint: '显示在网站上的名字。' },
    { name: 'slug', label: '网址别名', required: true, placeholder: 'python', hint: '只用英文、数字和连字符，会成为标签页网址的一部分。' },
  ],
});
export async function renderTaxonomy(out) {
  out.innerHTML = '<div data-cats></div><div data-tags></div>';
  await cats(out.querySelector('[data-cats]'));
  await tags(out.querySelector('[data-tags]'));
}
