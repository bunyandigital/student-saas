import puppeteer from 'puppeteer-core';

const BASE = process.env.WEB_URL ?? 'http://localhost:5173';
const API = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const OUT = process.env.OUT_DIR ?? '/tmp/shots';

const login = await fetch(API + '/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'demo@student-saas.local', password: 'Demo@12345' }),
}).then((r) => r.json());

if (!login.accessToken) {
  console.error('login failed', login);
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const pages = [
  { path: '/', name: 'dashboard' },
  { path: '/students', name: 'students' },
  { path: '/attendance', name: 'attendance' },
  { path: '/payments', name: 'payments' },
  { path: '/assessments', name: 'assessments' },
  { path: '/sms', name: 'sms' },
  { path: '/settings', name: 'settings' },
];

for (const viewport of [{ w: 390, h: 844, tag: 'mobile' }, { w: 1280, h: 900, tag: 'desktop' }]) {
  const page = await browser.newPage();
  await page.setViewport({ width: viewport.w, height: viewport.h, deviceScaleFactor: 1 });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await page.evaluate((token) => localStorage.setItem('student-saas-token', token), login.accessToken);
  for (const item of pages) {
    await page.goto(BASE + item.path, { waitUntil: 'networkidle2' });
    await new Promise((r) => setTimeout(r, 900));
    await page.screenshot({ path: OUT + '/' + item.name + '-' + viewport.tag + '.png', fullPage: false });
  }
  await page.close();
}

const adminPage = await browser.newPage();
await adminPage.setViewport({ width: 1280, height: 900 });
await adminPage.goto(BASE + '/admin/login', { waitUntil: 'networkidle2' });
await adminPage.evaluate(async (api) => {
  const response = await fetch(api + '/auth/super/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@student-saas.local', password: 'Admin@12345' }),
  });
  const data = await response.json();
  localStorage.setItem('student-saas-admin-token', data.accessToken);
}, API);
await adminPage.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 900));
await adminPage.screenshot({ path: OUT + '/admin-desktop.png' });

await browser.close();
console.log('screenshots done');
