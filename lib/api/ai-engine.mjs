// Extracted from functions/api/[[path]].js (Wave 4 modularization, v25.81.0)
// Gemini API client, quotas, archival note translation, library translation, and AI person context.

import { splitIds } from './search-phonetics.mjs';
import { ensureAnalyticsTables } from './analytics.mjs';
import { loadCanonicalPersonBundle, resolveCanonicalPersonId } from './persons.mjs';

// ============================================================================
// ШІ-ПОМІЧНИК (Google Gemini API Free Tier + D1 кеш + денні ліміти)
// ============================================================================
const LIB_TR_LANG_NAMES = {
  en: 'English',
  pl: 'Polish',
  de: 'German',
  fr: 'French',
  es: 'Spanish',
  it: 'Italian',
  cs: 'Czech',
  sk: 'Slovak',
  pt: 'Portuguese',
  nl: 'Dutch',
  ro: 'Romanian',
  hu: 'Hungarian',
  sv: 'Swedish',
  da: 'Danish',
  no: 'Norwegian',
  fi: 'Finnish',
  lt: 'Lithuanian',
  lv: 'Latvian',
  et: 'Estonian',
  bg: 'Bulgarian',
  hr: 'Croatian',
  sr: 'Serbian',
  el: 'Greek',
  tr: 'Turkish',
  he: 'Hebrew',
  ar: 'Arabic',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese (Simplified)',
  uk: 'Ukrainian',
  ua: 'Ukrainian'
};

function resolveLibraryTargetLang(rawLang, rawLangName) {
  const code = String(rawLang || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16);
  if (!code) return null;
  const known = LIB_TR_LANG_NAMES[code];
  const custom = String(rawLangName || '').trim().replace(/[^\p{L}\p{N}\s()\-]/gu, '').slice(0, 48);
  const name = known || custom || code;
  return { code, name };
}

async function translateLibraryFields(env, fields, targetLangName) {
  const titleIn = String(fields.title || '').trim();
  const subtitleIn = String(fields.subtitle || '').trim();
  const descIn = String(fields.description || '').trim();
  const contentIn = String(fields.content || '').trim().slice(0, 14000);
  if (!titleIn && !descIn && !contentIn) {
    return { title: '', subtitle: '', description: '', content: '', model: '' };
  }
  const systemPrompt = `You are a professional translator for a Ukrainian historical genealogy portal (Kamianka Voloska parish, Galicia, 1784-1938). Translate the provided JSON fields faithfully into natural ${targetLangName}. Preserve dates, archive codes (e.g. ЦДІАЛ ф. 201 / CDIAUL f. 201), proper names, and paragraph breaks (\\n\\n). Leave empty input fields as empty strings. Return ONLY valid JSON with keys: title, subtitle, description, content.`;
  const userPrompt = JSON.stringify({
    title: titleIn,
    subtitle: subtitleIn,
    description: descIn,
    content: contentIn
  });
  const res = await callGeminiApi(env, { systemPrompt, userPrompt, jsonMode: true, maxTokens: 4096, temperature: 0.15 });
  if (!res || !res.text) throw new Error('AI translation unavailable');
  const cleanJson = String(res.text || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(cleanJson);
  } catch (_) {
    throw new Error('AI returned invalid JSON');
  }
  return {
    title: titleIn ? String(parsed.title || titleIn).trim().slice(0, 350) : '',
    subtitle: subtitleIn ? String(parsed.subtitle || subtitleIn).trim().slice(0, 350) : '',
    description: descIn ? String(parsed.description || descIn).trim().slice(0, 2000) : '',
    content: contentIn ? String(parsed.content || contentIn).trim().slice(0, 50000) : '',
    model: res.model || 'gemini-2.5-flash'
  };
}

