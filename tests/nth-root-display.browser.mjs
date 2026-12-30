import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';

const root = resolve('dist');
const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let path = resolve(root, '.' + pathname);
    if (!path.startsWith(root + '\\') && !path.startsWith(root + '/') && path !== root) throw Error('path');
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    res.setHeader('Content-Type', contentTypes[extname(path)] || 'application/octet-stream');
    res.end(await readFile(path));
  } catch {
    res.statusCode = 404;
    res.end();
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
await browser.defaultBrowserContext().overridePermissions(base, ['clipboard-read', 'clipboard-write']);

const locales = ['', '/fr', '/hi', '/es', '/ru', '/de', '/it', '/pt', '/bn', '/ja', '/ko', '/ms', '/pl', '/id', '/ar', '/bg', '/tr', '/sv'];
const cases = [
  { degree: 4, input: '32', radical: '2·⁴√2', coefficient: 2, remainder: 2 },
  { degree: 4, input: '48', radical: '2·⁴√3', coefficient: 2, remainder: 3 },
  { degree: 4, input: '162', radical: '3·⁴√2', coefficient: 3, remainder: 2 },
  { degree: 5, input: '96', radical: '2·⁵√3', coefficient: 2, remainder: 3 },
  { degree: 6, input: '128', radical: '2·⁶√2', coefficient: 2, remainder: 2 },
  { degree: 10, input: '2048', radical: '2·¹⁰√2', coefficient: 2, remainder: 2 },
  { degree: 4, input: '2', radical: '⁴√2', coefficient: 1, remainder: 2 },
  { degree: 4, input: '81', radical: null, answer: '3', coefficient: 3, remainder: 1 },
  { degree: 5, input: '-96', radical: '-2·⁵√3', coefficient: 2, remainder: 3 },
  { degree: 3, input: '54', radical: '3·∛2', coefficient: 3, remainder: 2 },
];

let checks = 0;
try {
  for (const locale of locales) {
    const viewports = locale === '' || locale === '/fr'
      ? [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]
      : [{ width: 1440, height: 1000 }];
    const localeCases = locale === '' || locale === '/fr' ? cases : [cases[0], cases.at(-1)];
    for (const viewport of viewports) {
      const page = await browser.newPage();
      await page.setViewport(viewport);
      await page.goto(`${base}${locale}/nth-root-calculator/`, { waitUntil: 'domcontentloaded' });
      let copiedOne = false;
      for (const testCase of localeCases) {
      await page.locator('#nthDegree').fill(String(testCase.degree));
      await page.locator('#nthValue').fill(testCase.input);
      await page.locator('#nthCalcBtn').click();
      await page.waitForFunction(() => Boolean(document.querySelector('#nthResult .result-answer')));

      const output = await page.evaluate(() => {
        const result = document.querySelector('#nthResult');
        return {
          answer: result.querySelector('.result-answer > span')?.textContent.trim(),
          radicalLabel: result.querySelector('.nth-radical-expression')?.getAttribute('aria-label') ?? null,
          copyLabel: result.querySelector('.btn-copy-result')?.getAttribute('aria-label') ?? '',
          hasCoefficient: Boolean(result.querySelector('.nth-radical-coefficient')),
          hasMultiplicationDot: Boolean(result.querySelector('.nth-radical-times')),
          superscript: result.querySelector('.nth-radical-symbol sup')?.textContent ?? null,
          formula: result.querySelector('.result-expression')?.textContent.trim() ?? '',
        };
      });

      if (testCase.radical) {
        assert.equal(output.radicalLabel, testCase.radical, `${locale || 'en'} screen reader formula`);
        assert.equal(output.hasCoefficient, testCase.coefficient > 1, `${locale || 'en'} coefficient node`);
        assert.equal(output.hasMultiplicationDot, testCase.coefficient > 1, `${locale || 'en'} multiplication dot node`);
        assert.equal(output.superscript, testCase.degree > 3 ? String(testCase.degree) : null, `${locale || 'en'} raised index node`);
        assert.ok(output.copyLabel.endsWith(testCase.radical), `${locale || 'en'} copy button label`);
        assert.ok(output.formula.includes(testCase.degree === 3 ? '∛' : testCase.degree === 2 ? '√' : `${String(testCase.degree).replaceAll('1', '¹').replaceAll('0', '⁰').replaceAll('4', '⁴').replaceAll('5', '⁵').replaceAll('6', '⁶')}√`), `${locale || 'en'} raised formula index`);
        const stepText = await page.$eval('.result-steps', el => el.textContent);
        assert.ok(stepText.includes(testCase.radical), `${locale || 'en'} step radical`);
        if (!copiedOne) {
          await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async text => { window.__copiedText = text; } },
          }));
          await page.locator('.btn-copy-result').click();
          const copied = await page.evaluate(() => window.__copiedText ?? '');
          assert.equal(copied, testCase.radical, `${locale || 'en'} copied radical`);
          copiedOne = true;
        }
      } else {
        assert.equal(output.answer, testCase.answer, `${locale || 'en'} exact root answer`);
      }

      const numberFormat = new Intl.NumberFormat(locale.slice(1) || 'en', { useGrouping: false });
      const localizedDigits = Array.from({ length: 10 }, (_, digit) => numberFormat.format(digit));
      let normalizedAnswer = output.answer;
      localizedDigits.forEach((localizedDigit, digit) => {
        normalizedAnswer = normalizedAnswer.replaceAll(localizedDigit, String(digit));
      });
      const decimalSeparator = numberFormat.formatToParts(1.1).find(part => part.type === 'decimal')?.value ?? '.';
      normalizedAnswer = normalizedAnswer.replaceAll(decimalSeparator, '.').replace(/[\u061c\u200e\u200f]/g, '').replaceAll('−', '-');
      const numericAnswer = Number(normalizedAnswer);
      const numericInput = Number(testCase.input);
      assert.ok(Number.isFinite(numericAnswer), `${locale || 'en'} numeric answer`);
      assert.ok(Math.abs(numericAnswer ** testCase.degree - numericInput) <= Math.max(1, Math.abs(numericInput)) * 1e-9,
        `${locale || 'en'} numerical root check for ${testCase.degree}th root of ${testCase.input}`);
      if (testCase.radical) {
        const sign = numericInput < 0 ? -1 : 1;
        assert.equal(sign * testCase.coefficient ** testCase.degree * testCase.remainder, numericInput,
          `${locale || 'en'} coefficient and remainder reconstruct input`);
      }
      checks++;
      }
      await page.close();
    }
  }
  console.log(`Passed ${checks} nth-root display, steps, copy, accessibility, and numeric checks across ${locales.length} locales.`);
} finally {
  await browser.close();
  server.close();
}
