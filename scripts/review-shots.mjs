import puppeteer from 'puppeteer-core';
const API = 'http://localhost:3000/api/v1';
const BASE = 'http://localhost:5173';
const auth = await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@student-saas.local', password: 'Demo@12345' }) }).then((r) => r.json());
if (!auth.accessToken) { console.log('LOGIN FAILED', JSON.stringify(auth)); process.exit(1); }
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const pages = [['/', 'dashboard'], ['/students', 'students'], ['/attendance', 'attendance'], ['/settings', 'settings'], ['/payments', 'payments']];
for (const v of [{ w: 1280, h: 900, tag: 'desktop' }, { w: 390, h: 844, tag: 'mobile' }]) {
  const page = await browser.newPage();
  await page.setViewport({ width: v.w, height: v.h });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await page.evaluate((t) => localStorage.setItem('student-saas-token', t), auth.accessToken);
  for (const [path, name] of pages) {
    if (v.tag === 'mobile' && !['/students', '/attendance'].includes(path)) continue;
    await page.goto(BASE + path, { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 1200));
    const title = await page.title();
    await page.screenshot({ path: '/tmp/shots/review-' + name + '-' + v.tag + '.png' });
    console.log(v.tag, path, '→', title);
  }
  if (v.tag === 'desktop') {
    await page.goto(BASE + '/students', { waitUntil: 'networkidle2' });
    const a11y = await page.evaluate(() => ({
      labels: document.querySelectorAll('label[for]').length,
      fields: document.querySelectorAll('input,select,textarea').length,
      labelled: document.querySelectorAll('input[aria-label],select[aria-label],input[id],select[id]').length,
      skip: !!document.querySelector('.skip-link'),
      main: !!document.querySelector('main#main'),
      navs: document.querySelectorAll('nav[aria-label]').length,
    }));
    console.log('A11Y', JSON.stringify(a11y));
  }
  await page.close();
}
await browser.close();
console.log('done');
