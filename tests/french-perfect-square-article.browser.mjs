import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const root = resolve('dist');
const screenshots = resolve('artifacts/french-perfect-square-preview');
await mkdir(screenshots, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    let file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + '\\') && !file.startsWith(root + '/') && file !== root) throw Error('path');
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true, args: ['--no-sandbox'] });

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/fr/perfect-square-calculator/`, { waitUntil: 'networkidle0' });
  const metadata = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(link => link.hreflang).sort(),
    lang: document.documentElement.lang,
    h1: [...document.querySelectorAll('h1')].map(item => item.textContent.trim()),
  }));
  assert.equal(metadata.title, 'Carré parfait : vérifiez votre nombre en ligne');
  assert.equal(metadata.description, 'Vérifiez si un nombre entier est un carré parfait. Découvrez sa racine carrée ou les carrés les plus proches, avec des exemples. Gratuit.');
  assert.equal(metadata.canonical, 'https://www.racinecarreecalculatorr.com/fr/perfect-square-calculator/');
  assert.deepEqual(metadata.alternates, ['en', 'fr', 'x-default']);
  assert.equal(metadata.lang, 'fr');
  assert.deepEqual(metadata.h1, ['Vérificateur de carré parfait']);

  const article = await page.evaluate(() => ({
    faqs: [...document.querySelectorAll('#section-edge-cases details')].map(item => ({ question: item.querySelector('summary').textContent.trim(), answer: item.querySelector('p').textContent.trim() })),
    schema: JSON.parse([...document.querySelectorAll('script[type="application/ld+json"]')].find(el => el.textContent.includes('FAQPage'))?.textContent || '{}'),
    rows: [...document.querySelectorAll('#perfectSquareListTableFr tbody tr')].map(row => [...row.cells].map(cell => cell.textContent.trim())),
    author: document.querySelector('.article-author')?.textContent.trim(),
    authorHref: document.querySelector('.article-author a')?.getAttribute('href'),
    h2: [...document.querySelectorAll('.perfect-square-article h2')].map(item => item.textContent.trim()),
  }));
  assert.deepEqual(article.schema.mainEntity.map(item => ({ question: item.name, answer: item.acceptedAnswer.text })), article.faqs);
  assert.equal(article.rows.length, 11);
  assert.equal(article.rows.flatMap(row => [row[0], row[2], row[4]].filter(Boolean)).length, 31);
  assert.equal(article.author, 'Par Syed Muhammad Ahmed');
  assert.equal(article.authorHref, '/about-us/');
  assert.ok(article.h2.includes('Les carrés parfaits de 1 à 961'));
  for (const path of ['/fr/', '/fr/square-root-chart/', '/fr/perfect-cube-calculator/', '/about-us/']) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 200, `related route ${path}`);
  }

  const forbiddenEnglish = [/\bPerfect Square Calculator\b/i, /\bCheck Perfect Square\b/i, /\bQuick Test\b/i, /\bNumber to check\b/i, /\bCalculation results\b/i, /\bInput instructions\b/i, /\bMain navigation\b/i, /\bSelect language\b/i, /\bNOT A PERFECT SQUARE\b/i, /\bwhole number\b/i, /\bProof & Verification Steps\b/i, /\bSquare Root Verification\b/i, /\bNegative numbers are not perfect squares\b/i];
  const visibleAndAccessible = await page.evaluate(() => {
    const attrs = [...document.querySelectorAll('[aria-label], [title], [placeholder], img[alt]')].map(el => ['aria-label', 'title', 'placeholder', 'alt'].map(name => el.getAttribute(name)).filter(Boolean).join(' '));
    const text = [...document.querySelectorAll('body *')].filter(el => el.children.length === 0 && !['SCRIPT', 'STYLE'].includes(el.tagName)).map(el => el.textContent.trim());
    return [...text, ...attrs].filter(Boolean).join('\n');
  });
  for (const expression of forbiddenEnglish) assert.equal(expression.test(visibleAndAccessible), false, `English UI string: ${expression}`);

  const calculate = async value => {
    await page.locator('#perfectInput').fill(value);
    await page.locator('#perfectCalcBtn').click();
    await page.waitForFunction(() => document.querySelector('#perfectResult')?.textContent.trim().length > 0);
    return page.evaluate(() => ({
      yes: Boolean(document.querySelector('#perfectResult .calc-verdict-hero--yes')),
      no: Boolean(document.querySelector('#perfectResult .calc-verdict-hero--no')),
      error: Boolean(document.querySelector('#perfectResult .result-error')),
      text: document.querySelector('#perfectResult')?.innerText || '',
    }));
  };
  const expectedSquares = new Set(['0', '25', '1764', '10000000000000000']);
  const results = {};
  for (const value of ['0', '25', '26', '50', '1764', '-16', '0,25', '', 'letters', '10000000000000000', '10000000000000001']) {
    const result = await calculate(value);
    results[value || '(empty)'] = result.error ? 'erreur de saisie' : result.yes ? 'carré parfait' : 'pas un carré parfait';
    for (const expression of forbiddenEnglish) assert.equal(expression.test(result.text), false, `English result text for ${value || '(empty)'}: ${expression}`);
    if (value === '' || value === 'letters') assert.equal(result.error, true, `${value || '(empty)'} should be rejected`);
    else assert.equal(result.yes, expectedSquares.has(value), `${value} exact square classification`);
    assert.equal(result.error, value === '' || value === 'letters');
    if (value === '0,25') assert.match(result.text, /Un carré parfait est un nombre entier/);
    if (value === '-16') assert.match(result.text, /Dans les nombres réels/);
    if (value === '10000000000000000') assert.match(result.text, /√10 000 000 000 000 000 = 100 000 000/);
    if (value === '10000000000000001') assert.match(result.text, /10 000 000 000 000 000 = 100 000 000²/);
  }
  assert.deepEqual(errors, []);

  await calculate('25');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(screenshots, 'desktop.png') });

  const mobile = await browser.newPage();
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  const mobileErrors = [];
  mobile.on('pageerror', error => mobileErrors.push(error.message));
  await mobile.goto(`${base}/fr/perfect-square-calculator/`, { waitUntil: 'networkidle0' });
  const mobileCheck = await mobile.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, h1: document.querySelector('h1')?.textContent.trim() }));
  assert.deepEqual(mobileCheck, { overflow: false, h1: 'Vérificateur de carré parfait' });
  await mobile.screenshot({ path: join(screenshots, 'mobile.png') });
  await mobile.locator('#perfectInput').fill('10000000000000000');
  await mobile.locator('#perfectCalcBtn').click();
  await mobile.waitForFunction(() => document.querySelector('#perfectResult')?.textContent.includes('100 000 000'));
  assert.ok(await mobile.$('#perfectResult .calc-verdict-hero--yes'));
  await mobile.screenshot({ path: join(screenshots, 'mobile-result-large-square.png'), fullPage: true });
  assert.deepEqual(mobileErrors, []);
  console.log(JSON.stringify({ pass: true, metadata, article: 'PASS', faqSchema: 'PASS', frenchUiScan: 'PASS', relatedLinks: 'PASS', results, desktop: 'PASS', mobile: 'PASS', screenshots }, null, 2));
  await mobile.close();
  await page.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
