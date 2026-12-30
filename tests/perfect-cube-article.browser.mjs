import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';

const root = resolve('dist');
const artifacts = resolve('artifacts/perfect-cube-article-preview');
await mkdir(artifacts, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    let path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!path.startsWith(root + '\\') && !path.startsWith(root + '/') && path !== root) throw Error('path');
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
    res.end(await readFile(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });

try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/perfect-cube-calculator/`, { waitUntil: 'networkidle0' });
    assert.equal(await page.title(), 'Perfect Cube Calculator: Check Any Whole Number');
    assert.equal(await page.$eval('meta[name="description"]', e => e.content), 'Check if a whole number is a perfect cube. Get its cube root or the nearest perfect cubes, with easy ways to check by hand. Free.');
    assert.equal(await page.$$eval('h1', els => els.length), 1);
    assert.equal(await page.$eval('link[rel="canonical"]', e => e.href), 'https://www.racinecarreecalculatorr.com/perfect-cube-calculator/');
    const hreflangs = await page.$$eval('link[rel="alternate"][hreflang]', els => Object.fromEntries(els.map(e => [e.hreflang, e.href])));
    assert.deepEqual(hreflangs, { en: 'https://www.racinecarreecalculatorr.com/perfect-cube-calculator/', fr: 'https://www.racinecarreecalculatorr.com/fr/perfect-cube-calculator/', 'x-default': 'https://www.racinecarreecalculatorr.com/perfect-cube-calculator/' });
    const faq = await page.$$eval('script[type="application/ld+json"]', scripts => scripts.map(el => JSON.parse(el.textContent)).find(value => value['@type'] === 'FAQPage'));
    const visibleFaqs = await page.$$eval('#section-faqs details', els => els.map(el => ({ question: el.querySelector('summary').textContent.trim(), answer: el.querySelector('p').textContent.trim() })));
    const schemaFaqs = faq.mainEntity.map(item => ({ question: item.name, answer: item.acceptedAnswer.text }));
    assert.deepEqual(schemaFaqs, visibleFaqs);
    const tableCubes = await page.$$eval('#section-first-20-cubes tbody tr', rows => rows.flatMap(row => { const cells = [...row.querySelectorAll('td')]; return [Number(cells[1].textContent.trim()), Number(cells[3].textContent.trim())]; }));
    assert.deepEqual(tableCubes, Array.from({ length: 10 }, (_, i) => [(i + 1) ** 3, (i + 11) ** 3]).flat());
    assert.equal(await page.$eval('.article-author a[href="/about-us/"]', a => a.textContent.trim()), 'Syed Muhammad Ahmed');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, `horizontal overflow at ${viewport.width}px`);

    const cases = [
      ['0', true], ['1', true], ['-1', true], ['8', true], ['100', false], ['500', false],
      ['1728', true], ['-343', true], ['-30', false], ['0.008', false],
      ['1000000000000000000', true], ['1000000000000000001', false],
    ];
    const exactRoots = new Map([['0', '0'], ['1', '1'], ['-1', '-1'], ['8', '2'], ['1728', '12'], ['-343', '-7'], ['1000000000000000000', '1,000,000']]);
    for (const [input, perfect] of cases) {
      await page.locator('#cubeInput').fill(input);
      await page.locator('#cubeCalcBtn').click();
      await page.waitForFunction(() => document.querySelector('#cubeResult')?.classList.contains('has-result'));
      const output = await page.$eval('#cubeResult', el => el.innerText);
      assert.equal(output.includes('is a perfect cube'), perfect, `${input}: ${output.slice(0, 240)}`);
      if (exactRoots.has(input)) assert.ok(output.includes(`∛`) && output.includes(`= ${exactRoots.get(input)}`), `${input}: ${output.slice(0, 240)}`);
      if (input === '100') assert.ok(output.includes('64') && output.includes('125') && output.includes('Nearest perfect cube: 125'), output);
      if (input === '500') assert.ok(output.includes('343') && output.includes('512') && output.includes('Nearest perfect cube: 512'), output);
      if (input === '500') assert.ok(!/\{(?:n|lower|higher|lowerCube|higherCube)\}/.test(output), output);
      if (input === '-30') assert.ok(output.includes('-64') && output.includes('-27') && output.includes('Nearest perfect cube: -27'), output);
      if (input === '1000000000000000000') assert.ok(output.includes('1,000,000,000,000,000,000') && output.includes('1,000,000'), output);
      if (input === '1000000000000000001') assert.ok(output.includes('1,000,000,000,000,000,000') && output.includes('1,000,003,000,003,000,001'), output);
    }
    for (const input of ['', 'letters']) {
      await page.locator('#cubeInput').fill(input);
      await page.locator('#cubeCalcBtn').click();
      assert.ok((await page.$eval('#cubeResult', el => el.innerText)).trim().length > 0);
    }
    assert.deepEqual(errors, []);
    await page.locator('#cubeInput').fill('500');
    await page.locator('#cubeCalcBtn').click();
    await page.waitForFunction(() => document.querySelector('#cubeResult')?.innerText.includes('343'));
    await page.screenshot({ path: join(artifacts, viewport.width === 1440 ? 'desktop.png' : 'mobile.png'), fullPage: true });
    await page.close();
    console.log(`PASS ${viewport.width}x${viewport.height}: metadata, FAQ schema, table, exact cube cases, nearest cubes, no overflow`);
  }
} finally {
  await browser.close();
  server.close();
}
