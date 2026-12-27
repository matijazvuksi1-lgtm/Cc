// Check a live deployment on desktop and phone without creating any accounts or sending transactions.
// npm run test:live -- https://your-domain.example
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const url = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(url)) throw new Error('Say which address to test.');
const health = async () => (await fetch(url + '/health')).json();
console.log('before', JSON.stringify(await health()));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
});
const bad = [];
fs.mkdirSync('live', { recursive: true });
async function player(name, phone) {
  const page = await (
    await browser.newContext(
      phone ? { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 400 } },
    )
  ).newPage();
  page.on('pageerror', e => bad.push(name + ': ' + e.message));
  page.on('console', m => m.type() === 'error' && bad.push(name + ': ' + m.text()));
  const t = Date.now();
  await page.goto(url);
  await page.waitForSelector('#play:not([disabled])', { timeout: 120_000 });
  console.log('ok    loaded for', name, 'in', ((Date.now() - t) / 1000).toFixed(1), 'seconds');
  page.setDefaultTimeout(120_000);
  assert.ok(await page.locator('#walletStart').isVisible());
  assert.equal(await page.textContent('#offlineTitle'), 'Play offline');
  await page.screenshot({ path: 'live/' + (phone ? 'phone' : 'computer') + '.png' });
  await page.evaluate(() => {
    if (window.__y) window.__y.ren.render = () => {};
    document.querySelector('#walletStart').click();
  });
  assert.match(await page.textContent('#loginStatus'), /No Solana wallet/);
  await page.evaluate(n => {
    document.querySelector('#nick').value = n;
    document.querySelector('#play').click();
    document.querySelector('#ecoB').click();
  }, name);
  assert.match(await page.textContent('#safe'), /Offline city/);
  assert.equal(await page.evaluate(() => window.__linkedWallet || null), null);
  await page.close();
}
try {
  await player('Tester A');
  await player('Tester B', true);
  console.log('during', JSON.stringify(await health()));
  assert.deepEqual(bad, []);
  console.log('Everything works.');
} finally {
  await browser.close();
}
