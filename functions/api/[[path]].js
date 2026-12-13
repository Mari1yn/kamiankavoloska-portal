/**
 * Cloudflare Pages Functions API v2 для kamiankavoloska.org
 * Підтримує:
 * - Точний пошук по одній особі (без змішування прізвища та імені різних людей)
 * - Варіації українських/архівних імен + чоловічі/жіночі закінчення прізвищ
 * - Нечіткий пошук (Levenshtein 1–2 літери + фонетична нормалізація по словнику бази)
 * - Пошук за роком народження / події з допуском ± N років
 * - Множинний вибір (кілька прізвищ, імен, сіл)
 * - Розширений пошук по кожному полю в усіх 4 реєстрах
 * - Пошук сім'ї (чоловік + жінка: шлюб, діти, онуки по батьку й по матері)
 */

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=30'
};

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function splitCsv(str) {
  if (!str) return [];
  return String(str).split(',').map(s => s.trim()).filter(Boolean);
}

function splitIds(str) {
  return splitCsv(str);
}

// Канонічні та архівні групи синонімів імен для Кам'янки Волоської
const NAME_GROUPS = [
  ['ганна', 'анна', 'ганя', 'аня'],
  ['оксана', 'ксенія', 'ксеня', 'аксенія'],
  ['федір', 'теодор', 'федько', 'федор', 'тодор'],
  ['степан', 'стефан', 'стефко'],
  ['іван', 'ян', 'іоан', 'іоанн', 'іванко'],
  ['євдокія', 'єва', 'євка', 'ева', 'євва', 'явдоха'],
  ['параскевія', 'параскева', 'параска', 'параня'],
  ['йосип', 'йосиф', 'осип', 'юзеф'],
  ['марія', 'марійка', 'маріана', 'маріанна', 'маруся'],
  ['василь', 'базиль', 'василій'],
  ['микола', 'николай', 'миколай', 'міколай'],
  ['михайло', 'михаїл', 'міхал', 'михалко'],
  ['григорій', 'гриць', 'грицько', 'гжегож'],
  ['дмитро', 'димитрій', 'дмитрий'],
  ['петро', 'пйотр', 'петр'],
  ['олена', 'єлена', 'гелена', 'лена'],
  ['катерина', 'екатерина', 'катажина', 'кася'],
  ['тетяна', 'татіана', 'татьяна', 'таня'],
  ['матвій', 'матей', 'матеуш', 'матвії'],
  ['кузьма', 'козьма', 'косма'],
  ['гаврило', 'гавриїл', 'гаврііл'],
  ['ігнатій', 'гнат', 'ігнат'],
  ['констянтин', 'костянтин', 'кость'],
  ['максим', 'максиміліан', 'максиміан'],
  ['феодосія', 'теодозія', 'федосія', 'федоська'],
  ['єфимія', 'євфимія', 'юхимія'],
  ['олексій', 'олекса', 'алексій', 'алексей'],
  ['павло', 'павел', 'павлик'],
  ['семен', 'симеон', 'симон'],
  ['тимофій', 'тимко', 'тимотей'],
  ['данило', 'даниїл', 'даніель'],
  ['андрій', 'андрей', 'енджей'],
  ['яків', 'яков', 'якуб', 'яцько'],
  ['юрій', 'георгій', 'єжи', 'юркій'],
  ['анастасія', 'настя', 'настасія'],
  ['софія', 'зофія', 'зося'],
  ['пелагія', 'пелагея', 'палагна'],
  ['уляна', 'юліана', 'юліанна', 'уля'],
  ['розалія', 'роза', 'рузя'],
  ['агафія', 'гафія', 'агата'],
  ['агрипина', 'горпина'],
  ['марта', 'марфа'],
  ['христина', 'кристина'],
  ['варвара', 'барбара'],
  ['текля', 'фекла'],
  ['февронія', 'хаврона'],
  ['домна', 'домініка', 'домніка'],
  ['лука', 'лукаш', 'лукіян'],
  ['хома', 'тома', 'томаш'],
  ['пилип', 'филип', 'філіп'],
  ['захарій', 'захар', 'захарія'],
  ['клим', 'климентій', 'климент'],
  ['назар', 'назарій'],
  ['лаврентій', 'лаврін', 'ваужинець'],
  ['онуфрій', 'онуфрей'],
  ['прокіп', 'прокопій'],
  ['сильвестр', 'сельвестр'],
  ['атанасій', 'опанас', 'афанасій', 'панас'],
  ['теодозій', 'феодосій', 'федосій'],
  ['ілля', 'ілія', 'еліаш'],
  ['роман', 'ромко'],
  ['богдан', 'теодозій'],
  ['володимир', 'влодзімєж']
];

const NAME_SYNONYM_MAP = new Map();
for (const grp of NAME_GROUPS) {
  for (const w of grp) {
    NAME_SYNONYM_MAP.set(w, grp);
  }
}

function normPhonetic(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/['’`ʼ\-]/g, '')
    .replace(/[їиіы]/g, 'і')
    .replace(/[єеэ]/g, 'е')
    .replace(/ґ/g, 'г')
    .replace(/щ/g, 'шч');
}

function surnameStem(s) {
  const w = String(s || '').toLowerCase().trim();
  if (w.length <= 4) return w;
  return w.replace(/(ська|ський|цька|цький|зька|зький|ова|ева|єва|іна|ина|иха|а|ий|ій)$/, '');
}

function levenshtein(a, b, maxDist = 2) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[lb];
}

// Модульний кеш словника в межах ізоляту Cloudflare Worker
let memVocab = null;
let memFilters = null;

async function getVocabAndFilters(db) {
  if (memVocab && memFilters) {
    return { vocab: memVocab, filters: memFilters };
  }
  const [vRow, fRow] = await Promise.all([
    db.prepare("SELECT value_json FROM portal_stats WHERE key = 'vocab'").first(),
    db.prepare("SELECT value_json FROM portal_stats WHERE key = 'filters'").first()
  ]);

  if (fRow && fRow.value_json) {
    memFilters = JSON.parse(fRow.value_json);
  } else {
    memFilters = { births: [], marriages: [], deaths: [], graves: [], books: [] };
  }

  if (vRow && vRow.value_json) {
    const parsed = JSON.parse(vRow.value_json);
    memVocab = prepareVocab(parsed.surnames || [], parsed.names || []);
  } else {
    // Автоматичний fallback, якщо база ще не оновлювалася новим sync_to_d1.py
    const [sRes, nRes] = await Promise.all([
      db.prepare(`
        SELECT surname AS v, COUNT(*) AS c FROM (
          SELECT surname FROM births WHERE surname != ''
          UNION ALL SELECT mother_maiden AS surname FROM births WHERE mother_maiden != ''
          UNION ALL SELECT groom_surname AS surname FROM marriages WHERE groom_surname != ''
          UNION ALL SELECT bride_surname AS surname FROM marriages WHERE bride_surname != ''
          UNION ALL SELECT surname FROM deaths WHERE surname != ''
          UNION ALL SELECT surname FROM graves WHERE surname != ''
        ) GROUP BY surname ORDER BY c DESC LIMIT 3500
      `).all(),
      db.prepare(`
        SELECT name AS v, COUNT(*) AS c FROM (
          SELECT name FROM births WHERE name != ''
          UNION ALL SELECT father_name AS name FROM births WHERE father_name != ''
          UNION ALL SELECT mother_name AS name FROM births WHERE mother_name != ''
          UNION ALL SELECT groom_name AS name FROM marriages WHERE groom_name != ''
          UNION ALL SELECT bride_name AS name FROM marriages WHERE bride_name != ''
          UNION ALL SELECT name FROM deaths WHERE name != ''
          UNION ALL SELECT name FROM graves WHERE name != ''
        ) GROUP BY name ORDER BY c DESC LIMIT 1200
      `).all()
    ]);
    memVocab = prepareVocab(
      (sRes.results || []).map(r => [r.v, r.c]),
      (nRes.results || []).map(r => [r.v, r.c])
    );
  }
  return { vocab: memVocab, filters: memFilters };
}

