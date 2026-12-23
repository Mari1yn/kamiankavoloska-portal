// Extracted from functions/api/[[path]].js (Wave 3 modularization, v25.80.0)
// Family tree ancestor/descendant resolution, near-name matching, and edge scoring.

import { NAME_SYNONYM_MAP, buildInClause, expandTerms, normPhonetic, splitIds, surnameStem } from './search-phonetics.mjs';

// ==================== ДОПОМІЖНІ ФУНКЦІЇ РОДИННОГО ДЕРЕВА (3↑ + 3↓) ====================

function buildSurnameLookup(vocab) {
  const map = new Map();
  for (const item of (vocab?.surnames || [])) {
    if (item && item.v) map.set(item.v.toLowerCase(), item.v);
  }
  return map;
}

function toMaleSurname(s, surMap) {
  if (!s || s.length < 4) return s || '';
  const low = s.toLowerCase();
  if (low.endsWith('ська') || low.endsWith('цька') || low.endsWith('зька') || /(?:рна|нна|жна|шна|чна|льна|вна|бна|дна|тна|зна|сна)$/.test(low)) {
    const cand = s.slice(0, -1) + 'ий';
    return surMap?.get(cand.toLowerCase()) || cand;
  }
  if (low.endsWith('а') && surMap) {
    for (const suf of ['ий', 'ій']) {
      const cand = s.slice(0, -1) + suf;
      if (surMap.has(cand.toLowerCase())) return surMap.get(cand.toLowerCase());
    }
  }
  if (low.endsWith('я') && surMap) {
    for (const suf of ['ій', 'ий']) {
      const cand = s.slice(0, -1) + suf;
      if (surMap.has(cand.toLowerCase())) return surMap.get(cand.toLowerCase());
    }
  }
  if ((low.endsWith('ова') || low.endsWith('ева') || low.endsWith('єва')) && s.length >= 6 && surMap) {
    for (const cand of [s.slice(0, -1), s.slice(0, -3), s.slice(0, -3) + 'о']) {
      if (surMap.has(cand.toLowerCase())) return surMap.get(cand.toLowerCase());
    }
  }
  return s;
}

function toFemaleSurname(s, surMap) {
  if (!s || s.length < 4) return s || '';
  const low = s.toLowerCase();
  if (low.endsWith('ський') || low.endsWith('цький') || low.endsWith('зький') || /(?:рний|нний|жний|шний|чний|льний|вний|бний|дний|тний|зний|сний|ячий|ачий|очий|учий|ичий)$/.test(low)) {
    const cand = s.slice(0, -2) + 'а';
    return surMap?.get(cand.toLowerCase()) || cand;
  }
  if (s.length >= 5 && (low.endsWith('ов') || low.endsWith('ев') || low.endsWith('єв'))) {
    const cand = s + 'а';
    return surMap?.get(cand.toLowerCase()) || cand;
  }
  if (low.endsWith('ий') && surMap) {
    const cand = s.slice(0, -2) + 'а';
    if (surMap.has(cand.toLowerCase())) return surMap.get(cand.toLowerCase());
  }
  if (low.endsWith('ій') && surMap) {
    for (const suf of ['я', 'а']) {
      const cand = s.slice(0, -2) + suf;
      if (surMap.has(cand.toLowerCase())) return surMap.get(cand.toLowerCase());
    }
  }
  return s;
}

function namesMatch(a, b) {
  if (!a || !b) return false;
  const na = String(a).toLowerCase().trim();
  const nb = String(b).toLowerCase().trim();
  if (na === nb) return true;
  if (normPhonetic(na) === normPhonetic(nb)) return true;
  const grpA = NAME_SYNONYM_MAP.get(na);
  if (grpA && grpA.includes(nb)) return true;
  const grpB = NAME_SYNONYM_MAP.get(nb);
  if (grpB && grpB.includes(na)) return true;
  return false;
}

// Контекстно-захищені групи близьких/варіативних імен у галицьких метриках (v25.32.0).
// Використовуються ТІЛЬКИ разом із жорсткими запобіжниками (збіг прізвища, відсутність конфлікту батьків і біологічного конфлікту < 240 днів).
// ВАЖЛИВО: Параскевія і Пелагія — у РІЗНИХ групах; Іван і Яків, Михайло і Микола — окремо.
const NAME_NEAR_GROUPS = [
  ['марія', 'марина', 'маріана', 'маріанна', 'маруся', "мар'яна", 'маряна'],
  ['анна', 'ганна', 'анеля', 'гануся'],
  ['олена', 'єлена', 'гелена', 'олеся', 'ільона'],
  ['катерина', 'екатерина', 'катажина', 'кася', 'кароліна'],
  ['параскевія', 'параскева', 'параска', 'параня', 'прасковія'],
  ['пелагія', 'пелагея', 'палагна', 'полагія'],
  ['євдокія', 'єва', 'євка', 'ева', 'євва', 'явдоха', 'авдотья'],
  ['євфросинія', 'фросина', 'єфросинія', 'єфросина'],
  ['євфимія', 'єфимія', 'юхимія', 'євфемія'],
  ['анастасія', 'настя', 'настасія', 'настася'],
  ['тетяна', 'татіана', 'татьяна', 'таня', 'таїсія'],
  ['агафія', 'гафія', 'агата', 'агапія'],
  ['марта', 'марфа', 'марцела'],
  ['уляна', 'юліана', 'юліанна', 'уля', 'юлія'],
  ['софія', 'зофія', 'зося'],
  ['сусанна', 'зузанна', 'зузана'],
  ['ксенія', 'оксана', 'аксенія', 'аксинія'],
  ['наталія', 'наталя', 'наталка'],
  ['феодосія', 'теодозія', 'федосія', 'федоська', 'теодора', 'федора', 'феодора'],
  ['степан', 'стефан', 'стефко', 'щепан', 'стефанко'],
  ['федір', 'теодор', 'федько', 'федор', 'тодор', 'феодосій', 'теодозій', 'федосій'],
  ['ігнатій', 'гнат', 'ігнат', 'інокентій'],
  ['йосип', 'йосиф', 'осип', 'юзеф'],
  ['євстахій', 'остап'],
  ['дем\'ян', 'даміан', 'демко'],
  ['яким', 'йоаким', 'аким'],
  ['антон', 'антоній', 'антонін'],
  ['магдалина', 'магдалена', 'магда'],
  ['францішка', 'франциска', 'франка'],
  ['францішек', 'франциск', 'франко'],
  ['юзефа', 'йосифа', 'йосипа', 'юзя'],
  ['павлина', 'пауліна', 'паула'],
  ['стефанія', 'степанія', 'стефанида', 'степанида'],
  ['меланія', 'маланка', 'мелашка', 'маланія'],
  ['домініка', 'домна', 'домніка', 'доміцела'],
  ['аполонія', 'полонія', 'аполінарія'],
  ['ірина', 'ярина', 'орися', 'орина'],
  ['дарія', "дар'я", 'дарина', 'одарка', 'дарка', 'одарія'],
  ['варвара', 'барбара', 'вара'],
  ['єлизавета', 'ельжбета', 'лисавета', 'лизавета'],
  ['розалія', 'роза', 'рузя', 'розаліна'],
  ['цецилія', 'цесилія', 'циля'],
  ['людвіка', 'людвіга'],
  ['людвік', 'людвіг'],
  ['августин', 'август'],
  ['августина', 'августа'],
  ['василина', 'василіса', 'василиса'],
  ['михалина', 'михайлина', 'міхаліна'],
  ['іванна', 'іоанна', 'йоанна', 'янна', 'яніна'],
  ['антоніна', 'антонія', 'тося'],
  ['казимир', 'казімєж'],
  ['казимира', 'казімєра'],
  ['станіслав', 'стась'],
  ['станіслава', 'стася'],
  ['броніслав', 'бронек'],
  ['броніслава', 'броня'],
  ['владислав', 'ладіслав'],
  ['владислава', 'ладіслава'],
  ['ядвіга', 'ядзя'],
  ['геновефа', 'геня'],
  ['леокадія', 'льодя'],
  ['схоластика', 'схолястика'],
  ['ольга', 'оля'],
  ['вероніка', 'вераніка']
];

const NAME_NEAR_MAP = new Map();
for (const grp of NAME_NEAR_GROUPS) {
  for (const w of grp) {
    if (!NAME_NEAR_MAP.has(w)) NAME_NEAR_MAP.set(w, new Set());
    for (const v of grp) NAME_NEAR_MAP.get(w).add(v);
    const ph = normPhonetic(w);
    if (ph) {
      if (!NAME_NEAR_MAP.has(ph)) NAME_NEAR_MAP.set(ph, new Set());
      for (const v of grp) NAME_NEAR_MAP.get(ph).add(v);
    }
  }
}