let _notesTrSchemaReady = false;
async function ensureNotesTranslationsTable(db) {
  if (_notesTrSchemaReady) return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS notes_translations (
    text_hash TEXT PRIMARY KEY,
    src_text TEXT NOT NULL DEFAULT '',
    text_en TEXT NOT NULL DEFAULT '',
    text_pl TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`).run();
  _notesTrSchemaReady = true;
}

async function sha256Hex(str) {
  const buf = new TextEncoder().encode(String(str || ''));
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function quickTranslateSystemNote(txt, lang) {
  // Fast deterministic translation for auto-generated birth-link notes & structured marriage/metric indexer notes
  let out = String(txt || '');
  const orig = out;
  const rules = lang === 'en' ? [
    [/Інформація про запис про народження:\s*/gi, 'Birth record info: '],
    [/Код запису в базі:\s*/gi, 'Record ID: '],
    [/Посилання на скан:\s*/gi, ' | Scan link: '],
    [/Метрична книга:\s*/gi, ' | Metric book: '],
    [/Скан:\s*/gi, ' | Scan p. '],
    [/\(дівоче:\s*/gi, '(née '],
    [/Чоловік:\s*вдівець/gi, 'Groom: widower'],
    [/Чоловік:\s*парубок/gi, 'Groom: bachelor'],
    [/Жінка:\s*вдова/gi, 'Bride: widow'],
    [/Жінка:\s*дівчина/gi, 'Bride: maiden'],
    [/Наречений:\s*вдівець/gi, 'Groom: widower'],
    [/Наречений:\s*парубок/gi, 'Groom: bachelor'],
    [/Наречена:\s*вдова/gi, 'Bride: widow'],
    [/Наречена:\s*дівчина/gi, 'Bride: maiden'],
    [/Батько \(ч\):\s*/gi, 'Father (groom): '],
    [/Мати \(ч\):\s*/gi, 'Mother (groom): '],
    [/Батько \(ж\):\s*/gi, 'Father (bride): '],
    [/Мати \(ж\):\s*/gi, 'Mother (bride): '],
    [/Прим\. \(ч\):\s*/gi, 'Note (groom): '],
    [/Прим\. \(ж\):\s*/gi, 'Note (bride): '],
    [/Прим\.:\s*/gi, 'Note: '],
    [/покійний на час запису/gi, 'deceased at the time of recording'],
    [/покійна на час запису/gi, 'deceased at the time of recording'],
    [/Сумнів:\s*прізвище нареченої нечітке/gi, "Doubt: bride's surname unclear"],
    [/Сумнів:\s*прізвище нареченого нечітке/gi, "Doubt: groom's surname unclear"],
    [/Сумнів:\s*прізвище нечітке/gi, 'Doubt: surname unclear'],
    [/Сумнів:\s*ім['’]я нечітке/gi, 'Doubt: given name unclear'],
    [/Сумнів:\s*дата нечітка/gi, 'Doubt: date unclear'],
    [/Сумнів:\s*/gi, 'Doubt: '],
    [/позашлюбна дитина/gi, 'illegitimate child'],
    [/незаконнонароджена дитина/gi, 'illegitimate child'],
    [/мертвонароджений/gi, 'stillborn (male)'],
    [/мертвонароджена/gi, 'stillborn (female)'],
    [/двійня|близнюки/gi, 'twins'],
    [/причина смерті:\s*/gi, 'cause of death: '],
    [/Батько:\s*/g, 'Father: '],
    [/Мати:\s*/g, 'Mother: '],
    [/\bвдівець\b/gi, 'widower'],
    [/\bвдова\b/gi, 'widow']
  ] : [
    [/Інформація про запис про народження:\s*/gi, 'Informacja o akcie urodzenia: '],
    [/Код запису в базі:\s*/gi, 'Kod wpisu w bazie: '],
    [/Посилання на скан:\s*/gi, ' | Link do skanu: '],
    [/Метрична книга:\s*/gi, ' | Księga metrykalna: '],
    [/Скан:\s*/gi, ' | Skan str. '],
    [/\(дівоче:\s*/gi, '(z domu '],
    [/Чоловік:\s*вдівець/gi, 'Pan młody: wdowiec'],
    [/Чоловік:\s*парубок/gi, 'Pan młody: kawaler'],
    [/Жінка:\s*вдова/gi, 'Panna młoda: wdowa'],
    [/Жінка:\s*дівчина/gi, 'Panna młoda: panna'],
    [/Наречений:\s*вдівець/gi, 'Pan młody: wdowiec'],
    [/Наречений:\s*парубок/gi, 'Pan młody: kawaler'],
    [/Наречена:\s*вдова/gi, 'Panna młoda: wdowa'],
    [/Наречена:\s*дівчина/gi, 'Panna młoda: panna'],
    [/Батько \(ч\):\s*/gi, 'Ojciec (m): '],
    [/Мати \(ч\):\s*/gi, 'Matka (m): '],
    [/Батько \(ж\):\s*/gi, 'Ojciec (ż): '],
    [/Мати \(ж\):\s*/gi, 'Matka (ż): '],
    [/Прим\. \(ч\):\s*/gi, 'Uwaga (m): '],
    [/Прим\. \(ж\):\s*/gi, 'Uwaga (ż): '],
    [/Прим\.:\s*/gi, 'Uwaga: '],
    [/покійний на час запису/gi, 'zmarły w chwili zapisu'],
    [/покійна на час запису/gi, 'zmarła w chwili zapisu'],
    [/Сумнів:\s*прізвище нареченої нечітке/gi, 'Wątpliwość: nazwisko panny młodej nieczytelne'],
    [/Сумнів:\s*прізвище нареченого нечітке/gi, 'Wątpliwość: nazwisko pana młodego nieczytelne'],
    [/Сумнів:\s*прізвище нечітке/gi, 'Wątpliwość: nazwisko nieczytelne'],
    [/Сумнів:\s*ім['’]я нечітке/gi, 'Wątpliwość: imię nieczytelne'],
    [/Сумнів:\s*дата нечітка/gi, 'Wątpliwość: data nieczytelna'],
    [/Сумнів:\s*/gi, 'Wątpliwość: '],
    [/позашлюбна дитина/gi, 'dziecko nieślubne'],
    [/незаконнонароджена дитина/gi, 'dziecko nieślubne'],
    [/мертвонароджений/gi, 'martwo urodzony'],
    [/мертвонароджена/gi, 'martwo urodzona'],
    [/двійня|близнюки/gi, 'bliźnięta'],
    [/причина смерті:\s*/gi, 'przyczyna zgonu: '],
    [/Батько:\s*/g, 'Ojciec: '],
    [/Мати:\s*/g, 'Matka: '],
    [/\bвдівець\b/gi, 'wdowiec'],
    [/\bвдова\b/gi, 'wdowa']
  ];
  for (const [re, rep] of rules) out = out.replace(re, rep);
  return out !== orig ? out : null;
}

async function translateArchivalNotesBatch(db, env, rawTexts, lang, maxNew = 15) {
  const col = lang === 'pl' ? 'text_pl' : 'text_en';
  const unique = [];
  const seen = new Set();
  for (const t of (Array.isArray(rawTexts) ? rawTexts : [])) {
    const s = String(t || '').trim();
    if (!s || s.length > 4000 || seen.has(s)) continue;
    if (!/[А-Яа-яІіЇїЄєҐґ]/.test(s)) continue;
    seen.add(s);
    unique.push(s);
    if (unique.length >= 40) break;
  }
  if (!unique.length) return { translations: {}, pending: 0 };

  await ensureNotesTranslationsTable(db);
  const items = await Promise.all(unique.map(async (text) => ({ text, hash: await sha256Hex(text) })));
  const ph = items.map(() => '?').join(',');
  const existingRes = await db.prepare(`SELECT text_hash, ${col} AS tr FROM notes_translations WHERE text_hash IN (${ph})`)
    .bind(...items.map(i => i.hash)).all();
  const byHash = new Map();
  for (const row of (existingRes.results || [])) {
    if (row.tr && String(row.tr).trim()) byHash.set(row.text_hash, String(row.tr));
  }

  const translations = {};
  const missing = [];
  const quickStmts = [];
  for (const it of items) {
    if (byHash.has(it.hash)) {
      translations[it.text] = byHash.get(it.hash);
    } else {
      const quick = quickTranslateSystemNote(it.text, lang);
      if (quick && !/[А-Яа-яІіЇїЄєҐґ]/.test(quick)) {
        translations[it.text] = quick;
        quickStmts.push(
          db.prepare(`INSERT INTO notes_translations (text_hash, src_text, ${col}, updated_at)
            VALUES (?, ?, ?, datetime('now'))
            ON CONFLICT(text_hash) DO UPDATE SET ${col} = excluded.${col}, updated_at = datetime('now')`)
            .bind(it.hash, it.text, quick)
        );
      } else {
        missing.push(it);
      }
    }
  }
  if (quickStmts.length) {
    try { await db.batch(quickStmts); } catch (_) {}
  }

  const toTranslate = missing.slice(0, maxNew);
  const pending = Math.max(0, missing.length - toTranslate.length);

  if (toTranslate.length) {
    const targetName = lang === 'pl' ? 'Polish' : 'English';
    const systemPrompt = `You translate short Ukrainian archival genealogical notes (from 1784-1938 Galician Greek-Catholic metric books and cemetery records of Kamianka Voloska parish) into clear, natural ${targetName}.
Rules:
1. Preserve exact dates, house numbers, metric book codes (e.g. 298/154), URLs, and Latin/Polish original surname spellings mentioned in quotes or after "у книзі".
2. Transliterate Ukrainian personal names and village names naturally into ${targetName}.
3. Translate genealogical terms accurately (e.g., "Прим. (ч):" -> "${lang === 'pl' ? 'Uwaga (m):' : 'Note (groom):'}", "Прим. (ж):" -> "${lang === 'pl' ? 'Uwaga (ż):' : 'Note (bride):'}", "дім нареченої" -> "${lang === 'pl' ? 'dom panny młodej' : "bride's house"}", "Священник:" -> "${lang === 'pl' ? 'Ksiądz:' : 'Priest:'}", "парох" -> "${lang === 'pl' ? 'proboszcz' : 'parish priest'}").
4. Return ONLY a valid JSON object mapping each string index key ("0", "1", ...) to its translated string.`;
    const payloadObj = {};
    toTranslate.forEach((it, idx) => { payloadObj[String(idx)] = it.text; });
    let aiError = '';
    const fallbacks = {};
    try {
      const res = await callGeminiApi(env, {
        systemPrompt,
        userPrompt: JSON.stringify(payloadObj),
        jsonMode: true,
        maxTokens: 3500,
        temperature: 0.1
      });
      if (res && res.text) {
        let cleanJson = String(res.text).replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
        let parsed;
        try {
          parsed = JSON.parse(cleanJson);
        } catch (_) {
          const mObj = cleanJson.match(/\{[\s\S]*\}/);
          if (mObj) parsed = JSON.parse(mObj[0]);
          else throw new Error('Invalid JSON from AI');
        }
        const stmts = [];
        toTranslate.forEach((it, idx) => {
          const val = Array.isArray(parsed) ? parsed[idx] : (parsed?.[String(idx)] ?? parsed?.[idx]);
          const tr = String(val || '').trim();
          if (tr) {
            translations[it.text] = tr;
            stmts.push(
              db.prepare(`INSERT INTO notes_translations (text_hash, src_text, ${col}, updated_at)
                VALUES (?, ?, ?, datetime('now'))
                ON CONFLICT(text_hash) DO UPDATE SET ${col} = excluded.${col}, updated_at = datetime('now')`)
                .bind(it.hash, it.text, tr)
            );
          }
        });
        if (stmts.length) {
          try { await db.batch(stmts); } catch (_) {}
        }
      }
    } catch (err) {
      aiError = String(err?.message || err || 'AI busy').slice(0, 160);
      // Temporary partial fallback (NOT saved to D1 and NOT cached in browser sessionStorage)
      for (const it of toTranslate) {
        const q = quickTranslateSystemNote(it.text, lang);
        if (q) fallbacks[it.text] = q;
      }
    }
    return { translations, fallbacks, pending, aiError };
  }
  return { translations, fallbacks: {}, pending, aiError: '' };
}

let _aiSchemaReady = false;
async function ensureAiTables(db) {
  if (_aiSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_cache (
      cache_key TEXT PRIMARY KEY,
      kind TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_ai_cache_kind ON ai_cache(kind, created_at)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day TEXT NOT NULL DEFAULT (date('now')),
      user_id INTEGER NOT NULL DEFAULT 0,
      kind TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_ai_usage_day_user ON ai_usage(day, user_id)`)
  ]);
  _aiSchemaReady = true;
}

