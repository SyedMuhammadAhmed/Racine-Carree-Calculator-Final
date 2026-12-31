import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';

const root = resolve('dist');
const artifacts = resolve('artifacts/french-perfect-cube-preview');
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
    await page.goto(`${base}/fr/perfect-cube-calculator/`, { waitUntil: 'networkidle0' });
    assert.equal(await page.title(), 'Cube parfait : vérifiez votre nombre en ligne');
    assert.equal(await page.$eval('meta[name="description"]', el => el.content), 'Vérifiez si un nombre entier est un cube parfait. Trouvez sa racine cubique ou les cubes les plus proches, avec des méthodes simples. Gratuit.');
    assert.equal(await page.$eval('link[rel="canonical"]', el => el.href), 'https://www.racinecarreecalculatorr.com/fr/perfect-cube-calculator/');
    const hreflangs = await page.$$eval('link[rel="alternate"][hreflang]', els => Object.fromEntries(els.map(el => [el.hreflang, el.href])));
    assert.deepEqual(hreflangs, { en: 'https://www.racinecarreecalculatorr.com/perfect-cube-calculator/', fr: 'https://www.racinecarreecalculatorr.com/fr/perfect-cube-calculator/', 'x-default': 'https://www.racinecarreecalculatorr.com/perfect-cube-calculator/' });
    assert.equal(await page.$$eval('h1', els => els.length), 1);
    assert.equal(await page.$eval('h1', el => el.textContent.trim()), 'Vérificateur de cube parfait');
    const faq = await page.$$eval('script[type="application/ld+json"]', els => els.map(el => JSON.parse(el.textContent)).find(item => item['@type'] === 'FAQPage'));
    const visibleFaqs = await page.$$eval('#section-faqs details', els => els.map(el => ({ question: el.querySelector('summary').textContent.trim(), answer: el.querySelector('p').textContent.trim() })));
    assert.deepEqual(faq.mainEntity.map(item => ({ question: item.name, answer: item.acceptedAnswer.text })), visibleFaqs);
    assert.equal(await page.$eval('.article-author a[href="/about-us/"]', el => el.textContent.trim()), 'Syed Muhammad Ahmed');
    for (const href of ['/fr/racine-cubique-calculator/', '/fr/perfect-square-calculator/', '/fr/nth-root-calculator/', '/fr/']) {
      assert.ok(await page.$(`.perfect-cube-article a[href="${href}"]`), `missing related link ${href}`);
    }
    const languageCopy = await page.evaluate(() => [document.body.innerText, ...Array.from(document.querySelectorAll('[aria-label], [placeholder], [title], img[alt]')).map(el => [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('title'), el.getAttribute('alt')].filter(Boolean).join(' '))].join(' '));
    for (const phrase of ['Quick Test', 'Check Perfect Cube', 'Number to check', 'Enter a whole number', 'Calculation results', 'About Us', 'Contact Us', 'Select language']) assert.ok(!languageCopy.includes(phrase), `English remains: ${phrase}`);
    assert.equal(await page.$eval('#cubeCalcBtn', el => el.getAttribute('aria-label')), 'Vérifier le cube parfait');
    assert.equal(await page.$eval('#cubeInput', el => el.getAttribute('aria-label')), 'Nombre à vérifier');
    assert.ok(await page.$('#calculatrices #cubeInput'), 'calculator is not in the article placeholder position');
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `horizontal overflow at ${viewport.width}px`);

    const expectedCubes = new Map([['0', '0'], ['1', '1'], ['-1', '-1'], ['1728', '12'], ['-343', '-7'], ['1000000000000000000', '1\u202f000\u202f000']]);
    for (const input of ['0', '1', '-1', '100', '500', '1728', '-343', '-30', '0,008', '1000000000000000000', '1000000000000000001']) {
      await page.locator('#cubeInput').fill(input);
      await page.locator('#cubeCalcBtn').click();
      await page.waitForFunction(() => document.querySelector('#cubeResult')?.classList.contains('has-result'));
      const result = await page.$eval('#cubeResult', el => el.innerText);
      if (expectedCubes.has(input)) {
        assert.match(result, /est un cube parfait/i, `${input}: ${result}`);
        assert.ok(result.includes(`= ${expectedCubes.get(input)}`), `${input}: ${result}`);
      } else if (input === '0,008') {
        assert.match(result, /Saisissez un nombre entier/i, result);
      } else {
        assert.match(result, /n['’]est pas un cube parfait/i, `${input}: ${result}`);
      }
      if (input === '100') assert.ok(result.includes('64') && result.includes('125') && result.includes('125'), result);
      if (input === '500') assert.ok(result.includes('343') && result.includes('512') && result.includes('512'), result);
      if (input === '-30') assert.ok(result.includes('-64') && result.includes('-27') && result.includes('-27'), result);
      if (input === '1000000000000000001') assert.ok(result.includes('1 000 000 000 000 000 000') && result.includes('1 000 003 000 003 000 001'), result);
    }
    for (const value of ['', 'letters']) {
      await page.locator('#cubeInput').fill(value);
      await page.locator('#cubeCalcBtn').click();
      const result = await page.$eval('#cubeResult', el => el.innerText);
      assert.ok(result.trim().length > 0);
      assert.doesNotMatch(result, /Please enter|Enter a valid|Check Perfect/i);
    }
    await page.locator('#cubeInput').fill('500');
    await page.locator('#cubeCalcBtn').click();
    await page.waitForFunction(() => document.querySelector('#cubeResult')?.innerText.includes('343'));
    await page.screenshot({ path: join(artifacts, viewport.width === 1440 ? 'desktop.png' : 'mobile.png'), fullPage: true });
    await page.close();
    console.log(`PASS ${viewport.width}x${viewport.height}: French copy, metadata, schema, links, all inputs, no overflow`);
  }
} finally {
  await browser.close();
  server.close();
}
