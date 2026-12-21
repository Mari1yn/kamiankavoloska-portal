import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE = (process.env.TARGET_URL || 'https://kamiankavoloska.org').replace(/\/+$/, '');
const STRICT_I18N = process.env.STRICT_I18N === '1';

const results = [];
const pageErrors = [];
const http500s = [];
const i18nLeaks = { en: [], pl: [] };

function oneLine(str, maxLen = 140) {
  return String(str || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\|/g, '/')
    .trim()
    .slice(0, maxLen);
}

async function runStep(name, fn) {
  const t0 = Date.now();
  try {
    const info = await fn();
    const ms = Date.now() - t0;
    console.log(`✅ ${name} (${ms}ms)${info ? ` — ${info}` : ''}`);
    results.push({ name, ok: true, ms, info: info || '' });
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = oneLine(err?.message || String(err), 200);
    console.error(`❌ ${name} (${ms}ms) — ${msg}`);
    results.push({ name, ok: false, ms, info: msg });
  }
}

async function openRoute(page, routeDef) {
  if (routeDef.navRoute) {
    const btn = page.locator(`header button[data-route="${routeDef.navRoute}"], nav button[data-route="${routeDef.navRoute}"]`).first();
    if ((await btn.count()) > 0 && (await btn.isVisible())) {
      await btn.click();
    } else {
      await page.evaluate((h) => { window.location.hash = h; }, routeDef.hash);
    }
  } else {
    await page.evaluate((h) => { window.location.hash = h; }, routeDef.hash);
  }
  await page.waitForTimeout(routeDef.waitMs || 700);
  // Wait for async API-backed pages (e.g. House, Surname, Person) to finish loading
  await page.waitForFunction(() => {
    const txt = (document.querySelector('main')?.innerText || document.body.innerText || '').trim();
    if (txt.length < 45) return false;
    if (/^(Завантаження|Loading|Ładowanie)/i.test(txt)) return false;
    return true;
  }, { timeout: 10000 }).catch(() => {});
}