function splitNameTokens(s) {
  return String(s || '')
    .toLowerCase()
    .trim()
    .split(/[\s\-\/,]+/)
    .map(t => t.replace(/^[^a-zа-яіїєґ']+|[^a-zа-яіїєґ']+$/g, ''))
    .filter(t => t.length >= 2);
}

function tokensNearMatch(ta, tb) {
  if (!ta || !tb) return false;
  if (namesMatch(ta, tb)) return true;
  const setA = NAME_NEAR_MAP.get(ta) || NAME_NEAR_MAP.get(normPhonetic(ta));
  if (setA && (setA.has(tb) || setA.has(normPhonetic(tb)))) return true;
  const setB = NAME_NEAR_MAP.get(tb) || NAME_NEAR_MAP.get(normPhonetic(tb));
  if (setB && (setB.has(ta) || setB.has(normPhonetic(ta)))) return true;
  return false;
}

function namesNearMatch(a, b) {
  if (!a || !b) return false;
  if (namesMatch(a, b)) return true;
  const na = String(a).toLowerCase().trim();
  const nb = String(b).toLowerCase().trim();
  if (tokensNearMatch(na, nb)) return true;
  const toksA = splitNameTokens(na);
  const toksB = splitNameTokens(nb);
  if (toksA.length > 1 || toksB.length > 1) {
    for (const ta of toksA) {
      for (const tb of toksB) {
        if (tokensNearMatch(ta, tb)) return true;
      }
    }
  }
  return false;
}

function getNearNameVariants(name) {
  const out = new Set();
  const raw = String(name || '').trim();
  if (!raw) return [];
  const low = raw.toLowerCase();
  out.add(raw);
  const addFromTok = (tok) => {
    if (!tok) return;
    out.add(tok);
    const syn = NAME_SYNONYM_MAP.get(tok);
    if (syn) syn.forEach(v => out.add(v));
    const near = NAME_NEAR_MAP.get(tok) || NAME_NEAR_MAP.get(normPhonetic(tok));
    if (near) near.forEach(v => out.add(v));
  };
  addFromTok(low);
  const toks = splitNameTokens(low);
  if (toks.length > 1) {
    for (const t of toks) addFromTok(t);
  }
  return [...out];
}

function parseBirthDayUtc(ds) {
  const m = String(ds || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) / 86400000);
}

// v25.33.0: Пакетне завантаження дат смерті для списку записів births (1 запит у deaths) та жорсткий біологічний фільтр смерті
async function loadDeathMapForBirths(db, birthRows) {
  const out = new Map();
  if (!birthRows || !birthRows.length) return out;
  const allBids = [];
  const bidToDid = new Map();
  const dIds = new Set();
  for (const r of birthRows) {
    if (!r || !r.id) continue;
    const bid = String(r.id);
    allBids.push(bid);
    if (r.death_ids) {
      const firstDid = splitIds(r.death_ids)[0];
      if (firstDid) {
        bidToDid.set(bid, firstDid);
        dIds.add(firstDid);
      }
    }
  }
  if (dIds.size) {
    const idList = [...dIds].slice(0, 60);
    const ph = idList.map(() => '?').join(',');
    try {
      const res = await db.prepare(`SELECT id, death_date, year FROM deaths WHERE id IN (${ph})`).bind(...idList).all();
      const byDid = new Map();
      for (const d of (res.results || [])) {
        byDid.set(String(d.id), {
          deathDate: d.death_date || (d.year ? String(d.year) : ''),
          deathYear: d.year ? Number(d.year) : null
        });
      }
      for (const [bid, did] of bidToDid.entries()) {
        const info = byDid.get(did);
        if (info) out.set(bid, info);
      }
    } catch (_) {}
  }
  // Додатково підтягуємо дату смерті з канонічних карток persons (коли смерть прив'язана через person_sources, а births.death_ids порожній)
  const missingBids = [...new Set(allBids.filter(b => !out.has(b)))].slice(0, 60);
  if (missingBids.length) {
    const ph = missingBids.map(() => '?').join(',');
    try {
      const pRes = await db.prepare(
        `SELECT ps.entry_id AS bid,
                COALESCE(NULLIF(p.death_date, ''), d.death_date, '') AS death_date,
                COALESCE(p.death_year, d.year) AS death_year
         FROM person_sources ps
         JOIN persons p ON p.id = ps.person_id
         LEFT JOIN person_sources psd ON psd.person_id = p.id AND psd.entry_type = 'death'
         LEFT JOIN deaths d ON d.id = psd.entry_id
         WHERE ps.entry_type = 'birth' AND ps.entry_id IN (${ph})
           AND p.status = 'active' AND p.merged_into_id IS NULL
           AND (COALESCE(NULLIF(p.death_date, ''), d.death_date, '') != '' OR COALESCE(p.death_year, d.year) IS NOT NULL)`
      ).bind(...missingBids).all();
      for (const pr of (pRes.results || [])) {
        const bid = String(pr.bid);
        if (out.has(bid)) continue;
        const dd = String(pr.death_date || '').trim();
        const dy = pr.death_year ? Number(pr.death_year) : (dd.match(/(\d{4})/) ? Number(dd.match(/(\d{4})/)[1]) : null);
        if (dd || dy) out.set(bid, { deathDate: dd || String(dy), deathYear: dy });
      }
    } catch (_) {}
  }
  return out;
}

function isDeadBeforeChild(deathInfo, childYear, childBirthDate, isMother) {
  if (!deathInfo) return false;
  const dDay = parseBirthDayUtc(deathInfo.deathDate);
  const cDay = parseBirthDayUtc(childBirthDate);
  if (dDay !== null && cDay !== null) {
    // Мати: не може народити навіть через 1 день після смерті (допускається лише dDay === cDay — смерть під час пологів)
    if (isMother) return dDay < cDay;
    // Батько: допускаємо посмертну дитину до 300 днів (~10 міс.) після смерті
    return (cDay - dDay) > 300;
  }
  const dy = deathInfo.deathYear ? Number(deathInfo.deathYear) : null;
  const cy = childYear ? Number(childYear) : null;
  if (dy && cy) {
    if (isMother) return dy < cy;
    return dy < (cy - 1);
  }
  return false;
}

// v25.35.0: Єдина глобальна двостороння функція оцінки зв'язку «батько/мати ↔ дитина» (незалежна від поточної картки)
const EDGE_RANK = { verified: 4, metric: 3, auto: 2, unlinked: 1 };

function evaluateParentChildEdge(parent, child, opts = {}) {
  if (opts.confirmed) {
    return {
      level: 'verified', code: '✓', label: 'Підтверджено вручну',
      short: '✓ підтверджено вручну',
      detail: 'Батьківство підтверджено дослідником та схвалено модератором.'
    };
  }
  const hasCard = Boolean(parent && (parent.birthId || parent.marriageId));
  if (!parent || !hasCard) {
    return {
      level: 'unlinked', code: '?', label: 'З метрики (без картки)',
      short: '? без картки в базі',
      detail: 'Ім’я взято з акта народження дитини, але окрему картку цієї особи в базі не прив’язано.'
    };
  }
  const isMother = Boolean(opts.isMother);
  const pYr = parent.year ? Number(parent.year) : null;
  const cYr = child?.year ? Number(child.year) : null;
  const cBd = child?.birth_date || child?.birthDate || '';
  let veto = '';
  if (pYr && cYr) {
    const diff = cYr - pYr;
    if (isMother && (diff < 14 || diff > 50)) veto = `вік матері ${diff} р.`;
    else if (!isMother && (diff < 15 || diff > 68)) veto = `вік батька ${diff} р.`;
  }
  if (!veto && (parent.deathDate || parent.deathYear)) {
    const dInfo = { deathDate: parent.deathDate || '', deathYear: parent.deathYear || null };
    if (isDeadBeforeChild(dInfo, cYr, cBd, isMother)) {
      veto = `${isMother ? 'мати померла' : 'батько помер'} (${parent.deathDate || parent.deathYear}) до народження (${cYr || cBd})`;
    }
  }
  const pF = String(parent.fatherName || '').trim();
  const pM = String(parent.motherName || '').trim();
  const pMm = String(parent.motherMaiden || '').trim();
  const cGpF = String(isMother ? (child?.mf_name || '') : (child?.ff_name || '')).trim();
  const cGpM = String(isMother ? (child?.mm_name || '') : (child?.fm_name || '')).trim();
  const cGpMm = String(isMother ? (child?.mm_maiden || '') : (child?.fm_maiden || '')).trim();

  let gpMatch = false;
  let gpConflict = false;
  if (pF && cGpF) {
    const fOk = namesNearMatch(pF, cGpF);
    const mOk = (!pM || !cGpM) || namesNearMatch(pM, cGpM);
    const mmOk = (!pMm || !cGpMm) || surnamesMatch(pMm, cGpMm);
    if (fOk && mOk && mmOk) gpMatch = true;
    else if (!fOk || (pMm && cGpMm && !mmOk)) gpConflict = true;
  }
  if (!veto && gpConflict) {
    veto = `розбіжність дідів (${pF} vs ${cGpF})`;
  }
  if (veto) {
    return {
      level: 'auto', code: '~', label: 'Потребує перевірки',
      short: `~ потребує перевірки (${veto})`,
      detail: `Автоматичне підтвердження заблоковано: ${veto}.`
    };
  }
  if (gpMatch && parent.birthId) {
    return {
      level: 'verified', code: '✓', label: 'Вірний зв’язок (3 покоління)',
      short: '✓ підтверджено по 3 поколіннях',
      detail: `Автоматично підтверджено: збіг батьків та діда/баби (${pF}${pM ? ' і ' + pM : ''}) у метриці народження.`
    };
  }
  if (opts.hasMarriage || (opts.matchScore && opts.matchScore >= 95)) {
    return {
      level: 'metric', code: 'М', label: 'З метрики',
      short: 'М з метрики шлюбу/народження',
      detail: opts.hasMarriage
        ? 'У метриці народження збігаються імена обох батьків та запис шлюбу.'
        : 'Високий збіг за метрикою народження.'
    };
  }
  return {
    level: 'auto', code: '~', label: 'Ймовірний зв’язок',
    short: '~ алгоритмічний автозбіг',
    detail: 'Ймовірний автозбіг за іменами батьків — рекомендується звірити скан.'
  };
}

