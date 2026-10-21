/**
 * Sanitizer aman untuk Cloudflare Workers runtime (zero-dependency).
 * Menghilangkan <script> dan event handler XSS tanpa memerlukan DOM/JSDOM.
 */
export function sanitizeChapterContent(html: string): string {
  if (!html) return '';
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\shref\s*=\s*(['"])\s*javascript:.*?\1/gi, '');
}
