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
  await page.waitForFunction(() => {
    const txt = (document.querySelector('main')?.innerText || document.body.innerText || '').trim();
    if (txt.length < 45) return false;
    if (/^(Завантаження|Loading|Ładowanie)/i.test(txt)) return false;
    return true;
  }, { timeout: 10000 }).catch(() => {});
}

// Deep full-DOM scanner: walks ALL visible text nodes (div/span/p/label/button/h1-h4/th/dt/dd)
// + visible input/textarea placeholders + visible textarea values (e.g. MyHeritage note)
async function scanUiCyrillic(page, lang, viewName, rootSelector = 'body') {
  const found = await page.evaluate((sel) => {
    const cyr = /[А-Яа-яІіЇїЄєҐґ]{2,}/;
    const out = [];
    const seen = new Set();
    const root = document.querySelector(sel) || document.body;

    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      if (el.offsetParent === null && window.getComputedStyle(el).position !== 'fixed') return false;
      const st = window.getComputedStyle(el);
      return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
    }

    function shouldSkipElement(el) {
      if (!el) return true;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'CODE' || tag === 'PRE') return true;
      // Skip language switcher, data tables (archival original rows), canonical person links, and quick surname chips
      if (
        el.closest('#lang-switcher') ||
        el.hasAttribute('data-set-lang') ||
        el.closest('tbody') ||
        el.closest('.archival-orig') ||
        el.closest('[data-no-i18n]') ||
        el.classList.contains('open-canonical-person-btn') ||
        el.classList.contains('quick-chip')
      ) return true;
      return false;
    }

    // 1. Walk EVERY visible text node in the container
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const raw = (node.nodeValue || '').trim().replace(/\s+/g, ' ');
      if (!raw || raw.length > 140 || !cyr.test(raw)) continue;
      const el = node.parentElement;
      if (!el || !isVisible(el) || shouldSkipElement(el)) continue;
      if (raw === 'UA' || raw === 'УКР' || raw === 'EN' || raw === 'PL') continue;
      // Ignore intentional archival original-name citations after "·" or inside parentheses
      const withoutOrig = raw.split('·')[0].replace(/\([^)]*\)/g, '').trim();
      if (!cyr.test(withoutOrig)) continue;
      const tag = el.tagName.toLowerCase();
      const key = `${tag}:${withoutOrig}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ tag, text: withoutOrig.slice(0, 85) });
      }
    }

    // 2. Visible input / textarea placeholders
    for (const inp of root.querySelectorAll('input[placeholder], textarea[placeholder]')) {
      if (!isVisible(inp) || shouldSkipElement(inp)) continue;
      const ph = (inp.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ');
      if (ph && cyr.test(ph)) {
        const key = `placeholder:${ph}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ tag: 'placeholder', text: ph.slice(0, 85) });
        }
      }
    }

    // 3. Visible textarea values (e.g. MyHeritage / GEDCOM generated note)
    for (const ta of root.querySelectorAll('textarea')) {
      if (!isVisible(ta) || shouldSkipElement(ta)) continue;
      const val = (ta.value || '').trim();
      if (!val || !cyr.test(val)) continue;
      for (const line of val.split('\n')) {
        const clean = line.trim();
        if (clean && cyr.test(clean)) {
          const key = `textarea:${clean}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ tag: 'textarea', text: clean.slice(0, 85) });
          }
        }
      }
    }

    return out;
  }, rootSelector);

  for (const item of found) {
    if (!i18nLeaks[lang].some(x => x.view === viewName && x.text === item.text)) {
      i18nLeaks[lang].push({ view: viewName, ...item });
    }
  }
  return found.length;
}

// Scan inner tabs (e.g. AI Assistant) & modals (Report Error, MyHeritage/GEDCOM) on Event page
async function scanEventTabsAndModals(page, lang) {
  let total = 0;

  // Inner tab: AI Assistant on Event page
  const aiTab = page.locator('button[data-ev-tab="ai"], button:has-text("AI"), button:has-text("ШІ")').first();
  if ((await aiTab.count()) > 0 && (await aiTab.isVisible())) {
    await aiTab.click();
    await page.waitForTimeout(500);
    total += await scanUiCyrillic(page, lang, 'Event:AI-Tab', 'main');
    // Return to main act tab
    const actTab = page.locator('button[data-ev-tab="act"]').first();
    if ((await actTab.count()) > 0 && (await actTab.isVisible())) {
      await actTab.click();
      await page.waitForTimeout(300);
    }
  }

  // Modal 1: MyHeritage / GEDCOM modal
  const mhBtn = page.locator('#ev-myheritage-btn, button:has-text("MyHeritage")').first();
  if ((await mhBtn.count()) > 0 && (await mhBtn.isVisible())) {
    await mhBtn.click();
    await page.waitForTimeout(600);
    total += await scanUiCyrillic(page, lang, 'Modal:MyHeritage', '#myheritage-modal, #mh-modal, body');
    const closeBtn = page.locator('#mh-close-btn, #mh-close-btn-bottom, button:has-text("Close"), button:has-text("Zamknij"), button:has-text("Закрити")').first();
    if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible())) {
      await closeBtn.click();
      await page.waitForTimeout(300);
    } else {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
  }

  // Modal 2: Report Error modal
  const repBtn = page.locator('#ev-report-btn, button[data-report-error], button:has-text("Report"), button:has-text("Zgłoś"), button:has-text("Повідомити про помилку")').first();
  if ((await repBtn.count()) > 0 && (await repBtn.isVisible())) {
    await repBtn.click();
    await page.waitForTimeout(500);
    total += await scanUiCyrillic(page, lang, 'Modal:ReportError', '#report-error-modal, body');
    const closeBtn = page.locator('#rem-cancel-btn, #rem-close-btn, button:has-text("Cancel"), button:has-text("Anuluj"), button:has-text("Скасувати")').first();
    if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible())) {
      await closeBtn.click();
      await page.waitForTimeout(300);
    } else {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
  }

  return total;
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
    // Also verify married woman heading on a known married woman (#/person/birth/15966 -> Вовк Євдокія (чол. Клебан))
    await page.goto(`${BASE}/#/person/birth/15966`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const txt = (document.querySelector('h1')?.innerText || '').trim();
      return txt.includes('Вовк') && txt.includes('чол. Клебан');
    }, { timeout: 15000 }).catch(() => {});
    const marriedH1 = await page.evaluate(() => (document.querySelector('h1')?.innerText || '').trim());
    if (!marriedH1.includes('Вовк') || !marriedH1.includes('чол. Клебан')) {
      throw new Error(`Married woman heading missing on #/person/birth/15966: got "${marriedH1}"`);
    }
    return `h1="${h1Text.slice(0, 40)}", marriedH1="${marriedH1.slice(0, 45)}"`;
  });

  // Build comprehensive 18-page route list (including Event grave/birth pages)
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
    { name: 'Event:Grave', hash: '#/event/grave/12', waitMs: 1100, scanEventExtras: true },
    { name: 'Event:Birth', hash: '#/event/birth/1', waitMs: 1100 },
    { name: 'Event:Marriage', hash: '#/event/marriage/1115152', waitMs: 1600 },
    { name: 'Event:Death', hash: '#/event/death/1', waitMs: 1600 },
    { name: 'Villages', hash: '#/villages', navRoute: 'villages', waitMs: 800 },
    { name: 'Library', hash: '#/library', navRoute: 'library', waitMs: 800 },
    { name: 'About', hash: '#/about', navRoute: 'about', waitMs: 600 },
    { name: 'Surname', hash: `#/surname/${encodeURIComponent('Вовк')}`, waitMs: 900 },
    { name: 'House', hash: `#/house/${encodeURIComponent('Липник')}/1`, waitMs: 1200 },
  ];

  // 4. Verify all public pages render cleanly in UA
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

  // 5. Switch to EN & deep-scan all pages + inner tabs + modals
  await runStep(`EN deep full-DOM i18n scan (${scanPages.length} pages + tabs/modals)`, async () => {
    const enBtn = page.locator('#lang-switcher button[data-set-lang="en"]').first();
    await enBtn.waitFor({ state: 'visible', timeout: 10000 });
    await enBtn.click();
    await page.waitForTimeout(1000);
    const perPage = [];
    for (const p of scanPages) {
      await openRoute(page, p);
      let cnt = await scanUiCyrillic(page, 'en', p.name);
      if (p.scanEventExtras) cnt += await scanEventTabsAndModals(page, 'en');
      if (cnt > 0) perPage.push(`${p.name}:${cnt}`);
    }
    return perPage.length ? `leaks=${i18nLeaks.en.length} (${perPage.slice(0, 8).join(', ')})` : '0 leaks across all pages, tabs & modals';
  });

  // 6. Switch to PL & deep-scan all pages + inner tabs + modals
  await runStep(`PL deep full-DOM i18n scan (${scanPages.length} pages + tabs/modals)`, async () => {
    const plBtn = page.locator('#lang-switcher button[data-set-lang="pl"]').first();
    await plBtn.waitFor({ state: 'visible', timeout: 10000 });
    await plBtn.click();
    await page.waitForTimeout(1000);
    const perPage = [];
    for (const p of scanPages) {
      await openRoute(page, p);
      let cnt = await scanUiCyrillic(page, 'pl', p.name);
      if (p.scanEventExtras) cnt += await scanEventTabsAndModals(page, 'pl');
      if (cnt > 0) perPage.push(`${p.name}:${cnt}`);
    }
    return perPage.length ? `leaks=${i18nLeaks.pl.length} (${perPage.slice(0, 8).join(', ')})` : '0 leaks across all pages, tabs & modals';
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
console.log(`\n🌐 Deep Full-DOM Live UI i18n Scan: EN leaks=${i18nLeaks.en.length}, PL leaks=${i18nLeaks.pl.length}`);
if (i18nLeaks.en.length) {
  console.log('   EN untranslated UI samples:', i18nLeaks.en.slice(0, 30));
}
if (i18nLeaks.pl.length) {
  console.log('   PL untranslated UI samples:', i18nLeaks.pl.slice(0, 30));
}

// Write GitHub Actions Step Summary
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `### 🤖 Playwright Deep Full-Site E2E Report (\`${BASE}\`)`,
    '| Test | Status | Time | Details |',
    '|---|---:|---:|---|',
    ...results.map(r => `| ${r.name} | ${r.ok ? '✅' : '❌'} | ${r.ms}ms | ${oneLine(r.info, 150)} |`),
    '',
    `#### 🌐 Deep Full-DOM Live UI Untranslated Scan (18 pages + tabs & modals)`,
    `- **EN untranslated UI items:** ${i18nLeaks.en.length}`,
    `- **PL untranslated UI items:** ${i18nLeaks.pl.length}`,
    ''
  ];
  if (i18nLeaks.en.length) {
    lines.push(`<details><summary>EN untranslated UI items (${i18nLeaks.en.length})</summary>\n`);
    for (const x of i18nLeaks.en.slice(0, 120)) lines.push(`- **[${x.view}]** \`<${x.tag}>\`: ${oneLine(x.text, 95)}`);
    if (i18nLeaks.en.length > 120) lines.push(`- ... and ${i18nLeaks.en.length - 120} more`);
    lines.push('\n</details>\n');
  }
  if (i18nLeaks.pl.length) {
    lines.push(`<details><summary>PL untranslated UI items (${i18nLeaks.pl.length})</summary>\n`);
    for (const x of i18nLeaks.pl.slice(0, 120)) lines.push(`- **[${x.view}]** \`<${x.tag}>\`: ${oneLine(x.text, 95)}`);
    if (i18nLeaks.pl.length > 120) lines.push(`- ... and ${i18nLeaks.pl.length - 120} more`);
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
console.log('\n🎉 All Playwright Deep Full-Site E2E checks passed!');
