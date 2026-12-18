#!/usr/bin/env node
/** Read-only Playwright E2E, i18n Cyrillic-leak & Mobile Overflow Auditor for kamiankavoloska.org */
import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = (process.env.QA_BASE_URL || 'https://kamiankavoloska.org').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (compatible; KamiankaQA/1.0; +https://kamiankavoloska.org)';

async function scanCyrillicLeaks(page) {
  return await page.evaluate(() => {
    const leaks = [];
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue || '').trim();
      if (!txt || txt.length < 2) continue;
      if (!/[А-Яа-яІіЇїЄєҐґ]/.test(txt)) continue;
      const el = node.parentElement;
      if (!el) continue;
      if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      // Ignore raw archival notes that start with "№ у книзі:"
      if (/^№\s+у\s+книзі/i.test(txt)) continue;
      const short = txt.slice(0, 95);
      if (!seen.has(short)) {
        seen.add(short);
        leaks.push(short);
      }
    }
    return leaks.slice(0, 35);
  });
}

const result = {
  base: BASE,
  consoleErrors: [],
  pageErrors: [],
  httpErrors: [],
  uiChecks: [],
  cyrillicLeaks: {},
  mobileOverflow: {}
};

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, userAgent: UA });
  const page = await context.newPage();

  page.on('console', msg => { if (msg.type() === 'error') result.consoleErrors.push(msg.text().slice(0, 220)); });
  page.on('pageerror', err => { result.pageErrors.push(String(err.message || err).slice(0, 220)); });
  page.on('response', resp => {
    if (resp.status() >= 400 && resp.url().includes(new URL(BASE).host)) {
      result.httpErrors.push(`${resp.status()} ${resp.url()}`);
    }
  });

  // 1. Person #36272 timeline & tree checks
  await page.goto(`${BASE}/#/profile/person/36272`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('.ptab-btn', { timeout: 20000 });
  await page.waitForTimeout(800);

  const birthBtn = page.locator('.timeline-search-event-btn[data-open-modal-type="birth"]');
  const deathBtn = page.locator('.timeline-search-event-btn[data-open-modal-type="death"]');
  result.uiChecks.push({ check: '36272 timeline birth placeholder button', ok: await birthBtn.isVisible().catch(() => false) });
  result.uiChecks.push({ check: '36272 timeline death placeholder button', ok: await deathBtn.isVisible().catch(() => false) });

  // Clicking birth placeholder as guest should show toast without crashing (zero pageErrors)
  if (await birthBtn.isVisible().catch(() => false)) {
    await birthBtn.click();
    await page.waitForTimeout(500);
  }

  // Tree tab & report-error button
  await page.locator('button[data-ptab="family"]').click();
  await page.waitForSelector('#family-tree-mount .ft-report-err-btn', { timeout: 15000 }).catch(() => {});
  const flagCount = await page.locator('.ft-report-err-btn').count().catch(() => 0);
  result.uiChecks.push({ check: '36272 tree report-error buttons', ok: flagCount > 0, count: flagCount });
  if (flagCount > 0) {
    await page.locator('.ft-report-err-btn').first().click();
    await page.waitForSelector('#report-error-modal', { timeout: 5000 }).catch(() => {});
    result.uiChecks.push({ check: 'Click tree flag opens report-error-modal', ok: await page.locator('#report-error-modal').isVisible().catch(() => false) });
    await page.locator('#report-error-modal button').first().click().catch(() => {});
  }

  // 2. EN & PL i18n Cyrillic leak scan
  for (const lang of ['en', 'pl']) {
    await page.locator(`button.lang-btn[data-set-lang="${lang}"]`).first().click();
    await page.waitForTimeout(800);
    await page.locator('nav .nav-btn[data-route="home"]').first().click().catch(() => {});
    await page.waitForTimeout(1000);
    result.cyrillicLeaks[`${lang}_home`] = await scanCyrillicLeaks(page);

    await page.goto(`${BASE}/#/profile/person/36272`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('.ptab-btn', { timeout: 20000 });
    await page.locator('button[data-ptab="family"]').click().catch(() => {});
    await page.waitForTimeout(2000);
    result.cyrillicLeaks[`${lang}_person_tree`] = await scanCyrillicLeaks(page);
  }

  // 3. Mobile overflow (390x844)
  await page.locator('button.lang-btn[data-set-lang="ua"]').first().click().catch(() => {});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/#/profile/person/36272`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('.ptab-btn', { timeout: 20000 });
  await page.waitForTimeout(800);
  result.mobileOverflow.person_timeline = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));
} finally {
  await browser.close();
}

const outPath = process.env.QA_BROWSER_REPORT || 'qa_browser_report.json';
fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result, null, 2));

const failedChecks = result.uiChecks.filter(c => !c.ok);
const hasOverflow = Object.values(result.mobileOverflow).some(o => o.scrollWidth > o.clientWidth + 2);
if (result.pageErrors.length || result.httpErrors.length || failedChecks.length || hasOverflow) {
  process.exit(1);
}
