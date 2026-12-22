'use strict';
/**
 * A readable plain-text version of an HTML email. Sent beside the HTML so that clients and filters that want text
 * (and some watch and notification previews) get a clean message, and spam filters see a normal multipart email.
 */
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&middot;': '·', '&mdash;': '-', '&ndash;': '-',
  '&ldquo;': '"', '&rdquo;': '"', '&lsquo;': "'", '&rsquo;': "'", '&copy;': '(c)', '&hellip;': '...', '&zwnj;': '' };

function htmlToText(html) {
  let t = String(html || '');
  t = t.replace(/<head[\s\S]*?<\/head>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  t = t.replace(/<div[^>]*display:\s*none[^>]*>[\s\S]*?<\/div>/gi, '');            // the hidden preview line
  t = t.replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, label) => {
    const text = label.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const url = href.replace(/&amp;/g, '&');
    if (!text) return '';
    if (!/^https?:|^mailto:|^tel:/i.test(url) || text === url || url === 'mailto:' + text) return text;
    return `${text} (${url.replace(/^mailto:|^tel:/i, '')})`;
  });
  t = t.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h1|h2|h3|div|table)>/gi, '\n\n').replace(/<\/tr>/gi, '\n').replace(/<\/td>/gi, '  ');
  t = t.replace(/<[^>]+>/g, '');
  t = t.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&[a-z]+;|&#39;/gi, m => (m in ENT ? ENT[m] : m));
  t = t.replace(/\n·\n/g, ' · ');
  return t.split('\n').map(l => l.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
module.exports = { htmlToText };
