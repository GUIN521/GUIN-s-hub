import { makeCrudView } from './crud-view.js';
export const renderSkills = makeCrudView({
  title: '技能管理', table: 'skills', order: 'sort',
  columns: ['name', 'level', 'category', 'sort'],
  fields: [
    { name: 'name', label: '名称', required: true },
    { name: 'level', label: '程度', type: 'select', options: ['learning', 'familiar', 'proficient'], default: 'learning' },
    { name: 'category', label: '分组', default: 'other' },
    { name: 'icon', label: '图标' },
    { name: 'sort', label: '排序', type: 'number', default: 0 },
  ],
});