// P3 dev fixture page: exercises the article template + Markdown pipeline WITHOUT database.
import DOMPurify from 'dompurify';
import md from '../../fixtures/sample-post.md?raw';
import { mountArticle } from './article.js';
mountArticle({
  meta: { title: '夹具示例：Markdown 渲染自检', category: '编程笔记', tags: ['demo', 'markdown'], date: '2026-12-14', fixture: true },
  md,
}, DOMPurify);