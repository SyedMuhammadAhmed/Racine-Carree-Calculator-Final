import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'parse5';

const tools = ['', 'racine-cubique-calculator', 'nth-root-calculator', 'square-root-chart', 'perfect-square-calculator', 'perfect-cube-calculator'];
const pages = [...tools.map(s => s ? '/' + s + '/' : '/'), ...tools.map(s => '/fr/' + (s ? s + '/' : '')), ...['about-us', 'contact-us', 'privacy', 'terms', 'disclaimer', 'sitemap'].map(s => '/' + s + '/')];
const cache = new Map();
function nodes(node) {
  return [node, ...(node.childNodes || []).flatMap(nodes)];
}
function attr(node, name) { return node.attrs?.find(a => a.name === name)?.value; }
async function load(path) {
  if (!cache.has(path)) {
    const html = await readFile(join('dist', path, 'index.html'), 'utf8');
    const all = nodes(parse(html));
    cache.set(path, { all, ids: new Set(all.map(n => attr(n, 'id')).filter(Boolean)), noindex: all.some(n => n.tagName === 'meta' && attr(n, 'name') === 'robots' && /noindex/i.test(attr(n, 'content') || '')) });
  }
  return cache.get(path);
}
let issues = 0;
for (const page of pages) {
  const { all } = await load(page);
  for (const node of all.filter(n => n.tagName === 'a' && attr(n, 'href'))) {
    const href = attr(node, 'href');
    const url = new URL(href, 'https://www.racinecarreecalculatorr.com' + page);
    if (url.origin !== 'https://www.racinecarreecalculatorr.com') continue;
    const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
    if (/\.(png|svg|webp|jpg|xml|txt)$/i.test(url.pathname)) continue;
    try {
      const target = await load(path);
      if (target.noindex && !node.attrs?.some(a => a.name === 'data-locale')) {
        console.log('NOINDEX', page, href);
        issues++;
      }
      if (url.hash && !target.ids.has(decodeURIComponent(url.hash.slice(1)))) {
        console.log('MISSING ANCHOR', page, href);
        issues++;
      }
    } catch {
      console.log('MISSING PAGE', page, href);
      issues++;
    }
  }
}
console.log(`Checked ${pages.length} pages, ${issues} issues`);
process.exitCode = issues ? 1 : 0;
