import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4321/';
const locales = ['en', 'ar', 'bg', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'it', 'ja', 'ko', 'ms', 'pl', 'pt', 'ru', 'sv', 'tr'];
const exactCases = [
  ['2/3', '∛18/3'], ['1/2', '∛4/2'], ['1/4', '∛2/2'], ['3/8', '∛3/2'],
  ['2/9', '∛6/3'], ['16/27', '2∛2/3'], ['8/27', '2/3'], ['-2/3', '−∛18/3'], ['0/5', '0'],
];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});

try {
  for (const locale of locales) {
    const widths = locale === 'en' || locale === 'fr' ? [1440, 390] : [390];
    for (const width of widths) {
      const page = await browser.newPage();
      await page.setViewport({ width, height: width === 1440 ? 1000 : 844 });
      const path = locale === 'en' ? 'racine-cubique-calculator/' : `${locale}/racine-cubique-calculator/`;
      await page.goto(new URL(path, base), { waitUntil: 'domcontentloaded' });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${locale} ${width}px overflow`);

      const cases = locale === 'en' || locale === 'fr'
        ? exactCases
        : [['2/3', '∛18/3']];
      for (const [input, expected] of cases) {
        await page.locator('#cbrtInput').fill(input);
        await page.locator('#cbrtCalcBtn').click();
        const result = await page.$eval('#cbrtResult', area => ({
          answer: area.querySelector('.result-answer > span')?.textContent.trim(),
          decimal: area.querySelector('.result-decimal-line')?.textContent.trim(),
          steps: area.querySelector('.result-steps-list')?.textContent.trim(),
          order: [...area.querySelectorAll('.result-answer, .result-decimal-line')].map(child => child.className),
        }));
        assert.equal(result.answer.replaceAll(' ', ''), expected, `${locale} ${input}`);
        assert.ok(result.decimal, `${locale} ${input} decimal line`);
        assert.ok(result.steps, `${locale} ${input} steps`);
        assert.ok(result.steps.replace(/\s/g, '').includes(expected.replace(/\s/g, '')), `${locale} ${input} exact form in steps`);
        assert.ok(result.order.indexOf('result-answer') < result.order.indexOf('result-decimal-line'), `${locale} ${input} exact answer first`);
        if (input === '0/5') assert.match(result.decimal, /=/u, `${locale} zero decimal marker`);
        else assert.match(result.decimal, /≈/u, `${locale} ${input} rounded decimal marker`);
      }

      await page.locator('#cbrtInput').fill('1/1000001');
      await page.locator('#cbrtCalcBtn').click();
      const largeResult = await page.$eval('#cbrtResult', area => ({
        status: area.querySelector('.result-status')?.textContent.trim(),
        formula: area.querySelector('.result-expression')?.textContent.trim(),
        answer: area.querySelector('.result-answer > span')?.textContent.trim(),
        simplified: Boolean(area.querySelector('.result-simplified-banner')),
        steps: Boolean(area.querySelector('.result-steps-list')),
      }));
      assert.ok(largeResult.status, `${locale} large fraction status`);
      assert.match(largeResult.formula, /≈/u, `${locale} large fraction approximate formula`);
      assert.ok(largeResult.answer, `${locale} large fraction decimal value`);
      assert.equal(largeResult.simplified, false, `${locale} large fraction decimal only`);
      assert.equal(largeResult.steps, true, `${locale} large fraction steps`);

      await page.locator('#cbrtInput').fill('1000000000000000/1');
      await page.locator('#cbrtCalcBtn').click();
      assert.equal(await page.$eval('#cbrtResult .result-answer > span', e => e.textContent.trim()), '100000', `${locale} large perfect cube remains exact`);

      if (locale === 'en' || locale === 'fr') {
        await page.locator('#cbrtInput').fill('1/0');
        await page.locator('#cbrtCalcBtn').click();
        assert.ok(await page.$eval('#cbrtResult .result-error-text', e => Boolean(e.textContent.trim())), `${locale} zero denominator`);
      }
      await page.close();
      console.log(`Passed cube-root fractions: ${locale} at ${width}px`);
    }
  }

  for (const width of [1440, 390]) {
    for (const locale of ['en', 'fr']) {
      const page = await browser.newPage();
      await page.setViewport({ width, height: width === 1440 ? 1000 : 844 });
      const path = locale === 'en' ? '' : 'fr/';
      await page.goto(new URL(path, base), { waitUntil: 'domcontentloaded' });
      for (const [input, expected] of [['9/16', '3/4'], ['2/3', '√6/3']]) {
        await page.locator('#sqrtInput').fill(input);
        await page.locator('#sqrtCalcBtn').click();
        const value = await page.$eval('#sqrtResult .result-answer > span', e => e.textContent.trim());
        assert.equal(value, expected, `${locale} square root ${input}`);
      }
      await page.close();
    }
  }
  console.log(`Passed all ${locales.length} cube-root locales (English and French at desktop and mobile widths, remaining locales at mobile width), plus English and French square-root fraction regressions.`);
} finally {
  await browser.close();
}
