// Shared Markdown pipeline: marked + highlight.js + DOMPurify (instance injected).
// Used by browser (editor preview / article) and by node SSG (P6) with a jsdom-backed purify.
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js/lib/common';

export function slug(text) {
  return String(text).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
}
export function countWords(md) {
  const plain = md.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*`|\-[\]()!]/g, ' ');
  const m = plain.match(/[\u4e00-\u9fa5]|[A-Za-z0-9_]+/g);
  return m ? m.length : 0;
}
export function createRenderer(purify) {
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
        const text = token.tokens ? this.parser.parseInline(token.tokens) : String(token.text ?? '');
        return '<h' + depth + ' id="' + slug(text) + '">' + text + '</h' + depth + '>';
      },
    },
  });
  return (md) => {
    const html = purify.sanitize(marked.parse(md), { ADD_ATTR: ['target'] });
    const toc = [];
    for (const t of marked.lexer(md)) {
      if (t.type === 'heading' && (t.depth === 2 || t.depth === 3)) toc.push({ depth: t.depth, text: t.text, id: slug(t.text) });
    }
    const words = countWords(md);
    return { html, toc, words, minutes: Math.max(1, Math.ceil(words / 400)) };
  };
}