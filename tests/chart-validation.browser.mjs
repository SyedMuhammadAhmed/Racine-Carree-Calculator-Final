import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4455/';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
try {
  for (const width of [1440, 390]) for (const lang of ['', 'fr/']) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 900 });
    await page.goto(new URL(lang + 'square-root-chart/', base).href, { waitUntil: 'load' });
    await page.$eval('#generateChartBtn', el => el.click());
    for (const field of ['rangeStart', 'rangeEnd', 'rangeStep']) {
      const original = await page.$eval('#' + field, el => el.value);
      await page.locator('#' + field).fill('letters');
      await page.$eval('#generateChartBtn', el => el.click());
      const error = await page.$eval('#chartInputError', el => ({ hidden: el.hidden, text: el.textContent }));
      assert.equal(error.hidden, false);
      assert.match(error.text, lang ? /Saisissez des nombres valides/ : /Enter valid numbers/);
      assert.equal(await page.$eval('#chartResultsWrapper', el => getComputedStyle(el).display), 'none');
      assert.equal(await page.$eval('#' + field, el => el.getAttribute('aria-invalid')), 'true');
      await page.locator('#' + field).fill(original);
      await page.$eval('#generateChartBtn', el => el.click());
      assert.equal(await page.$eval('#chartInputError', el => el.hidden), true);
      assert.notEqual(await page.$eval('#chartResultsWrapper', el => getComputedStyle(el).display), 'none');
    }
    await page.close();
    console.log(`PASS chart validation ${lang || 'en'} ${width}`);
  }
} finally {
  await browser.close();
}
