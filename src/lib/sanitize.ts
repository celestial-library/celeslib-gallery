const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "strike", "blockquote",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "a", "span", "div", "img", "hr"
]);

const DANGEROUS_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "svg", "math", "base", "meta", "link", "form", "applet",
  "details", "video", "audio", "track", "source", "portal", "template", "noscript"
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "title", "target", "rel", "class", "id"]),
  img: new Set(["src", "alt", "title", "width", "height", "class", "id"]),
  "*": new Set(["class", "id"])
};

function decodeEntities(str: string): string {
  return str
    .replace(/&#[xX]([0-9a-fA-F]+);?/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#([0-9]+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

function isSafeUrl(url: string): boolean {
  if (!url) return false;
  const decoded = decodeEntities(url)
    .replace(/[\u0000-\u001F\u007F-\u009F\s]/g, "");
  
  if ((decoded.startsWith("/") && !decoded.startsWith("//")) || decoded.startsWith("#")) {
    return true;
  }

  const colonIdx = decoded.indexOf(":");
  if (colonIdx === -1) {
    return !decoded.startsWith("//");
  }

  const scheme = decoded.slice(0, colonIdx).toLowerCase();
  return scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel";
}

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Sanitizer aman untuk Cloudflare Workers dan Node.js runtime (zero-dependency).
 * Menggunakan allowlist tag dan atribut aman, serta validasi skema URL yang ketat.
 */
export function sanitizeChapterContent(html: string): string {
  if (!html) return '';

  // 1. Hapus tag berbahaya secara rekursif agar tidak bisa di-bypass dengan tag bersarang
  let text = html;
  let prevText = '';
  while (text !== prevText) {
    prevText = text;
    for (const tag of DANGEROUS_TAGS) {
      const blockRegex = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi');
      text = text.replace(blockRegex, '');
      const singleRegex = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
      text = text.replace(singleRegex, '');
    }
  }

  // 2. Tokenisasi tag HTML yang tersisa dengan allowlist ketat
  const tagRegex = /<(\/)?([a-zA-Z0-9]+)([\s\S]*?)>/g;

  return text.replace(tagRegex, (_fullMatch, isClosing, rawTagName, rawAttrs) => {
    const tagName = rawTagName.toLowerCase();

    if (DANGEROUS_TAGS.has(tagName) || !ALLOWED_TAGS.has(tagName)) {
      return '';
    }

    if (isClosing) {
      return `</${tagName}>`;
    }

    const attrRegex = /(?:[\s/]+)([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`|([^\s>]+)))?/g;
    const allowedTagAttrs = ALLOWED_ATTRS[tagName] || new Set();
    const globalAttrs = ALLOWED_ATTRS['*'];

    const cleanAttrs: string[] = [];
    let match: RegExpExecArray | null;
    let hasBlankTarget = false;
    let hasRel = false;

    while ((match = attrRegex.exec(rawAttrs)) !== null) {
      const attrName = match[1].toLowerCase();
      const attrVal = match[2] ?? match[3] ?? match[4] ?? match[5] ?? '';

      if (attrName.startsWith('on')) continue;
      if (!allowedTagAttrs.has(attrName) && !globalAttrs.has(attrName)) continue;

      if (attrName === 'href' || attrName === 'src') {
        if (!isSafeUrl(attrVal)) continue;
      }

      if (tagName === 'a' && attrName === 'target' && attrVal === '_blank') hasBlankTarget = true;
      if (tagName === 'a' && attrName === 'rel') hasRel = true;

      cleanAttrs.push(`${attrName}="${escapeAttr(decodeEntities(attrVal))}"`);
    }

    if (hasBlankTarget && !hasRel) {
      cleanAttrs.push('rel="noopener noreferrer"');
    }

    const attrStr = cleanAttrs.length > 0 ? ' ' + cleanAttrs.join(' ') : '';
    return `<${tagName}${attrStr}>`;
  });
}

export function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
