import { makeCrudView } from './crud-view.js';
import { POST_STATUS, pairs } from '../labels.js';
// cover_url and is_featured exist in the table but the public page does not use them, so they are not in the form.
export const renderProjects = makeCrudView({
  title: '项目', item: '项目', table: 'projects', order: 'sort',
  intro: '这里的项目显示在网站的「项目」页。保存后刷新网站即可看到。',
  columns: [['title', '项目名称'], ['status', '状态', (v) => POST_STATUS[v] || v], ['sort', '排序']],
  fields: [
    { name: 'title', label: '项目名称', required: true, placeholder: '例如：个人网站' },
    { name: 'slug', label: '网址别名', required: true, placeholder: 'personal-site', hint: '项目内部的唯一编号，不会显示在网站上。只用英文、数字和连字符，每个项目都不能重复。' },
    { name: 'summary', label: '一句话介绍', type: 'textarea', hint: '显示在项目卡片上，说明这个项目是做什么的。' },
    { name: 'tech_tags', label: '用到的技术', type: 'tags', placeholder: 'Vite, Supabase', hint: '用英文逗号分隔，每一项会显示成一个小标签。项目页顶部的筛选按钮也是按这里的内容生成的。' },
    { name: 'demo_url', label: '在线体验地址', placeholder: 'https://…', hint: '可选。项目能在线打开的网址，填了卡片上会出现「在线预览」按钮。' },
    { name: 'source_url', label: '源码地址', placeholder: 'https://…', hint: '可选。例如 GitHub 仓库地址，填了卡片上会出现「源码」按钮。' },
    { name: 'status', label: '状态', type: 'select', options: pairs(POST_STATUS), default: 'draft', hint: '只有「已发布」的项目才会显示在网站上。' },
    { name: 'sort', label: '排序', type: 'number', default: 0, hint: '数字越小越靠前。' },
  ],
});
