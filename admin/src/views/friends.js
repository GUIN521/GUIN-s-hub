import { makeCrudView } from './crud-view.js';
export const renderFriends = makeCrudView({
  title: '友链管理', table: 'friends', order: 'sort',
  columns: ['name', 'url', 'is_visible', 'sort'],
  fields: [
    { name: 'name', label: '站名', required: true },
    { name: 'url', label: '网址', required: true },
    { name: 'avatar_url', label: '头像 URL' },
    { name: 'description', label: '简介', type: 'textarea' },
    { name: 'is_visible', label: '显示', type: 'checkbox', default: true },
    { name: 'sort', label: '排序', type: 'number', default: 0 },
  ],
});