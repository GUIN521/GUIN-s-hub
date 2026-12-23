import { makeCrudView } from './crud-view.js';
// avatar_url is shown as the round avatar on the public links page; empty values fall back to the name's first character.
export const renderFriends = makeCrudView({
  title: '友链', item: '友链', table: 'friends', order: 'sort',
  intro: '这里的友链显示在网站的「友链」页。保存后刷新网站即可看到。',
  columns: [['name', '站名'], ['url', '网址'], ['is_visible', '显示在网站上'], ['sort', '排序']],
  fields: [
    { name: 'name', label: '站名', required: true, placeholder: '对方网站的名字' },
    { name: 'url', label: '网址', required: true, placeholder: 'https://…', hint: '带 https:// 的完整网址。' },
    { name: 'avatar_url', label: '头像地址', placeholder: 'https://…', hint: '显示在友链卡片左侧的圆形头像。不填则显示站名的第一个字；可以先在「图片与文件」上传头像，再粘贴链接。' },
    { name: 'description', label: '一句话简介', type: 'textarea', hint: '显示在友链卡片上。' },
    { name: 'is_visible', label: '显示在网站上', type: 'checkbox', default: true, hint: '不勾选时，这条友链不会出现在友链页。' },
    { name: 'sort', label: '排序', type: 'number', default: 0, hint: '数字越小越靠前。' },
  ],
});