function combineCoupleChildEdge(fatherEval, motherEval, fatherLabel, motherLabel) {
  const rF = EDGE_RANK[fatherEval?.level] || 0;
  const rM = EDGE_RANK[motherEval?.level] || 0;
  const best = rF >= rM ? fatherEval : motherEval;
  const parts = [];
  if (fatherLabel && fatherEval?.short) parts.push(`Батько (${fatherLabel}): ${fatherEval.short}`);
  if (motherLabel && motherEval?.short) parts.push(`Мати (${motherLabel}): ${motherEval.short}`);
  return {
    level: best.level,
    code: best.code,
    label: best.label,
    detail: parts.length ? parts.join(' · ') : best.detail
  };
}

function surnamesMatch(a, b) {
  if (!a || !b) return false;
  const sa = String(a).toLowerCase().trim();
  const sb = String(b).toLowerCase().trim();
  if (sa === sb) return true;
  if (normPhonetic(sa) === normPhonetic(sb)) return true;
  const sta = surnameStem(sa);
  const stb = surnameStem(sb);
  return sta.length >= 3 && sta === stb;
}

async function resolveAncestorBirth(db, vocab, { name, surname, fatherName, motherName, motherMaiden, childYear, childBirthDate, isMother, village }) {
  if (!name || !surname) return { birth: null, candidatesCount: 0, deathDate: '' };
  const sExp = expandTerms([surname], 'surname', 'variants', vocab, 12);
  const nExp = expandTerms([name], 'name', 'variants', vocab, 12);
  if (!sExp.values.length || !nExp.values.length) return { birth: null, candidatesCount: 0 };

  const conds = [];
  const binds = [];
  conds.push(buildInClause('surname', sExp.values, binds));
  conds.push(buildInClause('name', nExp.values, binds));
  if (childYear && !Number.isNaN(childYear)) {
    conds.push('year >= ? AND year <= ?');
    binds.push(childYear - 58, childYear - 14);
  }
  const sql = `SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, death_ids FROM births WHERE ${conds.join(' AND ')} ORDER BY year ASC LIMIT 30`;
  const res = await db.prepare(sql).bind(...binds).all();
  const rows = res.results || [];
  const deathMap1 = await loadDeathMapForBirths(db, rows);

  let best = null;
  let bestScore = -1;
  let secondScore = -1;
  let bestReasons = [];
  for (const r of rows) {
    // v25.33.0: жорсткий біологічний фільтр дати смерті кандидата (мати не могла померти до пологів; батько > 300 днів до народження)
    if (isDeadBeforeChild(deathMap1.get(String(r.id)), childYear, childBirthDate, Boolean(isMother))) continue;
    let score = 0;
    const reasons = [];
    if (fatherName) {
      if (namesMatch(fatherName, r.father_name)) { score += 50; reasons.push("ім'я батька (+50)"); }
      else if (r.father_name) continue;
    }
    if (motherMaiden) {
      if (surnamesMatch(motherMaiden, r.mother_maiden)) { score += 45; reasons.push("дівоче прізв. матері (+45)"); }
      else if (r.mother_maiden) score -= 25;
    }
    if (motherName) {
      if (namesMatch(motherName, r.mother_name)) { score += 25; reasons.push("ім'я матері (+25)"); }
      else if (r.mother_name) score -= 10;
    }
    if (village && r.village && String(village).toLowerCase() === String(r.village).toLowerCase()) { score += 12; reasons.push("село (+12)"); }
    if (childYear && r.year) {
      const gap = childYear - r.year;
      if (gap >= 18 && gap <= 42) { score += 10; reasons.push("вік батьківства (+10)"); }
    }
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      best = r;
      bestReasons = reasons;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  const confident = best && (bestScore >= 70 || (bestScore >= 60 && bestScore - secondScore >= 15));
  if (confident) {
    return {
      birth: best,
      candidatesCount: rows.length,
      matchScore: bestScore,
      matchReasons: bestReasons,
      deathDate: deathMap1.get(String(best.id))?.deathDate || ''
    };
  }

  // v25.32.0: Захищений 2-й прохід по близьких варіантах імені (напр. Марина ↔ Марія, Марія Анна ↔ Марія)
  // ТІЛЬКИ якщо є принаймні один підтверджувальний батьківський якір (fatherName або motherMaiden)
  if (fatherName || motherMaiden) {
    const nearTerms = getNearNameVariants(name);
    const nearExp = expandTerms(nearTerms, 'name', 'variants', vocab, 24);
    const triedSet = new Set(nExp.values.map(v => String(v).toLowerCase()));
    const extraNames = nearExp.values.filter(v => !triedSet.has(String(v).toLowerCase()));
    if (extraNames.length) {
      const nConds = [];
      const nBinds = [];
      nConds.push(buildInClause('surname', sExp.values, nBinds));
      nConds.push(buildInClause('name', extraNames, nBinds));
      if (childYear && !Number.isNaN(childYear)) {
        nConds.push('year >= ? AND year <= ?');
        nBinds.push(childYear - 58, childYear - 14);
      }
      const nSql = `SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, death_ids FROM births WHERE ${nConds.join(' AND ')} ORDER BY year ASC LIMIT 30`;
      const nRows = (await db.prepare(nSql).bind(...nBinds).all()).results || [];
      const deathMap2 = await loadDeathMapForBirths(db, nRows);
      let nBest = null;
      let nBestScore = -1;
      let nSecondScore = -1;
      let nBestReasons = [];
      for (const r of nRows) {
        if (!namesNearMatch(name, r.name)) continue;
        if (isDeadBeforeChild(deathMap2.get(String(r.id)), childYear, childBirthDate, Boolean(isMother))) continue;
        let score = 0;
        const reasons = ["близьке ім'я"];
        if (fatherName) {
          if (namesMatch(fatherName, r.father_name)) { score += 50; reasons.push("ім'я батька (+50)"); }
          else if (namesNearMatch(fatherName, r.father_name) && motherMaiden && surnamesMatch(motherMaiden, r.mother_maiden)) { score += 35; reasons.push("близьке ім'я батька (+35)"); }
          else if (r.father_name) continue;
        }
        if (motherMaiden) {
          if (surnamesMatch(motherMaiden, r.mother_maiden)) { score += 45; reasons.push("дівоче прізв. матері (+45)"); }
          else if (r.mother_maiden) continue;
        }
        if (motherName) {
          if (namesMatch(motherName, r.mother_name)) { score += 25; reasons.push("ім'я матері (+25)"); }
          else if (namesNearMatch(motherName, r.mother_name)) { score += 12; reasons.push("близьке ім'я матері (+12)"); }
          else if (r.mother_name) score -= 20;
        }
        if (village && r.village && String(village).toLowerCase() === String(r.village).toLowerCase()) { score += 12; reasons.push("село (+12)"); }
        if (childYear && r.year) {
          const gap = childYear - r.year;
          if (gap >= 18 && gap <= 42) { score += 10; reasons.push("вік батьківства (+10)"); }
        }
        if (score > nBestScore) {
          nSecondScore = nBestScore;
          nBestScore = score;
          nBest = r;
          nBestReasons = reasons;
        } else if (score > nSecondScore) {
          nSecondScore = score;
        }
      }
      if (nBest && nBestScore >= 75 && (nSecondScore < 0 || nBestScore - nSecondScore >= 15)) {
        return {
          birth: nBest,
          candidatesCount: rows.length + nRows.length,
          matchScore: nBestScore,
          matchReasons: nBestReasons,
          deathDate: deathMap2.get(String(nBest.id))?.deathDate || ''
        };
      }
    }
  }

  return {
    birth: null,
    candidatesCount: rows.length,
    matchScore: 0,
    matchReasons: []
  };
}

async function buildAncestorBranch(db, vocab, info, level, maxLevel) {
  if (!info || (!info.name && !info.surname) || level > maxLevel) return null;
  const estBirthYear = info.childYear ? (info.childYear - (info.isMother ? 25 : 28)) : null;
  let matchedBirth = null;
  let matchedDeathDate = '';
  let candidatesCount = 0;
  let matchScore = 0;
  let matchReasons = [];

  if (level <= 2 && info.name && info.surname) {
    const resolved = await resolveAncestorBirth(db, vocab, {
      name: info.name,
      surname: info.surname,
      fatherName: info.fatherName || '',
      motherName: info.motherName || '',
      motherMaiden: info.motherMaiden || '',
      childYear: info.childYear || null,
      childBirthDate: info.childBirthDate || '',
      isMother: Boolean(info.isMother),
      village: info.village || ''
    });
    matchedBirth = resolved.birth;
    matchedDeathDate = resolved.deathDate || '';
    candidatesCount = resolved.candidatesCount;
    matchScore = resolved.matchScore || 0;
    matchReasons = resolved.matchReasons || [];
  }

  let edgeProvenance;
  if (matchedBirth) {
    // Стоп-правила та Критерій А (3 покоління) для гілки предків (v25.23)
    let ancVeto = '';
    const pYr = matchedBirth.year ? Number(matchedBirth.year) : null;
    const cYr = info.childYear ? Number(info.childYear) : null;
    if (pYr && cYr) {
      const diff = cYr - pYr;
      if (info.isMother && (diff < 14 || diff > 50)) ancVeto = `вік матері ${diff} р.`;
      else if (!info.isMother && (diff < 15 || diff > 68)) ancVeto = `вік батька ${diff} р.`;
    }
    const hasGpF = Boolean(info.fatherName && matchedBirth.father_name);
    const hasGpM = Boolean(info.motherName && matchedBirth.mother_name);
    const hasGpMm = Boolean(info.motherMaiden && matchedBirth.mother_maiden);
    const gpFOk = !hasGpF || namesMatch(info.fatherName, matchedBirth.father_name);
    const gpMOk = !hasGpM || namesMatch(info.motherName, matchedBirth.mother_name);
    const gpMmOk = !hasGpMm || surnamesMatch(info.motherMaiden, matchedBirth.mother_maiden);
    if (!ancVeto && ((hasGpF && !gpFOk) || (hasGpMm && !gpMmOk))) {
      ancVeto = hasGpF && !gpFOk
        ? `розбіжність дідів (${info.fatherName} vs ${matchedBirth.father_name})`
        : `розбіжність дівочого прізвища баби (${info.motherMaiden} vs ${matchedBirth.mother_maiden})`;
    }
    const ancGpMatch = hasGpF && gpFOk && gpMOk && gpMmOk;
    if (ancVeto) {
      edgeProvenance = {
        level: 'auto',
        code: '~',
        label: 'Потребує перевірки',
        score: matchScore,
        detail: `Автоматичне підтвердження заблоковано: ${ancVeto}.`
      };
    } else if (ancGpMatch && (candidatesCount <= 1 || matchScore >= 95)) {
      edgeProvenance = {
        level: 'verified',
        code: '✓',
        label: 'Вірний зв’язок (3 покоління)',
        score: matchScore,
        detail: `Автоматично підтверджено: збіг батьків та діда/баби (${matchedBirth.father_name}${matchedBirth.mother_name ? ' і ' + matchedBirth.mother_name : ''}) у метриці народження.`
      };
    } else if (matchScore >= 95) {
      edgeProvenance = {
        level: 'metric',
        code: 'М',
        label: 'Високий збіг по метриці',
        score: matchScore,
        detail: `Збіг ${matchScore} б. (${matchReasons.join(', ')}). Імена батьків і дідів узгоджуються з метрикою.`
      };
    } else {
      edgeProvenance = {
        level: 'auto',
        code: '~',
        label: 'Автозбіг алгоритму',
        score: matchScore,
        detail: `Алгоритмічний збіг ${matchScore} б. (${matchReasons.join(', ')}). Рекомендується звірити номер будинку на скані.`
      };
    }
  } else {
    edgeProvenance = {
      level: 'unlinked',
      code: '?',
      label: 'З метрики (без картки)',
      score: 0,
      detail: 'Ім’я взято з акта народження дитини, але окрему картку народження в базі не прив’язано.'
    };
  }

  const node = {
    label: info.label,
    name: matchedBirth?.name || info.name || '?',
    surname: matchedBirth?.surname || (info.isMother ? toFemaleSurname(info.surname, buildSurnameLookup(vocab)) : toMaleSurname(info.surname, buildSurnameLookup(vocab))) || '',
    birthId: matchedBirth ? String(matchedBirth.id) : null,
    matchStatus: matchedBirth ? 'auto' : 'unlinked',
    edgeProvenance,
    candidatesCount,
    year: matchedBirth?.year || null,
    birthDate: matchedBirth?.birth_date || '',
    deathDate: matchedDeathDate || '',
    village: matchedBirth?.village || info.village || '',
    estBirthYear: matchedBirth?.year || estBirthYear,
    parentsText: '',
    father: null,
    mother: null,
    _childYear: info.childYear || null,
    _childBirthDate: info.childBirthDate || '',
    _childVillage: info.village || '',
    _childHouse: info.house || ''
  };

  const fName = info.fatherName || matchedBirth?.father_name || '';
  const mName = info.motherName || matchedBirth?.mother_name || '';
  const mMaiden = info.motherMaiden || matchedBirth?.mother_maiden || '';
  if (fName || mName || mMaiden) {
    node.parentsText = `${fName || '—'} і ${mName || '—'}${mMaiden ? ` (${mMaiden})` : ''}`;
  }

  if (level < maxLevel && (fName || mName || mMaiden)) {
    const nextChildYear = matchedBirth?.year || estBirthYear;
    const fLabel = level === 1 ? (info.isMother ? 'Дід (по матері)' : 'Дід (по батьку)') : 'Прадід';
    const mLabel = level === 1 ? (info.isMother ? 'Баба (по матері)' : 'Баба (по батьку)') : 'Прабаба';
    const [fNode, mNode] = await Promise.all([
      fName ? buildAncestorBranch(db, vocab, {
        label: fLabel,
        name: fName,
        surname: node.surname,
        fatherName: matchedBirth?.ff_name || '',
        motherName: matchedBirth?.fm_name || '',
        motherMaiden: matchedBirth?.fm_maiden || '',
        childYear: nextChildYear,
        village: node.village,
        isMother: false
      }, level + 1, maxLevel) : Promise.resolve(null),
      (mName || mMaiden) ? buildAncestorBranch(db, vocab, {
        label: mLabel,
        name: mName,
        surname: mMaiden,
        fatherName: matchedBirth?.mf_name || '',
        motherName: matchedBirth?.mm_name || '',
        motherMaiden: matchedBirth?.mm_maiden || '',
        childYear: nextChildYear,
        village: node.village,
        isMother: true
      }, level + 1, maxLevel) : Promise.resolve(null)
    ]);
    node.father = fNode;
    node.mother = mNode;
    if (fNode && mNode) {
      await enrichAncestorCoupleViaMarriage(db, vocab, fNode, mNode, level + 1, maxLevel);
    }
  }

  return node;
}

// Спільний хелпер пошуку шлюбу пари за іменами й прізвищами обох подружжів (v25.30.2)
async function findMarriageForCouple(db, opts) {
  const gNam = String(opts?.groomName || '').trim();
  const gSur = String(opts?.groomSurname || '').trim();
  const bNam = String(opts?.brideName || '').trim();
  const bSur = String(opts?.brideSurname || '').trim();
  if (!gNam || !gSur || !bNam || !bSur) return null;
  const cYr = Number(opts?.childYear || 0) || null;
  const gF = String(opts?.groomFather || '').trim();
  const gMm = String(opts?.groomMotherMaiden || '').trim();
  const bF = String(opts?.brideFather || '').trim();
  const bMm = String(opts?.brideMotherMaiden || '').trim();

  const candById = new Map();
  const q1 = (await db.prepare(
    'SELECT * FROM marriages WHERE groom_surname = ? AND groom_name = ? ORDER BY year ASC LIMIT 20'
  ).bind(gSur, gNam).all()).results || [];
  for (const m of q1) candById.set(String(m.id), m);
  // Якщо шукаємо за нареченим і немає точного збігу за іменем нареченої (або навпаки — близьке ім'я в нареченого), підтягуємо також за нареченою
  const hasExactInQ1 = q1.some(m => namesMatch(m.bride_name, bNam) && surnamesMatch(m.bride_surname, bSur));
  if (!hasExactInQ1) {
    const q2 = (await db.prepare(
      'SELECT * FROM marriages WHERE bride_surname = ? AND bride_name = ? ORDER BY year ASC LIMIT 20'
    ).bind(bSur, bNam).all()).results || [];
    for (const m of q2) if (!candById.has(String(m.id))) candById.set(String(m.id), m);
  }
  const mCandRows = [...candById.values()];
  const scored = [];
  for (const m of mCandRows) {
    if (!surnamesMatch(m.groom_surname, gSur) || !surnamesMatch(m.bride_surname, bSur)) continue;
    const gExact = namesMatch(m.groom_name, gNam);
    const gNear = !gExact && namesNearMatch(m.groom_name, gNam);
    const bExact = namesMatch(m.bride_name, bNam);
    const bNear = !bExact && namesNearMatch(m.bride_name, bNam);
    // Допускаємо близьке ім'я щонайбільше в ОДНОГО з подружжів, коли інший збігається точно (v25.32.0)
    if (!((gExact && (bExact || bNear)) || (bExact && gNear))) continue;
    if (cYr && m.year && (Number(m.year) > cYr + 2 || (cYr - Number(m.year)) > 38)) continue;
    if (gF && m.groom_father_name && !namesNearMatch(gF, m.groom_father_name)) continue;
    if (gMm && m.groom_mother_maiden && !surnamesMatch(gMm, m.groom_mother_maiden)) continue;
    if (bF && m.bride_father_name && !namesNearMatch(bF, m.bride_father_name)) continue;
    if (bMm && m.bride_mother_maiden && !surnamesMatch(bMm, m.bride_mother_maiden)) continue;
    let sc = (gExact && bExact) ? 20 : 8;
    let gpHits = 0;
    if (gF && m.groom_father_name && namesNearMatch(gF, m.groom_father_name)) { sc += namesMatch(gF, m.groom_father_name) ? 15 : 10; gpHits++; }
    if (gMm && m.groom_mother_maiden && surnamesMatch(gMm, m.groom_mother_maiden)) { sc += 15; gpHits++; }
    if (bF && m.bride_father_name && namesNearMatch(bF, m.bride_father_name)) { sc += namesMatch(bF, m.bride_father_name) ? 15 : 10; gpHits++; }
    if (bMm && m.bride_mother_maiden && surnamesMatch(bMm, m.bride_mother_maiden)) { sc += 15; gpHits++; }
    if (cYr && m.year && Number(m.year) <= cYr && (cYr - Number(m.year)) <= 12) sc += 5;
    scored.push({ m, sc, gpHits, usedNearName: Boolean(gNear || bNear) });
  }
  scored.sort((a, b) => b.sc - a.sc);
  const best = scored[0] || null;
  if (!best) return null;
  if (scored.length > 1 && best.sc < (scored[1].sc + 10)) return null;
  return best;
}

async function enrichAncestorCoupleViaMarriage(db, vocab, fatherNode, motherNode, level, maxLevel) {
  if (!fatherNode || !motherNode) return;
  try {
    const childYr = Number(fatherNode._childYear || motherNode._childYear || 0) || null;
    const childBd = fatherNode._childBirthDate || motherNode._childBirthDate || '';

    // v25.34.0: Жорсткі запобіжники для прив'язки шлюбу предків (дівоче прізвище, батьки-діди, хронологія)
    const marriageFitsAnc = (m, targetNode, otherNode, isBrideSide) => {
      if (childYr && m.year && (Number(m.year) > childYr + 2 || (childYr - Number(m.year)) > 38)) return false;
      const mSur = isBrideSide ? (m.bride_surname || '') : (m.groom_surname || '');
      const tSur = String(targetNode.surname || '').trim();
      const oSur = String(otherNode.surname || '').trim();
      const tSurIsMarried = Boolean(isBrideSide && tSur && oSur && surnamesMatch(tSur, oSur));
      // Якщо дівоче прізвище в метриці дитини вказано (і це не шлюбне прізвище чоловіка), воно МУСИТЬ збігатися!
      if (tSur && !tSurIsMarried && mSur && !surnamesMatch(mSur, tSur)) return false;
      // Вето по дідах/бабах: якщо батьки targetNode вже відомі з метрики дитини — не мають суперечити шлюбу
      const mFather = isBrideSide ? (m.bride_father_name || '') : (m.groom_father_name || '');
      const mMotherMaiden = isBrideSide ? (m.bride_mother_maiden || '') : (m.groom_mother_maiden || '');
      if (targetNode.father?.name && mFather && !namesNearMatch(targetNode.father.name, mFather)) return false;
      if (targetNode.mother?.surname && mMotherMaiden && !surnamesMatch(targetNode.mother.surname, mMotherMaiden)) return false;
      return true;
    };

    // Case A: father has birthId, mother is unlinked -> look up father's marriage to link mother
    if (fatherNode.birthId && !motherNode.birthId && !motherNode.marriageId) {
      const mRes = await db.prepare('SELECT * FROM marriages WHERE groom_birth_id = ? ORDER BY year ASC LIMIT 6').bind(String(fatherNode.birthId)).all();
      const mList = (mRes.results || []).filter(m => marriageFitsAnc(m, motherNode, fatherNode, true));
      const matchedM = mList.find(m =>
        (!motherNode.name || namesMatch(m.bride_name, motherNode.name)) &&
        (!motherNode.surname || surnamesMatch(m.bride_surname, motherNode.surname))
      ) || mList.find(m =>
        (!motherNode.name || namesNearMatch(m.bride_name, motherNode.name)) &&
        (!motherNode.surname || surnamesMatch(m.bride_surname, motherNode.surname))
      ) || (mList.length === 1 && (!motherNode.surname || surnamesMatch(motherNode.surname, fatherNode.surname)) && (!motherNode.name || namesNearMatch(mList[0].bride_name, motherNode.name)) ? mList[0] : null);
      if (matchedM) {
        let mb = null;
        let mbDeath = null;
        if (matchedM.bride_birth_id) {
          mb = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(matchedM.bride_birth_id).trim()).first();
          if (mb) {
            const dm = await loadDeathMapForBirths(db, [mb]);
            mbDeath = dm.get(String(mb.id)) || null;
          }
        }
        // Жорстке вето по даті смерті нареченої до народження дитини
        if (!isDeadBeforeChild(mbDeath, childYr, childBd, true)) {
          motherNode.marriageId = String(matchedM.id);
          motherNode.marriageRole = 'bride';
          if (mb) {
            motherNode.birthId = String(mb.id);
            motherNode.name = mb.name || motherNode.name;
            motherNode.surname = mb.surname || motherNode.surname;
            motherNode.birthDate = mb.birth_date || motherNode.birthDate;
            motherNode.deathDate = mbDeath?.deathDate || motherNode.deathDate || '';
            motherNode.year = mb.year || motherNode.year;
            motherNode.estBirthYear = mb.year || motherNode.estBirthYear;
            motherNode.village = mb.village || motherNode.village;
            motherNode.matchStatus = 'marriage_link';
          } else {
            if (matchedM.bride_village && !motherNode.village) motherNode.village = matchedM.bride_village;
            const ageNum = parseInt(String(matchedM.bride_age || '').replace(/[^\d]/g, ''), 10);
            if (matchedM.year && ageNum >= 14 && ageNum <= 70) motherNode.estBirthYear = matchedM.year - ageNum;
            motherNode.matchStatus = 'marriage_link';
          }
          // Populate mother's parents if missing and within depth
          if (level < maxLevel && !motherNode.father && !motherNode.mother) {
            const mf = mb?.father_name || matchedM.bride_father_name || '';
            const mm = mb?.mother_name || matchedM.bride_mother_name || '';
            const mmd = mb?.mother_maiden || matchedM.bride_mother_maiden || '';
            if (mf || mm || mmd) {
              const nextChildYear = motherNode.year || motherNode.estBirthYear || null;
              const fLabel = level === 1 ? 'Дід (по матері)' : 'Прадід';
              const mLabel = level === 1 ? 'Баба (по матері)' : 'Прабаба';
              const [fn, mn] = await Promise.all([
                mf ? buildAncestorBranch(db, vocab, { label: fLabel, name: mf, surname: motherNode.surname, fatherName: mb?.ff_name || '', motherName: mb?.fm_name || '', motherMaiden: mb?.fm_maiden || '', childYear: nextChildYear, childBirthDate: mb?.birth_date || '', village: motherNode.village, isMother: false }, level + 1, maxLevel) : Promise.resolve(null),
                (mm || mmd) ? buildAncestorBranch(db, vocab, { label: mLabel, name: mm, surname: mmd, fatherName: mb?.mf_name || '', motherName: mb?.mm_name || '', motherMaiden: mb?.mm_maiden || '', childYear: nextChildYear, childBirthDate: mb?.birth_date || '', village: motherNode.village, isMother: true }, level + 1, maxLevel) : Promise.resolve(null)
              ]);
              motherNode.father = fn;
              motherNode.mother = mn;
              if (fn && mn) await enrichAncestorCoupleViaMarriage(db, vocab, fn, mn, level + 1, maxLevel);
            }
          }
        }
      }
    }
    // Case B: mother has birthId, father is unlinked -> look up mother's marriage to link father
    if (motherNode.birthId && !fatherNode.birthId && !fatherNode.marriageId) {
      const mRes = await db.prepare('SELECT * FROM marriages WHERE bride_birth_id = ? ORDER BY year ASC LIMIT 6').bind(String(motherNode.birthId)).all();
      const mList = (mRes.results || []).filter(m => marriageFitsAnc(m, fatherNode, motherNode, false));
      const matchedM = mList.find(m =>
        (!fatherNode.name || namesMatch(m.groom_name, fatherNode.name)) &&
        (!fatherNode.surname || surnamesMatch(m.groom_surname, fatherNode.surname))
      ) || mList.find(m =>
        (!fatherNode.name || namesNearMatch(m.groom_name, fatherNode.name)) &&
        (!fatherNode.surname || surnamesMatch(m.groom_surname, fatherNode.surname))
      ) || (mList.length === 1 && !fatherNode.surname && (!fatherNode.name || namesNearMatch(mList[0].groom_name, fatherNode.name)) ? mList[0] : null);
      if (matchedM) {
        let fb = null;
        let fbDeath = null;
        if (matchedM.groom_birth_id) {
          fb = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(matchedM.groom_birth_id).trim()).first();
          if (fb) {
            const dm = await loadDeathMapForBirths(db, [fb]);
            fbDeath = dm.get(String(fb.id)) || null;
          }
        }
        if (!isDeadBeforeChild(fbDeath, childYr, childBd, false)) {
          fatherNode.marriageId = String(matchedM.id);
          fatherNode.marriageRole = 'groom';
          if (fb) {
            fatherNode.birthId = String(fb.id);
            fatherNode.name = fb.name || fatherNode.name;
            fatherNode.surname = fb.surname || fatherNode.surname;
            fatherNode.birthDate = fb.birth_date || fatherNode.birthDate;
            fatherNode.deathDate = fbDeath?.deathDate || fatherNode.deathDate || '';
            fatherNode.year = fb.year || fatherNode.year;
            fatherNode.estBirthYear = fb.year || fatherNode.estBirthYear;
            fatherNode.village = fb.village || fatherNode.village;
            fatherNode.matchStatus = 'marriage_link';
          } else {
            if (matchedM.groom_village && !fatherNode.village) fatherNode.village = matchedM.groom_village;
            const ageNum = parseInt(String(matchedM.groom_age || '').replace(/[^\d]/g, ''), 10);
            if (matchedM.year && ageNum >= 14 && ageNum <= 70) fatherNode.estBirthYear = matchedM.year - ageNum;
            fatherNode.matchStatus = 'marriage_link';
          }
          if (level < maxLevel && !fatherNode.father && !fatherNode.mother) {
            const ff = fb?.father_name || matchedM.groom_father_name || '';
            const fm = fb?.mother_name || matchedM.groom_mother_name || '';
            const fmd = fb?.mother_maiden || matchedM.groom_mother_maiden || '';
            if (ff || fm || fmd) {
              const nextChildYear = fatherNode.year || fatherNode.estBirthYear || null;
              const fLabel = level === 0 ? 'Батько' : (level === 1 ? 'Дід (по батьку)' : 'Прадід');
              const mLabel = level === 0 ? 'Мати' : (level === 1 ? 'Баба (по батьку)' : 'Прабаба');
              const [fn, mn] = await Promise.all([
                ff ? buildAncestorBranch(db, vocab, { label: fLabel, name: ff, surname: fatherNode.surname, fatherName: fb?.ff_name || '', motherName: fb?.fm_name || '', motherMaiden: fb?.fm_maiden || '', childYear: nextChildYear, childBirthDate: fb?.birth_date || '', village: fatherNode.village, isMother: false }, level + 1, maxLevel) : Promise.resolve(null),
                (fm || fmd) ? buildAncestorBranch(db, vocab, { label: mLabel, name: fm, surname: fmd, fatherName: fb?.mf_name || '', motherName: fb?.mm_name || '', motherMaiden: fb?.mm_maiden || '', childYear: nextChildYear, childBirthDate: fb?.birth_date || '', village: fatherNode.village, isMother: true }, level + 1, maxLevel) : Promise.resolve(null)
              ]);
              fatherNode.father = fn;
              fatherNode.mother = mn;
              if (fn && mn) await enrichAncestorCoupleViaMarriage(db, vocab, fn, mn, level + 1, maxLevel);
            }
          }
        }
      }
    }

    // Case C (v25.30.1 + v25.34.0): якщо батько або мати досі без birthId і без marriageId,
    // шукаємо їхній спільний шлюб за іменами й прізвищами обох подружжів (із жорстким вето по даті смерті!)
    const needFatherM = !fatherNode.birthId && !fatherNode.marriageId;
    const needMotherM = !motherNode.birthId && !motherNode.marriageId;
    if ((needFatherM || needMotherM) && fatherNode.name && fatherNode.surname && motherNode.name && motherNode.surname) {
      const bestC = await findMarriageForCouple(db, {
        groomName: fatherNode.name,
        groomSurname: fatherNode.surname,
        brideName: motherNode.name,
        brideSurname: motherNode.surname,
        childYear: childYr,
        groomFather: fatherNode.father?.name || '',
        groomMotherMaiden: fatherNode.mother?.surname || '',
        brideFather: motherNode.father?.name || '',
        brideMotherMaiden: motherNode.mother?.surname || ''
      });
      if (bestC) {
        const matchedM = bestC.m;
        const applyMarriageToAnc = async (targetNode, isBrideSide) => {
          const bIdCol = isBrideSide ? matchedM.bride_birth_id : matchedM.groom_birth_id;
          let tb = null;
          let tbDeath = null;
          if (bIdCol) {
            tb = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(bIdCol).trim()).first();
            if (tb) {
              const dm = await loadDeathMapForBirths(db, [tb]);
              tbDeath = dm.get(String(tb.id)) || null;
            }
          }
          // Жорстке вето: не прив'язуємо батька/матір зі шлюбу, якщо ця особа померла до народження дитини
          if (isDeadBeforeChild(tbDeath, childYr, childBd, isBrideSide)) return;
          targetNode.marriageId = String(matchedM.id);
          targetNode.marriageRole = isBrideSide ? 'bride' : 'groom';
          if (tb) {
            targetNode.birthId = String(tb.id);
            targetNode.name = tb.name || targetNode.name;
            targetNode.surname = tb.surname || targetNode.surname;
            targetNode.birthDate = tb.birth_date || targetNode.birthDate;
            targetNode.deathDate = tbDeath?.deathDate || targetNode.deathDate || '';
            targetNode.year = tb.year || targetNode.year;
            targetNode.estBirthYear = tb.year || targetNode.estBirthYear;
            targetNode.village = tb.village || targetNode.village;
          } else {
            const mVil = isBrideSide ? matchedM.bride_village : matchedM.groom_village;
            if (mVil && !targetNode.village) targetNode.village = mVil;
            const ageStr = isBrideSide ? matchedM.bride_age : matchedM.groom_age;
            const ageNum = parseInt(String(ageStr || '').replace(/[^\d]/g, ''), 10);
            if (matchedM.year && ageNum >= 14 && ageNum <= 70) targetNode.estBirthYear = Number(matchedM.year) - ageNum;
          }
          targetNode.matchStatus = 'marriage_link';
          targetNode.edgeProvenance = bestC.gpHits >= 1
            ? {
                level: 'verified',
                code: '✓',
                label: 'Вірний зв’язок (зі шлюбу)',
                score: 100 + bestC.sc,
                detail: `Підтверджено через шлюб батьків (${matchedM.marriage_date || matchedM.year || '#' + matchedM.id}) зі збігом імен обох подружжів та дідів.`
              }
            : {
                level: 'metric',
                code: 'М',
                label: 'Зі шлюбу батьків',
                score: 85 + bestC.sc,
                detail: `Прив’язано до картки зі шлюбу батьків (${matchedM.marriage_date || matchedM.year || '#' + matchedM.id}) за збігом обох подружжів.`
              };
        };
        if (needFatherM) await applyMarriageToAnc(fatherNode, false);
        if (needMotherM) await applyMarriageToAnc(motherNode, true);
      }
    }

    // Критерії Б1 (шлюб + адреса) та Б2 (унікальна пара ±25 р.) для зв'язку предків (v25.23)
    const canUpgrade = (nd) => nd && (nd.birthId || nd.marriageId) && nd.edgeProvenance
      && nd.edgeProvenance.level !== 'verified'
      && nd.edgeProvenance.label !== 'Потребує перевірки';
    if (canUpgrade(fatherNode) || canUpgrade(motherNode)) {
      const cYr = Number(fatherNode._childYear || motherNode._childYear || 0) || null;
      const cVil = String(fatherNode._childVillage || motherNode._childVillage || '').trim().toLowerCase().replace(/['’`\-]/g, '');
      const cHouse = String(fatherNode._childHouse || motherNode._childHouse || '').trim();
      let coupleM = null;
      let mCandidates = [];
      if (fatherNode.birthId) {
        mCandidates = (await db.prepare('SELECT * FROM marriages WHERE groom_birth_id = ? ORDER BY year ASC LIMIT 6').bind(String(fatherNode.birthId)).all()).results || [];
      }
      if (!mCandidates.length && motherNode.birthId) {
        mCandidates = (await db.prepare('SELECT * FROM marriages WHERE bride_birth_id = ? ORDER BY year ASC LIMIT 6').bind(String(motherNode.birthId)).all()).results || [];
      }
      if (!mCandidates.length && fatherNode.surname && motherNode.surname && cYr) {
        const gStem = String(fatherNode.surname).trim().slice(0, 5);
        const bStem = String(motherNode.surname).trim().slice(0, 5);
        mCandidates = (await db.prepare(
          'SELECT * FROM marriages WHERE year BETWEEN ? AND ? AND groom_surname LIKE ? AND bride_surname LIKE ? ORDER BY year ASC LIMIT 12'
        ).bind(cYr - 30, cYr + 1, `${gStem}%`, `${bStem}%`).all()).results || [];
      }
      coupleM = mCandidates.find(m => {
        const my = m.year ? Number(m.year) : null;
        if (my && cYr && (cYr < my - 1 || cYr > my + 30)) return false;
        return namesMatch(m.groom_name, fatherNode.name) && surnamesMatch(m.groom_surname, fatherNode.surname)
          && namesMatch(m.bride_name, motherNode.name) && surnamesMatch(m.bride_surname, motherNode.surname);
      }) || null;

      if (coupleM) {
        const normV = (s) => String(s || '').trim().toLowerCase().replace(/['’`\-]/g, '');
        const mVils = new Set([normV(coupleM.groom_village), normV(coupleM.bride_village)].filter(Boolean));
        const mHouses = new Set([String(coupleM.groom_house || '').trim(), String(coupleM.bride_house || '').trim()].filter(Boolean));
        const addrMatch = Boolean(cVil && mVils.has(cVil) && cHouse && mHouses.has(cHouse));
        let upgradedProv = null;
        if (addrMatch) {
          upgradedProv = {
            level: 'verified',
            code: '✓',
            label: 'Вірний зв’язок (шлюб + адреса)',
            detail: `Автоматично підтверджено: шлюб${coupleM.year ? ` ${coupleM.year} р.` : ''}, збіг обох батьків і буд. №${cHouse}.`
          };
        } else if (coupleM.year) {
          const my = Number(coupleM.year);
          const gStem = String(coupleM.groom_surname || '').trim().slice(0, 5);
          const bStem = String(coupleM.bride_surname || '').trim().slice(0, 5);
          const near = (await db.prepare(
            'SELECT id, groom_name, groom_surname, bride_name, bride_surname FROM marriages WHERE year BETWEEN ? AND ? AND groom_surname LIKE ? AND bride_surname LIKE ? LIMIT 10'
          ).bind(my - 25, my + 25, `${gStem}%`, `${bStem}%`).all()).results || [];
          const sameCouple = near.filter(r =>
            namesMatch(r.groom_name, coupleM.groom_name) && surnamesMatch(r.groom_surname, coupleM.groom_surname)
            && namesMatch(r.bride_name, coupleM.bride_name) && surnamesMatch(r.bride_surname, coupleM.bride_surname)
          );
          if (sameCouple.length <= 1) {
            upgradedProv = {
              level: 'verified',
              code: '✓',
              label: 'Вірний зв’язок (унікальна пара)',
              detail: `Автоматично підтверджено: шлюб ${my} р., збіг обох батьків і відсутність пар-тезок у базі (±25 р.).`
            };
          }
        }
        if (upgradedProv) {
          if (canUpgrade(fatherNode)) fatherNode.edgeProvenance = { ...upgradedProv };
          if (canUpgrade(motherNode)) motherNode.edgeProvenance = { ...upgradedProv };
        }
      }
    }
    delete fatherNode._childYear; delete fatherNode._childVillage; delete fatherNode._childHouse;
    delete motherNode._childYear; delete motherNode._childVillage; delete motherNode._childHouse;
  } catch (_) {}
}




const PATRONYMIC_TO_FATHER = {
  'іванович': 'Іван', 'іванівна': 'Іван', 'йоанович': 'Іван', 'йоанівна': 'Іван',
  'михайлович': 'Михайло', 'михайлівна': 'Михайло',
  'васильович': 'Василь', 'василівна': 'Василь',
  'петрович': 'Петро', 'петрівна': 'Петро',
  'павлович': 'Павло', 'павлівна': 'Павло',
  'степанович': 'Степан', 'степанівна': 'Степан',
  'стефанович': 'Стефан', 'стефанівна': 'Стефан',
  'григорович': 'Григорій', 'григорівна': 'Григорій',
  'федорович': 'Федір', 'федорівна': 'Федір', 'теодорович': 'Теодор', 'теодорівна': 'Теодор',
  'миколайович': 'Микола', 'миколаївна': 'Микола',
  'дмитрович': 'Дмитро', 'дмитрівна': 'Дмитро',
  'олексійович': 'Олексій', 'олексіївна': 'Олексій', 'алексійович': 'Олексій', 'алексіївна': 'Олексій',
  'андрійович': 'Андрій', 'андріївна': 'Андрій',
  'семенович': 'Семен', 'семенівна': 'Семен',
  'йосипович': 'Йосип', 'йосипівна': 'Йосип', 'йосифович': 'Йосип', 'йосифівна': 'Йосип', 'осипович': 'Осип', 'осипівна': 'Осип',
  'якович': 'Яків', 'яківна': 'Яків', 'яковлевич': 'Яків', 'яковлівна': 'Яків',
  'ілліч': 'Ілля', 'іллівна': 'Ілля', 'ільїч': 'Ілля',
  'юрійович': 'Юрій', 'юріївна': 'Юрій',
  'лукич': 'Лука', 'луківна': 'Лука', 'лукович': 'Лука',
  'хомич': 'Хома', 'хомівна': 'Хома', 'фомич': 'Хома',
  'савич': 'Сава', 'савівна': 'Сава',
  'кузьмич': 'Кузьма', 'кузьмівна': 'Кузьма',
  'данилович': 'Данило', 'данилівна': 'Данило',
  'кирилович': 'Кирило', 'кирилівна': 'Кирило',
  'гаврилович': 'Гаврило', 'гаврилівна': 'Гаврило',
  'самійлович': 'Самійло', 'самійлівна': 'Самійло', 'самойлович': 'Самійло',
  'прокопович': 'Прокіп', 'прокопівна': 'Прокіп',
  'максимович': 'Максим', 'максимівна': 'Максим',
  'романович': 'Роман', 'романівна': 'Роман',
  'богданович': 'Богдан', 'богданівна': 'Богдан',
  'володимирович': 'Володимир', 'володимирівна': 'Володимир',
  'тарасович': 'Тарас', 'тарасівна': 'Тарас',
  'тимофійович': 'Тимофій', 'тимофіївна': 'Тимофій',
  'онуфрійович': 'Онуфрій', 'онуфріївна': 'Онуфрій',
  'матвійович': 'Матвій', 'матвіївна': 'Матвій',
  'сергійович': 'Сергій', 'сергіївна': 'Сергій',
  'євгенович': 'Євген', 'євгенівна': 'Євген', 'євгенійович': 'Євген', 'євгеніївна': 'Євген',
  'олександрович': 'Олександр', 'олександрівна': 'Олександр',
  'костянтинович': 'Костянтин', 'костянтинівна': 'Костянтин',
  'антонович': 'Антон', 'антонівна': 'Антон',
  'пилипович': 'Пилип', 'пилипівна': 'Пилип',
  'гнатович': 'Гнат', 'гнатівна': 'Гнат', 'ігнатович': 'Ігнат', 'ігнатівна': 'Ігнат',
  "дем'янович": "Дем'ян", "дем'янівна": "Дем'ян",
  'омелянович': 'Омелян', 'омелянівна': 'Омелян',
  "лук'янович": "Лук'ян", "лук'янівна": "Лук'ян",
  "мар'янович": "Мар'ян", "мар'янівна": "Мар'ян",
  'львович': 'Лев', 'львівна': 'Лев',
  'ігорович': 'Ігор', 'ігорівна': 'Ігор',
  'лазарович': 'Лазар', 'лазарівна': 'Лазар',
  'назарович': 'Назар', 'назарівна': 'Назар',
  'захарович': 'Захар', 'захарівна': 'Захар',
  'миронович': 'Мирон', 'миронівна': 'Мирон',
  'мартинович': 'Мартин', 'мартинівна': 'Мартин',
  'францович': 'Франц', 'францівна': 'Франц',
  'казимирович': 'Казимир', 'казимирівна': 'Казимир',
  'станіславович': 'Станіслав', 'станіславівна': 'Станіслав',
  'ярославович': 'Ярослав', 'ярославівна': 'Ярослав',
  'сильвестрович': 'Сильвестр', 'сильвестрівна': 'Сильвестр',
  'пантелеймонович': 'Пантелеймон', 'пантелеймонівна': 'Пантелеймон',
  'адамович': 'Адам', 'адамівна': 'Адам',
  'янович': 'Ян', 'янівна': 'Ян',
  'панасович': 'Панас', 'панасівна': 'Панас',
  'корнилович': 'Корнило', 'корнилівна': 'Корнило', 'корнійович': 'Корній', 'корніївна': 'Корній',
  'леонтійович': 'Леонтій', 'леонтіївна': 'Леонтій',
  'зиновійович': 'Зиновій', 'зиновіївна': 'Зиновій',
  'зеновійович': 'Зеновій', 'зеновіївна': 'Зеновій',
  'арсенович': 'Арсен', 'арсенівна': 'Арсен',
  'маркович': 'Марко', 'марківна': 'Марко',
  'ількович': 'Ілько', 'ільківна': 'Ілько',
  'леськович': 'Лесько', 'леськівна': 'Лесько',
  'юркович': 'Юрко', 'юрківна': 'Юрко',
  'васькович': 'Васько', 'васьківна': 'Васько',
  'грицькович': 'Грицько', 'грицьківна': 'Грицько',
  'костевич': 'Кость', 'костівна': 'Кость'
};

function fatherNameFromPatronymic(raw) {
  const cleaned = String(raw || '').trim().split(/[\s,;()]+/)[0] || '';
  if (!cleaned || cleaned.length < 4) return '';
  const low = cleaned.toLowerCase().replace(/[`’ʼ]/g, "'");
  if (PATRONYMIC_TO_FATHER[low]) return PATRONYMIC_TO_FATHER[low];
  let stem = '';
  if (/(йович|ївна)$/.test(low)) stem = low.replace(/(йович|ївна)$/, 'й');
  else if (/ьович$/.test(low)) stem = low.replace(/ьович$/, 'ь');
  else if (/(ович|евич|івна|евна|овна)$/.test(low)) stem = low.replace(/(ович|евич|івна|евна|овна)$/, '');
  else if (/ич$/.test(low) && low.length >= 5) stem = low.replace(/ич$/, '');
  if (!stem || stem.length < 2) return '';
  return stem.charAt(0).toUpperCase() + stem.slice(1);
}

function extractYearSimple(val) {
  const m = String(val || '').match(/(1[789]\d{2}|20[012]\d)/);
  return m ? parseInt(m[1], 10) : null;
}

function measureAncestorDepth(node) {
  if (!node) return 0;
  return 1 + Math.max(measureAncestorDepth(node.father), measureAncestorDepth(node.mother));
}

function measureDescendantDepth(list) {
  if (!list || !list.length) return 0;
  let maxD = 1;
  for (const ch of list) {
    if (ch.children && ch.children.length) {
      maxD = Math.max(maxD, 1 + measureDescendantDepth(ch.children));
    }
  }
  return maxD;
}

async function fetchChildrenForMarriage(db, m, limit = 18) {
  if (!m) return [];
  const fName = (m.groom_name || '').trim();
  const fSur = (m.groom_surname || '').trim();
  const mName = (m.bride_name || '').trim();
  const mMaiden = (m.bride_surname || '').trim();
  if (!fName || !mMaiden) return [];
  const conds = ['father_name = ?', 'mother_maiden = ?'];
  const binds = [fName, mMaiden];
  if (fSur) { conds.push('surname = ?'); binds.push(fSur); }
  if (m.year && !Number.isNaN(Number(m.year))) {
    conds.push('year >= ? AND year <= ?');
    binds.push(Number(m.year) - 2, Number(m.year) + 38);
  }
  const fetchLimit = Math.max(limit * 2, 36);
  const sql = `SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids, death_ids FROM births WHERE ${conds.join(' AND ')} ORDER BY year ASC LIMIT ${fetchLimit}`;
  const res = await db.prepare(sql).bind(...binds).all();
  const rows = res.results || [];
  // Перевіряємо ім'я матері: точний збіг (namesMatch) або контекстно-захищений близький варіант (namesNearMatch — напр. Марина ↔ Марія)
  // з обов'язковою перевіркою батьків нареченої та біологічним захистом < 240 днів від дітей з точним іменем (v25.32.0)
  if (!mName) return rows.slice(0, limit);
  const exactRows = [];
  const nearCand = [];
  for (const r of rows) {
    if (!r.mother_name || namesMatch(r.mother_name, mName)) {
      exactRows.push(r);
    } else if (namesNearMatch(r.mother_name, mName)) {
      // Перевірка батьків нареченої (якщо вказані в обох метриках — не мають суперечити)
      if (m.bride_father_name && r.mf_name && !namesNearMatch(r.mf_name, m.bride_father_name)) continue;
      if (m.bride_mother_maiden && r.mm_maiden && !surnamesMatch(r.mm_maiden, m.bride_mother_maiden)) continue;
      if (m.bride_mother_name && r.mm_name && !namesNearMatch(r.mm_name, m.bride_mother_name)) continue;
      nearCand.push(r);
    }
  }
  const exactDays = exactRows.map(r => parseBirthDayUtc(r.birth_date)).filter(d => d !== null);
  const acceptedNear = nearCand.filter(r => {
    const rd = parseBirthDayUtc(r.birth_date);
    if (rd !== null && exactDays.length) {
      for (const ed of exactDays) {
        const diff = Math.abs(rd - ed);
        if (diff > 2 && diff < 240) return false;
      }
    }
    return true;
  });
  const filtered = acceptedNear.length
    ? [...exactRows, ...acceptedNear].sort((a, b) => (a.year || 9999) - (b.year || 9999))
    : exactRows;
  return filtered.slice(0, limit);
}

export {
  EDGE_RANK,
  NAME_NEAR_GROUPS,
  NAME_NEAR_MAP,
  PATRONYMIC_TO_FATHER,
  buildAncestorBranch,
  buildSurnameLookup,
  combineCoupleChildEdge,
  enrichAncestorCoupleViaMarriage,
  evaluateParentChildEdge,
  extractYearSimple,
  fatherNameFromPatronymic,
  fetchChildrenForMarriage,
  findMarriageForCouple,
  getNearNameVariants,
  isDeadBeforeChild,
  loadDeathMapForBirths,
  measureAncestorDepth,
  measureDescendantDepth,
  namesMatch,
  namesNearMatch,
  parseBirthDayUtc,
  resolveAncestorBirth,
  splitNameTokens,
  surnamesMatch,
  toFemaleSurname,
  toMaleSurname,
  tokensNearMatch
};
