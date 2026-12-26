import puppeteer from 'puppeteer-core';
const API = 'http://localhost:3000/api/v1';
const BASE = 'http://localhost:5173';
const auth = await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'demo@student-saas.local', password: 'Demo@12345' }) }).then((r) => r.json());
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// login page
await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
const loginA11y = await page.evaluate(() => ({
  labelsFor: document.querySelectorAll('label[for]').length,
  inputs: document.querySelectorAll('input').length,
  inputsWithId: document.querySelectorAll('input[id]').length,
  title: document.title,
}));
console.log('LOGIN', JSON.stringify(loginA11y));

await page.evaluate((t) => localStorage.setItem('student-saas-token', t), auth.accessToken);
await page.goto(BASE + '/students', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 800));
// open the create-student modal
const clicked = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('طالب جديد'));
  if (btn) { btn.click(); return true; } return false;
});
await new Promise((r) => setTimeout(r, 600));
const modalA11y = await page.evaluate(() => ({
  clicked: !!document.querySelector('.modal'),
  labelsFor: document.querySelectorAll('.modal label[for]').length,
  fields: document.querySelectorAll('.modal input, .modal select').length,
  fieldsWithId: document.querySelectorAll('.modal input[id], .modal select[id]').length,
  focusedTag: document.activeElement?.tagName,
}));
console.log('MODAL', clicked, JSON.stringify(modalA11y));
await page.screenshot({ path: '/tmp/shots/review-student-modal.png' });

// keyboard: tab from top should reach the skip link first
await page.goto(BASE + '/students', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 600));
await page.keyboard.press('Tab');
const firstFocus = await page.evaluate(() => document.activeElement?.className + '|' + document.activeElement?.textContent);
console.log('FIRST_TAB', firstFocus);
console.log('CONSOLE_ERRORS', errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