function prepareVocab(surnamesRaw, namesRaw) {
  const prep = arr => arr.map(([word, count]) => ({
    w: word,
    l: word.toLowerCase(),
    p: normPhonetic(word),
    st: surnameStem(word),
    c: count
  }));
  return {
    rawSurnames: surnamesRaw,
    rawNames: namesRaw,
    surnames: prep(surnamesRaw),
    names: prep(namesRaw)
  };
}

/**
 * Розширює список введених прізвищ або імен відповідно до режиму:
 * - 'exact': лише точний збіг (регістронезалежний)
 * - 'variants': точні + синоніми імен / чоловічі-жіночі закінчення прізвищ
 * - 'fuzzy': усе з variants + Levenshtein (1–2 літери) + фонетична схожість
 */
function expandTerms(inputs, kind, mode, vocab, maxTotal = 24) {
  const cleanInputs = inputs.map(s => String(s || '').trim()).filter(Boolean);
  if (!cleanInputs.length) return { values: [], matched: [] };

  const dict = kind === 'surname' ? vocab.surnames : vocab.names;
  const scored = new Map(); // word -> { score, count }

  const addCand = (word, score, count = 0) => {
    const prev = scored.get(word);
    if (!prev || score < prev.score) {
      scored.set(word, { score, count });
    }
  };

  for (const raw of cleanInputs) {
    const low = raw.toLowerCase();
    const phon = normPhonetic(raw);
    const stem = kind === 'surname' ? surnameStem(raw) : low;

    // Завжди додаємо саме введене слово
    addCand(raw, 0, 999999);

    if (mode === 'exact') {
      for (const item of dict) {
        if (item.l === low) addCand(item.w, 0, item.c);
      }
      continue;
    }

    // Режим variants або fuzzy
    const nameSyns = kind === 'name' ? (NAME_SYNONYM_MAP.get(low) || [low]) : [];
    const nameSynSet = new Set(nameSyns);

    const maxDist = mode === 'fuzzy' ? (phon.length >= 6 ? 2 : 1) : 0;

    for (const item of dict) {
      if (item.l === low) {
        addCand(item.w, 0, item.c);
        continue;
      }
      if (kind === 'name') {
        if (nameSynSet.has(item.l)) {
          addCand(item.w, 0.5, item.c);
          continue;
        }
        if (item.p === phon) {
          addCand(item.w, 0.8, item.c);
          continue;
        }
        if (mode === 'fuzzy' && maxDist > 0) {
          const d = levenshtein(phon, item.p, maxDist);
          if (d <= maxDist) {
            addCand(item.w, 1 + d, item.c);
          }
        }
      } else {
        // Прізвище: рід (-ський/-ська, -ий/-а, -ів/-ова) і фонетика
        if (item.p === phon) {
          addCand(item.w, 0.4, item.c);
          continue;
        }
        if (stem.length >= 4 && item.st === stem) {
          addCand(item.w, 0.6, item.c);
          continue;
        }
        if (stem.length >= 4 && normPhonetic(item.st) === normPhonetic(stem)) {
          addCand(item.w, 0.9, item.c);
          continue;
        }
        if (mode === 'fuzzy' && maxDist > 0) {
          const d = levenshtein(phon, item.p, maxDist);
          if (d <= maxDist) {
            addCand(item.w, 1 + d, item.c);
          } else if (stem.length >= 4 && item.st.length >= 4) {
            const ds = levenshtein(normPhonetic(stem), normPhonetic(item.st), 1);
            if (ds <= 1) addCand(item.w, 2.2, item.c);
          }
        }
      }
    }
  }

  const sorted = Array.from(scored.entries())
    .sort((a, b) => (a[1].score - b[1].score) || (b[1].count - a[1].count))
    .slice(0, maxTotal);

  const values = sorted.map(([w]) => w);
  const inputLows = new Set(cleanInputs.map(x => x.toLowerCase()));
  const extraMatched = sorted.filter(([w]) => !inputLows.has(w.toLowerCase())).map(([w]) => w);
  return { values, matched: extraMatched };
}

function buildInClause(col, values, binds) {
  if (!values || !values.length) return null;
  if (values.length === 1) {
    binds.push(values[0]);
    return `${col} = ? COLLATE NOCASE`;
  }
  const ph = values.map(() => '?').join(',');
  binds.push(...values);
  return `${col} IN (${ph}) COLLATE NOCASE`;
}

function buildLikeOrClause(col, values, binds) {
  if (!values || !values.length) return null;
  const parts = values.map(v => {
    binds.push(`%${v}%`);
    return `${col} LIKE ?`;
  });
  return parts.length === 1 ? parts[0] : `(${parts.join(' OR ')})`;
}

