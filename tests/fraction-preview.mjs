import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4321/';
const dir = process.env.SCREENSHOT_DIR;
if (dir) await mkdir(dir, { recursive: true });
const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
});
const cases = [
    ['2/3', '√6/3'], ['1/2', '√2/2'], ['8/9', '2√2/3'], ['3/8', '√6/4'],
    ['12/5', '2√15/5'], ['18/4', '3√2/2'], ['9/16', '3/4'], ['50/2', '5'],
    ['0/5', '0'], ['-4/9', '2i/3'], ['-2/3', 'i√6/3'], ['1/0', null],
];
try {
    let count = 0;
    for (const width of [1440, 390]) for (const lang of ['en', 'fr']) {
        const page = await browser.newPage();
        await page.setViewport({ width, height: width === 1440 ? 900 : 844 });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(new URL(lang === 'fr' ? 'fr/' : '', base).href, { waitUntil: 'networkidle0' });
        for (const [input, expected] of cases) {
            await page.locator('#sqrtInput').fill(input);
            await page.locator('#sqrtCalcBtn').click();
            const result = await page.$eval('#sqrtResult', e => ({
                answer: e.querySelector('.result-answer > span')?.textContent.trim() ?? null,
                decimal: e.querySelector('.result-decimal-line')?.textContent.trim() ?? null,
                error: e.querySelector('.result-error-text')?.textContent.trim() ?? null,
                steps: e.querySelector('.result-steps')?.textContent.trim() ?? '',
            }));
            assert.equal(result.answer, expected, `${lang} ${width} ${input}`);
            if (expected === null) assert.ok(result.error);
            else {
                assert.ok(result.decimal);
                assert.ok(result.steps);
                if (['2/3', '1/2', '8/9', '3/8', '12/5', '18/4', '-4/9', '-2/3'].includes(input)) assert.ok(result.decimal.includes('≈'));
                else assert.ok(result.decimal.includes('='));
            }
            if (dir && ['2/3', '-2/3'].includes(input)) {
                await page.$eval('#sqrtResult', e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
                await new Promise(r => setTimeout(r, 900));
                await page.screenshot({ path: join(dir, `${lang}-${width}-${input.startsWith('-') ? 'negative' : 'fraction'}.png`) });
            }
            count++;
        }
        await page.locator('#sqrtInput').fill('1000000000001/2');
        await page.locator('#sqrtCalcBtn').click();
        const fallback = await page.$eval('#sqrtResult', e => ({
            decimal: e.querySelector('.result-decimal-line'),
            summary: e.querySelector('.result-summary')?.textContent,
            formula: e.querySelector('.result-expression')?.textContent,
        }));
        assert.ok(fallback.summary);
        assert.ok(fallback.formula.includes('≈'));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        assert.deepEqual(errors, []);
        await page.close();
    }
    console.log(`Passed ${count} required cases across desktop/mobile and English/French, plus fallback checks.`);
} finally {
    await browser.close();
}
