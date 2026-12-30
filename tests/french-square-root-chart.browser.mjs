import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const root = resolve('dist');
const screenshots = resolve('artifacts/french-square-root-chart-preview');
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
  await browser.defaultBrowserContext().overridePermissions(base, ['clipboard-read', 'clipboard-write']);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/fr/square-root-chart/`, { waitUntil: 'networkidle0' });
  const metadata = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(link => link.hreflang).sort(),
    lang: document.documentElement.lang,
    h1: [...document.querySelectorAll('h1')].map(el => el.textContent.trim()),
  }));
  assert.equal(metadata.title, 'Table des racines carrées de 1 à 100 à imprimer');
  assert.equal(metadata.description, 'Consultez les racines carrées de 1 à 100 ou créez votre propre table. Choisissez l’intervalle et les décimales, puis copiez ou imprimez. Gratuit.');
  assert.equal(metadata.canonical, 'https://www.racinecarreecalculatorr.com/fr/square-root-chart/');
  assert.deepEqual(metadata.alternates, ['en', 'fr', 'x-default']);
  assert.equal(metadata.lang, 'fr');
  assert.deepEqual(metadata.h1, ['Table des racines carrées']);

  const values = await page.evaluate(() => ({
    static: [...document.querySelectorAll('#squareRootStaticTableFr tbody tr')].map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()]),
    benchmark: [...document.querySelectorAll('#squareRootBenchmarkTableFr tbody tr')].map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim(), row.cells[2].textContent.trim()]),
    generated: [...document.querySelectorAll('#chartTableBody tr')].map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()]),
    faqs: [...document.querySelectorAll('#section-faqs details')].map(item => ({ question: item.querySelector('summary').textContent.trim(), answer: item.querySelector('p').textContent.trim() })),
    schema: JSON.parse([...document.querySelectorAll('script[type="application/ld+json"]')].find(el => el.textContent.includes('FAQPage'))?.textContent || '{}'),
    defaults: [document.querySelector('#rangeStart').value, document.querySelector('#rangeEnd').value, document.querySelector('#rangeStep').value],
  }));
  assert.equal(values.static.length, 100);
  for (const [number, rootText] of values.static) assert.equal(rootText, Math.sqrt(Number(number)).toFixed(3).replace('.', ','), `static √${number}`);
  assert.equal(values.benchmark.length, 10);
  for (const [number, , rootText] of values.benchmark) assert.equal(rootText, Math.sqrt(Number(number)).toFixed(3).replace('.', ','), `benchmark √${number}`);
  assert.equal(values.benchmark.find(row => row[0] === '300')[2], '17,321');
  assert.equal(values.benchmark.find(row => row[0] === '700')[2], '26,458');
  assert.deepEqual(values.defaults, ['1', '100', '1']);
  assert.equal(values.generated.length, 100);
  for (const [number, rootText] of values.generated) assert.equal(rootText, Math.sqrt(Number(number)).toFixed(3).replace('.', ','), `generated √${number}`);
  assert.deepEqual(values.schema.mainEntity.map(item => ({ question: item.name, answer: item.acceptedAnswer.text })), values.faqs);

  const uiStrings = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('[aria-label], [placeholder], [title]')].map(el => [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('title')].filter(Boolean).join(' '));
    return [...document.querySelectorAll('body *')].filter(el => el.children.length === 0 && !['SCRIPT', 'STYLE'].includes(el.tagName)).map(el => el.textContent.trim()).concat(nodes).filter(Boolean).join('\n');
  });
  for (const forbidden of [/\bGenerate\b/i, /\bCopy\b/i, /\bPrint\b/i, /\bSearch\b/i, /\bBreadcrumb\b/i, /\bStart number\b/i, /\bEnd number\b/i, /\bStep increment\b/i, /\bAll\s*\(/i, /No numbers match/i]) assert.equal(forbidden.test(uiStrings), false, `English UI text matched ${forbidden}: ${uiStrings.split('\n').filter(line => forbidden.test(line)).join(' | ')}`);
  for (const route of ['/fr/', '/fr/perfect-square-calculator/', '/fr/racine-cubique-calculator/', '/fr/nth-root-calculator/']) assert.ok(await page.$(`a[href="${route}"]`), `related link ${route}`);
  assert.ok(await page.$('a[href="/about-us/"]'));

  const generate = async (start, end, step) => {
    await page.locator('#rangeStart').fill(start);
    await page.locator('#rangeEnd').fill(end);
    await page.locator('#rangeStep').fill(step);
    await page.locator('#generateChartBtn').click();
    return page.evaluate(() => [...document.querySelectorAll('#chartTableBody tr')].map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()]));
  };
  let rows = await generate('1', '100', '1');
  assert.equal(rows.length, 100);
  rows = await generate('0', '5', '0,25');
  assert.equal(rows.length, 21);
  for (const [number, rootText] of rows) assert.equal(rootText, Math.sqrt(Number(number.replace(',', '.'))).toFixed(3).replace('.', ','), `generated √${number}`);
  assert.ok(rows.some(row => row[0] === '2,25' && row[1] === '1,500'));
  rows = await generate('10', '1', '1');
  assert.equal(await page.$eval('#rangeEnd', el => el.value), '34');
  assert.match(await page.$eval('#chartInputNotice', el => el.textContent), /nombre de fin a été remplacé par 34/i);
  rows = await generate('1', '3', '0');
  assert.equal(await page.$eval('#rangeStep', el => el.value), '1');
  assert.match(await page.$eval('#chartInputNotice', el => el.textContent), /pas a été remplacé/i);
  rows = await generate('-2', '3', '1');
  assert.equal(await page.$eval('#rangeStart', el => el.value), '1');
  assert.match(await page.$eval('#chartInputNotice', el => el.textContent), /nombre de départ a été remplacé/i);
  rows = await generate('', '3', '1');
  assert.equal(await page.$eval('#rangeStart', el => el.value), '1');
  assert.match(await page.$eval('#chartInputNotice', el => el.textContent), /nombre de départ a été remplacé/i);

  await generate('0', '1', '0.5');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copiedCsv = text; } } }));
  await page.locator('#copyCsvBtn').click();
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.match(await page.$eval('#copyCsvBtn span', el => el.textContent), /copié/i, 'French copy success message');
  const csv = await page.evaluate(() => window.__copiedCsv);
  assert.match(csv, /Nombre \(n\);Racine carrée \(√n\)/);
  assert.match(csv, /"0,5";"0,707"/);
  await page.evaluate(() => { window.print = () => { window.__printCalled = true; }; });
  await page.locator('#printChartBtn').click();
  assert.equal(await page.evaluate(() => window.__printCalled), true);
  await generate('1', '100', '1');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(screenshots, 'desktop.png') });

  const mobile = await browser.newPage();
  await mobile.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  const mobileErrors = [];
  mobile.on('pageerror', error => mobileErrors.push(error.message));
  await mobile.goto(`${base}/fr/square-root-chart/`, { waitUntil: 'networkidle0' });
  const mobileCheck = await mobile.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, rows: document.querySelectorAll('#chartTableBody tr').length, h1: document.querySelector('h1')?.textContent.trim() }));
  assert.deepEqual(mobileCheck, { overflow: false, rows: 100, h1: 'Table des racines carrées' });
  await mobile.screenshot({ path: join(screenshots, 'mobile.png') });
  assert.deepEqual([...errors, ...mobileErrors], []);
  console.log(JSON.stringify({ pass: true, metadata, staticRows: values.static.length, benchmarkRows: values.benchmark.length, generatedDefaultRows: values.generated.length, testRanges: ['1–100', '0–5 par 0,25'], invalidCases: ['départ supérieur à fin', 'pas nul', 'départ négatif', 'champ vide'], copy: 'PASS', print: 'PASS', desktop: 'PASS', mobile: 'PASS', screenshots }, null, 2));
  await mobile.close();
  await page.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
