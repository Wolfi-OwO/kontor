// End-to-end flows against a demo instance (DEMO_MODE=1). The demo viewer cannot write, so this is safe on the public demo too.
// Run: E2E_URL=http://localhost:5180 npm run e2e   (default: the public demo). Needs `playwright` installed (npx playwright install chromium).
import { chromium } from 'playwright';

const BASE = (process.env.E2E_URL ?? 'https://demo.kontor.woofi-developments.at').replace(/\/$/, '');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`); };

const browser = await chromium.launch(process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/401|403/.test(m.text())) consoleErrors.push(m.text()); });
const api = (path, init) => page.evaluate(async ([p, i]) => { const r = await fetch(`/api${p}`, i); return { status: r.status, body: await r.text() }; }, [path, init]);

// 1. Sign in with one click.
await page.goto(`${BASE}/`);
await page.getByRole('button', { name: /demo|explore|continue/i }).first().click();
await page.waitForSelector('.demo-note');
check('one-click demo sign-in shows the read-only note', /read-only/i.test(await page.locator('.demo-note').innerText()));

// 2. Every page renders content and no uncaught errors.
for (const [path, heading] of [['/', /dashboard/i], ['/discover', /discover/i], ['/pipeline', /pipeline/i], ['/proposals', /proposals/i], ['/invoices', /invoices/i], ['/payments', /payments/i], ['/projects', /projects/i], ['/followups', /follow/i], ['/assistant', /assistant|ask/i], ['/activity', /activity/i], ['/settings', /settings/i]]) {
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector('main h1, .main h1', { timeout: 8000 }).catch(() => {});
    const h = await page.locator('h1').first().innerText().catch(() => '');
    check(`page ${path} renders its heading`, heading.test(h), `got "${h}"`);
}

// 3. Pipeline lists seeded leads and a lead opens.
await page.goto(`${BASE}/pipeline`);
await page.waitForSelector('a[href^="/leads/"]');
const leads = await page.locator('a[href^="/leads/"]').count();
check('pipeline lists the seeded leads', leads >= 5, `found ${leads}`);
await page.locator('a[href^="/leads/"]').first().click();
await page.waitForURL(/\/leads\//);
check('opening a lead shows its detail page', (await page.locator('h1').first().innerText()).length > 2);

// 4. Read-only: writes and export are refused by the API, not just hidden.
const del = await api('/leads/00000000-0000-0000-0000-000000000000', { method: 'DELETE' });
check('delete is refused for the viewer (403)', del.status === 403, `status ${del.status}`);
const exp = await api('/export.json');
check('data export is refused for the viewer (403)', exp.status === 403, `status ${exp.status}`);

// 5. Account menu: identity, theme switch and the single styled tooltip. The theme buttons are titled on purpose, so this check can never silently skip.
await page.goto(`${BASE}/`);
await page.waitForSelector('.side');
await page.locator('.account-pill').click();
check('account menu shows the signed-in e-mail and role', (await page.locator('.account-mail').innerText()).includes('@') && (await page.locator('.account-head .tag').innerText()).length > 0);
await page.getByRole('radio', { name: 'Light' }).click();
await page.waitForTimeout(300);
check('Light switches the theme and stores the choice', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light' && (await page.evaluate(() => localStorage.getItem('bos-theme'))) === 'light');
await page.getByRole('radio', { name: 'Device' }).click();
check('Device is stored as the preference', (await page.evaluate(() => localStorage.getItem('bos-theme'))) === 'system');
await page.getByRole('radio', { name: 'Dark' }).click();
await page.getByRole('radio', { name: 'Dark' }).hover(); await page.waitForTimeout(700);
check('tooltip appears as the single styled element', (await page.locator('.tip.on').count()) === 1);
await page.keyboard.press('Escape');

// 6. Command palette opens with Ctrl+K (after the app has mounted, or the key goes nowhere).
await page.locator('main, .main').first().click({ position: { x: 5, y: 5 } });
await page.keyboard.press('Control+k');
await page.waitForTimeout(400);
check('command palette opens with Ctrl+K', await page.getByRole('dialog').or(page.locator('.palette')).first().isVisible().catch(() => false));
await page.keyboard.press('Escape');

check('no unexpected console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
