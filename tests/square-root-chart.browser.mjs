import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const root = resolve('dist');
const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    let file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + '\\') && !file.startsWith(root + '/') && file !== root) throw Error('path');
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    res.setHeader('Content-Type', contentTypes[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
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
  args: ['--no-sandbox'],
});

try {
  await browser.defaultBrowserContext().overridePermissions(base, ['clipboard-read', 'clipboard-write']);
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${base}/square-root-chart/`, { waitUntil: 'networkidle0' });

  const metadata = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.content,
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    hreflang: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(link => link.hreflang),
    h1: [...document.querySelectorAll('h1')].map(item => item.innerText.trim()),
  }));
  assert.equal(metadata.title, 'Square Root Chart 1 to 100, Printable and Custom');
  assert.equal(metadata.description, 'See square roots from 1 to 100 or build your own chart. Choose the range and decimal places, then copy or print it. Free.');
  assert.equal(metadata.canonical, 'https://www.racinecarreecalculatorr.com/square-root-chart/');
  assert.deepEqual(metadata.hreflang.sort(), ['en', 'fr', 'x-default']);
  assert.deepEqual(metadata.h1, ['Square Root Chart and Table Generator']);

  const tableData = await page.evaluate(() => ({
    staticRows: [...document.querySelectorAll('#squareRootStaticTable tbody tr')].map(row => [...row.cells].map(cell => cell.textContent.trim())),
    benchmarkRows: [...document.querySelectorAll('#squareRootBenchmarkTable tbody tr')].map(row => [...row.cells].map(cell => cell.textContent.trim())),
    visibleFaqs: [...document.querySelectorAll('#section-faqs details')].map(item => ({ question: item.querySelector('summary').textContent.trim(), answer: item.querySelector('p').textContent.trim() })),
    schema: JSON.parse([...document.querySelectorAll('script[type="application/ld+json"]')].find(el => el.textContent.includes('FAQPage'))?.textContent || '{}'),
  }));
  assert.equal(tableData.staticRows.length, 100);
  for (const [number, rootText] of tableData.staticRows) {
    const sqrt = Math.sqrt(Number(number));
    assert.equal(rootText, Number.isInteger(sqrt) ? String(sqrt) : sqrt.toFixed(3), `static √${number}`);
  }
  assert.equal(tableData.benchmarkRows.length, 10);
  for (const [number, simplified, rootText] of tableData.benchmarkRows) {
    assert.equal(rootText, Math.sqrt(Number(number)).toFixed(3), `benchmark √${number}`);
    if (number === '300') assert.equal(rootText, '17.321');
    if (number === '700') assert.equal(rootText, '26.458');
    assert.ok(simplified);
  }
  const schemaFaqs = tableData.schema.mainEntity.map(item => ({ question: item.name, answer: item.acceptedAnswer.text }));
  assert.deepEqual(schemaFaqs, tableData.visibleFaqs);

  const generate = async (start, end, step = '1') => {
    await page.locator('#rangeStart').fill(start);
    await page.locator('#rangeEnd').fill(end);
    await page.locator('#rangeStep').fill(step);
    await page.locator('#generateChartBtn').click();
    return page.evaluate(() => [...document.querySelectorAll('#chartTableBody tr')].map(row => [row.cells[0].textContent.trim(), row.cells[1].textContent.trim()]));
  };
  let generated = await page.evaluate(() => ({
    start: document.querySelector('#rangeStart').value,
    end: document.querySelector('#rangeEnd').value,
    count: document.querySelectorAll('#chartTableBody tr').length,
    total: document.querySelector('#statTotalCount').textContent.trim(),
    emptyState: getComputedStyle(document.querySelector('#chartEmptyState')).display,
  }));
  assert.deepEqual(generated, { start: '1', end: '100', count: 100, total: '100', emptyState: 'none' });

  for (const [start, end, step, count] of [['1', '100', '1', 100], ['101', '200', '1', 100], ['0', '5', '0.25', 21], ['1', '1000', '1', 1000]]) {
    const rows = await generate(start, end, step);
    assert.equal(rows.length, count, `range ${start}-${end}, step ${step}`);
    for (const [numberText, rootText] of rows) {
      const number = Number(numberText.replaceAll(',', ''));
      const expected = Math.sqrt(number).toFixed(3);
      assert.equal(Number(rootText), Number(expected), `generated √${numberText}`);
    }
  }

  const reversed = await generate('10', '1');
  assert.equal(reversed.length, 25, 'reversed end is normalized to a 25-value range');
  assert.equal(reversed[0][0], '10');
  assert.equal(reversed.at(-1)[0], '34');
  assert.equal(await page.$eval('#rangeEnd', element => element.value), '34');
  assert.equal(await page.$eval('#chartInputNotice', element => element.hidden), false);
  assert.match(await page.$eval('#chartInputNotice', element => element.textContent), /End number changed to 34/);
  const zeroStep = await generate('1', '3', '0');
  assert.deepEqual(zeroStep.map(row => row[0]), ['1', '2', '3']);
  assert.equal(await page.$eval('#rangeStep', element => element.value), '1');
  assert.match(await page.$eval('#chartInputNotice', element => element.textContent), /Step changed to 1/);
  const negativeStart = await generate('-2', '3', '1');
  assert.deepEqual(negativeStart.map(row => row[0]), ['1', '2', '3']);
  assert.equal(await page.$eval('#rangeStart', element => element.value), '1');
  assert.match(await page.$eval('#chartInputNotice', element => element.textContent), /Start number changed to 1/);
  const emptyStart = await generate('', '3', '1');
  assert.deepEqual(emptyStart.map(row => row[0]), ['1', '2', '3']);
  assert.equal(await page.$eval('#rangeStart', element => element.value), '1');
  assert.match(await page.$eval('#chartInputNotice', element => element.textContent), /Start number changed to 1/);

  await page.evaluate(() => { window.print = () => { window.__printCalled = true; }; });
  await page.locator('#printChartBtn').click();
  assert.equal(await page.evaluate(() => window.__printCalled), true, 'print button invokes window.print');
  await generate('1', '3');
  assert.equal(await page.$eval('#chartInputNotice', element => element.hidden), true, 'notice clears on valid input');
  await page.locator('#copyCsvBtn').click();
  await new Promise(resolve => setTimeout(resolve, 300));
  const copyStatus = await page.evaluate(() => ({ label: document.querySelector('#copyCsvBtn span').textContent, clipboard: typeof navigator.clipboard }));
  assert.match(copyStatus.label, /copied/i, `copy action failed: ${JSON.stringify(copyStatus)}`);
  const csv = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(csv, /Number \(n\),Square Root \(√n\)/);
  assert.match(csv, /"1","1\.000"/);
  assert.match(csv, /"3","1\.732"/);

  await page.locator('#rangeStart').fill('1');
  await page.locator('#rangeEnd').fill('100');
  await page.locator('#rangeStep').fill('1');
  await page.locator('#generateChartBtn').click();
  await new Promise(resolve => setTimeout(resolve, 2200));
  await page.addStyleTag({ content: '.seo-article .article-section{content-visibility:visible!important;contain-intrinsic-size:auto!important}' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'artifacts/square-root-chart-desktop.png', fullPage: true });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await mobile.goto(`${base}/square-root-chart/`, { waitUntil: 'networkidle0' });
  await mobile.addStyleTag({ content: '.seo-article .article-section{content-visibility:visible!important;contain-intrinsic-size:auto!important}' });
  const mobileCheck = await mobile.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, total: document.querySelector('#statTotalCount')?.textContent.trim(), h1: document.querySelector('h1')?.innerText.trim() }));
  assert.equal(mobileCheck.overflow, false);
  assert.equal(mobileCheck.total, '100');
  assert.equal(mobileCheck.h1, 'Square Root Chart and Table Generator');
  await mobile.evaluate(() => window.scrollTo(0, 0));
  await mobile.screenshot({ path: 'artifacts/square-root-chart-mobile.png', fullPage: true });

  console.log(JSON.stringify({ pass: true, metadata, staticRowsChecked: tableData.staticRows.length, benchmarksChecked: tableData.benchmarkRows.length, generatedRanges: ['1-100', '101-200', '0-5 by 0.25', '1-1000'], normalizedInvalidInputs: ['start greater than end', 'step 0', 'negative start', 'empty start'], copy: 'PASS', print: 'PASS', desktop: 'PASS', mobile: mobileCheck }, null, 2));
  await mobile.close();
  await page.close();
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