function buildFtsQuery(raw) {
  const tokens = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/["'*^():{}\[\]]+/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 0);
  if (!tokens.length) return '';
  return tokens.map(t => `"${t}"*`).join(' AND ');
}

function parseYearFromDate(str) {
  if (!str) return null;
  const m = String(str).match(/(1[789]\d{2}|20[012]\d)/);
  return m ? parseInt(m[1], 10) : null;
}

function parseAgeYears(ageStr) {
  if (!ageStr) return null;
  const s = String(ageStr).toLowerCase().trim();
  if (/міс|тиж|дн|год/.test(s)) return 0;
  const m = s.match(/(\d+(?:[.,]\d+)?)/);
  return m ? Math.round(parseFloat(m[1].replace(',', '.'))) : null;
}

/**
 * Будує SQL-умову для збігу (прізвище + ім'я) на ОДНІЙ особі.
 * Якщо задано 2 нетипізовані токени (quickTokens = [t1, t2]), перевіряє обидва порядки:
 * (surname=t1 AND name=t2) OR (surname=t2 AND name=t1)
 */
function buildPersonMatchSql(surCol, nameCol, surVals, nameVals, binds, quickPair = null) {
  if (quickPair) {
    const [p1Sur, p1Name, p2Sur, p2Name] = quickPair;
    const branches = [];
    if (p1Sur.length && p1Name.length) {
      const b1 = [];
      b1.push(buildInClause(surCol, p1Sur, binds));
      b1.push(buildInClause(nameCol, p1Name, binds));
      branches.push(`(${b1.join(' AND ')})`);
    }
    if (p2Sur.length && p2Name.length) {
      const b2 = [];
      b2.push(buildInClause(surCol, p2Sur, binds));
      b2.push(buildInClause(nameCol, p2Name, binds));
      branches.push(`(${b2.join(' AND ')})`);
    }
    if (!branches.length) return '1=0';
    return branches.length === 1 ? branches[0] : `(${branches.join(' OR ')})`;
  }
  const parts = [];
  if (surVals && surVals.length) parts.push(buildInClause(surCol, surVals, binds));
  if (nameVals && nameVals.length) parts.push(buildInClause(nameCol, nameVals, binds));
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `(${parts.join(' AND ')})`;
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) {
    return jsonResp({ error: 'Базу D1 (binding: DB) ще не підключено в налаштуваннях Cloudflare Pages.' }, 500);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');

  try {
    // 1. GET /api/stats
    if (path === 'stats') {
      const [row, featuredRes, { filters }] = await Promise.all([
        db.prepare('SELECT value_json FROM portal_stats WHERE key = ?').bind('main').first(),
        db.prepare(`
          SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house, b.death_ids,
                 (SELECT d.death_date FROM deaths d WHERE d.id = TRIM(SUBSTR(b.death_ids || ',', 1, INSTR(b.death_ids || ',', ',') - 1)) LIMIT 1) AS death_date
          FROM births b
          WHERE b.marriage_ids != '' AND b.death_ids != '' AND b.grave_ids != ''
          LIMIT 4
        `).all(),
        getVocabAndFilters(db)
      ]);
      const stats = row ? JSON.parse(row.value_json) : null;
      return jsonResp({ stats, featured: featuredRes.results || [], filters });
    }

    // 2. GET /api/vocab (словник прізвищ, імен, сіл і книг для автопідказок і мультивибору)
    if (path === 'vocab') {
      const { vocab, filters } = await getVocabAndFilters(db);
      return jsonResp({
        surnames: vocab.rawSurnames,
        names: vocab.rawNames,
        filters
      });
    }

    // 3. GET /api/search (розумний пошук особи + ролі + рік ± N + нечіткий пошук + повний текст)
    if (path === 'search') {
      const { vocab } = await getVocabAndFilters(db);
      const q = (url.searchParams.get('q') || '').trim();
      const rawSurnames = splitCsv(url.searchParams.get('surnames'));
      const rawNames = splitCsv(url.searchParams.get('names'));
      const rawVillages = splitCsv(url.searchParams.get('villages'));
      const mode = ['exact', 'variants', 'fuzzy'].includes(url.searchParams.get('mode'))
        ? url.searchParams.get('mode') : 'variants';
      const scope = ['person', 'person_or_parents', 'fulltext'].includes(url.searchParams.get('scope'))
        ? url.searchParams.get('scope') : 'person';
      const yearMode = url.searchParams.get('yearMode') === 'event' ? 'event' : 'birth';
      const birthYear = parseInt(url.searchParams.get('birthYear') || '', 10);
      const yearTol = Math.max(0, Math.min(50, parseInt(url.searchParams.get('yearTol') || '5', 10) || 0));
      let yFrom = parseInt(url.searchParams.get('yFrom') || '', 10);
      let yTo = parseInt(url.searchParams.get('yTo') || '', 10);
      if (!Number.isNaN(birthYear)) {
        yFrom = birthYear - yearTol;
        yTo = birthYear + yearTol;
      }

      const hasCriteria = !!(q || rawSurnames.length || rawNames.length || rawVillages.length || !Number.isNaN(yFrom) || !Number.isNaN(yTo));
      if (!hasCriteria) {
        const [b, m, d, g] = await Promise.all([
          db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, marriage_ids, death_ids, grave_ids FROM births LIMIT 12').all(),
          db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, bride_name, bride_surname, bride_age, groom_village, bride_village, book FROM marriages LIMIT 8').all(),
          db.prepare('SELECT id, name, surname, death_date, year, village, age, birth_ids FROM deaths LIMIT 8').all(),
          db.prepare('SELECT row_id, id, surname, name, patronymic, birth_date, death_date, cemetery, photo_file, birth_ids FROM graves LIMIT 8').all()
        ]);
        return jsonResp({
          births: b.results || [], marriages: m.results || [], deaths: d.results || [], graves: g.results || [],
          counts: { births: (b.results || []).length, marriages: (m.results || []).length, deaths: (d.results || []).length, graves: (g.results || []).length },
          expanded: { surnames: [], names: [] }
        });
      }

      // Режим повного тексту (FTS5)
      if (scope === 'fulltext' && q && !rawSurnames.length && !rawNames.length) {
        const fts = buildFtsQuery(q);
        const [b, m, d, g] = await Promise.all([
          db.prepare('SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house, b.father_name, b.mother_name, b.mother_maiden, b.marriage_ids, b.death_ids, b.grave_ids FROM births_fts f JOIN births b ON b.id = f.id WHERE births_fts MATCH ? LIMIT 40').bind(fts).all(),
          db.prepare('SELECT m.id, m.marriage_date, m.year, m.groom_name, m.groom_surname, m.groom_age, m.bride_name, m.bride_surname, m.bride_age, m.groom_village, m.bride_village, m.book FROM marriages_fts f JOIN marriages m ON m.id = f.id WHERE marriages_fts MATCH ? LIMIT 30').bind(fts).all(),
          db.prepare('SELECT d.id, d.name, d.surname, d.death_date, d.year, d.village, d.age, d.birth_ids FROM deaths_fts f JOIN deaths d ON d.id = f.id WHERE deaths_fts MATCH ? LIMIT 30').bind(fts).all(),
          db.prepare('SELECT g.row_id, g.id, g.surname, g.name, g.patronymic, g.birth_date, g.death_date, g.cemetery, g.photo_file, g.birth_ids FROM graves_fts f JOIN graves g ON g.row_id = f.row_id WHERE graves_fts MATCH ? LIMIT 30').bind(fts).all()
        ]);
        return jsonResp({
          births: b.results || [], marriages: m.results || [], deaths: d.results || [], graves: g.results || [],
          counts: { births: (b.results || []).length, marriages: (m.results || []).length, deaths: (d.results || []).length, graves: (g.results || []).length },
          expanded: { surnames: [], names: [] }
        });
      }

      // Розумний розбір рядка q, якщо не заповнені окремі поля прізвища/імені
      let surExp = expandTerms(rawSurnames, 'surname', mode, vocab, 20);
      let nameExp = expandTerms(rawNames, 'name', mode, vocab, 20);
      let quickPair = null;
      let singleQuickSurs = null;
      let singleQuickNames = null;
      let quickId = null;

      if (q && !rawSurnames.length && !rawNames.length) {
        const toks = q.split(/\s+/).filter(Boolean);
        if (toks.length === 1 && /^\d+$/.test(toks[0])) {
          quickId = toks[0];
        } else if (toks.length === 1) {
          const s1 = expandTerms([toks[0]], 'surname', mode, vocab, 18);
          const n1 = expandTerms([toks[0]], 'name', mode, vocab, 18);
          singleQuickSurs = s1.values;
          singleQuickNames = n1.values;
          surExp = s1;
          nameExp = n1;
        } else if (toks.length >= 2) {
          // Два слова (напр. "Солтис Іван" або "Іван Солтис") -> збіг ОДНІЄЇ особи!
          const aSur = expandTerms([toks[0]], 'surname', mode, vocab, 14);
          const bName = expandTerms([toks[1]], 'name', mode, vocab, 14);
          const bSur = expandTerms([toks[1]], 'surname', mode, vocab, 14);
          const aName = expandTerms([toks[0]], 'name', mode, vocab, 14);
          quickPair = [aSur.values, bName.values, bSur.values, aName.values];
          surExp = { values: [...new Set([...aSur.values, ...bSur.values])], matched: [...new Set([...aSur.matched, ...bSur.matched])] };
          nameExp = { values: [...new Set([...aName.values, ...bName.values])], matched: [...new Set([...aName.matched, ...bName.matched])] };
        }
      }

      // --- 1) BIRTHS ---
      const bConds = []; const bBinds = [];
      if (quickId) {
        bConds.push('(id = ? OR house = ?)'); bBinds.push(quickId, quickId);
      } else if (singleQuickSurs) {
        const parts = [buildInClause('surname', singleQuickSurs, bBinds), buildInClause('name', singleQuickNames, bBinds)];
        if (scope === 'person_or_parents') {
          parts.push(buildInClause('mother_maiden', singleQuickSurs, bBinds));
          parts.push(buildInClause('father_name', singleQuickNames, bBinds));
          parts.push(buildInClause('mother_name', singleQuickNames, bBinds));
        }
        bConds.push(`(${parts.filter(Boolean).join(' OR ')})`);
      } else if (quickPair || surExp.values.length || nameExp.values.length) {
        const selfSql = buildPersonMatchSql('surname', 'name', surExp.values, nameExp.values, bBinds, quickPair);
        if (scope === 'person_or_parents') {
          const fatherSql = buildPersonMatchSql('surname', 'father_name', surExp.values, nameExp.values, bBinds, quickPair);
          const motherSql = buildPersonMatchSql('mother_maiden', 'mother_name', surExp.values, nameExp.values, bBinds, quickPair);
          bConds.push(`(${[selfSql, fatherSql, motherSql].filter(Boolean).join(' OR ')})`);
        } else if (selfSql) {
          bConds.push(selfSql);
        }
      }
      if (rawVillages.length) bConds.push(buildInClause('village', rawVillages, bBinds));
      if (!Number.isNaN(yFrom)) { bConds.push('year >= ?'); bBinds.push(yFrom); }
      if (!Number.isNaN(yTo)) { bConds.push('year <= ?'); bBinds.push(yTo); }
      const bWhere = bConds.length ? `WHERE ${bConds.join(' AND ')}` : '';

      // --- 2) MARRIAGES (окремо наречений АБО окремо наречена!) ---
      const mConds = []; const mBinds = [];
      if (quickId) {
        mConds.push('(id = ? OR groom_house = ? OR bride_house = ?)'); mBinds.push(quickId, quickId, quickId);
      } else if (singleQuickSurs) {
        const mp = [
          buildInClause('groom_surname', singleQuickSurs, mBinds),
          buildInClause('bride_surname', singleQuickSurs, mBinds),
          buildInClause('groom_name', singleQuickNames, mBinds),
          buildInClause('bride_name', singleQuickNames, mBinds)
        ];
        mConds.push(`(${mp.filter(Boolean).join(' OR ')})`);
      } else if (quickPair || surExp.values.length || nameExp.values.length) {
        const gSql = buildPersonMatchSql('groom_surname', 'groom_name', surExp.values, nameExp.values, mBinds, quickPair);
        const brSql = buildPersonMatchSql('bride_surname', 'bride_name', surExp.values, nameExp.values, mBinds, quickPair);
        mConds.push(`(${[gSql, brSql].filter(Boolean).join(' OR ')})`);
      }
      if (rawVillages.length) {
        const gv = buildInClause('groom_village', rawVillages, mBinds);
        const bv = buildInClause('bride_village', rawVillages, mBinds);
        mConds.push(`(${gv} OR ${bv})`);
      }
      if (yearMode === 'event') {
        if (!Number.isNaN(yFrom)) { mConds.push('year >= ?'); mBinds.push(yFrom); }
        if (!Number.isNaN(yTo)) { mConds.push('year <= ?'); mBinds.push(yTo); }
      } else if (!Number.isNaN(yFrom) || !Number.isNaN(yTo)) {
        // Орієнтовний діапазон шлюбу для народжених у [yFrom..yTo]: +15..+65 років
        if (!Number.isNaN(yFrom)) { mConds.push('year >= ?'); mBinds.push(yFrom + 14); }
        if (!Number.isNaN(yTo)) { mConds.push('year <= ?'); mBinds.push(yTo + 75); }
      }
      const mWhere = mConds.length ? `WHERE ${mConds.join(' AND ')}` : '';

      // --- 3) DEATHS ---
      const dConds = []; const dBinds = [];
      if (quickId) {
        dConds.push('(id = ? OR house = ?)'); dBinds.push(quickId, quickId);
      } else if (singleQuickSurs) {
        const dp = [buildInClause('surname', singleQuickSurs, dBinds), buildInClause('name', singleQuickNames, dBinds)];
        dConds.push(`(${dp.filter(Boolean).join(' OR ')})`);
      } else if (quickPair || surExp.values.length || nameExp.values.length) {
        const dSql = buildPersonMatchSql('surname', 'name', surExp.values, nameExp.values, dBinds, quickPair);
        if (dSql) dConds.push(dSql);
      }
      if (rawVillages.length) dConds.push(buildInClause('village', rawVillages, dBinds));
      if (yearMode === 'event') {
        if (!Number.isNaN(yFrom)) { dConds.push('year >= ?'); dBinds.push(yFrom); }
        if (!Number.isNaN(yTo)) { dConds.push('year <= ?'); dBinds.push(yTo); }
      } else if (!Number.isNaN(yFrom) || !Number.isNaN(yTo)) {
        // Людина, народжена в [yFrom..yTo], могла померти не раніше yFrom і не пізніше yTo + 105
        if (!Number.isNaN(yFrom)) { dConds.push('year >= ?'); dBinds.push(yFrom); }
        if (!Number.isNaN(yTo)) { dConds.push('year <= ?'); dBinds.push(yTo + 105); }
      }
      const dWhere = dConds.length ? `WHERE ${dConds.join(' AND ')}` : '';

      // --- 4) GRAVES ---
      const gConds = []; const gBinds = [];
      if (quickId) {
        gConds.push('id = ?'); gBinds.push(quickId);
      } else if (singleQuickSurs) {
        const gp = [buildInClause('surname', singleQuickSurs, gBinds), buildInClause('name', singleQuickNames, gBinds)];
        gConds.push(`(${gp.filter(Boolean).join(' OR ')})`);
      } else if (quickPair || surExp.values.length || nameExp.values.length) {
        const gSql = buildPersonMatchSql('surname', 'name', surExp.values, nameExp.values, gBinds, quickPair);
        if (gSql) gConds.push(gSql);
      }
      if (rawVillages.length) gConds.push(buildInClause('cemetery', rawVillages, gBinds));
      const gWhere = gConds.length ? `WHERE ${gConds.join(' AND ')}` : '';

      const [bCnt, bRes, mRes, dRes, gRes] = await Promise.all([
        db.prepare(`SELECT COUNT(*) AS c FROM births ${bWhere}`).bind(...bBinds).first(),
        db.prepare(`SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, marriage_ids, death_ids, grave_ids FROM births ${bWhere} ORDER BY year ASC LIMIT 50`).bind(...bBinds).all(),
        db.prepare(`SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, bride_name, bride_surname, bride_age, groom_village, bride_village, book FROM marriages ${mWhere} ORDER BY year ASC LIMIT 120`).bind(...mBinds).all(),
        db.prepare(`SELECT id, name, surname, death_date, year, village, age, birth_ids FROM deaths ${dWhere} ORDER BY year ASC LIMIT 150`).bind(...dBinds).all(),
        db.prepare(`SELECT row_id, id, surname, name, patronymic, birth_date, death_date, cemetery, photo_file, birth_ids FROM graves ${gWhere} ORDER BY row_id ASC LIMIT 150`).bind(...gBinds).all()
      ]);

      // Точна пост-фільтрація за орієнтовним роком народження для шлюбів, смертей і пам'ятників
      let mItems = mRes.results || [];
      let dItems = dRes.results || [];
      let gItems = gRes.results || [];

      if (yearMode === 'birth' && (!Number.isNaN(yFrom) || !Number.isNaN(yTo))) {
        const inRange = y => y !== null && (Number.isNaN(yFrom) || y >= yFrom) && (Number.isNaN(yTo) || y <= yTo);
        mItems = mItems.filter(m => {
          const ga = parseAgeYears(m.groom_age);
          const ba = parseAgeYears(m.bride_age);
          const gBirth = (m.year && ga !== null) ? m.year - ga : null;
          const bBirth = (m.year && ba !== null) ? m.year - ba : null;
          if (gBirth === null && bBirth === null) return false;
          return inRange(gBirth) || inRange(bBirth);
        });
        dItems = dItems.filter(d => {
          const age = parseAgeYears(d.age);
          if (!d.year || age === null) return false;
          return inRange(d.year - age);
        });
        gItems = gItems.filter(g => inRange(parseYearFromDate(g.birth_date)));
      } else if (yearMode === 'event' && (!Number.isNaN(yFrom) || !Number.isNaN(yTo))) {
        const inRange = y => y !== null && (Number.isNaN(yFrom) || y >= yFrom) && (Number.isNaN(yTo) || y <= yTo);
        gItems = gItems.filter(g => inRange(parseYearFromDate(g.death_date)) || inRange(parseYearFromDate(g.birth_date)));
      }

      return jsonResp({
        births: bRes.results || [],
        marriages: mItems.slice(0, 40),
        deaths: dItems.slice(0, 40),
        graves: gItems.slice(0, 40),
        counts: {
          births: bCnt ? bCnt.c : (bRes.results || []).length,
          marriages: mItems.length,
          deaths: dItems.length,
          graves: gItems.length
        },
        expanded: {
          surnames: surExp.matched.slice(0, 15),
          names: nameExp.matched.slice(0, 15)
        }
      });
    }

    // 4. GET /api/family-search (ПОШУК СІМ'Ї: чоловік + жінка у всіх ролях!)
    if (path === 'family-search') {
      const { vocab } = await getVocabAndFilters(db);
      const hSursRaw = splitCsv(url.searchParams.get('hSurname'));
      const hNamesRaw = splitCsv(url.searchParams.get('hName'));
      const wSursRaw = splitCsv(url.searchParams.get('wSurname'));
      const wNamesRaw = splitCsv(url.searchParams.get('wName'));
      const villages = splitCsv(url.searchParams.get('villages'));
      const yFrom = parseInt(url.searchParams.get('yFrom') || '', 10);
      const yTo = parseInt(url.searchParams.get('yTo') || '', 10);
      const mode = ['exact', 'variants', 'fuzzy'].includes(url.searchParams.get('mode'))
        ? url.searchParams.get('mode') : 'variants';

      if (!hSursRaw.length && !hNamesRaw.length && !wSursRaw.length && !wNamesRaw.length) {
        return jsonResp({ marriages: [], asParents: [], asPaternalGrandparents: [], asMaternalGrandparents: [], expanded: {} });
      }

      const hSurExp = expandTerms(hSursRaw, 'surname', mode, vocab, 16);
      const hNameExp = expandTerms(hNamesRaw, 'name', mode, vocab, 16);
      const wSurExp = expandTerms(wSursRaw, 'surname', mode, vocab, 16);
      const wNameExp = expandTerms(wNamesRaw, 'name', mode, vocab, 16);

      // A) Шлюб цієї пари
      const mC = []; const mB = [];
      if (hSurExp.values.length) mC.push(buildInClause('groom_surname', hSurExp.values, mB));
      if (hNameExp.values.length) mC.push(buildInClause('groom_name', hNameExp.values, mB));
      if (wSurExp.values.length) mC.push(buildInClause('bride_surname', wSurExp.values, mB));
      if (wNameExp.values.length) mC.push(buildInClause('bride_name', wNameExp.values, mB));
      if (villages.length) mC.push(`(${buildInClause('groom_village', villages, mB)} OR ${buildInClause('bride_village', villages, mB)})`);
      if (!Number.isNaN(yFrom)) { mC.push('year >= ?'); mB.push(yFrom); }
      if (!Number.isNaN(yTo)) { mC.push('year <= ?'); mB.push(yTo); }

      // B) Як батьки народжених дітей (births)
      const pC = []; const pB = [];
      if (hSurExp.values.length) pC.push(buildInClause('surname', hSurExp.values, pB));
      if (hNameExp.values.length) pC.push(buildInClause('father_name', hNameExp.values, pB));
      if (wSurExp.values.length) pC.push(buildInClause('mother_maiden', wSurExp.values, pB));
      if (wNameExp.values.length) pC.push(buildInClause('mother_name', wNameExp.values, pB));
      if (villages.length) pC.push(buildInClause('village', villages, pB));
      if (!Number.isNaN(yFrom)) { pC.push('year >= ?'); pB.push(yFrom); }
      if (!Number.isNaN(yTo)) { pC.push('year <= ?'); pB.push(yTo); }

      // C) Як дід і баба по лінії батька (онуки по синах)
      const pgC = []; const pgB = [];
      if (hSurExp.values.length) pgC.push(buildInClause('surname', hSurExp.values, pgB));
      if (hNameExp.values.length) pgC.push(buildInClause('ff_name', hNameExp.values, pgB));
      if (wSurExp.values.length) pgC.push(buildInClause('fm_maiden', wSurExp.values, pgB));
      if (wNameExp.values.length) pgC.push(buildInClause('fm_name', wNameExp.values, pgB));
      if (villages.length) pgC.push(buildInClause('village', villages, pgB));
      if (!Number.isNaN(yFrom)) { pgC.push('year >= ?'); pgB.push(yFrom); }
      if (!Number.isNaN(yTo)) { pgC.push('year <= ?'); pgB.push(yTo); }

      // D) Як дід і баба по лінії матері (онуки по дочках: дівоче прізвище матері = прізвище чоловіка!)
      const mgC = []; const mgB = [];
      if (hSurExp.values.length) mgC.push(buildInClause('mother_maiden', hSurExp.values, mgB));
      if (hNameExp.values.length) mgC.push(buildInClause('mf_name', hNameExp.values, mgB));
      if (wSurExp.values.length) mgC.push(buildInClause('mm_maiden', wSurExp.values, mgB));
      if (wNameExp.values.length) mgC.push(buildInClause('mm_name', wNameExp.values, mgB));
      if (villages.length) mgC.push(buildInClause('village', villages, mgB));
      if (!Number.isNaN(yFrom)) { mgC.push('year >= ?'); mgB.push(yFrom); }
      if (!Number.isNaN(yTo)) { mgC.push('year <= ?'); mgB.push(yTo); }

      const birthCols = 'id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids, death_ids, grave_ids';
      const [mRes, pRes, pgRes, mgRes] = await Promise.all([
        db.prepare(`SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, bride_name, bride_surname, bride_age, groom_village, bride_village, book, groom_birth_id, bride_birth_id FROM marriages WHERE ${mC.join(' AND ')} ORDER BY year ASC LIMIT 40`).bind(...mB).all(),
        db.prepare(`SELECT ${birthCols} FROM births WHERE ${pC.join(' AND ')} ORDER BY year ASC LIMIT 60`).bind(...pB).all(),
        db.prepare(`SELECT ${birthCols} FROM births WHERE ${pgC.join(' AND ')} ORDER BY year ASC LIMIT 60`).bind(...pgB).all(),
        db.prepare(`SELECT ${birthCols} FROM births WHERE ${mgC.join(' AND ')} ORDER BY year ASC LIMIT 60`).bind(...mgB).all()
      ]);

      return jsonResp({
        marriages: mRes.results || [],
        asParents: pRes.results || [],
        asPaternalGrandparents: pgRes.results || [],
        asMaternalGrandparents: mgRes.results || [],
        expanded: {
          hSurnames: hSurExp.matched.slice(0, 10),
          hNames: hNameExp.matched.slice(0, 10),
          wSurnames: wSurExp.matched.slice(0, 10),
          wNames: wNameExp.matched.slice(0, 10)
        }
      });
    }

    // 5. GET /api/births | /api/marriages | /api/deaths | /api/graves (повний розширений пошук по полях + мультивибір)
    if (['births', 'marriages', 'deaths', 'graves'].includes(path)) {
      const { vocab, filters } = await getVocabAndFilters(db);
      const q = (url.searchParams.get('q') || '').trim();
      const qScope = url.searchParams.get('qScope') === 'fulltext' ? 'fulltext' : 'person';
      const mode = ['exact', 'variants', 'fuzzy'].includes(url.searchParams.get('mode'))
        ? url.searchParams.get('mode') : 'variants';

      const surnamesRaw = splitCsv(url.searchParams.get('surnames'));
      const namesRaw = splitCsv(url.searchParams.get('names'));
      const villagesRaw = splitCsv(url.searchParams.get('villages') || url.searchParams.get('village'));
      const yearExact = parseInt(url.searchParams.get('yearExact') || '', 10);
      const yearTol = Math.max(0, Math.min(50, parseInt(url.searchParams.get('yearTol') || '5', 10) || 0));
      let yFrom = parseInt(url.searchParams.get('yFrom') || '', 10);
      let yTo = parseInt(url.searchParams.get('yTo') || '', 10);
      if (!Number.isNaN(yearExact)) {
        yFrom = yearExact - yearTol;
        yTo = yearExact + yearTol;
      }

      const house = (url.searchParams.get('house') || '').trim();
      const book = (url.searchParams.get('book') || '').trim();
      const pageNum = (url.searchParams.get('bookPage') || '').trim();
      const note = (url.searchParams.get('note') || '').trim();
      const recordId = (url.searchParams.get('recordId') || '').trim();
      const linkedOnly = url.searchParams.get('linkedOnly') === '1';
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
      const pageSize = 25;
      const offset = (page - 1) * pageSize;

      const conds = [];
      const binds = [];
      const expandedNote = { surnames: [], names: [] };
      let fromClause = `${path} t`;

      // Швидкий рядок q
      if (q) {
        if (qScope === 'fulltext') {
          const fts = buildFtsQuery(q);
          if (fts) {
            const joinKey = path === 'graves' ? 'row_id' : 'id';
            fromClause = `${path}_fts f JOIN ${path} t ON t.${joinKey} = f.${joinKey}`;
            conds.push(`${path}_fts MATCH ?`);
            binds.push(fts);
          }
        } else {
          const toks = q.split(/\s+/).filter(Boolean);
          if (toks.length === 1 && /^\d+$/.test(toks[0])) {
            if (path === 'marriages') { conds.push('(t.id = ? OR t.groom_house = ? OR t.bride_house = ?)'); binds.push(toks[0], toks[0], toks[0]); }
            else if (path === 'graves') { conds.push('t.id = ?'); binds.push(toks[0]); }
            else { conds.push('(t.id = ? OR t.house = ?)'); binds.push(toks[0], toks[0]); }
          } else if (toks.length === 1) {
            const s1 = expandTerms([toks[0]], 'surname', mode, vocab, 16);
            const n1 = expandTerms([toks[0]], 'name', mode, vocab, 16);
            expandedNote.surnames.push(...s1.matched);
            expandedNote.names.push(...n1.matched);
            if (path === 'marriages') {
              conds.push(`(${[
                buildInClause('t.groom_surname', s1.values, binds),
                buildInClause('t.bride_surname', s1.values, binds),
                buildInClause('t.groom_name', n1.values, binds),
                buildInClause('t.bride_name', n1.values, binds)
              ].filter(Boolean).join(' OR ')})`);
            } else {
              conds.push(`(${[
                buildInClause('t.surname', s1.values, binds),
                buildInClause('t.name', n1.values, binds)
              ].filter(Boolean).join(' OR ')})`);
            }
          } else {
            const aS = expandTerms([toks[0]], 'surname', mode, vocab, 12);
            const bN = expandTerms([toks[1]], 'name', mode, vocab, 12);
            const bS = expandTerms([toks[1]], 'surname', mode, vocab, 12);
            const aN = expandTerms([toks[0]], 'name', mode, vocab, 12);
            const pair = [aS.values, bN.values, bS.values, aN.values];
            expandedNote.surnames.push(...aS.matched, ...bS.matched);
            expandedNote.names.push(...aN.matched, ...bN.matched);
            if (path === 'marriages') {
              const gSql = buildPersonMatchSql('t.groom_surname', 't.groom_name', null, null, binds, pair);
              const bSql = buildPersonMatchSql('t.bride_surname', 't.bride_name', null, null, binds, pair);
              conds.push(`(${gSql} OR ${bSql})`);
            } else {
              conds.push(buildPersonMatchSql('t.surname', 't.name', null, null, binds, pair));
            }
          }
        }
      }

      // Мультивибір прізвищ та імен (основні)
      if (surnamesRaw.length) {
        const exp = expandTerms(surnamesRaw, 'surname', mode, vocab, 20);
        expandedNote.surnames.push(...exp.matched);
        if (path === 'marriages') {
          conds.push(`(${buildInClause('t.groom_surname', exp.values, binds)} OR ${buildInClause('t.bride_surname', exp.values, binds)})`);
        } else {
          conds.push(buildInClause('t.surname', exp.values, binds));
        }
      }
      if (namesRaw.length) {
        const exp = expandTerms(namesRaw, 'name', mode, vocab, 20);
        expandedNote.names.push(...exp.matched);
        if (path === 'marriages') {
          conds.push(`(${buildInClause('t.groom_name', exp.values, binds)} OR ${buildInClause('t.bride_name', exp.values, binds)})`);
        } else {
          conds.push(buildInClause('t.name', exp.values, binds));
        }
      }

      // Мультивибір сіл / цвинтарів
      if (villagesRaw.length) {
        if (path === 'marriages') {
          conds.push(`(${buildInClause('t.groom_village', villagesRaw, binds)} OR ${buildInClause('t.bride_village', villagesRaw, binds)})`);
        } else if (path === 'graves') {
          conds.push(buildInClause('t.cemetery', villagesRaw, binds));
        } else {
          conds.push(buildInClause('t.village', villagesRaw, binds));
        }
      }

      // Роки
      if (path !== 'graves') {
        if (!Number.isNaN(yFrom)) { conds.push('t.year >= ?'); binds.push(yFrom); }
        if (!Number.isNaN(yTo)) { conds.push('t.year <= ?'); binds.push(yTo); }
      }

      // Спільні розширені поля
      if (recordId) { conds.push('t.id = ?'); binds.push(recordId); }
      if (book && path !== 'graves') { conds.push('t.book LIKE ?'); binds.push(`%${book}%`); }
      if (pageNum && path !== 'graves') { conds.push('t.page = ?'); binds.push(pageNum); }
      if (note) { conds.push('t.note LIKE ?'); binds.push(`%${note}%`); }
      if (house && (path === 'births' || path === 'deaths')) { conds.push('t.house = ?'); binds.push(house); }

      // Специфічні розширені поля для кожної таблиці
      if (path === 'births') {
        const addFieldExp = (param, col, kind) => {
          const arr = splitCsv(url.searchParams.get(param));
          if (!arr.length) return;
          const exp = expandTerms(arr, kind, mode, vocab, 12);
          conds.push(buildInClause(col, exp.values, binds));
        };
        addFieldExp('fatherName', 't.father_name', 'name');
        addFieldExp('motherName', 't.mother_name', 'name');
        addFieldExp('motherMaiden', 't.mother_maiden', 'surname');
        addFieldExp('ffName', 't.ff_name', 'name');
        addFieldExp('fmName', 't.fm_name', 'name');
        addFieldExp('fmMaiden', 't.fm_maiden', 'surname');
        addFieldExp('mfName', 't.mf_name', 'name');
        addFieldExp('mmName', 't.mm_name', 'name');
        addFieldExp('mmMaiden', 't.mm_maiden', 'surname');
        const status = (url.searchParams.get('status') || '').trim();
        if (status) { conds.push('t.status LIKE ?'); binds.push(`%${status}%`); }
      } else if (path === 'marriages') {
        const addM = (param, col, kind) => {
          const arr = splitCsv(url.searchParams.get(param));
          if (!arr.length) return;
          const exp = expandTerms(arr, kind, mode, vocab, 12);
          conds.push(buildInClause(col, exp.values, binds));
        };
        addM('groomSurnames', 't.groom_surname', 'surname');
        addM('groomNames', 't.groom_name', 'name');
        addM('brideSurnames', 't.bride_surname', 'surname');
        addM('brideNames', 't.bride_name', 'name');
        const gv = splitCsv(url.searchParams.get('groomVillages'));
        if (gv.length) conds.push(buildInClause('t.groom_village', gv, binds));
        const bv = splitCsv(url.searchParams.get('brideVillages'));
        if (bv.length) conds.push(buildInClause('t.bride_village', bv, binds));
        const gh = (url.searchParams.get('groomHouse') || '').trim();
        if (gh) { conds.push('t.groom_house = ?'); binds.push(gh); }
        const bh = (url.searchParams.get('brideHouse') || '').trim();
        if (bh) { conds.push('t.bride_house = ?'); binds.push(bh); }
        const witnesses = (url.searchParams.get('witnesses') || '').trim();
        if (witnesses) { conds.push('t.witnesses LIKE ?'); binds.push(`%${witnesses}%`); }
      } else if (path === 'deaths') {
        const age = (url.searchParams.get('age') || '').trim();
        if (age) { conds.push('t.age LIKE ?'); binds.push(`%${age}%`); }
      } else if (path === 'graves') {
        const pat = (url.searchParams.get('patronymic') || '').trim();
        if (pat) { conds.push('t.patronymic LIKE ?'); binds.push(`%${pat}%`); }
        const pf = (url.searchParams.get('photoFile') || '').trim();
        if (pf) { conds.push('t.photo_file LIKE ?'); binds.push(`%${pf}%`); }
        const bDate = (url.searchParams.get('birthDate') || '').trim();
        if (bDate) { conds.push('t.birth_date LIKE ?'); binds.push(`%${bDate}%`); }
        const dDate = (url.searchParams.get('deathDate') || '').trim();
        if (dDate) { conds.push('t.death_date LIKE ?'); binds.push(`%${dDate}%`); }
      }

      if (linkedOnly) {
        if (path === 'births') conds.push("(t.marriage_ids != '' OR t.death_ids != '' OR t.grave_ids != '')");
        else if (path === 'marriages') conds.push("(t.groom_birth_id != '' OR t.bride_birth_id != '')");
        else if (path === 'deaths') conds.push("t.birth_ids != ''");
        else if (path === 'graves') conds.push("(t.birth_ids != '' OR t.death_ids != '' OR t.marriage_ids != '')");
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const orderSql = path === 'graves' ? 'ORDER BY t.row_id ASC' : 'ORDER BY t.year ASC, t.id ASC';

      const [countRow, rowsRes] = await Promise.all([
        db.prepare(`SELECT COUNT(*) AS cnt FROM ${fromClause} ${whereSql}`).bind(...binds).first(),
        db.prepare(`SELECT t.* FROM ${fromClause} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`).bind(...binds, pageSize, offset).all()
      ]);

      return jsonResp({
        total: countRow ? countRow.cnt : 0,
        page,
        pageSize,
        items: rowsRes.results || [],
        villages: filters[path] || [],
        books: filters.books || [],
        expanded: {
          surnames: [...new Set(expandedNote.surnames)].slice(0, 15),
          names: [...new Set(expandedNote.names)].slice(0, 15)
        }
      });
    }


    // 6a. GET /api/profile?type=birth|marriage|death|grave&id=...&role=groom|bride
    // Єдина повна картка особи незалежно від таблиці, з якої відкрито запис
    if (path === 'profile') {
      const entryType = (url.searchParams.get('type') || 'birth').toLowerCase();
      const entryId = (url.searchParams.get('id') || '').trim();
      let role = (url.searchParams.get('role') || '').toLowerCase();
      if (!entryId) return jsonResp({ error: 'Не вказано ID запису' }, 400);

      let birth = null;
      let primaryMarriage = null;
      const mIdSet = new Set();
      const dIdSet = new Set();
      const gIdSet = new Set();
      const gRowSet = new Set();
      let extraDeaths = [];
      let extraGraves = [];
      let extraMarriages = [];

      const collectFromBirth = b => {
        if (!b) return;
        splitIds(b.marriage_ids).forEach(x => mIdSet.add(x));
        splitIds(b.death_ids).forEach(x => dIdSet.add(x));
        splitIds(b.grave_ids).forEach(x => gIdSet.add(x));
      };

      if (entryType === 'birth') {
        birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(entryId).first();
        if (!birth) return jsonResp({ error: 'Запис про народження не знайдено' }, 404);
        collectFromBirth(birth);
      } else if (entryType === 'marriage') {
        primaryMarriage = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(entryId).first();
        if (!primaryMarriage) return jsonResp({ error: 'Запис про шлюб не знайдено' }, 404);
        if (role !== 'groom' && role !== 'bride') {
          role = primaryMarriage.groom_birth_id ? 'groom' : (primaryMarriage.bride_birth_id ? 'bride' : 'groom');
        }
        mIdSet.add(String(primaryMarriage.id));
        extraMarriages.push(primaryMarriage);
        const spBirthId = role === 'bride' ? primaryMarriage.bride_birth_id : primaryMarriage.groom_birth_id;
        const spDeathId = role === 'bride' ? primaryMarriage.bride_death_id : primaryMarriage.groom_death_id;
        const spGraveId = role === 'bride' ? primaryMarriage.bride_grave_id : primaryMarriage.groom_grave_id;
        if (spBirthId) {
          birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(spBirthId).trim()).first();
          collectFromBirth(birth);
        }
        splitIds(spDeathId).forEach(x => dIdSet.add(x));
        splitIds(spGraveId).forEach(x => gIdSet.add(x));
      } else if (entryType === 'death') {
        const d = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(entryId).first();
        if (!d) return jsonResp({ error: 'Запис про смерть не знайдено' }, 404);
        dIdSet.add(String(d.id));
        extraDeaths.push(d);
        splitIds(d.marriage_ids).forEach(x => mIdSet.add(x));
        splitIds(d.grave_ids).forEach(x => gIdSet.add(x));
        const bIds = splitIds(d.birth_ids);
        if (bIds.length) {
          birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
          collectFromBirth(birth);
        }
      } else if (entryType === 'grave') {
        const g = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(entryId, entryId).first();
        if (!g) return jsonResp({ error: 'Запис про пам\'ятник не знайдено' }, 404);
        gRowSet.add(String(g.row_id));
        if (g.id) gIdSet.add(String(g.id));
        extraGraves.push(g);
        splitIds(g.death_ids).forEach(x => dIdSet.add(x));
        splitIds(g.marriage_ids).forEach(x => mIdSet.add(x));
        const bIds = splitIds(g.birth_ids);
        if (bIds.length) {
          birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
          collectFromBirth(birth);
        }
      } else {
        return jsonResp({ error: 'Невідомий тип запису' }, 400);
      }

      const mIds = [...mIdSet];
      const dIds = [...dIdSet];
      const gIds = [...gIdSet];

      const [mFetched, dFetched, gFetched] = await Promise.all([
        mIds.length ? db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...mIds).all().then(r => r.results || []) : Promise.resolve([]),
        dIds.length ? db.prepare(`SELECT * FROM deaths WHERE id IN (${dIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...dIds).all().then(r => r.results || []) : Promise.resolve([]),
        gIds.length ? db.prepare(`SELECT * FROM graves WHERE id IN (${gIds.map(() => '?').join(',')}) ORDER BY row_id ASC`).bind(...gIds).all().then(r => r.results || []) : Promise.resolve([])
      ]);

      const dedup = (arr, key) => {
        const seen = new Set(); const out = [];
        for (const item of arr) { const k = String(item[key]); if (!seen.has(k)) { seen.add(k); out.push(item); } }
        return out;
      };
      const marriages = dedup([...extraMarriages, ...mFetched], 'id');
      const deaths = dedup([...extraDeaths, ...dFetched], 'id');
      const graves = dedup([...extraGraves, ...gFetched], 'row_id');

      // Автопошук братів/сестер (якщо є запис про народження)
      let siblings = [];
      if (birth && birth.village && birth.surname && birth.father_name && birth.mother_name) {
        const sibRes = await db.prepare(`
          SELECT id, name, surname, birth_date, year, house, book, scan_url
          FROM births
          WHERE village = ? AND surname = ? AND father_name = ? AND mother_name = ? AND id != ?
          ORDER BY year ASC LIMIT 20
        `).bind(birth.village, birth.surname, birth.father_name, birth.mother_name, birth.id).all();
        siblings = sibRes.results || [];
      }

      // Автопошук дітей (за першим шлюбом — працює навіть якщо немає запису про народження!)
      let children = [];
      const refM = primaryMarriage || marriages[0] || null;
      if (refM) {
        const fName = refM.groom_name;
        const fSur = refM.groom_surname;
        const mMaiden = refM.bride_surname;
        if (fName && mMaiden && fSur) {
          const chRes = await db.prepare(`
            SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url
            FROM births
            WHERE surname = ? AND father_name = ? AND mother_maiden = ?
            ORDER BY year ASC LIMIT 20
          `).bind(fSur, fName, mMaiden).all();
          children = chRes.results || [];
        } else if (fName && mMaiden) {
          const chRes = await db.prepare(`
            SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url
            FROM births
            WHERE father_name = ? AND mother_maiden = ?
            ORDER BY year ASC LIMIT 20
          `).bind(fName, mMaiden).all();
          children = chRes.results || [];
        }
      }

      // Узагальнена шапка особи
      const d0 = deaths[0] || null;
      const g0 = graves[0] || null;
      const m0 = primaryMarriage || marriages[0] || null;
      const isBride = entryType === 'marriage' && role === 'bride';
      const display = {
        name: birth?.name || (isBride ? m0?.bride_name : m0?.groom_name) || d0?.name || g0?.name || '—',
        surname: birth?.surname || (isBride ? m0?.bride_surname : m0?.groom_surname) || d0?.surname || g0?.surname || '',
        patronymic: g0?.patronymic || '',
        village: birth?.village || (isBride ? m0?.bride_village : m0?.groom_village) || d0?.village || g0?.cemetery || '',
        house: birth?.house || (isBride ? m0?.bride_house : m0?.groom_house) || d0?.house || '',
        birthDate: birth?.birth_date || (birth?.year ? String(birth.year) : '') || g0?.birth_date || '',
        deathDate: d0?.death_date || (d0?.year ? String(d0.year) : '') || g0?.death_date || ''
      };

      return jsonResp({
        entryType, entryId, role: entryType === 'marriage' ? role : null,
        primaryMarriage, display, birth, marriages, deaths, graves, siblings, children
      });
    }

    // 6. GET /api/person/:id
    if (path.startsWith('person/')) {
      const id = decodeURIComponent(path.slice('person/'.length));
      const birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(id).first();
      if (!birth) return jsonResp({ error: 'Особу не знайдено' }, 404);

      const mIds = splitIds(birth.marriage_ids);
      const dIds = splitIds(birth.death_ids);
      const gIds = splitIds(birth.grave_ids);

      const [marriages, deaths, graves] = await Promise.all([
        mIds.length ? db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')})`).bind(...mIds).all().then(r => r.results) : Promise.resolve([]),
        dIds.length ? db.prepare(`SELECT * FROM deaths WHERE id IN (${dIds.map(() => '?').join(',')})`).bind(...dIds).all().then(r => r.results) : Promise.resolve([]),
        gIds.length ? db.prepare(`SELECT * FROM graves WHERE id IN (${gIds.map(() => '?').join(',')})`).bind(...gIds).all().then(r => r.results) : Promise.resolve([])
      ]);

      let siblings = [];
      if (birth.village && birth.surname && birth.father_name && birth.mother_name) {
        const sibRes = await db.prepare(`
          SELECT id, name, surname, birth_date, year, house, book, scan_url
          FROM births
          WHERE village = ? AND surname = ? AND father_name = ? AND mother_name = ? AND id != ?
          ORDER BY year ASC LIMIT 15
        `).bind(birth.village, birth.surname, birth.father_name, birth.mother_name, birth.id).all();
        siblings = sibRes.results || [];
      }

      let children = [];
      if (marriages.length) {
        const m0 = marriages[0];
        const isGroom = String(m0.groom_birth_id) === String(birth.id);
        const fName = isGroom ? birth.name : m0.groom_name;
        const mMaiden = isGroom ? m0.bride_surname : birth.surname;
        if (fName && mMaiden) {
          const chRes = await db.prepare(`
            SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url
            FROM births
            WHERE father_name = ? AND mother_maiden = ?
            ORDER BY year ASC LIMIT 15
          `).bind(fName, mMaiden).all();
          children = chRes.results || [];
        }
      }

      return jsonResp({ birth, marriages, deaths, graves, siblings, children });
    }

    // 7. GET /api/marriage/:id | /api/death/:id | /api/grave/:rowId
    if (path.startsWith('marriage/')) {
      const id = decodeURIComponent(path.slice('marriage/'.length));
      const row = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(id).first();
      return row ? jsonResp(row) : jsonResp({ error: 'Not found' }, 404);
    }
    if (path.startsWith('death/')) {
      const id = decodeURIComponent(path.slice('death/'.length));
      const row = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(id).first();
      return row ? jsonResp(row) : jsonResp({ error: 'Not found' }, 404);
    }
    if (path.startsWith('grave/')) {
      const id = decodeURIComponent(path.slice('grave/'.length));
      const row = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(id, id).first();
      return row ? jsonResp(row) : jsonResp({ error: 'Not found' }, 404);
    }

    return jsonResp({ error: 'Unknown API route' }, 404);
  } catch (err) {
    return jsonResp({ error: err.message || String(err) }, 500);
  }
}
