import site from '../config/site.json';
import { getPageAlternateLinks } from '../utils/seo';

export const prerender = true;

const toolPaths = [
  '/',
  '/racine-cubique-calculator/',
  '/nth-root-calculator/',
  '/square-root-chart/',
  '/perfect-square-calculator/',
  '/perfect-cube-calculator/',
];
const informationPaths = [
  '/about-us/',
  '/contact-us/',
  '/privacy/',
  '/terms/',
  '/disclaimer/',
  '/sitemap/',
];

function xmlEscape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export async function GET() {
  const base = site.siteUrl.replace(/\/+$/, '');
  const entries: string[] = [];
  for (const path of toolPaths) {
    const alternates = getPageAlternateLinks(path);
    const links = alternates.map(link =>
      `<xhtml:link rel="alternate" hreflang="${link.hreflang}" href="${xmlEscape(link.href)}"/>`
    ).join('');
    for (const alternate of alternates.filter(link => link.hreflang !== 'x-default')) {
      entries.push(`<url><loc>${xmlEscape(alternate.href)}</loc>${links}</url>`);
    }
  }
  for (const path of informationPaths) {
    const url = xmlEscape(base + path);
    entries.push(`<url><loc>${url}</loc><xhtml:link rel="alternate" hreflang="en" href="${url}"/><xhtml:link rel="alternate" hreflang="x-default" href="${url}"/></url>`);
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.sort().join('\n')}
</urlset>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