function getAiConfig(env) {
  const apiKey = String((env && env.GEMINI_API_KEY) || '').trim();
  const model = String((env && env.GEMINI_MODEL) || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const userDailyLimit = Math.max(1, parseInt((env && env.AI_USER_DAILY_LIMIT) || '15', 10) || 15);
  const globalDailyLimit = Math.max(10, parseInt((env && env.AI_GLOBAL_DAILY_LIMIT) || '200', 10) || 200);
  return { apiKey, model, userDailyLimit, globalDailyLimit };
}

async function getAiLimits(db, env) {
  const cfg = getAiConfig(env);
  await ensureAnalyticsTables(db);
  let userDailyLimit = cfg.userDailyLimit;
  let globalDailyLimit = cfg.globalDailyLimit;
  try {
    const rows = await db.prepare("SELECT key, value FROM portal_settings WHERE key IN ('ai_user_daily_limit', 'ai_global_daily_limit')").all();
    for (const r of (rows.results || [])) {
      const n = parseInt(r.value, 10);
      if (r.key === 'ai_user_daily_limit' && n >= 1 && n <= 500) userDailyLimit = n;
      if (r.key === 'ai_global_daily_limit' && n >= 10 && n <= 5000) globalDailyLimit = n;
    }
  } catch {}
  return { ...cfg, userDailyLimit, globalDailyLimit };
}

async function getAiQuotaStatus(db, env, user) {
  const cfg = await getAiLimits(db, env);
  await ensureAiTables(db);
  const gRow = await db.prepare("SELECT COUNT(*) AS c FROM ai_usage WHERE day = date('now')").first();
  const globalUsed = Number(gRow?.c || 0);
  let userUsed = 0;
  if (user && user.id) {
    const uRow = await db.prepare("SELECT COUNT(*) AS c FROM ai_usage WHERE day = date('now') AND user_id = ?").bind(user.id).first();
    userUsed = Number(uRow?.c || 0);
  }
  const isBlocked = !!(user && user.is_blocked);
  const isVip = !!(user && (user.ai_vip || ['owner', 'admin', 'moderator'].includes(user.role)));
  const effUserLimit = isBlocked ? 0 : (isVip ? Math.max(cfg.userDailyLimit, 200) : cfg.userDailyLimit);
  const userRem = Math.max(0, effUserLimit - userUsed);
  const globalRem = Math.max(0, cfg.globalDailyLimit - globalUsed);
  return {
    configured: !!cfg.apiKey,
    model: cfg.model,
    authenticated: !!(user && user.id),
    blocked: isBlocked,
    vip: isVip,
    userUsed,
    limit: effUserLimit,
    globalUsed,
    globalLimit: cfg.globalDailyLimit,
    remaining: (user && user.id && !isBlocked) ? Math.min(userRem, globalRem) : 0
  };
}

async function getAdminAiStats(db, env) {
  const cfg = await getAiLimits(db, env);
  await ensureAiTables(db);
  const [todayRow, weekRow, allRow, cacheRow, byKindRes, topUsersRes] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS c FROM ai_usage WHERE day = date('now')").first(),
    db.prepare("SELECT COUNT(*) AS c FROM ai_usage WHERE day >= date('now', '-6 days')").first(),
    db.prepare("SELECT COUNT(*) AS c FROM ai_usage").first(),
    db.prepare("SELECT COUNT(*) AS c FROM ai_cache").first(),
    db.prepare("SELECT kind, COUNT(*) AS c FROM ai_usage WHERE day = date('now') GROUP BY kind ORDER BY c DESC").all(),
    db.prepare(`
      SELECT u.user_id, COALESCE(usr.name, '') AS name, COALESCE(usr.email, '') AS email, COUNT(*) AS c
      FROM ai_usage u
      LEFT JOIN users usr ON usr.id = u.user_id
      WHERE u.day = date('now')
      GROUP BY u.user_id
      ORDER BY c DESC LIMIT 10
    `).all()
  ]);
  return {
    configured: !!cfg.apiKey,
    model: cfg.model,
    userDailyLimit: cfg.userDailyLimit,
    globalDailyLimit: cfg.globalDailyLimit,
    todayTotal: Number(todayRow?.c || 0),
    weekTotal: Number(weekRow?.c || 0),
    allTimeTotal: Number(allRow?.c || 0),
    cacheCount: Number(cacheRow?.c || 0),
    byKindToday: (byKindRes.results || []).map(r => ({ kind: r.kind || 'other', count: Number(r.c || 0) })),
    topUsersToday: (topUsersRes.results || []).map(r => ({
      userId: Number(r.user_id || 0),
      name: r.name || r.email || `Користувач #${r.user_id}`,
      email: r.email || '',
      count: Number(r.c || 0)
    }))
  };
}

