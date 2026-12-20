import { makeCrudView } from './crud-view.js';
import { SKILL_LEVEL, pairs } from '../labels.js';
export const renderSkills = makeCrudView({
  title: '技能', item: '技能', table: 'skills', order: 'sort',
  intro: '这里的技能显示在网站「关于我」页的技能卡片里。保存后刷新网站即可看到。',
  columns: [['name', '技能'], ['level', '程度', (v) => SKILL_LEVEL[v] || v], ['category', '分组'], ['sort', '排序']],
  fields: [
    { name: 'name', label: '技能名称', required: true, placeholder: '例如：Python' },
    { name: 'level', label: '掌握程度', type: 'select', options: pairs(SKILL_LEVEL), default: 'learning', hint: '显示在技能名字后面。' },
    { name: 'category', label: '分组', default: 'other', placeholder: '例如：语言', hint: '分组相同的技能会放进同一张卡片，卡片标题就是这个分组名。' },
    { name: 'sort', label: '排序', type: 'number', default: 0, hint: '数字越小越靠前。' },
  ],
});
