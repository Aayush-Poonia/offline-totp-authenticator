// Serves the production build, drives it in a real Chromium, and verifies the
// app end to end: add accounts (manual + otpauth URL), codes match an
// independently computed HMAC-SHA1 TOTP, copy/search/show-secret/delete work,
// then takes viewport-only screenshots (desktop 1280x800, mobile 390x844).
const { chromium } = require('playwright-core');
const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');

const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const PORT = 4175, URL = `http://127.0.0.1:${PORT}/`;
const wait = () => new Promise((res, rej) => { const t = Date.now(); const tick = () => require('http').get(URL, r => { r.resume(); res(); }).on('error', () => Date.now() - t > 20000 ? rej(new Error('no server')) : setTimeout(tick, 300)); tick(); });

// Independent TOTP (Node crypto, not the app's code) for cross-checking.
function totp(secretB32, timeMs) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0; const bytes = [];
  for (const ch of secretB32.replace(/=+$/, '')) {
    value = (value << 5) | alphabet.indexOf(ch); bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >> bits) & 0xff); }
  }
  const counter = Math.floor(timeMs / 1000 / 30);
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', Buffer.from(bytes)).update(msg).digest();
  const o = h[h.length - 1] & 0x0f;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** 6).padStart(6, '0');
}

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', path.join(__dirname, 'dist')], { cwd: __dirname, stdio: 'ignore' });
  await wait();
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const external = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', e => console.log('page error:', e.message));
    page.on('request', r => { const u = r.url(); if (!u.startsWith(URL)) external.push(u); });
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Add an account');

    // 1. Add a demo account manually (DEMO secret only)
    await page.getByPlaceholder('GitHub — aayushpoonia10').fill('GitHub (demo)');
    await page.getByPlaceholder('GitHub', { exact: true }).fill('GitHub');
    await page.getByPlaceholder('JBSW Y3DP EHPK 3PXP').fill('JBSWY3DPEHPK3PXP');
    await page.getByText('+ Add account').click();
    await page.waitForSelector('text=GitHub (demo)');

    // 2. Add a second demo account via otpauth:// URL
    await page.getByRole('tab', { name: 'Paste otpauth:// URL' }).click();
    await page.getByPlaceholder(/otpauth:\/\/totp/).fill('otpauth://totp/DemoBank:demo-user?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=DemoBank');
    await page.getByText('+ Add from URL').click();
    await page.waitForSelector('text=demo-user');

    // 3. Invalid secret must be rejected with an error
    await page.getByRole('tab', { name: 'Manual entry' }).click();
    await page.getByPlaceholder('GitHub — aayushpoonia10').fill('Bad Demo');
    await page.getByPlaceholder('JBSW Y3DP EHPK 3PXP').fill('NOT-BASE32!!!');
    await page.getByText('+ Add account').click();
    await page.waitForSelector('text=not valid Base32');
    console.log('Invalid secret rejected: true');

    // 4. Live codes match the independent implementation (allow either adjacent window)
    const shown = await page.locator('.account .code').first().innerText();
    const shownDigits = shown.replace(/\D/g, '');
    const now = Date.now();
    const expected = new Set([totp('JBSWY3DPEHPK3PXP', now), totp('JBSWY3DPEHPK3PXP', now - 30000), totp('JBSWY3DPEHPK3PXP', now + 30000)]);
    console.log('Live code in browser:', shownDigits, '| matches independent TOTP:', expected.has(shownDigits));
    if (!expected.has(shownDigits)) throw new Error('live code mismatch');

    // 5. Copy on click
    await page.locator('.account .code-block').first().click();
    await page.waitForSelector('text=copied');
    console.log('Copy on tap: true');

    // 6. Show secret reveals it, localStorage holds accounts only (no codes sent anywhere)
    await page.locator('.account .icon-btn').first().click();
    await page.waitForSelector('text=Secret: JBSW Y3DP EHPK 3PXP');
    const stored = await page.evaluate(() => localStorage.getItem('offline-totp-authenticator:v1'));
    console.log('localStorage has 2 accounts:', JSON.parse(stored).length === 2);
    console.log('No external network requests:', external.length === 0, external);

    // 7. Search filters
    await page.getByPlaceholder('Search accounts').fill('demobank');
    await page.waitForSelector('text=demo-user');
    const visible = await page.locator('.account').count();
    console.log('Search filters to 1 account:', visible === 1);
    await page.getByPlaceholder('Search accounts').fill('');

    // 8. Delete with confirm
    await page.locator('.account .icon-btn.danger').first().click();
    await page.getByText('Delete?').click();
    await page.waitForTimeout(500);
    console.log('Delete removes account:', (await page.locator('.account').count()) === 1);
    // re-add it so the screenshot shows 2 accounts
    await page.getByPlaceholder('GitHub — aayushpoonia10').fill('GitHub (demo)');
    await page.getByPlaceholder('GitHub', { exact: true }).fill('GitHub');
    await page.getByPlaceholder('JBSW Y3DP EHPK 3PXP').fill('JBSWY3DPEHPK3PXP');
    await page.getByText('+ Add account').click();
    await page.waitForSelector('text=GitHub (demo)');

    await page.locator('.accounts').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(__dirname, 'screenshot-desktop.png') });

    // Mobile viewport — fresh context, same localStorage is empty there, so add one demo account quickly
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const mob = await mobCtx.newPage();
    mob.on('pageerror', e => console.log('mobile page error:', e.message));
    await mob.goto(URL, { waitUntil: 'networkidle' });
    await mob.getByPlaceholder('GitHub — aayushpoonia10').fill('GitHub (demo)');
    await mob.getByPlaceholder('GitHub', { exact: true }).fill('GitHub');
    await mob.getByPlaceholder('JBSW Y3DP EHPK 3PXP').fill('JBSWY3DPEHPK3PXP');
    await mob.getByText('+ Add account').click();
    await mob.waitForSelector('text=GitHub (demo)');
    await mob.getByRole('tab', { name: 'Paste otpauth:// URL' }).click();
    await mob.getByPlaceholder(/otpauth:\/\/totp/).fill('otpauth://totp/DemoBank:demo-user?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=DemoBank');
    await mob.getByText('+ Add from URL').click();
    await mob.waitForSelector('text=demo-user');
    await mob.getByRole('tab', { name: 'Manual entry' }).click();
    await mob.locator('.accounts').scrollIntoViewIfNeeded();
    await mob.waitForTimeout(1200);
    await mob.screenshot({ path: path.join(__dirname, 'screenshot-mobile.png') });
    console.log('ALL BROWSER TESTS DONE');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error('TEST FAILED:', e); process.exit(1); });
