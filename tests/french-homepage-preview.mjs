import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dir = process.env.SCREENSHOT_DIR;
if (dir) await mkdir(dir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const report = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: width === 1440 ? 900 : 844 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4321/fr/', { waitUntil: 'networkidle0' });
    const meta = await page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name=description]').content,
      canonical: document.querySelector('link[rel=canonical]').href,
      alternates: [...document.querySelectorAll('link[hreflang]')].map(e => [e.hreflang, e.href]),
      h1: [...document.querySelectorAll('h1')].map(e => e.textContent.trim()),
      headings: [...document.querySelectorAll('.article-copy h2')].map(e => e.textContent.trim()),
      faq: [...document.querySelectorAll('.article-copy h3')].map(e => [e.textContent.trim(), e.nextElementSibling?.textContent.trim()]),
      schema: [...document.querySelectorAll('script[type="application/ld+json"]')].map(e => JSON.parse(e.textContent)).find(e => e['@type'] === 'FAQPage')?.mainEntity,
      related: [...document.querySelectorAll('.article-copy a')].map(e => e.getAttribute('href')),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    assert.equal(meta.title, 'Racine carrée : calculatrice en ligne avec étapes');
    assert.equal(meta.description, 'Calculez une racine carrée avec la forme simplifiée, la valeur décimale et les étapes. Entiers, décimaux et fractions. Gratuit, sans inscription.');
    assert.equal(meta.canonical, 'https://www.racinecarreecalculatorr.com/fr/');
    assert.deepEqual(meta.alternates.map(a => a[0]).sort(), ['en', 'fr', 'x-default']);
    assert.deepEqual(meta.h1, ['Calculatrice de racine carrée']);
    assert.equal(meta.headings.length, 11);
    assert.deepEqual(meta.schema.map(q => [q.name, q.acceptedAnswer.text]), meta.faq);
    assert.equal(meta.faq.length, 4);
    assert.deepEqual(meta.related, ['/fr/racine-cubique-calculator/', '/fr/nth-root-calculator/', '/fr/square-root-chart/', '/fr/perfect-square-calculator/', '/fr/perfect-cube-calculator/']);
    assert.equal(meta.overflow, false);
    if (dir) await page.screenshot({ path: join(dir, `fr-${width}-home.png`) });
    if (dir) {
      await page.$eval('.article-copy h2', e => e.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await new Promise(r => setTimeout(r, 700));
      await page.screenshot({ path: join(dir, `fr-${width}-article.png`) });
    }
    const results = [];
    for (const [input, expected] of [['72','8,48528137424'], ['9/16','3/4'], ['2/3','√6/3'], ['2,25','1,5'], ['2.25','1,5'], ['-16','4i'], ['1/0',null], ['',null], ['lettres',null]]) {
      await page.locator('#sqrtInput').fill(input);
      await page.locator('#sqrtCalcBtn').click();
      const result = await page.$eval('#sqrtResult', e => ({
        answer: e.querySelector('.result-answer > span')?.textContent.trim() || null,
        decimal: e.querySelector('.result-decimal-line')?.textContent.trim() || null,
        error: e.querySelector('.result-error-text')?.textContent.trim() || null,
      }));
      assert.equal(result.answer, expected, input);
      if (expected === null) assert.ok(result.error);
      if (input === '2.25') {
        const steps = await page.$eval('#sqrtResult .result-steps', e => e.textContent);
        assert.ok(steps.includes('√(2,25)'));
      }
      results.push({ input, ...result });
      if (dir && input === '2/3') {
        await page.$eval('#sqrtResult', e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await new Promise(r => setTimeout(r, 1000));
        await page.screenshot({ path: join(dir, `fr-${width}-fraction.png`) });
      }
    }
    assert.deepEqual(errors, []);
    report.push({ width, results });
    await page.close();
  }
  if (dir) await writeFile(join(dir, 'results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
