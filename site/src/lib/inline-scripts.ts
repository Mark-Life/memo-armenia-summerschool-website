import { minifySync } from 'vite';

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const SCRIPT_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript']);

const isJavaScript = (attrs: string) => {
  if (/\bsrc\s*=/i.test(attrs)) return false;
  const type = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
  return SCRIPT_TYPES.has((type?.[1] ?? type?.[2] ?? type?.[3] ?? '').toLowerCase());
};

const minify = (code: string) => {
  const result = minifySync('inline.js', code);
  if (result.errors.length) throw new Error(result.errors.map((error) => error.message).join('\n'));
  return result.code.replace(/<\/script/gi, '<\\/script');
};

export const minifyInlineScripts = (html: string) => html.replace(SCRIPT, (whole, attrs: string, code: string) => {
  if (!isJavaScript(attrs) || !code.trim()) return whole;
  return `<script${attrs}>${minify(code)}</script>`;
});
