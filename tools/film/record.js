// Grava o filme em tempo real com o Chromium do Playwright e informa o deslocamento inicial.
// Uso: node tools/film/record.js <url do film.html> <pasta de saída>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const url = process.argv[2], out = process.argv[3];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: out, size: { width: 1280, height: 720 } } });
  const tStart = Date.now();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  const dur = await page.evaluate((f) => Film.load(f), process.argv[4] || 'film.timed.json');
  await page.waitForTimeout(1500);
  console.log('duração prevista', dur, 's');
  const played = await page.evaluate(() => Film.play());
  const t0 = await page.evaluate(() => window.__t0);
  const video = page.video();
  await ctx.close();
  const vpath = await video.path();
  const info = { video: vpath, offset: (t0 - tStart) / 1000, played, duration: dur, errors };
  fs.writeFileSync(path.join(out, 'record.json'), JSON.stringify(info));
  console.log(JSON.stringify(info));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
