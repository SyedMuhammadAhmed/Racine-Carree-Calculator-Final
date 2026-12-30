import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const inputs = ['72', '144', '2/3', '9/16', '2.25', '2,25', '-16'];
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4321/', { waitUntil: 'networkidle0' });
    const content = await page.evaluate(() => ({
      h1: [...document.querySelectorAll('h1')].map(x => x.textContent.trim()),
      title: document.title,
      description: document.querySelector('meta[name=description]').content,
      canonical: document.querySelector('link[rel=canonical]').href,
      hreflang: [...document.querySelectorAll('link[hreflang]')].map(x => x.hreflang),
      headings: [...document.querySelectorAll('.article-copy h2')].map(x => x.textContent),
      faqs: [...document.querySelectorAll('.article-copy h3')].slice(-5).map(x => [x.textContent, x.nextElementSibling.textContent]),
      schema: [...document.querySelectorAll('script[type="application/ld+json"]')].map(x => JSON.parse(x.textContent)).find(x => x['@type'] === 'FAQPage'),
      related: [...document.querySelectorAll('.article-copy a')].map(x => x.getAttribute('href')),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      oldToc: Boolean(document.querySelector('.toc-container')),
    }));
    assert.deepEqual(content.h1, ['Racine Carrée (Square Root) Calculator']);
    assert.equal(content.title, 'Racine Carrée (Square Root) Calculator: √72 = 6√2');
    assert.equal(content.description, 'Find square roots with simplified radicals, decimal answers and steps. Try fractions, decimals and negative numbers. Free, no sign-up.');
    assert.equal(content.canonical, 'https://www.racinecarreecalculatorr.com/');
    assert.deepEqual(content.hreflang.sort(), ['en','fr','x-default']);
    assert.deepEqual(content.schema.mainEntity.map(x => [x.name, x.acceptedAnswer.text]), content.faqs);
    assert.equal(content.overflow, false);
    assert.equal(content.oldToc, false);
    assert.equal(content.headings.length, 9);
    assert.ok(content.related.includes('/square-root-chart/'));
    const results = [];
    for (const input of inputs) {
      await page.locator('#sqrtInput').fill(input);
      await page.locator('#sqrtCalcBtn').click();
      await page.waitForSelector('#sqrtResult.has-result');
      results.push(await page.evaluate(input => ({
        input,
        answer: document.querySelector('#sqrtResult .result-answer')?.textContent.trim().replace(/\s+/g, ' '),
        simplified: document.querySelector('#sqrtResult .result-simplified-banner strong')?.textContent.trim() || null,
        text: document.querySelector('#sqrtResult').innerText,
      }), input));
    }
    assert.deepEqual(results.map(r => r.answer?.split(' ')[0]), ['8.48528137424', '12', '0.816496580928', '0.75', '1.5', '1.5', '4i']);
    assert.equal(results[0].simplified, '6√2');
    assert.equal(results[2].simplified, null);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ viewport, results }, null, 2));
    await page.close();
  }
} finally {
  await browser.close();
}
