import { makeCrudView } from './crud-view.js';
export const renderProjects = makeCrudView({
  title: '项目管理', table: 'projects', order: 'sort',
  columns: ['title', 'slug', 'status', 'sort'],
  fields: [
    { name: 'title', label: '标题', required: true },
    { name: 'slug', label: 'slug（唯一）', required: true },
    { name: 'summary', label: '一句话亮点', type: 'textarea' },
    { name: 'cover_url', label: '封面 URL' },
    { name: 'tech_tags', label: '技术栈（逗号分隔）', type: 'tags' },
    { name: 'demo_url', label: '在线预览 URL' },
    { name: 'source_url', label: '源码 URL' },
    { name: 'status', label: '状态', type: 'select', options: ['draft', 'published', 'unpublished'], default: 'draft' },
    { name: 'is_featured', label: '精选', type: 'checkbox' },
    { name: 'sort', label: '排序', type: 'number', default: 0 },
  ],
});