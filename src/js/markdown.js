// Shared Markdown pipeline: marked + highlight.js + DOMPurify (instance injected).
// Used by browser (editor preview / article) and by node SSG (P6) with a jsdom-backed purify.
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js/lib/common';

const hookedPurify = new WeakSet();

function ensureSanitizeHook(purify) {
  if (!purify || typeof purify.addHook !== 'function' || hookedPurify.has(purify)) return;
  hookedPurify.add(purify);
  purify.addHook('afterSanitizeAttributes', (node) => {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === 'A') {
      const target = node.getAttribute('target');
      if (target !== null) {
        if (target === '_blank') {
          node.setAttribute('rel', 'noopener noreferrer');
        } else {
          node.removeAttribute('target');
        }
      }
    }
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src') || '';
      if (/^\s*data:/i.test(src)) node.removeAttribute('src');
    }
    // Prevent DOM clobbering while keeping heading IDs generated for TOC links.
    if (!/^H[1-6]$/.test(node.tagName)) {
      if (node.hasAttribute('id')) node.removeAttribute('id');
      if (node.hasAttribute('name')) node.removeAttribute('name');
    }
  });
}

export function slug(text) {
  return String(text).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
}
export function countWords(md) {
  const plain = md.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*`|\-[\]()!]/g, ' ');
  const m = plain.match(/[\u4e00-\u9fa5]|[A-Za-z0-9_]+/g);
  return m ? m.length : 0;
}
export function createRenderer(purify) {
  ensureSanitizeHook(purify);
  let curToc = [];
  let seenIds = new Map();

  const marked = new Marked(
    markedHighlight((code, lang) => {
      if (lang && hljs.getLanguage(lang)) return hljs.highlight(code, { language: lang }).value;
      return hljs.highlightAuto(code).value;
    }),
  );
  marked.use({ gfm: true, breaks: false });
  marked.use({
    renderer: {
      heading(token) {
        const depth = token.depth ?? 2;
        const rawText = String(token.text ?? '');
        const baseId = slug(rawText) || 'section';
        const count = seenIds.get(baseId) || 0;
        seenIds.set(baseId, count + 1);
        const id = count === 0 ? baseId : baseId + '-' + (count + 1);
        const htmlText = token.tokens ? this.parser.parseInline(token.tokens) : rawText;
        if (depth === 2 || depth === 3) {
          curToc.push({ depth, text: rawText, id });
        }
        return '<h' + depth + ' id="' + id + '">' + htmlText + '</h' + depth + '>';
      },
    },
  });
  return (md) => {
    const src = String(md ?? '');
    curToc = [];
    seenIds = new Map();
    const html = purify.sanitize(marked.parse(src), {
      ADD_ATTR: ['target'],
      FORBID_ATTR: ['style'],
    });
    const toc = curToc;
    const words = countWords(src);
    return { html, toc, words, minutes: Math.max(1, Math.ceil(words / 400)) };
  };
}