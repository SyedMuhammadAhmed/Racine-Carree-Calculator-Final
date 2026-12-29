import { readFile } from 'node:fs/promises';
import { parse } from 'parse5';
import assert from 'node:assert/strict';

const locales = ['ar','bg','bn','de','es','hi','id','it','ja','ko','ms','pl','pt','ru','sv','tr'];
const tools = ['', 'racine-cubique-calculator', 'nth-root-calculator', 'square-root-chart', 'perfect-square-calculator', 'perfect-cube-calculator'];
const staticPages = ['about-us','contact-us','privacy','terms','disclaimer','sitemap'];
const base = 'https://www.racinecarreecalculatorr.com';
const path = (...parts) => '/' + parts.filter(Boolean).join('/') + (parts.some(Boolean) ? '/' : '');
function elements(source) {
  const result = [];
  function walk(node) {
    if (node.tagName) result.push({ tag: node.tagName, ...Object.fromEntries(node.attrs.map(a => [a.name, a.value])) });
    for (const child of node.childNodes || []) walk(child);
  }
  walk(parse(source));
  return result;
}
const expected = [...tools.map(t => path(t)), ...tools.map(t => path('fr', t)), ...staticPages.map(t => path(t))];
const sitemap = await readFile('dist/sitemap-0.xml', 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
assert.deepEqual(urls.sort(), expected.map(p => base + p).sort());
for (const p of [...expected, ...locales.flatMap(l => tools.map(t => path(l, t)))]) {
  const tags = elements(await readFile('dist' + p + 'index.html', 'utf8'));
  const noindex = locales.includes(p.split('/')[1]);
  for (const name of ['robots', 'googlebot']) {
    assert.equal(tags.find(t => t.tag === 'meta' && t.name === name)?.content, noindex ? 'noindex, follow' : 'index, follow', p);
  }
  const alternates = tags.filter(t => t.tag === 'link' && t.rel === 'alternate' && t.hreflang);
  if (noindex) assert.equal(alternates.length, 0, p);
  else {
    assert.ok(alternates.every(t => ['en','fr','x-default'].includes(t.hreflang)), p);
    assert.ok(alternates.some(t => t.hreflang === 'x-default' && !t.href.startsWith(base + '/fr/')), p);
    const og = tags.filter(t => t.tag === 'meta' && t.property === 'og:locale:alternate').map(t => t.content);
    assert.deepEqual(og, [p.startsWith('/fr/') ? 'en_US' : 'fr_FR'], p);
  }
}
assert.equal(Math.sqrt(300).toFixed(3), '17.321');
assert.equal(Math.sqrt(700).toFixed(3), '26.458');
console.log('Passed 18 indexable pages, 96 noindex pages, sitemap and locale checks.');