async function consumeAiQuota(db, user, kind) {
  await ensureAiTables(db);
  await db.prepare("INSERT INTO ai_usage (day, user_id, kind) VALUES (date('now'), ?, ?)")
    .bind(user ? user.id : 0, String(kind || '').slice(0, 40)).run();
}

function parseAiJson(rawText) {
  let s = String(rawText || '').trim();
  if (s.startsWith('```')) {
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  }
  try {
    return JSON.parse(s);
  } catch {
    const m = s.match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]); } catch {}
    }
    throw new Error('ШІ повернув неочікуваний формат відповіді. Спробуйте ще раз.');
  }
}

async function callGeminiApi(env, opts) {
  const cfg = getAiConfig(env);
  if (!cfg.apiKey) {
    const e = new Error('ШІ-помічник ще не активовано: адміністратор має додати ключ GEMINI_API_KEY у налаштуваннях Cloudflare Pages (Variables and secrets). Ви можете без обмежень скористатися кнопкою «Скопіювати промпт для свого ШІ».');
    e.status = 422;
    throw e;
  }

  const runAttempt = async (modelName, useThinkingZero) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const userParts = [{ text: String(opts.userPrompt || '') }];
    if (opts.imageBase64 && opts.mimeType) {
      userParts.push({ inlineData: { mimeType: opts.mimeType, data: opts.imageBase64 } });
    }
    if (Array.isArray(opts.images)) {
      for (const im of opts.images) {
        if (im && im.data && im.mimeType) {
          if (im.label) userParts.push({ text: `[Скан: ${im.label}]` });
          userParts.push({ inlineData: { mimeType: im.mimeType, data: im.data } });
        }
      }
    }
    const genCfg = {
      temperature: opts.temperature !== undefined ? opts.temperature : 0.25,
      maxOutputTokens: opts.maxTokens || 2400
    };
    if (opts.jsonMode) {
      genCfg.responseMimeType = 'application/json';
    }
    if (useThinkingZero && /2\.5-flash/i.test(modelName) && !opts.enableThinking) {
      genCfg.thinkingConfig = { thinkingBudget: 0 };
    }
    const payload = {
      contents: [{ role: 'user', parts: userParts }],
      generationConfig: genCfg
    };
    if (opts.systemPrompt) {
      payload.systemInstruction = { parts: [{ text: String(opts.systemPrompt) }] };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
    } catch (fetchErr) {
      const _l = opts?.lang === 'en' ? 'en' : (opts?.lang === 'pl' ? 'pl' : 'ua');
      const timeoutMsg = _l === 'en'
        ? 'Google Gemini API took too long to respond (>35 sec). Please try again.'
        : (_l === 'pl'
          ? 'Google Gemini API odpowiadało zbyt długo (>35 sek.). Spróbuj ponownie.'
          : 'Google Gemini API відповідав занадто довго (>35 сек). Спробуйте натиснути ще раз.');
      const connPrefix = _l === 'en' ? 'Gemini API connection error:' : (_l === 'pl' ? 'Błąd połączenia z Gemini API:' : 'Помилка з’єднання з Gemini API:');
      const e = new Error(fetchErr?.name === 'AbortError'
        ? timeoutMsg
        : `${connPrefix} ${fetchErr?.message || fetchErr}`);
      e.status = 422;
      throw e;
    } finally {
      clearTimeout(timer);
    }
  };

  let activeModel = cfg.model;
  let resp = await runAttempt(activeModel, true);

  // Якщо модель повернула 400 через thinkingConfig — повторюємо без нього
  if (resp.status === 400) {
    const t0 = await resp.clone().text().catch(() => '');
    if (/thinking/i.test(t0)) {
      resp = await runAttempt(activeModel, false);
    }
  }
  // Якщо обрана модель 404 або тимчасово перевантажена (503/429/500) — автоматично перемикаємося на запасну модель
  const fallbacks = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'].filter(m => m !== activeModel);
  for (const fb of fallbacks) {
    if (![404, 429, 500, 502, 503, 504].includes(resp.status)) break;
    if (resp.status !== 404) await new Promise(r => setTimeout(r, 400));
    activeModel = fb;
    resp = await runAttempt(activeModel, false);
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    let googleMsg = '';
    try {
      const ej = JSON.parse(errText);
      googleMsg = ej?.error?.message || '';
    } catch {}
    const detail = (googleMsg || errText).replace(/\s+/g, ' ').trim().slice(0, 260);
    if (resp.status === 429) {
      const e = new Error(`Ліміт безкоштовного Gemini API тимчасово вичерпано (429). Спробуйте через хвилину або скористайтеся кнопкою «Скопіювати промпт для свого ШІ». ${detail ? `(${detail})` : ''}`);
      e.status = 429;
      throw e;
    }
    const e = new Error(`Gemini API (HTTP ${resp.status}): ${detail || 'Невідома помилка'}`);
    e.status = 422;
    throw e;
  }

  const data = await resp.json();
  const cand = data?.candidates?.[0];
  const parts = cand?.content?.parts || [];
  const text = parts.map(p => p.text || '').join('').trim();
  if (!text) {
    const reason = cand?.finishReason || 'EMPTY';
    const e = new Error(`ШІ не зміг сформувати відповідь (${reason}). Спробуйте уточнити запит.`);
    e.status = 422;
    throw e;
  }
  return { text, model: activeModel };
}

