import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';

const root = resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let path = resolve(root, '.' + pathname);
    if (!path.startsWith(root + '\\') && !path.startsWith(root + '/') && path !== root) throw Error('path');
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
    res.end(await readFile(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
let checks = 0;
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const prefix of ['', '/fr']) {
      for (const [slug, input, button, result, value, expected] of [
        ['', '#sqrtInput', '#sqrtCalcBtn', '#sqrtResult', '2,25', '1'],
        ['/racine-cubique-calculator', '#cbrtInput', '#cbrtCalcBtn', '#cbrtResult', '-8', '-2'],
        ['/nth-root-calculator', '#nthValue', '#nthCalcBtn', '#nthResult', '81', '3'],
        ['/perfect-square-calculator', '#perfectInput', '#perfectCalcBtn', '#perfectResult', '144,0', '144'],
        ['/perfect-cube-calculator', '#cubeInput', '#cubeCalcBtn', '#cubeResult', '27,0', '27'],
        ['/square-root-chart', '#rangeStart', '#generateChartBtn', '#chartTableBody', '1,5', '1'],
      ]) {
        await page.goto(base + prefix + slug + '/', { waitUntil: 'networkidle0' });
        if (slug === '/nth-root-calculator') {
          await page.locator('#nthDegree').fill('4');
        }
        await page.locator(input).fill(value);
        await page.locator(button).click();
        await page.waitForFunction(selector => Boolean(document.querySelector(selector)?.textContent.trim()), {}, result);
        const output = await page.$eval(result, el => el.textContent);
        assert.ok(output.includes(expected), prefix + slug + ': ' + output.slice(0, 160));
        if (slug === '/square-root-chart') assert.ok(output.includes(prefix ? '1,5' : '1.5'));
        assert.deepEqual(errors, []);
        checks++;
      }
    }
    await page.close();
  }
  console.log('Passed ' + checks + ' desktop/mobile calculator checks.');
} finally {
  await browser.close();
  server.close();
}
