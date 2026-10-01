import DOMPurify from 'isomorphic-dompurify';

export function sanitizeChapterContent(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p','br','strong','em','u','s','blockquote','h1','h2','h3',
                   'ul','ol','li','a','span','div','img','hr'],
    ALLOWED_ATTR: ['id','class','href','src','alt','target','rel'],
    FORBID_ATTR: ['onerror','onload','onclick','onmouseover','style'],
    ALLOW_DATA_ATTR: false,
    FORCE_BODY: true,
  });
}