function parseGeminiJson(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw) return {};
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try { return JSON.parse(cleaned); } catch (_) {}
  const firstObj = cleaned.indexOf('{');
  const lastObj = cleaned.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    try { return JSON.parse(cleaned.slice(firstObj, lastObj + 1)); } catch (_) {}
  }
  return {};
}

function extractDriveFileId(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  let m = s.match(/\/file\/d\/([A-Za-z0-9_-]{15,60})/);
  if (m) return m[1];
  m = s.match(/[?&]id=([A-Za-z0-9_-]{15,60})/);
  if (m) return m[1];
  return '';
}

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fetchDriveScanImage(fileId, width = 2000) {
  if (!/^[A-Za-z0-9_-]{15,60}$/.test(fileId)) {
    throw new Error('Некоректний ідентифікатор файлу Google Диску');
  }
  const urls = [
    `https://lh3.googleusercontent.com/d/${fileId}=w${width}`,
    `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`
  ];
  for (const u of urls) {
    const r = await fetch(u, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KamiankaPortal/1.0)' }
    });
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (r.ok && ct.startsWith('image/')) {
      const buf = await r.arrayBuffer();
      if (buf.byteLength > 1000 && buf.byteLength <= 8_000_000) {
        return { buf, mimeType: ct.split(';')[0] || 'image/jpeg' };
      }
    }
  }
  throw new Error('Не вдалося завантажити скан із Google Диску (можливо, файл закритий або має формат PDF). Ви можете вставити скріншот вручну через Ctrl+V.');
}

