import puppeteer from 'puppeteer-core';

const BASE = process.env.WEB_URL ?? 'http://localhost:5173';
const API = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const OUT = process.env.OUT_DIR ?? '/tmp/shots';

const auth = await fetch(API + '/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'demo@student-saas.local', password: 'Demo@12345' }),
}).then((r) => r.json());

const headers = { Authorization: 'Bearer ' + auth.accessToken };
const students = await fetch(API + '/students?limit=1', { headers }).then((r) => r.json());
const sessions = await fetch(API + '/attendance/sessions?limit=1', { headers }).then((r) => r.json());
const studentId = students.items?.[0]?.id;
const sessionId = sessions.items?.[0]?.id;

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const shoot = async (path, name, width, height, token) => {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  if (token) await page.evaluate((t) => localStorage.setItem('student-saas-token', t), token);
  await page.goto(BASE + path, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 1000));
  await page.screenshot({ path: OUT + '/' + name + '.png' });
  await page.close();
};

await shoot('/login', 'login-desktop', 1280, 900, null);
if (studentId) await shoot('/students/' + studentId, 'student-detail-desktop', 1280, 900, auth.accessToken);
if (studentId) await shoot('/students/' + studentId, 'student-detail-mobile', 390, 844, auth.accessToken);
if (sessionId) await shoot('/attendance/' + sessionId, 'session-mobile', 390, 844, auth.accessToken);
if (sessionId) await shoot('/attendance/' + sessionId, 'session-desktop', 1280, 900, auth.accessToken);
await shoot('/groups', 'groups-desktop', 1280, 900, auth.accessToken);

await browser.close();
console.log('extra screenshots done', { studentId: Boolean(studentId), sessionId: Boolean(sessionId) });
