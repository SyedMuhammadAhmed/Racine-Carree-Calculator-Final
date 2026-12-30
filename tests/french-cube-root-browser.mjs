import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4321/';
const screenshotDir = process.env.SCREENSHOT_DIR;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const expectedLinks = ['/fr/', '/fr/nth-root-calculator/', '/fr/perfect-cube-calculator/'];
const results = [];

try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('fr/racine-cubique-calculator/', base), { waitUntil: 'networkidle0' });
    const meta = await page.evaluate(() => {
      const faq = [...document.querySelectorAll('.article-copy h3')]
        .map(heading => [heading.innerText.trim(), heading.nextElementSibling?.innerText.trim()]);
      const schema = [...document.querySelectorAll('script[type="application/ld+json"]')]
        .map(script => JSON.parse(script.textContent))
        .find(item => item['@type'] === 'FAQPage')?.mainEntity?.map(item => [item.name, item.acceptedAnswer.text]);
      const links = [...document.querySelectorAll('.article-copy a')].map(link => link.getAttribute('href'));
      const accessible = [...document.querySelectorAll('[aria-label], [title], [alt], [placeholder]')]
        .flatMap(element => ['aria-label', 'title', 'alt', 'placeholder'].map(name => element.getAttribute(name)).filter(Boolean));
      const text = `${document.body.innerText}\n${accessible.join('\n')}`;
      return {
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content,
        canonical: document.querySelector('link[rel="canonical"]')?.href,
        alternates: [...document.querySelectorAll('link[hreflang]')].map(link => [link.hreflang, link.href]),
        h1: [...document.querySelectorAll('h1')].map(heading => heading.innerText.trim()),
        faq, schema, links,
        author: document.querySelector('.cube-author')?.innerText.trim(),
        authorHref: document.querySelector('.cube-author a')?.getAttribute('href'),
        lang: document.documentElement.lang,
        overflow: document.documentElement.scrollWidth > innerWidth,
        oldTable: /1\s*(?:to|à)\s*100/i.test(text),
        english: text.match(/\b(?:english|calculate|calculating|calculator|cube root|number to calculate|input field|input instructions|calculation results|calculation steps|quick calculate|instant cube root|about us|contact us|privacy policy|terms and conditions|back to top|skip to main content)\b/gi) || [],
      };
    });
    assert.equal(meta.title, 'Racine cubique : calculatrice en ligne avec étapes');
    assert.equal(meta.description, 'Calculez la racine cubique d’un nombre positif ou négatif, avec la forme simplifiée, la valeur décimale et les étapes. Gratuit, sans inscription.');
    assert.equal(meta.canonical, 'https://www.racinecarreecalculatorr.com/fr/racine-cubique-calculator/');
    assert.deepEqual(meta.alternates.map(link => link[0]).sort(), ['en', 'fr', 'x-default']);
    assert.deepEqual(meta.h1, ['Calculatrice de racine cubique']);
    assert.equal(meta.lang, 'fr');
    assert.deepEqual(meta.schema, meta.faq);
    assert.equal(meta.faq.length, 3);
    assert.deepEqual(meta.links, expectedLinks);
    assert.equal(meta.author, 'Par Syed Muhammad Ahmed');
    assert.equal(meta.authorHref, '/about-us/');
    assert.equal(meta.overflow, false);
    assert.equal(meta.oldTable, false);
    assert.deepEqual(meta.english, []);
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, `fr-cube-${viewport.width}.png`) });

    const cases = [
      ['54', '3,77976314968', '3∛2'],
      ['3375', '15', null],
      ['-64', '−4', null],
      ['0,008', '0,2', null],
      ['8/27', '2/3', null],
      ['2/3', '∛18/3', null],
    ];
    const tested = [];
    for (const [input, expected, simplified] of cases) {
      await page.locator('#cbrtInput').fill(input);
      await page.locator('#cbrtCalcBtn').click();
      const result = await page.$eval('#cbrtResult', area => ({
        answer: area.querySelector('.result-answer > span')?.textContent.trim() || null,
        simplified: area.querySelector('.result-simplified-banner')?.innerText.trim().replace(/^.*:\s*/s, '') || null,
        decimal: area.querySelector('.result-decimal-line')?.textContent.trim() || null,
        error: area.querySelector('.result-error-text')?.textContent.trim() || null,
        steps: area.querySelector('.result-steps-list')?.textContent.trim() || null,
      }));
      assert.equal(result.answer?.replace('-', '−'), expected, `${viewport.width}px ${input}`);
      if (simplified) assert.ok(result.simplified?.includes(simplified), `${viewport.width}px ${input} simplified form`);
      if (input === '8/27' || input === '2/3') assert.match(result.decimal, /≈\s*0,/u, `${viewport.width}px ${input} comma decimal`);
      assert.ok(result.steps, `${viewport.width}px ${input} steps`);
      if (input === '2/3') {
        assert.match(result.decimal, /≈\s*0,873/u);
        if (screenshotDir) {
          await page.$eval('#cbrtResult', area => {
            const steps = area.querySelector('.result-steps');
            if (steps) steps.open = true;
            area.scrollIntoView({ block: 'center', behavior: 'instant' });
          });
          await new Promise(resolve => setTimeout(resolve, 300));
          await page.screenshot({ path: join(screenshotDir, `fr-cube-${viewport.width}-two-thirds.png`) });
        }
      }
      tested.push({ input, ...result });
    }
    for (const input of ['1/0', '', 'letters']) {
      await page.locator('#cbrtInput').fill(input);
      await page.locator('#cbrtCalcBtn').click();
      const error = await page.$eval('#cbrtResult .result-error-text', element => element.textContent.trim());
      assert.ok(error, `${viewport.width}px ${input || 'empty'} error`);
      assert.doesNotMatch(error, /\b(?:cannot|enter|number|denominator|zero|please|invalid)\b/i, `${viewport.width}px ${input || 'empty'} French error`);
      tested.push({ input, error });
    }
    assert.deepEqual(errors, []);
    results.push({ viewport, meta, tested });
    await page.close();
  }

  const linkStatuses = await Promise.all(expectedLinks.map(async path => [path, (await fetch(new URL(path.slice(1), base))).status]));
  assert.ok(linkStatuses.every(([, status]) => status === 200));
  if (screenshotDir) await writeFile(join(screenshotDir, 'results.json'), JSON.stringify({ results, linkStatuses }, null, 2));
  console.log(JSON.stringify({ results, linkStatuses }, null, 2));
} finally {
  await browser.close();
}
