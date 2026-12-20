import { makeCrudView } from './crud-view.js';
import { EXPERIENCE_KIND, pairs } from '../labels.js';
export const renderExperiences = makeCrudView({
  title: '经历', item: '经历', table: 'experiences', order: 'sort',
  intro: '这里的经历显示在网站「关于我」页的经历时间线里。保存后刷新网站即可看到。',
  columns: [['title', '经历'], ['start_date', '开始日期'], ['sort', '排序']],
  fields: [
    { name: 'title', label: '标题', required: true, placeholder: '例如：入学 · 物联网工程' },
    { name: 'kind', label: '类型', type: 'select', options: pairs(EXPERIENCE_KIND), default: 'education', hint: '只用来帮你自己归类，网站上不显示。' },
    { name: 'start_date', label: '开始日期', type: 'date', hint: '显示在时间线上。只记得月份的话，选那个月的 1 号即可。' },
    { name: 'end_date', label: '结束日期', type: 'date', hint: '可选，网站上暂不显示。' },
    { name: 'description', label: '详细说明', type: 'textarea', hint: '显示在时间线标题下面，一两句话即可。' },
    { name: 'sort', label: '排序', type: 'number', default: 0, hint: '数字越小越靠前。' },
  ],
});
