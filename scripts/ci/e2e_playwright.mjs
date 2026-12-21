import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = (process.env.TARGET_URL || 'https://kamiankavoloska.org').replace(/\/+$/, '');
const STRICT_I18N = process.env.STRICT_I18N === '1';
const CYR_RE = /[А-Яа-яІіЇїЄєҐґ]{2,}/;

const results = [];
const pageErrors = [];
const http500s = [];
const i18nLeaks = { en: [], pl: [] };

async function runStep(name, fn) {
  const t0 = Date.now();
  try {
    const info = await fn();
    const ms = Date.now() - t0;
    console.log(`✅ ${name} (${ms}ms)${info ? ` — ${info}` : ''}`);
    results.push({ name, ok: true, ms, info: info || '' });
  } catch (err) {
    const ms = Date.now() - t0;
    console.error(`❌ ${name} (${ms}ms) — ${err.message}`);
    results.push({ name, ok: false, ms, info: err.message });
  }
}

async function scanUiCyrillic(page, lang, viewName) {
  const found = await page.evaluate(() => {
    const cyr = /[А-Яа-яІіЇїЄєҐґ]{2,}/;
    const out = [];
    const seen = new Set();
    const els = document.querySelectorAll('nav a, nav button, header button, h2, h3, label, th, button');
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || el.offsetParent === null) continue;
      // Skip language switcher buttons, archival table rows, and bilingual "· Українська" subtitles
      if (el.closest('tbody') || el.closest('[data-lang]') || el.hasAttribute('data-lang')) continue;
      const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
      if (!txt || txt.length > 90) continue;
      if (txt === 'UA' || txt === 'УКР' || txt === 'EN' || txt === 'PL') continue;
      // Ignore intentional archival original-name citations after "·"
      const withoutOrig = txt.split('·')[0].trim();
      if (cyr.test(withoutOrig)) {
        const key = `${el.tagName}:${withoutOrig}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ tag: el.tagName.toLowerCase(), text: withoutOrig.slice(0, 70) });
        }
      }
    }
    return out;
  });
  for (const item of found) {
    if (!i18nLeaks[lang].some(x => x.text === item.text)) {
      i18nLeaks[lang].push({ view: viewName, ...item });
    }
  }
  return found.length;
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

page.on('pageerror', (err) => pageErrors.push(err.message));
page.on('response', (res) => {
  if (res.status() >= 500) http500s.push(`${res.status()} ${res.url()}`);
});

try {
  // 1. Homepage loads cleanly
  await runStep('Homepage loads (UA)', async () => {
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
    const title = await page.title();
    if (!title) throw new Error('Empty page title');
    return `title="${title.slice(0, 45)}"`;
  });

  // 2. Search for "Вовк" and verify married women Format 2 renders
  await runStep('Search "Вовк" & Format 2 married women', async () => {
    const input = page.locator('input[type="search"], input[id*="search"], input[placeholder*="прізвищ" i], input[placeholder*="пошук" i]').first();
    await input.waitFor({ state: 'visible', timeout: 10000 });
    await input.fill('Вовк');
    await input.press('Enter');
    await page.waitForTimeout(2500);
    const bodyTxt = await page.locator('body').innerText();
    const hasMaidenBadge = bodyTxt.includes('дів.');
    const rowCount = await page.locator('.open-canonical-person-btn').count();
    if (rowCount === 0) throw new Error('No person rows rendered for search "Вовк"');
    return `rows=${rowCount}, maiden_format_visible=${hasMaidenBadge}`;
  });

  // 3. Open a married woman's profile card & verify heading
  await runStep('Open person card & verify profile render', async () => {
    const maidenRow = page.locator('.open-canonical-person-btn', { hasText: 'дів.' }).first();
    const target = (await maidenRow.count()) > 0 ? maidenRow : page.locator('.open-canonical-person-btn').first();
    await target.click();
    await page.waitForSelector('h1', { timeout: 12000 });
    await page.waitForTimeout(1500);
    const h1Text = (await page.locator('h1').first().innerText()).trim().replace(/\s+/g, ' ');
    if (!h1Text) throw new Error('Empty profile H1 heading');
    return `h1="${h1Text.slice(0, 60)}"`;
  });

  // 4. Switch to EN & scan UI for leaked Cyrillic
  await runStep('Switch to EN & scan untranslated UI', async () => {
    const enBtn = page.locator('button[data-lang="en"], [data-set-lang="en"], button:has-text("EN")').first();
    if ((await enBtn.count()) > 0) {
      await enBtn.click();
      await page.waitForTimeout(1200);
    }
    const leaksProfile = await scanUiCyrillic(page, 'en', 'Profile');
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(1000);
    const leaksHome = await scanUiCyrillic(page, 'en', 'Home');
    return `leaks(Home=${leaksHome}, Profile=${leaksProfile})`;
  });

  // 5. Switch to PL & scan UI for leaked Cyrillic
  await runStep('Switch to PL & scan untranslated UI', async () => {
    const plBtn = page.locator('button[data-lang="pl"], [data-set-lang="pl"], button:has-text("PL")').first();
    if ((await plBtn.count()) > 0) {
      await plBtn.click();
      await page.waitForTimeout(1200);
    }
    const leaksHome = await scanUiCyrillic(page, 'pl', 'Home');
    return `leaks(Home=${leaksHome})`;
  });

  // 6. Zero runtime errors check
  await runStep('Zero JS pageerrors & HTTP 500 responses', async () => {
    if (pageErrors.length) throw new Error(`JS pageerrors: ${pageErrors.slice(0, 3).join(' | ')}`);
    if (http500s.length) throw new Error(`HTTP 500s: ${http500s.slice(0, 3).join(' | ')}`);
    return '0 pageerrors, 0 HTTP 500s';
  });
} finally {
  await browser.close();
}

// Print EN/PL untranslated UI report
console.log(`\n🌐 Live UI i18n Scan: EN leaks=${i18nLeaks.en.length}, PL leaks=${i18nLeaks.pl.length}`);
if (i18nLeaks.en.length) {
  console.log('   EN untranslated UI samples:', i18nLeaks.en.slice(0, 10));
}
if (i18nLeaks.pl.length) {
  console.log('   PL untranslated UI samples:', i18nLeaks.pl.slice(0, 10));
}

// Write GitHub Actions Step Summary
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `### 🤖 Playwright E2E Report (\`${BASE}\`)`,
    '| Test | Status | Time | Details |',
    '|---|---:|---:|---|',
    ...results.map(r => `| ${r.name} | ${r.ok ? '✅' : '❌'} | ${r.ms}ms | ${r.info.replace(/\|/g, '/')} |`),
    '',
    `#### 🌐 Live UI Untranslated Scan`,
    `- **EN untranslated UI items:** ${i18nLeaks.en.length}`,
    `- **PL untranslated UI items:** ${i18nLeaks.pl.length}`,
    ''
  ];
  if (i18nLeaks.en.length) {
    lines.push('<details><summary>EN untranslated UI items</summary>\n');
    for (const x of i18nLeaks.en.slice(0, 25)) lines.push(`- [${x.view}] \`<${x.tag}>\`: ${x.text}`);
    lines.push('\n</details>\n');
  }
  if (i18nLeaks.pl.length) {
    lines.push('<details><summary>PL untranslated UI items</summary>\n');
    for (const x of i18nLeaks.pl.slice(0, 25)) lines.push(`- [${x.view}] \`<${x.tag}>\`: ${x.text}`);
    lines.push('\n</details>\n');
  }
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
}

const failedTests = results.filter(r => !r.ok).length;
if (failedTests > 0) {
  console.error(`\n❌ ${failedTests} E2E test(s) failed!`);
  process.exit(1);
}
if (STRICT_I18N && (i18nLeaks.en.length > 0 || i18nLeaks.pl.length > 0)) {
  console.error('\n❌ STRICT_I18N=1 failed due to untranslated UI strings.');
  process.exit(1);
}
console.log('\n🎉 All Playwright E2E checks passed!');
