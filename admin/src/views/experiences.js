import { makeCrudView } from './crud-view.js';
export const renderExperiences = makeCrudView({
  title: '经历管理', table: 'experiences', order: 'sort',
  columns: ['title', 'kind', 'start_date', 'sort'],
  fields: [
    { name: 'title', label: '标题', required: true },
    { name: 'kind', label: '类型', type: 'select', options: ['education', 'club', 'competition', 'self'], default: 'education' },
    { name: 'start_date', label: '开始日期', type: 'date' },
    { name: 'end_date', label: '结束日期', type: 'date' },
    { name: 'description', label: '描述', type: 'textarea' },
    { name: 'sort', label: '排序', type: 'number', default: 0 },
  ],
});