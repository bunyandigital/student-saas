import puppeteer from 'puppeteer-core';
const API = 'http://localhost:3000/api/v1';
const BASE = 'http://localhost:5173';
const auth = await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@student-saas.local', password: 'Demo@12345' }) }).then((r) => r.json());
const H = { Authorization: 'Bearer ' + auth.accessToken, 'Content-Type': 'application/json' };
const first = await fetch(API + '/students?limit=1', { headers: H }).then((r) => r.json());
console.log('TOTAL_BEFORE', first.total);
const groups = await fetch(API + '/class-groups', { headers: H }).then((r) => r.json());
const groupId = groups.items[0].id;
const created = [];
for (let i = 1; i <= 12 && first.total + created.length < 26; i += 1) {
  const res = await fetch(API + '/students', { method: 'POST', headers: H, body: JSON.stringify({ fullName: 'طالب اختبار الترقيم ' + i, classGroupId: groupId, guardian: { fullName: 'ولي أمر اختبار ' + i } }) });
  if (res.ok) created.push((await res.json()).id);
}
console.log('CREATED', created.length);
const after = await fetch(API + '/students?limit=1', { headers: H }).then((r) => r.json());
console.log('TOTAL_AFTER', after.total);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
await page.evaluate((t) => localStorage.setItem('student-saas-token', t), auth.accessToken);
await page.goto(BASE + '/students', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 1500));
const pager = await page.evaluate(() => {
  const el = document.querySelector('.pager');
  return el ? { text: el.textContent.trim(), prevDisabled: el.querySelector('button').disabled } : null;
});
console.log('PAGER', JSON.stringify(pager));
await page.screenshot({ path: '/tmp/shots/review-students-pager.png' });
await page.evaluate(() => { const btns = [...document.querySelectorAll('.pager button')]; btns[btns.length - 1].click(); });
await new Promise((r) => setTimeout(r, 1200));
const page2 = await page.evaluate(() => {
  const el = document.querySelector('.pager');
  return { text: el ? el.textContent.trim() : null, rows: document.querySelectorAll('tbody tr').length };
});
console.log('PAGE2', JSON.stringify(page2));
await page.screenshot({ path: '/tmp/shots/review-students-pager-page2.png' });
await browser.close();
for (const id of created) await fetch(API + '/students/' + id, { method: 'DELETE', headers: H }).catch(() => undefined);
const finalTotal = await fetch(API + '/students?limit=1', { headers: H }).then((r) => r.json());
console.log('TOTAL_FINAL', finalTotal.total);
