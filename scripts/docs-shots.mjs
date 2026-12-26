import puppeteer from 'puppeteer-core';
const BASE = 'http://127.0.0.1:8899';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const targets = [['/changelog/', 'changelog'], ['/', 'index'], ['/decisions/', 'decisions'], ['/testing/', 'testing']];
for (const v of [{ w: 1280, h: 1000, tag: 'desktop' }, { w: 390, h: 844, tag: 'mobile' }]) {
  const page = await browser.newPage();
  await page.setViewport({ width: v.w, height: v.h });
  for (const [path, name] of targets) {
    if (v.tag === 'mobile' && name !== 'changelog') continue;
    const res = await page.goto(BASE + path, { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 500));
    const info = await page.evaluate(() => ({ dir: document.documentElement.dir, title: document.title, h2: [...document.querySelectorAll('h2')].slice(0, 4).map((h) => h.textContent.trim()) }));
    console.log(v.tag, path, res.status(), info.dir, '|', info.title, '|', JSON.stringify(info.h2));
    await page.screenshot({ path: '/tmp/shots/docs-' + name + '-' + v.tag + '.png', fullPage: false });
  }
  await page.close();
}
await browser.close();