function safeParseExtraJson(str) {
  if (!str) return {};
  try {
    const o = JSON.parse(str);
    return (o && typeof o === 'object') ? o : {};
  } catch { return {}; }
}

async function buildPersonAiContext(db, entryType, entryId, role = '') {
  const type = String(entryType || 'birth').trim().toLowerCase();
  const id = String(entryId || '').trim();
  if (!id) return null;

  let resolvedRole = String(role || '').trim().toLowerCase();
  let canonicalBundle = null;
  let birth = null;
  let marriages = [];
  let deaths = [];
  let graves = [];
  let siblings = [];
  let children = [];

  const mIdSet = new Set();
  const dIdSet = new Set();
  const gIdSet = new Set();
  const extraMarriages = [];
  const extraDeaths = [];
  const extraGraves = [];

  const collectFromBirth = (b) => {
    if (!b) return;
    splitIds(b.marriage_ids).forEach(x => mIdSet.add(x));
    splitIds(b.death_ids).forEach(x => dIdSet.add(x));
    splitIds(b.grave_ids).forEach(x => gIdSet.add(x));
  };

  if (type === 'person') {
    canonicalBundle = await loadCanonicalPersonBundle(db, id);
    if (!canonicalBundle || !canonicalBundle.person) return null;
    for (const src of (canonicalBundle.sources || [])) {
      const st = String(src.entry_type || '').trim().toLowerCase();
      const sid = String(src.entry_id || '').trim();
      if (!sid) continue;
      if (st === 'birth' && !birth) {
        birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(sid).first();
        collectFromBirth(birth);
      } else if (st === 'marriage') {
        mIdSet.add(sid);
        if (!resolvedRole && (src.entry_role === 'groom' || src.entry_role === 'bride')) {
          resolvedRole = src.entry_role;
        }
      } else if (st === 'death') {
        dIdSet.add(sid);
      } else if (st === 'grave') {
        gIdSet.add(sid);
      }
    }
  } else if (type === 'birth') {
    birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(id).first();
    if (!birth) return null;
    collectFromBirth(birth);
  } else if (type === 'marriage') {
    const m = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(id).first();
    if (!m) return null;
    extraMarriages.push(m);
    mIdSet.add(String(m.id));
    const bId = resolvedRole === 'bride' ? m.bride_birth_id : m.groom_birth_id;
    if (bId) {
      birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(bId).trim()).first();
      collectFromBirth(birth);
    }
    const dId = resolvedRole === 'bride' ? m.bride_death_id : m.groom_death_id;
    splitIds(dId).forEach(x => dIdSet.add(x));
    const gId = resolvedRole === 'bride' ? m.bride_grave_id : m.groom_grave_id;
    splitIds(gId).forEach(x => gIdSet.add(x));
  } else if (type === 'death') {
    const d = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(id).first();
    if (!d) return null;
    extraDeaths.push(d);
    dIdSet.add(String(d.id));
    const bIds = splitIds(d.birth_ids);
    if (bIds.length) {
      birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
      collectFromBirth(birth);
    }
    splitIds(d.marriage_ids).forEach(x => mIdSet.add(x));
    splitIds(d.grave_ids).forEach(x => gIdSet.add(x));
  } else if (type === 'grave') {
    const g = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(id, id).first();
    if (!g) return null;
    extraGraves.push(g);
    if (g.id) gIdSet.add(String(g.id));
    const bIds = splitIds(g.birth_ids);
    if (bIds.length) {
      birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
      collectFromBirth(birth);
    }
    splitIds(g.marriage_ids).forEach(x => mIdSet.add(x));
    splitIds(g.death_ids).forEach(x => dIdSet.add(x));
  } else {
    return null;
  }

  // Якщо відкрито за legacy-типом (birth/marriage/death/grave), підтягуємо канонічну картку особи (якщо існує)
  if (!canonicalBundle && type !== 'person') {
    const linkedPid = await resolveCanonicalPersonId(db, type, id, resolvedRole).catch(() => null);
    if (linkedPid) {
      canonicalBundle = await loadCanonicalPersonBundle(db, linkedPid).catch(() => null);
      for (const src of (canonicalBundle?.sources || [])) {
        const st = String(src.entry_type || '').trim().toLowerCase();
        const sid = String(src.entry_id || '').trim();
        if (!sid) continue;
        if (st === 'marriage') mIdSet.add(sid);
        else if (st === 'death') dIdSet.add(sid);
        else if (st === 'grave') gIdSet.add(sid);
      }
    }
  }

  const mIds = [...mIdSet];
  const dIds = [...dIdSet];
  const gIds = [...gIdSet];
  const [mFetched, dFetched, gFetched] = await Promise.all([
    mIds.length ? db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...mIds).all().then(r => r.results || []) : Promise.resolve([]),
    dIds.length ? db.prepare(`SELECT * FROM deaths WHERE id IN (${dIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...dIds).all().then(r => r.results || []) : Promise.resolve([]),
    gIds.length ? db.prepare(`SELECT * FROM graves WHERE id IN (${gIds.map(() => '?').join(',')}) OR row_id IN (${gIds.map(() => '?').join(',')}) ORDER BY row_id ASC`).bind(...gIds, ...gIds).all().then(r => r.results || []) : Promise.resolve([])
  ]);

  const dedup = (arr, key) => {
    const seen = new Set();
    const out = [];
    for (const item of arr) {
      if (!item) continue;
      const k = String(item[key] ?? '');
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
    return out;
  };
  marriages = dedup([...extraMarriages, ...mFetched], 'id');
  deaths = dedup([...extraDeaths, ...dFetched], 'id');
  graves = dedup([...extraGraves, ...gFetched], 'row_id');

  if (birth && birth.village && birth.surname && birth.father_name && birth.mother_name) {
    const sibRes = await db.prepare(`
      SELECT id, name, surname, birth_date, year, house
      FROM births
      WHERE village = ? AND surname = ? AND father_name = ? AND mother_name = ? AND id != ?
      ORDER BY year ASC LIMIT 15
    `).bind(birth.village, birth.surname, birth.father_name, birth.mother_name, birth.id).all();
    siblings = sibRes.results || [];
  }
  if (birth && marriages.length) {
    const m0 = marriages[0];
    const isGroom = String(m0.groom_birth_id) === String(birth.id) || resolvedRole === 'groom';
    const fName = isGroom ? birth.name : m0.groom_name;
    const mMaiden = isGroom ? m0.bride_surname : birth.surname;
    if (fName && mMaiden) {
      const chRes = await db.prepare(`
        SELECT id, name, surname, birth_date, year, village, house
        FROM births WHERE father_name = ? AND mother_maiden = ?
        ORDER BY year ASC LIMIT 15
      `).bind(fName, mMaiden).all();
      children = chRes.results || [];
    }
  }

  const cp = canonicalBundle?.person || null;
  const manualEvents = Array.isArray(canonicalBundle?.events) ? canonicalBundle.events : [];
  const m0 = marriages[0];
  const d0 = deaths[0];
  const g0 = graves[0];
  const isBride = resolvedRole === 'bride' || (cp?.sex === 'F' && resolvedRole !== 'groom');
  const primaryName = cp?.name || birth?.name || (m0 ? (isBride ? m0.bride_name : m0.groom_name) : '') || d0?.name || g0?.name || '';
  const primarySurname = cp?.surname || birth?.surname || (m0 ? (isBride ? m0.bride_surname : m0.groom_surname) : '') || d0?.surname || g0?.surname || '';
  const primaryVillage = birth?.village || cp?.village || (m0 ? (isBride ? m0.bride_village : m0.groom_village) : '') || d0?.village || g0?.cemetery || '';
  const primaryHouse = birth?.house || cp?.house || (m0 ? (isBride ? m0.bride_house : m0.groom_house) : '') || d0?.house || '';
  const primaryYear = birth?.year || cp?.birth_year || m0?.year || d0?.year || cp?.death_year || null;

  if (!primaryName && !primarySurname && !birth && !marriages.length && !deaths.length && !graves.length && !manualEvents.length) {
    return null;
  }

  return {
    entryType: type,
    entryId: id,
    role: resolvedRole,
    primary: {
      name: primaryName,
      surname: primarySurname,
      maiden_surname: cp?.maiden_surname || '',
      married_surnames: cp?.married_surnames || '',
      alt_surnames: cp?.alt_surnames || '',
      patronymic: cp?.patronymic || '',
      birth_date: birth?.birth_date || cp?.birth_date || '',
      death_date: d0?.death_date || cp?.death_date || '',
      village: primaryVillage,
      house: primaryHouse,
      year: primaryYear,
      sex: cp?.sex || '',
      bio: cp?.bio || ''
    },
    canonicalPerson: cp,
    manualEvents,
    birth, marriages, deaths, graves, siblings, children
  };
}

async function fetchRelativeCandidates(db, ctx) {
  const p = ctx.primary;
  const excludeBirth = new Set([
    ctx.birth?.id,
    ...(ctx.siblings || []).map(x => x.id),
    ...(ctx.children || []).map(x => x.id)
  ].filter(Boolean).map(String));
  const excludeMarriage = new Set((ctx.marriages || []).map(x => String(x.id)));
  const excludeDeath = new Set((ctx.deaths || []).map(x => String(x.id)));

  const candidates = [];
  const seen = new Set();
  const pushCand = (c) => {
    const k = `${c.type}:${c.id}`;
    if (seen.has(k) || candidates.length >= 18) return;
    seen.add(k);
    candidates.push(c);
  };

  const yr = Number(p.year) || 0;
  const yFrom = yr ? yr - 32 : 1780;
  const yTo = yr ? yr + 32 : 1945;

  // 1. Той самий населений пункт і номер будинку (народження та смерті)
  if (p.village && p.house) {
    const [bHouse, dHouse] = await Promise.all([
      db.prepare(`SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, note FROM births WHERE village = ? AND house = ? AND year BETWEEN ? AND ? ORDER BY year ASC LIMIT 10`).bind(p.village, p.house, yFrom, yTo).all(),
      db.prepare(`SELECT id, name, surname, death_date, year, village, house, age, note FROM deaths WHERE village = ? AND house = ? AND year BETWEEN ? AND ? ORDER BY year ASC LIMIT 6`).bind(p.village, p.house, yFrom, yTo).all()
    ]);
    for (const r of (bHouse.results || [])) {
      if (excludeBirth.has(String(r.id))) continue;
      pushCand({
        type: 'birth', id: String(r.id),
        label: `${r.name} ${r.surname}`.trim(),
        date: r.birth_date || String(r.year || ''),
        village: r.village, house: r.house,
        parents: [r.father_name, r.mother_name ? `${r.mother_name} (${r.mother_maiden || '?'})` : ''].filter(Boolean).join(' + '),
        note: (r.note || '').slice(0, 120),
        signal: 'Той самий будинок і село'
      });
    }
    for (const r of (dHouse.results || [])) {
      if (excludeDeath.has(String(r.id))) continue;
      pushCand({
        type: 'death', id: String(r.id),
        label: `${r.name} ${r.surname}`.trim(),
        date: r.death_date || String(r.year || ''),
        village: r.village, house: r.house,
        parents: r.age ? `вік: ${r.age}` : '',
        note: (r.note || '').slice(0, 120),
        signal: 'Той самий будинок (запис про смерть)'
      });
    }
  }

  // 2. Потенційний шлюб батьків (якщо є народження без зв'язаного шлюбу батьків)
  if (ctx.birth && ctx.birth.surname && ctx.birth.father_name) {
    const pmRes = await db.prepare(`
      SELECT id, marriage_date, year, groom_name, groom_surname, groom_village, groom_house, bride_name, bride_surname, bride_village, groom_father_name, bride_father_name
      FROM marriages
      WHERE groom_surname = ? COLLATE NOCASE AND groom_name LIKE ? AND year BETWEEN ? AND ?
      ORDER BY year ASC LIMIT 6
    `).bind(ctx.birth.surname, `${ctx.birth.father_name.slice(0, 4)}%`, yr ? yr - 35 : 1780, yr ? yr + 2 : 1945).all();
    for (const m of (pmRes.results || [])) {
      if (excludeMarriage.has(String(m.id))) continue;
      pushCand({
        type: 'marriage', id: String(m.id),
        label: `${m.groom_name} ${m.groom_surname} + ${m.bride_name} ${m.bride_surname}`.trim(),
        date: m.marriage_date || String(m.year || ''),
        village: m.groom_village || m.bride_village, house: m.groom_house || '',
        parents: `батьки: ${m.groom_father_name || '?'} / ${m.bride_father_name || '?'}`,
        note: '',
        signal: 'Ймовірний шлюб батьків або родичів'
      });
    }
  }

  // 3. Те саме прізвище та село в межах ±30 років (шлюби, народження, смерті)
  if (p.surname) {
    const [mSameG, mSameB, bSame, dSame] = await Promise.all([
      db.prepare(`
        SELECT id, marriage_date, year, groom_name, groom_surname, groom_village, groom_house, bride_name, bride_surname, bride_village, groom_father_name, bride_father_name
        FROM marriages
        WHERE groom_surname = ? COLLATE NOCASE AND year BETWEEN ? AND ?
        ORDER BY year ASC LIMIT 5
      `).bind(p.surname, yFrom, yTo).all(),
      db.prepare(`
        SELECT id, marriage_date, year, groom_name, groom_surname, groom_village, groom_house, bride_name, bride_surname, bride_village, groom_father_name, bride_father_name
        FROM marriages
        WHERE bride_surname = ? COLLATE NOCASE AND year BETWEEN ? AND ?
        ORDER BY year ASC LIMIT 5
      `).bind(p.surname, yFrom, yTo).all(),
      db.prepare(`
        SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden
        FROM births
        WHERE surname = ? COLLATE NOCASE AND (? = '' OR village = ?) AND year BETWEEN ? AND ?
        ORDER BY year ASC LIMIT 8
      `).bind(p.surname, p.village || '', p.village || '', yFrom, yTo).all(),
      db.prepare(`
        SELECT id, name, surname, death_date, year, village, house, age, note
        FROM deaths
        WHERE surname = ? COLLATE NOCASE AND (? = '' OR village = ?) AND year BETWEEN ? AND ?
        ORDER BY year ASC LIMIT 6
      `).bind(p.surname, p.village || '', p.village || '', yFrom, yTo).all()
    ]);

    for (const m of [...(mSameG.results || []), ...(mSameB.results || [])]) {
      if (excludeMarriage.has(String(m.id))) continue;
      pushCand({
        type: 'marriage', id: String(m.id),
        label: `${m.groom_name} ${m.groom_surname} + ${m.bride_name} ${m.bride_surname}`.trim(),
        date: m.marriage_date || String(m.year || ''),
        village: m.groom_village || m.bride_village, house: m.groom_house || '',
        parents: `батьки: ${m.groom_father_name || '?'} / ${m.bride_father_name || '?'}`,
        note: '',
        signal: 'Спільне прізвище (шлюб)'
      });
    }
    for (const r of (bSame.results || [])) {
      if (excludeBirth.has(String(r.id))) continue;
      pushCand({
        type: 'birth', id: String(r.id),
        label: `${r.name} ${r.surname}`.trim(),
        date: r.birth_date || String(r.year || ''),
        village: r.village, house: r.house,
        parents: [r.father_name, r.mother_name ? `${r.mother_name} (${r.mother_maiden || '?'})` : ''].filter(Boolean).join(' + '),
        note: '',
        signal: 'Спільне прізвище і село (народження)'
      });
    }
    for (const r of (dSame.results || [])) {
      if (excludeDeath.has(String(r.id))) continue;
      pushCand({
        type: 'death', id: String(r.id),
        label: `${r.name} ${r.surname}`.trim(),
        date: r.death_date || String(r.year || ''),
        village: r.village, house: r.house,
        parents: r.age ? `вік: ${r.age}` : '',
        note: (r.note || '').slice(0, 120),
        signal: 'Спільне прізвище і село (смерть)'
      });
    }
  }

  return candidates;
}

export {
  LIB_TR_LANG_NAMES,
  arrayBufferToBase64,
  buildPersonAiContext,
  callGeminiApi,
  consumeAiQuota,
  ensureAiTables,
  ensureNotesTranslationsTable,
  extractDriveFileId,
  fetchDriveScanImage,
  fetchRelativeCandidates,
  getAdminAiStats,
  getAiConfig,
  getAiLimits,
  getAiQuotaStatus,
  parseAiJson,
  parseGeminiJson,
  quickTranslateSystemNote,
  resolveLibraryTargetLang,
  safeParseExtraJson,
  sha256Hex,
  translateArchivalNotesBatch,
  translateLibraryFields
};
