import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4321/';
const screenshots = process.env.SCREENSHOT_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });
const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
});
const report = [];
try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        for (const lang of ['en', 'fr']) {
            const page = await browser.newPage();
            await page.setViewport(viewport);
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            const url = new URL(lang === 'fr' ? 'fr/' : '', base).href;
            await page.goto(url, { waitUntil: 'networkidle0' });
            const alternate = await page.$eval('meta[property="og:locale:alternate"]', e => e.content);
            assert.equal(alternate, lang === 'fr' ? 'en_US' : 'fr_FR');
            const results = [];
            for (const input of ['72', '144', '2/3', '9/16', '2.25', '2,25', '-16', '0', '1/0', '', 'letters']) {
                await page.locator('#sqrtInput').fill(input);
                await page.locator('#sqrtCalcBtn').click();
                const result = await page.$eval('#sqrtResult', e => ({
                    status: e.querySelector('.result-status')?.textContent.trim() || 'error',
                    value: e.querySelector('.result-answer > span')?.textContent.trim() || null,
                    error: e.querySelector('.result-error-text')?.textContent.trim() || null,
                }));
                results.push({ input, ...result });
                if (screenshots && input === '9/16') {
                    await page.$eval('#sqrtResult', e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    await page.screenshot({ path: join(screenshots, `${lang}-${viewport.width}-exact.png`) });
                }
                if (screenshots && input === '2/3') {
                    await page.$eval('#sqrtResult', e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    await page.screenshot({ path: join(screenshots, `${lang}-${viewport.width}-rounded.png`) });
                }
            }
            assert.deepEqual(results.slice(0, 8).map(r => r.value),
                lang === 'fr' ? ['8,48528137424', '12', '√6/3', '3/4', '1,5', '1,5', '4i', '0']
                : ['8.48528137424', '12', '√6/3', '3/4', '1.5', '1.5', '4i', '0']);
            for (const i of [3, 4, 5, 7]) assert.equal(results[i].status, lang === 'fr' ? 'Résultat exact' : 'Exact result');
            assert.equal(results[0].status, 'Approximation');
            assert.equal(results[2].status, lang === 'fr' ? 'Résultat exact' : 'Exact result');
            for (const i of [8, 9, 10]) assert.ok(results[i].error);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            assert.deepEqual(errors, []);
            report.push({ lang, viewport, results });
            await page.close();
        }
    }
    if (screenshots) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 900 });
        await page.goto(new URL('privacy/', base).href, { waitUntil: 'networkidle0' });
        await page.evaluate(() => [...document.querySelectorAll('h2')].find(e => e.textContent.includes('Third-Party Services')).scrollIntoView());
        await page.screenshot({ path: join(screenshots, 'privacy-analytics.png') });
        await page.close();
        await writeFile(join(screenshots, 'browser-results.json'), JSON.stringify(report, null, 2));
    }
    console.log(JSON.stringify(report, null, 2));
} finally {
    await browser.close();
}
