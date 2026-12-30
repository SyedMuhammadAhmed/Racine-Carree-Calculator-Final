import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const root = resolve('dist');
const screenshots = resolve('artifacts/perfect-square-preview');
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
  await page.goto(`${base}/perfect-square-calculator/`, { waitUntil: 'networkidle0' });
  const metadata = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(link => link.hreflang).sort(),
    h1: [...document.querySelectorAll('h1')].map(item => item.textContent.trim()),
  }));
  assert.equal(metadata.title, 'Perfect Square Calculator: Is Your Number a Square?');
  assert.equal(metadata.description, 'Check if a whole number is a perfect square. See its square root or the two nearest squares, with simple rules and examples. Free.');
  assert.equal(metadata.canonical, 'https://www.racinecarreecalculatorr.com/perfect-square-calculator/');
  assert.deepEqual(metadata.alternates, ['en', 'fr', 'x-default']);
  assert.deepEqual(metadata.h1, ['Perfect Square Calculator']);

  const article = await page.evaluate(() => ({
    visibleFaqs: [...document.querySelectorAll('#section-edge-cases details')].map(item => ({ question: item.querySelector('summary').textContent.trim(), answer: item.querySelector('p').textContent.trim() })),
    schema: JSON.parse([...document.querySelectorAll('script[type="application/ld+json"]')].find(el => el.textContent.includes('FAQPage'))?.textContent || '{}'),
    squares: [...document.querySelectorAll('#perfectSquareListTable tbody tr')].map(row => [...row.cells].map(cell => cell.textContent.trim())),
    author: document.querySelector('.article-author')?.textContent.trim(),
    authorHref: document.querySelector('.article-author a')?.getAttribute('href'),
    removedSections: ['section-worked-examples', 'section-shortcuts', 'section-applications'].filter(id => document.getElementById(id)),
  }));
  assert.deepEqual(article.schema.mainEntity.map(item => ({ question: item.name, answer: item.acceptedAnswer.text })), article.visibleFaqs);
  assert.equal(article.squares.length, 11);
  const squareNumbers = article.squares.flatMap(row => [0, 2, 4].map(index => row[index]).filter(Boolean));
  assert.equal(squareNumbers.length, 31);
  assert.equal(article.author, 'By Syed Muhammad Ahmed');
  assert.equal(article.authorHref, '/about-us/');
  assert.deepEqual(article.removedSections, []);
  for (const path of ['/', '/square-root-chart/', '/perfect-cube-calculator/', '/about-us/']) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 200, `linked route ${path}`);
  }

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

  const expectedSquares = new Set(['0', '1', '25', '1764', '10000000000000000']);
  const results = {};
  for (const value of ['0', '1', '2', '25', '26', '50', '1764', '-16', '0.25', '', 'letters', '9999999999999999', '10000000000000000', '10000000000000001']) {
    const result = await calculate(value);
    results[value || '(empty)'] = result.error ? 'invalid whole-number input' : result.yes ? 'square' : 'not a square';
    if (value === '' || value === 'letters') assert.equal(result.error, true, `${value || '(empty)'} should be rejected as non-integer input`);
    else assert.equal(result.yes, expectedSquares.has(value), `${value} exact square classification`);
    assert.equal(result.error, value === '' || value === 'letters');
    if (value === '0.25') assert.match(result.text, /A perfect square is a whole number/);
    if (value === '10000000000000000') assert.match(result.text, /√10,000,000,000,000,000 = 100,000,000/);
    if (value === '10000000000000001') assert.match(result.text, /10,000,000,000,000,000 = 100,000,000²/);
  }
  assert.deepEqual(errors, []);

  await calculate('25');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(screenshots, 'desktop.png') });
  await page.screenshot({ path: join(screenshots, 'desktop-result-25.png'), fullPage: true });

  const mobile = await browser.newPage();
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  const mobileErrors = [];
  mobile.on('pageerror', error => mobileErrors.push(error.message));
  await mobile.goto(`${base}/perfect-square-calculator/`, { waitUntil: 'networkidle0' });
  const mobileCheck = await mobile.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, h1: document.querySelector('h1')?.textContent.trim() }));
  assert.deepEqual(mobileCheck, { overflow: false, h1: 'Perfect Square Calculator' });
  await mobile.screenshot({ path: join(screenshots, 'mobile.png') });
  const mobileResult = await mobile.locator('#perfectInput').fill('10000000000000000').then(async () => {
    await mobile.locator('#perfectCalcBtn').click();
    await mobile.waitForFunction(() => document.querySelector('#perfectResult')?.textContent.includes('100,000,000'));
    return mobile.evaluate(() => ({ yes: Boolean(document.querySelector('#perfectResult .calc-verdict-hero--yes')), text: document.querySelector('#perfectResult')?.innerText || '' }));
  });
  assert.equal(mobileResult.yes, true);
  await mobile.screenshot({ path: join(screenshots, 'mobile-result-10000000000000000.png'), fullPage: true });
  assert.deepEqual(mobileErrors, []);
  console.log(JSON.stringify({ pass: true, metadata, article: 'PASS', faqSchema: 'PASS', linkedRoutes: 'PASS', exactBigIntCases: results, desktop: 'PASS', mobile: 'PASS', screenshots }, null, 2));
  await mobile.close();
  await page.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