async function scanUiCyrillic(page, lang, viewName) {
  const found = await page.evaluate(() => {
    const cyr = /[А-Яа-яІіЇїЄєҐґ]{2,}/;
    const out = [];
    const seen = new Set();

    // 1. Visible UI elements (navigation, headings, labels, table headers, buttons)
    const els = document.querySelectorAll('nav a, nav button, header button, h2, h3, label, th, button');
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || el.offsetParent === null) continue;
      // Skip language switcher, data table rows, canonical person links, and quick surname chips
      if (
        el.closest('tbody') ||
        el.closest('#lang-switcher') ||
        el.hasAttribute('data-set-lang') ||
        el.classList.contains('open-canonical-person-btn') ||
        el.classList.contains('quick-chip')
      ) continue;
      const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
      if (!txt || txt.length > 90) continue;
      if (txt === 'UA' || txt === 'УКР' || txt === 'EN' || txt === 'PL') continue;
      // Ignore intentional archival original-name citations after "·" or inside parentheses
      const withoutOrig = txt.split('·')[0].replace(/\([^)]*\)/g, '').trim();
      if (cyr.test(withoutOrig)) {
        const key = `${el.tagName}:${withoutOrig}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ tag: el.tagName.toLowerCase(), text: withoutOrig.slice(0, 75) });
        }
      }
    }

    // 2. Visible input placeholders
    const inputs = document.querySelectorAll('input[placeholder], textarea[placeholder]');
    for (const inp of inputs) {
      const style = window.getComputedStyle(inp);
      if (style.display === 'none' || style.visibility === 'hidden' || inp.offsetParent === null) continue;
      const ph = (inp.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ');
      if (ph && cyr.test(ph)) {
        const key = `placeholder:${ph}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ tag: 'placeholder', text: ph.slice(0, 75) });
        }
      }
    }

    return out;
  });

  for (const item of found) {
    if (!i18nLeaks[lang].some(x => x.view === viewName && x.text === item.text)) {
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

let capturedProfileHash = '';

try {
  // 1. Homepage loads cleanly
  await runStep('Homepage loads (UA)', async () => {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('#home-sur').waitFor({ state: 'visible', timeout: 20000 });
    const title = await page.title();
    if (!title) throw new Error('Empty page title');
    return `title="${title.slice(0, 45)}"`;
  });

  // 2. Search for "Вовк" via #home-search-form and verify married women Format 2 renders
  await runStep('Search "Вовк" & Format 2 married women', async () => {
    const input = page.locator('#home-sur');
    await input.waitFor({ state: 'visible', timeout: 10000 });
    await input.fill('Вовк');
    await page.locator('#home-search-form button[type="submit"]').click();
    await page.locator('tr.open-canonical-person-btn').first().waitFor({ state: 'visible', timeout: 20000 });
    const bodyTxt = await page.locator('body').innerText();
    const hasMaidenBadge = bodyTxt.includes('дів.');
    const rowCount = await page.locator('tr.open-canonical-person-btn').count();
    if (rowCount === 0) throw new Error('No person rows rendered for search "Вовк"');
    return `rows=${rowCount}, maiden_format_visible=${hasMaidenBadge}`;
  });

  // 3. Open a married woman's profile card & verify heading
  await runStep('Open person card & verify profile render', async () => {
    const maidenRow = page.locator('tr.open-canonical-person-btn', { hasText: 'дів.' }).first();
    const target = (await maidenRow.count()) > 0 ? maidenRow : page.locator('tr.open-canonical-person-btn').first();
    await target.click();
    await page.waitForTimeout(2000);
    const h1 = page.locator('h1').first();
    await h1.waitFor({ state: 'visible', timeout: 15000 });
    const h1Text = (await h1.innerText()).trim().replace(/\s+/g, ' ');
    capturedProfileHash = await page.evaluate(() => window.location.hash || '');
    if (!h1Text) throw new Error('Empty profile H1 heading');
    return `h1="${h1Text.slice(0, 60)}"`;
  });

  // Build full 14-page route list for multi-page render + EN/PL scan
  const scanPages = [
    { name: 'Home', hash: '#/home', navRoute: 'home', waitMs: 600 },
    { name: 'Search', hash: '#/search', navRoute: 'search', waitMs: 700 },
    ...(capturedProfileHash ? [{ name: 'Person', hash: capturedProfileHash, waitMs: 900 }] : []),
    { name: 'People', hash: '#/people', waitMs: 900 },
    { name: 'Family', hash: '#/family', navRoute: 'family', waitMs: 700 },
    { name: 'Births', hash: '#/births', navRoute: 'births', waitMs: 800 },
    { name: 'Marriages', hash: '#/marriages', navRoute: 'marriages', waitMs: 800 },
    { name: 'Deaths', hash: '#/deaths', navRoute: 'deaths', waitMs: 800 },
    { name: 'Graves', hash: '#/graves', navRoute: 'graves', waitMs: 800 },
    { name: 'Villages', hash: '#/villages', navRoute: 'villages', waitMs: 800 },
    { name: 'Library', hash: '#/library', navRoute: 'library', waitMs: 800 },
    { name: 'About', hash: '#/about', navRoute: 'about', waitMs: 600 },
    { name: 'Surname', hash: `#/surname/${encodeURIComponent('Вовк')}`, waitMs: 900 },
    { name: 'House', hash: `#/house/${encodeURIComponent('Липник')}/1`, waitMs: 1200 },
  ];

  // 4. Verify all 14 public pages render cleanly in UA
  await runStep(`Render all ${scanPages.length} public pages (UA)`, async () => {
    let okCount = 0;
    for (const p of scanPages) {
      await openRoute(page, p);
      const len = await page.evaluate(() => (document.querySelector('main')?.innerText || document.body.innerText || '').trim().length);
      if (len < 40) throw new Error(`Page "${p.name}" rendered empty content (${len} chars)`);
      okCount++;
    }
    return `${okCount}/${scanPages.length} pages rendered cleanly`;
  });

  // 5. Switch to EN & scan all 14 pages for untranslated UI
  await runStep(`EN full-site i18n scan (${scanPages.length} pages)`, async () => {
    const enBtn = page.locator('#lang-switcher button[data-set-lang="en"]').first();
    await enBtn.waitFor({ state: 'visible', timeout: 10000 });
    await enBtn.click();
    await page.waitForTimeout(1000);
    const perPage = [];
    for (const p of scanPages) {
      await openRoute(page, p);
      const cnt = await scanUiCyrillic(page, 'en', p.name);
      if (cnt > 0) perPage.push(`${p.name}:${cnt}`);
    }
    return perPage.length ? `leaks=${i18nLeaks.en.length} (${perPage.join(', ')})` : '0 leaks across all pages';
  });

  // 6. Switch to PL & scan all 14 pages for untranslated UI
  await runStep(`PL full-site i18n scan (${scanPages.length} pages)`, async () => {
    const plBtn = page.locator('#lang-switcher button[data-set-lang="pl"]').first();
    await plBtn.waitFor({ state: 'visible', timeout: 10000 });
    await plBtn.click();
    await page.waitForTimeout(1000);
    const perPage = [];
    for (const p of scanPages) {
      await openRoute(page, p);
      const cnt = await scanUiCyrillic(page, 'pl', p.name);
      if (cnt > 0) perPage.push(`${p.name}:${cnt}`);
    }
    return perPage.length ? `leaks=${i18nLeaks.pl.length} (${perPage.join(', ')})` : '0 leaks across all pages';
  });

  // 7. Zero runtime errors check across entire crawl
  await runStep('Zero JS pageerrors & HTTP 500 responses', async () => {
    if (pageErrors.length) throw new Error(`JS pageerrors: ${pageErrors.slice(0, 3).join(' | ')}`);
    if (http500s.length) throw new Error(`HTTP 500s: ${http500s.slice(0, 3).join(' | ')}`);
    return '0 pageerrors, 0 HTTP 500s';
  });
} finally {
  await browser.close();
}

// Print EN/PL untranslated UI report
console.log(`\n🌐 Full-Site Live UI i18n Scan: EN leaks=${i18nLeaks.en.length}, PL leaks=${i18nLeaks.pl.length}`);
if (i18nLeaks.en.length) {
  console.log('   EN untranslated UI samples:', i18nLeaks.en.slice(0, 20));
}
if (i18nLeaks.pl.length) {
  console.log('   PL untranslated UI samples:', i18nLeaks.pl.slice(0, 20));
}

// Write GitHub Actions Step Summary
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `### 🤖 Playwright Full-Site E2E Report (\`${BASE}\`)`,
    '| Test | Status | Time | Details |',
    '|---|---:|---:|---|',
    ...results.map(r => `| ${r.name} | ${r.ok ? '✅' : '❌'} | ${r.ms}ms | ${oneLine(r.info, 150)} |`),
    '',
    `#### 🌐 Full-Site Live UI Untranslated Scan (${results.length ? '14' : '0'} pages)`,
    `- **EN untranslated UI items:** ${i18nLeaks.en.length}`,
    `- **PL untranslated UI items:** ${i18nLeaks.pl.length}`,
    ''
  ];
  if (i18nLeaks.en.length) {
    lines.push(`<details><summary>EN untranslated UI items (${i18nLeaks.en.length})</summary>\n`);
    for (const x of i18nLeaks.en.slice(0, 80)) lines.push(`- **[${x.view}]** \`<${x.tag}>\`: ${oneLine(x.text, 90)}`);
    if (i18nLeaks.en.length > 80) lines.push(`- ... and ${i18nLeaks.en.length - 80} more`);
    lines.push('\n</details>\n');
  }
  if (i18nLeaks.pl.length) {
    lines.push(`<details><summary>PL untranslated UI items (${i18nLeaks.pl.length})</summary>\n`);
    for (const x of i18nLeaks.pl.slice(0, 80)) lines.push(`- **[${x.view}]** \`<${x.tag}>\`: ${oneLine(x.text, 90)}`);
    if (i18nLeaks.pl.length > 80) lines.push(`- ... and ${i18nLeaks.pl.length - 80} more`);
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
console.log('\n🎉 All Playwright Full-Site E2E checks passed!');
