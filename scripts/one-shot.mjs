import puppeteer from 'puppeteer-core';
const API = 'http://localhost:3000/api/v1';
const BASE = 'http://localhost:5173';
const auth = await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@student-saas.local', password: 'Demo@12345' }) }).then((r) => r.json());
const headers = { Authorization: 'Bearer ' + auth.accessToken };
const found = await fetch(API + '/students?search=' + encodeURIComponent('يوسف'), { headers }).then((r) => r.json());
const id = found.items[0].id;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
for (const v of [{ w: 1280, h: 900, tag: 'desktop' }, { w: 390, h: 844, tag: 'mobile' }]) {
  const page = await browser.newPage();
  await page.setViewport({ width: v.w, height: v.h });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await page.evaluate((t) => localStorage.setItem('student-saas-token', t), auth.accessToken);
  await page.goto(BASE + '/students/' + id, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: '/tmp/shots/student-detail-' + v.tag + '.png' });
  await page.close();
}
await browser.close();
console.log('done', id);
