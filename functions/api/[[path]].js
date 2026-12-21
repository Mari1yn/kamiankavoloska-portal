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


async function edgeCacheGet(cacheKeyUrl) {
  try {
    if (typeof caches !== 'undefined' && caches.default) {
      return await caches.default.match(new Request(cacheKeyUrl, { method: 'GET' }));
    }
  } catch (_) {}
  return null;
}

async function edgeCachePut(cacheKeyUrl, data, maxAgeSec = 300, context = null) {
  const resp = new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=60, s-maxage=${maxAgeSec}`
    }
  });
  try {
    if (typeof caches !== 'undefined' && caches.default) {
      const p = caches.default.put(new Request(cacheKeyUrl, { method: 'GET' }), resp.clone());
      if (context && typeof context.waitUntil === 'function') context.waitUntil(p);
      else await p;
    }
  } catch (_) {}
  return resp;
}

async function edgeCachePurgePrefix(origin, paths) {
  try {
    if (typeof caches !== 'undefined' && caches.default) {
      await Promise.all(paths.map(p => caches.default.delete(new Request(`${origin}${p}`, { method: 'GET' }))));
    }
  } catch (_) {}
}

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function jsonNoCache(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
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

// Архівні латинські, польські та англомовні форми галицьких імен -> українські канонічні
const LATIN_NAME_MAP = {
  joannes: 'іван', ioannes: 'іван', jan: 'іван', john: 'іван', ivan: 'іван', iwan: 'іван',
  theodorus: 'федір', theodor: 'федір', teodor: 'федір', fedor: 'федір', fedir: 'федір', todor: 'федір',
  basilius: 'василь', bazyli: 'василь', wasyl: 'василь', vasyl: 'василь', basil: 'василь',
  gregorius: 'григорій', grzegorz: 'григорій', hryhorij: 'григорій', hryhorii: 'григорій', gregory: 'григорій',
  stephanus: 'степан', szczepan: 'степан', stefan: 'степан', stepan: 'степан', stephen: 'степан',
  nicolaus: 'микола', mikolaj: 'микола', mykola: 'микола', nicholas: 'микола', nikolai: 'микола',
  michael: 'михайло', michal: 'михайло', mykhailo: 'михайло', mykhaylo: 'михайло', michail: 'михайло',
  petrus: 'петро', piotr: 'петро', petro: 'петро', peter: 'петро',
  demetrius: 'дмитро', dymitr: 'дмитро', dmytro: 'дмитро', dimitri: 'дмитро',
  josephus: 'йосип', jozef: 'йосип', josyp: 'йосип', yosyp: 'йосип', joseph: 'йосип',
  paulus: 'павло', pawel: 'павло', pavlo: 'павло', paul: 'павло',
  andreas: 'андрій', andrzej: 'андрій', andrii: 'андрій', andrij: 'андрій', andrew: 'андрій',
  jacob: 'яків', jacobus: 'яків', jakub: 'яків', yakiv: 'яків', jakow: 'яків',
  georgius: 'юрій', jerzy: 'юрій', yurii: 'юрій', jurij: 'юрій', george: 'юрій',
  matthaeus: 'матвій', mateusz: 'матвій', matvii: 'матвій', matthew: 'матвій',
  simeon: 'семен', szymon: 'семен', semen: 'семен', simon: 'семен',
  daniel: 'данило', daniil: 'данило', danylo: 'данило',
  alexander: 'олександр', aleksander: 'олександр', oleksandr: 'олександр',
  alexius: 'олексій', aleksy: 'олексій', oleksii: 'олексій', oleksa: 'олексій',
  gabriel: 'гаврило', hawrylo: 'гаврило', havrylo: 'гаврило',
  ignatius: 'ігнатій', ignacy: 'ігнатій', hnat: 'ігнатій',
  constantinus: 'констянтин', konstanty: 'констянтин', kostyantyn: 'констянтин',
  maximus: 'максим', maksymalian: 'максим', maksym: 'максим',
  lucas: 'лука', lukasz: 'лука', luka: 'лука', lukian: 'лука',
  thomas: 'хома', tomasz: 'хома', choma: 'хома', khoma: 'хома',
  philippus: 'пилип', filip: 'пилип', pylyp: 'пилип',
  zacharias: 'захарій', zachariasz: 'захарій', zakhar: 'захарій',
  clementius: 'клим', klemens: 'клим', klym: 'клим',
  laurentius: 'лаврентій', wawrzyniec: 'лаврентій', lavrin: 'лаврентій',
  onuphrius: 'онуфрій', onufry: 'онуфрій', onufrii: 'онуфрій',
  procopius: 'прокіп', prokop: 'прокіп', prokip: 'прокіп',
  athanasius: 'атанасій', atanazy: 'атанасій', opanas: 'атанасій', panas: 'атанасій',
  elias: 'ілля', eliasz: 'ілля', illia: 'ілля',
  vladimirus: 'володимир', wlodzimierz: 'володимир', volodymyr: 'володимир',
  romanus: 'роман', roman: 'роман',
  anna: 'ганна', hanna: 'ганна', hania: 'ганна',
  maria: 'марія', marya: 'марія', mariia: 'марія', mary: 'марія',
  catharina: 'катерина', katarzyna: 'катерина', kateryna: 'катерина', katherine: 'катерина',
  helena: 'олена', elena: 'олена', olena: 'олена', helen: 'олена',
  parasceve: 'параскевія', paraskeva: 'параскевія', paraska: 'параскевія',
  eudocia: 'євдокія', eudoxia: 'євдокія', jewdocha: 'євдокія', yevdokiia: 'євдокія', ewa: 'євдокія', eva: 'євдокія',
  theodosia: 'феодосія', teodozja: 'феодосія', fiedosja: 'феодосія',
  pelagia: 'пелагія', palahna: 'пелагія', pelahiia: 'пелагія',
  xenia: 'оксана', ksenia: 'оксана', oksana: 'оксана',
  tatiana: 'тетяна', tetiana: 'тетяна',
  anastasia: 'анастасія', nastia: 'анастасія', anastasiia: 'анастасія',
  sophia: 'софія', zofia: 'софія', sofiia: 'софія',
  juliana: 'уляна', uliana: 'уляна',
  rosalia: 'розалія', rozalia: 'розалія',
  agatha: 'агафія', agafia: 'агафія', hafia: 'агафія',
  christina: 'христина', krystyna: 'христина', khrystyna: 'христина',
  barbara: 'варвара', varvara: 'варвара',
  thecla: 'текля', tekla: 'текля',
  martha: 'марта', marta: 'марта',
  dominica: 'домна', domna: 'домна'
};

const LATIN_VILLAGE_MAP = {
  'kamionka woloska': "кам'янка волоська",
  'kamianka voloska': "кам'янка волоська",
  'kamionka': "кам'янка волоська",
  'lypnyk': 'липник', 'lipnik': 'липник',
  'pomlyniv': 'помлинів', 'pomlyniw': 'помлинів', 'pomlynow': 'помлинів',
  'stare selo': 'старе село', 'stare siolo': 'старе село',
  'bobroidy': 'боброїди', 'bobrojdy': 'боброїди',
  'byshkiv': 'бишків', 'byszkow': 'бишків', 'byshkiw': 'бишків',
  'berezyna': 'березина', 'berezina': 'березина',
  'krushyna': 'крушина', 'kruszyna': 'крушина',
  'hole': 'голе', 'gole': 'голе',
  'kryve': 'криве', 'krzywe': 'криве',
  'myliava': 'милява', 'milawa': 'милява',
  'budy': 'буди',
  'piltse': 'пільце', 'pilce': 'пільце'
};

function hasLatinChars(s) {
  return /[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(String(s || ''));
}

function stripPolishDiacritics(s) {
  return String(s || '')
    .replace(/ł/g, 'l').replace(/ą/g, 'on').replace(/ę/g, 'en')
    .replace(/ć/g, 'c').replace(/ń/g, 'n').replace(/ó/g, 'u')
    .replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'zh');
}

function translitLatinToCyrVariants(raw) {
  const s0 = String(raw || '').toLowerCase().trim()
    .replace(/ł/g, 'л').replace(/ż/g, 'ж').replace(/ź/g, 'з')
    .replace(/ś/g, 'с').replace(/ć/g, 'ц').replace(/ń/g, 'н')
    .replace(/ó/g, 'у').replace(/ą/g, 'он').replace(/ę/g, 'ен');

  const convert = (s, style) => {
    let out = s
      .replace(/shch/g, 'щ').replace(/szcz/g, 'щ')
      .replace(/kh/g, 'х').replace(/ch/g, style === 'pl' ? 'х' : 'ч')
      .replace(/zh/g, 'ж').replace(/sh/g, 'ш').replace(/sz/g, 'ш').replace(/cz/g, 'ч')
      .replace(/rz/g, 'ж').replace(/dz/g, 'дз').replace(/ts/g, 'ц')
      .replace(/ya/g, 'я').replace(/ja/g, 'я').replace(/yu/g, 'ю').replace(/ju/g, 'ю')
      .replace(/ye/g, 'є').replace(/je/g, 'є').replace(/yi/g, 'ї').replace(/ji/g, 'ї')
      .replace(/io/g, 'йо').replace(/yo/g, 'йо');
    const map = {
      a:'а', b:'б', c: style === 'pl' ? 'ц' : 'к', d:'д', e:'е', f:'ф',
      g:'г', h:'г', i:'і', j:'й', k:'к', l:'л', m:'м', n:'н', o:'о', p:'п',
      q:'к', r:'р', s:'с', t:'т', u:'у', v:'в', w:'в', x:'кс', y:'и', z:'з'
    };
    return out.replace(/[a-z]/g, ch => map[ch] || ch);
  };

  const out = new Set([convert(s0, 'en'), convert(s0, 'pl')]);
  return Array.from(out).filter(Boolean);
}

function expandLatinInput(raw, kind) {
  if (!hasLatinChars(raw)) return [raw];
  const low = String(raw || '').toLowerCase().trim();
  const plain = stripPolishDiacritics(low);
  const res = new Set();
  if (kind === 'name') {
    const hit = LATIN_NAME_MAP[low] || LATIN_NAME_MAP[plain];
    if (hit) res.add(hit);
  } else if (kind === 'village') {
    const vhit = LATIN_VILLAGE_MAP[low] || LATIN_VILLAGE_MAP[plain];
    if (vhit) res.add(vhit);
  }
  for (const cyr of translitLatinToCyrVariants(raw)) {
    res.add(cyr);
  }
  return Array.from(res);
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
    const rawS = (sRes.results || []).map(r => [r.v, r.c]);
    const rawN = (nRes.results || []).map(r => [r.v, r.c]);
    memVocab = prepareVocab(rawS, rawN);
    db.prepare("INSERT OR REPLACE INTO portal_stats (key, value_json) VALUES ('vocab', ?)").bind(JSON.stringify({ surnames: rawS, names: rawN })).run().catch(() => {});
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

  const expandedInputs = [];
  for (const raw of cleanInputs) {
    expandedInputs.push(raw);
    if (hasLatinChars(raw)) {
      for (const cyr of expandLatinInput(raw, kind)) {
        if (!expandedInputs.includes(cyr)) expandedInputs.push(cyr);
      }
    }
  }
  for (const raw of expandedInputs) {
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
  if (low.endsWith('ський') || low.endsWith('цький') || low.endsWith('зький') || /(?:рний|нний|жний|шний|чний|льний|вний|бний|дний|тний|зний|сний)$/.test(low)) {
    const cand = s.slice(0, -2) + 'а';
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
  ['дарія', "дар'я", 'дарина', 'одарка'],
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


let _errorReportsMigrated = false;
async function ensureErrorReportsTable(db) {
  if (_errorReportsMigrated) return;
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS error_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'new',
      entry_type TEXT NOT NULL DEFAULT 'birth',
      entry_id TEXT NOT NULL DEFAULT '',
      person_label TEXT NOT NULL DEFAULT '',
      page_url TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      reporter_name TEXT NOT NULL DEFAULT '',
      reporter_contact TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      user_id INTEGER NOT NULL DEFAULT 0,
      reporter_email TEXT NOT NULL DEFAULT '',
      reporter_picture TEXT NOT NULL DEFAULT '',
      reporter_token TEXT NOT NULL DEFAULT '',
      resolved_at TEXT NOT NULL DEFAULT '',
      user_notified_at TEXT NOT NULL DEFAULT ''
    )
  `).run();
  const extraCols = [
    "ALTER TABLE error_reports ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE error_reports ADD COLUMN reporter_email TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE error_reports ADD COLUMN reporter_picture TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE error_reports ADD COLUMN reporter_token TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE error_reports ADD COLUMN resolved_at TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE error_reports ADD COLUMN user_notified_at TEXT NOT NULL DEFAULT ''",
    "CREATE INDEX IF NOT EXISTS idx_error_reports_user ON error_reports(user_id, id)",
    "CREATE INDEX IF NOT EXISTS idx_error_reports_token ON error_reports(reporter_token, id)"
  ];
  for (const sql of extraCols) {
    try { await db.prepare(sql).run(); } catch (_) {}
  }
  _errorReportsMigrated = true;
}


async function ensureContactMessagesTable(db) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'new',
      topic TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      sender_name TEXT NOT NULL DEFAULT '',
      sender_contact TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT ''
    )
  `).run();
}


// ==================== КАБІНЕТ ДОСЛІДНИКА (GOOGLE OAUTH + HMAC СЕСІЇ + D1) ====================

let _relationsSchemaReady = false;
async function ensureRelationsTable(db) {
  if (_relationsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS person_relations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_entry_type TEXT NOT NULL DEFAULT 'birth',
      from_entry_id TEXT NOT NULL,
      from_label TEXT NOT NULL DEFAULT '',
      from_meta TEXT NOT NULL DEFAULT '',
      to_entry_type TEXT NOT NULL DEFAULT 'birth',
      to_entry_id TEXT NOT NULL,
      to_label TEXT NOT NULL DEFAULT '',
      to_meta TEXT NOT NULL DEFAULT '',
      relation_type TEXT NOT NULL DEFAULT 'father_of',
      relation_status TEXT NOT NULL DEFAULT 'biological',
      event_year TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      confirm_count INTEGER NOT NULL DEFAULT 1,
      confirmed_by_users TEXT NOT NULL DEFAULT '',
      warnings_json TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'gedcom',
      submitted_by_user_id INTEGER NOT NULL DEFAULT 0,
      submitted_by_name TEXT NOT NULL DEFAULT '',
      submitted_by_email TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_rel_from ON person_relations(from_entry_type, from_entry_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_rel_to ON person_relations(to_entry_type, to_entry_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_rel_status ON person_relations(status, id DESC)`)
  ]);
  _relationsSchemaReady = true;
}

// ============================================================
// Крок 2A: Канонічні особи (persons), джерела (person_sources),
// події життя (person_events) і чернеткові правки (person_edit_suggestions)
// ============================================================
let _personsSchemaReady = false;
async function ensurePersonsSchema(db) {
  if (_personsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT '',
      surname TEXT NOT NULL DEFAULT '',
      maiden_surname TEXT NOT NULL DEFAULT '',
      patronymic TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'U',
      village TEXT NOT NULL DEFAULT '',
      house TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      baptism_date TEXT NOT NULL DEFAULT '',
      death_date TEXT NOT NULL DEFAULT '',
      birth_year INTEGER,
      death_year INTEGER,
      is_birth_approx INTEGER NOT NULL DEFAULT 0,
      bio_note TEXT NOT NULL DEFAULT '',
      origin TEXT NOT NULL DEFAULT 'from_record',
      status TEXT NOT NULL DEFAULT 'active',
      merged_into_id INTEGER,
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      updated_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      entry_role TEXT NOT NULL DEFAULT 'subject',
      is_primary INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved',
      source TEXT NOT NULL DEFAULT 'auto',
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(person_id, entry_type, entry_id, entry_role)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      event_date TEXT NOT NULL DEFAULT '',
      event_year INTEGER,
      is_approx INTEGER NOT NULL DEFAULT 0,
      place TEXT NOT NULL DEFAULT '',
      house TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      source_entry_type TEXT NOT NULL DEFAULT '',
      source_entry_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved',
      meta_json TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_edit_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      field_changes_json TEXT NOT NULL DEFAULT '{}',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_by_user_id INTEGER NOT NULL DEFAULT 0,
      submitted_by_name TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_sources_person ON person_sources(person_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_sources_entry ON person_sources(entry_type, entry_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_events_person ON person_events(person_id, event_year, id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_edits_status ON person_edit_suggestions(status, id DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_persons_status ON persons(status, merged_into_id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_source_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(person_id, entry_type, entry_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS record_corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      book TEXT NOT NULL DEFAULT '',
      page TEXT NOT NULL DEFAULT '',
      field_name TEXT NOT NULL,
      old_value TEXT NOT NULL DEFAULT '',
      new_value TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      source_event_id INTEGER,
      applied_by_user_id INTEGER NOT NULL DEFAULT 0,
      exported_to_sheets INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`)
  ]);
  _personsSchemaReady = true;
}

async function resolveActivePersonId(db, rawPersonId) {
  let pid = parseInt(String(rawPersonId || ''), 10) || 0;
  if (!pid) return null;
  await ensurePersonsSchema(db);
  for (let hop = 0; hop < 5; hop++) {
    const row = await db.prepare('SELECT id, status, merged_into_id FROM persons WHERE id = ?').bind(pid).first();
    if (!row) return null;
    if (row.status === 'merged' && row.merged_into_id) {
      pid = Number(row.merged_into_id);
      continue;
    }
    return Number(row.id);
  }
  return pid;
}

async function mergePersonsSafe(db, rawSrcPid, rawTgtPid, actor) {
  await ensurePersonsSchema(db);
  await ensureRelationsTable(db);
  const srcPid = await resolveActivePersonId(db, rawSrcPid);
  const tgtPid = await resolveActivePersonId(db, rawTgtPid);
  if (!srcPid || !tgtPid || srcPid === tgtPid) return { merged: false, srcPid, tgtPid };

  const [srcRow, tgtRow] = await Promise.all([
    db.prepare('SELECT * FROM persons WHERE id = ?').bind(srcPid).first(),
    db.prepare('SELECT * FROM persons WHERE id = ?').bind(tgtPid).first()
  ]);
  if (!srcRow || !tgtRow) return { merged: false, srcPid, tgtPid };

  const enrichSets = [];
  const enrichBinds = [];
  const copyIfEmpty = ['birth_date', 'birth_year', 'baptism_date', 'death_date', 'death_year', 'village', 'house', 'maiden_surname', 'patronymic'];
  for (const col of copyIfEmpty) {
    if ((!tgtRow[col] || String(tgtRow[col]).trim() === '') && srcRow[col] && String(srcRow[col]).trim() !== '') {
      enrichSets.push(`${col} = ?`);
      enrichBinds.push(srcRow[col]);
    }
  }
  if ((!tgtRow.gender || tgtRow.gender === 'U') && (srcRow.gender === 'M' || srcRow.gender === 'F')) {
    enrichSets.push('gender = ?');
    enrichBinds.push(srcRow.gender);
  }
  enrichSets.push('updated_by_user_id = ?', "updated_at = datetime('now')");
  enrichBinds.push(actor?.id || 0, tgtPid);

  const srcStr = String(srcPid);
  const tgtStr = String(tgtPid);

  await db.batch([
    // Якщо цільова особа вже має is_primary=1 такого ж entry_type, знімаємо is_primary на перенесених записах
    db.prepare(`UPDATE person_sources SET is_primary = 0
                WHERE person_id = ? AND is_primary = 1
                  AND entry_type IN (SELECT entry_type FROM person_sources WHERE person_id = ? AND is_primary = 1 AND status = 'approved')`).bind(srcPid, tgtPid),
    db.prepare('UPDATE OR IGNORE person_sources SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare('DELETE FROM person_sources WHERE person_id = ?').bind(srcPid),
    db.prepare('UPDATE person_events SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare('UPDATE person_edit_suggestions SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare("UPDATE OR IGNORE person_relations SET from_entry_id = ? WHERE from_entry_type = 'person' AND from_entry_id = ?").bind(tgtStr, srcStr),
    db.prepare("DELETE FROM person_relations WHERE from_entry_type = 'person' AND from_entry_id = ?").bind(srcStr),
    db.prepare("UPDATE OR IGNORE person_relations SET to_entry_id = ? WHERE to_entry_type = 'person' AND to_entry_id = ?").bind(tgtStr, srcStr),
    db.prepare("DELETE FROM person_relations WHERE to_entry_type = 'person' AND to_entry_id = ?").bind(srcStr),
    // Прибираємо можливі самопосилання (self-loops) та дублікати зв'язків після злиття
    db.prepare("DELETE FROM person_relations WHERE from_entry_type = 'person' AND to_entry_type = 'person' AND from_entry_id = to_entry_id"),
    db.prepare(`DELETE FROM person_relations
                WHERE ((from_entry_type = 'person' AND from_entry_id = ?) OR (to_entry_type = 'person' AND to_entry_id = ?))
                  AND id NOT IN (
                    SELECT MIN(id) FROM person_relations
                    GROUP BY from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type
                  )`).bind(tgtStr, tgtStr),
    db.prepare("UPDATE persons SET status = 'merged', merged_into_id = ?, updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?").bind(tgtPid, actor?.id || 0, srcPid),
    db.prepare(`UPDATE persons SET ${enrichSets.join(', ')} WHERE id = ?`).bind(...enrichBinds)
  ]);

  try {
    await db.prepare("UPDATE family_memories SET target_id = ? WHERE target_type = 'person' AND target_id = ?").bind(tgtStr, srcStr).run();
  } catch (_) {}
  try {
    await db.batch([
      db.prepare("UPDATE OR IGNORE user_bookmarks SET entry_id = ? WHERE entry_type = 'person' AND entry_id = ?").bind(tgtStr, srcStr),
      db.prepare("DELETE FROM user_bookmarks WHERE entry_type = 'person' AND entry_id = ?").bind(srcStr),
      db.prepare("UPDATE user_notes SET entry_id = ? WHERE entry_type = 'person' AND entry_id = ?").bind(tgtStr, srcStr)
    ]);
  } catch (_) {}

  try {
    await logAudit(db, actor || { email: 'system' }, 'person_merge', `#${srcPid} → #${tgtPid}`, `Автоматичне об’єднання особи #${srcPid} (${srcRow.name || ''} ${srcRow.surname || ''}) у #${tgtPid}`);
  } catch (_) {}

  return { merged: true, srcPid, tgtPid };
}

async function resolveCanonicalPersonId(db, entryType, entryId, entryRole = '') {
  const et = String(entryType || '').trim().toLowerCase();
  const eid = String(entryId || '').trim();
  if (!et || !eid) return null;
  if (et === 'person') return resolveActivePersonId(db, eid);
  await ensurePersonsSchema(db);
  const role = String(entryRole || '').trim().toLowerCase();
  let row = null;
  if (role && et === 'marriage') {
    row = await db.prepare(`
      SELECT person_id FROM person_sources
      WHERE entry_type = ? AND entry_id = ? AND entry_role = ? AND status = 'approved'
      ORDER BY is_primary DESC, id ASC LIMIT 1
    `).bind(et, eid, role).first();
  }
  if (!row) {
    row = await db.prepare(`
      SELECT person_id FROM person_sources
      WHERE entry_type = ? AND entry_id = ? AND status = 'approved'
      ORDER BY is_primary DESC, id ASC LIMIT 1
    `).bind(et, eid).first();
  }
  return row?.person_id ? resolveActivePersonId(db, row.person_id) : null;
}

async function loadCanonicalPersonBundle(db, rawPersonId) {
  const pid = await resolveActivePersonId(db, rawPersonId);
  if (!pid) return null;
  const [person, srcRes, evRes, revMarrRes] = await Promise.all([
    db.prepare('SELECT * FROM persons WHERE id = ?').bind(pid).first(),
    db.prepare('SELECT * FROM person_sources WHERE person_id = ? AND status = ? ORDER BY is_primary DESC, id ASC').bind(pid, 'approved').all(),
    db.prepare(`
      SELECT pe.*, COALESCE(NULLIF(TRIM(u.name), ''), '') AS author_name
      FROM person_events pe
      LEFT JOIN users u ON u.id = pe.created_by_user_id
      WHERE pe.person_id = ? AND pe.status = ?
      ORDER BY COALESCE(pe.event_year, 9999) ASC, pe.id ASC
    `).bind(pid, 'approved').all(),
    db.prepare(`
      SELECT pe.*, COALESCE(NULLIF(TRIM(u.name), ''), '') AS author_name,
             p.name AS orig_name, p.surname AS orig_surname, p.maiden_surname AS orig_maiden_surname,
             p.birth_year AS orig_birth_year, p.village AS orig_village, p.house AS orig_house
      FROM person_events pe
      LEFT JOIN users u ON u.id = pe.created_by_user_id
      JOIN persons p ON p.id = pe.person_id
      WHERE pe.event_type = 'marriage'
        AND pe.status = 'approved'
        AND pe.person_id != ?
        AND pe.meta_json LIKE '%"spouse_person_id"%'
        AND CAST(json_extract(pe.meta_json, '$.spouse_person_id') AS INTEGER) = ?
      ORDER BY COALESCE(pe.event_year, 9999) ASC, pe.id ASC
    `).bind(pid, pid).all().catch(() => ({ results: [] }))
  ]);
  if (!person) return null;

  const events = (evRes.results || []).map(ev => ({ ...ev }));
  // Enrich forward manual marriages that reference spouse_person_id
  const fwdSpouseIds = new Set();
  for (const ev of events) {
    if (ev.event_type === 'marriage' && ev.meta_json) {
      try {
        const m = JSON.parse(ev.meta_json);
        const spId = Number(m?.spouse_person_id || 0);
        if (spId > 0) fwdSpouseIds.add(spId);
      } catch (_) {}
    }
  }
  const spMap = new Map();
  if (fwdSpouseIds.size) {
    const arr = [...fwdSpouseIds];
    const ph = arr.map(() => '?').join(',');
    const spRows = await db.prepare(`SELECT id, name, surname, maiden_surname, birth_year, village, house, merged_into_id FROM persons WHERE id IN (${ph})`).bind(...arr).all().catch(() => ({ results: [] }));
    for (const sr of (spRows.results || [])) {
      spMap.set(Number(sr.id), {
        id: Number(sr.merged_into_id || sr.id),
        name: sr.name || '',
        surname: sr.surname || '',
        maiden_surname: sr.maiden_surname || '',
        birth_year: sr.birth_year || null,
        village: sr.village || '',
        house: sr.house || ''
      });
    }
  }
  for (const ev of events) {
    if (ev.event_type === 'marriage' && ev.meta_json) {
      try {
        const m = JSON.parse(ev.meta_json);
        const spId = Number(m?.spouse_person_id || 0);
        if (spId > 0 && spMap.has(spId)) {
          ev.spouse_person = spMap.get(spId);
        }
      } catch (_) {}
    }
  }
  // Append reverse-linked manual marriages (from spouse's card) without duplicates
  const existingEvIds = new Set(events.map(e => Number(e.id)));
  for (const rv of (revMarrRes.results || [])) {
    if (existingEvIds.has(Number(rv.id))) continue;
    const spObj = {
      id: Number(rv.person_id),
      name: rv.orig_name || '',
      surname: rv.orig_surname || '',
      maiden_surname: rv.orig_maiden_surname || '',
      birth_year: rv.orig_birth_year || null,
      village: rv.orig_village || '',
      house: rv.orig_house || ''
    };
    const origFull = `${spObj.name} ${spObj.surname}`.trim();
    events.push({
      id: rv.id,
      person_id: pid,
      origin_person_id: Number(rv.person_id),
      event_type: 'marriage',
      event_date: rv.event_date,
      event_year: rv.event_year,
      is_approx: rv.is_approx,
      place: rv.place,
      house: rv.house,
      description: rv.description,
      source_entry_type: rv.source_entry_type,
      source_entry_id: rv.source_entry_id,
      status: rv.status,
      created_by_user_id: rv.created_by_user_id,
      created_at: rv.created_at,
      meta_json: rv.meta_json,
      author_name: rv.author_name || '',
      is_reverse_marriage: true,
      spouse_name_resolved: origFull,
      spouse_person: spObj
    });
  }
  events.sort((a, b) => (Number(a.event_year || 9999) - Number(b.event_year || 9999)) || (Number(a.id) - Number(b.id)));
  return {
    person,
    sources: srcRes.results || [],
    events
  };
}

let _cabinetSchemaReady = false;
async function ensureCabinetTables(db) {
  if (_cabinetSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL DEFAULT '',
      picture TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL DEFAULT 'birth',
      entry_id TEXT NOT NULL,
      person_label TEXT NOT NULL DEFAULT '',
      meta_text TEXT NOT NULL DEFAULT '',
      tag TEXT NOT NULL DEFAULT '',
      tree_status TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, entry_type, entry_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL DEFAULT 'birth',
      entry_id TEXT NOT NULL,
      person_label TEXT NOT NULL DEFAULT '',
      field_key TEXT NOT NULL DEFAULT 'general',
      note_text TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`)
  ]);
  try { await db.prepare(`ALTER TABLE user_bookmarks ADD COLUMN tree_status TEXT NOT NULL DEFAULT ''`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN is_blocked INTEGER NOT NULL DEFAULT 0`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN ai_vip INTEGER NOT NULL DEFAULT 0`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN admin_note TEXT NOT NULL DEFAULT ''`).run(); } catch (_) {}
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS user_role_invites (
      email TEXT PRIMARY KEY,
      role TEXT NOT NULL DEFAULT 'moderator',
      admin_note TEXT NOT NULL DEFAULT '',
      invited_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_email TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL DEFAULT '',
      target TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_audit_log_created ON admin_audit_log(created_at DESC)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'site_news',
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      link_hash TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      email_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_user_notif_user ON user_notifications(user_id, is_read, id DESC)`)
  ]);
  const v20Cols = [
    "ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN custom_avatar TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN research_surnames TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN research_villages TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN contact_link TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN sub_site_news INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN sub_tree_updates INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN sub_bookmarks_updates INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN sub_surname_activity INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN email_enabled INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN unsub_token TEXT NOT NULL DEFAULT ''"
  ];
  for (const sql of v20Cols) {
    try { await db.prepare(sql).run(); } catch (_) {}
  }
  _cabinetSchemaReady = true;
}


// ==================== АНАЛІТИКА ВІДВІДУВАНЬ ТА CLOUDFLARE WEB ANALYTICS ====================
let _analyticsSchemaReady = false;
async function ensureAnalyticsTables(db) {
  if (_analyticsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS portal_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS analytics_sessions (
      session_id TEXT PRIMARY KEY,
      first_seen TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen TEXT NOT NULL DEFAULT (datetime('now')),
      device TEXT NOT NULL DEFAULT 'desktop',
      referrer TEXT NOT NULL DEFAULT 'Прямі переходи',
      views INTEGER NOT NULL DEFAULT 1,
      user_id INTEGER NOT NULL DEFAULT 0,
      user_name TEXT NOT NULL DEFAULT '',
      user_email TEXT NOT NULL DEFAULT '',
      user_picture TEXT NOT NULL DEFAULT '',
      last_page TEXT NOT NULL DEFAULT '',
      last_label TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT ''
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      day TEXT NOT NULL DEFAULT (date('now')),
      session_id TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL DEFAULT 'pageview',
      page TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      target_label TEXT NOT NULL DEFAULT '',
      query_text TEXT NOT NULL DEFAULT '',
      referrer TEXT NOT NULL DEFAULT 'Прямі переходи',
      device TEXT NOT NULL DEFAULT 'desktop'
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_asess_last ON analytics_sessions(last_seen)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_aev_day_type ON analytics_events(day, event_type)`)
  ]);
  const alterCols = [
    "user_id INTEGER NOT NULL DEFAULT 0",
    "user_name TEXT NOT NULL DEFAULT ''",
    "user_email TEXT NOT NULL DEFAULT ''",
    "user_picture TEXT NOT NULL DEFAULT ''",
    "last_page TEXT NOT NULL DEFAULT ''",
    "last_label TEXT NOT NULL DEFAULT ''",
    "country TEXT NOT NULL DEFAULT ''"
  ];
  for (const colDef of alterCols) {
    try { await db.prepare(`ALTER TABLE analytics_sessions ADD COLUMN ${colDef}`).run(); } catch (_) {}
  }
  _analyticsSchemaReady = true;
}

function normalizeReferrerSource(rawRef) {
  const raw = String(rawRef || '').trim();
  if (!raw) return 'Прямі переходи';
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
    if (!host || host.includes('kamiankavoloska.org') || host.includes('pages.dev')) return 'Прямі переходи';
    if (host.includes('facebook.com') || host.includes('fb.com') || host.includes('messenger.com')) return 'Facebook';
    if (host.includes('google.')) return 'Google';
    if (host === 't.me' || host.includes('telegram.')) return 'Telegram';
    if (host.includes('instagram.com')) return 'Instagram';
    if (host.includes('youtube.com') || host === 'youtu.be') return 'YouTube';
    if (host.includes('bing.com')) return 'Bing';
    return host.slice(0, 60);
  } catch {
    return 'Прямі переходи';
  }
}

async function getCloudflareConfig(db, env) {
  await ensureAnalyticsTables(db);
  const rows = await db.prepare("SELECT key, value FROM portal_settings WHERE key IN ('cf_beacon_token', 'cf_site_tag', 'cf_account_id', 'cf_api_token')").all();
  const dbMap = new Map((rows.results || []).map(r => [r.key, String(r.value || '').trim()]));
  const beaconToken = String((env && env.CF_BEACON_TOKEN) || dbMap.get('cf_beacon_token') || '').trim();
  const siteTag = String((env && env.CF_SITE_TAG) || dbMap.get('cf_site_tag') || '').trim();
  const accountId = String((env && env.CF_ACCOUNT_ID) || dbMap.get('cf_account_id') || '').trim();
  const apiToken = String((env && env.CF_API_TOKEN) || dbMap.get('cf_api_token') || '').trim();
  return { beaconToken, siteTag, accountId, apiToken };
}

async function fetchCloudflareWebAnalytics(cfg, days = 30) {
  const baseInfo = {
    configured: !!(cfg.apiToken && cfg.accountId),
    hasBeaconToken: !!cfg.beaconToken,
    hasSiteTag: !!cfg.siteTag,
    hasAccountId: !!cfg.accountId,
    hasApiToken: !!cfg.apiToken,
    beaconToken: cfg.beaconToken,
    siteTag: cfg.siteTag,
    accountId: cfg.accountId,
    apiTokenPreview: cfg.apiToken ? `${cfg.apiToken.slice(0, 4)}••••${cfg.apiToken.slice(-4)}` : ''
  };
  if (!cfg.apiToken || !cfg.accountId) return baseInfo;

  const endDt = new Date();
  const startDt = new Date(endDt.getTime() - Math.min(Math.max(days, 1), 30) * 86400 * 1000);
  const startIso = startDt.toISOString();
  const endIso = endDt.toISOString();

  const filterObj = cfg.siteTag
    ? `filter: { datetime_geq: $start, datetime_leq: $end, siteTag: $siteTag }`
    : `filter: { datetime_geq: $start, datetime_leq: $end }`;

  const query = `
    query KvWebAnalytics($accountTag: string!, $start: Time!, $end: Time!${cfg.siteTag ? ', $siteTag: string!' : ''}) {
      viewer {
        accounts(filter: { accountTag: $accountTag }) {
          totals: rumPageloadEventsAdaptiveGroups(limit: 1, ${filterObj}) {
            count
            sum { visits }
          }
          daily: rumPageloadEventsAdaptiveGroups(limit: 40, ${filterObj}, orderBy: [date_ASC]) {
            dimensions { date }
            count
            sum { visits }
          }
          paths: rumPageloadEventsAdaptiveGroups(limit: 10, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { requestPath }
            count
          }
          referrers: rumPageloadEventsAdaptiveGroups(limit: 10, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { refererHost }
            count
          }
          countries: rumPageloadEventsAdaptiveGroups(limit: 10, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { countryName }
            count
          }
          devices: rumPageloadEventsAdaptiveGroups(limit: 5, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { deviceType }
            count
          }
        }
      }
    }
  `;

  const variables = { accountTag: cfg.accountId, start: startIso, end: endIso };
  if (cfg.siteTag) variables.siteTag = cfg.siteTag;

  try {
    const resp = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query, variables })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || (data && data.errors && data.errors.length)) {
      const msg = (data && data.errors && data.errors[0]?.message) || `HTTP ${resp.status}`;
      return { ...baseInfo, error: `Cloudflare API: ${msg}` };
    }
    const acc = data?.data?.viewer?.accounts?.[0];
    if (!acc) return { ...baseInfo, error: 'Акаунт Cloudflare не знайдено або токен не має доступу Analytics:Read' };

    const tRow = acc.totals?.[0];
    return {
      ...baseInfo,
      error: '',
      totals: {
        pageviews: Number(tRow?.count || 0),
        visits: Number(tRow?.sum?.visits || 0)
      },
      daily: (acc.daily || []).map(r => ({
        date: r.dimensions?.date || '',
        pageviews: Number(r.count || 0),
        visits: Number(r.sum?.visits || 0)
      })),
      topPaths: (acc.paths || []).map(r => ({ path: r.dimensions?.requestPath || '/', count: Number(r.count || 0) })),
      topReferrers: (acc.referrers || []).map(r => ({ host: r.dimensions?.refererHost || 'Прямі переходи', count: Number(r.count || 0) })),
      countries: (acc.countries || []).map(r => ({ country: r.dimensions?.countryName || '—', count: Number(r.count || 0) })),
      devices: (acc.devices || []).map(r => ({ device: r.dimensions?.deviceType || 'other', count: Number(r.count || 0) }))
    };
  } catch (err) {
    return { ...baseInfo, error: `Помилка з'єднання з Cloudflare: ${err.message || 'timeout'}` };
  }
}

function getSessionSecret(env) {
  return String((env && (env.SESSION_SECRET || env.ADMIN_KEY)) || 'kv-session-fallback-secret-2026-change-me');
}

function b64urlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecodeToStr(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function signSessionToken(payloadObj, secret) {
  const enc = new TextEncoder();
  const payloadB64 = b64urlEncode(enc.encode(JSON.stringify(payloadObj)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64)));
  return `${payloadB64}.${b64urlEncode(sig)}`;
}

async function verifySessionToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sigB64] = token.split('.');
  if (!payloadB64 || !sigB64) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expectedSig = b64urlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64))));
  if (expectedSig !== sigB64) return null;
  try {
    const data = JSON.parse(b64urlDecodeToStr(payloadB64));
    if (!data || !data.uid || (data.exp && Date.now() > data.exp)) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(request) {
  const raw = request.headers.get('Cookie') || '';
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return map;
}

const ROLE_RANK = { user: 0, moderator: 1, admin: 2, owner: 3 };

function isOwnerEmail(email, env) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return false;
  const extras = String((env && env.OWNER_EMAIL) || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  return e === 'soltisp@gmail.com' || extras.includes(e);
}

function normalizeUserRecord(u, env) {
  if (!u) return null;
  const owner = isOwnerEmail(u.email, env);
  const rawRole = String(u.role || 'user').toLowerCase();
  const role = owner ? 'owner' : (['admin', 'moderator', 'user'].includes(rawRole) ? rawRole : 'user');
  const displayName = String(u.display_name || '').trim();
  const customAvatar = String(u.custom_avatar || '').trim();
  return {
    id: u.id,
    email: u.email || '',
    name: displayName || u.name || '',
    google_name: u.name || '',
    display_name: displayName,
    picture: customAvatar || u.picture || '',
    google_picture: u.picture || '',
    custom_avatar: customAvatar,
    research_surnames: String(u.research_surnames || ''),
    research_villages: String(u.research_villages || ''),
    contact_link: String(u.contact_link || ''),
    sub_site_news: u.sub_site_news === undefined || u.sub_site_news === null ? 1 : (Number(u.sub_site_news) ? 1 : 0),
    sub_tree_updates: u.sub_tree_updates === undefined || u.sub_tree_updates === null ? 1 : (Number(u.sub_tree_updates) ? 1 : 0),
    sub_bookmarks_updates: Number(u.sub_bookmarks_updates || 0) ? 1 : 0,
    sub_surname_activity: u.sub_surname_activity === undefined || u.sub_surname_activity === null ? 1 : (Number(u.sub_surname_activity) ? 1 : 0),
    email_enabled: u.email_enabled === undefined || u.email_enabled === null ? 1 : (Number(u.email_enabled) ? 1 : 0),
    email_service_configured: Boolean(env && env.RESEND_API_KEY),
    role,
    is_owner: owner,
    is_blocked: owner ? 0 : (Number(u.is_blocked || 0) ? 1 : 0),
    ai_vip: owner ? 1 : (Number(u.ai_vip || 0) ? 1 : 0)
  };
}

async function getAuthUser(request, env, db) {
  const cookies = parseCookies(request);
  const sess = await verifySessionToken(cookies.kv_session, getSessionSecret(env));
  if (!sess) return null;
  await ensureCabinetTables(db);
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(sess.uid).first();
  return normalizeUserRecord(row, env);
}

function escapeHtmlEmail(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function splitSurnameTokens(str) {
  return String(str || '')
    .split(/[,;\n/|]+/)
    .map(x => x.trim().toLowerCase())
    .filter(x => x.length >= 2);
}

async function ensureUserUnsubToken(db, user) {
  let tok = String(user?.unsub_token || '').trim();
  if (!tok && user?.id) {
    tok = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID().replace(/-/g, '')
      : (Date.now().toString(36) + Math.random().toString(36).slice(2, 14));
    try { await db.prepare('UPDATE users SET unsub_token = ? WHERE id = ?').bind(tok, user.id).run(); } catch (_) {}
  }
  return tok;
}

async function sendResendEmail(env, { to, subject, title, body, ctaUrl, ctaLabel, unsubUrl }) {
  const apiKey = String((env && env.RESEND_API_KEY) || '').trim();
  if (!apiKey || !to || !String(to).includes('@')) return false;
  const from = String((env && env.RESEND_FROM) || 'Кам’янка Волоська <news@kamiankavoloska.org>').trim();
  const safeTitle = escapeHtmlEmail(title || subject);
  const safeBody = escapeHtmlEmail(body || '').replace(/\n/g, '<br>');
  const safeCta = escapeHtmlEmail(ctaLabel || 'Переглянути на порталі');
  const html = `<!DOCTYPE html><html lang="uk"><body style="margin:0;padding:24px;background:#FAF7F2;font-family:Inter,Arial,sans-serif;color:#1E242B;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E6DDD0;border-radius:16px;overflow:hidden;">
      <div style="height:5px;background:#8B3A3A;"></div>
      <div style="padding:20px 24px;border-bottom:1px solid #E6DDD0;background:#FAF7F2;">
        <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#64707D;font-weight:600;">KAMIANKAVOLOSKA.ORG</div>
        <div style="font-family:Georgia,serif;font-size:20px;font-weight:700;color:#1E242B;margin-top:2px;">Кам’янка Волоська</div>
      </div>
      <div style="padding:24px;">
        <h2 style="font-family:Georgia,serif;font-size:19px;margin:0 0 12px;color:#1E242B;">${safeTitle}</h2>
        <p style="font-size:14px;line-height:1.65;color:#334155;margin:0 0 20px;">${safeBody}</p>
        ${ctaUrl ? `<a href="${escapeHtmlEmail(ctaUrl)}" style="display:inline-block;padding:11px 20px;background:#8B3A3A;color:#FFFFFF;text-decoration:none;border-radius:10px;font-size:13px;font-weight:600;">${safeCta} →</a>` : ''}
      </div>
      <div style="padding:14px 24px;border-top:1px solid #E6DDD0;background:#FAF7F2;font-size:11px;color:#64707D;line-height:1.5;">
        Ви отримали цей лист, бо підписані на сповіщення порталу kamiankavoloska.org.<br>
        ${unsubUrl ? `<a href="${escapeHtmlEmail(unsubUrl)}" style="color:#8B3A3A;">Відписатися від email-сповіщень в один клік</a>` : ''}
      </div>
    </div>
  </body></html>`;
  const text = `${title || subject}\n\n${body || ''}${ctaUrl ? `\n\n${ctaLabel || 'Переглянути'}: ${ctaUrl}` : ''}${unsubUrl ? `\n\nВідписатися: ${unsubUrl}` : ''}`;
  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };
  const payload = {
    from,
    to: [String(to).trim()],
    subject: String(subject || title || 'Оновлення на kamiankavoloska.org').slice(0, 180),
    html,
    text
  };
  if (unsubUrl) {
    payload.headers = { 'List-Unsubscribe': `<${unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  }
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers, body: JSON.stringify(payload) });
    return r.ok;
  } catch (_) {
    return false;
  }
}

async function dispatchUserNotifications(db, env, origin, recipients, { kind, title, body, linkHash = '', ctaLabel = 'Переглянути на порталі' }) {
  await ensureCabinetTables(db);
  const uniq = new Map();
  for (const r of (recipients || [])) {
    if (!r || !r.id || Number(r.is_blocked || 0)) continue;
    if (!uniq.has(Number(r.id))) uniq.set(Number(r.id), r);
  }
  const list = [...uniq.values()];
  if (!list.length) return { notified: 0, emailsSent: 0 };
  const safeKind = String(kind || 'site_news').slice(0, 40);
  const safeTitle = String(title || '').trim().slice(0, 220);
  const safeBody = String(body || '').trim().slice(0, 1000);
  const safeHash = String(linkHash || '').trim().slice(0, 240);
  const baseOrigin = String(origin || 'https://kamiankavoloska.org').replace(/\/+$/, '');
  const ctaUrl = safeHash ? (safeHash.startsWith('http') ? safeHash : `${baseOrigin}/${safeHash.replace(/^\/+/, '')}`) : baseOrigin;
  const hasResend = Boolean(env && env.RESEND_API_KEY);
  let emailsSent = 0;

  for (const u of list) {
    let sent = 0;
    if (hasResend && Number(u.email_enabled ?? 1) === 1 && u.email && String(u.email).includes('@')) {
      const tok = await ensureUserUnsubToken(db, u);
      const unsubUrl = tok ? `${baseOrigin}/api/unsubscribe?token=${encodeURIComponent(tok)}` : '';
      const ok = await sendResendEmail(env, { to: u.email, subject: safeTitle, title: safeTitle, body: safeBody, ctaUrl, ctaLabel, unsubUrl });
      if (ok) { sent = 1; emailsSent++; }
    }
    try {
      await db.prepare(`
        INSERT INTO user_notifications (user_id, kind, title, body, link_hash, email_sent)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(u.id, safeKind, safeTitle, safeBody, safeHash, sent).run();
    } catch (_) {}
  }
  return { notified: list.length, emailsSent };
}

async function notifyWatchersForCard(db, env, origin, { entryId, entryType = '', surname = '', excludeUserId = 0, kind = 'tree_memory', title, body, linkHash }) {
  try {
    await ensureCabinetTables(db);
    const recips = new Map();
    const tid = String(entryId || '').trim();
    if (tid) {
      const bmSql = entryType
        ? `SELECT u.id, u.email, u.email_enabled, u.is_blocked, u.unsub_token, u.sub_tree_updates, u.sub_bookmarks_updates, b.tree_status
           FROM user_bookmarks b JOIN users u ON u.id = b.user_id
           WHERE b.entry_id = ? AND b.entry_type = ? AND COALESCE(u.is_blocked, 0) = 0`
        : `SELECT u.id, u.email, u.email_enabled, u.is_blocked, u.unsub_token, u.sub_tree_updates, u.sub_bookmarks_updates, b.tree_status
           FROM user_bookmarks b JOIN users u ON u.id = b.user_id
           WHERE b.entry_id = ? AND COALESCE(u.is_blocked, 0) = 0`;
      const bmRows = entryType
        ? await db.prepare(bmSql).bind(tid, entryType).all()
        : await db.prepare(bmSql).bind(tid).all();
      for (const r of (bmRows.results || [])) {
        if (excludeUserId && Number(r.id) === Number(excludeUserId)) continue;
        const inTree = r.tree_status === 'in_tree' && Number(r.sub_tree_updates ?? 1) === 1;
        const allBm = Number(r.sub_bookmarks_updates || 0) === 1;
        if (inTree || allBm) recips.set(Number(r.id), r);
      }
    }
    const wantSur = String(surname || '').trim().toLowerCase();
    if (wantSur.length >= 2) {
      const uRows = await db.prepare(`
        SELECT id, email, email_enabled, is_blocked, unsub_token, research_surnames
        FROM users
        WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_surname_activity, 1) = 1 AND research_surnames != ''
      `).all();
      for (const u of (uRows.results || [])) {
        if (excludeUserId && Number(u.id) === Number(excludeUserId)) continue;
        const tokens = splitSurnameTokens(u.research_surnames);
        if (tokens.includes(wantSur)) recips.set(Number(u.id), u);
      }
    }
    if (recips.size) {
      return await dispatchUserNotifications(db, env, origin, [...recips.values()], { kind, title, body, linkHash });
    }
  } catch (_) {}
  return { notified: 0, emailsSent: 0 };
}

async function notifySiteNewsSubscribers(db, env, origin, { kind = 'site_news', title, body, linkHash = '#/library', ctaLabel = 'Читати на порталі' }) {
  try {
    await ensureCabinetTables(db);
    const rows = await db.prepare(`
      SELECT id, email, email_enabled, is_blocked, unsub_token
      FROM users
      WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_site_news, 1) = 1
    `).all();
    return await dispatchUserNotifications(db, env, origin, rows.results || [], { kind, title, body, linkHash, ctaLabel });
  } catch (_) {
    return { notified: 0, emailsSent: 0 };
  }
}

async function notifySurnameSubscribers(db, env, origin, { surnamesStr, kind = 'surname_fb', title, body, linkHash = '', ctaLabel = 'Переглянути на порталі' }) {
  try {
    const targetTokens = new Set(splitSurnameTokens(surnamesStr));
    if (!targetTokens.size) return { notified: 0, emailsSent: 0 };
    await ensureCabinetTables(db);
    const rows = await db.prepare(`
      SELECT id, email, email_enabled, is_blocked, unsub_token, research_surnames
      FROM users
      WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_surname_activity, 1) = 1 AND research_surnames != ''
    `).all();
    const matched = (rows.results || []).filter(u => splitSurnameTokens(u.research_surnames).some(t => targetTokens.has(t)));
    return await dispatchUserNotifications(db, env, origin, matched, { kind, title, body, linkHash, ctaLabel });
  } catch (_) {
    return { notified: 0, emailsSent: 0 };
  }
}

function jsonWithCookie(data, cookieHeader, status = 200) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (cookieHeader) headers['Set-Cookie'] = cookieHeader;
  return new Response(JSON.stringify(data), { status, headers });
}

function checkAdminKey(request, env) {
  const expected = (env && env.ADMIN_KEY ? String(env.ADMIN_KEY) : 'kamianka2026').trim();
  const provided = (request.headers.get('X-Admin-Key') || '').trim();
  return !!(provided && provided === expected);
}

async function getStaffActor(request, env, db) {
  const user = await getAuthUser(request, env, db);
  if (user && !user.is_blocked && (ROLE_RANK[user.role] || 0) >= 1) {
    return {
      id: user.id,
      email: user.email,
      name: user.name || user.email,
      role: user.role,
      is_owner: user.is_owner,
      via: 'google'
    };
  }
  if (checkAdminKey(request, env)) {
    return {
      id: 0,
      email: 'admin-key',
      name: 'Резервний ключ адміністратора',
      role: 'owner',
      is_owner: true,
      via: 'key'
    };
  }
  return null;
}

async function requireStaff(request, env, db, minRole = 'moderator') {
  const actor = await getStaffActor(request, env, db);
  if (!actor) {
    return { actor: null, error: jsonNoCache({ error: 'Потрібен вхід адміністратора або модератора' }, 401) };
  }
  const need = ROLE_RANK[minRole] || 1;
  const have = ROLE_RANK[actor.role] || 0;
  if (have < need) {
    return { actor: null, error: jsonNoCache({ error: 'Недостатньо прав доступу для цієї дії (потрібна роль адміністратора)' }, 403) };
  }
  return { actor, error: null };
}

async function logAudit(db, actor, action, target = '', details = '') {
  try {
    await ensureCabinetTables(db);
    await db.prepare(`
      INSERT INTO admin_audit_log (actor_email, actor_name, actor_role, action, target, details)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      String(actor?.email || '').slice(0, 160),
      String(actor?.name || '').slice(0, 120),
      String(actor?.role || '').slice(0, 30),
      String(action || '').slice(0, 80),
      String(target || '').slice(0, 200),
      String(details || '').slice(0, 400)
    ).run();
  } catch (_) {}
}


// ==================== БІБЛІОТЕКА ДЖЕРЕЛ, СТАТЕЙ ТА НОВИН (v8) ====================
const LIBRARY_SEED = [
  // Новини та оновлення
  {
    category: 'news',
    title: 'Запущено «Бібліотеку джерел» та «Кабінет дослідника»',
    subtitle: 'Оновлення порталу kamiankavoloska.org',
    years: '2026',
    description: 'На порталі з’явився каталог першоджерел (метричні книги на Google Диску, інвентарні описи 1762 та 1817 рр., книги, FamilySearch) і приватний кабінет дослідника з нотатками.',
    content: 'Вітаємо всіх дослідників родоводів Кам’янки Волоської та навколишніх сіл!\n\nНа порталі kamiankavoloska.org запрацювали два великі оновлення:\n\n1. Бібліотека джерел — єдиний каталог прямих посилань на скани греко-католицьких і римо-католицьких метрик, історичні інвентарні описи 1762 і 1817 років, Йосифінську метрику, списки дворищ, краєзнавчі книги та корисні архівні ресурси.\n\n2. Кабінет дослідника — увійшовши через Google, кожен користувач може зберігати обрані картки предків і залишати власні приватні нотатки до окремих полів картки.\n\nСлідкуйте за новинами: усі новододані статті, розшифровки та архівні знахідки автоматично з’являтимуться в цьому блоці на головній сторінці.',
    url: '',
    source_type: 'article',
    is_featured: 1,
    is_pinned: 1
  },
  // Інвентарні описи та кадастри
  {
    category: 'inventories',
    title: 'Інвентарний опис Кам’янки Волоської — 1817 рік (PDF)',
    subtitle: 'Повна версія опису господарів, дворищ та повинностей',
    years: '1817',
    description: 'Детальний інвентарний опис підданих Кам’янки Волоської та присілків із номерами будинків, іменами господарів і земельними наділами.',
    content: '',
    url: 'https://drive.google.com/file/d/1Iw2-hA0rX5qaj3zpRg7TgYn73ucHkyso/view',
    source_type: 'pdf',
    is_featured: 1,
    is_pinned: 1
  },
  {
    category: 'inventories',
    title: 'Інвентарний опис Кам’янки Волоської — 1817 рік (папка зі сканами)',
    subtitle: 'Оригінальні скани рукопису (E_a_rkps_980)',
    years: '1817',
    description: 'Повна тека з оригіналами сканів інвентарного опису 1817 року для перевірки складних прізвищ і дворищ.',
    content: '',
    url: 'https://drive.google.com/drive/folders/14RBTqOHvz-7X6JforbrMWmkeognhfPMc',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'inventories',
    title: 'Інвентарний опис Кам’янки Волоської — 1762 рік',
    subtitle: 'AGAD, фонд 1/7/0/11/128 (Варшава)',
    years: '1762',
    description: 'Другий великий інвентарний опис села середини XVIII століття — ключ до пошуку родин до початку збережених метричних книг (1784).',
    content: '',
    url: 'https://drive.google.com/drive/folders/1AZvviHLgOBn0oFMk73qWVlbTQ_rErD8m',
    source_type: 'folder',
    is_featured: 1,
    is_pinned: 1
  },
  {
    category: 'inventories',
    title: 'Йосифінська метрика (перший земельний кадастр Галичини)',
    subtitle: 'ЦДІАЛ — опис земельних угідь і господарів',
    years: '1785–1788',
    description: 'Поземельний кадастр часів імператора Йосифа II із фіксацією дворищ, нив, урочищ та імен власників господарств.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1AAkSOFMfjs3yfn2kke6rjPJ1i6b0Wj2b',
    source_type: 'folder',
    is_featured: 1,
    is_pinned: 0
  },
  {
    category: 'inventories',
    title: 'Wypisanie dworzysk kamionackich w posesji Jana Zamoyskiego (1648)',
    subtitle: 'Реєстр кам’янських дворищ XVII століття',
    years: '1648',
    description: 'Один із найдавніших переліків дворищ Кам’янки Волоської часів Яна Замойського.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1sPPac3G6lalvtUgEWHAIbfuoEln-AG4S',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'inventories',
    title: 'Староство Режицьке — документи підданих Кам’янки Волоської',
    subtitle: 'AGAD 1/358/0/-/2975',
    years: '1631–1653, 1754–1755',
    description: 'Архівні документи підданих Кам’янки Волоської з фондів Головного архіву давніх актів у Варшаві.',
    content: '',
    url: 'https://drive.google.com/drive/folders/11o_JQ6pmbzei45x2-W8tvfflwIX8QHnM',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'inventories',
    title: 'Перелік прізвищ Кам’янки Волоської з тек Шнайдера',
    subtitle: 'Виписка з колекції Антонія Шнайдера',
    years: '1754',
    description: 'Систематизований список прізвищ жителів Кам’янки Волоської станом на 1754 рік.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1yytsaqLzDF8Yi6e-HjhsMvmTVM2LWjXh',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'inventories',
    title: 'Кадастрова мапа Старого Села (1844–1853)',
    subtitle: 'Archiwum Narodowe w Krakowie, 29/280/0/26.1/3658',
    years: '1844–1853',
    description: 'Детальна історична кадастрова карта з нумерацією парцель, будинків, доріг і присілків Старого Села.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1Dq45UfjzHo61iEa0A19QY-0VL1avUHvu',
    source_type: 'folder',
    is_featured: 1,
    is_pinned: 0
  },
  // Книги та статті
  {
    category: 'articles',
    title: 'Петро Чавс — «Громада Кам’янка Волоська в минулому і сучасному»',
    subtitle: 'Краєзнавча монографія (PDF)',
    years: 'XX ст.',
    description: 'Фундаментальна історико-краєзнавча праця про заснування, присілки, церкви, школи, побут та родини Кам’янки Волоської.',
    content: '',
    url: 'https://drive.google.com/file/d/11HJQeXtfzkPgJVimzP9MsEsFMLI9tZNP/view',
    source_type: 'pdf',
    is_featured: 1,
    is_pinned: 1
  },
  {
    category: 'articles',
    title: '«Історія с. Камінка Волоська»',
    subtitle: 'Історичний нарис (PDF)',
    years: 'Історія села',
    description: 'Збірка історичних відомостей про село Кам’янка Волоська, його адміністративний устрій та події різних епох.',
    content: '',
    url: 'https://drive.google.com/file/d/1Kh6rBlypOJx4OE2lKZMYv4tzmVd7Mzmo/view',
    source_type: 'pdf',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'articles',
    title: 'Лупій — «Коріння»',
    subtitle: 'Краєзнавче та родознавче видання (PDF)',
    years: 'Краєзнавство',
    description: 'Книга про історію краю, родинні перекази та коріння мешканців Кам’янки Волоської.',
    content: '',
    url: 'https://drive.google.com/file/d/11WIZZbtySs3nOjgSEmEfgRb7UUFv2zT9/view',
    source_type: 'pdf',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'articles',
    title: 'Літературний збірник «Галичанин» (кн. 1, вип. 1–2) — про Кам’янку Волоську',
    subtitle: 'Історична публікація XIX ст. (PDF)',
    years: 'XIX ст.',
    description: 'Фрагмент галицького видання XIX століття зі згадками та описом села Кам’янка Волоська.',
    content: '',
    url: 'https://drive.google.com/file/d/1S43O0yvkY_vBx2wsK_JG24uDVhTKK8_5/view',
    source_type: 'pdf',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'articles',
    title: 'Латинський генеалогічний словник термінів',
    subtitle: 'Довідник для читання метричних книг (DOCX)',
    years: 'Довідник',
    description: 'Корисний переклад типових латинських слів, скорочень, статусів та причин смерті, що зустрічаються в галицьких метриках.',
    content: '',
    url: 'https://drive.google.com/file/d/1vRiEWNCS-LLvkoI9O7gWXu5cTz9TsgzR/view',
    source_type: 'drive',
    is_featured: 0,
    is_pinned: 0
  },
  // Метричні книги (ГКЦ)
  {
    category: 'metrics_gk',
    title: 'Усі греко-католицькі метричні книги (головна тека Google Диску)',
    subtitle: 'Повна колекція сканів ЦДІАЛ, AGAD та Перемишля',
    years: '1784–1938',
    description: 'Коренева тека з усіма відсканованими греко-католицькими метричними книгами Кам’янки Волоської, Липника, Лісової, Старого Села, Нової Кам’янки та Голого Равського.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1IAVt8HHxQCfe9OhGb2rb8qCi-flFoD1A',
    source_type: 'folder',
    is_featured: 1,
    is_pinned: 1
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Волоська — Смерті (1786–1812)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а, спр. 2360',
    years: '1786–1812',
    description: 'Метрична книга померлих парафії Кам’янка Волоська (оригінальні скани).',
    content: '',
    url: 'https://drive.google.com/drive/folders/1rOjUL8W1On1fEQMHvBZrevbJ-Xyw4caA',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Волоська — Смерті (1812–1840)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а, спр. 2363',
    years: '1812–1840',
    description: 'Метрична книга померлих парафії Кам’янка Волоська.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1F0Rl1RsmzDvHyIYqygjvxydthSFEXJt1',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Волоська — Смерті (1840–1863)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а, спр. 2370',
    years: '1840–1863',
    description: 'Метрична книга померлих парафії Кам’янка Волоська.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1rFXDajUJPpRwB2VBfuunv13EH0fWNw8N',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Волоська — Шлюби (1786–1822)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а, спр. 2361',
    years: '1786–1822',
    description: 'Метрична книга вінчань парафії Кам’янка Волоська.',
    content: '',
    url: 'https://drive.google.com/drive/folders/16WJtzBfpriDFzVJVdLFIINU6FTG1jWcM',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Волоська — Шлюби (1823–1843)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а, спр. 2366',
    years: '1823–1843',
    description: 'Метрична книга вінчань парафії Кам’янка Волоська.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1HRm6o_Z9JG5SKULYSavOcsvkS-ohUBB3',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Волоська — Шлюби (1834–1859)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а, спр. 2368',
    years: '1834–1859',
    description: 'Метрична книга вінчань парафії Кам’янка Волоська.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1G9x4sOoZHAR0JN_kufaJXn7ab0REeMuO',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Липник — Метрики (1784–1846, 1875–1888, 1889–1928)',
    subtitle: 'AP Przemyśl 56/142/0/-/7620 та AGAD 298',
    years: '1784–1928',
    description: 'Ранні метрики Кам’янки Липник (1784–1846). Книги за 1875–1888 та 1889–1928 також доступні в головній теці ГКЦ.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1IzFh9FlRk8njhPxHvQg6qgatVwwIcSVe',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Кам’янка Лісова — Метрики (1786–1846, шлюби 1843–1874, 1875–1938)',
    subtitle: 'AP Przemyśl 7615–7616, AGAD 298/326–327 та пізніші',
    years: '1786–1938',
    description: 'Скани метрик Кам’янки Лісової за 1898–1938 рр. (інші періоди — у спільній теці ГКЦ).',
    content: '',
    url: 'https://drive.google.com/drive/folders/1MOOi2jdu4D2OVxcqPCT05aQln0EzeLVY',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Старе Село (Kamionka Stara) — Метрики (1875–1933)',
    subtitle: 'AGAD, фонд 298',
    years: '1875–1933',
    description: 'Метричні книги Старого Села за 1896–1933 рр. (також 1875–1895 у головній теці ГКЦ).',
    content: '',
    url: 'https://drive.google.com/drive/folders/1oGeQdXLlQPYfDdRkihxWqGZBTnEpEMbc',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Нова Кам’янка (Kamionka Nowa) — Метрики (1884–1937)',
    subtitle: 'AGAD, фонд 298',
    years: '1884–1905, 1926–1937',
    description: 'Метричні книги парафії Нова Кам’янка.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1GT9yKO96_tTEdkql0E6ezQUZEHxD_eUI',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'metrics_gk',
    title: 'Голе Равське — Народження (1785–1906) та Смерті (1829–1861)',
    subtitle: 'ЦДІАЛ ф. 201, оп. 4а (1213, 1214, 1215, 1216, 6416, 6417)',
    years: '1785–1935',
    description: 'Перша книга народжень Голого Равського (1785–1804); усі наступні томи до 1935 р. зібрані в головній теці ГКЦ.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1nDpcaRnW5OWz88O-atp-uZvA8zAvo6eq',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  // Метричні книги (РКЦ)
  {
    category: 'metrics_rk',
    title: 'Римо-католицькі метрики Кам’янки Волоської та Рави-Руської',
    subtitle: 'Повна тека сканів РКЦ (1776–1910)',
    years: '1776–1910',
    description: 'Важливе джерело для змішаних шлюбів, родин латинського обряду та перевірки прогалин у греко-католицьких книгах.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1I8RCil0AwHNRO7ooeibmr2mIcx03c4rg',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 1
  },
  // FamilySearch
  {
    category: 'familysearch',
    title: 'FamilySearch — Каталог ЦДІАЛ (Фонд 201, опис 4а — проєкт M9CY-6M3)',
    subtitle: 'Онлайн-скани греко-католицьких метрик Львова',
    years: '1784–1910+',
    description: 'На FamilySearch оцифровані справи ф. 201 оп. 4а (зокрема 2359–2373 по Кам’янці Волоській). Для перегляду потрібна безкоштовна реєстрація на familysearch.org.',
    content: 'Як шукати метрики Кам’янки Волоської на FamilySearch:\n\n1. Створіть безкоштовний обліковий запис на familysearch.org.\n2. Перейдіть у «Пошук» → «Зображення» (Images) або «Каталог» (Catalog).\n3. У полі ключових слів введіть шифр справи (наприклад, 201-4а-2359 або 201-4а-2367) або шукайте за назвою населеного пункту «Kamionka Wołoska».\n4. Більшість справ ЦДІАЛ (ф. 201, оп. 4а) входять до проєкту M9CY-6M3, а книги РАГС 1940–1945 рр. у ДАЛО — до фонду Р-3321.',
    url: 'https://www.familysearch.org/search/catalog',
    source_type: 'familysearch',
    is_featured: 1,
    is_pinned: 1
  },
  {
    category: 'familysearch',
    title: 'FamilySearch — Пошук зображень (історичні скани ДАЛО та ЦДІАЛ)',
    subtitle: 'Прямий вхід у базу неоіндексованих сканів',
    years: 'XVIII–XX ст.',
    description: 'Розділ «Images» на FamilySearch для пошуку за номером фонду, опису та справи (зокрема ДАЛО ф. Р-3321 — актові книги 1940–1945 рр.).',
    content: '',
    url: 'https://www.familysearch.org/records/images',
    source_type: 'familysearch',
    is_featured: 0,
    is_pinned: 0
  },
  // Інші архівні джерела
  {
    category: 'archives',
    title: 'Дозволи поміщиків на одруження підданих Кам’янки Волоської',
    subtitle: 'Архівні документи першої половини XIX ст.',
    years: '1808–1843',
    description: 'Унікальні дозвільні відомості на шлюб із зазначенням родинних зв’язків, присілків та статусу наречених.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1u4euHzGUc2un7Xxfl6bc4sAzrLy9pFfG',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'archives',
    title: 'Книги державної реєстрації ДАЛО (РАЦС)',
    subtitle: 'Державний архів Львівської області',
    years: 'XX ст.',
    description: 'Скани книг державної реєстрації актів цивільного стану XX століття.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1EI8_FT4AsTkMxmvJuFY2V-lkXEAyrgoo',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'archives',
    title: 'Листи обліку біженців із повіту Рава-Руська (Архів ЗУНР)',
    subtitle: 'Перша світова війна та період ЗУНР',
    years: '1914–1919',
    description: 'Списки сімей-біженців із Рава-Руського повіту, зокрема мешканців Кам’янки Волоської.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1Bl9Xk0gZlJh3GB6X0Yv6ktuMNaVGOrrs',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'archives',
    title: 'Учасники Пирятинського бою',
    subtitle: 'Історичні матеріали та списки',
    years: '1944',
    description: 'Матеріали про уродженців краю — учасників Пирятинського бою.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1lZ6KT5fzSq887WTAg_gLN12VTRafxXIN',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'archives',
    title: 'Фото палацу Яна Потоцького в Кам’янці Волоській',
    subtitle: 'Історичні світлини міжвоєнного періоду',
    years: '1918–1939',
    description: 'Архівні фотографії маєтку та палацу Потоцьких у Кам’янці Волоській.',
    content: '',
    url: 'https://drive.google.com/drive/folders/117IFUO2m7d4atDb-s6hzlBfhyd1xzXKp',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'archives',
    title: 'Теки Антонія Шнайдера (Краків і Львів) та опис фондів ЦДІАЛ',
    subtitle: 'Зібрання краєзнавчих нотаток XIX ст.',
    years: 'XVII–XIX ст.',
    description: 'Матеріали з тек Антонія Шнайдера про Кам’янку Волоську та її присілки.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1vd3DQszj8qoV0EdKC_yOWuy0x4iQYWXF',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'archives',
    title: 'Фонди ЦДІАЛ по Кам’янці Волоській (маєтки, піддані)',
    subtitle: 'Архівний путівник (DOCX)',
    years: 'ЦДІАЛ',
    description: 'Перелік фондів і справ Центрального державного історичного архіву України у Львові щодо маєтків і підданих села.',
    content: '',
    url: 'https://drive.google.com/file/d/1_KlkXZVWo_9aOSwSrdxDXhXjhiAkt5Jm/view',
    source_type: 'drive',
    is_featured: 0,
    is_pinned: 0
  },
  // Фотоархіви цвинтарів
  {
    category: 'cemeteries',
    title: 'Фотоархів цвинтаря с. Старе Село',
    subtitle: 'Google Диск — повна тека фотографій пам’ятників',
    years: 'XIX–XXI ст.',
    description: 'Оригінальні фотографії надгробків старого й нового цвинтарів Старого Села.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1MWQUGn43N08_iuku6yF2XXeCuqN5G29p',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'cemeteries',
    title: 'Фотоархів цвинтаря с. Кам’янка Нова',
    subtitle: 'Google Диск — фотографії пам’ятників',
    years: 'XIX–XXI ст.',
    description: 'Оцифровані фотографії поховань на цвинтарі с. Кам’янка Нова.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1t-1rG8i0KweUmBgm8oZAwyhPC5RiVNAE',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'cemeteries',
    title: 'Фотоархів цвинтаря с. Липник',
    subtitle: 'Google Диск — фотографії пам’ятників',
    years: 'XIX–XXI ст.',
    description: 'Фотографії надгробків та написів на цвинтарі с. Липник.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1g-gPk9YUUMKG0Ce_JAS0cHoHMJmS4kHv',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'cemeteries',
    title: 'Фотоархів цвинтаря с. Голе',
    subtitle: 'Google Диск — фотографії пам’ятників',
    years: 'XIX–XXI ст.',
    description: 'Фотографії поховань на цвинтарі с. Голе.',
    content: '',
    url: 'https://drive.google.com/drive/folders/1ijp8j5Fs_vsCK8DUOSXO2aJkDy12BW8N',
    source_type: 'folder',
    is_featured: 0,
    is_pinned: 0
  },
  // Корисні ресурси
  {
    category: 'links',
    title: 'Facebook-спільнота дослідників Кам’янки Волоської',
    subtitle: 'Обговорення, пошук родичів та допомога з читанням записів',
    years: 'Спільнота',
    description: 'Жива спільнота нащадків і краєзнавців, де можна поділитися знахідками, запитати про родину або попросити допомоги з перекладом метрик.',
    content: '',
    url: 'https://www.facebook.com/groups/448332028280505',
    source_type: 'external',
    is_featured: 0,
    is_pinned: 1
  },
  {
    category: 'links',
    title: 'AGAD (Варшава) — онлайн-архів греко-католицьких метрик (ф. 298)',
    subtitle: 'Головний архів давніх актів у Варшаві',
    years: '1784–1939',
    description: 'Офіційний онлайн-каталог оцифрованих метричних книг Галичини фонду 298 (вільний доступ без реєстрації).',
    content: '',
    url: 'https://agadd2.home.net.pl/metrykalia/298/indeks_eng.htm',
    source_type: 'external',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'links',
    title: 'Szukaj w Archiwach — польські державні архіви онлайн',
    subtitle: 'Перемишль (ф. 56/142), Краків (кадастри) та ін.',
    years: 'XVII–XX ст.',
    description: 'Державний портал архівів Польщі, де розміщені ранні метрики з Перемишля та кадастрові карти з Кракова.',
    content: '',
    url: 'https://www.szukajwarchiwach.gov.pl/',
    source_type: 'external',
    is_featured: 0,
    is_pinned: 0
  },
  {
    category: 'links',
    title: 'Geneteka (PTG) — загальнопольський індекс метрик',
    subtitle: 'Пошук по сусідніх парафіях Галичини',
    years: 'XVIII–XX ст.',
    description: 'Зручний пошук індексованих записів народжень, шлюбів і смертей по сусідніх селах і повітах.',
    content: '',
    url: 'https://geneteka.genealodzy.pl/',
    source_type: 'external',
    is_featured: 0,
    is_pinned: 0
  }
];

let _libSchemaMigrated = false;
async function ensureLibraryTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS library_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL DEFAULT 'links',
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    years TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    title_en TEXT NOT NULL DEFAULT '',
    subtitle_en TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    content_en TEXT NOT NULL DEFAULT '',
    title_pl TEXT NOT NULL DEFAULT '',
    subtitle_pl TEXT NOT NULL DEFAULT '',
    description_pl TEXT NOT NULL DEFAULT '',
    content_pl TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL DEFAULT 'drive',
    is_featured INTEGER NOT NULL DEFAULT 1,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`).run();
  if (!_libSchemaMigrated) {
    const trCols = ['title_en', 'subtitle_en', 'description_en', 'content_en', 'title_pl', 'subtitle_pl', 'description_pl', 'content_pl'];
    for (const col of trCols) {
      try {
        await db.prepare(`ALTER TABLE library_items ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`).run();
      } catch (_) {}
    }
    _libSchemaMigrated = true;
  }
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_lib_cat ON library_items(category, is_pinned DESC, created_at DESC)`).run();
  await db.prepare(`CREATE INDEX IF NOT EXISTS idx_lib_feat ON library_items(is_featured, created_at DESC)`).run();

  const cntRow = await db.prepare('SELECT COUNT(*) AS c FROM library_items').first();
  if (!cntRow || cntRow.c === 0) {
    const stmt = db.prepare(`INSERT INTO library_items
      (category, title, subtitle, years, description, content, url, source_type, is_featured, is_pinned)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const batch = LIBRARY_SEED.map(it =>
      stmt.bind(it.category, it.title, it.subtitle || '', it.years || '', it.description || '', it.content || '', it.url || '', it.source_type || 'drive', it.is_featured ? 1 : 0, it.is_pinned ? 1 : 0)
    );
    await db.batch(batch);
  }
}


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
  // Fast deterministic translation for auto-generated birth-link notes in deaths table
  if (!txt.includes('Інформація про запис про народження:') && !txt.includes('Код запису в базі:')) return null;
  let out = txt;
  if (lang === 'en') {
    out = out
      .replace(/Інформація про запис про народження:\s*/g, 'Birth record info: ')
      .replace(/Код запису в базі:\s*/g, 'Record ID: ')
      .replace(/Посилання на скан:\s*/g, ' | Scan link: ')
      .replace(/Метрична книга:\s*/g, ' | Metric book: ')
      .replace(/Скан:\s*/g, ' | Scan p. ')
      .replace(/Батько:\s*/g, ' | Father: ')
      .replace(/Мати:\s*/g, ' | Mother: ')
      .replace(/\(дівоче:\s*/g, '(née ');
  } else {
    out = out
      .replace(/Інформація про запис про народження:\s*/g, 'Informacja o akcie urodzenia: ')
      .replace(/Код запису в базі:\s*/g, 'Kod wpisu w bazie: ')
      .replace(/Посилання на скан:\s*/g, ' | Link do skanu: ')
      .replace(/Метрична книга:\s*/g, ' | Księga metrykalna: ')
      .replace(/Скан:\s*/g, ' | Skan str. ')
      .replace(/Батько:\s*/g, ' | Ojciec: ')
      .replace(/Мати:\s*/g, ' | Matka: ')
      .replace(/\(дівоче:\s*/g, '(z domu ');
  }
  return out;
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
  for (const it of items) {
    if (byHash.has(it.hash)) {
      translations[it.text] = byHash.get(it.hash);
    } else {
      missing.push(it);
    }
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
  const type = String(entryType || 'birth').trim();
  const id = String(entryId || '').trim();
  let birth = null;
  let marriages = [];
  let deaths = [];
  let graves = [];
  let siblings = [];
  let children = [];

  if (type === 'birth') {
    birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(id).first();
    if (!birth) return null;
    const mIds = splitIds(birth.marriage_ids);
    const dIds = splitIds(birth.death_ids);
    const gIds = splitIds(birth.grave_ids);
    [marriages, deaths, graves] = await Promise.all([
      mIds.length ? db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')})`).bind(...mIds).all().then(r => r.results || []) : Promise.resolve([]),
      dIds.length ? db.prepare(`SELECT * FROM deaths WHERE id IN (${dIds.map(() => '?').join(',')})`).bind(...dIds).all().then(r => r.results || []) : Promise.resolve([]),
      gIds.length ? db.prepare(`SELECT * FROM graves WHERE id IN (${gIds.map(() => '?').join(',')})`).bind(...gIds).all().then(r => r.results || []) : Promise.resolve([])
    ]);
  } else if (type === 'marriage') {
    const m = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(id).first();
    if (!m) return null;
    marriages = [m];
    const bId = role === 'bride' ? m.bride_birth_id : m.groom_birth_id;
    if (bId) {
      birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bId).first();
    }
    const dId = role === 'bride' ? m.bride_death_id : m.groom_death_id;
    if (dId) {
      const d = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(dId).first();
      if (d) deaths = [d];
    }
    const gId = role === 'bride' ? m.bride_grave_id : m.groom_grave_id;
    if (gId) {
      const g = await db.prepare('SELECT * FROM graves WHERE id = ? OR row_id = ? LIMIT 1').bind(gId, gId).first();
      if (g) graves = [g];
    }
  } else if (type === 'death') {
    const d = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(id).first();
    if (!d) return null;
    deaths = [d];
    const bIds = splitIds(d.birth_ids);
    if (bIds.length) birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
    const mIds = splitIds(d.marriage_ids);
    if (mIds.length) marriages = await db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')})`).bind(...mIds).all().then(r => r.results || []);
    const gIds = splitIds(d.grave_ids);
    if (gIds.length) graves = await db.prepare(`SELECT * FROM graves WHERE id IN (${gIds.map(() => '?').join(',')})`).bind(...gIds).all().then(r => r.results || []);
  } else if (type === 'grave') {
    const g = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(id, id).first();
    if (!g) return null;
    graves = [g];
    const bIds = splitIds(g.birth_ids);
    if (bIds.length) birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
    const dIds = splitIds(g.death_ids);
    if (dIds.length) deaths = await db.prepare(`SELECT * FROM deaths WHERE id IN (${dIds.map(() => '?').join(',')})`).bind(...dIds).all().then(r => r.results || []);
  }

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
    const isGroom = String(m0.groom_birth_id) === String(birth.id) || role === 'groom';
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

  const m0 = marriages[0];
  const d0 = deaths[0];
  const g0 = graves[0];
  const isBride = role === 'bride';
  const primaryName = birth?.name || (m0 ? (isBride ? m0.bride_name : m0.groom_name) : '') || d0?.name || g0?.name || '';
  const primarySurname = birth?.surname || (m0 ? (isBride ? m0.bride_surname : m0.groom_surname) : '') || d0?.surname || g0?.surname || '';
  const primaryVillage = birth?.village || (m0 ? (isBride ? m0.bride_village : m0.groom_village) : '') || d0?.village || g0?.cemetery || '';
  const primaryHouse = birth?.house || (m0 ? (isBride ? m0.bride_house : m0.groom_house) : '') || d0?.house || '';
  const primaryYear = birth?.year || m0?.year || d0?.year || null;

  return {
    entryType: type,
    entryId: id,
    role,
    primary: { name: primaryName, surname: primarySurname, village: primaryVillage, house: primaryHouse, year: primaryYear },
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


// ============================================================================
// ТЕМИ РОДІВ У FACEBOOK-ГРУПІ (автоматичний показ у Картці особи, без Бібліотеки)
// ============================================================================
let _fbTopicsSchemaReady = false;
async function ensureCoverageNotesTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS coverage_notes (
    village TEXT NOT NULL,
    decade INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'all',
    status TEXT NOT NULL DEFAULT 'auto',
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (village, decade, kind)
  )`).run();
}

async function ensureHouseLinksTable(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS house_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      old_village TEXT NOT NULL,
      old_house TEXT NOT NULL,
      new_village TEXT NOT NULL,
      new_house TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_house_links_pair ON house_links(old_village, old_house, new_village, new_house)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_house_links_old ON house_links(old_village, old_house)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_house_links_new ON house_links(new_village, new_house)`)
  ]);
}

function splitCsvIds(str) {
  return String(str || '').split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
}

function isKamiankaMainVillage(v) {
  const s = String(v || '').toLowerCase().replace(/['’`ʼ]/g, "'").trim();
  return s === "кам'янка волоська" || s === "кам'янка-волоська" || s === "kamianka voloska";
}


// ~1850–1855 Kamianka Voloska house-number continuity map (335 verified D1 family anchors)
const HOUSE_1850_DATA = {"Старе Село":{"minOld":7,"maxOld":165,"minNew":13,"maxNew":205,"medOff":-12,"anchors":[[7,13],[8,15],[11,20],[17,24],[18,25],[19,28],[20,27],[22,29],[29,32],[37,36],[38,79],[41,37],[52,83],[53,47],[55,52],[56,53],[58,55],[59,64],[60,59],[61,71],[63,60],[64,61],[66,62],[69,80],[70,72],[72,87],[74,74],[76,89],[77,123],[87,97],[89,105],[97,112],[98,113],[100,122],[101,117],[103,118],[104,120],[108,95],[113,126],[117,129],[121,161],[123,123],[127,154],[128,151],[130,130],[138,172],[140,172],[141,179],[144,181],[146,160],[152,185],[153,188],[156,194],[157,192],[162,200],[165,205]]},"Липник":{"minOld":179,"maxOld":268,"minNew":5,"maxNew":125,"medOff":156,"anchors":[[179,11],[183,10],[184,11],[188,5],[190,13],[191,18],[193,26],[200,42],[202,25],[203,45],[204,36],[206,20],[207,40],[208,20],[209,46],[211,47],[214,72],[215,53],[216,56],[217,71],[218,64],[219,63],[220,65],[221,62],[224,70],[225,69],[226,72],[227,75],[231,82],[235,74],[238,89],[241,94],[243,97],[247,94],[248,101],[249,99],[253,108],[254,112],[256,119],[260,117],[261,109],[264,123],[265,121],[267,125],[268,103]]},"Голе":{"minOld":269,"maxOld":318,"minNew":2,"maxNew":50,"medOff":268,"anchors":[[269,18],[272,2],[276,7],[278,10],[281,9],[286,21],[287,20],[295,27],[297,29],[298,31],[304,39],[305,37],[312,48],[314,45],[315,50],[318,43]]},"Крушина":{"minOld":312,"maxOld":363,"minNew":43,"maxNew":101,"medOff":270,"anchors":[[312,54],[314,45],[318,43],[323,54],[324,54],[326,54],[328,71],[335,81],[336,91],[338,94],[339,101],[340,92],[342,100],[345,62],[346,62],[351,64],[354,74],[358,78],[360,70],[362,79],[363,81]]},"Буди":{"minOld":390,"maxOld":454,"minNew":4,"maxNew":83,"medOff":382,"anchors":[[390,4],[394,5],[396,11],[399,14],[407,25],[409,27],[411,46],[414,12],[416,34],[417,33],[426,50],[429,45],[431,48],[432,50],[437,53],[438,54],[439,60],[442,64],[445,66],[447,69],[448,75],[451,77],[452,83],[454,81]]},"Криве":{"minOld":461,"maxOld":524,"minNew":1,"maxNew":68,"medOff":453,"anchors":[[461,16],[463,15],[466,11],[471,1],[477,29],[481,24],[486,32],[487,34],[488,35],[489,32],[490,38],[497,40],[500,39],[506,50],[508,55],[511,58],[513,68],[514,63],[515,68],[516,61],[518,62],[520,67],[524,59]]},"Милява":{"minOld":526,"maxOld":548,"minNew":3,"maxNew":35,"medOff":519,"anchors":[[526,35],[527,17],[535,30],[537,25],[538,20],[539,19],[540,22],[542,16],[544,3],[545,12],[548,5]]},"Пирятин":{"minOld":553,"maxOld":608,"minNew":41,"maxNew":104,"medOff":506,"anchors":[[553,56],[559,62],[562,54],[563,48],[564,47],[565,46],[567,41],[569,42],[570,67],[571,51],[572,68],[573,69],[576,75],[577,79],[578,76],[579,86],[580,80],[584,65],[586,60],[590,93],[594,104],[595,101],[597,98],[598,73],[603,94],[606,81],[608,90]]},"Бишків":{"minOld":611,"maxOld":717,"minNew":1,"maxNew":140,"medOff":589,"anchors":[[611,1],[615,4],[619,10],[621,64],[622,14],[623,13],[631,39],[634,23],[635,25],[637,26],[639,29],[641,31],[643,40],[644,64],[645,38],[646,42],[648,38],[649,45],[654,51],[660,62],[661,62],[662,66],[663,74],[664,72],[665,70],[666,74],[667,75],[671,94],[672,81],[674,86],[675,88],[678,91],[679,85],[681,95],[682,87],[685,98],[686,98],[687,96],[689,101],[690,104],[693,108],[696,108],[699,114],[700,119],[701,122],[702,118],[703,115],[704,120],[705,134],[709,126],[710,121],[712,127],[714,137],[716,140],[717,103]]},"Боброїди":{"minOld":733,"maxOld":835,"minNew":36,"maxNew":136,"medOff":699,"anchors":[[733,51],[734,64],[736,65],[738,59],[739,63],[743,54],[744,54],[745,48],[749,68],[751,45],[754,81],[757,85],[759,43],[760,85],[762,91],[764,88],[765,91],[766,87],[768,39],[769,41],[770,36],[778,54],[796,101],[797,98],[800,96],[801,94],[806,101],[811,112],[814,115],[816,119],[819,136],[820,113],[821,121],[826,131],[827,128],[828,133],[829,132],[830,135],[835,111]]},"Помлинів":{"minOld":913,"maxOld":947,"minNew":3,"maxNew":48,"medOff":898,"anchors":[[913,13],[916,37],[918,32],[919,30],[921,33],[922,28],[923,25],[924,24],[925,22],[927,24],[932,14],[933,7],[934,3],[935,4],[937,6],[942,26],[944,26],[947,48]]},"Пільце":{"minOld":367,"maxOld":379,"minNew":106,"maxNew":132,"medOff":259,"anchors":[[367,118],[368,106],[370,107],[371,116],[372,122],[375,132],[378,108],[379,111]]},"Березина":{"minOld":845,"maxOld":863,"minNew":131,"maxNew":161,"medOff":711,"anchors":[[845,131],[846,135],[847,136],[857,154],[859,158],[860,149],[861,151],[862,150],[863,153]]},"Мощана":{"minOld":867,"maxOld":887,"minNew":70,"maxNew":95,"medOff":784,"anchors":[[867,81],[868,87],[870,86],[881,74],[887,70]]}};

function parseHouseNum1850(h) {
  const m = String(h || '').trim().match(/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return (Number.isFinite(n) && n >= 1 && n <= 1500) ? n : null;
}

function parseYear1850(y) {
  if (typeof y === 'number' && y >= 1700 && y <= 2030) return y;
  const m = String(y || '').match(/(1[7-9]\d{2}|20[0-2]\d)/);
  return m ? parseInt(m[1], 10) : 0;
}

function normVillage1850(v) {
  const s = String(v || '').toLowerCase()
    .replace(/[’'`"«».,\-]/g, ' ')
    .replace(/ї/g, 'і').replace(/є/g, 'е').replace(/ґ/g, 'г').replace(/ё/g, 'е').replace(/ы/g, 'и')
    .replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (/кам.?янк.*волос|kamionk.*wo[łl]os|kamiank.*volos|^кв$/.test(s)) return '__KV__';
  const map = [
    ['Старе Село', /старе\s*сел|stare\s*sio[łl]|stare\s*selo/],
    ['Липник', /липник|ліпник|lipnik|lypnyk/],
    ['Голе', /^голе|голе\s|ho[łl]e|hole/],
    ['Крушина', /крушин|kruszyn|krushyn/],
    ['Буди', /буди|буда|budy/],
    ['Криве', /криве|krzywe|kryve/],
    ['Милява', /миляв|milaw|myliav/],
    ['Пирятин', /пирятин|пірятин|piratyn|pyriatyn/],
    ['Бишків', /бишк|бишков|byszk|byshk/],
    ['Боброїди', /боброід|боброед|боброид|bobroid/],
    ['Помлинів', /помлин|помлинов|pom[łl]yn|pomlyn/],
    ['Пільце', /пільц|пильц|pilce|pilce/],
    ['Березина', /березин|berezyn|brzezin/],
    ['Мощана', /мощан|moszczan|moshchan/]
  ];
  for (const [canon, rx] of map) {
    if (rx.test(s)) return canon;
  }
  return null;
}

// Married-surname & gender-form helpers for women (v25.66.0)
const FEMALE_FIRST_NAMES_SET = new Set([
  'олена','марія','анна','ганна','катерина','параскевія','параска','тетяна','єва','євдокія',
  'пелагія','анастасія','настя','юстина','юлія','софія','ксенія','оксана','варвара','ірина',
  'ольга','наталія','розалія','агафія','текля','агапія','меланія','єфросинія','аполонія',
  'уляна','зофія','францішка','антоніна','павлина','вікторія','кароліна','магдалина',
  'стефанія','ядвіга','гелена','домініка','броніслава','йосифа','христина','марта','зіновія',
  'февронія','агрипина','лукія','людмила','надія','віра','любов','єлизавета','маланка',
  'палагна','ярина','докія','фенна','аксинія','теодозія','теодора','йоанна','людвіка','емілія',
  'клара','цецилія','анеля','саломея','береніка','маріанна','марися','ганя','кася','зося'
]);

function isFemalePerson(gender, name) {
  const g = String(gender || '').trim().toUpperCase();
  if (g === 'F' || g === 'Ж') return true;
  if (g === 'M' || g === 'Ч') return false;
  const first = String(name || '').trim().toLowerCase().split(/[\s,/()]+/)[0] || '';
  return FEMALE_FIRST_NAMES_SET.has(first);
}

function expandSurnameGenderForms(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length < 2) return [];
  const out = [s];
  const low = s.toLowerCase();
  const add = (v) => {
    if (v && v.length >= 2 && !out.some(x => x.toLowerCase() === v.toLowerCase())) out.push(v);
  };
  const cap = (v) => v ? (v.charAt(0).toUpperCase() + v.slice(1)) : '';
  if (s.length >= 5 && /(ський|цький|зький)$/i.test(low)) {
    add(s.slice(0, -2) + 'а');
  } else if (s.length >= 5 && /(ська|цька|зька)$/i.test(low)) {
    add(s.slice(0, -1) + 'ий');
  } else if (s.length >= 5 && /(ний|рий|вий|лий|тий)$/i.test(low)) {
    add(s.slice(0, -2) + 'а');
  } else if (s.length >= 5 && /(на)$/i.test(low) && !/(ина|іна|їна|ова|єва)$/i.test(low)) {
    add(s.slice(0, -1) + 'ий');
  } else if (s.length >= 4 && /(ов|єв|ін|їн)$/i.test(low)) {
    add(s + 'а');
  } else if (s.length >= 5 && /(ова|єва|іна|їна)$/i.test(low)) {
    add(s.slice(0, -1));
  }
  const snapshot = [...out];
  for (const v of snapshot) {
    const tc = cap(v.toLowerCase());
    if (tc && !out.includes(tc)) out.push(tc);
  }
  return out;
}

function extractSpouseSurnameFromText(raw) {
  if (!raw) return '';
  let s = String(raw).trim();
  const parenM = s.match(/^\s*[\d.~\-\/\s]+\(([^)]+)\)/);
  if (parenM) s = parenM[1].trim();
  s = s.replace(/\([^)]*\)/g, ' ').replace(/[;,]/g, ' ').trim();
  const stop = new Set(['шлюб','р','рр','року','чоловік','дружина','подружжя','м','с','буд','marriage','spouse','husband','wife','ślub','mąż','żona','та','і','з','у','в']);
  const tokens = s.split(/\s+/).map(t => t.replace(/^[^а-яіїєґa-z'-]+|[^а-яіїєґa-z'-]+$/gi, '')).filter(t => {
    if (t.length < 2) return false;
    if (/^\d+$/.test(t)) return false;
    if (stop.has(t.toLowerCase())) return false;
    return /^[а-яіїєґa-z'-]+$/i.test(t);
  });
  if (tokens.length < 2) return '';
  return tokens[tokens.length - 1];
}

function estimateHouse1850Equivalent(village, house, year) {
  const num = parseHouseNum1850(house);
  if (!num) return null;
  const nv = normVillage1850(village);
  if (!nv) return null;
  const yr = parseYear1850(year);

  if (nv === '__KV__') {
    if (yr && yr > 1858) return null;
    let bestHamlet = null;
    let bestScore = 1e9;
    for (const [hName, info] of Object.entries(HOUSE_1850_DATA)) {
      if (num >= info.minOld - 5 && num <= info.maxOld + 5) {
        const inside = (num >= info.minOld && num <= info.maxOld) ? 0 : 100;
        const mid = (info.minOld + info.maxOld) / 2;
        const dist = inside + Math.abs(num - mid) * 0.01;
        if (dist < bestScore) { bestScore = dist; bestHamlet = hName; }
      }
    }
    if (!bestHamlet) return null;
    const info = HOUSE_1850_DATA[bestHamlet];
    const anchors = info.anchors;
    let est = null, exact = false, low = null, high = null;
    for (let i = 0; i < anchors.length; i++) {
      if (anchors[i][0] === num) {
        est = anchors[i][1]; exact = true; low = est; high = est; break;
      }
      if (i > 0 && anchors[i - 1][0] < num && num < anchors[i][0]) {
        const [o1, n1] = anchors[i - 1];
        const [o2, n2] = anchors[i];
        est = Math.max(1, Math.round(n1 + (num - o1) * (n2 - n1) / (o2 - o1)));
        const delta = Math.min(2, Math.max(1, Math.round((o2 - o1) / 10)));
        low = Math.max(1, est - delta);
        high = est + delta;
        break;
      }
    }
    if (est === null) {
      est = Math.max(1, Math.round(num - info.medOff));
      low = Math.max(1, est - 2);
      high = est + 2;
    }
    return { direction: 'to_post1850', fromVillage: "Кам'янка Волоська", fromHouse: num, targetVillage: bestHamlet, estHouse: est, low, high, exact };
  }

  const info = HOUSE_1850_DATA[nv];
  if (!info) return null;
  if (yr && yr < 1848) return null;
  if (num < info.minNew - 5 || num > info.maxNew + 5) return null;
  const byNew = [...info.anchors].sort((a, b) => a[1] - b[1]);
  let est = null, exact = false, low = null, high = null;
  for (let i = 0; i < byNew.length; i++) {
    if (byNew[i][1] === num) {
      est = byNew[i][0]; exact = true; low = est; high = est; break;
    }
    if (i > 0 && byNew[i - 1][1] < num && num < byNew[i][1]) {
      const [o1, n1] = byNew[i - 1];
      const [o2, n2] = byNew[i];
      est = Math.max(1, Math.round(o1 + (num - n1) * (o2 - o1) / (n2 - n1)));
      const delta = Math.min(2, Math.max(1, Math.round((n2 - n1) / 10)));
      low = Math.max(1, est - delta);
      high = est + delta;
      break;
    }
  }
  if (est === null) {
    est = Math.max(1, Math.round(num + info.medOff));
    low = Math.max(1, est - 2);
    high = est + 2;
  }
  return { direction: 'to_pre1850', fromVillage: nv, fromHouse: num, targetVillage: "Кам'янка Волоська", estHouse: est, low, high, exact };
}

function evaluateHouseContinuity(vA, hA, yA, vB, hB, yB) {
  const nvA = normVillage1850(vA);
  const nvB = normVillage1850(vB);
  if (!nvA || !nvB || nvA === nvB) return null;
  let kvH, kvY, hamV, hamH, hamY;
  if (nvA === '__KV__' && HOUSE_1850_DATA[nvB]) {
    kvH = parseHouseNum1850(hA); kvY = parseYear1850(yA);
    hamV = nvB; hamH = parseHouseNum1850(hB); hamY = parseYear1850(yB);
  } else if (nvB === '__KV__' && HOUSE_1850_DATA[nvA]) {
    kvH = parseHouseNum1850(hB); kvY = parseYear1850(yB);
    hamV = nvA; hamH = parseHouseNum1850(hA); hamY = parseYear1850(yA);
  } else {
    return null;
  }
  if (kvY && kvY > 1860) return null;
  if (hamY && hamY < 1845) return null;
  if (!kvH || !hamH) {
    return {
      match: true, level: 'parish_split_no_house', kvHouse: kvH, hamlet: hamV, hamletHouse: hamH,
      summaryUa: `Історичний поділ парафії (~1850): єдина Кам'янка Волоська → присілок ${hamV}`
    };
  }
  const est = estimateHouse1850Equivalent("Кам'янка Волоська", kvH, kvY || 1840);
  if (!est) return null;
  if (est.targetVillage === hamV) {
    const diff = Math.abs(est.estHouse - hamH);
    if (diff <= 2) {
      return {
        match: true, level: 'exact_or_adjacent', diff, kvHouse: kvH, hamlet: hamV, hamletHouse: hamH, expectedHamletHouse: est.estHouse,
        summaryUa: `Спадковість будинку (~1850): Кам'янка Волоська №${kvH} ≈ ${hamV} №${hamH} (орієнтовно №${est.estHouse}${diff ? ', ±' + diff : ', точний якір'})`
      };
    }
    if (diff <= 12) {
      return {
        match: true, level: 'same_hamlet', diff, kvHouse: kvH, hamlet: hamV, hamletHouse: hamH, expectedHamletHouse: est.estHouse,
        summaryUa: `Той самий присілок (~1850): Кам'янка Волоська №${kvH} → ${hamV} (орієнтовно №${est.estHouse}, фактично №${hamH}, різниця ${diff})`
      };
    }
    return {
      match: false, level: 'same_hamlet_far', diff, kvHouse: kvH, hamlet: hamV, hamletHouse: hamH, expectedHamletHouse: est.estHouse,
      summaryUa: `Той самий присілок ${hamV} (~1850), але інша частина: КВ №${kvH} → орієнтовно №${est.estHouse} vs факт №${hamH}`
    };
  }
  return {
    match: false, level: 'different_hamlet', kvHouse: kvH, hamlet: hamV, hamletHouse: hamH,
    expectedHamlet: est.targetVillage, expectedHamletHouse: est.estHouse,
    summaryUa: `Інший присілок (~1850): Кам'янка Волоська №${kvH} відповідає присілку ${est.targetVillage} (орієнтовно №${est.estHouse}), а не ${hamV} №${hamH}`
  };
}

async function computeHouseContinuity(db, village, house, births, marriages, deaths) {
  await ensureHouseLinksTable(db);
  const candMap = new Map();
  const addCand = (targetVillage, targetHouse, weight, reason, direction) => {
    const tv = String(targetVillage || '').trim();
    const th = String(targetHouse || '').trim();
    if (!tv || !th) return;
    if (tv === village && th === house) return;
    const key = `${direction}|${tv}|${th}`;
    if (!candMap.has(key)) {
      candMap.set(key, {
        village: tv,
        house: th,
        direction, // 'forward' (до 1850 -> після 1850) або 'backward' (після 1850 -> до 1850)
        score: 0,
        parentMatches: 0,
        lifeMatches: 0,
        reasons: []
      });
    }
    const c = candMap.get(key);
    c.score += weight;
    if (weight >= 5) c.parentMatches++;
    else c.lifeMatches++;
    if (reason && !c.reasons.includes(reason) && c.reasons.length < 4) {
      c.reasons.push(reason);
    }
  };

  // 1. Напрямок УПЕРЕД (до ~1850 єдина Кам'янка Волоська -> присілок після ~1850)
  const earlyBirths = births.filter(b => Number(b.year || 0) > 0 && Number(b.year) <= 1856);
  if (earlyBirths.length) {
    // 1a. Пошук за тією самою парою батьків (найсильніший доказ — батьки ті самі, а табличка на хаті змінилась)
    const parentPairs = [];
    const seenPairs = new Set();
    for (const b of earlyBirths) {
      if (!b.surname || !b.father_name || !b.mother_name) continue;
      const pk = `${b.surname}|${b.father_name}|${b.mother_name}`;
      if (seenPairs.has(pk)) continue;
      seenPairs.add(pk);
      parentPairs.push({ surname: b.surname, father_name: b.father_name, mother_name: b.mother_name, mother_maiden: b.mother_maiden || '' });
      if (parentPairs.length >= 12) break;
    }
    for (const pp of parentPairs) {
      const r = await db.prepare(
        `SELECT village, house, year, name FROM births
         WHERE surname = ? AND father_name = ? AND mother_name = ?
           AND year >= 1848 AND house != '' AND village != ''
           AND NOT (village = ? AND house = ?)
         LIMIT 25`
      ).bind(pp.surname, pp.father_name, pp.mother_name, village, house).all();
      for (const row of (r.results || [])) {
        const label = `Батьки ${pp.father_name} і ${pp.mother_name} ${pp.surname}${pp.mother_maiden ? ` (${pp.mother_maiden})` : ''} — дит. ${row.name || ''} (${row.year})`;
        addCand(row.village, row.house, 5, label, 'forward');
      }
    }

    // 1b. Пошук через пов'язані шлюби та смерті людей, народжених у цьому будинку до 1856 р.
    const marIds = new Set();
    const deathIds = new Set();
    for (const b of earlyBirths) {
      splitCsvIds(b.marriage_ids).forEach(id => marIds.add(id));
      splitCsvIds(b.death_ids).forEach(id => deathIds.add(id));
    }
    const marList = Array.from(marIds).slice(0, 40);
    if (marList.length) {
      const ph = marList.map(() => '?').join(',');
      const mr = await db.prepare(
        `SELECT id, year, groom_name, groom_surname, groom_village, groom_house, groom_birth_id,
                bride_name, bride_surname, bride_village, bride_house, bride_birth_id
         FROM marriages WHERE id IN (${ph}) AND year >= 1848`
      ).bind(...marList).all();
      const earlyBirthIdSet = new Set(earlyBirths.map(b => String(b.id)));
      for (const m of (mr.results || [])) {
        if (earlyBirthIdSet.has(String(m.groom_birth_id)) && m.groom_village && m.groom_house) {
          addCand(m.groom_village, m.groom_house, 2, `Шлюб ${m.groom_name} ${m.groom_surname} (${m.year})`, 'forward');
        }
        if (earlyBirthIdSet.has(String(m.bride_birth_id)) && m.bride_village && m.bride_house) {
          addCand(m.bride_village, m.bride_house, 2, `Шлюб ${m.bride_name} ${m.bride_surname} (${m.year})`, 'forward');
        }
      }
    }
    const deathList = Array.from(deathIds).slice(0, 40);
    if (deathList.length) {
      const ph = deathList.map(() => '?').join(',');
      const dr = await db.prepare(
        `SELECT id, year, name, surname, village, house FROM deaths WHERE id IN (${ph}) AND year >= 1848 AND house != ''`
      ).bind(...deathList).all();
      for (const d of (dr.results || [])) {
        addCand(d.village, d.house, 2, `Смерть ${d.name} ${d.surname} (${d.year})`, 'forward');
      }
    }
  }

  // 2. Напрямок НАЗАД (присілок після ~1850 -> єдина Кам'янка Волоська до ~1850)
  if (!isKamiankaMainVillage(village)) {
    const midBirths = births.filter(b => Number(b.year || 0) >= 1848 && Number(b.year) <= 1885);
    const parentPairs = [];
    const seenPairs = new Set();
    for (const b of midBirths) {
      if (!b.surname || !b.father_name || !b.mother_name) continue;
      const pk = `${b.surname}|${b.father_name}|${b.mother_name}`;
      if (seenPairs.has(pk)) continue;
      seenPairs.add(pk);
      parentPairs.push({ surname: b.surname, father_name: b.father_name, mother_name: b.mother_name, mother_maiden: b.mother_maiden || '' });
      if (parentPairs.length >= 12) break;
    }
    for (const pp of parentPairs) {
      const r = await db.prepare(
        `SELECT village, house, year, name FROM births
         WHERE surname = ? AND father_name = ? AND mother_name = ?
           AND year > 0 AND year <= 1856 AND house != '' AND village != ''
           AND NOT (village = ? AND house = ?)
         LIMIT 25`
      ).bind(pp.surname, pp.father_name, pp.mother_name, village, house).all();
      for (const row of (r.results || [])) {
        if (!isKamiankaMainVillage(row.village)) continue;
        const label = `Батьки ${pp.father_name} і ${pp.mother_name} ${pp.surname}${pp.mother_maiden ? ` (${pp.mother_maiden})` : ''} — дит. ${row.name || ''} (${row.year})`;
        addCand(row.village, row.house, 5, label, 'backward');
      }
    }

    // Пошук через birth_ids зі смертей і шлюбів у цьому присілку
    const earlySourceBirthIds = new Set();
    for (const d of deaths) splitCsvIds(d.birth_ids).forEach(id => earlySourceBirthIds.add(id));
    for (const m of marriages) {
      if (m.groom_village === village && m.groom_house === house && m.groom_birth_id) earlySourceBirthIds.add(String(m.groom_birth_id));
      if (m.bride_village === village && m.bride_house === house && m.bride_birth_id) earlySourceBirthIds.add(String(m.bride_birth_id));
    }
    const bIdList = Array.from(earlySourceBirthIds).slice(0, 50);
    if (bIdList.length) {
      const ph = bIdList.map(() => '?').join(',');
      const br = await db.prepare(
        `SELECT id, year, name, surname, village, house FROM births WHERE id IN (${ph}) AND year > 0 AND year <= 1856 AND house != ''`
      ).bind(...bIdList).all();
      for (const b of (br.results || [])) {
        if (!isKamiankaMainVillage(b.village)) continue;
        addCand(b.village, b.house, 2, `Народження ${b.name} ${b.surname} (${b.year})`, 'backward');
      }
    }
  }

  // 3. Накладаємо ручні підтвердження/відхилення з таблиці house_links
  const savedRes = await db.prepare(
    `SELECT * FROM house_links WHERE (old_village = ? AND old_house = ?) OR (new_village = ? AND new_house = ?)`
  ).bind(village, house, village, house).all();
  const savedRows = savedRes.results || [];
  const savedMap = new Map();
  for (const row of savedRows) {
    const isOldSide = (row.old_village === village && row.old_house === house);
    const tv = isOldSide ? row.new_village : row.old_village;
    const th = isOldSide ? row.new_house : row.old_house;
    const dir = isOldSide ? 'forward' : 'backward';
    savedMap.set(`${dir}|${tv}|${th}`, row);
    if (row.status === 'confirmed' && !candMap.has(`${dir}|${tv}|${th}`)) {
      candMap.set(`${dir}|${tv}|${th}`, {
        village: tv,
        house: th,
        direction: dir,
        score: 100,
        parentMatches: 0,
        lifeMatches: 0,
        reasons: row.note ? [row.note] : ['Підтверджено адміністратором']
      });
    }
  }

  const list = [];
  for (const [k, c] of candMap.entries()) {
    const saved = savedMap.get(k);
    const status = saved ? saved.status : 'auto';
    list.push({
      ...c,
      status,
      adminNote: saved?.note || '',
      confidence: status === 'confirmed'
        ? 'confirmed'
        : (c.parentMatches >= 2 || c.score >= 10 ? 'high' : (c.parentMatches >= 1 || c.score >= 5 ? 'medium' : 'low'))
    });
  }

  list.sort((a, b) => {
    if (a.status === 'confirmed' && b.status !== 'confirmed') return -1;
    if (b.status === 'confirmed' && a.status !== 'confirmed') return 1;
    if (a.status === 'rejected' && b.status !== 'rejected') return 1;
    if (b.status === 'rejected' && a.status !== 'rejected') return -1;
    return b.score - a.score;
  });

  return list.slice(0, 12);
}

let _memoriesMigrated = false;
async function ensureMemoriesTable(db) {
  if (_memoriesMigrated) return;
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS descendant_memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL DEFAULT 'person',
      target_id TEXT NOT NULL DEFAULT '',
      person_name TEXT DEFAULT '',
      surname TEXT DEFAULT '',
      village TEXT DEFAULT '',
      house TEXT DEFAULT '',
      photo_year TEXT DEFAULT '',
      story TEXT NOT NULL DEFAULT '',
      photo_data TEXT DEFAULT '',
      author_name TEXT NOT NULL DEFAULT '',
      author_contact TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT DEFAULT '',
      author_reply TEXT NOT NULL DEFAULT '',
      user_id INTEGER NOT NULL DEFAULT 0,
      reporter_token TEXT NOT NULL DEFAULT '',
      user_notified_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT DEFAULT ''
    )
  `).run();
  const memExtraCols = [
    "ALTER TABLE descendant_memories ADD COLUMN author_reply TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE descendant_memories ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE descendant_memories ADD COLUMN reporter_token TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE descendant_memories ADD COLUMN user_notified_at TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE descendant_memories ADD COLUMN profile_hash TEXT NOT NULL DEFAULT ''"
  ];
  for (const sql of memExtraCols) {
    try { await db.prepare(sql).run(); } catch (_) {}
  }
  _memoriesMigrated = true;
}

async function resolveMemoryProfileHash(db, m) {
  if (!m) return '';
  if (m.target_type === 'surname') {
    const s = String(m.surname || m.target_id || '').trim();
    return s ? `#/surname/${encodeURIComponent(s)}` : '';
  }
  const saved = String(m.profile_hash || '').trim();
  if (saved.startsWith('#/')) return saved;
  const tid = String(m.target_id || '').trim();
  if (!tid) return '';
  const wantSur = String(m.surname || '').trim().toLowerCase();
  const wantName = String(m.person_name || '').trim().toLowerCase();
  const scoreMatch = (sur, nam) => {
    let sc = 1;
    const s = String(sur || '').trim().toLowerCase();
    const n = String(nam || '').trim().toLowerCase();
    if (wantSur && s && (s === wantSur || wantName.includes(s))) sc += 4;
    if (wantName && n && wantName.includes(n)) sc += 3;
    return sc;
  };
  const candidates = [];
  const [bRow, mRow, dRow, gRow] = await Promise.all([
    db.prepare('SELECT id, surname, name FROM births WHERE id = ?').bind(tid).first().catch(() => null),
    db.prepare('SELECT id, groom_surname, groom_name, bride_surname, bride_name FROM marriages WHERE id = ?').bind(tid).first().catch(() => null),
    db.prepare('SELECT id, surname, name FROM deaths WHERE id = ?').bind(tid).first().catch(() => null),
    db.prepare('SELECT id, surname, name FROM graves WHERE id = ?').bind(tid).first().catch(() => null)
  ]);
  if (bRow) candidates.push({ score: scoreMatch(bRow.surname, bRow.name) + 0.2, hash: `#/person/${encodeURIComponent(tid)}` });
  if (mRow) {
    const gSc = scoreMatch(mRow.groom_surname, mRow.groom_name);
    const brSc = scoreMatch(mRow.bride_surname, mRow.bride_name);
    if (brSc >= gSc) {
      candidates.push({ score: brSc, hash: `#/profile/marriage/${encodeURIComponent(tid)}/bride` });
    } else {
      candidates.push({ score: gSc, hash: `#/profile/marriage/${encodeURIComponent(tid)}/groom` });
    }
  }
  if (dRow) candidates.push({ score: scoreMatch(dRow.surname, dRow.name), hash: `#/profile/death/${encodeURIComponent(tid)}` });
  if (gRow) candidates.push({ score: scoreMatch(gRow.surname, gRow.name), hash: `#/profile/grave/${encodeURIComponent(tid)}` });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.hash || `#/person/${encodeURIComponent(tid)}`;
}

async function ensureFbTopicsTable(db) {
  if (_fbTopicsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS fb_topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      surnames TEXT NOT NULL DEFAULT '',
      village TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      title_en TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      title_pl TEXT NOT NULL DEFAULT '',
      description_pl TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_fb_topics_created ON fb_topics(created_at)`)
  ]);
  for (const col of ['title_en', 'description_en', 'title_pl', 'description_pl']) {
    try { await db.prepare(`ALTER TABLE fb_topics ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`).run(); } catch (_) {}
  }
  _fbTopicsSchemaReady = true;
}

async function localizeFbTopicsList(db, env, items, reqLang) {
  if (!Array.isArray(items) || !items.length || (reqLang !== 'en' && reqLang !== 'pl')) return items;
  const tCol = reqLang === 'pl' ? 'title_pl' : 'title_en';
  const dCol = reqLang === 'pl' ? 'description_pl' : 'description_en';
  const missing = items.filter(t => !String(t[tCol] || '').trim()).slice(0, 10);
  if (missing.length) {
    try {
      const targetName = reqLang === 'pl' ? 'Polish' : 'English';
      const systemPrompt = `You translate short Ukrainian Facebook genealogy discussion titles and summaries from the Kamianka Voloska parish portal (Galicia) into natural ${targetName}. Preserve surnames, village names (transliterated into ${targetName}), and years. Return ONLY a valid JSON array of objects: [{"id": number, "title": string, "description": string}].`;
      const userPrompt = JSON.stringify(missing.map(m => ({ id: Number(m.id), title: String(m.title || ''), description: String(m.description || '') })));
      const res = await callGeminiApi(env, { systemPrompt, userPrompt, jsonMode: true, maxTokens: 1600, temperature: 0.15 });
      if (res && res.text) {
        const cleanJson = String(res.text).replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
        const arr = JSON.parse(cleanJson);
        if (Array.isArray(arr)) {
          const byId = new Map(arr.map(x => [Number(x.id), x]));
          for (const m of missing) {
            const tr = byId.get(Number(m.id));
            if (tr && String(tr.title || '').trim()) {
              const newT = String(tr.title).trim().slice(0, 300);
              const newD = String(tr.description || '').trim().slice(0, 800);
              m[tCol] = newT;
              m[dCol] = newD;
              try {
                await db.prepare(`UPDATE fb_topics SET ${tCol} = ?, ${dCol} = ? WHERE id = ?`).bind(newT, newD, m.id).run();
              } catch (_) {}
            }
          }
        }
      }
    } catch (_) {}
  }
  return items.map(t => ({
    ...t,
    tr_title: String(t[tCol] || '').trim() || t.title,
    tr_description: String(t[dCol] || '').trim() || t.description
  }));
}

function normSurnameStem(s) {
  let t = String(s || '').trim().toLowerCase().replace(/['’`]/g, '');
  if (!t) return '';
  // Зводимо типові українські/польські закінчення (-ський/-ська, -ий/-а, -ів/-ова) для кращого збігу роду
  if (t.length >= 5) {
    t = t.replace(/(ський|ська|ські|цький|цька|цькі)$/, m => m.slice(0, 2));
  }
  return t;
}

export async function onRequest(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) {
    return jsonResp({ error: 'Базу D1 (binding: DB) ще не підключено в налаштуваннях Cloudflare Pages.' }, 500);
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key'
      }
    });
  }

  try {


    // ==================== ШІ-ПОМІЧНИК (Google Gemini API Free Tier) ====================
    // GET /api/ai/status
    if (path === 'ai/status' && request.method === 'GET') {
      const user = await getAuthUser(request, env, db);
      const status = await getAiQuotaStatus(db, env, user);
      return jsonNoCache(status);
    }

    // POST /api/ai/search — Пошук людською мовою -> структуровані фільтри D1
    if (path === 'ai/search' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб користуватися ШІ-пошуком.' }, 401);
      const body = await request.json().catch(() => null);
      const query = String(body?.query || '').trim().slice(0, 400);
      if (!query || query.length < 3) return jsonNoCache({ error: 'Введіть запит (щонайменше 3 символи).' }, 400);

      const quota = await getAiQuotaStatus(db, env, user);
      if (!quota.configured) return jsonNoCache({ error: 'ШІ-помічник ще не активовано (не задано GEMINI_API_KEY у Cloudflare Pages).' }, 503);
      if (quota.remaining <= 0) return jsonNoCache({ error: `Денний ліміт ШІ-запитів вичерпано (${quota.userUsed}/${quota.limit}). Спробуйте завтра або скористайтеся звичайними фільтрами.` }, 429);

      const villages = Array.isArray(body?.knownVillages) ? body.knownVillages.slice(0, 60) : [];
      const systemPrompt = `Ти — помічник генеалогічного архіву села Кам'янка Волоська (Галичина, 1784–1938).
Перетвори довільний запит користувача українською/польською/англійською на JSON-фільтри для пошуку в базі D1.
Поверни ТІЛЬКИ валідний JSON без зайвого тексту за схемою:
{
  "route": "search" або "family",
  "summary": "коротке пояснення українською, як ти зрозумів запит (1 речення)",
  "surnames": ["прізвище у називному відмінку"],
  "names": ["ім'я у називному відмінку"],
  "villages": ["назва села зі списку відомих, якщо згадано"],
  "birthYear": "рік YYYY або порожній рядок",
  "yearTol": "0" | "2" | "5" | "10" | "20",
  "yearMode": "birth" або "event",
  "q": "номер будинку або ключове слово для текстового пошуку, якщо є (інакше порожній рядок)",
  "hSurname": ["прізвище чоловіка, тільки якщо route=family"],
  "hName": ["ім'я чоловіка, тільки якщо route=family"],
  "wSurname": ["дівоче прізвище дружини, тільки якщо route=family"],
  "wName": ["ім'я дружини, тільки якщо route=family"]
}
Правила:
- Якщо користувач шукає подружжя / пару / батьків (напр. "Іван Солтис і Марія Сулим"), обирай route="family".
- Інакше обирай route="search".
- Зводь прізвища й імена до називного відмінка (напр. "Солтисів" -> "Солтис", "Івана" -> "Іван").
- Якщо вказано приблизний рік ("близько 1890", "кінець 19 ст."), став yearTol="5" або "10".
- Відомі населені пункти в базі: ${villages.join(', ') || "Кам'янка Волоська, Липник, Помлинів, Старе Село, Боброїди, Бишків, Крушина, Голе, Криве, Милява, Буди, Пільце, Березина"}.`;

      try {
        const res = await callGeminiApi(env, { systemPrompt, userPrompt: query, jsonMode: true, maxTokens: 700, temperature: 0.1 });
        const parsed = parseAiJson(res.text);
        await consumeAiQuota(db, user, 'search');
        const newQuota = await getAiQuotaStatus(db, env, user);
        const arr = v => Array.isArray(v) ? v.map(x => String(x || '').trim()).filter(Boolean).slice(0, 5) : [];
        const filters = {
          route: parsed.route === 'family' ? 'family' : 'search',
          surnames: arr(parsed.surnames),
          names: arr(parsed.names),
          villages: arr(parsed.villages),
          birthYear: String(parsed.birthYear || '').replace(/[^\d]/g, '').slice(0, 4),
          yearTol: ['0', '2', '5', '10', '20'].includes(String(parsed.yearTol)) ? String(parsed.yearTol) : '5',
          yearMode: parsed.yearMode === 'event' ? 'event' : 'birth',
          q: String(parsed.q || '').trim().slice(0, 120),
          hSurname: arr(parsed.hSurname),
          hName: arr(parsed.hName),
          wSurname: arr(parsed.wSurname),
          wName: arr(parsed.wName)
        };
        return jsonNoCache({ ok: true, filters, summary: String(parsed.summary || '').slice(0, 260), model: res.model, quota: newQuota });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Помилка ШІ-пошуку' }, e.status || 500);
      }
    }

    // POST /api/ai/bio — Біографічний нарис предка (з кешем у D1)
    if (path === 'ai/translate-notes' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const lang = body?.lang === 'pl' ? 'pl' : (body?.lang === 'en' ? 'en' : '');
      const texts = Array.isArray(body?.texts) ? body.texts : [];
      if (!lang || !texts.length) return jsonNoCache({ ok: true, translations: {}, pending: 0 });
      try {
        const out = await translateArchivalNotesBatch(db, env, texts, lang, 15);
        return jsonNoCache({ ok: true, lang, translations: out.translations, fallbacks: out.fallbacks || {}, pending: out.pending, aiError: out.aiError || '' });
      } catch (e) {
        return jsonNoCache({ error: e?.message || 'Note translation unavailable' }, 502);
      }
    }

    if (path === 'ai/translate-library' && request.method === 'POST') {
      await ensureAiTables(db);
      await ensureLibraryTable(db);
      const body = await request.json().catch(() => ({}));
      const idNum = parseInt(body.id, 10);
      const force = !!body.force;
      const target = resolveLibraryTargetLang(body.lang, body.langName);
      if (!idNum || !target) return jsonNoCache({ error: 'Invalid id or lang' }, 400);
      const lang = target.code;

      const item = await db.prepare('SELECT * FROM library_items WHERE id = ?').bind(idNum).first();
      if (!item) return jsonNoCache({ error: 'Item not found' }, 404);

      if (!force && (lang === 'en' || lang === 'pl')) {
        const t = String(item[`title_${lang}`] || '').trim();
        const c = String(item[`content_${lang}`] || '').trim();
        const hasNative = !!t && (!String(item.content || '').trim() || !!c);
        if (hasNative) {
          return jsonNoCache({
            ok: true,
            cached: true,
            source: 'native',
            lang,
            langName: target.name,
            translated: {
              title: t,
              subtitle: String(item[`subtitle_${lang}`] || ''),
              description: String(item[`description_${lang}`] || ''),
              content: c
            }
          });
        }
      }

      const cacheKey = `lib_tr:${idNum}:${lang}`;
      if (!force) {
        const cached = await db.prepare('SELECT content, model, created_at FROM ai_cache WHERE cache_key = ?').bind(cacheKey).first();
        if (cached && cached.content) {
          try {
            return jsonNoCache({ ok: true, cached: true, source: 'cache', lang, langName: target.name, translated: JSON.parse(cached.content) });
          } catch (_) {}
        }
      }

      try {
        const tr = await translateLibraryFields(env, item, target.name);
        const payload = {
          title: tr.title || item.title || '',
          subtitle: tr.subtitle || '',
          description: tr.description || '',
          content: tr.content || ''
        };
        await db.prepare(`INSERT INTO ai_cache (cache_key, kind, content, model, created_at) VALUES (?, 'lib_tr', ?, ?, datetime('now'))
          ON CONFLICT(cache_key) DO UPDATE SET content = excluded.content, model = excluded.model, created_at = excluded.created_at`)
          .bind(cacheKey, JSON.stringify(payload), tr.model || 'gemini-2.5-flash').run();

        if (lang === 'en' || lang === 'pl') {
          await db.prepare(`UPDATE library_items
            SET title_${lang} = ?, subtitle_${lang} = ?, description_${lang} = ?, content_${lang} = ?
            WHERE id = ?`)
            .bind(payload.title, payload.subtitle, payload.description, payload.content, idNum).run();
        }
        return jsonNoCache({ ok: true, cached: false, source: 'ai', lang, langName: target.name, translated: payload });
      } catch (e) {
        return jsonNoCache({ error: e?.message || 'AI translation unavailable' }, 502);
      }
    }

    if (path === 'ai/bio' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб згенерувати біографічний нарис.' }, 401);
      const body = await request.json().catch(() => null);
      const entryType = String(body?.entryType || 'birth').trim();
      const entryId = String(body?.entryId || '').trim();
      const role = String(body?.role || '').trim();
      const force = !!body?.force;
      const lang = body?.lang === 'en' ? 'en' : (body?.lang === 'pl' ? 'pl' : 'ua');
      if (!entryId) return jsonNoCache({ error: 'Не вказано ID картки' }, 400);

      await ensureAiTables(db);
      const cacheKey = lang === 'ua' ? `bio:v1:${entryType}:${entryId}:${role}` : `bio:v1:${entryType}:${entryId}:${role}:${lang}`;
      if (!force) {
        const cached = await db.prepare('SELECT content, model, created_at FROM ai_cache WHERE cache_key = ?').bind(cacheKey).first();
        if (cached && cached.content) {
          const quota = await getAiQuotaStatus(db, env, user);
          return jsonNoCache({ ok: true, text: cached.content, cached: true, model: cached.model, createdAt: cached.created_at, quota });
        }
      }

      const quota = await getAiQuotaStatus(db, env, user);
      if (!quota.configured) return jsonNoCache({ error: 'ШІ-помічник ще не активовано (не задано GEMINI_API_KEY у Cloudflare Pages). Скористайтеся кнопкою «Скопіювати промпт для свого ШІ» нижче.' }, 503);
      if (quota.remaining <= 0) return jsonNoCache({ error: `Денний ліміт ШІ-запитів вичерпано (${quota.userUsed}/${quota.limit}). Скористайтеся кнопкою «Скопіювати промпт для свого ШІ» без лімітів.` }, 429);

      const ctx = await buildPersonAiContext(db, entryType, entryId, role);
      if (!ctx) return jsonNoCache({ error: 'Картку особи не знайдено в базі.' }, 404);

      const systemPrompt = lang === 'en'
        ? `You are a historical genealogist for the Kamianka Voloska parish portal (Galicia, 1784–1938).
Write a warm, clear, strictly documentary biographical sketch (2–4 short paragraphs in natural English) about the ancestor SOLELY from the provided archival data.
Strict rules:
1. NO invented facts, dates, occupations, or stories. If death, marriage, or origin is unknown, state it honestly or omit it.
2. Include exact dates, village name (transliterated into English, e.g., Kamianka Voloska, Stare Selo), house number, parents' names, mother's maiden name, spouse, children, siblings, and metric book/page numbers when present.
3. Write in natural literary English without markdown headings (plain paragraphs only).`
        : (lang === 'pl'
          ? `Jesteś historykiem-genealogiem projektu „Kamionka Wołoska” (Galicja, 1784–1938).
Napisz ciepły, poprawny, ściśle dokumentalny szkic biograficzny (2–4 krótkie akapity w języku polskim) o przodku WYŁĄCZNIE na podstawie przekazanych danych archiwalnych.
Ścisłe zasady:
1. ŻADNYCH zmyślonych faktów, dat, zawodów ani historii. Jeśli data zgonu, ślubu lub pochodzenie są nieznane — zaznacz to uczciwie lub pomiń.
2. Podawaj dokładne daty, nazwę wsi (w polskiej pisowni historycznej, np. Kamionka Wołoska, Stare Sioło), numer domu, imiona rodziców, nazwisko panieńskie matki, małżonka, dzieci, rodzeństwo oraz numery ksiąg metrykalnych i stron, jeśli są w danych.
3. Pisz naturalną polszczyzną bez nagłówków markdown (zwykłe akapity).`
          : `Ти — український історик-генеалог проєкту «Кам'янка Волоська».
Напиши теплий, грамотний, документально точний біографічний нарис (2–4 короткі абзаци українською мовою) про предка ВИКЛЮЧНО на основі переданих архівних даних.
Суворі правила:
1. ЖОДНИХ вигаданих фактів, дат, професій чи історій. Якщо дата смерті, шлюбу або походження невідомі — чесно зазнач це або не згадуй.
2. Обов'язково вказуй точні дати, село, номер будинку, імена батьків, дівоче прізвище матері, дружини/чоловіка, дітей, братів/сестер та номери метричних книг/сторінок, якщо вони є в даних.
3. Пиши живою, людяною літературною українською мовою без канцеляризмів і без markdown-заголовків (простими абзацами).`);

      const compactCtx = {
        person: ctx.primary,
        birth: ctx.birth ? { id: ctx.birth.id, date: ctx.birth.birth_date, year: ctx.birth.year, village: ctx.birth.village, house: ctx.birth.house, father: ctx.birth.father_name, mother: ctx.birth.mother_name, mother_maiden: ctx.birth.mother_maiden, ff: ctx.birth.ff_name, fm: ctx.birth.fm_name, fm_maiden: ctx.birth.fm_maiden, mf: ctx.birth.mf_name, mm: ctx.birth.mm_name, mm_maiden: ctx.birth.mm_maiden, book: ctx.birth.book, page: ctx.birth.page, status: ctx.birth.status, note: ctx.birth.note } : null,
        marriages: (ctx.marriages || []).map(m => ({ id: m.id, date: m.marriage_date, year: m.year, groom: `${m.groom_name} ${m.groom_surname}`, groom_age: m.groom_age, groom_village: m.groom_village, groom_house: m.groom_house, bride: `${m.bride_name} ${m.bride_surname}`, bride_age: m.bride_age, bride_village: m.bride_village, bride_house: m.bride_house, witnesses: m.witnesses, book: m.book, page: m.page, note: m.note })),
        deaths: (ctx.deaths || []).map(d => ({ id: d.id, date: d.death_date, year: d.year, village: d.village, house: d.house, age: d.age, book: d.book, page: d.page, note: d.note })),
        graves: (ctx.graves || []).map(g => ({ id: g.id || g.row_id, cemetery: g.cemetery, birth_date: g.birth_date, death_date: g.death_date, note: g.note })),
        siblings: (ctx.siblings || []).map(s => `${s.name} ${s.surname} (${s.birth_date || s.year || '?'})`),
        children: (ctx.children || []).map(c => `${c.name} ${c.surname} (${c.birth_date || c.year || '?'})`)
      };

      try {
        const res = await callGeminiApi(env, {
          systemPrompt,
          userPrompt: `Дані з архіву kamiankavoloska.org:\n${JSON.stringify(compactCtx, null, 2)}`,
          jsonMode: false,
          maxTokens: 1200,
          temperature: 0.3,
          lang
        });
        await db.prepare(`INSERT INTO ai_cache (cache_key, kind, content, model, created_at) VALUES (?, 'bio', ?, ?, datetime('now'))
          ON CONFLICT(cache_key) DO UPDATE SET content = excluded.content, model = excluded.model, created_at = datetime('now')`)
          .bind(cacheKey, res.text, res.model).run();
        await consumeAiQuota(db, user, 'bio');
        const newQuota = await getAiQuotaStatus(db, env, user);
        return jsonNoCache({ ok: true, text: res.text, cached: false, model: res.model, quota: newQuota });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Помилка генерації біографії' }, e.status || 500);
      }
    }

    // POST /api/ai/relatives — ШІ-детектив родинних зв'язків (тільки реальні записи з D1 + кеш)
    if (path === 'ai/relatives' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб запустити ШІ-детектива.' }, 401);
      const body = await request.json().catch(() => null);
      const entryType = String(body?.entryType || 'birth').trim();
      const entryId = String(body?.entryId || '').trim();
      const role = String(body?.role || '').trim();
      const force = !!body?.force;
      const lang = body?.lang === 'en' ? 'en' : (body?.lang === 'pl' ? 'pl' : 'ua');
      if (!entryId) return jsonNoCache({ error: 'Не вказано ID картки' }, 400);

      await ensureAiTables(db);
      const cacheKey = lang === 'ua' ? `rel:v1:${entryType}:${entryId}:${role}` : `rel:v1:${entryType}:${entryId}:${role}:${lang}`;
      if (!force) {
        const cached = await db.prepare('SELECT content, model, created_at FROM ai_cache WHERE cache_key = ?').bind(cacheKey).first();
        if (cached && cached.content) {
          const quota = await getAiQuotaStatus(db, env, user);
          try {
            return jsonNoCache({ ok: true, data: JSON.parse(cached.content), cached: true, model: cached.model, createdAt: cached.created_at, quota });
          } catch {}
        }
      }

      const quota = await getAiQuotaStatus(db, env, user);
      if (!quota.configured) return jsonNoCache({ error: 'ШІ-помічник ще не активовано (не задано GEMINI_API_KEY у Cloudflare Pages). Скористайтеся кнопкою «Скопіювати промпт для свого ШІ».' }, 503);
      if (quota.remaining <= 0) return jsonNoCache({ error: `Денний ліміт ШІ-запитів вичерпано (${quota.userUsed}/${quota.limit}).` }, 429);

      const ctx = await buildPersonAiContext(db, entryType, entryId, role);
      if (!ctx) return jsonNoCache({ error: 'Картку особи не знайдено в базі.' }, 404);
      const candidates = await fetchRelativeCandidates(db, ctx);
      const candMap = new Map(candidates.map(c => [`${c.type}:${c.id}`, c]));

      const relLangNote = lang === 'en'
        ? '\nIMPORTANT: Write ALL text values ("summary", "name" transliterated into English, "relation", "explanation", "next_steps") in natural English.'
        : (lang === 'pl'
          ? '\nWAŻNE: Napisz WSZYSTKIE wartości tekstowe ("summary", "name" w pisowni polskiej, "relation", "explanation", "next_steps") w naturalnym języku polskim.'
          : '');
      const systemPrompt = `Ти — експерт-генеалог по галицьких метриках (Кам'янка Волоська, 1784–1938).
Проаналізуй основну особу та список РЕАЛЬНИХ записів-кандидатів із бази D1, які ще НЕ прив'язані до неї.
Знайди найімовірніших потенційних родичів (батьки, діди, брати/сестри, діти, подружжя, мешканці того ж будинку).
Поверни ТІЛЬКИ валідний JSON:
{
  "summary": "короткий підсумок аналізу (1–2 речення)",
  "hypotheses": [
    {
      "type": "birth" | "marriage" | "death",
      "id": "точний id зі списку кандидатів",
      "name": "ПІБ або пара з кандидата",
      "relation": "ймовірний зв'язок (напр. Можливий шлюб батьків / Ймовірний брат / Запис про смерть цієї ж особи)",
      "confidence": "high" | "medium" | "low",
      "explanation": "конкретне обґрунтування на основі року, будинку, батьків (1–2 речення)"
    }
  ],
  "next_steps": ["2–4 конкретні практичні поради, що перевірити далі в архіві"]
}
СУВОРЕ ПРАВИЛО: у hypotheses дозволено вказувати ВИКЛЮЧНО записи (type + id), які присутні в переданому масиві candidates. Ніколи не вигадуй ID! Відбери до 7 найкращих гіпотез.${relLangNote}`;

      const userPayload = {
        target_person: ctx.primary,
        birth: ctx.birth ? { id: ctx.birth.id, date: ctx.birth.birth_date, year: ctx.birth.year, village: ctx.birth.village, house: ctx.birth.house, father: ctx.birth.father_name, mother: ctx.birth.mother_name, mother_maiden: ctx.birth.mother_maiden, ff: ctx.birth.ff_name, fm_maiden: ctx.birth.fm_maiden, mf: ctx.birth.mf_name, mm_maiden: ctx.birth.mm_maiden } : null,
        existing_marriages: (ctx.marriages || []).map(m => ({ id: m.id, date: m.marriage_date, groom: `${m.groom_name} ${m.groom_surname}`, bride: `${m.bride_name} ${m.bride_surname}` })),
        existing_deaths: (ctx.deaths || []).map(d => ({ id: d.id, date: d.death_date, age: d.age })),
        candidates
      };

      try {
        const res = await callGeminiApi(env, {
          systemPrompt,
          userPrompt: JSON.stringify(userPayload),
          jsonMode: true,
          maxTokens: 2400,
          temperature: 0.2,
          lang
        });
        const parsed = parseAiJson(res.text);
        const safeHyps = (Array.isArray(parsed.hypotheses) ? parsed.hypotheses : [])
          .filter(h => candMap.has(`${h.type}:${h.id}`))
          .slice(0, 8)
          .map(h => {
            const c = candMap.get(`${h.type}:${h.id}`);
            return {
              type: c.type,
              id: c.id,
              name: String(h.name || c.label),
              date: c.date,
              village: c.village,
              house: c.house,
              relation: String(h.relation || 'Ймовірний родич').slice(0, 120),
              confidence: ['high', 'medium', 'low'].includes(h.confidence) ? h.confidence : 'medium',
              explanation: String(h.explanation || '').slice(0, 320)
            };
          });
        const resultData = {
          summary: String(parsed.summary || '').slice(0, 400),
          hypotheses: safeHyps,
          next_steps: (Array.isArray(parsed.next_steps) ? parsed.next_steps : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 5),
          candidatesChecked: candidates.length
        };
        await db.prepare(`INSERT INTO ai_cache (cache_key, kind, content, model, created_at) VALUES (?, 'relatives', ?, ?, datetime('now'))
          ON CONFLICT(cache_key) DO UPDATE SET content = excluded.content, model = excluded.model, created_at = datetime('now')`)
          .bind(cacheKey, JSON.stringify(resultData), res.model).run();
        await consumeAiQuota(db, user, 'relatives');
        const newQuota = await getAiQuotaStatus(db, env, user);
        return jsonNoCache({ ok: true, data: resultData, cached: false, model: res.model, quota: newQuota });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Помилка аналізу родинних зв’язків' }, e.status || 500);
      }
    }

    // POST /api/ai/explain-event — Пояснення латинських/польських термінів і запису події (з кешем)
    if (path === 'ai/explain-event' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб пояснити архівні терміни за допомогою ШІ.' }, 401);
      const body = await request.json().catch(() => null);
      const type = String(body?.type || '').trim();
      const id = String(body?.id || '').trim();
      const force = !!body?.force;
      const lang = body?.lang === 'en' ? 'en' : (body?.lang === 'pl' ? 'pl' : 'ua');
      if (!['birth', 'marriage', 'death'].includes(type) || !id) {
        return jsonNoCache({ error: 'Некоректний тип або ID події' }, 400);
      }

      await ensureAiTables(db);
      const cacheKey = lang === 'ua' ? `ev:v1:${type}:${id}` : `ev:v1:${type}:${id}:${lang}`;
      if (!force) {
        const cached = await db.prepare('SELECT content, model, created_at FROM ai_cache WHERE cache_key = ?').bind(cacheKey).first();
        if (cached && cached.content) {
          const quota = await getAiQuotaStatus(db, env, user);
          try {
            return jsonNoCache({ ok: true, data: JSON.parse(cached.content), cached: true, model: cached.model, createdAt: cached.created_at, quota });
          } catch {}
        }
      }

      const quota = await getAiQuotaStatus(db, env, user);
      if (!quota.configured) return jsonNoCache({ error: 'ШІ-помічник ще не активовано (не задано GEMINI_API_KEY у Cloudflare Pages).' }, 503);
      if (quota.remaining <= 0) return jsonNoCache({ error: `Денний ліміт ШІ-запитів вичерпано (${quota.userUsed}/${quota.limit}).` }, 429);

      const tbl = type === 'birth' ? 'births' : (type === 'marriage' ? 'marriages' : 'deaths');
      const row = await db.prepare(`SELECT * FROM ${tbl} WHERE id = ?`).bind(id).first();
      if (!row) return jsonNoCache({ error: 'Запис події не знайдено.' }, 404);

      const extra = safeParseExtraJson(row.extra_json);
      const cleanRow = { ...row };
      delete cleanRow.search_text;
      delete cleanRow.extra_json;

      const systemPrompt = `Ти — палеограф і спеціаліст із галицьких греко-католицьких та римо-католицьких метричних книг (1784–1938, латина, польська, стара українська).
Поясни користувачу простими словами українською мовою усі архівні терміни, латинські/польські скорочення, соціальні стани (kmieć, zagrodnik, chałupnik, inquilinus, honestus, laboriosus, famatus), причини смерті, помітки про шлюб/незаконнонародженість, хресних/свідків та історичний контекст цього конкретного запису.
Поверни ТІЛЬКИ валідний JSON:
{
  "summary": "коротке зрозуміле пояснення суті цього запису (2–3 речення українською)",
  "terms": [
    { "original": "термін/слово/скорочення із запису", "meaning": "точний переклад і значення українською", "context": "що це означає для історії родини" }
  ],
  "historical_note": "1–2 речення про історичний чи обрядовий контекст того періоду (якщо доречно)",
  "research_tip": "1 практична порада, що варто перевірити далі за цим записом"
}
Не вигадуй полів, яких немає в записі. Якщо всі слова прості — поясни структуру запису та важливі генеалогічні деталі.${lang === 'en' ? '\nIMPORTANT: Write ALL explanations ("summary", "meaning", "context", "historical_note", "research_tip") in clear, natural English.' : (lang === 'pl' ? '\nWAŻNE: Napisz WSZYSTKIE wyjaśnienia ("summary", "meaning", "context", "historical_note", "research_tip") w naturalnym języku polskim.' : '')}`;

      try {
        const res = await callGeminiApi(env, {
          systemPrompt,
          userPrompt: `Тип події: ${type}\nОсновні поля:\n${JSON.stringify(cleanRow, null, 2)}\nДодаткові колонки з метрики:\n${JSON.stringify(extra, null, 2)}`,
          jsonMode: true,
          maxTokens: 2200,
          temperature: 0.2,
          lang
        });
        const parsed = parseAiJson(res.text);
        const resultData = {
          summary: String(parsed.summary || '').slice(0, 600),
          terms: (Array.isArray(parsed.terms) ? parsed.terms : []).slice(0, 12).map(t => ({
            original: String(t.original || '').slice(0, 120),
            meaning: String(t.meaning || '').slice(0, 260),
            context: String(t.context || '').slice(0, 260)
          })).filter(t => t.original || t.meaning),
          historical_note: String(parsed.historical_note || '').slice(0, 500),
          research_tip: String(parsed.research_tip || '').slice(0, 400)
        };
        await db.prepare(`INSERT INTO ai_cache (cache_key, kind, content, model, created_at) VALUES (?, 'explain_event', ?, ?, datetime('now'))
          ON CONFLICT(cache_key) DO UPDATE SET content = excluded.content, model = excluded.model, created_at = datetime('now')`)
          .bind(cacheKey, JSON.stringify(resultData), res.model).run();
        await consumeAiQuota(db, user, 'explain_event');
        const newQuota = await getAiQuotaStatus(db, env, user);
        return jsonNoCache({ ok: true, data: resultData, cached: false, model: res.model, quota: newQuota });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Помилка пояснення термінів' }, e.status || 500);
      }
    }

    // POST /api/ai/ocr-scan — Мультимодальна розшифровка фрагмента старого скану метрики
    if (path === 'ai/ocr-scan' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб розшифровувати скани за допомогою ШІ.' }, 401);
      const body = await request.json().catch(() => null);
      const imageBase64 = String(body?.imageBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      const mimeType = String(body?.mimeType || 'image/jpeg').trim();
      const hint = String(body?.hint || '').trim().slice(0, 260);
      if (!imageBase64) return jsonNoCache({ error: 'Додайте зображення фрагмента метрики (файл або Ctrl+V).' }, 400);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        return jsonNoCache({ error: 'Підтримуються лише формати JPG, PNG або WebP.' }, 400);
      }
      if (imageBase64.length > 4_200_000) {
        return jsonNoCache({ error: 'Зображення завелике. Обріжте потрібний рядок або зменште розмір файлу.' }, 400);
      }

      const quota = await getAiQuotaStatus(db, env, user);
      if (!quota.configured) return jsonNoCache({ error: 'ШІ-помічник ще не активовано (не задано GEMINI_API_KEY у Cloudflare Pages).' }, 503);
      if (quota.remaining <= 0) return jsonNoCache({ error: `Денний ліміт ШІ-запитів вичерпано (${quota.userUsed}/${quota.limit}).` }, 429);

      const systemPrompt = `Ти — досвідчений палеограф-архівіст, який читає галицькі рукописні метричні книги XVIII–XX ст. (латина, польська, церковнослов'янська, стара українська, німецька).
Уважно прочитай текст на зображенні фрагмента скану. НЕ вигадуй слів, яких не видно! Якщо слово нерозбірливе — познач його як [?] і внеси до uncertain_words.
Поверни ТІЛЬКИ валідний JSON:
{
  "language": "визначена мова оригіналу (напр. Латина / Польська / Українська)",
  "transcription": "дослівна розшифровка тексту мовою оригіналу",
  "translation": "точний і зрозумілий переклад українською мовою",
  "extracted_fields": [
    { "label": "Дата / Особа / Батьки / Село / Будинок / Хресні / Примітка тощо", "value": "значення" }
  ],
  "uncertain_words": ["слова або фрагменти, у прочитанні яких є сумнів"],
  "notes": "короткі палеографічні зауваження (скорочення, почерк, на що звернути увагу)"
}`;

      const userPrompt = hint
        ? `Розшифруй цей фрагмент архівного документа. Підказка від дослідника: ${hint}`
        : `Розшифруй цей фрагмент архівного документа (метрична книга Кам'янки Волоської / Галичини).`;

      try {
        const res = await callGeminiApi(env, {
          systemPrompt,
          userPrompt,
          imageBase64,
          mimeType,
          jsonMode: true,
          maxTokens: 2048,
          temperature: 0.15
        });
        const parsed = parseAiJson(res.text);
        await consumeAiQuota(db, user, 'ocr_scan');
        const newQuota = await getAiQuotaStatus(db, env, user);
        const resultData = {
          language: String(parsed.language || 'Не визначено').slice(0, 80),
          transcription: String(parsed.transcription || '').slice(0, 4000),
          translation: String(parsed.translation || '').slice(0, 4000),
          extracted_fields: (Array.isArray(parsed.extracted_fields) ? parsed.extracted_fields : []).slice(0, 15).map(f => ({
            label: String(f.label || '').slice(0, 80),
            value: String(f.value || '').slice(0, 300)
          })).filter(f => f.label && f.value),
          uncertain_words: (Array.isArray(parsed.uncertain_words) ? parsed.uncertain_words : []).map(w => String(w || '').trim()).filter(Boolean).slice(0, 15),
          notes: String(parsed.notes || '').slice(0, 800)
        };
        return jsonNoCache({ ok: true, data: resultData, model: res.model, quota: newQuota });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Помилка розшифровки зображення' }, e.status || 500);
      }
    }


    // GET /api/ai/scan-image?id=<DRIVE_FILE_ID> — безпечний проксі скану з Google Диску для вирізки на canvas без CORS
    if (path === 'ai/scan-image' && request.method === 'GET') {
      const fileId = String(url.searchParams.get('id') || '').trim();
      if (!/^[A-Za-z0-9_-]{15,60}$/.test(fileId)) {
        return jsonNoCache({ error: 'Некоректний ID файлу' }, 400);
      }
      try {
        const img = await fetchDriveScanImage(fileId, 2000);
        return new Response(img.buf, {
          status: 200,
          headers: {
            'Content-Type': img.mimeType,
            'Cache-Control': 'public, max-age=86400',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Не вдалося завантажити скан' }, 422);
      }
    }

    // POST /api/ai/ocr-event — Автоматично завантажує скан події з Google Диску, знаходить запис, повертає координати вирізки box_2d і розшифровку (з кешем D1!)
    if (path === 'ai/ocr-event' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб автоматично розшифрувати скан.' }, 401);
      const body = await request.json().catch(() => null);
      const type = String(body?.type || '').trim();
      const id = String(body?.id || '').trim();
      const force = !!body?.force;
      if (!['birth', 'marriage', 'death'].includes(type) || !id) {
        return jsonNoCache({ error: 'Некоректний тип або ID події' }, 400);
      }

      const tbl = type === 'birth' ? 'births' : (type === 'marriage' ? 'marriages' : 'deaths');
      const row = await db.prepare(`SELECT * FROM ${tbl} WHERE id = ?`).bind(id).first();
      if (!row) return jsonNoCache({ error: 'Запис події не знайдено.' }, 404);
      const fileId = extractDriveFileId(row.scan_url);
      if (!fileId) {
        return jsonNoCache({ error: 'Для цієї події немає прямого скану на Google Диску. Завантажте фрагмент або вставте скріншот через Ctrl+V.' }, 422);
      }

      await ensureAiTables(db);
      const lang = body?.lang === 'en' ? 'en' : (body?.lang === 'pl' ? 'pl' : 'ua');
      const cacheKey = lang === 'ua' ? `ocr_ev:v1:${type}:${id}` : `ocr_ev:v1:${type}:${id}:${lang}`;
      if (!force) {
        const cached = await db.prepare('SELECT content, model, created_at FROM ai_cache WHERE cache_key = ?').bind(cacheKey).first();
        if (cached && cached.content) {
          const quota = await getAiQuotaStatus(db, env, user);
          try {
            return jsonNoCache({ ok: true, data: JSON.parse(cached.content), fileId, cached: true, model: cached.model, createdAt: cached.created_at, quota });
          } catch {}
        }
      }

      const quota = await getAiQuotaStatus(db, env, user);
      if (!quota.configured) return jsonNoCache({ error: 'ШІ-помічник ще не активовано (не задано GEMINI_API_KEY у Cloudflare Pages).' }, 503);
      if (quota.remaining <= 0) return jsonNoCache({ error: `Денний ліміт ШІ-запитів вичерпано (${quota.userUsed}/${quota.limit}).` }, 429);

      let img;
      try {
        img = await fetchDriveScanImage(fileId, 2000);
      } catch (e) {
        return jsonNoCache({ error: e.message }, 422);
      }
      const imageBase64 = arrayBufferToBase64(img.buf);

      const typeUk = type === 'marriage' ? 'Шлюб' : (type === 'death' ? 'Смерть' : 'Народження');
      const targetDesc = type === 'marriage'
        ? `Подія: ${typeUk}. Дата: ${row.marriage_date || row.year || '?'}. Наречений: ${row.groom_name} ${row.groom_surname} (${row.groom_village || ''}, буд. ${row.groom_house || ''}). Наречена: ${row.bride_name} ${row.bride_surname} (${row.bride_village || ''}, буд. ${row.bride_house || ''}). Книга: ${row.book || ''}, стор. ${row.page || ''}.`
        : (type === 'death'
          ? `Подія: ${typeUk}. Дата: ${row.death_date || row.year || '?'}. Особа: ${row.name} ${row.surname}. Село: ${row.village || ''}, буд. ${row.house || ''}, вік: ${row.age || ''}. Книга: ${row.book || ''}, стор. ${row.page || ''}.`
          : `Подія: ${typeUk}. Дата: ${row.birth_date || row.year || '?'}. Дитина: ${row.name} ${row.surname}. Село: ${row.village || ''}, буд. ${row.house || ''}. Батьки: ${row.father_name || ''} та ${row.mother_name || ''} (${row.mother_maiden || ''}). Книга: ${row.book || ''}, стор. ${row.page || ''}.`);

      const systemPrompt = `Ти — досвідчений палеограф-архівіст по галицьких метричних книгах (XVIII–XX ст., латина, польська, стара українська).
На зображенні — повна сторінка (або розворот) метричної книги.
Твоє завдання:
1. ЗНАЙТИ на цій сторінці конкретний запис, описаний у запиті (орієнтуйся на дату, номер будинку, ім'я/прізвище, імена батьків).
2. Визначити точні координати прямокутника цього запису (увесь горизонтальний рядок запису через усі колонки таблиці) у форматі box_2d: [ymin, xmin, ymax, xmax] у шкалі від 0 до 1000 (цілі числа). Якщо запис не знайдено на цій сторінці — постав found: false і box_2d: null.
3. Зробити дослівну розшифровку оригіналу знайденого запису та точний переклад українською. НЕ вигадуй слів, яких не видно на скані! Нерозбірливі слова позначай [?].

Поверни ТІЛЬКИ валідний JSON:
{
  "found": true або false,
  "box_2d": [ymin, xmin, ymax, xmax] або null,
  "language": "мова оригіналу",
  "transcription": "дослівна розшифровка знайденого запису мовою оригіналу",
  "translation": "точний переклад українською",
  "extracted_fields": [{ "label": "Поле", "value": "Значення" }],
  "uncertain_words": ["сумнівні слова"],
  "notes": "короткі палеографічні зауваження або пояснення, де саме на сторінці розташований запис"
}`;

      try {
        const res = await callGeminiApi(env, {
          systemPrompt,
          userPrompt: `Знайди на цьому скані та розшифруй наступний запис:\n${targetDesc}`,
          imageBase64,
          mimeType: img.mimeType,
          jsonMode: true,
          maxTokens: 2400,
          temperature: 0.15
        });
        const parsed = parseAiJson(res.text);
        let box = null;
        if (Array.isArray(parsed.box_2d) && parsed.box_2d.length === 4) {
          const nums = parsed.box_2d.map(n => Math.max(0, Math.min(1000, Math.round(Number(n) || 0))));
          if (nums[2] > nums[0] + 5 && nums[3] > nums[1] + 5) box = nums;
        }
        const resultData = {
          found: parsed.found !== false,
          box_2d: box,
          language: String(parsed.language || 'Не визначено').slice(0, 80),
          transcription: String(parsed.transcription || '').slice(0, 4000),
          translation: String(parsed.translation || '').slice(0, 4000),
          extracted_fields: (Array.isArray(parsed.extracted_fields) ? parsed.extracted_fields : []).slice(0, 15).map(f => ({
            label: String(f.label || '').slice(0, 80),
            value: String(f.value || '').slice(0, 300)
          })).filter(f => f.label && f.value),
          uncertain_words: (Array.isArray(parsed.uncertain_words) ? parsed.uncertain_words : []).map(w => String(w || '').trim()).filter(Boolean).slice(0, 15),
          notes: String(parsed.notes || '').slice(0, 800)
        };
        await db.prepare(`INSERT INTO ai_cache (cache_key, kind, content, model, created_at) VALUES (?, 'ocr_scan', ?, ?, datetime('now'))
          ON CONFLICT(cache_key) DO UPDATE SET content = excluded.content, model = excluded.model, created_at = datetime('now')`)
          .bind(cacheKey, JSON.stringify(resultData), res.model).run();
        await consumeAiQuota(db, user, 'ocr_scan');
        const newQuota = await getAiQuotaStatus(db, env, user);
        return jsonNoCache({ ok: true, data: resultData, fileId, cached: false, model: res.model, quota: newQuota });
      } catch (e) {
        return jsonNoCache({ error: e.message || 'Помилка автоматичної розшифровки скану' }, e.status || 422);
      }
    }


    // ==================== КАРТКА БУДИНКУ / ДВОРИЩА ====================
    // GET /api/house?village=...&house=...
    if (path === 'house' && request.method === 'GET') {
      const village = String(url.searchParams.get('village') || '').trim();
      const house = String(url.searchParams.get('house') || '').trim();
      if (!village || !house) {
        return jsonNoCache({ error: 'Вкажіть село та номер будинку' }, 400);
      }

      const [bRes, mRes, dRes] = await Promise.all([
        db.prepare(
          `SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, book, page, scan_url, marriage_ids, death_ids, grave_ids
           FROM births WHERE village = ? AND house = ? ORDER BY COALESCE(year, 9999) ASC, id ASC LIMIT 500`
        ).bind(village, house).all(),
        db.prepare(
          `SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, groom_village, groom_house, groom_birth_id,
                  bride_name, bride_surname, bride_age, bride_village, bride_house, bride_birth_id,
                  groom_father_name, groom_mother_name, bride_father_name, bride_mother_name, book, page, scan_url
           FROM marriages WHERE (groom_village = ? AND groom_house = ?) OR (bride_village = ? AND bride_house = ?)
           ORDER BY COALESCE(year, 9999) ASC, id ASC LIMIT 500`
        ).bind(village, house, village, house).all(),
        db.prepare(
          `SELECT id, name, surname, death_date, year, village, house, age, book, page, note, scan_url, birth_ids
           FROM deaths WHERE village = ? AND house = ? ORDER BY COALESCE(year, 9999) ASC, id ASC LIMIT 500`
        ).bind(village, house).all()
      ]);

      const births = bRes.results || [];
      const marriages = mRes.results || [];
      const deaths = dRes.results || [];

      const continuity = await computeHouseContinuity(db, village, house, births, marriages, deaths);

      // Збираємо сусідні номери будинків у цьому ж селі
      const numVal = parseInt(house.replace(/[^\d]/g, ''), 10);
      let nearbyHouses = [];
      if (!Number.isNaN(numVal) && numVal > 0) {
        const candNums = [];
        for (let d = -3; d <= 3; d++) {
          if (d !== 0 && numVal + d > 0) candNums.push(String(numVal + d));
        }
        if (candNums.length) {
          const ph = candNums.map(() => '?').join(',');
          const nr = await db.prepare(
            `SELECT DISTINCT house FROM births WHERE village = ? AND house IN (${ph})
             UNION
             SELECT DISTINCT house FROM deaths WHERE village = ? AND house IN (${ph})`
          ).bind(village, ...candNums, village, ...candNums).all();
          nearbyHouses = (nr.results || [])
            .map(r => String(r.house || '').trim())
            .filter(Boolean)
            .sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0));
        }
      }

      return jsonNoCache({
        village,
        house,
        births,
        marriages,
        deaths,
        continuity,
        nearbyHouses
      });
    }

    // POST /api/admin/house-links/save (підтвердити або приховати спадковість будинку)
    if (path === 'admin/house-links/save' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;
      await ensureHouseLinksTable(db);
      const body = await request.json().catch(() => null);
      const oldVillage = String(body?.old_village || '').trim();
      const oldHouse = String(body?.old_house || '').trim();
      const newVillage = String(body?.new_village || '').trim();
      const newHouse = String(body?.new_house || '').trim();
      const status = body?.status === 'rejected' ? 'rejected' : (body?.status === 'auto' ? 'auto' : 'confirmed');
      const note = String(body?.note || '').trim().slice(0, 300);
      if (!oldVillage || !oldHouse || !newVillage || !newHouse) {
        return jsonNoCache({ error: 'Вкажіть обидва будинки' }, 400);
      }
      if (status === 'auto') {
        await db.prepare('DELETE FROM house_links WHERE old_village = ? AND old_house = ? AND new_village = ? AND new_house = ?')
          .bind(oldVillage, oldHouse, newVillage, newHouse).run();
      } else {
        await db.prepare(
          `INSERT INTO house_links (old_village, old_house, new_village, new_house, status, note)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(old_village, old_house, new_village, new_house)
           DO UPDATE SET status = excluded.status, note = excluded.note`
        ).bind(oldVillage, oldHouse, newVillage, newHouse, status, note).run();
      }
      return jsonNoCache({ ok: true, status });
    }

    // ==================== ТЕМИ РОДІВ У FACEBOOK-ГРУПІ ====================
    // GET /api/fb-topics?surnames=...&village=... (публічний підбір тем для Картки особи)
    if (path === 'fb-topics' && request.method === 'GET') {
      await ensureFbTopicsTable(db);
      const rawSur = String(url.searchParams.get('surnames') || '').trim();
      const village = String(url.searchParams.get('village') || '').trim().toLowerCase();
      const reqLang = url.searchParams.get('lang') === 'pl' ? 'pl' : (url.searchParams.get('lang') === 'en' ? 'en' : '');
      const qSurs = rawSur.split(',').map(x => normSurnameStem(x)).filter(Boolean);
      const res = await db.prepare('SELECT id, title, url, surnames, village, description, title_en, description_en, title_pl, description_pl, created_at FROM fb_topics ORDER BY id DESC LIMIT 300').all();
      const all = res.results || [];
      if (!qSurs.length) {
        const locAll = reqLang ? await localizeFbTopicsList(db, env, all.slice(0, 15), reqLang) : all;
        return jsonNoCache({ items: locAll });
      }
      const matched = all.filter(t => {
        const tSurs = String(t.surnames || '').split(',').map(x => normSurnameStem(x)).filter(Boolean);
        if (!tSurs.length) return false;
        const surHit = qSurs.some(qs => tSurs.some(ts => ts === qs || (ts.length >= 4 && qs.length >= 4 && (ts.startsWith(qs) || qs.startsWith(ts)))));
        if (!surHit) return false;
        const tv = String(t.village || '').trim().toLowerCase();
        if (tv && village && !tv.includes(village) && !village.includes(tv)) return false;
        return true;
      });
      const localized = reqLang ? await localizeFbTopicsList(db, env, matched, reqLang) : matched;
      return jsonNoCache({ items: localized });
    }

    // GET /api/admin/fb-topics
    if (path === 'admin/fb-topics' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureFbTopicsTable(db);
      const res = await db.prepare('SELECT * FROM fb_topics ORDER BY id DESC LIMIT 500').all();
      return jsonNoCache({ items: res.results || [] });
    }

    // POST /api/admin/fb-topics/save (додати або оновити тему)
    if (path === 'admin/fb-topics/save' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureFbTopicsTable(db);
      const body = await request.json().catch(() => null);
      const id = Number(body?.id || 0);
      const title = String(body?.title || '').trim().slice(0, 240);
      const urlVal = String(body?.url || '').trim().slice(0, 600);
      const surnames = String(body?.surnames || '').trim().slice(0, 300);
      const village = String(body?.village || '').trim().slice(0, 120);
      const description = String(body?.description || '').trim().slice(0, 600);
      if (!title || !urlVal || !surnames) {
        return jsonNoCache({ error: 'Заповніть назву теми, посилання на Facebook та хоча б одне прізвище.' }, 400);
      }
      if (id > 0) {
        await db.prepare("UPDATE fb_topics SET title = ?, url = ?, surnames = ?, village = ?, description = ?, title_en = '', description_en = '', title_pl = '', description_pl = '' WHERE id = ?")
          .bind(title, urlVal, surnames, village, description, id).run();
      } else {
        await db.prepare('INSERT INTO fb_topics (title, url, surnames, village, description) VALUES (?, ?, ?, ?, ?)')
          .bind(title, urlVal, surnames, village, description).run();
        try {
          await notifySurnameSubscribers(db, env, url.origin, {
            surnamesStr: surnames,
            kind: 'surname_fb',
            title: `Нове обговорення у Facebook: ${title}`,
            body: `Прізвища: ${surnames}${village ? ' · ' + village : ''}${description ? '. ' + description.slice(0, 140) : ''}`,
            linkHash: urlVal
          });
        } catch (_) {}
      }
      const res = await db.prepare('SELECT * FROM fb_topics ORDER BY id DESC LIMIT 500').all();
      return jsonNoCache({ ok: true, items: res.results || [] });
    }

    // POST /api/admin/fb-topics/delete
    if (path === 'admin/fb-topics/delete' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureFbTopicsTable(db);
      const body = await request.json().catch(() => null);
      const id = Number(body?.id || 0);
      if (!id) return jsonNoCache({ error: 'Не вказано ID теми' }, 400);
      await db.prepare('DELETE FROM fb_topics WHERE id = ?').bind(id).run();
      const res = await db.prepare('SELECT * FROM fb_topics ORDER BY id DESC LIMIT 500').all();
      return jsonNoCache({ ok: true, items: res.results || [] });
    }

    // POST /api/admin/fb-topics/analyze (ШІ-розбір постів із букмарклета або вставленого тексту)
    if (path === 'admin/fb-topics/analyze' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureFbTopicsTable(db);
      const body = await request.json().catch(() => null);

      const cleanFbUrl = (u) => {
        const s = String(u || '').trim();
        if (!s) return '';
        try {
          const parsed = new URL(s);
          // Видаляємо трекінгові параметри Facebook, залишаючи тільки ідентифікатор посту якщо він у query
          const keep = new URLSearchParams();
          for (const k of ['story_fbid', 'id', 'fbid', 'multi_permalinks']) {
            if (parsed.searchParams.has(k)) keep.set(k, parsed.searchParams.get(k));
          }
          parsed.search = keep.toString() ? `?${keep.toString()}` : '';
          parsed.hash = '';
          return parsed.toString().replace(/\/+$/, '');
        } catch (_) {
          return s.split('?')[0].replace(/\/+$/, '');
        }
      };

      let rawPosts = Array.isArray(body?.posts) ? body.posts : [];
      if (!rawPosts.length && body?.rawText) {
        const rt = String(body.rawText || '').trim();
        // Перевіряємо, чи користувач вставив JSON із буфера букмарклета
        let parsedJson = null;
        if (rt.startsWith('{') || rt.startsWith('[')) {
          try { parsedJson = JSON.parse(rt); } catch (_) {}
        }
        if (parsedJson && Array.isArray(parsedJson.posts)) {
          rawPosts = parsedJson.posts;
        } else if (Array.isArray(parsedJson)) {
          rawPosts = parsedJson;
        } else {
          rawPosts = [{ url: String(body.url || '').trim(), text: rt }];
        }
      }

      if (!rawPosts.length) {
        return jsonNoCache({ error: 'Немає постів для аналізу. Передайте пости з букмарклета або вставте текст.' }, 400);
      }

      // Отримуємо існуючі URL, щоб автоматично пропустити дублікати
      const existingRes = await db.prepare('SELECT url FROM fb_topics').all();
      const existingUrls = new Set((existingRes.results || []).map(r => cleanFbUrl(r.url)).filter(Boolean));

      const deduped = [];
      const seenBatch = new Set();
      let skippedDuplicates = 0;
      for (const p of rawPosts.slice(0, 30)) {
        const urlClean = cleanFbUrl(p?.url || '');
        const textClean = String(p?.text || '').replace(/\s+/g, ' ').trim().slice(0, 1400);
        if (textClean.length < 25) continue;
        if (urlClean) {
          if (existingUrls.has(urlClean) || seenBatch.has(urlClean)) {
            skippedDuplicates++;
            continue;
          }
          seenBatch.add(urlClean);
        }
        deduped.push({ idx: deduped.length + 1, url: urlClean, text: textClean });
        if (deduped.length >= 20) break;
      }

      if (!deduped.length) {
        return jsonNoCache({
          ok: true,
          candidates: [],
          skippedDuplicates,
          ignoredCount: 0,
          message: skippedDuplicates > 0
            ? `Усі знайдені пости (${skippedDuplicates}) вже є в базі тем Facebook.`
            : 'Не знайдено постів із достатнім текстом для аналізу.'
        });
      }

      const systemPrompt = `Ти — архівіст-генеалог порталу Кам'янка Волоська (Жовківщина / Равщина, Львівщина: Кам'янка Волоська, Липник, Помлинів, Старе Село, Боброїди, Бишків, Березина, Крушина, Голе, Криве, Милява, Буди, Пільце).
Твоє завдання — проаналізувати список постів із Facebook-групи і виділити ТІЛЬКИ ті, що стосуються генеалогії, родоводів, пошуку предків, конкретних родин/прізвищ, старих сімейних фото або історії конкретних дворів/сіл.
Відсівай шум (привітання зі святами, загальні новини, меми, прохання про допомогу без прізвищ, рекламу).
Поверни СТРОГО JSON-об'єкт формату:
{
  "items": [
    {
      "idx": 1,
      "relevant": true,
      "title": "Коротка змістовна назва обговорення українською (до 105 символів)",
      "surnames": "Прізвища у називному відмінку однини через кому (напр.: Солтис, Сулим, Думич)",
      "village": "Назва села/присілка українською, якщо чітко згадано, або порожній рядок",
      "description": "1–2 короткі речення про суть обговорення, роки чи знайдені факти (до 220 символів)"
    }
  ]
}
Правила:
- Якщо пост НЕ стосується генеалогії або в ньому немає жодного прізвища — ставь "relevant": false.
- Прізвища нормалізуй до називного відмінка однини (замість "Солтисів" -> "Солтис", замість "Сулимів" -> "Сулим").
- Не вигадуй прізвищ чи сіл, яких немає в тексті посту.`;

      const userPrompt = 'Проаналізуй ці пости з Facebook-групи:\n\n' + deduped.map(p =>
        `=== ПОСТ #${p.idx} ===\nURL: ${p.url || '(не вказано)'}\nТЕКСТ: ${p.text}`
      ).join('\n\n');

      try {
        const ai = await callGeminiApi(env, {
          systemPrompt,
          userPrompt,
          jsonMode: true,
          temperature: 0.15,
          maxTokens: 3500
        });
        let parsed = null;
        try {
          parsed = JSON.parse(String(ai.text || '').replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim());
        } catch (_) {
          const m = String(ai.text || '').match(/\{[\s\S]*\}/);
          if (m) parsed = JSON.parse(m[0]);
        }
        const aiItems = Array.isArray(parsed?.items) ? parsed.items : [];
        const byIdx = new Map(deduped.map(p => [p.idx, p]));
        const candidates = [];
        let ignoredCount = 0;
        for (const it of aiItems) {
          const src = byIdx.get(Number(it?.idx || 0));
          if (!src) continue;
          const surnames = String(it?.surnames || '').trim().slice(0, 300);
          if (!it?.relevant || !surnames) {
            ignoredCount++;
            continue;
          }
          candidates.push({
            title: String(it.title || '').trim().slice(0, 240) || `Обговорення роду: ${surnames}`,
            url: src.url || 'https://www.facebook.com/groups/448332028280505',
            surnames,
            village: String(it.village || '').trim().slice(0, 120),
            description: String(it.description || '').trim().slice(0, 600),
            excerpt: src.text.slice(0, 180)
          });
        }
        return jsonNoCache({
          ok: true,
          candidates,
          skippedDuplicates,
          ignoredCount,
          analyzedCount: deduped.length,
          model: ai.model
        });
      } catch (err) {
        return jsonNoCache({ error: err?.message || 'Не вдалося проаналізувати пости через ШІ' }, err?.status || 422);
      }
    }

    // POST /api/admin/fb-topics/bulk-save (пакетне збереження підтверджених тем)
    if (path === 'admin/fb-topics/bulk-save' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureFbTopicsTable(db);
      const body = await request.json().catch(() => null);
      const list = Array.isArray(body?.items) ? body.items : [];
      if (!list.length) return jsonNoCache({ error: 'Не вибрано жодної теми для збереження' }, 400);

      const existingRes = await db.prepare('SELECT url FROM fb_topics').all();
      const existingUrls = new Set((existingRes.results || []).map(r => String(r.url || '').trim().replace(/\/+$/, '')));
      let addedCount = 0;
      for (const raw of list.slice(0, 50)) {
        const title = String(raw?.title || '').trim().slice(0, 240);
        const urlVal = String(raw?.url || '').trim().slice(0, 600);
        const surnames = String(raw?.surnames || '').trim().slice(0, 300);
        const village = String(raw?.village || '').trim().slice(0, 120);
        const description = String(raw?.description || '').trim().slice(0, 600);
        if (!title || !urlVal || !surnames) continue;
        const normU = urlVal.replace(/\/+$/, '');
        if (normU !== 'https://www.facebook.com/groups/448332028280505' && existingUrls.has(normU)) continue;
        existingUrls.add(normU);
        await db.prepare('INSERT INTO fb_topics (title, url, surnames, village, description) VALUES (?, ?, ?, ?, ?)')
          .bind(title, urlVal, surnames, village, description).run();
        addedCount++;
      }
      const res = await db.prepare('SELECT * FROM fb_topics ORDER BY id DESC LIMIT 500').all();
      return jsonNoCache({ ok: true, addedCount, items: res.results || [] });
    }

    // 0g. GET /api/auth/me (перевірка поточної сесії + публічний Google Client ID)
    if (path === 'auth/me' && request.method === 'GET') {
      const googleClientId = String((env && env.GOOGLE_CLIENT_ID) || '').trim();
      const [user, cfCfg] = await Promise.all([
        getAuthUser(request, env, db),
        getCloudflareConfig(db, env).catch(() => ({ beaconToken: '' }))
      ]);
      return jsonNoCache({ user, googleClientId, cfBeaconToken: cfCfg.beaconToken || '' });
    }

    // 0h. POST /api/auth/google (вхід через Google ID Token)
    if (path === 'auth/google' && request.method === 'POST') {
      const googleClientId = String((env && env.GOOGLE_CLIENT_ID) || '').trim();
      if (!googleClientId) {
        return jsonNoCache({ error: 'Вхід через Google ще не активовано (не задано GOOGLE_CLIENT_ID у Cloudflare Pages).' }, 503);
      }
      const body = await request.json().catch(() => null);
      const credential = String(body?.credential || '').trim();
      if (!credential) return jsonNoCache({ error: 'Відсутній токен Google' }, 400);

      // Верифікація ID-токена через офіційний Google endpoint
      const verifyResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      if (!verifyResp.ok) return jsonNoCache({ error: 'Недійсний токен Google. Спробуйте увійти ще раз.' }, 401);
      const gInfo = await verifyResp.json();
      if (gInfo.aud !== googleClientId) return jsonNoCache({ error: 'Токен видано для іншого додатку.' }, 401);
      if (gInfo.email_verified !== 'true' && gInfo.email_verified !== true) return jsonNoCache({ error: 'Email у Google-акаунті не підтверджено.' }, 401);

      const sub = String(gInfo.sub || '').trim();
      const email = String(gInfo.email || '').trim();
      const name = String(gInfo.name || email.split('@')[0] || 'Дослідник').trim().slice(0, 120);
      const picture = String(gInfo.picture || '').trim().slice(0, 400);
      if (!sub) return jsonNoCache({ error: 'Некоректний профіль Google' }, 401);

      await ensureCabinetTables(db);
      await db.prepare(`
        INSERT INTO users (google_sub, email, name, picture, last_login_at)
        VALUES (?, ?, ?, ?, datetime('now'))
        ON CONFLICT(google_sub) DO UPDATE SET
          email = excluded.email,
          name = excluded.name,
          picture = excluded.picture,
          last_login_at = datetime('now')
      `).bind(sub, email, name, picture).run();

      if (isOwnerEmail(email, env)) {
        await db.prepare("UPDATE users SET role = 'owner', is_blocked = 0, ai_vip = 1 WHERE google_sub = ?").bind(sub).run();
      } else if (email) {
        const inv = await db.prepare('SELECT email, role, admin_note, invited_by FROM user_role_invites WHERE LOWER(email) = LOWER(?)').bind(email).first();
        if (inv && ['admin', 'moderator'].includes(inv.role)) {
          await db.prepare(`
            UPDATE users SET role = ?, admin_note = CASE WHEN TRIM(admin_note) = '' THEN ? ELSE admin_note END WHERE google_sub = ?
          `).bind(inv.role, inv.admin_note || '', sub).run();
          await db.prepare('DELETE FROM user_role_invites WHERE LOWER(email) = LOWER(?)').bind(email).run();
          await logAudit(db, { email, name, role: inv.role }, 'invite_claimed', email, `Активовано попередньо призначену роль: ${inv.role}`);
        }
      }
      const userRow = await db.prepare('SELECT * FROM users WHERE google_sub = ?').bind(sub).first();
      const user = normalizeUserRecord(userRow, env);
      const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
      const token = await signSessionToken({ uid: user.id, exp }, getSessionSecret(env));
      const isHttps = url.protocol === 'https:';
      const cookie = `kv_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${isHttps ? '; Secure' : ''}`;
      return jsonWithCookie({ ok: true, user }, cookie);
    }

    // 0i. POST /api/auth/logout
    if (path === 'auth/logout' && request.method === 'POST') {
      const isHttps = url.protocol === 'https:';
      const cookie = `kv_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? '; Secure' : ''}`;
      return jsonWithCookie({ ok: true }, cookie);
    }

    // 0j. GET /api/cabinet (увесь особистий архів дослідника: обрані картки + усі нотатки + звернення)
    if (path === 'cabinet' && request.method === 'GET') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібен вхід у Кабінет дослідника' }, 401);
      await ensureErrorReportsTable(db);
      const token = String(request.headers.get('X-Reporter-Token') || '').trim().slice(0, 80);
      const repQuery = token
        ? db.prepare("SELECT * FROM error_reports WHERE user_id = ? OR (reporter_token != '' AND reporter_token = ?) ORDER BY id DESC LIMIT 100").bind(user.id, token).all()
        : db.prepare('SELECT * FROM error_reports WHERE user_id = ? ORDER BY id DESC LIMIT 100').bind(user.id).all();
      const [bRes, nRes, rRes] = await Promise.all([
        db.prepare('SELECT * FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC LIMIT 5000').bind(user.id).all(),
        db.prepare('SELECT * FROM user_notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1000').bind(user.id).all(),
        repQuery
      ]);
      return jsonNoCache({ user, bookmarks: bRes.results || [], notes: nRes.results || [], reports: rRes.results || [] });
    }

    // 0k. GET /api/cabinet/card?type=...&id=... (стан обраного та приватні нотатки конкретної картки)
    if (path === 'cabinet/card' && request.method === 'GET') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ authenticated: false, bookmark: null, notes: [] });
      const entryType = (url.searchParams.get('type') || 'birth').trim();
      const entryId = (url.searchParams.get('id') || '').trim();
      if (!entryId) return jsonNoCache({ authenticated: true, bookmark: null, notes: [] });
      const [bm, nRes] = await Promise.all([
        db.prepare('SELECT * FROM user_bookmarks WHERE user_id = ? AND entry_type = ? AND entry_id = ?').bind(user.id, entryType, entryId).first(),
        db.prepare('SELECT * FROM user_notes WHERE user_id = ? AND entry_type = ? AND entry_id = ? ORDER BY updated_at DESC').bind(user.id, entryType, entryId).all()
      ]);
      return jsonNoCache({ authenticated: true, bookmark: bm || null, notes: nRes.results || [] });
    }

    // 0l. POST /api/cabinet/bookmark (додати/оновити/видалити обрану картку)
    if (path === 'cabinet/bookmark' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб зберігати обрані картки' }, 401);
      const body = await request.json().catch(() => null);
      const entryType = String(body?.entryType || 'birth').trim().slice(0, 30);
      const entryId = String(body?.entryId || '').trim().slice(0, 60);
      if (!entryId) return jsonNoCache({ error: 'Не вказано ID картки' }, 400);

      if (body?.action === 'remove') {
        await db.prepare('DELETE FROM user_bookmarks WHERE user_id = ? AND entry_type = ? AND entry_id = ?').bind(user.id, entryType, entryId).run();
        return jsonNoCache({ ok: true, bookmark: null });
      }
      const personLabel = String(body?.personLabel || '').trim().slice(0, 200);
      const metaText = String(body?.metaText || '').trim().slice(0, 240);
      const hasTag = body?.tag !== undefined;
      const tag = hasTag ? String(body.tag || '').trim().slice(0, 60) : '';
      const validTreeStatuses = new Set(['', 'to_add', 'in_tree', 'verify', 'not_mine']);
      const hasTreeStatus = body?.treeStatus !== undefined;
      const rawTreeStatus = hasTreeStatus ? String(body.treeStatus || '').trim() : '';
      const treeStatus = validTreeStatuses.has(rawTreeStatus) ? rawTreeStatus : '';
      await db.prepare(`
        INSERT INTO user_bookmarks (user_id, entry_type, entry_id, person_label, meta_text, tag, tree_status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, entry_type, entry_id) DO UPDATE SET
          person_label = CASE WHEN excluded.person_label != '' THEN excluded.person_label ELSE user_bookmarks.person_label END,
          meta_text = CASE WHEN excluded.meta_text != '' THEN excluded.meta_text ELSE user_bookmarks.meta_text END,
          tag = CASE WHEN ? = 1 THEN excluded.tag ELSE user_bookmarks.tag END,
          tree_status = CASE WHEN ? = 1 THEN excluded.tree_status ELSE user_bookmarks.tree_status END
      `).bind(user.id, entryType, entryId, personLabel, metaText, tag, treeStatus, hasTag ? 1 : 0, hasTreeStatus ? 1 : 0).run();
      const bm = await db.prepare('SELECT * FROM user_bookmarks WHERE user_id = ? AND entry_type = ? AND entry_id = ?').bind(user.id, entryType, entryId).first();
      return jsonNoCache({ ok: true, bookmark: bm });
    }

    // 0m. POST /api/cabinet/note (додати або відредагувати приватну нотатку)
    if (path === 'cabinet/note' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Увійдіть через Google, щоб додавати приватні нотатки' }, 401);
      const body = await request.json().catch(() => null);
      const noteText = String(body?.noteText || '').trim().slice(0, 4000);
      if (!noteText) return jsonNoCache({ error: 'Текст нотатки не може бути порожнім' }, 400);
      const fieldKey = String(body?.fieldKey || 'general').trim().slice(0, 40);
      const noteId = parseInt(body?.id, 10);

      if (noteId) {
        await db.prepare(`
          UPDATE user_notes SET field_key = ?, note_text = ?, updated_at = datetime('now')
          WHERE id = ? AND user_id = ?
        `).bind(fieldKey, noteText, noteId, user.id).run();
        const updated = await db.prepare('SELECT * FROM user_notes WHERE id = ? AND user_id = ?').bind(noteId, user.id).first();
        return jsonNoCache({ ok: true, note: updated });
      }
      const entryType = String(body?.entryType || 'birth').trim().slice(0, 30);
      const entryId = String(body?.entryId || '').trim().slice(0, 60);
      const personLabel = String(body?.personLabel || '').trim().slice(0, 200);
      if (!entryId) return jsonNoCache({ error: 'Не вказано ID картки' }, 400);
      const res = await db.prepare(`
        INSERT INTO user_notes (user_id, entry_type, entry_id, person_label, field_key, note_text)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(user.id, entryType, entryId, personLabel, fieldKey, noteText).run();
      const created = await db.prepare('SELECT * FROM user_notes WHERE id = ? AND user_id = ?').bind(res?.meta?.last_row_id || 0, user.id).first();
      return jsonNoCache({ ok: true, note: created });
    }

    // 0n. POST /api/cabinet/note/delete (видалити приватну нотатку)
    if (path === 'cabinet/note/delete' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      const body = await request.json().catch(() => null);
      const noteId = parseInt(body?.id, 10);
      if (!noteId) return jsonNoCache({ error: 'Не вказано ID нотатки' }, 400);
      await db.prepare('DELETE FROM user_notes WHERE id = ? AND user_id = ?').bind(noteId, user.id).run();
      return jsonNoCache({ ok: true });
    }

    // 0a. POST /api/report-error (користувацьке повідомлення про помилку в картці)
    if (path === 'report-error' && request.method === 'POST') {
      const _blkUser = await getAuthUser(request, env, db); if (_blkUser?.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);
      // Антиспам honeypot: якщо приховане поле заповнене ботом — тихо повертаємо ok
      if (body.hp && String(body.hp).trim() !== '') {
        return jsonNoCache({ ok: true, id: 0 });
      }
      const message = String(body.message || '').trim().slice(0, 2000);
      if (message.length < 3) {
        return jsonNoCache({ error: 'Опишіть, будь ласка, що саме потрібно виправити (мінімум 3 символи)' }, 400);
      }
      const entryType = String(body.entryType || 'birth').trim().slice(0, 30);
      const entryId = String(body.entryId || '').trim().slice(0, 60);
      const personLabel = String(body.personLabel || '').trim().slice(0, 200);
      const pageUrl = String(body.pageUrl || '').trim().slice(0, 400);
      const category = String(body.category || 'Інше').trim().slice(0, 80);
      let user = null;
      try { user = await getAuthUser(request, env, db); } catch (_) {}
      const userId = user?.id ? Number(user.id) : 0;
      const reporterEmail = String(user?.email || '').trim().slice(0, 160);
      const reporterPicture = String(user?.picture || '').trim().slice(0, 400);
      const reporterName = (String(body.reporterName || '').trim() || String(user?.name || '').trim()).slice(0, 120);
      const reporterContact = (String(body.reporterContact || '').trim() || reporterEmail).slice(0, 160);
      const reporterToken = String(body.reporterToken || request.headers.get('X-Reporter-Token') || '').trim().slice(0, 80);

      await ensureErrorReportsTable(db);
      const res = await db.prepare(`
        INSERT INTO error_reports (entry_type, entry_id, person_label, page_url, category, message, reporter_name, reporter_contact, user_id, reporter_email, reporter_picture, reporter_token)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(entryType, entryId, personLabel, pageUrl, category, message, reporterName, reporterContact, userId, reporterEmail, reporterPicture, reporterToken).run();

      return jsonNoCache({ ok: true, id: res?.meta?.last_row_id || 1 });
    }

    // 0a2. GET /api/my-reports (звернення поточного користувача або гостя за токеном браузера)
    if (path === 'my-reports' && request.method === 'GET') {
      let user = null;
      try { user = await getAuthUser(request, env, db); } catch (_) {}
      const token = String(request.headers.get('X-Reporter-Token') || url.searchParams.get('token') || '').trim().slice(0, 80);
      if (!user && !token) {
        return jsonNoCache({ items: [], unread: [] });
      }
      await ensureErrorReportsTable(db);
      let rows;
      if (user && token) {
        rows = await db.prepare("SELECT * FROM error_reports WHERE user_id = ? OR (reporter_token != '' AND reporter_token = ?) ORDER BY id DESC LIMIT 100").bind(user.id, token).all();
      } else if (user) {
        rows = await db.prepare('SELECT * FROM error_reports WHERE user_id = ? ORDER BY id DESC LIMIT 100').bind(user.id).all();
      } else {
        rows = await db.prepare("SELECT * FROM error_reports WHERE reporter_token = ? ORDER BY id DESC LIMIT 100").bind(token).all();
      }
      const items = rows.results || [];
      const unreadReports = items.filter(it =>
        !it.user_notified_at &&
        (it.status === 'fixed' || it.status === 'rejected' || (it.status === 'in_progress' && String(it.admin_note || '').trim() !== ''))
      ).map(it => ({ ...it, kind: 'report' }));
      let unreadMemories = [];
      try {
        await ensureMemoriesTable(db);
        const conds = [];
        const binds = [];
        if (user?.id) { conds.push('user_id = ?'); binds.push(user.id); }
        if (user?.email) { conds.push("(author_contact != '' AND LOWER(TRIM(author_contact)) = LOWER(?))"); binds.push(user.email); }
        if (token) { conds.push("(reporter_token != '' AND reporter_token = ?)"); binds.push(token); }
        if (conds.length) {
          const mRows = await db.prepare(`
            SELECT id, target_type, target_id, person_name, surname, village, house, story, status, author_reply, reviewed_at, user_notified_at, profile_hash
            FROM descendant_memories
            WHERE (${conds.join(' OR ')})
              AND (user_notified_at IS NULL OR user_notified_at = '')
              AND status IN ('approved', 'rejected')
            ORDER BY id DESC LIMIT 30
          `).bind(...binds).all();
          unreadMemories = await Promise.all((mRows.results || []).map(async m => ({
            ...m,
            kind: 'memory',
            resolved_hash: await resolveMemoryProfileHash(db, m)
          })));
        }
      } catch (_) {}
      return jsonNoCache({ items, unread: [...unreadMemories, ...unreadReports] });
    }

    // 0a3. POST /api/my-reports/ack (позначити сповіщення про опрацьовані звернення як переглянуті)
    if (path === 'my-reports/ack' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      let user = null;
      try { user = await getAuthUser(request, env, db); } catch (_) {}
      const token = String(body?.reporterToken || request.headers.get('X-Reporter-Token') || '').trim().slice(0, 80);
      const ids = Array.isArray(body?.ids) ? body.ids.map(x => parseInt(x, 10)).filter(x => x > 0).slice(0, 50) : [];
      const memoryIds = Array.isArray(body?.memoryIds) ? body.memoryIds.map(x => parseInt(x, 10)).filter(x => x > 0).slice(0, 50) : [];
      if ((!ids.length && !memoryIds.length) || (!user && !token)) {
        return jsonNoCache({ ok: true, updated: 0 });
      }
      let updated = 0;
      if (ids.length) {
        await ensureErrorReportsTable(db);
        for (const id of ids) {
          let res;
          if (user && token) {
            res = await db.prepare("UPDATE error_reports SET user_notified_at = datetime('now') WHERE id = ? AND (user_id = ? OR (reporter_token != '' AND reporter_token = ?))").bind(id, user.id, token).run();
          } else if (user) {
            res = await db.prepare("UPDATE error_reports SET user_notified_at = datetime('now') WHERE id = ? AND user_id = ?").bind(id, user.id).run();
          } else {
            res = await db.prepare("UPDATE error_reports SET user_notified_at = datetime('now') WHERE id = ? AND reporter_token = ?").bind(id, token).run();
          }
          if (res?.meta?.changes) updated += res.meta.changes;
        }
      }
      if (memoryIds.length) {
        await ensureMemoriesTable(db);
        const conds = [];
        const baseBinds = [];
        if (user?.id) { conds.push('user_id = ?'); baseBinds.push(user.id); }
        if (user?.email) { conds.push("(author_contact != '' AND LOWER(TRIM(author_contact)) = LOWER(?))"); baseBinds.push(user.email); }
        if (token) { conds.push("(reporter_token != '' AND reporter_token = ?)"); baseBinds.push(token); }
        if (conds.length) {
          for (const mid of memoryIds) {
            const res = await db.prepare(`UPDATE descendant_memories SET user_notified_at = datetime('now') WHERE id = ? AND (${conds.join(' OR ')})`).bind(mid, ...baseBinds).run();
            if (res?.meta?.changes) updated += res.meta.changes;
          }
        }
      }
      return jsonNoCache({ ok: true, updated });
    }

    // 0a3b. GET & POST /api/cabinet/profile (профіль дослідника та підписки на сповіщення)
    if (path === 'cabinet/profile' && request.method === 'GET') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      return jsonNoCache({ user, emailServiceConfigured: Boolean(env && env.RESEND_API_KEY) });
    }

    if (path === 'cabinet/profile' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      const body = await request.json().catch(() => ({}));
      const displayName = String(body.display_name ?? user.display_name ?? '').trim().slice(0, 80);
      let customAvatar = String(body.custom_avatar ?? user.custom_avatar ?? '').trim();
      if (customAvatar) {
        const validPreset = /^initial:#[0-9a-fA-F]{6}$/.test(customAvatar);
        const validDataUrl = /^data:image\/(jpeg|jpg|png|webp);base64,/.test(customAvatar) && customAvatar.length <= 120000;
        if (!validPreset && !validDataUrl) {
          return jsonNoCache({ error: 'Непідтримуваний формат або занадто великий розмір аватара (макс. ~90 КБ).' }, 400);
        }
      }
      const researchSurnames = String(body.research_surnames ?? user.research_surnames ?? '').trim().slice(0, 400);
      const researchVillages = String(body.research_villages ?? user.research_villages ?? '').trim().slice(0, 300);
      const contactLink = String(body.contact_link ?? user.contact_link ?? '').trim().slice(0, 200);
      const subSiteNews = body.sub_site_news === undefined ? user.sub_site_news : (body.sub_site_news ? 1 : 0);
      const subTreeUpdates = body.sub_tree_updates === undefined ? user.sub_tree_updates : (body.sub_tree_updates ? 1 : 0);
      const subBookmarksUpdates = body.sub_bookmarks_updates === undefined ? user.sub_bookmarks_updates : (body.sub_bookmarks_updates ? 1 : 0);
      const subSurnameActivity = body.sub_surname_activity === undefined ? user.sub_surname_activity : (body.sub_surname_activity ? 1 : 0);
      const emailEnabled = body.email_enabled === undefined ? user.email_enabled : (body.email_enabled ? 1 : 0);

      await db.prepare(`
        UPDATE users SET
          display_name = ?,
          custom_avatar = ?,
          research_surnames = ?,
          research_villages = ?,
          contact_link = ?,
          sub_site_news = ?,
          sub_tree_updates = ?,
          sub_bookmarks_updates = ?,
          sub_surname_activity = ?,
          email_enabled = ?
        WHERE id = ?
      `).bind(
        displayName, customAvatar, researchSurnames, researchVillages, contactLink,
        subSiteNews, subTreeUpdates, subBookmarksUpdates, subSurnameActivity, emailEnabled,
        user.id
      ).run();
      const updated = await db.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
      return jsonNoCache({ ok: true, user: normalizeUserRecord(updated, env) });
    }

    // 0a3b2. POST /api/cabinet/gedcom-match, gedcom-apply, gedcom-contribute (v25.41.0 GEDCOM Smart Matcher v2)
    if (path === 'cabinet/gedcom-match' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      const body = await request.json().catch(() => ({}));
      const persons = Array.isArray(body.persons) ? body.persons.slice(0, 120) : [];
      const lang = ['en', 'pl', 'ua'].includes(String(body.lang || '').toLowerCase()) ? String(body.lang).toLowerCase() : 'ua';
      const knownKeys = new Set(Array.isArray(body.knownKeys) ? body.knownKeys.map(x => String(x || '').toLowerCase()) : []);
      if (!persons.length) return jsonNoCache({ matches: [], discoveries: [], reverseSuggestions: [] });

      const cleanHomoglyphs = s => /[А-Яа-яІіЇїЄєҐґ]/.test(String(s || ''))
        ? String(s).replace(/i/g, 'і').replace(/I/g, 'І')
        : String(s || '');
      const stripParens = s => {
        let out = String(s || ''), prev = '';
        while (out !== prev) { prev = out; out = out.replace(/\([^()]*\)/g, ' '); }
        return out.replace(/\s+/g, ' ').trim();
      };
      const norm = s => cleanHomoglyphs(stripParens(s)).trim().toLowerCase()
        .replace(/[’'`"ʼ?]/g, '').replace(/ї/g, 'і').replace(/є/g, 'е').replace(/ґ/g, 'г').replace(/\s+/g, ' ');
      const firstWord = s => (norm(s).split(/[ /\-]+/)[0] || '');

      const GIVEN_CANON = {
        'анна': 'ганна', 'anna': 'ганна', 'hanna': 'ганна',
        'парасковія': 'параскевія', 'параскева': 'параскевія', 'пракседа': 'параскевія', 'параска': 'параскевія',
        'теодор': 'федір', 'теодорій': 'федір', 'федор': 'федір', 'theodor': 'федір',
        'стефан': 'степан', 'stephan': 'степан', 'stefan': 'степан',
        'ян': 'іван', 'johann': 'іван', 'jan': 'іван', 'иван': 'іван',
        'явдоха': 'евдокія', 'евдокія': 'евдокія', 'авдотья': 'евдокія',
        'йосиф': 'йосип', 'осип': 'йосип', 'іосиф': 'йосип',
        'пелагея': 'пелагія', 'палажка': 'пелагія',
        'елена': 'олена', 'гелена': 'олена',
        'татьяна': 'тетяна', 'таня': 'тетяна',
        'григорий': 'григорій', 'грицько': 'григорій',
        'ксения': 'оксана', 'ксенія': 'оксана',
        'прокіп': 'прокопій', 'прокоп': 'прокопій',
        'фома': 'тома', 'матеуш': 'матвій', 'павел': 'павло',
        'александр': 'олександр', 'володимр': 'володимир',
        'марина': 'марія', 'maria': 'марія', 'георгій': 'юрій',
        'феодосія': 'федора', 'агафія': 'гафія'
      };
      const canonGiven = s => {
        const fw = firstWord(s);
        return GIVEN_CANON[fw] || fw;
      };
      const nameMatches = (a, b) => {
        const ca = canonGiven(a), cb = canonGiven(b);
        if (!ca || !cb) return 0;
        if (ca === cb) return 30;
        if (ca.length >= 3 && cb.length >= 3 && (ca.startsWith(cb.slice(0, 3)) || cb.startsWith(ca.slice(0, 3)))) return 22;
        return 0;
      };
      const surnameMatches = (variants, dbSur) => {
        const ds = norm(dbSur);
        if (!ds) return 0;
        for (const v of variants) {
          const nv = norm(v);
          if (!nv) continue;
          if (ds === nv) return 40;
          if (nv.length >= 4 && ds.length >= 4 && (ds.startsWith(nv.slice(0, 4)) || nv.startsWith(ds.slice(0, 4)))) return 30;
        }
        return 0;
      };
      const parseDbDate = s => {
        const m = String(s || '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
        return m ? { y: Number(m[3]), m: Number(m[2]), d: Number(m[1]) } : null;
      };
      const capWord = s => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';

      // Localized strings helper for UA/EN/PL
      const L = lang === 'en' ? {
        nameSur: 'surname & name', yr: 'year', exactDate: 'exact date', estYr: 'est. year',
        father: 'father', mother: 'mother', maidenM: 'mother maiden', house: 'house #', houseCont: 'house ~1850 continuity:',
        deathYr: 'death year', marrYr: 'marriage year',
        eExactBirth: 'Exact birth date:', eVillage: 'Village:', eMaiden: "Mother's maiden surname:",
        eFather: 'Father:', eHasDeath: 'Death record exists in DB', eHasGrave: 'Grave photo exists in DB',
        eDeathDate: 'Death date:', eAge: 'Age:', eMarrDate: 'Marriage date:',
        fDeath: 'Death:', fMarr: 'Marriage:', fSpouse: 'spouse', fBirth: 'Exact birth date:',
        fNote: 'Family note:', fPrefix: 'From family tree (GEDCOM):',
        sibFor: 'Sibling of', sibFa: 'father:', sibMo: 'mother:'
      } : (lang === 'pl' ? {
        nameSur: 'nazwisko i imię', yr: 'rok', exactDate: 'dokładna data', estYr: 'ok. rok',
        father: 'ojciec', mother: 'matka', maidenM: 'panieńskie matki', house: 'dom nr', houseCont: 'ciągłość domu ~1850:',
        deathYr: 'rok zgonu', marrYr: 'rok ślubu',
        eExactBirth: 'Dokładna data ur.:', eVillage: 'Wieś:', eMaiden: 'Nazwisko panieńskie matki:',
        eFather: 'Ojciec:', eHasDeath: 'W bazie jest akt zgonu', eHasGrave: 'W bazie jest zdjęcie nagrobka',
        eDeathDate: 'Data zgonu:', eAge: 'Wiek:', eMarrDate: 'Data ślubu:',
        fDeath: 'Zgon:', fMarr: 'Ślub:', fSpouse: 'małżonek', fBirth: 'Dokładna data ur.:',
        fNote: 'Notatka rodzinna:', fPrefix: 'Z drzewa rodzinnego (GEDCOM):',
        sibFor: 'Rodzeństwo dla', sibFa: 'ojciec:', sibMo: 'matka:'
      } : {
        nameSur: 'прізвище та ім’я', yr: 'рік', exactDate: 'точна дата', estYr: 'ор. рік',
        father: 'батько', mother: 'мати', maidenM: 'дівоче мат.', house: 'буд. №', houseCont: 'спадковість будинку ~1850:',
        deathYr: 'рік смерті', marrYr: 'рік шлюбу',
        eExactBirth: 'Точна дата нар.:', eVillage: 'Село:', eMaiden: 'Дівоче прізвище матері:',
        eFather: 'Батько:', eHasDeath: 'Є запис про смерть у базі', eHasGrave: 'Є фото пам’ятника на цвинтарі',
        eDeathDate: 'Дата смерті:', eAge: 'Вік:', eMarrDate: 'Дата шлюбу:',
        fDeath: 'Смерть:', fMarr: 'Шлюб:', fSpouse: 'подружжя', fBirth: 'Точна дата народження:',
        fNote: 'Родинна примітка:', fPrefix: 'Із родинного дерева (GEDCOM):',
        sibFor: 'Брат/сестра для', sibFa: 'батько:', sibMo: 'мати:'
      });

      // 1. Collect all unique surname query variants in this batch (avoids SQLite Cyrillic LOWER()/LIKE bug!)
      const querySurnamesSet = new Set();
      const postMarrSurnamesSet = new Set();
      const normalizedPersons = persons.map(gp => {
        const rawList = [gp.surname, ...(Array.isArray(gp.surnameVariants) ? gp.surnameVariants : [])];
        const variants = [];
        for (const rawS of rawList) {
          const cleaned = cleanHomoglyphs(stripParens(rawS)).trim();
          if (cleaned.length < 2) continue;
          for (const part of cleaned.split('/')) {
            const p = part.trim();
            if (p.length >= 2 && !variants.includes(p)) variants.push(p);
          }
        }
        const clipped = variants.slice(0, 4);
        for (const v of clipped) {
          for (const gv of expandSurnameGenderForms(v)) {
            querySurnamesSet.add(gv);
            querySurnamesSet.add(capWord(gv));
            postMarrSurnamesSet.add(gv);
            postMarrSurnamesSet.add(capWord(gv));
          }
        }
        // Married-surname logic for women (v25.66.0): for deaths & remarriages, search husband's surname + maiden
        const marriedSurnames = [];
        if (isFemalePerson(gp.sex, gp.name) && gp.spouseName) {
          const spList = String(gp.spouseName).split(/[,;]+/);
          for (const spItem of spList) {
            const spSur = extractSpouseSurnameFromText(cleanHomoglyphs(spItem));
            if (spSur && spSur.length >= 2) {
              for (const gv of expandSurnameGenderForms(spSur)) {
                if (!marriedSurnames.some(x => x.toLowerCase() === gv.toLowerCase())) marriedSurnames.push(gv);
                postMarrSurnamesSet.add(gv);
                postMarrSurnamesSet.add(capWord(gv));
              }
            }
          }
        }
        const postMarrVariants = [...marriedSurnames, ...clipped.flatMap(v => expandSurnameGenderForms(v))].filter((v, idx, arr) => arr.findIndex(x => x.toLowerCase() === v.toLowerCase()) === idx);
        return { gp, variants: clipped, postMarrVariants, marriedSurnames };
      });

      const querySurnames = [...querySurnamesSet];
      const postMarrQuerySurnames = [...postMarrSurnamesSet];
      const birthsBySur = new Map();
      const deathsBySur = new Map();
      const marriagesBySur = new Map();
      const addToMap = (map, key, row) => {
        if (!key) return;
        let arr = map.get(key);
        if (!arr) { arr = []; map.set(key, arr); }
        arr.push(row);
      };

      // 2. Batch SQL queries in chunks of <= 60 params (safe under D1's 100-param limit)
      const needsDeaths = normalizedPersons.some(x => Number(x.gp.deathYear || 0) > 1750 && Number(x.gp.deathYear || 0) < 1960);
      const needsMarriages = normalizedPersons.some(x => Number(x.gp.marriageYear || 0) > 1750 && Number(x.gp.marriageYear || 0) < 1960);

      for (let i = 0; i < querySurnames.length; i += 60) {
        const chunk = querySurnames.slice(i, i + 60);
        const ph = chunk.map(() => '?').join(',');
        try {
          const br = await db.prepare(`
            SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, marriage_ids, death_ids, grave_ids
            FROM births
            WHERE surname IN (${ph})
          `).bind(...chunk).all();
          for (const r of (br.results || [])) addToMap(birthsBySur, norm(r.surname), r);
        } catch (_) {}
      }

      if (needsDeaths || needsMarriages) {
        for (let i = 0; i < postMarrQuerySurnames.length; i += 60) {
          const chunk = postMarrQuerySurnames.slice(i, i + 60);
          const ph = chunk.map(() => '?').join(',');
          if (needsDeaths) {
            try {
              const dr = await db.prepare(`
                SELECT id, name, surname, death_date, year, village, house, age, birth_ids, marriage_ids, grave_ids
                FROM deaths
                WHERE surname IN (${ph})
              `).bind(...chunk).all();
              for (const r of (dr.results || [])) addToMap(deathsBySur, norm(r.surname), r);
            } catch (_) {}
          }
          if (needsMarriages) {
            try {
              const mrG = await db.prepare(`
                SELECT id, marriage_date, year, groom_name, groom_surname, groom_village, groom_house, groom_father_name, groom_birth_id, bride_name, bride_surname
                FROM marriages
                WHERE groom_surname IN (${ph})
              `).bind(...chunk).all();
              for (const r of (mrG.results || [])) addToMap(marriagesBySur, norm(r.groom_surname), { ...r, _role: 'groom' });
              const mrB = await db.prepare(`
                SELECT id, marriage_date, year, bride_name, bride_surname, bride_village, bride_house, bride_father_name, bride_birth_id, groom_name, groom_surname
                FROM marriages
                WHERE bride_surname IN (${ph})
              `).bind(...chunk).all();
              for (const r of (mrB.results || [])) addToMap(marriagesBySur, norm(r.bride_surname), { ...r, _role: 'bride' });
            } catch (_) {}
          }
        }
      }

      const matches = [];
      const discoveriesMap = new Map();
      const reverseSuggestions = [];

      const extractAnyYr = (v) => {
        const m = String(v || '').match(/(1[7-9]\d{2}|20[0-2]\d)/);
        return m ? parseInt(m[1], 10) : 0;
      };

      // 3. Score each GEDCOM person against in-memory candidate buckets
      for (const { gp, variants, postMarrVariants } of normalizedPersons) {
        if (!variants.length) continue;
        const bYear = Number(gp.birthYear || 0) || extractAnyYr(gp.birthDate);
        const bMonth = Number(gp.birthMonth || 0) || 0;
        const bDay = Number(gp.birthDay || 0) || 0;
        const estYear = Number(gp.estBirthYear || 0) || 0;
        const dYear = Number(gp.deathYear || 0) || extractAnyYr(gp.deathDate);
        const mYear = Number(gp.marriageYear || 0) || extractAnyYr(gp.marriageDate);
        // Hard privacy & archive-era guard (1784-1938): never match living or post-1938 persons
        if (bYear >= 1939 || (!bYear && estYear >= 1939)) continue;
        if (!bYear && mYear >= 1965) continue;
        const gName = String(gp.name || '').trim();
        const gFather = String(gp.fatherName || '').trim();
        const gMother = String(gp.motherName || '').trim();
        const gMotherMaiden = String(gp.motherMaiden || '').trim();
        const gVillage = String(gp.village || '').trim();
        const gHouse = String(gp.house || '').trim();

        let best = null;

        // 3a. Match against births
        const seenBirthIds = new Set();
        for (const v of variants) {
          const bucket = birthsBySur.get(norm(v)) || [];
          for (const row of bucket) {
            if (seenBirthIds.has(row.id)) continue;
            seenBirthIds.add(row.id);
            const nSc = nameMatches(gName, row.name);
            if (!nSc) continue;
            let sc = 40 + nSc;
            let exactDateHit = false;
            let exactDateConflict = false;
            let fatherMatched = false;
            let motherMatched = false;
            let maidenMatched = false;
            const reasons = [L.nameSur];
            const ry = Number(row.year || 0);
            // Chronological sanity guards: impossible marriage age or lifespan
            if (mYear && ry && (mYear - ry < 13 || mYear - ry > 70)) continue;
            if (dYear && ry && (dYear < ry || dYear - ry > 110)) continue;
            if (bYear && ry) {
              const diff = Math.abs(ry - bYear);
              if (diff > 4) continue;
              if (diff === 0) {
                sc += 20; reasons.push(`${L.yr} ${ry}`);
                const dbD = parseDbDate(row.birth_date);
                if (bMonth && bDay && dbD) {
                  if (dbD.m === bMonth && dbD.d === bDay) {
                    sc += 15; exactDateHit = true; reasons.push(L.exactDate);
                  } else {
                    const dayDiff = Math.abs(Date.UTC(ry, dbD.m - 1, dbD.d) - Date.UTC(bYear, bMonth - 1, bDay)) / 86400000;
                    if (dayDiff > 14) {
                      sc -= 25; // Direct exact birth date conflict (>14 days, outside Julian/Gregorian shift)
                      exactDateConflict = true;
                    }
                  }
                }
              } else if (diff === 1) {
                sc += 16; reasons.push(`${L.yr} ±1 (${ry})`);
                const dbD1 = parseDbDate(row.birth_date);
                if (bMonth && bDay && dbD1) {
                  const dayDiff1 = Math.abs(Date.UTC(ry, dbD1.m - 1, dbD1.d) - Date.UTC(bYear, bMonth - 1, bDay)) / 86400000;
                  if (dayDiff1 > 14) { sc -= 25; exactDateConflict = true; }
                }
              }
              else if (diff === 2) { sc += 12; reasons.push(`${L.yr} ±2 (${ry})`); }
              else if (diff === 3) { sc += 7; reasons.push(`${L.yr} ±3 (${ry})`); }
              else { sc += 3; }
            } else if (estYear && ry) {
              const diff = Math.abs(ry - estYear);
              if (diff > 12) continue;
              if (diff <= 5) { sc += 8; reasons.push(`${L.estYr} ${ry}`); }
            }
            if (gFather && row.father_name) {
              if (nameMatches(gFather, row.father_name) >= 22) {
                sc += 14; fatherMatched = true; reasons.push(`${L.father} ${row.father_name}`);
              } else {
                sc -= 28; // Direct father name conflict penalty
              }
            } else if (gFather && !row.father_name && row.mother_maiden && surnameMatches([row.surname], row.mother_maiden) >= 30) {
              sc -= 15; // GEDCOM has explicit father, but portal record is illegitimate (mother's maiden surname)
            }
            if (gMother && row.mother_name) {
              if (nameMatches(gMother, row.mother_name) >= 22) {
                sc += 10; motherMatched = true; reasons.push(`${L.mother} ${row.mother_name}`);
              } else {
                sc -= 20; // Direct mother name conflict penalty
              }
            }
            if (gMotherMaiden && row.mother_maiden) {
              if (surnameMatches([gMotherMaiden], row.mother_maiden) >= 30) {
                sc += 10; maidenMatched = true; reasons.push(`${L.maidenM} ${row.mother_maiden}`);
              } else {
                sc -= 25; // Direct mother's maiden surname conflict penalty
              }
            }
            const directVilMatchB = Boolean(gVillage && row.village && norm(row.village).includes(norm(gVillage).slice(0, 4)));
            if (directVilMatchB) {
              sc += 8; reasons.push(row.village);
              if (gHouse && row.house && gHouse === String(row.house).trim()) {
                sc += 8; reasons.push(`${L.house}${row.house}`);
              }
            } else if (gVillage && row.village) {
              const hcB = evaluateHouseContinuity(gVillage, gHouse, bYear || dYear || mYear || estYear, row.village, row.house, ry);
              if (hcB?.level === 'exact_or_adjacent') { sc += 14; reasons.push(`${L.houseCont} ${row.village} ${L.house}${row.house}`); }
              else if (hcB?.level === 'same_hamlet') { sc += 8; reasons.push(`${L.houseCont} ${row.village}`); }
              else if (hcB?.level === 'parish_split_no_house') { sc += 5; reasons.push(row.village); }
              else if (!norm(gVillage).includes('кам') && !norm(row.village).includes('кам')) {
                sc -= 10; // Distinct specific villages with no historical parish-split continuity
              }
            } else if (gHouse && row.house && gHouse === String(row.house).trim()) {
              sc += 8; reasons.push(`${L.house}${row.house}`);
            }
            // Outside-parish village cap without exact DD.MM.YYYY date
            if (gp.isKamianka === false && gVillage && !exactDateHit) {
              sc = Math.min(sc, 78);
            }
            if (bYear && ry) {
              const yrDiffCap = Math.abs(ry - bYear);
              if (yrDiffCap === 1) sc = Math.min(sc, 85);
              else if (yrDiffCap >= 2) sc = Math.min(sc, 75);
            }
            if (exactDateConflict) {
              sc = Math.min(sc, 70);
            }
            sc = Math.min(100, sc);
            const minReq = (!bYear && !estYear && !gVillage && !gHouse && !gMotherMaiden) ? 82 : 72;
            const hasBridge = Boolean(exactDateHit || fatherMatched || motherMatched || maidenMatched);
            if (reasons.length >= 2 && sc >= minReq && (!best || sc > best.score)) {
              best = { entry_type: 'birth', row, score: sc, reasons, hasBridge };
            }
          }
        }

        // 3b. Fallback to deaths if no strong birth match OR birth match has no parent/exact-date bridge (v25.60.0)
        const birthUnbridgedForDeath = Boolean(best && best.entry_type === 'birth' && !best.hasBridge);
        if ((!best || best.score < 80 || birthUnbridgedForDeath) && dYear > 1750 && dYear < 1960) {
          const parseDeathAgeYears = (ageStr) => {
            const s = String(ageStr || '').trim().toLowerCase();
            if (!s) return null;
            if (/міс|мес|тиж|нед|дн|год\.?\s*0|нов|немов/.test(s) && !/\d+\s*(р|л|г|y|lat)/.test(s)) return 0;
            const m = s.match(/(\d+(?:[.,]\d+)?)/);
            return m ? parseFloat(m[1].replace(',', '.')) : null;
          };
          const seenDeathIds = new Set();
          for (const v of (postMarrVariants || variants)) {
            const bucket = deathsBySur.get(norm(v)) || [];
            for (const row of bucket) {
              if (seenDeathIds.has(row.id)) continue;
              seenDeathIds.add(row.id);
              const nSc = nameMatches(gName, row.name);
              if (!nSc) continue;
              const ry = Number(row.year || 0);
              if (!ry || Math.abs(ry - dYear) > 2) continue;
              const dbAgeY = parseDeathAgeYears(row.age);
              if (bYear > 1600 && dbAgeY !== null) {
                const estAge = ry - bYear;
                if (estAge >= 0 && Math.abs(dbAgeY - estAge) > 12) continue;
              }
              let sc = 40 + nSc + (ry === dYear ? 22 : 14);
              const reasons = [L.nameSur, `${L.deathYr} ${ry}`];
              if (bYear > 1600 && dbAgeY !== null && Math.abs(dbAgeY - (ry - bYear)) <= 3) { sc += 6; }
              const directVilMatchD = Boolean(gVillage && row.village && norm(row.village).includes(norm(gVillage).slice(0, 4)));
              if (directVilMatchD) {
                sc += 8; reasons.push(row.village);
                if (gHouse && row.house && gHouse === String(row.house).trim()) { sc += 8; reasons.push(`${L.house}${row.house}`); }
              } else if (gVillage && row.village) {
                const hcD = evaluateHouseContinuity(gVillage, gHouse, dYear || bYear || mYear, row.village, row.house, ry);
                if (hcD?.level === 'exact_or_adjacent') { sc += 14; reasons.push(`${L.houseCont} ${row.village} ${L.house}${row.house}`); }
                else if (hcD?.level === 'same_hamlet') { sc += 8; reasons.push(`${L.houseCont} ${row.village}`); }
                else if (hcD?.level === 'parish_split_no_house') { sc += 5; reasons.push(row.village); }
              } else if (gHouse && row.house && gHouse === String(row.house).trim()) {
                sc += 8; reasons.push(`${L.house}${row.house}`);
              }
              if (gp.isKamianka === false && gVillage) sc = Math.min(sc, 78);
              sc = Math.min(96, sc);
              const supersedesUnbridgedBirth = birthUnbridgedForDeath && ry === dYear && sc >= 82;
              if (sc >= 75 && (!best || sc > best.score || supersedesUnbridgedBirth)) {
                best = { entry_type: 'death', row, score: sc, reasons, hasBridge: true };
              }
            }
          }
        }

        // 3c. Fallback to marriages if still no strong match OR birth match has no parent/exact-date bridge (v25.60.0)
        const birthUnbridgedForMarr = Boolean(best && best.entry_type === 'birth' && !best.hasBridge);
        if ((!best || best.score < 78 || birthUnbridgedForMarr) && mYear > 1750 && mYear < 1960) {
          const gSex = String(gp.sex || '').toUpperCase();
          const gSpouseRaw = String(gp.spouseName || '').trim();
          const gSpouseWords = gSpouseRaw ? norm(gSpouseRaw).split(/\s+/).filter(w => w.length >= 2) : [];
          const seenMarrIds = new Set();
          for (const v of (postMarrVariants || variants)) {
            const bucket = marriagesBySur.get(norm(v)) || [];
            for (const row of bucket) {
              const mk = `${row.id}:${row._role}`;
              if (seenMarrIds.has(mk)) continue;
              seenMarrIds.add(mk);
              if ((gSex === 'M' && row._role === 'bride') || (gSex === 'F' && row._role === 'groom')) continue;
              const rName = row._role === 'groom' ? row.groom_name : row.bride_name;
              const rSur = row._role === 'groom' ? row.groom_surname : row.bride_surname;
              const rVil = row._role === 'groom' ? row.groom_village : row.bride_village;
              const rHouse = row._role === 'groom' ? row.groom_house : row.bride_house;
              const rFa = row._role === 'groom' ? row.groom_father_name : row.bride_father_name;
              const otherName = row._role === 'groom' ? row.bride_name : row.groom_name;
              const otherSur = row._role === 'groom' ? row.bride_surname : row.groom_surname;
              const nSc = nameMatches(gName, rName);
              if (!nSc) continue;
              const ry = Number(row.year || 0);
              if (!ry || Math.abs(ry - mYear) > 2) continue;
              let spouseMatched = false;
              if (gSpouseWords.length && (otherName || otherSur)) {
                const hitName = otherName && gSpouseWords.some(w => nameMatches(w, otherName) >= 22);
                const hitSur = otherSur && gSpouseWords.some(w => surnameMatches([w], otherSur) >= 30);
                if (otherName ? !hitName : !hitSur) continue;
                spouseMatched = Boolean(hitName);
              }
              let sc = 40 + nSc + (ry === mYear ? 20 : 12);
              const reasons = [L.nameSur, `${L.marrYr} ${ry}`];
              if (spouseMatched) { sc += 10; reasons.push(`${L.fSpouse} ${otherName}`); }
              if (gFather && rFa && nameMatches(gFather, rFa) >= 22) { sc += 12; reasons.push(`${L.father} ${rFa}`); }
              const directVilMatchM = Boolean(gVillage && rVil && norm(rVil).includes(norm(gVillage).slice(0, 4)));
              if (directVilMatchM) {
                sc += 8; reasons.push(rVil);
                if (gHouse && rHouse && gHouse === String(rHouse).trim()) { sc += 6; reasons.push(`${L.house}${rHouse}`); }
              } else if (gVillage && rVil) {
                const hcM = evaluateHouseContinuity(gVillage, gHouse, mYear || bYear || dYear, rVil, rHouse, ry);
                if (hcM?.level === 'exact_or_adjacent') { sc += 12; reasons.push(`${L.houseCont} ${rVil} ${L.house}${rHouse}`); }
                else if (hcM?.level === 'same_hamlet') { sc += 7; reasons.push(`${L.houseCont} ${rVil}`); }
                else if (hcM?.level === 'parish_split_no_house') { sc += 4; reasons.push(rVil); }
              } else if (gHouse && rHouse && gHouse === String(rHouse).trim()) {
                sc += 6; reasons.push(`${L.house}${rHouse}`);
              }
              if (gp.isKamianka === false && gVillage) sc = Math.min(sc, 78);
              sc = Math.min(94, sc);
              const supersedesUnbridgedBirth = birthUnbridgedForMarr && ry === mYear && (spouseMatched || !gSpouseWords.length) && sc >= 80;
              if (sc >= 75 && (!best || sc > best.score || supersedesUnbridgedBirth)) {
                best = {
                  entry_type: 'marriage',
                  entry_role: row._role || '',
                  row: { id: row.id, surname: rSur, name: rName, year: ry, marriage_date: row.marriage_date, village: rVil, house: rHouse },
                  score: sc,
                  reasons,
                  hasBridge: true
                };
              }
            }
          }
        }

        if (!best) continue;

        const r = best.row;
        const hash = best.entry_type === 'birth'
          ? `#/person/${encodeURIComponent(r.id)}`
          : `#/profile/${best.entry_type}/${encodeURIComponent(r.id)}`;
        const label = `${r.surname || ''} ${r.name || ''}`.trim();
        const enrichments = [];
        if (best.entry_type === 'birth') {
          if (r.birth_date && (!gp.birthDate || String(gp.birthDate).length <= 4)) enrichments.push(`${L.eExactBirth} ${r.birth_date}`);
          if (r.village) enrichments.push(`${L.eVillage} ${r.village}${r.house ? ', ' + L.house + r.house : ''}`);
          if (r.mother_maiden && !gMotherMaiden) enrichments.push(`${L.eMaiden} ${r.mother_maiden}`);
          if (r.father_name && !gFather) enrichments.push(`${L.eFather} ${r.father_name}`);
          if (r.death_ids) enrichments.push(L.eHasDeath);
          if (r.grave_ids) enrichments.push(L.eHasGrave);
        } else if (best.entry_type === 'death') {
          if (r.death_date) enrichments.push(`${L.eDeathDate} ${r.death_date}`);
          if (r.village) enrichments.push(`${L.eVillage} ${r.village}${r.house ? ', ' + L.house + r.house : ''}`);
          if (r.age) enrichments.push(`${L.eAge} ${r.age}`);
        } else if (best.entry_type === 'marriage') {
          if (r.marriage_date) enrichments.push(`${L.eMarrDate} ${r.marriage_date}`);
          if (r.village) enrichments.push(`${L.eVillage} ${r.village}${r.house ? ', ' + L.house + r.house : ''}`);
        }

        matches.push({
          gedId: gp.gedId,
          gedLabel: `${gp.surnameRaw || gp.surname || ''} ${gp.nameRaw || gp.name || ''}`.trim(),
          gedBirth: gp.birthDate || (bYear ? String(bYear) : ''),
          gedDeath: gp.deathDate || (dYear ? String(dYear) : ''),
          gedPlace: gp.place || '',
          entry_type: best.entry_type,
          entry_role: best.entry_role || '',
          entry_id: String(r.id),
          person_label: label,
          surname: r.surname || '',
          year: r.year || null,
          date: best.entry_type === 'birth' ? (r.birth_date || '') : (best.entry_type === 'death' ? (r.death_date || '') : (r.marriage_date || '')),
          village: r.village || '',
          house: r.house || '',
          father_name: r.father_name || '',
          mother_name: r.mother_name || '',
          mother_maiden: r.mother_maiden || '',
          hash,
          score: best.score,
          confidence: best.score >= 85 ? 'high' : 'medium',
          reasons: best.reasons,
          enrichments
        });

        // Reverse contributions (v25.55.0: cleanly separate structured life events vs. family memories/notes)
        if (best.score >= 76) {
          const fmtGedDate = (rawD) => {
            const s = String(rawD || '').trim();
            if (!s) return { text: '', year: null, isApprox: 0 };
            const monMap = {
              JAN:'01', FEB:'02', MAR:'03', APR:'04', MAY:'05', JUN:'06', JUL:'07', AUG:'08', SEP:'09', OCT:'10', NOV:'11', DEC:'12',
              STY:'01', LUT:'02', KWI:'04', MAJ:'05', CZE:'06', LIP:'07', SIE:'08', WRZ:'09', PAZ:'10', 'PAŹ':'10', LIS:'11', GRU:'12',
              'СІЧ':'01', 'ЛЮТ':'02', 'БЕР':'03', 'КВІ':'04', 'ТРА':'05', 'ЧЕР':'06', 'ЛИП':'07', 'СЕР':'08', 'ВЕР':'09', 'ЖОВ':'10', 'ЛИС':'11', 'ГРУ':'12',
              'ЯНВ':'01', 'ФЕВ':'02', 'МАР':'03', 'АПР':'04', 'МАЙ':'05', 'МАЯ':'05', 'ИЮН':'06', 'ИЮЛ':'07', 'АВГ':'08', 'СЕН':'09', 'ОКТ':'10', 'НОЯ':'11', 'ДЕК':'12'
            };
            const yrM = s.match(/(?:^|\D)(1[6-9]\d{2}|20[0-2]\d)(?:\D|$)/);
            const year = yrM ? Number(yrM[1]) : null;
            const upper = s.toUpperCase();
            let isApprox = 0;
            let pref = '';
            if (/^(ABT|EST|CAL)\b|ПРИБЛИЗ|БЛИЗЬК|OKOŁO/i.test(upper)) { isApprox = 1; pref = '~'; }
            else if (/^BEF\b|^ДО\s+\d|^PRZED\s+/i.test(upper)) { isApprox = 1; pref = lang === 'en' ? 'before ' : (lang === 'pl' ? 'przed ' : 'до '); }
            else if (/^AFT\b|^ПІСЛЯ\s+\d|^PO\s+\d/i.test(upper)) { isApprox = 1; pref = lang === 'en' ? 'after ' : (lang === 'pl' ? 'po ' : 'після '); }
            const dmyDot = upper.match(/(?:^|\D)(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\D|$)/);
            if (dmyDot) {
              const dd = Number(dmyDot[1]), mm = Number(dmyDot[2]);
              if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
                return { text: `${pref}${String(dd).padStart(2, '0')}.${String(mm).padStart(2, '0')}.${dmyDot[3]}`, year: Number(dmyDot[3]), isApprox };
              }
            }
            const dmy = upper.match(/(?:^|\D)(\d{1,2})\s+([A-ZА-ЯІЇЄҐĄĆĘŁŃÓŚŹŻ]{3,})\.?\s+(\d{4})(?:\D|$)/);
            if (dmy) {
              const mCode = monMap[dmy[2].slice(0, 3)];
              if (mCode) {
                const dd = dmy[1].padStart(2, '0');
                return { text: `${pref}${dd}.${mCode}.${dmy[3]}`, year: Number(dmy[3]), isApprox };
              }
            }
            const my = upper.match(/(?:^|[^A-ZА-ЯІЇЄҐĄĆĘŁŃÓŚŹŻ])([A-ZА-ЯІЇЄҐĄĆĘŁŃÓŚŹŻ]{3,})\.?\s+(\d{4})(?:\D|$)/);
            if (my) {
              const mCode = monMap[my[1].slice(0, 3)];
              if (mCode) {
                return { text: `${pref}${mCode}.${my[2]}`, year: Number(my[2]), isApprox: 1 };
              }
            }
            if (year) return { text: `${pref}${year}`, year, isApprox: isApprox || (s.length > 4 && !/^\d{4}$/.test(s) ? 1 : 0) };
            return { text: s.slice(0, 40), year: null, isApprox: 1 };
          };

          const missingFacts = [];
          const structuredEvents = [];
          let memoryNote = null;

          if (best.entry_type === 'birth' && !r.death_ids && (gp.deathDate || gp.deathPlace)) {
            const fd = fmtGedDate(gp.deathDate);
            const place = String(gp.deathPlace || '').trim().slice(0, 140);
            let archiveDeathExistsElsewhere = false;
            if (!best.hasBridge && fd.year && fd.year <= 1938) {
              for (const v of variants) {
                const dBucket = deathsBySur.get(norm(v)) || [];
                if (dBucket.some(dr => nameMatches(gName, dr.name) > 0 && Math.abs(Number(dr.year || 0) - fd.year) <= 1)) {
                  archiveDeathExistsElsewhere = true;
                  break;
                }
              }
            }
            if ((fd.text || place) && !archiveDeathExistsElsewhere) {
              missingFacts.push(`${L.fDeath} ${[fd.text, place].filter(Boolean).join(', ')}`);
              structuredEvents.push({
                event_type: 'death',
                event_date: fd.text,
                event_year: fd.year,
                is_approx: fd.isApprox,
                place,
                description: lang === 'en' ? 'From family tree (GEDCOM)' : (lang === 'pl' ? 'Z drzewa rodzinnego (GEDCOM)' : 'Із родинного дерева (GEDCOM)')
              });
            }
          }
          const gedMarrList = Array.isArray(gp.marriages) && gp.marriages.length
            ? gp.marriages.filter(m => m && (m.date || m.place || m.spouseName))
            : ((gp.marriageDate || gp.marriagePlace) ? [{ date: gp.marriageDate, place: gp.marriagePlace, spouseName: gp.spouseName, spouseGedId: gp.spouseGedId }] : []);
          if (best.entry_type === 'birth' && gedMarrList.length && (!r.marriage_ids || gedMarrList.length > 1)) {
            const seenMarrKeys = new Set();
            for (const gm of gedMarrList) {
              const fd = fmtGedDate(gm.date);
              const place = String(gm.place || '').trim().slice(0, 140);
              const spClean = String(gm.spouseName || '').trim().slice(0, 120);
              const mKey = `${fd.year || fd.text || ''}|${norm(spClean).slice(0, 16)}`;
              if (seenMarrKeys.has(mKey)) continue;
              seenMarrKeys.add(mKey);
              let archiveMarrExistsElsewhere = false;
              if (!best.hasBridge && fd.year && fd.year <= 1938) {
                const spNormWords = spClean ? norm(spClean).split(/\s+/).filter(w => w.length >= 2) : [];
                for (const v of variants) {
                  const mBucket = marriagesBySur.get(norm(v)) || [];
                  if (mBucket.some(mr => {
                    const mName = mr._role === 'groom' ? mr.groom_name : mr.bride_name;
                    if (!nameMatches(gName, mName)) return false;
                    if (Math.abs(Number(mr.year || 0) - fd.year) > 1) return false;
                    if (spNormWords.length) {
                      const oName = mr._role === 'groom' ? mr.bride_name : mr.groom_name;
                      const oSur = mr._role === 'groom' ? mr.bride_surname : mr.groom_surname;
                      const hitN = oName && spNormWords.some(w => nameMatches(w, oName) >= 22);
                      const hitS = oSur && spNormWords.some(w => surnameMatches([w], oSur) >= 30);
                      if (oName ? !hitN : !hitS) return false;
                    }
                    return true;
                  })) {
                    archiveMarrExistsElsewhere = true;
                    break;
                  }
                }
              }
              if ((fd.text || place) && !archiveMarrExistsElsewhere) {
                missingFacts.push(`${L.fMarr} ${[spClean ? L.fSpouse + ' ' + spClean : '', fd.text, place].filter(Boolean).join(', ')}`);
                structuredEvents.push({
                  event_type: 'marriage',
                  event_date: fd.text,
                  event_year: fd.year,
                  is_approx: fd.isApprox,
                  place,
                  spouse_name: spClean || '',
                  spouse_ged_id: String(gm.spouseGedId || '').trim(),
                  description: spClean
                    ? (lang === 'en' ? `Spouse: ${spClean} (from GEDCOM)` : (lang === 'pl' ? `Małżonek: ${spClean} (z GEDCOM)` : `Подружжя: ${spClean} (із родинного дерева GEDCOM)`))
                    : (lang === 'en' ? 'From family tree (GEDCOM)' : (lang === 'pl' ? 'Z drzewa rodzinnego (GEDCOM)' : 'Із родинного дерева (GEDCOM)'))
                });
              }
            }
          }
          if (best.entry_type === 'birth') {
            const needsExactBirthDate = (!r.birth_date || String(r.birth_date).length <= 4) && gp.birthDate && String(gp.birthDate).length > 4;
            const needsBirthPlace = !String(r.village || '').trim() && Boolean(String(gp.birthPlace || '').trim());
            if (needsExactBirthDate || needsBirthPlace) {
              const fd = fmtGedDate(gp.birthDate);
              const gPl = needsBirthPlace ? String(gp.birthPlace || '').trim().slice(0, 140) : '';
              const parts = [needsExactBirthDate ? (fd.text || gp.birthDate) : '', gPl].filter(Boolean);
              if (parts.length) {
                missingFacts.push(`${L.fBirth} ${parts.join(', ')}`);
                structuredEvents.push({
                  event_type: 'birth',
                  event_date: needsExactBirthDate ? (fd.text || String(gp.birthDate).trim().slice(0, 40)) : (r.birth_date || (r.year ? String(r.year) : '')),
                  event_year: fd.year || (r.year ? Number(r.year) : null),
                  is_approx: fd.isApprox,
                  place: gPl,
                  is_enrichment: true,
                  target_entry_type: 'birth',
                  target_entry_id: String(r.id),
                  description: needsExactBirthDate && needsBirthPlace
                    ? (lang === 'en' ? 'Refined birth date and place' : (lang === 'pl' ? 'Uzupełniona data i miejsce urodzenia' : 'Уточнена дата та місце народження'))
                    : (needsExactBirthDate
                      ? (lang === 'en' ? 'Refined birth date' : (lang === 'pl' ? 'Doprecyzowana data urodzenia' : 'Уточнена дата народження'))
                      : (lang === 'en' ? 'Added birth place' : (lang === 'pl' ? 'Dodano miejsce urodzenia' : 'Доповнено місце народження')))
                });
              }
            }
          }
          if (best.entry_type === 'marriage') {
            const needsExactMarrDate = (!r.marriage_date || String(r.marriage_date).length <= 4) && gp.marriageDate && String(gp.marriageDate).length > 4;
            const needsMarrPlace = !String(r.village || '').trim() && Boolean(String(gp.marriagePlace || '').trim());
            if (needsExactMarrDate || needsMarrPlace) {
              const fd = fmtGedDate(gp.marriageDate);
              const gPl = needsMarrPlace ? String(gp.marriagePlace || '').trim().slice(0, 140) : '';
              const parts = [needsExactMarrDate ? (fd.text || gp.marriageDate) : '', gPl].filter(Boolean);
              if (parts.length) {
                missingFacts.push(`${L.fMarr} ${parts.join(', ')}`);
                structuredEvents.push({
                  event_type: 'marriage',
                  event_date: needsExactMarrDate ? (fd.text || String(gp.marriageDate).trim().slice(0, 40)) : (r.marriage_date || (r.year ? String(r.year) : '')),
                  event_year: fd.year || (r.year ? Number(r.year) : null),
                  is_approx: fd.isApprox,
                  place: gPl,
                  is_enrichment: true,
                  target_entry_type: 'marriage',
                  target_entry_id: String(r.id),
                  description: needsExactMarrDate && needsMarrPlace
                    ? (lang === 'en' ? 'Refined marriage date and place' : (lang === 'pl' ? 'Uzupełniona data i miejsce ślubu' : 'Уточнена дата та місце шлюбу'))
                    : (needsExactMarrDate
                      ? (lang === 'en' ? 'Refined marriage date' : (lang === 'pl' ? 'Doprecyzowana data ślubu' : 'Уточнена дата шлюбу'))
                      : (lang === 'en' ? 'Added marriage place' : (lang === 'pl' ? 'Dodano miejsce ślubu' : 'Доповнено місце шлюбу')))
                });
              }
            }
          }
          if (best.entry_type === 'death') {
            const needsExactDeathDate = (!r.death_date || String(r.death_date).length <= 4) && gp.deathDate && String(gp.deathDate).length > 4;
            const needsDeathPlace = !String(r.village || '').trim() && Boolean(String(gp.deathPlace || '').trim());
            if (needsExactDeathDate || needsDeathPlace) {
              const fd = fmtGedDate(gp.deathDate);
              const gPl = needsDeathPlace ? String(gp.deathPlace || '').trim().slice(0, 140) : '';
              const parts = [needsExactDeathDate ? (fd.text || gp.deathDate) : '', gPl].filter(Boolean);
              if (parts.length) {
                missingFacts.push(`${L.fDeath} ${parts.join(', ')}`);
                structuredEvents.push({
                  event_type: 'death',
                  event_date: needsExactDeathDate ? (fd.text || String(gp.deathDate).trim().slice(0, 40)) : (r.death_date || (r.year ? String(r.year) : '')),
                  event_year: fd.year || (r.year ? Number(r.year) : null),
                  is_approx: fd.isApprox,
                  place: gPl,
                  is_enrichment: true,
                  target_entry_type: 'death',
                  target_entry_id: String(r.id),
                  description: needsExactDeathDate && needsDeathPlace
                    ? (lang === 'en' ? 'Refined death date and place' : (lang === 'pl' ? 'Uzupełniona data i miejsce zgonu' : 'Уточнена дата та місце смерті'))
                    : (needsExactDeathDate
                      ? (lang === 'en' ? 'Refined death date' : (lang === 'pl' ? 'Doprecyzowana data zgonu' : 'Уточнена дата смерті'))
                      : (lang === 'en' ? 'Added death place' : (lang === 'pl' ? 'Dodano miejsce zgonu' : 'Доповнено місце смерті')))
                });
              }
            }
          }
          if (gp.note) {
            const cleanNote = String(gp.note)
              .replace(/<br\s*\/?>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&nbsp;/gi, ' ')
              .replace(/&ndash;/gi, '–')
              .replace(/&mdash;/gi, '—')
              .replace(/&amp;/gi, '&')
              .replace(/&quot;/gi, '"')
              .replace(/&#39;|&apos;/gi, "'")
              .replace(/&lt;|&gt;/gi, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (cleanNote.length >= 12) {
              missingFacts.push(`${L.fNote} ${cleanNote.slice(0, 260)}`);
              const lifeSpan = [r.year ? String(r.year) : '', gp.deathYear ? String(gp.deathYear) : ''].filter(Boolean).join('–');
              memoryNote = {
                text: cleanNote.slice(0, 1800),
                photo_year: lifeSpan || (r.year ? String(r.year) : '')
              };
            }
          }
          if (structuredEvents.length || memoryNote) {
            reverseSuggestions.push({
              gedId: gp.gedId,
              entry_type: best.entry_type,
              entry_id: String(r.id),
              person_name: label,
              surname: r.surname || '',
              village: r.village || '',
              house: r.house || '',
              profile_hash: hash,
              facts: missingFacts,
              structuredEvents,
              memoryNote,
              matchContext: {
                score: Number(best.score || 0),
                reasons: Array.isArray(best.reasons) ? best.reasons.slice(0, 8) : [],
                gedName: [gp.name || gp.given, gp.surname].filter(Boolean).join(' ').trim() || String(gp.nameRaw || gp.rawName || '').trim(),
                gedBirthDate: fmtGedDate(gp.birthDate).text || (gp.birthYear ? String(gp.birthYear) : String(gp.birthDate || '').trim().slice(0, 40)),
                gedBirthPlace: String(gp.birthPlace || gp.village || gp.place || '').trim().slice(0, 100),
                gedFather: String(gp.fatherFull || gp.fatherName || '').trim().slice(0, 80),
                gedMother: String(gp.motherFull || (gp.motherName ? `${gp.motherName}${gp.motherMaiden ? ' (' + gp.motherMaiden + ')' : ''}` : '')).trim().slice(0, 80),
                gedSpouse: Array.isArray(gp.spouses) && gp.spouses.length ? gp.spouses.slice(0, 3).join('; ').slice(0, 140) : String(gp.spouseName || '').trim().slice(0, 80),
                gedChildren: Array.isArray(gp.children) ? gp.children.slice(0, 6).map(x => String(x || '').slice(0, 50)) : [],
                gedSiblings: Array.isArray(gp.siblings) ? gp.siblings.slice(0, 6).map(x => String(x || '').slice(0, 50)) : []
              },
              suggestedStory: `${L.fPrefix} ${missingFacts.join('; ')}.`
            });
          }

          // Discoveries: siblings in births from the already-loaded in-memory bucket (ZERO extra SQL!)
          // v25.45.0: require mother_name & mother_maiden compatibility, <=22y age gap, and reject stillborn/placeholder names
          if (best.entry_type === 'birth' && r.father_name && r.village) {
            const sibBucket = birthsBySur.get(norm(r.surname)) || [];
            const rVilN = norm(r.village), rFaN = canonGiven(r.father_name);
            const rMoN = canonGiven(r.mother_name || '');
            const rMoM = norm(r.mother_maiden || '');
            const gpMoN = canonGiven(gp.motherName || '');
            const rYear = Number(r.year) || 0;
            const isInvalidGiven = (nm) => {
              const raw = String(nm || '').trim().toLowerCase();
              if (!raw || raw.includes('?') || /мертвонародж|невідом|без ім|безімен|невизнач|unnamed|stillborn|unknown|martwo/i.test(raw)) return true;
              const letters = raw.replace(/[^a-zа-яіїєґąćęłńóśźż]/gi, '');
              return letters.length < 2;
            };
            let sibAdded = 0;
            for (const s of sibBucket) {
              if (s.id === r.id) continue;
              if (isInvalidGiven(s.name)) continue;
              if (norm(s.village) !== rVilN || canonGiven(s.father_name) !== rFaN) continue;
              const sMoN = canonGiven(s.mother_name || '');
              if (rMoN) {
                if (!sMoN || (sMoN !== rMoN && nameMatches(r.mother_name, s.mother_name) === 0)) continue;
              } else if (gpMoN && sMoN) {
                if (sMoN !== gpMoN && nameMatches(gp.motherName, s.mother_name) === 0) continue;
              }
              const sMoM = norm(s.mother_maiden || '');
              if (rMoM && sMoM && surnameMatches([r.mother_maiden], s.mother_maiden) === 0) continue;
              const sYear = Number(s.year) || 0;
              if (rYear && sYear && Math.abs(sYear - rYear) > 22) continue;
              const k = `${norm(s.surname)}|${firstWord(s.name)}|${s.year || ''}`;
              if (knownKeys.has(k) || discoveriesMap.has(String(s.id))) continue;
              discoveriesMap.set(String(s.id), {
                entry_type: 'birth',
                entry_id: String(s.id),
                person_label: `${s.surname} ${s.name}`.trim(),
                surname: s.surname || '',
                name: s.name || '',
                year: s.year || null,
                birth_date: s.birth_date || '',
                village: s.village || '',
                house: s.house || '',
                father_name: s.father_name || '',
                mother_name: s.mother_name || '',
                mother_maiden: s.mother_maiden || '',
                relationHint: `${L.sibFor} ${label} (${L.sibFa} ${s.father_name}${s.mother_name ? ', ' + L.sibMo + ' ' + s.mother_name : ''})`,
                sibling_ged_id: gp.gedId || '',
                hash: `#/person/${encodeURIComponent(s.id)}`
              });
              if (++sibAdded >= 8) break;
            }
          }
        }
      }

      // v25.64.0: Auto-link spouse_person_id on marriage structuredEvents when spouse matched with high confidence in same GEDCOM
      try {
        const highByGedId = new Map();
        for (const m of matches) {
          if (m.gedId && Number(m.score || 0) >= 85 && m.entry_id) {
            highByGedId.set(String(m.gedId), m);
          }
        }
        const needSpouseResolve = [];
        for (const rs of reverseSuggestions) {
          for (const ev of (rs.structuredEvents || [])) {
            if (ev.event_type === 'marriage' && ev.spouse_ged_id && highByGedId.has(String(ev.spouse_ged_id))) {
              needSpouseResolve.push({ ev, spMatch: highByGedId.get(String(ev.spouse_ged_id)) });
            }
          }
        }
        if (needSpouseResolve.length) {
          await ensurePersonsSchema(db);
          for (const pair of needSpouseResolve.slice(0, 60)) {
            const sm = pair.spMatch;
            const spPid = await resolveCanonicalPersonId(db, sm.entry_type, sm.entry_id, sm.entry_role || '').catch(() => null);
            if (spPid) {
              pair.ev.spouse_person_id = Number(spPid);
              pair.ev.spouse_match_score = Number(sm.score || 0);
            }
          }
        }
      } catch (_) {}

      return jsonNoCache({
        matches,
        discoveries: [...discoveriesMap.values()].slice(0, 60),
        reverseSuggestions
      });
    }

    if (path === 'cabinet/gedcom-apply' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      await ensureCabinetTables(db);
      const body = await request.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
      const stmts = [];
      for (const it of items) {
        const eType = ['person', 'birth', 'marriage', 'death', 'grave'].includes(it.entry_type) ? it.entry_type : 'birth';
        const eId = String(it.entry_id || '').trim().slice(0, 80);
        if (!eId) continue;
        const pLabel = String(it.person_label || '').trim().slice(0, 180);
        const metaText = String(it.meta_text || '').trim().slice(0, 240);
        const tag = String(it.tag || 'GEDCOM').trim().slice(0, 60);
        const treeStatus = ['in_tree', 'to_add', 'verify', 'not_mine'].includes(it.tree_status) ? it.tree_status : 'in_tree';
        stmts.push(db.prepare(`
          INSERT INTO user_bookmarks (user_id, entry_type, entry_id, person_label, meta_text, tag, tree_status)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, entry_type, entry_id) DO UPDATE SET
            tree_status = excluded.tree_status,
            person_label = CASE WHEN person_label = '' THEN excluded.person_label ELSE person_label END,
            meta_text = CASE WHEN meta_text = '' THEN excluded.meta_text ELSE meta_text END,
            tag = CASE WHEN tag = '' THEN excluded.tag ELSE tag END
        `).bind(user.id, eType, eId, pLabel, metaText, tag, treeStatus));
      }
      if (stmts.length) {
        for (let i = 0; i < stmts.length; i += 40) {
          await db.batch(stmts.slice(i, i + 40));
        }
      }
      let updatedUser = user;
      if (body.syncProfile && (Array.isArray(body.surnames) || Array.isArray(body.villages))) {
        const curS = String(user.research_surnames || '').split(',').map(x => x.trim()).filter(Boolean);
        const curV = String(user.research_villages || '').split(',').map(x => x.trim()).filter(Boolean);
        const nextS = [...new Set([...curS, ...(body.surnames || []).map(x => String(x || '').trim()).filter(Boolean)])].slice(0, 40).join(', ').slice(0, 400);
        const nextV = [...new Set([...curV, ...(body.villages || []).map(x => String(x || '').trim()).filter(Boolean)])].slice(0, 30).join(', ').slice(0, 300);
        await db.prepare('UPDATE users SET research_surnames = ?, research_villages = ? WHERE id = ?').bind(nextS, nextV, user.id).run();
        const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
        updatedUser = normalizeUserRecord(fresh, env);
      }
      return jsonNoCache({ ok: true, saved: stmts.length, user: updatedUser });
    }

    if (path === 'cabinet/gedcom-contribute' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      if (user.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensureMemoriesTable(db);
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items.slice(0, 80) : [];
      if (!items.length) return jsonNoCache({ error: 'Не обрано жодного доповнення' }, 400);

      const allowedEvTypes = new Set(['birth', 'baptism', 'marriage', 'death', 'burial', 'migration', 'other']);
      const targetIds = [...new Set(items.map(it => String(it.entry_id || '').trim().slice(0, 120)).filter(Boolean))];

      // Preload person_id for target birth/marriage/death records (chunked <= 80 for D1 SQLite variable limit)
      const pidByKey = new Map();
      for (let i = 0; i < targetIds.length; i += 80) {
        const sl = targetIds.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const psRows = await db.prepare(`
          SELECT ps.entry_type, ps.entry_id, COALESCE(p.merged_into_id, ps.person_id) AS pid
          FROM person_sources ps
          LEFT JOIN persons p ON p.id = ps.person_id
          WHERE ps.status = 'approved' AND ps.entry_id IN (${ph})
        `).bind(...sl).all();
        for (const pr of (psRows.results || [])) {
          pidByKey.set(`${pr.entry_type}:${pr.entry_id}`, Number(pr.pid));
        }
      }

      // Preload existing person_events & linked death metrics for dedup (chunked <= 80; 60 entry_ids can resolve to >100 pids across entry types)
      const pidSet = new Set([...pidByKey.values()].filter(Boolean));
      for (const it of items) {
        const et = String(it.entry_type || '').trim().toLowerCase();
        const tid = String(it.entry_id || '').trim();
        if (et === 'person' && /^\d+$/.test(tid)) pidSet.add(Number(tid));
      }
      const pids = [...pidSet];
      const existingEvKeys = new Set();
      const pidsWithDeathMetric = new Set();
      const marriageYearsByPid = new Map();
      const existingPendingMetaMap = new Map();
      for (let i = 0; i < pids.length; i += 80) {
        const sl = pids.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const dmRows = await db.prepare(`SELECT DISTINCT person_id FROM person_sources WHERE status = 'approved' AND entry_type = 'death' AND person_id IN (${ph})`).bind(...sl).all();
        for (const dr of (dmRows.results || [])) pidsWithDeathMetric.add(Number(dr.person_id));
        const mmRows = await db.prepare(`
          SELECT ps.person_id, m.year
          FROM person_sources ps
          JOIN marriages m ON CAST(m.id AS TEXT) = ps.entry_id
          WHERE ps.status = 'approved' AND ps.entry_type = 'marriage' AND ps.person_id IN (${ph})
        `).bind(...sl).all();
        for (const mr of (mmRows.results || [])) {
          const mp = Number(mr.person_id);
          const my = Number(mr.year || 0);
          if (!marriageYearsByPid.has(mp)) marriageYearsByPid.set(mp, new Set());
          if (my > 0) marriageYearsByPid.get(mp).add(my);
        }
        const evRows = await db.prepare(`
          SELECT id, person_id, event_type, event_date, description, status, meta_json FROM person_events
          WHERE status != 'rejected' AND person_id IN (${ph})
        `).bind(...sl).all();
        for (const er of (evRows.results || [])) {
          const dk = `${er.person_id}|${er.event_type}|${String(er.event_date || '').trim().toLowerCase()}|${String(er.description || '').trim().toLowerCase()}`;
          existingEvKeys.add(dk);
          const dkShort = `${er.person_id}|${er.event_type}|${String(er.event_date || '').trim().toLowerCase()}`;
          if (er.status === 'pending' && !String(er.meta_json || '').trim()) {
            existingPendingMetaMap.set(dk, Number(er.id));
            if (!existingPendingMetaMap.has(dkShort)) existingPendingMetaMap.set(dkShort, Number(er.id));
          }
        }
      }

      // Preload existing descendant_memories for dedup (chunked <= 80)
      const existingStoryKeys = new Set();
      for (let i = 0; i < targetIds.length; i += 80) {
        const sl = targetIds.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const exRows = await db.prepare(`SELECT target_id, story FROM descendant_memories WHERE target_type = 'person' AND status != 'rejected' AND target_id IN (${ph})`).bind(...sl).all();
        for (const er of (exRows.results || [])) {
          existingStoryKeys.add(`${er.target_id}|${String(er.story || '').trim().toLowerCase()}`);
        }
      }

      const evStmts = [];
      const memStmts = [];
      let skippedDuplicates = 0;

      for (const it of items) {
        const entryType = String(it.entry_type || 'birth').trim().toLowerCase();
        const targetId = String(it.entry_id || '').trim().slice(0, 120);
        if (!targetId) continue;

        const structEvs = Array.isArray(it.structuredEvents) ? it.structuredEvents : [];
        if (structEvs.length) {
          let pid = pidByKey.get(`${entryType}:${targetId}`) || null;
          if (!pid && entryType === 'person' && /^\d+$/.test(targetId)) pid = Number(targetId);
          if (pid) {
            for (const ev of structEvs) {
              const evType = allowedEvTypes.has(String(ev.event_type || '')) ? String(ev.event_type) : 'other';
              const evDate = String(ev.event_date || '').trim().slice(0, 40);
              const evYear = Number.isFinite(Number(ev.event_year)) && Number(ev.event_year) > 1500 ? Number(ev.event_year) : null;
              const isApprox = ev.is_approx ? 1 : 0;
              const _np = normalizePortalPlace(ev.place || '');
              const place = _np.place;
              const evHouse = String(ev.house || _np.house || '').trim().slice(0, 30);
              const desc = String(ev.description || 'Із родинного дерева (GEDCOM)').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
              if (['marriage', 'death', 'birth'].includes(evType) && !evDate && !place) continue;
              const isEnrichment = Boolean(ev.is_enrichment);
              if (evType === 'death' && !isEnrichment && pidsWithDeathMetric.has(pid)) { skippedDuplicates++; continue; }
              if (evType === 'marriage' && !isEnrichment && marriageYearsByPid.has(pid)) {
                const mYrs = marriageYearsByPid.get(pid);
                if (evYear && [...mYrs].some(y => Math.abs(y - evYear) <= 1)) { skippedDuplicates++; continue; }
              }
              const evSpName = String(ev.spouse_name || '').trim().slice(0, 120);
              const evSpPid = Number.isFinite(Number(ev.spouse_person_id)) && Number(ev.spouse_person_id) > 0 ? Number(ev.spouse_person_id) : null;
              const evSpScore = Number.isFinite(Number(ev.spouse_match_score)) && Number(ev.spouse_match_score) > 0 ? Number(ev.spouse_match_score) : null;
              const mcRaw = (it.matchContext && typeof it.matchContext === 'object') ? JSON.stringify({
                ...(isEnrichment ? { isEnrichment: true, targetEntryType: String(ev.target_entry_type || evType).slice(0, 20), targetEntryId: String(ev.target_entry_id || '').slice(0, 60) } : {}),
                ...(evSpName ? { spouse_name: evSpName } : {}),
                ...(evSpPid ? { spouse_person_id: evSpPid } : {}),
                ...(evSpScore ? { spouse_match_score: evSpScore } : {}),
                score: Number(it.matchContext.score || 0),
                reasons: Array.isArray(it.matchContext.reasons) ? it.matchContext.reasons.slice(0, 8).map(x => String(x || '').slice(0, 80)) : [],
                gedName: String(it.matchContext.gedName || '').slice(0, 100),
                gedBirthDate: String(it.matchContext.gedBirthDate || '').slice(0, 40),
                gedBirthPlace: String(it.matchContext.gedBirthPlace || '').slice(0, 100),
                gedFather: String(it.matchContext.gedFather || '').slice(0, 80),
                gedMother: String(it.matchContext.gedMother || '').slice(0, 80),
                gedSpouse: String(it.matchContext.gedSpouse || '').slice(0, 140),
                gedChildren: Array.isArray(it.matchContext.gedChildren) ? it.matchContext.gedChildren.slice(0, 6).map(x => String(x || '').slice(0, 50)) : [],
                gedSiblings: Array.isArray(it.matchContext.gedSiblings) ? it.matchContext.gedSiblings.slice(0, 6).map(x => String(x || '').slice(0, 50)) : [],
                gedFile: String(body.gedFileName || it.matchContext.gedFile || '').slice(0, 100)
              }).slice(0, 2400) : '';
              const dedupKey = `${pid}|${evType}|${evDate.toLowerCase()}|${desc.toLowerCase()}`;
              const dedupShort = `${pid}|${evType}|${evDate.toLowerCase()}`;
              if (existingEvKeys.has(dedupKey)) {
                const backfillId = existingPendingMetaMap.get(dedupKey) || existingPendingMetaMap.get(dedupShort);
                if (backfillId && mcRaw) {
                  evStmts.push(db.prepare(`UPDATE person_events SET meta_json = ? WHERE id = ? AND (meta_json IS NULL OR meta_json = '')`).bind(mcRaw, backfillId));
                  existingPendingMetaMap.delete(dedupKey);
                  existingPendingMetaMap.delete(dedupShort);
                }
                skippedDuplicates++;
                continue;
              }
              existingEvKeys.add(dedupKey);
              evStmts.push(db.prepare(`
                INSERT INTO person_events (person_id, event_type, event_date, event_year, is_approx, place, house, description, source_entry_type, source_entry_id, status, meta_json, created_by_user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'gedcom', '', 'pending', ?, ?)
              `).bind(pid, evType, evDate, evYear, isApprox, place, evHouse, desc, mcRaw, user.id));
            }
          }
        }

        // Only real family notes/memories go to descendant_memories (with real life year, NOT 'GEDCOM')
        const memText = it.memoryNote && it.memoryNote.text
          ? String(it.memoryNote.text)
          : (!structEvs.length && it.story ? String(it.story) : '');
        const cleanMem = memText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2000);
        if (cleanMem) {
          const dedupKey = `${targetId}|${cleanMem.toLowerCase()}`;
          if (existingStoryKeys.has(dedupKey)) {
            skippedDuplicates++;
          } else {
            existingStoryKeys.add(dedupKey);
            const pYear = String(it.memoryNote?.photo_year || '').trim().slice(0, 40);
            memStmts.push(db.prepare(`
              INSERT INTO descendant_memories (target_type, target_id, person_name, surname, village, house, photo_year, story, photo_data, author_name, author_contact, user_id, profile_hash, status)
              VALUES ('person', ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, 'pending')
            `).bind(
              targetId,
              String(it.person_name || '').trim().slice(0, 160),
              String(it.surname || '').trim().slice(0, 80),
              String(it.village || '').trim().slice(0, 80),
              String(it.house || '').trim().slice(0, 40),
              pYear,
              cleanMem,
              String(user.name || 'Дослідник').slice(0, 120),
              String(user.email || '').slice(0, 160),
              user.id,
              String(it.profile_hash || '').trim().slice(0, 240)
            ));
          }
        }
      }
      for (let i = 0; i < evStmts.length; i += 40) {
        await db.batch(evStmts.slice(i, i + 40));
      }
      for (let i = 0; i < memStmts.length; i += 40) {
        await db.batch(memStmts.slice(i, i + 40));
      }
      return jsonNoCache({
        ok: true,
        submittedEvents: evStmts.length,
        submittedMemories: memStmts.length,
        submitted: evStmts.length + memStmts.length,
        skippedDuplicates
      });
    }

    // 0a3b1b. POST /api/cabinet/gedcom-relations/check — відсіювання вже схвалених або надісланих цим користувачем зв'язків (v25.72.0)
    if (path === 'cabinet/gedcom-relations/check' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items.slice(0, 400) : [];
      if (!items.length) return jsonNoCache({ existingKeys: [] });

      const idSet = new Set();
      const normItems = [];
      for (const raw of items) {
        let fromType = String(raw.from_entry_type || 'birth').trim();
        let fromId = String(raw.from_entry_id || '').trim().slice(0, 120);
        let toType = String(raw.to_entry_type || 'birth').trim();
        let toId = String(raw.to_entry_id || '').trim().slice(0, 120);
        const relType = String(raw.relation_type || '').trim();
        const key = String(raw.key || '').trim();
        if (!fromId || !toId || !relType || !key) continue;
        if ((relType === 'spouse_of' || relType === 'partner_of') && `${fromType}:${fromId}` > `${toType}:${toId}`) {
          [fromType, toType] = [toType, fromType];
          [fromId, toId] = [toId, fromId];
        }
        idSet.add(fromId);
        normItems.push({ key, sig: `${fromType}:${fromId}|${toType}:${toId}|${relType}` });
      }

      const existingSigs = new Set();
      const ids = [...idSet];
      const uidStr = String(user.id);
      for (let i = 0; i < ids.length; i += 80) {
        const sl = ids.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const rows = await db.prepare(`
          SELECT from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type, status, submitted_by_user_id, confirmed_by_users
          FROM person_relations
          WHERE from_entry_id IN (${ph}) AND status != 'rejected'
        `).bind(...sl).all();
        for (const r of (rows.results || [])) {
          const usersList = String(r.confirmed_by_users || '').split(',').filter(Boolean);
          if (r.status === 'approved' || String(r.submitted_by_user_id || '') === uidStr || usersList.includes(uidStr)) {
            existingSigs.add(`${r.from_entry_type}:${r.from_entry_id}|${r.to_entry_type}:${r.to_entry_id}|${r.relation_type}`);
          }
        }
      }
      const existingKeys = normItems.filter(x => existingSigs.has(x.sig)).map(x => x.key);
      return jsonNoCache({ existingKeys });
    }

    // 0a3b1c. POST /api/cabinet/gedcom-contribute/check — відсіювання вже надісланих або наявних доповнень (v25.72.0)
    if (path === 'cabinet/gedcom-contribute/check' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      await ensureMemoriesTable(db);
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items.slice(0, 150) : [];
      if (!items.length) return jsonNoCache({ existingKeys: [] });

      const targetIds = [...new Set(items.map(it => String(it.entry_id || '').trim().slice(0, 120)).filter(Boolean))];
      const pidByKey = new Map();
      for (let i = 0; i < targetIds.length; i += 80) {
        const sl = targetIds.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const psRows = await db.prepare(`
          SELECT ps.entry_type, ps.entry_id, COALESCE(p.merged_into_id, ps.person_id) AS pid
          FROM person_sources ps
          LEFT JOIN persons p ON p.id = ps.person_id
          WHERE ps.status = 'approved' AND ps.entry_id IN (${ph})
        `).bind(...sl).all();
        for (const pr of (psRows.results || [])) {
          pidByKey.set(`${pr.entry_type}:${pr.entry_id}`, Number(pr.pid));
        }
      }

      const pids = [...new Set([...pidByKey.values()].filter(Boolean))];
      const existingEvShort = new Set();
      const pidsWithDeathMetric = new Set();
      const marriageYearsByPid = new Map();
      for (let i = 0; i < pids.length; i += 80) {
        const sl = pids.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const dmRows = await db.prepare(`SELECT DISTINCT person_id FROM person_sources WHERE status = 'approved' AND entry_type = 'death' AND person_id IN (${ph})`).bind(...sl).all();
        for (const dr of (dmRows.results || [])) pidsWithDeathMetric.add(Number(dr.person_id));
        const mmRows = await db.prepare(`
          SELECT ps.person_id, m.year
          FROM person_sources ps
          JOIN marriages m ON CAST(m.id AS TEXT) = ps.entry_id
          WHERE ps.status = 'approved' AND ps.entry_type = 'marriage' AND ps.person_id IN (${ph})
        `).bind(...sl).all();
        for (const mr of (mmRows.results || [])) {
          const mp = Number(mr.person_id);
          const my = Number(mr.year || 0);
          if (!marriageYearsByPid.has(mp)) marriageYearsByPid.set(mp, new Set());
          if (my > 0) marriageYearsByPid.get(mp).add(my);
        }
        const evRows = await db.prepare(`SELECT person_id, event_type, event_date FROM person_events WHERE status != 'rejected' AND person_id IN (${ph})`).bind(...sl).all();
        for (const er of (evRows.results || [])) {
          existingEvShort.add(`${er.person_id}|${er.event_type}|${String(er.event_date || '').trim().toLowerCase()}`);
        }
      }

      const existingStoryKeys = new Set();
      for (let i = 0; i < targetIds.length; i += 80) {
        const sl = targetIds.slice(i, i + 80);
        const ph = sl.map(() => '?').join(',');
        const exRows = await db.prepare(`SELECT target_id, story FROM descendant_memories WHERE target_type = 'person' AND status != 'rejected' AND target_id IN (${ph})`).bind(...sl).all();
        for (const er of (exRows.results || [])) {
          existingStoryKeys.add(`${er.target_id}|${String(er.story || '').trim().toLowerCase()}`);
        }
      }

      const existingKeys = [];
      for (const it of items) {
        const entryType = String(it.entry_type || 'birth').trim().toLowerCase();
        const targetId = String(it.entry_id || '').trim().slice(0, 120);
        const key = String(it.key || `${entryType}:${targetId}`);
        if (!targetId) continue;

        let hasAnyNew = false;
        const structEvs = Array.isArray(it.structuredEvents) ? it.structuredEvents : [];
        let pid = pidByKey.get(`${entryType}:${targetId}`) || null;
        if (!pid && entryType === 'person' && /^\d+$/.test(targetId)) pid = Number(targetId);

        if (structEvs.length && pid) {
          for (const ev of structEvs) {
            const evType = String(ev.event_type || 'other');
            const evDate = String(ev.event_date || '').trim().toLowerCase();
            if (evType === 'death' && !ev.is_enrichment && pidsWithDeathMetric.has(pid)) continue;
            if (evType === 'marriage' && !ev.is_enrichment && marriageYearsByPid.has(pid)) {
              const evYrM = Number(ev.event_year || 0) || Number((evDate.match(/(17|18|19|20)\d{2}/) || [])[0] || 0);
              if (evYrM && [...marriageYearsByPid.get(pid)].some(y => Math.abs(y - evYrM) <= 1)) continue;
            }
            if (!existingEvShort.has(`${pid}|${evType}|${evDate}`)) { hasAnyNew = true; break; }
          }
        }
        const memStory = it.memoryNote ? String(it.memoryNote).trim() : (!structEvs.length ? String(it.story || '').trim() : '');
        if (!hasAnyNew && memStory) {
          if (!existingStoryKeys.has(`${targetId}|${memStory.toLowerCase()}`)) hasAnyNew = true;
        }
        if (!hasAnyNew) existingKeys.push(key);
      }
      return jsonNoCache({ existingKeys });
    }

    // 0a3b2. POST /api/cabinet/gedcom-relations (надсилання родинних зв'язків із GEDCOM на пре-модерацію)
    if (path === 'cabinet/gedcom-relations' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      if (user.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items.slice(0, 150) : [];
      if (!items.length) return jsonNoCache({ error: 'Не обрано жодного зв’язку' }, 400);

      const allowedTypes = new Set(['father_of', 'mother_of', 'spouse_of', 'partner_of']);
      const allowedStatuses = new Set(['biological', 'out_of_wedlock', 'adoptive', 'married', 'divorced', 'widowed', 'unmarried_partners']);

      const loadBirthCard = async (id) => {
        const row = await db.prepare('SELECT id, surname, name, birth_date, year, village, house, father_name, mother_name, mother_maiden FROM births WHERE id = ?').bind(id).first();
        if (!row) return null;
        return {
          id: String(row.id),
          name: String(row.name || '').trim(),
          surname: String(row.surname || '').trim(),
          father_name: String(row.father_name || '').trim(),
          mother_name: String(row.mother_name || '').trim(),
          mother_maiden: String(row.mother_maiden || '').trim(),
          label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id),
          year: Number(row.year || 0),
          meta: [row.birth_date || row.year || '', row.village || '', row.house ? `буд. №${row.house}` : ''].filter(Boolean).join(' · ')
        };
      };
      const loadPersonCard = async (id) => {
        await ensurePersonsSchema(db);
        const row = await db.prepare('SELECT id, surname, name, birth_date, birth_year AS year, village, house FROM persons WHERE id = ? AND merged_into_id IS NULL').bind(id).first();
        if (!row) return null;
        return {
          id: String(row.id),
          name: String(row.name || '').trim(),
          surname: String(row.surname || '').trim(),
          father_name: '', mother_name: '', mother_maiden: '',
          label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id),
          year: Number(row.year || 0),
          meta: [row.birth_date || row.year || '', row.village || '', row.house ? `буд. №${row.house}` : ''].filter(Boolean).join(' · ')
        };
      };

      // v25.46.0: batch-preload all birth & person cards in 1-2 SQL queries instead of N*2 individual SELECTs
      const cardCache = new Map();
      const preBirthIds = new Set();
      const prePersonIds = new Set();
      for (const raw of items) {
        const ft = String(raw.from_entry_type || 'birth').trim();
        const fi = String(raw.from_entry_id || '').trim().slice(0, 120);
        const tt = String(raw.to_entry_type || 'birth').trim();
        const ti = String(raw.to_entry_id || '').trim().slice(0, 120);
        if (ft === 'birth' && fi) preBirthIds.add(fi);
        else if (ft === 'person' && fi) prePersonIds.add(fi);
        if (tt === 'birth' && ti) preBirthIds.add(ti);
        else if (tt === 'person' && ti) prePersonIds.add(ti);
      }
      if (preBirthIds.size) {
        const bArr = [...preBirthIds];
        for (let bi = 0; bi < bArr.length; bi += 80) {
          const sl = bArr.slice(bi, bi + 80);
          const ph = sl.map(() => '?').join(',');
          const rows = await db.prepare(`SELECT id, surname, name, birth_date, year, village, house, father_name, mother_name, mother_maiden FROM births WHERE id IN (${ph})`).bind(...sl).all();
          for (const row of (rows.results || [])) {
            cardCache.set(`birth:${row.id}`, {
              id: String(row.id),
              name: String(row.name || '').trim(),
              surname: String(row.surname || '').trim(),
              father_name: String(row.father_name || '').trim(),
              mother_name: String(row.mother_name || '').trim(),
              mother_maiden: String(row.mother_maiden || '').trim(),
              label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id),
              year: Number(row.year || 0),
              meta: [row.birth_date || row.year || '', row.village || '', row.house ? `буд. №${row.house}` : ''].filter(Boolean).join(' · ')
            });
          }
        }
      }
      if (prePersonIds.size) {
        await ensurePersonsSchema(db);
        const pArr = [...prePersonIds];
        for (let pi = 0; pi < pArr.length; pi += 80) {
          const sl = pArr.slice(pi, pi + 80);
          const ph = sl.map(() => '?').join(',');
          const rows = await db.prepare(`SELECT id, surname, name, birth_date, birth_year AS year, village, house FROM persons WHERE id IN (${ph}) AND merged_into_id IS NULL`).bind(...sl).all();
          for (const row of (rows.results || [])) {
            cardCache.set(`person:${row.id}`, {
              id: String(row.id),
              name: String(row.name || '').trim(),
              surname: String(row.surname || '').trim(),
              father_name: '', mother_name: '', mother_maiden: '',
              label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id),
              year: Number(row.year || 0),
              meta: [row.birth_date || row.year || '', row.village || '', row.house ? `буд. №${row.house}` : ''].filter(Boolean).join(' · ')
            });
          }
        }
      }
      const getCard = async (type, id) => {
        const key = `${type}:${id}`;
        if (cardCache.has(key)) return cardCache.get(key);
        const c = type === 'birth' ? await loadBirthCard(id) : (type === 'person' ? await loadPersonCard(id) : null);
        cardCache.set(key, c);
        return c;
      };

      // v25.71.6: Batch-preload existing person_relations for all involved IDs (eliminates 3*N sequential SELECTs)
      const allRelIds = [...new Set([...preBirthIds, ...prePersonIds])];
      const existingRelMap = new Map();
      const revParentSet = new Set();
      const approvedParentMap = new Map();
      for (let ri = 0; ri < allRelIds.length; ri += 40) {
        const sl = allRelIds.slice(ri, ri + 40);
        const ph = sl.map(() => '?').join(',');
        const relRows = await db.prepare(`
          SELECT id, from_entry_type, from_entry_id, from_label, to_entry_type, to_entry_id,
                 relation_type, relation_status, status, confirm_count, confirmed_by_users
          FROM person_relations
          WHERE from_entry_id IN (${ph}) OR to_entry_id IN (${ph})
        `).bind(...sl, ...sl).all();
        for (const r of (relRows.results || [])) {
          const exKey = `${r.from_entry_type}:${r.from_entry_id}|${r.to_entry_type}:${r.to_entry_id}|${r.relation_type}`;
          existingRelMap.set(exKey, r);
          if ((r.relation_type === 'father_of' || r.relation_type === 'mother_of') && r.status !== 'rejected') {
            revParentSet.add(`${r.from_entry_type}:${r.from_entry_id}|${r.to_entry_type}:${r.to_entry_id}`);
            if (r.status === 'approved' && r.relation_status !== 'adoptive') {
              const apKey = `${r.to_entry_type}:${r.to_entry_id}|${r.relation_type}`;
              if (!approvedParentMap.has(apKey)) approvedParentMap.set(apKey, []);
              approvedParentMap.get(apKey).push({ from_entry_id: String(r.from_entry_id), from_label: r.from_label });
            }
          }
        }
      }

      let submitted = 0;
      let confirmedExisting = 0;
      let skipped = 0;
      const writeStmts = [];
      const seenBatchKeys = new Set();

      for (const raw of items) {
        let fromType = String(raw.from_entry_type || 'birth').trim();
        let fromId = String(raw.from_entry_id || '').trim().slice(0, 120);
        let toType = String(raw.to_entry_type || 'birth').trim();
        let toId = String(raw.to_entry_id || '').trim().slice(0, 120);
        const relType = String(raw.relation_type || '').trim();
        let relStatus = String(raw.relation_status || '').trim();
        const eventYear = String(raw.event_year || '').trim().slice(0, 80);
        const note = String(raw.note || '').trim().slice(0, 500);

        if (!fromId || !toId || !allowedTypes.has(relType)) { skipped++; continue; }
        if (fromType === toType && fromId === toId) { skipped++; continue; }
        if (!allowedStatuses.has(relStatus)) {
          relStatus = (relType === 'spouse_of') ? 'married' : (relType === 'partner_of' ? 'unmarried_partners' : 'biological');
        }

        // Канонізація симетричних пар (подружжя / партнери)
        if ((relType === 'spouse_of' || relType === 'partner_of') && `${fromType}:${fromId}` > `${toType}:${toId}`) {
          [fromType, toType] = [toType, fromType];
          [fromId, toId] = [toId, fromId];
        }

        const batchKey = `${fromType}:${fromId}|${toType}:${toId}|${relType}`;
        if (seenBatchKeys.has(batchKey)) { skipped++; continue; }
        seenBatchKeys.add(batchKey);

        const fromCard = await getCard(fromType, fromId);
        const toCard = await getCard(toType, toId);
        if (!fromCard || !toCard) { skipped++; continue; }

        const warnings = [];
        if (relType === 'father_of' || relType === 'mother_of') {
          if (fromCard.year > 1600 && toCard.year > 1600) {
            const diff = toCard.year - fromCard.year;
            if (diff < 14) warnings.push(`Замала різниця у віці (${diff} р.)`);
            if (relType === 'mother_of' && diff > 55) warnings.push(`Велика різниця у віці для матері (${diff} р.)`);
            if (relType === 'father_of' && diff > 72) warnings.push(`Велика різниця у віці для батька (${diff} р.)`);
          }
          // Перевірка конфлікту з іменем батька/матері у метриці народження дитини
          if (relType === 'father_of' && toCard.father_name && fromCard.name && !namesMatch(toCard.father_name, fromCard.name)) {
            warnings.push(`У метриці дитини вказано іншого батька: ${toCard.father_name}`);
          }
          if (relType === 'mother_of' && toCard.mother_name && fromCard.name && !namesMatch(toCard.mother_name, fromCard.name)) {
            warnings.push(`У метриці дитини вказано іншу матір: ${toCard.mother_name}`);
          }
          // Перевірка зворотнього циклу (in-memory)
          if (revParentSet.has(`${toType}:${toId}|${fromType}:${fromId}`)) {
            warnings.push('Виявлено зворотній зв’язок (можливий цикл)');
          }
          // Перевірка конфлікту з уже підтвердженим батьком/матір’ю (in-memory)
          if (relStatus !== 'adoptive') {
            const apList = approvedParentMap.get(`${toType}:${toId}|${relType}`) || [];
            const conflict = apList.find(x => x.from_entry_id !== String(fromId));
            if (conflict) warnings.push(`Вже підтверджено іншого ${relType === 'father_of' ? 'батька' : 'матір'}: ${conflict.from_label}`);
          }
        }

        const existing = existingRelMap.get(batchKey);
        if (existing) {
          const usersList = String(existing.confirmed_by_users || '').split(',').filter(Boolean);
          if (!usersList.includes(String(user.id))) {
            usersList.push(String(user.id));
            writeStmts.push(db.prepare(
              'UPDATE person_relations SET confirm_count = ?, confirmed_by_users = ? WHERE id = ?'
            ).bind(usersList.length, usersList.join(','), existing.id));
            confirmedExisting++;
          } else if (existing.status === 'pending') {
            writeStmts.push(db.prepare(
              'UPDATE person_relations SET relation_status = ?, event_year = ?, note = ?, warnings_json = ? WHERE id = ?'
            ).bind(relStatus, eventYear, note, JSON.stringify(warnings), existing.id));
            confirmedExisting++;
          } else {
            skipped++;
          }
          continue;
        }

        writeStmts.push(db.prepare(`
          INSERT INTO person_relations (
            from_entry_type, from_entry_id, from_label, from_meta,
            to_entry_type, to_entry_id, to_label, to_meta,
            relation_type, relation_status, event_year, note,
            status, confirm_count, confirmed_by_users, warnings_json,
            source, submitted_by_user_id, submitted_by_name, submitted_by_email
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, ?, 'gedcom', ?, ?, ?)
        `).bind(
          fromType, fromId, fromCard.label, fromCard.meta,
          toType, toId, toCard.label, toCard.meta,
          relType, relStatus, eventYear, note,
          String(user.id), JSON.stringify(warnings),
          user.id, String(user.name || 'Дослідник').slice(0, 120), String(user.email || '').slice(0, 160)
        ));
        if (relType === 'father_of' || relType === 'mother_of') {
          revParentSet.add(`${fromType}:${fromId}|${toType}:${toId}`);
        }
        submitted++;
      }
      for (let wi = 0; wi < writeStmts.length; wi += 50) {
        await db.batch(writeStmts.slice(wi, wi + 50));
      }
      return jsonNoCache({ ok: true, submitted, confirmedExisting, skipped });
    }

    // 0a3b2. GET /api/persons/:id & POST /api/persons/ensure (Крок 2A: ліниве створення канонічної особи)
    const personByIdMatch = path.match(/^persons\/(\d+)$/);
    if (personByIdMatch && request.method === 'GET') {
      const bundle = await loadCanonicalPersonBundle(db, personByIdMatch[1]);
      if (!bundle) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      return jsonNoCache(bundle);
    }

    if (path === 'persons/ensure' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      if (user.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensurePersonsSchema(db);

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);

      const et = String(body.entry_type || '').trim().toLowerCase();
      const eid = String(body.entry_id || '').trim();
      const erole = String(body.entry_role || '').trim().toLowerCase();

      // Якщо передано прив'язку до архівного запису — спершу перевіряємо, чи вже існує особа
      if (et && eid && ['birth', 'marriage', 'death', 'grave', 'person'].includes(et)) {
        const existingPid = await resolveCanonicalPersonId(db, et, eid, erole);
        if (existingPid) {
          const bundle = await loadCanonicalPersonBundle(db, existingPid);
          if (bundle) return jsonNoCache({ ok: true, created: false, ...bundle });
        }

        let name = String(body.name || '').trim();
        let surname = String(body.surname || '').trim();
        let patronymic = String(body.patronymic || '').trim();
        let gender = ['M', 'F', 'U'].includes(String(body.gender || '').toUpperCase()) ? String(body.gender).toUpperCase() : 'U';
        let village = String(body.village || '').trim();
        let house = String(body.house || '').trim();
        let birthDate = String(body.birth_date || '').trim();
        let deathDate = String(body.death_date || '').trim();
        let birthYear = null;
        let deathYear = null;
        let isBirthApprox = 0;

        if (et === 'birth') {
          const row = await db.prepare('SELECT * FROM births WHERE id = ?').bind(eid).first();
          if (!row) return jsonNoCache({ error: 'Запис про народження не знайдено' }, 404);
          name = name || row.name || '';
          surname = surname || row.surname || '';
          village = village || row.village || '';
          house = house || row.house || '';
          birthDate = birthDate || row.birth_date || (row.year ? String(row.year) : '');
          birthYear = row.year ? Number(row.year) : null;
        } else if (et === 'marriage') {
          const row = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(eid).first();
          if (!row) return jsonNoCache({ error: 'Запис про шлюб не знайдено' }, 404);
          const isBride = erole === 'bride';
          name = name || (isBride ? row.bride_name : row.groom_name) || '';
          surname = surname || (isBride ? row.bride_surname : row.groom_surname) || '';
          village = village || (isBride ? row.bride_village : row.groom_village) || '';
          house = house || (isBride ? row.bride_house : row.groom_house) || '';
          gender = gender === 'U' ? (isBride ? 'F' : 'M') : gender;
          const mAge = parseAgeYears(isBride ? row.bride_age : row.groom_age);
          if (row.year && mAge !== null && mAge >= 14 && mAge <= 85) {
            birthYear = Number(row.year) - mAge;
            isBirthApprox = 1;
          }
        } else if (et === 'death') {
          const row = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(eid).first();
          if (!row) return jsonNoCache({ error: 'Запис про смерть не знайдено' }, 404);
          name = name || row.name || '';
          surname = surname || row.surname || '';
          village = village || row.village || '';
          house = house || row.house || '';
          deathDate = deathDate || row.death_date || (row.year ? String(row.year) : '');
          deathYear = row.year ? Number(row.year) : null;
          const dAge = parseAgeYears(row.age);
          if (deathYear && dAge !== null && dAge >= 0 && dAge <= 115) {
            birthYear = deathYear - dAge;
            isBirthApprox = 1;
          }
        } else if (et === 'grave') {
          const row = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(eid, eid).first();
          if (!row) return jsonNoCache({ error: 'Запис про пам’ятник не знайдено' }, 404);
          name = name || row.name || '';
          surname = surname || row.surname || '';
          patronymic = patronymic || row.patronymic || '';
          village = village || row.cemetery || '';
          birthDate = birthDate || row.birth_date || '';
          deathDate = deathDate || row.death_date || '';
          const by = String(birthDate).match(/(\d{4})/);
          const dy = String(deathDate).match(/(\d{4})/);
          if (by) birthYear = Number(by[1]);
          if (dy) deathYear = Number(dy[1]);
        }

        const ins = await db.prepare(`
          INSERT INTO persons (
            name, surname, patronymic, gender, village, house,
            birth_date, death_date, birth_year, death_year, is_birth_approx,
            origin, status, created_by_user_id, updated_by_user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'from_record', 'active', ?, ?)
        `).bind(
          name, surname, patronymic, gender, village, house,
          birthDate, deathDate, birthYear, deathYear, isBirthApprox,
          user.id, user.id
        ).run();
        const newPid = Number(ins.meta?.last_row_id || 0);
        if (!newPid) return jsonNoCache({ error: 'Не вдалося створити особу' }, 500);

        const srcRole = et === 'marriage' ? (erole === 'bride' ? 'bride' : 'groom') : 'subject';
        await db.prepare(`
          INSERT OR IGNORE INTO person_sources (person_id, entry_type, entry_id, entry_role, is_primary, status, source, created_by_user_id)
          VALUES (?, ?, ?, ?, 1, 'approved', 'auto', ?)
        `).bind(newPid, et, eid, srcRole, user.id).run();

        const bundle = await loadCanonicalPersonBundle(db, newPid);
        return jsonNoCache({ ok: true, created: true, ...bundle });
      }

      // Створення автономних/ручних осіб без архівного запису вимкнено (v25.16)
      return jsonNoCache({ error: 'Створення нових осіб без архівного запису вимкнено. Використовуйте наявні записи бази.' }, 403);
      // (вимкнено)
      const name = String(body.name || '').trim().slice(0, 120);
      const surname = String(body.surname || '').trim().slice(0, 120);
      if (!name && !surname) return jsonNoCache({ error: 'Вкажіть ім’я або прізвище особи' }, 400);
      const maidenSurname = String(body.maiden_surname || '').trim().slice(0, 120);
      const patronymic = String(body.patronymic || '').trim().slice(0, 120);
      const gender = ['M', 'F', 'U'].includes(String(body.gender || '').toUpperCase()) ? String(body.gender).toUpperCase() : 'U';
      const village = String(body.village || '').trim().slice(0, 160);
      const house = String(body.house || '').trim().slice(0, 40);
      const birthDate = String(body.birth_date || '').trim().slice(0, 40);
      const deathDate = String(body.death_date || '').trim().slice(0, 40);
      const birthYear = body.birth_year ? (parseInt(body.birth_year, 10) || null) : null;
      const deathYear = body.death_year ? (parseInt(body.death_year, 10) || null) : null;
      const isBirthApprox = body.is_birth_approx ? 1 : 0;
      const bioNote = String(body.bio_note || '').trim().slice(0, 1000);
      const origin = body.origin === 'inferred' ? 'inferred' : 'manual';
      const isStaff = user.role === 'admin' || user.role === 'moderator';
      const newStatus = isStaff ? 'active' : 'pending';

      const ins = await db.prepare(`
        INSERT INTO persons (
          name, surname, maiden_surname, patronymic, gender, village, house,
          birth_date, death_date, birth_year, death_year, is_birth_approx, bio_note,
          origin, status, created_by_user_id, updated_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        name, surname, maidenSurname, patronymic, gender, village, house,
        birthDate, deathDate, birthYear, deathYear, isBirthApprox, bioNote,
        origin, newStatus, user.id, user.id
      ).run();
      const newPid = Number(ins.meta?.last_row_id || 0);
      const bundle = await loadCanonicalPersonBundle(db, newPid);
      return jsonNoCache({ ok: true, created: true, status: newStatus, ...bundle });
    }

    // 0a3b2b. POST /api/persons/:id/edit & GET/POST /api/admin/person-edits* (Крок 2B)
    const personEditMatch = path.match(/^persons\/(\d+)\/edit$/);
    if (personEditMatch && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      if (user.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensurePersonsSchema(db);

      const pid = await resolveActivePersonId(db, personEditMatch[1]);
      if (!pid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      const current = await db.prepare('SELECT * FROM persons WHERE id = ?').bind(pid).first();
      if (!current) return jsonNoCache({ error: 'Особу не знайдено' }, 404);

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);

      const allowedFields = [
        'name', 'surname', 'maiden_surname', 'patronymic', 'gender',
        'village', 'house', 'birth_date', 'baptism_date', 'death_date',
        'birth_year', 'death_year', 'is_birth_approx', 'bio_note'
      ];
      const changes = {};
      for (const f of allowedFields) {
        if (!(f in body)) continue;
        let val = body[f];
        if (f === 'gender') {
          val = ['M', 'F', 'U'].includes(String(val || '').toUpperCase()) ? String(val).toUpperCase() : 'U';
        } else if (f === 'birth_year' || f === 'death_year') {
          const parsed = parseInt(String(val ?? ''), 10);
          val = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        } else if (f === 'is_birth_approx') {
          val = val ? 1 : 0;
        } else {
          val = String(val ?? '').trim().slice(0, f === 'bio_note' ? 1000 : 160);
        }
        const curVal = (f === 'birth_year' || f === 'death_year') ? (current[f] ?? null) : (f === 'is_birth_approx' ? Number(current[f] || 0) : String(current[f] ?? ''));
        if (val !== curVal) changes[f] = val;
      }

      if (!Object.keys(changes).length) {
        const bundle = await loadCanonicalPersonBundle(db, pid);
        return jsonNoCache({ ok: true, applied: false, unchanged: true, ...bundle });
      }

      const note = String(body.note || '').trim().slice(0, 600);
      const isStaff = user.role === 'admin' || user.role === 'moderator';

      if (isStaff) {
        const sets = [];
        const binds = [];
        for (const [k, v] of Object.entries(changes)) {
          sets.push(`${k} = ?`);
          binds.push(v);
        }
        sets.push('updated_by_user_id = ?', "updated_at = datetime('now')");
        binds.push(user.id, pid);
        await db.prepare(`UPDATE persons SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
        const bundle = await loadCanonicalPersonBundle(db, pid);
        return jsonNoCache({ ok: true, applied: true, status: 'approved', ...bundle });
      }

      const ins = await db.prepare(`
        INSERT INTO person_edit_suggestions (person_id, field_changes_json, note, status, submitted_by_user_id, submitted_by_name)
        VALUES (?, ?, ?, 'pending', ?, ?)
      `).bind(pid, JSON.stringify(changes), note, user.id, String(user.name || 'Користувач').slice(0, 120)).run();
      return jsonNoCache({ ok: true, applied: false, status: 'pending', suggestionId: Number(ins.meta?.last_row_id || 0) });
    }

    if (path === 'admin/person-edits' && request.method === 'GET') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const st = String(url.searchParams.get('status') || 'all').trim();
      const where = ['pending', 'approved', 'rejected'].includes(st) ? 'WHERE s.status = ?' : '';
      const q = where
        ? db.prepare(`SELECT s.*, p.name AS person_name, p.surname AS person_surname FROM person_edit_suggestions s LEFT JOIN persons p ON p.id = s.person_id ${where} ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, s.id DESC LIMIT 200`).bind(st)
        : db.prepare(`SELECT s.*, p.name AS person_name, p.surname AS person_surname FROM person_edit_suggestions s LEFT JOIN persons p ON p.id = s.person_id ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, s.id DESC LIMIT 200`);
      const [rows, cntRows] = await Promise.all([
        q.all(),
        db.prepare('SELECT status, COUNT(*) AS c FROM person_edit_suggestions GROUP BY status').all()
      ]);
      const counts = { all: 0, pending: 0, approved: 0, rejected: 0 };
      for (const cr of (cntRows.results || [])) {
        const k = String(cr.status || '');
        const c = Number(cr.c || 0);
        counts.all += c;
        if (k in counts) counts[k] = c;
      }
      const items = (rows.results || []).map(r => {
        let changes = {};
        try { changes = JSON.parse(r.field_changes_json || '{}'); } catch (_) {}
        return { ...r, changes };
      });
      return jsonNoCache({ items, counts });
    }

    if (path === 'admin/person-edits/moderate' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const id = parseInt(body.id, 10) || 0;
      const action = String(body.action || '').trim();
      if (!id) return jsonNoCache({ error: 'Не вказано ID заявки' }, 400);
      const existing = await db.prepare('SELECT * FROM person_edit_suggestions WHERE id = ?').bind(id).first();
      if (!existing) return jsonNoCache({ error: 'Заявку не знайдено' }, 404);

      if (action === 'delete') {
        await db.prepare('DELETE FROM person_edit_suggestions WHERE id = ?').bind(id).run();
        return jsonNoCache({ ok: true, deleted: true });
      }
      if (action === 'approve') {
        let changes = {};
        try { changes = JSON.parse(existing.field_changes_json || '{}'); } catch (_) {}
        const allowed = new Set([
          'name', 'surname', 'maiden_surname', 'patronymic', 'gender',
          'village', 'house', 'birth_date', 'baptism_date', 'death_date',
          'birth_year', 'death_year', 'is_birth_approx', 'bio_note'
        ]);
        const sets = [];
        const binds = [];
        for (const [k, v] of Object.entries(changes)) {
          if (!allowed.has(k)) continue;
          sets.push(`${k} = ?`);
          binds.push(v);
        }
        if (sets.length) {
          sets.push('updated_by_user_id = ?', "updated_at = datetime('now')");
          binds.push(_staffActor.id || 0, existing.person_id);
          await db.prepare(`UPDATE persons SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
        }
        await db.prepare("UPDATE person_edit_suggestions SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now'), admin_note = ? WHERE id = ?")
          .bind(String(_staffActor.email || _staffActor.name || 'staff'), String(body.admin_note || '').trim().slice(0, 300), id).run();
        return jsonNoCache({ ok: true, status: 'approved' });
      }
      if (action === 'reject') {
        await db.prepare("UPDATE person_edit_suggestions SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now'), admin_note = ? WHERE id = ?")
          .bind(String(_staffActor.email || _staffActor.name || 'staff'), String(body.admin_note || '').trim().slice(0, 300), id).run();
        return jsonNoCache({ ok: true, status: 'rejected' });
      }
      return jsonNoCache({ error: 'Невідома дія' }, 400);
    }

    if (path === 'admin/person-sources' && request.method === 'GET') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const st = String(url.searchParams.get('status') || 'pending').trim();
      const where = ['pending', 'approved', 'rejected'].includes(st) ? 'WHERE ps.status = ?' : '';
      const q = where
        ? db.prepare(`SELECT ps.*, p.name AS person_name, p.surname AS person_surname, u.name AS user_name, u.email AS user_email FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id LEFT JOIN users u ON u.id = ps.created_by_user_id ${where} AND ps.source = 'user' ORDER BY ps.id DESC LIMIT 100`).bind(st)
        : db.prepare(`SELECT ps.*, p.name AS person_name, p.surname AS person_surname, u.name AS user_name, u.email AS user_email FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id LEFT JOIN users u ON u.id = ps.created_by_user_id WHERE ps.source = 'user' ORDER BY CASE ps.status WHEN 'pending' THEN 0 ELSE 1 END, ps.id DESC LIMIT 100`);
      const rows = (await q.all()).results || [];
      const items = [];
      for (const r of rows) {
        const other = await db.prepare(`
          SELECT ps.person_id, p.name, p.surname
          FROM person_sources ps JOIN persons p ON p.id = ps.person_id
          WHERE ps.entry_type = ? AND ps.entry_id = ? AND ps.entry_role = ?
            AND ps.status = 'approved' AND p.status != 'merged' AND ps.person_id != ?
          LIMIT 1
        `).bind(r.entry_type, r.entry_id, r.entry_role || 'subject', r.person_id).first();
        items.push({
          ...r,
          willMergeFromPersonId: other ? Number(other.person_id) : null,
          willMergeFromLabel: other ? `${other.name || ''} ${other.surname || ''}`.trim() : ''
        });
      }
      return jsonNoCache({ items });
    }

    if (path === 'admin/person-sources/moderate' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const id = parseInt(body.id, 10) || 0;
      const action = String(body.action || '').trim();
      if (!id) return jsonNoCache({ error: 'Не вказано ID прив’язки' }, 400);
      const existing = await db.prepare('SELECT * FROM person_sources WHERE id = ?').bind(id).first();
      if (!existing) return jsonNoCache({ error: 'Запит прив’язки не знайдено' }, 404);

      if (action === 'reject' || action === 'delete') {
        await db.prepare('DELETE FROM person_sources WHERE id = ?').bind(id).run();
        return jsonNoCache({ ok: true, status: 'rejected' });
      }
      if (action === 'approve') {
        const tgtPid = await resolveActivePersonId(db, existing.person_id);
        if (!tgtPid) return jsonNoCache({ error: 'Цільову особу не знайдено' }, 404);
        const other = await db.prepare(`
          SELECT ps.person_id
          FROM person_sources ps JOIN persons p ON p.id = ps.person_id
          WHERE ps.entry_type = ? AND ps.entry_id = ? AND ps.entry_role = ?
            AND ps.status = 'approved' AND p.status != 'merged' AND ps.person_id != ?
          LIMIT 1
        `).bind(existing.entry_type, existing.entry_id, existing.entry_role || 'subject', tgtPid).first();

        let mergedFromPersonId = null;
        if (other && Number(other.person_id) !== tgtPid) {
          const mRes = await mergePersonsSafe(db, other.person_id, tgtPid, _staffActor);
          if (mRes.merged) mergedFromPersonId = mRes.srcPid;
        }
        await db.prepare("UPDATE person_sources SET status = 'approved', person_id = ? WHERE id = ?").bind(tgtPid, id).run();
        return jsonNoCache({ ok: true, status: 'approved', mergedFromPersonId, intoPersonId: tgtPid });
      }
      return jsonNoCache({ error: 'Невідома дія' }, 400);
    }

    // 0a3b2c. POST /api/persons/:id/events*, POST /api/persons/:id/sources* (Крок 2C)
    const personEventsMatch = path.match(/^persons\/(\d+)\/events$/);
    if (personEventsMatch && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      if (user.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensurePersonsSchema(db);
      const pid = await resolveActivePersonId(db, personEventsMatch[1]);
      if (!pid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);

      const allowedEvTypes = new Set(['birth', 'baptism', 'marriage', 'death', 'burial', 'migration', 'other']);
      const evType = allowedEvTypes.has(String(body.event_type || '').toLowerCase()) ? String(body.event_type).toLowerCase() : 'other';
      const evDate = String(body.event_date || '').trim().slice(0, 60);
      const evYearRaw = parseInt(String(body.event_year ?? ''), 10);
      const yrFromDate = evDate.match(/(\d{4})/);
      const evYear = (Number.isFinite(evYearRaw) && evYearRaw > 0) ? evYearRaw : (yrFromDate ? Number(yrFromDate[1]) : null);
      const isApprox = body.is_approx ? 1 : 0;
      const place = String(body.place || '').trim().slice(0, 160);
      const house = String(body.house || '').trim().slice(0, 40);
      const description = String(body.description || '').trim().slice(0, 800);
      const srcType = String(body.source_entry_type || '').trim().slice(0, 30).toLowerCase();
      const srcId = String(body.source_entry_id || '').trim().slice(0, 80);

      const isStaff = user.role === 'admin' || user.role === 'moderator';
      const status = isStaff ? 'approved' : 'pending';

      let metaJson = '';
      if (evType === 'marriage') {
        const spName = String(body.spouse_name || '').trim().slice(0, 120);
        const rawSpPid = parseInt(String(body.spouse_person_id ?? ''), 10);
        let spPid = (Number.isFinite(rawSpPid) && rawSpPid > 0 && rawSpPid !== pid) ? rawSpPid : null;
        if (spPid) {
          const resolvedSp = await resolveActivePersonId(db, spPid);
          spPid = (resolvedSp && resolvedSp !== pid) ? resolvedSp : null;
        }
        if (spName || spPid) {
          metaJson = JSON.stringify({ ...(spName ? { spouse_name: spName } : {}), ...(spPid ? { spouse_person_id: spPid } : {}) });
        }
      }

      const ins = await db.prepare(`
        INSERT INTO person_events (person_id, event_type, event_date, event_year, is_approx, place, house, description, source_entry_type, source_entry_id, status, meta_json, created_by_user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(pid, evType, evDate, evYear, isApprox, place, house, description, srcType, srcId, status, metaJson, user.id).run();
      const bundle = await loadCanonicalPersonBundle(db, pid);
      return jsonNoCache({ ok: true, id: Number(ins.meta?.last_row_id || 0), status, ...bundle });
    }

    if (path === 'persons/search-spouse' && request.method === 'GET') {
      const user = await getAuthUser(request, env, db);
      const staffChk = user ? null : await requireStaff(request, env, db, 'moderator');
      if (!user && staffChk?.error) return staffChk.error;
      await ensurePersonsSchema(db);
      const q = String(url.searchParams.get('q') || '').trim();
      const yrRaw = parseInt(String(url.searchParams.get('year') || ''), 10);
      const marrYr = (Number.isFinite(yrRaw) && yrRaw >= 1650 && yrRaw <= 2030) ? yrRaw : null;
      const exclId = parseInt(String(url.searchParams.get('exclude_id') || ''), 10) || 0;
      const tokens = q.replace(/[,;()]+/g, ' ').split(/\s+/).map(t => t.trim()).filter(t => t.length >= 2).slice(0, 4);
      if (!tokens.length) return jsonNoCache({ items: [] });

      const conds = ["p.status = 'active'"];
      const binds = [];
      if (exclId > 0) { conds.push('p.id != ?'); binds.push(exclId); }
      for (const tok of tokens) {
        const pat = `%${tok.toLowerCase()}%`;
        conds.push("(LOWER(p.surname) LIKE ? OR LOWER(p.name) LIKE ? OR LOWER(COALESCE(p.maiden_surname, '')) LIKE ?)");
        binds.push(pat, pat, pat);
      }
      if (marrYr) {
        conds.push('(p.birth_year IS NULL OR (p.birth_year BETWEEN ? AND ?))');
        binds.push(marrYr - 68, marrYr - 13);
      }
      const rowsRes = await db.prepare(`
        SELECT p.id, p.name, p.surname, p.maiden_surname, p.gender, p.birth_date, p.birth_year,
               p.death_date, p.death_year, p.village, p.house,
               (SELECT b.father_name FROM person_sources ps JOIN births b ON b.id = ps.entry_id
                WHERE ps.person_id = p.id AND ps.entry_type = 'birth' AND ps.status = 'approved' LIMIT 1) AS father_name,
               (SELECT b.mother_name FROM person_sources ps JOIN births b ON b.id = ps.entry_id
                WHERE ps.person_id = p.id AND ps.entry_type = 'birth' AND ps.status = 'approved' LIMIT 1) AS mother_name,
               (SELECT b.mother_maiden FROM person_sources ps JOIN births b ON b.id = ps.entry_id
                WHERE ps.person_id = p.id AND ps.entry_type = 'birth' AND ps.status = 'approved' LIMIT 1) AS mother_maiden
        FROM persons p
        WHERE ${conds.join(' AND ')}
        ORDER BY CASE WHEN p.birth_year IS NOT NULL THEN 0 ELSE 1 END ASC, p.birth_year DESC, p.id ASC
        LIMIT 20
      `).bind(...binds).all();
      const items = (rowsRes.results || []).map(r => {
        const ageAtMarr = (marrYr && r.birth_year) ? (marrYr - Number(r.birth_year)) : null;
        return {
          id: Number(r.id),
          name: r.name || '',
          surname: r.surname || '',
          maiden_surname: r.maiden_surname || '',
          gender: r.gender || '',
          birth_date: r.birth_date || '',
          birth_year: r.birth_year ? Number(r.birth_year) : null,
          death_date: r.death_date || '',
          death_year: r.death_year ? Number(r.death_year) : null,
          village: r.village || '',
          house: r.house || '',
          father_name: r.father_name || '',
          mother_name: r.mother_name || '',
          mother_maiden: r.mother_maiden || '',
          age_at_event: ageAtMarr
        };
      });
      if (marrYr) {
        items.sort((a, b) => {
          const da = a.age_at_event !== null ? Math.abs(a.age_at_event - 24) : 99;
          const dbv = b.age_at_event !== null ? Math.abs(b.age_at_event - 24) : 99;
          return da - dbv;
        });
      }
      return jsonNoCache({ items: items.slice(0, 15) });
    }

    const personEventsDelMatch = path.match(/^persons\/(\d+)\/events\/delete$/);
    if (personEventsDelMatch && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      const { user: staffByKey } = await requireStaff(request, env, db, 'moderator');
      if (!user && !staffByKey) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const evId = parseInt(String(body.id || ''), 10) || 0;
      if (!evId) return jsonNoCache({ error: 'Не вказано ID події' }, 400);
      const row = await db.prepare('SELECT id, person_id, status, created_by_user_id FROM person_events WHERE id = ?').bind(evId).first();
      if (!row) return jsonNoCache({ error: 'Подію не знайдено' }, 404);
      const isStaff = Boolean(staffByKey) || (user && (user.is_owner || user.role === 'owner' || user.role === 'admin' || user.role === 'moderator'));
      if (!isStaff && !(user && row.status === 'pending' && Number(row.created_by_user_id) === Number(user.id))) {
        return jsonNoCache({ error: 'Недостатньо прав' }, 403);
      }
      await db.prepare('DELETE FROM person_events WHERE id = ?').bind(evId).run();
      return jsonNoCache({ ok: true, deleted: true });
    }

    const personEventsUpdMatch = path.match(/^persons\/(\d+)\/events\/update$/);
    if (personEventsUpdMatch && request.method === 'POST') {
      const { user: staffUser, error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const pid = await resolveActivePersonId(db, personEventsUpdMatch[1]);
      if (!pid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      const body = await request.json().catch(() => ({}));
      const evId = parseInt(String(body.id || ''), 10) || 0;
      if (!evId) return jsonNoCache({ error: 'Не вказано ID події' }, 400);
      const row = await db.prepare('SELECT * FROM person_events WHERE id = ?').bind(evId).first();
      if (!row) return jsonNoCache({ error: 'Подію не знайдено' }, 404);
      const evDate = String(body.event_date ?? row.event_date ?? '').trim().slice(0, 40);
      const ym = evDate.match(/(1[6-9]\d{2}|20[0-2]\d)/);
      const evYear = body.event_year !== undefined && body.event_year !== '' && body.event_year !== null
        ? (parseInt(String(body.event_year), 10) || null)
        : (ym ? Number(ym[1]) : null);
      const isApprox = body.is_approx !== undefined ? (body.is_approx ? 1 : 0) : (evDate.startsWith('~') ? 1 : 0);
      const place = String(body.place ?? row.place ?? '').trim().slice(0, 120);
      const house = String(body.house ?? row.house ?? '').trim().slice(0, 30);
      const description = String(body.description ?? row.description ?? '').trim().slice(0, 500);
      let metaObj = {};
      try { metaObj = row.meta_json ? JSON.parse(row.meta_json) : {}; } catch (_) {}
      if (body.spouse_name !== undefined) {
        const sp = String(body.spouse_name || '').trim().slice(0, 120);
        if (sp) metaObj.spouse_name = sp;
        else delete metaObj.spouse_name;
      }
      await db.prepare(
        `UPDATE person_events SET event_date = ?, event_year = ?, is_approx = ?, place = ?, house = ?, description = ?, meta_json = ? WHERE id = ?`
      ).bind(evDate, evYear, isApprox, place, house, description, JSON.stringify(metaObj), evId).run();
      if (row.event_type === 'death' && evYear) {
        await db.prepare(`UPDATE persons SET death_year = COALESCE(death_year, ?), death_date = CASE WHEN COALESCE(death_date,'')='' THEN ? ELSE death_date END WHERE id = ?`).bind(evYear, evDate || String(evYear), pid).run().catch(() => {});
      } else if (row.event_type === 'birth' && evYear) {
        await db.prepare(`UPDATE persons SET birth_year = COALESCE(birth_year, ?), birth_date = CASE WHEN COALESCE(birth_date,'')='' THEN ? ELSE birth_date END WHERE id = ?`).bind(evYear, evDate || String(evYear), pid).run().catch(() => {});
      }
      await logAudit(db, staffUser, 'person_event_update', `person #${pid} / event #${evId}`, `Оновлено подію #${evId} (${row.event_type}): ${evDate || evYear || '—'} ${place}`);
      return jsonNoCache({ ok: true, id: evId });
    }

    const unlinkChildMatch = path.match(/^persons\/(\d+)\/unlink-child$/);
    if (unlinkChildMatch && request.method === 'POST') {
      const { user: staffUser, error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const pid = await resolveActivePersonId(db, unlinkChildMatch[1]);
      if (!pid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      const body = await request.json().catch(() => ({}));
      const childBirthId = String(body.child_birth_id || '').trim();
      if (!childBirthId) return jsonNoCache({ error: 'Не вказано ID запису дитини' }, 400);
      const srcRows = await db.prepare(`SELECT entry_type, entry_id FROM person_sources WHERE person_id = ? AND status = 'approved'`).bind(pid).all();
      const fromIds = [String(pid), ...(srcRows.results || []).map(r => String(r.entry_id))];
      const uniqFrom = [...new Set(fromIds)];
      const ph = uniqFrom.map(() => '?').join(',');
      await db.prepare(
        `DELETE FROM person_relations WHERE relation_type IN ('father_of', 'mother_of') AND from_entry_id IN (${ph}) AND to_entry_type = 'birth' AND to_entry_id = ?`
      ).bind(...uniqFrom, childBirthId).run();
      await db.prepare(
        `INSERT OR IGNORE INTO person_source_blocks (person_id, entry_type, entry_id, reason, created_by_user_id) VALUES (?, 'child_birth', ?, 'unlink_child', ?)`
      ).bind(pid, childBirthId, staffUser?.id || 0).run();
      await logAudit(db, staffUser, 'person_unlink_child', `person #${pid} ✂️ child #${childBirthId}`, `Відв’язано дитину (birth #${childBirthId}) від особи #${pid}`);
      return jsonNoCache({ ok: true, unlinked: true });
    }

    // 0a3b2c-split. POST /api/persons/:id/detach-source (v25.74.0: розділення / перенесення / відв'язування джерела)
    const detachMatch = path.match(/^persons\/(\d+)\/detach-source$/);
    if (detachMatch && request.method === 'POST') {
      const { user: staffUser, error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const pid = await resolveActivePersonId(db, detachMatch[1]);
      if (!pid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);

      const entryType = String(body.entry_type || '').trim().toLowerCase();
      const entryId = String(body.entry_id || '').trim();
      const mode = String(body.mode || 'new_person').trim().toLowerCase(); // new_person | move_existing | unlink_only
      const targetPidRaw = parseInt(String(body.target_person_id || ''), 10) || 0;
      if (!['birth', 'marriage', 'death', 'grave'].includes(entryType) || !entryId) {
        return jsonNoCache({ error: 'Некоректний тип або ID джерела' }, 400);
      }

      const existingLink = await db.prepare(
        `SELECT id, entry_role, is_primary FROM person_sources WHERE person_id = ? AND entry_type = ? AND entry_id = ? AND status = 'approved' LIMIT 1`
      ).bind(pid, entryType, entryId).first();
      if (!existingLink) {
        return jsonNoCache({ error: 'Це джерело не прив’язане до вказаної особи' }, 404);
      }
      const entryRole = String(existingLink.entry_role || 'subject');

      const recalcPersonDates = async (targetPersonId) => {
        const srcs = await db.prepare(
          `SELECT entry_type, entry_id FROM person_sources WHERE person_id = ? AND status = 'approved'`
        ).bind(targetPersonId).all();
        const list = srcs.results || [];
        let newBd = '', newBy = null, newDd = '', newDy = null;
        const bSrc = list.find(s => s.entry_type === 'birth');
        const dSrc = list.find(s => s.entry_type === 'death');
        const gSrc = list.find(s => s.entry_type === 'grave');
        if (bSrc) {
          const br = await db.prepare(`SELECT birth_date, year FROM births WHERE id = ?`).bind(bSrc.entry_id).first();
          if (br) { newBd = br.birth_date || ''; newBy = br.year ? Number(br.year) : null; }
        }
        if (dSrc) {
          const dr = await db.prepare(`SELECT death_date, year FROM deaths WHERE id = ?`).bind(dSrc.entry_id).first();
          if (dr) { newDd = dr.death_date || ''; newDy = dr.year ? Number(dr.year) : null; }
        }
        if (gSrc) {
          const gr = await db.prepare(`SELECT birth_date, death_date FROM graves WHERE id = ?`).bind(gSrc.entry_id).first();
          if (gr) {
            if (!newBd && gr.birth_date) {
              newBd = gr.birth_date;
              const ym = String(gr.birth_date).match(/(1[7-9]\d{2}|20[0-2]\d)/);
              if (ym) newBy = Number(ym[1]);
            }
            if (!newDd && gr.death_date) {
              newDd = gr.death_date;
              const ym = String(gr.death_date).match(/(1[7-9]\d{2}|20[0-2]\d)/);
              if (ym) newDy = Number(ym[1]);
            }
          }
        }
        const curP = await db.prepare(`SELECT birth_date, birth_year, death_date, death_year FROM persons WHERE id = ?`).bind(targetPersonId).first();
        if (curP) {
          const finalBd = newBd || (entryType === 'birth' || entryType === 'grave' ? '' : (curP.birth_date || ''));
          const finalBy = newBy !== null ? newBy : (entryType === 'birth' || entryType === 'grave' ? null : curP.birth_year);
          const finalDd = newDd || (entryType === 'death' || entryType === 'grave' ? '' : (curP.death_date || ''));
          const finalDy = newDy !== null ? newDy : (entryType === 'death' || entryType === 'grave' ? null : curP.death_year);
          await db.prepare(
            `UPDATE persons SET birth_date = ?, birth_year = ?, death_date = ?, death_year = ?, updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?`
          ).bind(finalBd, finalBy, finalDd, finalDy, staffUser?.id || 0, targetPersonId).run();
        }
      };

      // Remove link from old person + add anti-remerge block
      await db.batch([
        db.prepare(`DELETE FROM person_sources WHERE person_id = ? AND entry_type = ? AND entry_id = ?`).bind(pid, entryType, entryId),
        db.prepare(`INSERT OR IGNORE INTO person_source_blocks (person_id, entry_type, entry_id, reason, created_by_user_id) VALUES (?, ?, ?, ?, ?)`).bind(pid, entryType, entryId, mode, staffUser?.id || 0)
      ]);
      await recalcPersonDates(pid);

      let newPersonId = null;
      let newPersonName = '';
      let movedToId = null;

      if (mode === 'new_person') {
        let pName = '', pSur = '', pGender = '', pVil = '', pHouse = '', pBd = '', pBy = null, pDd = '', pDy = null, pApprox = 0;
        if (entryType === 'marriage') {
          const mr = await db.prepare(`SELECT * FROM marriages WHERE id = ?`).bind(entryId).first();
          if (mr) {
            const isGroom = entryRole === 'groom';
            pName = (isGroom ? mr.groom_name : mr.bride_name) || '';
            pSur = (isGroom ? mr.groom_surname : mr.bride_surname) || '';
            pGender = isGroom ? 'M' : 'F';
            pVil = (isGroom ? mr.groom_village : mr.bride_village) || '';
            pHouse = (isGroom ? mr.groom_house : mr.bride_house) || '';
            const ageNum = parseInt(String((isGroom ? mr.groom_age : mr.bride_age) || ''), 10);
            if (mr.year && Number.isFinite(ageNum) && ageNum > 10 && ageNum < 90) {
              pBy = Number(mr.year) - ageNum;
              pBd = `~${pBy}`;
              pApprox = 1;
            }
          }
        } else if (entryType === 'death') {
          const dr = await db.prepare(`SELECT * FROM deaths WHERE id = ?`).bind(entryId).first();
          if (dr) {
            pName = dr.name || ''; pSur = dr.surname || ''; pVil = dr.village || ''; pHouse = dr.house || '';
            pDd = dr.death_date || (dr.year ? String(dr.year) : '');
            pDy = dr.year ? Number(dr.year) : null;
            const ageNum = parseInt(String(dr.age || ''), 10);
            if (pDy && Number.isFinite(ageNum) && ageNum >= 0 && ageNum < 115) {
              pBy = pDy - ageNum; pBd = `~${pBy}`; pApprox = 1;
            }
          }
        } else if (entryType === 'grave') {
          const gr = await db.prepare(`SELECT * FROM graves WHERE id = ?`).bind(entryId).first();
          if (gr) {
            pName = gr.name || ''; pSur = gr.surname || ''; pVil = gr.cemetery || '';
            pBd = gr.birth_date || ''; pDd = gr.death_date || '';
            const bym = String(pBd).match(/(1[7-9]\d{2}|20[0-2]\d)/); if (bym) pBy = Number(bym[1]);
            const dym = String(pDd).match(/(1[7-9]\d{2}|20[0-2]\d)/); if (dym) pDy = Number(dym[1]);
          }
        } else if (entryType === 'birth') {
          const br = await db.prepare(`SELECT * FROM births WHERE id = ?`).bind(entryId).first();
          if (br) {
            pName = br.name || ''; pSur = br.surname || ''; pVil = br.village || ''; pHouse = br.house || '';
            pBd = br.birth_date || ''; pBy = br.year ? Number(br.year) : null;
          }
        }
        const ins = await db.prepare(
          `INSERT INTO persons (name, surname, gender, village, house, birth_date, birth_year, death_date, death_year, is_birth_approx, origin, status, created_by_user_id, updated_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'split', 'active', ?, ?)`
        ).bind(pName, pSur, pGender, pVil, pHouse, pBd, pBy, pDd, pDy, pApprox, staffUser?.id || 0, staffUser?.id || 0).run();
        newPersonId = Number(ins.meta?.last_row_id || 0);
        newPersonName = `${pName} ${pSur}`.trim() || `Особа #${newPersonId}`;
        if (newPersonId) {
          await db.prepare(
            `INSERT OR IGNORE INTO person_sources (person_id, entry_type, entry_id, entry_role, is_primary, status, source, created_by_user_id)
             VALUES (?, ?, ?, ?, 1, 'approved', 'manual_split', ?)`
          ).bind(newPersonId, entryType, entryId, entryRole, staffUser?.id || 0).run();
        }
        await logAudit(db, staffUser, 'person_split', `#${pid} → #${newPersonId}`, `Відділено ${entryType} #${entryId} від особи #${pid} у нову особу #${newPersonId} (${newPersonName})`);
      } else if (mode === 'move_existing') {
        const tgtPid = await resolveActivePersonId(db, targetPidRaw);
        if (!tgtPid || tgtPid === pid) {
          return jsonNoCache({ error: 'Вкажіть коректний ID цільової особи' }, 400);
        }
        await db.prepare(
          `INSERT OR IGNORE INTO person_sources (person_id, entry_type, entry_id, entry_role, is_primary, status, source, created_by_user_id)
           VALUES (?, ?, ?, ?, 0, 'approved', 'manual_move', ?)`
        ).bind(tgtPid, entryType, entryId, entryRole, staffUser?.id || 0).run();
        await recalcPersonDates(tgtPid);
        movedToId = tgtPid;
        await logAudit(db, staffUser, 'person_source_move', `#${pid} → #${tgtPid}`, `Перенесено ${entryType} #${entryId} з особи #${pid} на особу #${tgtPid}`);
      } else {
        await logAudit(db, staffUser, 'person_source_unlink', `#${pid}`, `Відв'язано ${entryType} #${entryId} від особи #${pid} без створення нової картки`);
      }

      return jsonNoCache({ ok: true, mode, detachedFrom: pid, entryType, entryId, newPersonId, newPersonName, movedToId });
    }

    const personSourcesMatch = path.match(/^persons\/(\d+)\/sources$/);
    if (personSourcesMatch && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ error: 'Потрібна авторизація' }, 401);
      if (user.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensurePersonsSchema(db);
      const pid = await resolveActivePersonId(db, personSourcesMatch[1]);
      if (!pid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);

      const et = String(body.entry_type || '').trim().toLowerCase();
      const eid = String(body.entry_id || '').trim();
      if (et === 'child_birth' && eid) {
        const chRow = await db.prepare('SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden FROM births WHERE id = ?').bind(eid).first();
        if (!chRow) return jsonNoCache({ error: 'Запис народження дитини не знайдено в базі' }, 404);

        await ensureRelationsTable(db);
        const parentBundle = await loadCanonicalPersonBundle(db, pid);
        const parentP = parentBundle?.person || {};
        const parentBirthSrc = (parentBundle?.sources || []).find(s => s.entry_type === 'birth' && s.status === 'approved');
        const fromType = parentBirthSrc ? 'birth' : 'person';
        const fromId = parentBirthSrc ? String(parentBirthSrc.entry_id) : String(pid);

        const reqRole = String(body.parent_role || '').toLowerCase();
        const relType = reqRole === 'mother'
          ? 'mother_of'
          : (reqRole === 'father' ? 'father_of' : (parentP.gender === 'F' ? 'mother_of' : 'father_of'));
        const oppRelType = relType === 'father_of' ? 'mother_of' : 'father_of';

        const fromLabel = [parentP.name, parentP.surname].filter(Boolean).join(' ').trim() || `Особа #${pid}`;
        const fromMeta = [parentP.birth_date || parentP.birth_year || '', parentP.village || ''].filter(Boolean).join(' · ');
        const toLabel = [chRow.name, chRow.surname].filter(Boolean).join(' ').trim() || `Запис #${chRow.id}`;
        const toMeta = [chRow.birth_date || chRow.year || '', chRow.village || ''].filter(Boolean).join(' · ');

        const pairMode = String(body.pair_mode || 'new_from_metric').toLowerCase();
        const partnerLabel = String(body.partner_label || '').trim().slice(0, 160);
        const partnerBirthId = String(body.partner_birth_id || '').trim();
        const partnerPersonId = parseInt(String(body.partner_person_id || ''), 10) || 0;

        const metricOtherParent = relType === 'father_of'
          ? [chRow.mother_name, chRow.mother_maiden].filter(Boolean).join(' ').trim()
          : [chRow.father_name, chRow.surname].filter(Boolean).join(' ').trim();

        const relNote = pairMode === 'existing' && partnerLabel
          ? `Прив’язано запис народження дитини (існуюча пара: ${fromLabel} + ${partnerLabel})`
          : `Взято з метрики народження дитини (нова пара батьків${metricOtherParent ? ': ' + fromLabel + ' + ' + metricOtherParent : ''})`;

        const isStaff = user.role === 'admin' || user.role === 'moderator';
        const status = isStaff ? 'approved' : 'pending';

        const upsertRel = async (fType, fId, fLbl, fMet, rType) => {
          await db.prepare(`
            INSERT OR IGNORE INTO person_relations (
              from_entry_type, from_entry_id, from_label, from_meta,
              to_entry_type, to_entry_id, to_label, to_meta,
              relation_type, relation_status, event_year, note, status, source,
              submitted_by_user_id, submitted_by_name, submitted_by_email,
              reviewed_by, reviewed_at
            ) VALUES (?, ?, ?, ?, 'birth', ?, ?, ?, ?, 'biological', ?, ?, ?, 'link_child_birth', ?, ?, ?, ?, ?)
          `).bind(
            fType, fId, fLbl, fMet,
            String(chRow.id), toLabel, toMeta,
            rType, chRow.year ? String(chRow.year) : '', relNote, status,
            user.id || 0, String(user.name || '').slice(0, 120), String(user.email || '').slice(0, 160),
            isStaff ? String(user.name || 'Адміністратор').slice(0, 120) : '',
            isStaff ? new Date().toISOString() : ''
          ).run();
          if (isStaff) {
            await db.prepare(`
              UPDATE person_relations
              SET status = 'approved', note = ?, reviewed_by = ?, reviewed_at = datetime('now')
              WHERE from_entry_type = ? AND from_entry_id = ? AND to_entry_type = 'birth' AND to_entry_id = ? AND relation_type = ?
            `).bind(relNote, String(user.name || 'Адміністратор').slice(0, 120), fType, fId, String(chRow.id), rType).run();
          }
        };

        await upsertRel(fromType, fromId, fromLabel, fromMeta, relType);

        if (pairMode === 'existing' && (partnerBirthId || partnerPersonId)) {
          let pFromType = partnerBirthId ? 'birth' : 'person';
          let pFromId = partnerBirthId || String(partnerPersonId);
          let pFromLabel = partnerLabel || `Особа #${pFromId}`;
          let pFromMeta = '';
          if (!partnerBirthId && partnerPersonId) {
            const pBundle = await loadCanonicalPersonBundle(db, partnerPersonId).catch(() => null);
            const pBSrc = (pBundle?.sources || []).find(s => s.entry_type === 'birth' && s.status === 'approved');
            if (pBSrc) {
              pFromType = 'birth';
              pFromId = String(pBSrc.entry_id);
            }
            if (pBundle?.person) {
              pFromLabel = [pBundle.person.name, pBundle.person.surname].filter(Boolean).join(' ').trim() || pFromLabel;
              pFromMeta = [pBundle.person.birth_date || pBundle.person.birth_year || '', pBundle.person.village || ''].filter(Boolean).join(' · ');
            }
          }
          await upsertRel(pFromType, pFromId, pFromLabel, pFromMeta, oppRelType);
        }

        const bundle = await loadCanonicalPersonBundle(db, pid);
        return jsonNoCache({ ok: true, status, relationCreated: true, pairMode, childBirthId: String(chRow.id), ...bundle });
      }
      if (!['birth', 'marriage', 'death', 'grave'].includes(et) || !eid) {
        return jsonNoCache({ error: 'Вкажіть коректний тип і ID запису' }, 400);
      }
      const role = et === 'marriage'
        ? (String(body.entry_role || '').toLowerCase() === 'bride' ? 'bride' : 'groom')
        : 'subject';

      // Перевіряємо існування запису в архівній таблиці
      let exists = null;
      if (et === 'birth') exists = await db.prepare('SELECT id FROM births WHERE id = ?').bind(eid).first();
      else if (et === 'marriage') exists = await db.prepare('SELECT id FROM marriages WHERE id = ?').bind(eid).first();
      else if (et === 'death') exists = await db.prepare('SELECT id FROM deaths WHERE id = ?').bind(eid).first();
      else if (et === 'grave') exists = await db.prepare('SELECT row_id AS id FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(eid, eid).first();
      if (!exists) return jsonNoCache({ error: 'Запис із таким ID не знайдено в базі' }, 404);

      const otherLink = await db.prepare(`
        SELECT ps.person_id
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        WHERE ps.entry_type = ? AND ps.entry_id = ? AND ps.entry_role = ?
          AND ps.status = 'approved' AND p.status != 'merged' AND ps.person_id != ?
        LIMIT 1
      `).bind(et, eid, role, pid).first();
      const otherPid = otherLink ? await resolveActivePersonId(db, otherLink.person_id) : null;

      const isStaff = user.role === 'admin' || user.role === 'moderator';
      const status = isStaff ? 'approved' : 'pending';
      let mergedFromPersonId = null;

      if (isStaff && otherPid && otherPid !== pid) {
        const mRes = await mergePersonsSafe(db, otherPid, pid, user);
        if (mRes.merged) mergedFromPersonId = mRes.srcPid;
      }

      await db.prepare(`
        INSERT OR IGNORE INTO person_sources (person_id, entry_type, entry_id, entry_role, is_primary, status, source, created_by_user_id)
        VALUES (?, ?, ?, ?, 0, ?, ?, ?)
      `).bind(pid, et, eid, role, status, isStaff ? 'admin' : 'user', user.id).run();

      const bundle = await loadCanonicalPersonBundle(db, pid);
      return jsonNoCache({
        ok: true,
        status,
        mergedFromPersonId,
        willMergeFromPersonId: (!isStaff && otherPid && otherPid !== pid) ? otherPid : null,
        ...bundle
      });
    }

    const personSourcesDelMatch = path.match(/^persons\/(\d+)\/sources\/delete$/);
    if (personSourcesDelMatch && request.method === 'POST') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const sid = parseInt(String(body.id || ''), 10) || 0;
      if (!sid) return jsonNoCache({ error: 'Не вказано ID джерела' }, 400);
      await db.prepare('DELETE FROM person_sources WHERE id = ?').bind(sid).run();
      return jsonNoCache({ ok: true, deleted: true });
    }

    // 0a3b2c2. GET /api/records/pick — точний пошук архівних записів для прив'язки до особи (v25.19)
    if (path === 'records/pick' && request.method === 'GET') {
      const type = String(url.searchParams.get('type') || 'birth').trim().toLowerCase();
      if (!['birth', 'marriage', 'death', 'grave'].includes(type)) {
        return jsonResp({ error: 'Невідомий тип запису' }, 400);
      }
      const mode = String(url.searchParams.get('mode') || 'self').trim().toLowerCase();
      const strict = String(url.searchParams.get('strict') || '0') === '1';
      const personName = String(url.searchParams.get('person_name') || '').trim().slice(0, 60);
      const personSurname = String(url.searchParams.get('person_surname') || '').trim().slice(0, 60);
      const personMaiden = String(url.searchParams.get('person_maiden') || '').trim().slice(0, 60);
      const personAltSurnames = String(url.searchParams.get('person_alt_surnames') || '')
        .split(/[,;]+/).map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 6);
      const personGender = String(url.searchParams.get('person_gender') || 'U').trim().toUpperCase();
      const parentRole = String(url.searchParams.get('parent_role') || 'father').trim().toLowerCase();

      const rawQ = String(url.searchParams.get('q') || '').trim().slice(0, 120);
      const yearNum = parseInt(String(url.searchParams.get('year') || ''), 10);
      const hasYear = Number.isFinite(yearNum) && yearNum >= 1650 && yearNum <= 2030;
      const yMinNum = parseInt(String(url.searchParams.get('year_min') || ''), 10);
      const yMaxNum = parseInt(String(url.searchParams.get('year_max') || ''), 10);
      const hasYearRange = !hasYear && Number.isFinite(yMinNum) && Number.isFinite(yMaxNum) && yMinNum >= 1600 && yMaxNum <= 2050 && yMinNum <= yMaxNum;
      const villageFilter = String(url.searchParams.get('village') || '').trim().slice(0, 60);
      const limit = Math.min(50, Math.max(5, parseInt(String(url.searchParams.get('limit') || '35'), 10) || 35));

      const cleanId = rawQ.replace(/^#/, '').trim();
      const isDirectId = /^\d{1,10}$/.test(cleanId);
      const allTokens = isDirectId ? [] : rawQ.split(/\s+/).map(t => t.trim()).filter(Boolean).slice(0, 4);

      const toTitleCyr = (s) => {
        const t = String(s || '').trim();
        return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : '';
      };
      const surnameStem = (s) => {
        const t = String(s || '').trim();
        if (t.length >= 5 && /(ська|ський|цька|цький|зька|зький)$/i.test(t)) return t.slice(0, -2);
        if (t.length >= 5 && /(ова|єва|іна|їна)$/i.test(t)) return t.slice(0, -1);
        return t;
      };
      const buildExactFirstNameCond = (col, rawName, binds) => {
        const nm = String(rawName || '').trim().split(/\s+/)[0] || '';
        if (!nm) return null;
        const variants = [...new Set([nm, toTitleCyr(nm)].filter(Boolean))];
        const parts = [];
        for (const v of variants) {
          parts.push(`TRIM(${col}) = ?`, `TRIM(${col}) LIKE ?`);
          binds.push(v, `${v} %`);
        }
        return `(${parts.join(' OR ')})`;
      };
      const buildSurnameCond = (col, surnamesList, binds) => {
        const expandedRaw = (surnamesList || []).flatMap(x => expandSurnameGenderForms(x));
        const clean = [...new Set(expandedRaw.map(x => String(x || '').trim()).filter(Boolean))];
        if (!clean.length) return null;
        const parts = [];
        const seenV = new Set();
        for (const sr of clean) {
          const st = surnameStem(sr);
          const variants = [...new Set([sr, toTitleCyr(sr), st, toTitleCyr(st)].filter(Boolean))];
          for (const v of variants) {
            if (seenV.has(v)) continue;
            seenV.add(v);
            parts.push(`TRIM(${col}) LIKE ?`);
            binds.push(`${v}%`);
          }
        }
        return parts.length ? `(${parts.join(' OR ')})` : null;
      };

      const useStrict = strict && !isDirectId && (personName || personSurname);
      const coveredSet = new Set(
        [personName, personSurname, personMaiden, ...personAltSurnames]
          .flatMap(x => String(x || '').trim().toLowerCase().split(/\s+/))
          .filter(Boolean)
      );
      const tokens = useStrict
        ? allTokens.filter(t => !coveredSet.has(t.toLowerCase()))
        : allTokens;

      let rows = [];
      if (type === 'birth') {
        const conds = [];
        const binds = [];
        if (isDirectId) {
          conds.push('id = ?');
          binds.push(cleanId);
        } else if (mode === 'child') {
          const exclSet = new Set(
            String(url.searchParams.get('exclude_birth_ids') || '')
              .split(',')
              .map(x => x.trim())
              .filter(x => /^\d{1,12}$/.test(x))
              .slice(0, 80)
          );
          const exclPid = String(url.searchParams.get('exclude_person_id') || '').trim();
          if (/^\d{1,12}$/.test(exclPid)) {
            try {
              const pSrcRes = await db.prepare(
                `SELECT entry_id FROM person_sources WHERE person_id = ? AND entry_type = 'birth' AND status IN ('approved','pending')`
              ).bind(Number(exclPid)).all();
              const ownBirthIds = (pSrcRes.results || []).map(r => String(r.entry_id)).filter(Boolean);
              ownBirthIds.forEach(bid => exclSet.add(bid));
              const relRes = await db.prepare(
                `SELECT to_entry_type, to_entry_id FROM person_relations
                 WHERE status IN ('approved','pending')
                   AND relation_type IN ('father_of','mother_of','parent_of')
                   AND ((from_entry_type = 'person' AND from_entry_id = ?) ${ownBirthIds.length ? `OR (from_entry_type = 'birth' AND from_entry_id IN (${ownBirthIds.map(() => '?').join(',')}))` : ''})`
              ).bind(exclPid, ...ownBirthIds).all();
              for (const rr of (relRes.results || [])) {
                if (rr.to_entry_type === 'birth' && rr.to_entry_id) exclSet.add(String(rr.to_entry_id));
              }
            } catch (_) {}
          }
          if (exclSet.size) {
            const arr = [...exclSet].slice(0, 100);
            conds.push(`id NOT IN (${arr.map(() => '?').join(',')})`);
            binds.push(...arr);
          }
          if (useStrict) {
            if (parentRole === 'mother') {
              const mnCond = buildExactFirstNameCond('mother_name', personName, binds);
              if (mnCond) conds.push(mnCond);
              const surParts = [];
              const mmCond = buildSurnameCond('mother_maiden', [personMaiden, personSurname], binds);
              if (mmCond) surParts.push(mmCond);
              const csCond = buildSurnameCond('surname', [personSurname], binds);
              if (csCond) surParts.push(csCond);
              if (surParts.length) conds.push(`(${surParts.join(' OR ')})`);
            } else {
              const fnCond = buildExactFirstNameCond('father_name', personName, binds);
              if (fnCond) conds.push(fnCond);
              const csCond = buildSurnameCond('surname', [personSurname], binds);
              if (csCond) conds.push(csCond);
            }
          }
          for (const tok of tokens) {
            const p = `%${tok}%`;
            const pt = `%${toTitleCyr(tok)}%`;
            conds.push('(surname LIKE ? OR surname LIKE ? OR name LIKE ? OR name LIKE ? OR father_name LIKE ? OR mother_name LIKE ? OR mother_maiden LIKE ? OR village LIKE ? OR CAST(year AS TEXT) LIKE ?)');
            binds.push(p, pt, p, pt, pt, pt, pt, pt, p);
          }
        } else {
          if (useStrict) {
            const nCond = buildExactFirstNameCond('name', personName, binds);
            if (nCond) conds.push(nCond);
            const sCond = buildSurnameCond('surname', [personSurname, personMaiden], binds);
            if (sCond) conds.push(sCond);
          }
          for (const tok of tokens) {
            const p = `%${tok}%`;
            const pt = `%${toTitleCyr(tok)}%`;
            conds.push('(surname LIKE ? OR surname LIKE ? OR name LIKE ? OR name LIKE ? OR village LIKE ? OR CAST(year AS TEXT) LIKE ?)');
            binds.push(p, pt, p, pt, pt, p);
          }
        }
        if (hasYear) {
          conds.push('year BETWEEN ? AND ?');
          binds.push(yearNum - 5, yearNum + 5);
        } else if (hasYearRange && !isDirectId) {
          conds.push('(year IS NULL OR (year >= ? AND year <= ?))');
          binds.push(yMinNum, yMaxNum);
        }
        if (villageFilter && !isDirectId) {
          conds.push('village LIKE ?');
          binds.push(`%${villageFilter}%`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await db.prepare(
          `SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, scan_url
           FROM births ${where} ORDER BY year ASC, id ASC LIMIT ?`
        ).bind(...binds, limit).all();
        rows = (res.results || []).map(r => {
          const parents = [r.father_name, [r.mother_name, r.mother_maiden ? `(${r.mother_maiden})` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' і ');
          const loc = [r.village, r.house ? `буд. №${r.house}` : ''].filter(Boolean).join(', ');
          return {
            id: String(r.id),
            type: 'birth',
            title: `${r.name || '—'} ${r.surname || ''}`.trim(),
            childName: r.name || '',
            childSurname: r.surname || '',
            fatherName: r.father_name || '',
            motherName: r.mother_name || '',
            motherMaiden: r.mother_maiden || '',
            date: r.birth_date || (r.year ? String(r.year) : ''),
            year: r.year || null,
            village: r.village || '',
            house: r.house || '',
            scanUrl: r.scan_url || '',
            subtitle: [r.birth_date || r.year || '?', loc, parents ? `батьки: ${parents}` : ''].filter(Boolean).join(' · ')
          };
        });
      } else if (type === 'marriage') {
        const conds = [];
        const binds = [];
        if (isDirectId) {
          conds.push('id = ?');
          binds.push(cleanId);
        } else {
          if (useStrict) {
            const sideConds = [];
            if (personGender !== 'F') {
              const gBinds = [];
              const gParts = [];
              const gn = buildExactFirstNameCond('groom_name', personName, gBinds);
              const gs = buildSurnameCond('groom_surname', [personSurname], gBinds);
              if (gn) gParts.push(gn);
              if (gs) gParts.push(gs);
              if (gParts.length) {
                sideConds.push(`(${gParts.join(' AND ')})`);
                binds.push(...gBinds);
              }
            }
            if (personGender !== 'M') {
              const bBinds = [];
              const bParts = [];
              const bn = buildExactFirstNameCond('bride_name', personName, bBinds);
              const bs = buildSurnameCond('bride_surname', [personMaiden, personSurname, ...personAltSurnames], bBinds);
              if (bn) bParts.push(bn);
              if (bs) bParts.push(bs);
              if (bParts.length) {
                sideConds.push(`(${bParts.join(' AND ')})`);
                binds.push(...bBinds);
              }
            }
            if (sideConds.length) conds.push(`(${sideConds.join(' OR ')})`);
          }
          for (const tok of tokens) {
            const p = `%${tok}%`;
            const pt = `%${toTitleCyr(tok)}%`;
            conds.push('(groom_surname LIKE ? OR groom_name LIKE ? OR bride_surname LIKE ? OR bride_name LIKE ? OR groom_village LIKE ? OR bride_village LIKE ? OR CAST(year AS TEXT) LIKE ?)');
            binds.push(pt, pt, pt, pt, pt, pt, p);
          }
        }
        if (hasYear) {
          conds.push('year BETWEEN ? AND ?');
          binds.push(yearNum - 5, yearNum + 5);
        } else if (hasYearRange && !isDirectId) {
          conds.push('(year IS NULL OR (year >= ? AND year <= ?))');
          binds.push(yMinNum, yMaxNum);
        }
        if (villageFilter && !isDirectId) {
          conds.push('(groom_village LIKE ? OR bride_village LIKE ?)');
          binds.push(`%${villageFilter}%`, `%${villageFilter}%`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await db.prepare(
          `SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, groom_village, groom_house,
                  groom_father_name, groom_mother_name, groom_mother_maiden,
                  bride_name, bride_surname, bride_age, bride_village, bride_house,
                  bride_father_name, bride_mother_name, bride_mother_maiden, scan_url
           FROM marriages ${where} ORDER BY year ASC, id ASC LIMIT ?`
        ).bind(...binds, limit).all();
        rows = (res.results || []).map(r => {
          const gFull = `${r.groom_name || '—'} ${r.groom_surname || ''}`.trim();
          const bFull = `${r.bride_name || '—'} ${r.bride_surname || ''}`.trim();
          const loc = [...new Set([r.groom_village, r.bride_village].filter(Boolean))].join(' / ');
          return {
            id: String(r.id),
            type: 'marriage',
            title: `${gFull} × ${bFull}`,
            groomName: gFull,
            brideName: bFull,
            groomAge: r.groom_age || '',
            brideAge: r.bride_age || '',
            groomVillage: r.groom_village || '',
            brideVillage: r.bride_village || '',
            groomHouse: r.groom_house || '',
            brideHouse: r.bride_house || '',
            groomFather: r.groom_father_name || '',
            groomMother: [r.groom_mother_name, r.groom_mother_maiden ? `(${r.groom_mother_maiden})` : ''].filter(Boolean).join(' '),
            brideFather: r.bride_father_name || '',
            brideMother: [r.bride_mother_name, r.bride_mother_maiden ? `(${r.bride_mother_maiden})` : ''].filter(Boolean).join(' '),
            date: r.marriage_date || (r.year ? String(r.year) : ''),
            year: r.year || null,
            village: loc,
            house: r.groom_house || r.bride_house || '',
            scanUrl: r.scan_url || '',
            subtitle: [r.marriage_date || r.year || '?', loc].filter(Boolean).join(' · ')
          };
        });
      } else if (type === 'death') {
        const conds = [];
        const binds = [];
        if (isDirectId) {
          conds.push('id = ?');
          binds.push(cleanId);
        } else {
          if (useStrict) {
            const nCond = buildExactFirstNameCond('name', personName, binds);
            if (nCond) conds.push(nCond);
            const sCond = buildSurnameCond('surname', [...personAltSurnames, personSurname, personMaiden], binds);
            if (sCond) conds.push(sCond);
          }
          for (const tok of tokens) {
            const p = `%${tok}%`;
            const pt = `%${toTitleCyr(tok)}%`;
            conds.push('(surname LIKE ? OR surname LIKE ? OR name LIKE ? OR name LIKE ? OR village LIKE ? OR CAST(year AS TEXT) LIKE ?)');
            binds.push(p, pt, p, pt, pt, p);
          }
        }
        if (hasYear) {
          conds.push('year BETWEEN ? AND ?');
          binds.push(yearNum - 5, yearNum + 5);
        } else if (hasYearRange && !isDirectId) {
          conds.push('(year IS NULL OR (year >= ? AND year <= ?))');
          binds.push(yMinNum, yMaxNum);
        }
        if (villageFilter && !isDirectId) {
          conds.push('village LIKE ?');
          binds.push(`%${villageFilter}%`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await db.prepare(
          `SELECT id, name, surname, death_date, year, age, village, house, scan_url, note
           FROM deaths ${where} ORDER BY year ASC, id ASC LIMIT ?`
        ).bind(...binds, limit).all();
        rows = (res.results || []).map(r => {
          const loc = [r.village, r.house ? `буд. №${r.house}` : ''].filter(Boolean).join(', ');
          return {
            id: String(r.id),
            type: 'death',
            title: `${r.name || '—'} ${r.surname || ''}`.trim(),
            date: r.death_date || (r.year ? String(r.year) : ''),
            year: r.year || null,
            age: r.age || '',
            village: r.village || '',
            house: r.house || '',
            note: r.note || '',
            scanUrl: r.scan_url || '',
            subtitle: [r.death_date || r.year || '?', r.age ? `вік: ${r.age}` : '', loc].filter(Boolean).join(' · ')
          };
        });
      } else if (type === 'grave') {
        const conds = [];
        const binds = [];
        if (isDirectId) {
          conds.push('(row_id = ? OR id = ?)');
          binds.push(cleanId, cleanId);
        } else {
          if (useStrict) {
            const nCond = buildExactFirstNameCond('name', personName, binds);
            if (nCond) conds.push(nCond);
            const sCond = buildSurnameCond('surname', [...personAltSurnames, personSurname, personMaiden], binds);
            if (sCond) conds.push(sCond);
          }
          for (const tok of tokens) {
            const p = `%${tok}%`;
            const pt = `%${toTitleCyr(tok)}%`;
            conds.push('(surname LIKE ? OR surname LIKE ? OR name LIKE ? OR name LIKE ? OR cemetery LIKE ? OR birth_date LIKE ? OR death_date LIKE ?)');
            binds.push(p, pt, p, pt, pt, p, p);
          }
        }
        if (hasYear) {
          const yParts = [];
          for (let y = yearNum - 5; y <= yearNum + 5; y++) {
            const yp = `%${y}%`;
            yParts.push('birth_date LIKE ?', 'death_date LIKE ?');
            binds.push(yp, yp);
          }
          conds.push(`(${yParts.join(' OR ')})`);
        }
        if (villageFilter && !isDirectId) {
          conds.push('cemetery LIKE ?');
          binds.push(`%${villageFilter}%`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await db.prepare(
          `SELECT row_id, id, name, surname, patronymic, birth_date, death_date, cemetery, photo_url
           FROM graves ${where} ORDER BY surname COLLATE NOCASE ASC, name COLLATE NOCASE ASC LIMIT ?`
        ).bind(...binds, limit).all();
        rows = (res.results || []).map(r => {
          const gid = String(r.row_id || r.id || '');
          const span = [r.birth_date, r.death_date].filter(Boolean).join(' — ');
          return {
            id: gid,
            type: 'grave',
            title: [r.name, r.patronymic, r.surname].filter(Boolean).join(' ') || '—',
            date: span,
            birthDate: r.birth_date || '',
            deathDate: r.death_date || '',
            year: null,
            village: r.cemetery || '',
            scanUrl: r.photo_url || '',
            subtitle: [span || '?', r.cemetery].filter(Boolean).join(' · ')
          };
        });
      }

      // Підтягуємо інформацію, чи вже прив'язаний запис до якоїсь особи
      if (rows.length) {
        try {
          await ensurePersonsSchema(db);
          const ids = rows.map(r => r.id);
          const ph = ids.map(() => '?').join(',');
          const psRes = await db.prepare(
            `SELECT entry_id, entry_role, person_id FROM person_sources WHERE entry_type = ? AND entry_id IN (${ph}) AND status = 'approved'`
          ).bind(type, ...ids).all();
          const byId = new Map();
          for (const ps of (psRes.results || [])) {
            const k = String(ps.entry_id);
            if (!byId.has(k)) byId.set(k, []);
            byId.get(k).push({ personId: String(ps.person_id), role: ps.entry_role || 'subject' });
          }
          rows.forEach(r => { r.links = byId.get(r.id) || []; });
        } catch (_) {}
      }

      return jsonResp({ type, items: rows });
    }

    // 0a3b2d. GET /api/admin/persons & POST /api/admin/persons/merge (Крок 2D: об'єднання дублів)
    if (path === 'admin/persons' && request.method === 'GET') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const q = String(url.searchParams.get('q') || '').trim();
      const limit = Math.min(200, Math.max(10, parseInt(url.searchParams.get('limit') || '100', 10) || 100));
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const offset = (page - 1) * limit;
      const like = `%${q}%`;
      const whereSql = q
        ? "p.status != 'merged' AND (p.name LIKE ? OR p.surname LIKE ? OR p.village LIKE ? OR CAST(p.id AS TEXT) = ?)"
        : "p.status != 'merged'";
      const countSql = `SELECT COUNT(*) AS cnt FROM persons p WHERE ${whereSql}`;
      const listSql = `SELECT p.*,
          (SELECT COUNT(*) FROM person_sources s WHERE s.person_id = p.id) AS sources_count,
          (SELECT COUNT(*) FROM person_events e WHERE e.person_id = p.id) AS events_count
         FROM persons p
         WHERE ${whereSql}
         ORDER BY p.updated_at DESC, p.id DESC LIMIT ? OFFSET ?`;
      const [countRow, rows] = await Promise.all([
        q ? db.prepare(countSql).bind(like, like, like, q).first() : db.prepare(countSql).first(),
        q ? db.prepare(listSql).bind(like, like, like, q, limit, offset).all() : db.prepare(listSql).bind(limit, offset).all()
      ]);
      const total = Number(countRow?.cnt || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return jsonNoCache({ items: rows.results || [], total, page, limit, totalPages });
    }

    if (path === 'admin/persons/merge' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);

      const srcPid = await resolveActivePersonId(db, body.source_person_id);
      const tgtPid = await resolveActivePersonId(db, body.target_person_id);
      if (!srcPid || !tgtPid) return jsonNoCache({ error: 'Вкажіть обидві існуючі картки осіб' }, 400);
      if (srcPid === tgtPid) return jsonNoCache({ error: 'Неможливо об’єднати особу саму з собою' }, 400);

      await mergePersonsSafe(db, srcPid, tgtPid, _staffActor);

      const bundle = await loadCanonicalPersonBundle(db, tgtPid);
      return jsonNoCache({ ok: true, mergedId: srcPid, intoId: tgtPid, ...bundle });
    }

    // 0a3b2b. POST /api/admin/dedup/marriage-death — пакетна дедуплікація шлюбів (М1-А, М1-Б ±3 р.) та смертей (М2)
    if (path === 'admin/dedup/marriage-death' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => ({}));
      const mode = body?.mode === 'apply' ? 'apply' : 'dry_run';
      const ALLOWED_RULES = ['b0', 'd1', 'd2', 'm1a', 'm1b', 'm3', 'b1', 'b2', 'm2', 'g2', 'g1'];
      const rawRules = Array.isArray(body?.rules) ? body.rules.map(r => String(r).toLowerCase().trim()) : ALLOWED_RULES;
      const ruleSet = new Set(rawRules.filter(r => ALLOWED_RULES.includes(r)));
      if (!ruleSet.size) return jsonNoCache({ error: 'Оберіть хоча б одне правило дедуплікації' }, 400);
      const limit = Math.min(Math.max(parseInt(body?.limit, 10) || 25, 1), 40);

      const dedupPlan = await planMarriageDeathDedup(db, {
        enableB0: ruleSet.has('b0'),
        enableD1: ruleSet.has('d1'),
        enableD2: ruleSet.has('d2'),
        enableM1A: ruleSet.has('m1a'),
        enableM1B: ruleSet.has('m1b'),
        enableM3: ruleSet.has('m3'),
        enableB1: ruleSet.has('b1'),
        enableB2: ruleSet.has('b2'),
        enableM2: ruleSet.has('m2'),
        enableG2: ruleSet.has('g2'),
        enableG1: ruleSet.has('g1'),
      });

      const allOps = [
        ...dedupPlan.b0,
        ...dedupPlan.d1,
        ...dedupPlan.m1a,
        ...dedupPlan.m1b,
        ...dedupPlan.m3,
        ...dedupPlan.b1,
        ...dedupPlan.b2,
        ...dedupPlan.m2,
        ...dedupPlan.d2,
        ...dedupPlan.g2,
        ...dedupPlan.g1,
      ];
      const counts = {
        b0: dedupPlan.b0.length,
        d1: dedupPlan.d1.length,
        d2: dedupPlan.d2.length,
        m1a: dedupPlan.m1a.length,
        m1b: dedupPlan.m1b.length,
        m3: dedupPlan.m3.length,
        b1: dedupPlan.b1.length,
        b2: dedupPlan.b2.length,
        m2: dedupPlan.m2.length,
        g2: dedupPlan.g2.length,
        g1: dedupPlan.g1.length,
        total: allOps.length,
      };

      if (mode === 'dry_run') {
        return jsonNoCache({
          ok: true,
          mode: 'dry_run',
          counts,
          preview: allOps.slice(0, 80),
          applied: 0,
          remaining: allOps.length,
          errors: [],
        });
      }

      const batch = allOps.slice(0, limit);
      let applied = 0;
      const appliedItems = [];
      const errors = [];
      for (const op of batch) {
        try {
          const srcPid = await resolveActivePersonId(db, op.source_id);
          const tgtPid = await resolveActivePersonId(db, op.target_id);
          if (!srcPid || !tgtPid || srcPid === tgtPid) continue;
          await mergePersonsSafe(db, srcPid, tgtPid, _staffActor);
          applied++;
          appliedItems.push({ rule: op.rule, source_id: srcPid, target_id: tgtPid, label: op.label });
        } catch (err) {
          errors.push({ rule: op.rule, source_id: op.source_id, target_id: op.target_id, error: String(err?.message || err) });
        }
      }
      return jsonNoCache({
        ok: true,
        mode: 'apply',
        counts,
        applied,
        appliedItems,
        remaining: Math.max(0, allOps.length - batch.length),
        errors,
      });
    }

    // 0a3b3. GET /api/person/relations?type=birth&id=... (підтверджені родинні зв'язки для картки особи)
    if (path === 'person/relations' && request.method === 'GET') {
      const entryType = String(url.searchParams.get('type') || 'birth').trim();
      const entryId = String(url.searchParams.get('id') || '').trim();
      if (!entryId) return jsonNoCache({ parents: [], spouses: [], children: [], total: 0 });
      await ensureRelationsTable(db);
      const rows = await db.prepare(`
        SELECT * FROM person_relations
        WHERE status = 'approved'
          AND ((from_entry_type = ? AND from_entry_id = ?) OR (to_entry_type = ? AND to_entry_id = ?))
        ORDER BY id ASC
      `).bind(entryType, entryId, entryType, entryId).all();

      const parents = [];
      const spouses = [];
      const children = [];
      for (const r of (rows.results || [])) {
        const isFrom = r.from_entry_type === entryType && String(r.from_entry_id) === entryId;
        if (r.relation_type === 'father_of' || r.relation_type === 'mother_of') {
          if (isFrom) {
            children.push({
              id: r.id, entryType: r.to_entry_type, entryId: r.to_entry_id,
              label: r.to_label, meta: r.to_meta,
              role: r.relation_type === 'father_of' ? 'child_of_father' : 'child_of_mother',
              relationStatus: r.relation_status, eventYear: r.event_year, note: r.note,
              confirmCount: Number(r.confirm_count || 1)
            });
          } else {
            parents.push({
              id: r.id, entryType: r.from_entry_type, entryId: r.from_entry_id,
              label: r.from_label, meta: r.from_meta,
              role: r.relation_type === 'father_of' ? 'father' : 'mother',
              relationStatus: r.relation_status, eventYear: r.event_year, note: r.note,
              confirmCount: Number(r.confirm_count || 1)
            });
          }
        } else if (r.relation_type === 'spouse_of' || r.relation_type === 'partner_of') {
          spouses.push({
            id: r.id,
            entryType: isFrom ? r.to_entry_type : r.from_entry_type,
            entryId: isFrom ? r.to_entry_id : r.from_entry_id,
            label: isFrom ? r.to_label : r.from_label,
            meta: isFrom ? r.to_meta : r.from_meta,
            relationType: r.relation_type,
            relationStatus: r.relation_status,
            eventYear: r.event_year,
            note: r.note,
            confirmCount: Number(r.confirm_count || 1)
          });
        }
      }
      return jsonNoCache({ parents, spouses, children, total: parents.length + spouses.length + children.length });
    }

    // 0a3b3b. GET /api/person/relations/candidates?q=...&role=father_of|mother_of|... (швидкий пошук карток народжень для уточнення дерева)
    if (path === 'person/relations/candidates' && request.method === 'GET') {
      const qRaw = String(url.searchParams.get('q') || '').trim().slice(0, 120);
      const roleFilter = String(url.searchParams.get('role') || '').trim().toLowerCase();
      if (!qRaw) return jsonNoCache({ items: [] });
      const idMatch = qRaw.match(/^#?(\d+)$/);
      if (idMatch) {
        const row = await db.prepare(
          'SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden FROM births WHERE id = ?'
        ).bind(idMatch[1]).first();
        return jsonNoCache({ items: row ? [row] : [] });
      }
      const tokens = qRaw.split(/\s+/).filter(Boolean).slice(0, 3);
      if (!tokens.length) return jsonNoCache({ items: [] });
      const conds = [];
      const binds = [];
      for (const t of tokens) {
        const like = `%${t}%`;
        // Не шукаємо по father_name, щоб на роль батька/особи не підтягувалися її діти
        conds.push('(surname LIKE ? OR name LIKE ? OR village LIKE ? OR CAST(year AS TEXT) LIKE ?)');
        binds.push(like, like, like, like);
      }
      const res = await db.prepare(
        `SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden
         FROM births
         WHERE ${conds.join(' AND ')}
         ORDER BY year ASC, id ASC
         LIMIT 60`
      ).bind(...binds).all();
      let items = res.results || [];
      // Фільтр статі для батька/матері (щоб жінки не пропонувалися на роль батька і навпаки)
      const isFemaleRow = (r) => {
        const nm = String(r.name || '').trim().toLowerCase();
        const sr = String(r.surname || '').trim().toLowerCase();
        const knownMaleEndsA = new Set(['микола', 'іл' + 'ля', 'лука', 'хома', 'кузьма', 'сава', 'никита', 'микита', 'олексій', 'ярема', 'козма']);
        if (knownMaleEndsA.has(nm)) return false;
        if (/(а|я)$/.test(nm)) return true;
        if (/(ська|цька|зька|ова|ева|єва|іна|їна|на)$/.test(sr)) return true;
        return false;
      };
      if (roleFilter === 'father_of') {
        items = items.filter(r => !isFemaleRow(r));
      } else if (roleFilter === 'mother_of') {
        items = items.filter(r => isFemaleRow(r));
      }
      return jsonNoCache({ items: items.slice(0, 18) });
    }

    // 0a3b3c. POST /api/person/relations/suggest (підтвердження або заміна зв'язку прямо з дерева на модерацію)
    if (path === 'person/relations/suggest' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (user?.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonNoCache({ error: 'Некоректний запит' }, 400);
      if (body.hp && String(body.hp).trim() !== '') return jsonNoCache({ ok: true, status: 'pending' });

      const allowedTypes = new Set(['father_of', 'mother_of', 'spouse_of', 'partner_of']);
      const allowedStatuses = new Set(['biological', 'out_of_wedlock', 'adoptive', 'married', 'divorced', 'widowed', 'unmarried_partners']);

      let fromType = String(body.from_entry_type || 'birth').trim();
      let fromId = String(body.from_entry_id || '').trim().slice(0, 120);
      let toType = String(body.to_entry_type || 'birth').trim();
      let toId = String(body.to_entry_id || '').trim().slice(0, 120);
      const relType = String(body.relation_type || '').trim();
      let relStatus = String(body.relation_status || '').trim();
      const eventYear = String(body.event_year || '').trim().slice(0, 80);
      const note = String(body.note || '').trim().slice(0, 600);

      if (!fromId || !toId || !allowedTypes.has(relType)) {
        return jsonNoCache({ error: 'Оберіть обидві картки та коректний тип зв’язку' }, 400);
      }
      if (fromType === toType && fromId === toId) {
        return jsonNoCache({ error: 'Неможливо пов’язати картку саму з собою' }, 400);
      }
      if (!allowedStatuses.has(relStatus)) {
        relStatus = (relType === 'spouse_of') ? 'married' : (relType === 'partner_of' ? 'unmarried_partners' : 'biological');
      }

      if ((relType === 'spouse_of' || relType === 'partner_of') && `${fromType}:${fromId}` > `${toType}:${toId}`) {
        [fromType, toType] = [toType, fromType];
        [fromId, toId] = [toId, fromId];
      }

      const allowedEntryTypes = new Set(['birth', 'marriage', 'death', 'grave', 'person']);
      if (!allowedEntryTypes.has(fromType)) fromType = 'birth';
      if (!allowedEntryTypes.has(toType)) toType = 'birth';

      const loadCard = async (type, id, roleHint = '') => {
        const sid = String(id || '').trim();
        if (!sid) return null;
        if (type === 'birth') {
          const row = await db.prepare('SELECT id, surname, name, birth_date, year, village, house FROM births WHERE id = ?').bind(sid).first();
          if (!row) return null;
          return {
            id: String(row.id),
            label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id),
            year: Number(row.year || 0),
            meta: [row.birth_date || row.year || '', row.village || '', row.house ? `буд. №${row.house}` : ''].filter(Boolean).join(' · ')
          };
        }
        if (type === 'marriage') {
          const row = await db.prepare('SELECT id, groom_name, groom_surname, groom_village, groom_age, bride_name, bride_surname, bride_village, bride_age, marriage_date, year FROM marriages WHERE id = ?').bind(sid).first();
          if (!row) return null;
          const isBride = String(roleHint || '').toLowerCase() === 'bride';
          const nm = isBride ? row.bride_name : row.groom_name;
          const sr = isBride ? row.bride_surname : row.groom_surname;
          const vil = isBride ? row.bride_village : row.groom_village;
          const age = parseInt(String((isBride ? row.bride_age : row.groom_age) || '').replace(/[^\d]/g, ''), 10);
          const estYr = (row.year && age >= 14 && age <= 85) ? (Number(row.year) - age) : 0;
          return {
            id: String(row.id),
            label: `${sr || ''} ${nm || ''}`.trim() || String(row.id),
            year: estYr,
            meta: [`шлюб #${row.id}${row.marriage_date ? ' (' + row.marriage_date + ')' : (row.year ? ' (' + row.year + ')' : '')}`, vil || ''].filter(Boolean).join(' · ')
          };
        }
        if (type === 'death') {
          const row = await db.prepare('SELECT id, name, surname, death_date, year, village, age FROM deaths WHERE id = ?').bind(sid).first();
          if (!row) return null;
          const age = parseInt(String(row.age || '').replace(/[^\d]/g, ''), 10);
          const estYr = (row.year && age >= 0 && age <= 115) ? (Number(row.year) - age) : 0;
          return {
            id: String(row.id),
            label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id),
            year: estYr,
            meta: [`смерть #${row.id}${row.death_date ? ' (' + row.death_date + ')' : (row.year ? ' (' + row.year + ')' : '')}`, row.village || ''].filter(Boolean).join(' · ')
          };
        }
        if (type === 'grave') {
          const row = await db.prepare('SELECT row_id, id, surname, name, birth_date, death_date, cemetery FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(sid, sid).first();
          if (!row) return null;
          const yrMatch = String(row.birth_date || '').match(/(\d{4})/);
          return {
            id: String(row.row_id || row.id),
            label: `${row.surname || ''} ${row.name || ''}`.trim() || String(row.id || sid),
            year: yrMatch ? Number(yrMatch[1]) : 0,
            meta: [`пам’ятник #${row.id || sid}`, row.cemetery || ''].filter(Boolean).join(' · ')
          };
        }
        if (type === 'person') {
          await ensurePersonsSchema(db);
          const pid = await resolveActivePersonId(db, sid);
          if (!pid) return null;
          const row = await db.prepare('SELECT id, name, surname, birth_date, birth_year, death_date, village, house FROM persons WHERE id = ?').bind(pid).first();
          if (!row) return null;
          const yr = Number(row.birth_year || 0) || (String(row.birth_date || '').match(/(\d{4})/) ? Number(String(row.birth_date).match(/(\d{4})/)[1]) : 0);
          return {
            id: String(row.id),
            label: `${row.surname || ''} ${row.name || ''}`.trim() || `Особа #${row.id}`,
            year: yr,
            meta: [`особа #${row.id}`, row.birth_date || (row.birth_year ? String(row.birth_year) : ''), row.village || ''].filter(Boolean).join(' · ')
          };
        }
        return null;
      };

      const fromRoleHint = String(body.from_role || '').trim();
      const toRoleHint = String(body.to_role || '').trim();
      const [fromCard, toCard] = await Promise.all([loadCard(fromType, fromId, fromRoleHint), loadCard(toType, toId, toRoleHint)]);
      if (!fromCard || !toCard) {
        return jsonNoCache({ error: 'Одну з обраних карток не знайдено в базі даних' }, 404);
      }

      const warnings = [];
      if (relType === 'father_of' || relType === 'mother_of') {
        if (fromCard.year && toCard.year) {
          const gap = toCard.year - fromCard.year;
          if (gap < 12) warnings.push(`Батько/мати молодший або різниця менше 12 років (${gap} р.)`);
          if (gap > 65) warnings.push(`Різниця віку між батьком/матір'ю та дитиною понад 65 років (${gap} р.)`);
        }
      }

      const subName = user
        ? String(user.name || 'Дослідник').slice(0, 120)
        : (String(body.submitter_name || '').trim().slice(0, 120) || 'Відвідувач порталу');
      const subEmail = user
        ? String(user.email || '').slice(0, 160)
        : String(body.submitter_email || '').trim().slice(0, 160);
      const subUid = user ? user.id : null;
      const voterKey = user ? String(user.id) : `guest:${subName}`;

      const existing = await db.prepare(
        'SELECT id, status, confirm_count, confirmed_by_users FROM person_relations WHERE from_entry_type = ? AND from_entry_id = ? AND to_entry_type = ? AND to_entry_id = ? AND relation_type = ?'
      ).bind(fromType, fromId, toType, toId, relType).first();

      if (existing) {
        const usersSet = new Set(String(existing.confirmed_by_users || '').split(',').filter(Boolean));
        if (!usersSet.has(voterKey)) {
          usersSet.add(voterKey);
          await db.prepare(
            'UPDATE person_relations SET confirm_count = ?, confirmed_by_users = ?, relation_status = COALESCE(NULLIF(?, ""), relation_status), event_year = COALESCE(NULLIF(?, ""), event_year), note = COALESCE(NULLIF(?, ""), note) WHERE id = ?'
          ).bind(usersSet.size, Array.from(usersSet).join(','), relStatus, eventYear, note, existing.id).run();
        }
        return jsonNoCache({ ok: true, id: existing.id, status: existing.status, duplicate: true });
      }

      const ins = await db.prepare(`
        INSERT INTO person_relations (
          from_entry_type, from_entry_id, from_label, from_meta,
          to_entry_type, to_entry_id, to_label, to_meta,
          relation_type, relation_status, event_year, note,
          status, confirm_count, confirmed_by_users, warnings_json,
          source, submitted_by_user_id, submitted_by_name, submitted_by_email
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, ?, 'tree_ui', ?, ?, ?)
      `).bind(
        fromType, fromId, fromCard.label, fromCard.meta,
        toType, toId, toCard.label, toCard.meta,
        relType, relStatus, eventYear, note,
        voterKey, JSON.stringify(warnings),
        subUid, subName, subEmail
      ).run();

      return jsonNoCache({ ok: true, id: ins.meta?.last_row_id || 0, status: 'pending', warnings });
    }

    // 0a3b4. GET /api/admin/relations & POST /api/admin/relations/moderate
    if (path === 'admin/relations' && request.method === 'GET') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureRelationsTable(db);
      const st = String(url.searchParams.get('status') || 'all').trim();
      const flt = String(url.searchParams.get('filter') || 'all').trim();
      const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
      const conds = [];
      const binds = [];
      if (['pending', 'approved', 'rejected'].includes(st)) { conds.push('status = ?'); binds.push(st); }
      if (flt === 'clean') conds.push("(warnings_json IS NULL OR warnings_json = '' OR warnings_json = '[]')");
      else if (flt === 'warnings') conds.push("(warnings_json IS NOT NULL AND warnings_json != '' AND warnings_json != '[]')");
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const q = db.prepare(`SELECT * FROM person_relations ${where} ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, confirm_count DESC, id DESC LIMIT 200 OFFSET ?`).bind(...binds, offset);
      const [rows, cntRows, cleanRow] = await Promise.all([
        q.all(),
        db.prepare('SELECT status, COUNT(*) AS c FROM person_relations GROUP BY status').all(),
        db.prepare("SELECT COUNT(*) AS c FROM person_relations WHERE status = 'pending' AND (warnings_json IS NULL OR warnings_json = '' OR warnings_json = '[]')").first()
      ]);
      const counts = { all: 0, pending: 0, approved: 0, rejected: 0, clean_pending: Number(cleanRow?.c || 0), warning_pending: 0 };
      for (const cr of (cntRows.results || [])) {
        const k = String(cr.status || '');
        const c = Number(cr.c || 0);
        counts.all += c;
        if (k in counts) counts[k] = c;
      }
      counts.warning_pending = Math.max(0, counts.pending - counts.clean_pending);
      const items = (rows.results || []).map(r => {
        let warnings = [];
        try { warnings = JSON.parse(r.warnings_json || '[]'); } catch (_) {}
        return { ...r, warnings };
      });
      return jsonNoCache({ items, counts, offset });
    }

    if (path === 'admin/relations/bulk-moderate' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => ({}));
      const action = String(body.action || '').trim();
      const limit = Math.min(500, Math.max(1, parseInt(body.limit || '250', 10) || 250));
      const actorName = _staffActor.email || _staffActor.name || 'admin';
      if (action === 'approve_clean') {
        const res = await db.prepare(`
          UPDATE person_relations
          SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now')
          WHERE id IN (
            SELECT id FROM person_relations
            WHERE status = 'pending'
              AND (warnings_json IS NULL OR warnings_json = '' OR warnings_json = '[]')
            ORDER BY id ASC LIMIT ?
          )
        `).bind(actorName, limit).run();
        const changed = Number(res?.meta?.changes || 0);
        if (changed > 0) await logAudit(db, _staffActor, 'relation_bulk_approve', `batch:${changed}`, `Пакетно схвалено ${changed} чистих зв’язків без конфліктів`);
        return jsonNoCache({ ok: true, approved: changed });
      }
      if (action === 'reject_warnings') {
        const res = await db.prepare(`
          UPDATE person_relations
          SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now')
          WHERE id IN (
            SELECT id FROM person_relations
            WHERE status = 'pending'
              AND (warnings_json IS NOT NULL AND warnings_json != '' AND warnings_json != '[]')
            ORDER BY id ASC LIMIT ?
          )
        `).bind(actorName, limit).run();
        const changed = Number(res?.meta?.changes || 0);
        if (changed > 0) await logAudit(db, _staffActor, 'relation_bulk_reject', `batch:${changed}`, `Пакетно відхилено ${changed} зв’язків із попередженнями`);
        return jsonNoCache({ ok: true, rejected: changed });
      }
      return jsonNoCache({ error: 'Невідома пакетна дія' }, 400);
    }

    if (path === 'admin/relations/moderate' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureRelationsTable(db);
      const body = await request.json().catch(() => ({}));
      const id = parseInt(body.id, 10) || 0;
      const action = String(body.action || '').trim();
      if (!id) return jsonNoCache({ error: 'Не вказано ID зв’язку' }, 400);
      const existing = await db.prepare('SELECT * FROM person_relations WHERE id = ?').bind(id).first();
      if (!existing) return jsonNoCache({ error: 'Зв’язок не знайдено' }, 404);

      if (action === 'delete') {
        await db.prepare('DELETE FROM person_relations WHERE id = ?').bind(id).run();
        await logAudit(db, _staffActor, 'relation_delete', `#${id}`, `${existing.from_label} → ${existing.to_label}`);
        return jsonNoCache({ ok: true, deleted: true });
      }

      const nextStatus = action === 'approve' ? 'approved' : (action === 'reject' ? 'rejected' : (action === 'unpublish' ? 'pending' : existing.status));
      const nextRelStatus = body.relation_status !== undefined ? String(body.relation_status).trim() : existing.relation_status;
      const nextRelType = body.relation_type !== undefined ? String(body.relation_type).trim() : existing.relation_type;
      const nextEventYear = body.event_year !== undefined ? String(body.event_year).trim().slice(0, 80) : existing.event_year;
      const nextNote = body.note !== undefined ? String(body.note).trim().slice(0, 500) : existing.note;
      const nextAdminNote = body.admin_note !== undefined ? String(body.admin_note).trim().slice(0, 300) : existing.admin_note;

      await db.prepare(`
        UPDATE person_relations
        SET status = ?, relation_type = ?, relation_status = ?, event_year = ?, note = ?, admin_note = ?,
            reviewed_by = ?, reviewed_at = datetime('now')
        WHERE id = ?
      `).bind(nextStatus, nextRelType, nextRelStatus, nextEventYear, nextNote, nextAdminNote, _staffActor.email || _staffActor.name || 'admin', id).run();

      await logAudit(db, _staffActor, `relation_${action || 'update'}`, `#${id}`, `${existing.from_label} (${nextRelType}/${nextRelStatus}) → ${existing.to_label}`);

      if (action === 'approve' && existing.status !== 'approved') {
        if (existing.to_entry_type === 'person' && existing.to_entry_id) {
          try {
            await ensurePersonsSchema(db);
            await db.prepare("UPDATE persons SET status = 'active' WHERE id = ? AND status = 'pending'").bind(existing.to_entry_id).run();
          } catch (_) {}
        }
        if (existing.source === 'person_event' || existing.source === 'link_child_birth') {
          try {
            await db.prepare(`
              UPDATE person_relations
              SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now')
              WHERE id != ? AND status = 'pending' AND source = ?
                AND to_entry_type = ? AND to_entry_id = ?
                AND submitted_by_user_id = ?
            `).bind(
              _staffActor.email || _staffActor.name || 'admin',
              id, existing.source, existing.to_entry_type, existing.to_entry_id, existing.submitted_by_user_id || 0
            ).run();
            await ensurePersonsSchema(db);
            await db.prepare(`
              UPDATE person_events SET status = 'approved'
              WHERE status = 'pending' AND event_type = 'child_birth'
                AND source_entry_type = ? AND source_entry_id = ?
            `).bind(existing.to_entry_type, existing.to_entry_id).run();
          } catch (_) {}
        }
        const relHuman = nextRelType === 'father_of' ? 'батько' : (nextRelType === 'mother_of' ? 'мати' : (nextRelStatus === 'divorced' ? 'колишнє подружжя' : (nextRelStatus === 'unmarried_partners' ? 'спільні діти (неодружені)' : 'подружжя')));
        await Promise.all([
          notifyWatchersForCard(db, env, url.origin, {
            entryId: existing.from_entry_id,
            entryType: existing.from_entry_type,
            excludeUserId: existing.submitted_by_user_id || 0,
            kind: 'tree_relation',
            title: `Підтверджено родинний зв’язок: ${existing.from_label}`,
            body: `У дереві села підтверджено зв’язок (${relHuman}): ${existing.from_label} ↔ ${existing.to_label}.`,
            linkHash: `#/person/${encodeURIComponent(existing.from_entry_id)}`
          }),
          notifyWatchersForCard(db, env, url.origin, {
            entryId: existing.to_entry_id,
            entryType: existing.to_entry_type,
            excludeUserId: existing.submitted_by_user_id || 0,
            kind: 'tree_relation',
            title: `Підтверджено родинний зв’язок: ${existing.to_label}`,
            body: `У дереві села підтверджено зв’язок (${relHuman}): ${existing.from_label} ↔ ${existing.to_label}.`,
            linkHash: `#/person/${encodeURIComponent(existing.to_entry_id)}`
          })
        ]);
      }
      return jsonNoCache({ ok: true, status: nextStatus });
    }


    // 0a3c. GET /api/notifications & POST /api/notifications/read (Центр сповіщень користувача)
    if (path === 'notifications' && request.method === 'GET') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ items: [], unreadCount: 0 });
      await ensureCabinetTables(db);
      const [rows, cnt] = await Promise.all([
        db.prepare('SELECT id, kind, title, body, link_hash, is_read, email_sent, created_at FROM user_notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40').bind(user.id).all(),
        db.prepare('SELECT COUNT(*) AS c FROM user_notifications WHERE user_id = ? AND is_read = 0').bind(user.id).first()
      ]);
      return jsonNoCache({ items: rows.results || [], unreadCount: Number(cnt?.c || 0) });
    }

    if (path === 'notifications/read' && request.method === 'POST') {
      const user = await getAuthUser(request, env, db);
      if (!user) return jsonNoCache({ ok: true, updated: 0 });
      await ensureCabinetTables(db);
      const body = await request.json().catch(() => ({}));
      if (body.all) {
        const res = await db.prepare('UPDATE user_notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').bind(user.id).run();
        return jsonNoCache({ ok: true, updated: res?.meta?.changes || 0 });
      }
      const ids = Array.isArray(body.ids) ? body.ids.map(x => parseInt(x, 10)).filter(x => x > 0).slice(0, 50) : [];
      let updated = 0;
      for (const id of ids) {
        const res = await db.prepare('UPDATE user_notifications SET is_read = 1 WHERE id = ? AND user_id = ?').bind(id, user.id).run();
        if (res?.meta?.changes) updated += res.meta.changes;
      }
      return jsonNoCache({ ok: true, updated });
    }

    // 0a3d. GET /api/unsubscribe?token=... (відписка від email-розсилки в один клік)
    if (path === 'unsubscribe' && (request.method === 'GET' || request.method === 'POST')) {
      const token = String(url.searchParams.get('token') || '').trim().slice(0, 80);
      await ensureCabinetTables(db);
      let ok = false;
      if (token) {
        const res = await db.prepare('UPDATE users SET email_enabled = 0 WHERE unsub_token = ?').bind(token).run();
        ok = Boolean(res?.meta?.changes);
      }
      const page = `<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Відписка — kamiankavoloska.org</title></head>
      <body style="margin:0;padding:40px 16px;background:#FAF7F2;font-family:Inter,Arial,sans-serif;color:#1E242B;">
        <div style="max-width:460px;margin:0 auto;background:#fff;border:1px solid #E6DDD0;border-radius:16px;padding:28px;text-align:center;">
          <h1 style="font-family:Georgia,serif;font-size:22px;margin:0 0 10px;">${ok ? 'Email-сповіщення вимкнено' : 'Посилання вже недійсне'}</h1>
          <p style="font-size:14px;color:#64707D;line-height:1.6;margin:0 0 20px;">${ok ? 'Ви більше не отримуватимете листів від порталу kamiankavoloska.org. У будь-який момент підписку можна змінити в Кабінеті дослідника.' : 'Не вдалося знайти активну підписку за цим посиланням. Керувати сповіщеннями можна в Кабінеті дослідника.'}</p>
          <a href="${escapeHtmlEmail(url.origin)}/#/cabinet" style="display:inline-block;padding:10px 18px;background:#8B3A3A;color:#fff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:600;">Відкрити Кабінет дослідника</a>
        </div>
      </body></html>`;
      return new Response(page, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }

    // 0a3e. GET /api/admin/broadcast/info & POST /api/admin/broadcast (розсилка новин підписникам)
    if (path === 'admin/broadcast/info' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;
      await ensureCabinetTables(db);
      const [allSub, emailSub] = await Promise.all([
        db.prepare('SELECT COUNT(*) AS c FROM users WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_site_news, 1) = 1').first(),
        db.prepare("SELECT COUNT(*) AS c FROM users WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_site_news, 1) = 1 AND COALESCE(email_enabled, 1) = 1 AND email != ''").first()
      ]);
      return jsonNoCache({
        subscribersCount: Number(allSub?.c || 0),
        emailSubscribersCount: Number(emailSub?.c || 0),
        resendConfigured: Boolean(env && env.RESEND_API_KEY)
      });
    }

    if (path === 'admin/broadcast' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;
      const body = await request.json().catch(() => ({}));
      const title = String(body.title || '').trim().slice(0, 180);
      const message = String(body.message || '').trim().slice(0, 1500);
      const linkHash = String(body.link_hash || '#/library').trim().slice(0, 240);
      if (!title || !message) return jsonNoCache({ error: 'Вкажіть заголовок і текст новини.' }, 400);
      const stats = await notifySiteNewsSubscribers(db, env, url.origin, {
        kind: 'admin_broadcast',
        title,
        body: message,
        linkHash,
        ctaLabel: 'Відкрити на порталі'
      });
      await logAudit(db, _staffActor, 'admin_broadcast', title, `Сповіщено: ${stats.notified}, email: ${stats.emailsSent}`);
      return jsonNoCache({ ok: true, ...stats, resendConfigured: Boolean(env && env.RESEND_API_KEY) });
    }

    // 0a4. GET /api/admin/pending-summary (зведення очікуючих завдань на модерацію для команди)
    if (path === 'admin/pending-summary' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await Promise.all([
        ensureMemoriesTable(db).catch(() => {}),
        ensureErrorReportsTable(db).catch(() => {}),
        ensureContactMessagesTable(db).catch(() => {}),
        ensureRelationsTable(db).catch(() => {})
      ]);
      const [memCnt, memLat, repCnt, repLat, msgCnt, msgLat, relCnt, relLat] = await Promise.all([
        db.prepare("SELECT COUNT(*) AS c FROM descendant_memories WHERE status = 'pending'").first().catch(() => ({ c: 0 })),
        db.prepare("SELECT id, target_type, person_name, surname, author_name, photo_data != '' AS has_photo, created_at FROM descendant_memories WHERE status = 'pending' ORDER BY id DESC LIMIT 3").all().catch(() => ({ results: [] })),
        db.prepare("SELECT COUNT(*) AS c FROM error_reports WHERE status = 'new'").first().catch(() => ({ c: 0 })),
        db.prepare("SELECT id, person_label, category, reporter_name, created_at FROM error_reports WHERE status = 'new' ORDER BY id DESC LIMIT 3").all().catch(() => ({ results: [] })),
        db.prepare("SELECT COUNT(*) AS c FROM contact_messages WHERE status = 'new'").first().catch(() => ({ c: 0 })),
        db.prepare("SELECT id, topic, sender_name, created_at FROM contact_messages WHERE status = 'new' ORDER BY id DESC LIMIT 3").all().catch(() => ({ results: [] })),
        db.prepare("SELECT COUNT(*) AS c FROM person_relations WHERE status = 'pending'").first().catch(() => ({ c: 0 })),
        db.prepare("SELECT id, from_label, to_label, relation_type, relation_status, submitted_by_name, created_at FROM person_relations WHERE status = 'pending' ORDER BY id DESC LIMIT 3").all().catch(() => ({ results: [] }))
      ]);
      const mC = Number(memCnt?.c || 0);
      const rC = Number(repCnt?.c || 0);
      const cC = Number(msgCnt?.c || 0);
      const relC = Number(relCnt?.c || 0);
      const mLatest = (memLat?.results || []).map(x => ({
        id: x.id,
        label: x.target_type === 'surname' ? `Рід: ${x.surname || ''}` : (x.person_name || x.surname || `Спогад #${x.id}`),
        author: x.author_name || '',
        hasPhoto: Boolean(x.has_photo),
        created_at: x.created_at || ''
      }));
      const rLatest = (repLat?.results || []).map(x => ({
        id: x.id,
        label: x.person_label || `Звернення #${x.id}`,
        category: x.category || '',
        author: x.reporter_name || '',
        created_at: x.created_at || ''
      }));
      const cLatest = (msgLat?.results || []).map(x => ({
        id: x.id,
        label: x.topic || `Повідомлення #${x.id}`,
        author: x.sender_name || '',
        created_at: x.created_at || ''
      }));
      const relLatest = (relLat?.results || []).map(x => ({
        id: x.id,
        label: `${x.from_label || ''} → ${x.to_label || ''}`,
        relation_type: x.relation_type || '',
        relation_status: x.relation_status || '',
        author: x.submitted_by_name || '',
        created_at: x.created_at || ''
      }));
      const total = mC + rC + cC + relC;
      const fingerprint = `m:${mC}:${mLatest[0]?.id || 0}|r:${rC}:${rLatest[0]?.id || 0}|c:${cC}:${cLatest[0]?.id || 0}|rel:${relC}:${relLatest[0]?.id || 0}`;
      return jsonNoCache({
        total,
        fingerprint,
        role: _staffActor.role,
        memories: { count: mC, latest: mLatest },
        reports: { count: rC, latest: rLatest },
        messages: { count: cC, latest: cLatest },
        relations: { count: relC, latest: relLatest }
      });
    }

    // 0b. GET /api/reports (адмін-список повідомлень про помилки)
    if (path === 'reports' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureErrorReportsTable(db);
      const status = (url.searchParams.get('status') || 'all').trim();
      const validStatuses = ['new', 'in_progress', 'fixed', 'rejected'];
      const sql = validStatuses.includes(status)
        ? 'SELECT * FROM error_reports WHERE status = ? ORDER BY id DESC LIMIT 500'
        : 'SELECT * FROM error_reports ORDER BY id DESC LIMIT 500';
      const rows = validStatuses.includes(status)
        ? await db.prepare(sql).bind(status).all()
        : await db.prepare(sql).all();
      const countsRes = await db.prepare('SELECT status, COUNT(*) AS c FROM error_reports GROUP BY status').all();
      const counts = { all: 0, new: 0, in_progress: 0, fixed: 0, rejected: 0 };
      for (const r of (countsRes.results || [])) {
        counts[r.status] = Number(r.c || 0);
        counts.all += Number(r.c || 0);
      }
      return jsonNoCache({ items: rows.results || [], counts });
    }


    // 0d. POST /api/contact (форма зворотного зв'язку на сторінці Про проєкт)
    if (path === 'contact' && request.method === 'POST') {
      const _blkUser = await getAuthUser(request, env, db); if (_blkUser?.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return jsonResp({ error: 'Некоректний запит' }, 400);
      if (body.hp && String(body.hp).trim() !== '') return jsonResp({ ok: true, id: 0 });
      const message = String(body.message || '').trim().slice(0, 3000);
      if (message.length < 3) return jsonResp({ error: 'Введіть текст повідомлення (мінімум 3 символи)' }, 400);
      const topic = String(body.topic || 'Загальне питання').trim().slice(0, 100);
      const senderName = String(body.senderName || '').trim().slice(0, 120);
      const senderContact = String(body.senderContact || '').trim().slice(0, 160);
      await ensureContactMessagesTable(db);
      const res = await db.prepare(`
        INSERT INTO contact_messages (topic, message, sender_name, sender_contact)
        VALUES (?, ?, ?, ?)
      `).bind(topic, message, senderName, senderContact).run();
      return jsonResp({ ok: true, id: res?.meta?.last_row_id || 1 });
    }

    // 0e. GET /api/messages (адмін-список звернень)
    if (path === 'messages' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureContactMessagesTable(db);
      const status = (url.searchParams.get('status') || 'all').trim();
      const valid = ['new', 'replied', 'archived'];
      const rows = valid.includes(status)
        ? await db.prepare('SELECT * FROM contact_messages WHERE status = ? ORDER BY id DESC LIMIT 500').bind(status).all()
        : await db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 500').all();
      const cRes = await db.prepare('SELECT status, COUNT(*) AS c FROM contact_messages GROUP BY status').all();
      const counts = { all: 0, new: 0, replied: 0, archived: 0 };
      for (const r of (cRes.results || [])) {
        counts[r.status] = Number(r.c || 0);
        counts.all += Number(r.c || 0);
      }
      return jsonNoCache({ items: rows.results || [], counts });
    }

    // 0f. POST /api/messages/status (оновлення статусу звернення)
    if (path === 'messages/status' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      const body = await request.json().catch(() => null);
      const id = parseInt(body?.id, 10);
      const status = String(body?.status || '').trim();
      if (!id || !['new', 'replied', 'archived'].includes(status)) return jsonResp({ error: 'Некоректні параметри статусу' }, 400);
      await ensureContactMessagesTable(db);
      await db.prepare('UPDATE contact_messages SET status = ? WHERE id = ?').bind(status, id).run();
      return jsonResp({ ok: true });
    }

    // 0c. POST /api/reports/status (оновлення статусу та коментаря адміністратором із тригером сповіщення)
    if (path === 'reports/status' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      const body = await request.json().catch(() => null);
      const id = parseInt(body?.id, 10);
      const status = String(body?.status || '').trim();
      const hasNote = body?.admin_note !== undefined;
      const adminNote = hasNote ? String(body.admin_note || '').trim().slice(0, 1500) : null;
      if (!id || !['new', 'in_progress', 'fixed', 'rejected'].includes(status)) {
        return jsonNoCache({ error: 'Некоректні параметри статусу' }, 400);
      }
      await ensureErrorReportsTable(db);
      const prev = await db.prepare('SELECT status, admin_note, resolved_at, user_notified_at FROM error_reports WHERE id = ?').bind(id).first();
      if (!prev) return jsonNoCache({ error: 'Звернення не знайдено' }, 404);
      const nextNote = hasNote ? adminNote : (prev.admin_note || '');
      const statusChanged = prev.status !== status;
      const noteChanged = hasNote && (prev.admin_note || '') !== nextNote;
      const shouldNotify =
        ((status === 'fixed' || status === 'rejected') && (statusChanged || noteChanged)) ||
        (status === 'in_progress' && nextNote !== '' && noteChanged);

      if (shouldNotify) {
        await db.prepare("UPDATE error_reports SET status = ?, admin_note = ?, resolved_at = datetime('now'), user_notified_at = '' WHERE id = ?")
          .bind(status, nextNote, id).run();
      } else if (status === 'new') {
        await db.prepare("UPDATE error_reports SET status = ?, admin_note = ?, resolved_at = '', user_notified_at = '' WHERE id = ?")
          .bind(status, nextNote, id).run();
      } else {
        await db.prepare('UPDATE error_reports SET status = ?, admin_note = ? WHERE id = ?')
          .bind(status, nextNote, id).run();
      }
      if (status === 'fixed' && statusChanged) {
        try {
          const repRow = await db.prepare('SELECT entry_type, entry_id, person_label, user_id, admin_note FROM error_reports WHERE id = ?').bind(id).first();
          if (repRow && repRow.entry_id) {
            const rHash = repRow.entry_type === 'birth' ? `#/person/${encodeURIComponent(repRow.entry_id)}` : `#/profile/${encodeURIComponent(repRow.entry_type)}/${encodeURIComponent(repRow.entry_id)}`;
            await notifyWatchersForCard(db, env, url.origin, {
              entryId: repRow.entry_id,
              entryType: repRow.entry_type,
              excludeUserId: repRow.user_id || 0,
              kind: 'tree_fix',
              title: `Оновлено картку з вашого дерева: ${repRow.person_label || '#' + repRow.entry_id}`,
              body: repRow.admin_note ? `Адміністратор вніс виправлення: ${String(repRow.admin_note).slice(0, 180)}` : 'Адміністратор уточнив дані в цьому архівному записі.',
              linkHash: rHash
            });
          }
        } catch (_) {}
      }
      return jsonNoCache({ ok: true, notifiedReset: shouldNotify });
    }

    // 1. GET /api/stats
    
    // ==================== БІБЛІОТЕКА ДЖЕРЕЛ, СТАТЕЙ ТА НОВИН (v18 тримовна) ====================
    if (path === 'library' && request.method === 'GET') {
      const _libNoCache = url.searchParams.get('nocache') === '1' || Boolean(request.headers.get('Authorization'));
      const _libCacheKey = url.href;
      if (!_libNoCache) {
        const _libHit = await edgeCacheGet(_libCacheKey);
        if (_libHit) return _libHit;
      }
      await ensureLibraryTable(db);
      const cat = (url.searchParams.get('category') || '').trim();
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const featured = url.searchParams.get('featured') === '1';
      const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get('limit') || '200', 10) || 200));

      const allRes = await db.prepare(
        `SELECT id, category, title, subtitle, years, description,
                CASE WHEN length(content) > 0 THEN 1 ELSE 0 END AS has_content,
                title_en, subtitle_en, description_en,
                CASE WHEN length(content_en) > 0 THEN 1 ELSE 0 END AS has_content_en,
                title_pl, subtitle_pl, description_pl,
                CASE WHEN length(content_pl) > 0 THEN 1 ELSE 0 END AS has_content_pl,
                url, source_type, is_featured, is_pinned, created_at, updated_at
         FROM library_items
         ORDER BY is_pinned DESC, id DESC`
      ).all();
      const allItems = allRes.results || [];
      const counts = { all: allItems.length };
      for (const it of allItems) counts[it.category] = (counts[it.category] || 0) + 1;

      const reqLang = url.searchParams.get('lang') === 'pl' ? 'pl' : (url.searchParams.get('lang') === 'en' ? 'en' : '');
      let trMap = {};
      if (reqLang) {
        try {
          await ensureAiTables(db);
          const trRows = await db.prepare('SELECT cache_key, content FROM ai_cache WHERE kind = ? AND cache_key LIKE ?')
            .bind('lib_tr', `lib_tr:%:${reqLang}`).all();
          for (const row of (trRows.results || [])) {
            const m = String(row.cache_key || '').match(/^lib_tr:(\d+):/);
            if (m && row.content) {
              try { trMap[Number(m[1])] = JSON.parse(row.content); } catch (_) {}
            }
          }
        } catch (_) {}
      }
      const enriched = allItems.map(it => {
        const hasEn = !!(it.title_en && String(it.title_en).trim());
        const hasPl = !!(it.title_pl && String(it.title_pl).trim());
        const base = { ...it, has_en: hasEn, has_pl: hasPl };
        if (!reqLang) return base;
        const nativeTitle = String(it[`title_${reqLang}`] || '').trim();
        if (nativeTitle) {
          return {
            ...base,
            has_tr: true,
            tr_title: nativeTitle,
            tr_subtitle: String(it[`subtitle_${reqLang}`] || ''),
            tr_description: String(it[`description_${reqLang}`] || '')
          };
        }
        const tr = trMap[Number(it.id)];
        if (!tr) return base;
        return {
          ...base,
          has_tr: true,
          tr_title: tr.title || '',
          tr_subtitle: tr.subtitle || '',
          tr_description: tr.description || ''
        };
      });

      let filtered = enriched;
      if (featured) {
        filtered = enriched.filter(it => it.is_featured === 1).sort((a, b) => (b.id - a.id));
      } else {
        if (cat && cat !== 'all') filtered = filtered.filter(it => it.category === cat);
        if (q) {
          filtered = filtered.filter(it =>
            `${it.title} ${it.subtitle} ${it.years} ${it.description} ${it.title_en || ''} ${it.title_pl || ''} ${it.tr_title || ''} ${it.tr_subtitle || ''} ${it.tr_description || ''}`.toLowerCase().includes(q)
          );
        }
      }
      const _libPayload = { items: filtered.slice(0, limit), counts, total: filtered.length };
      if (!_libNoCache) return await edgeCachePut(_libCacheKey, _libPayload, 120, context);
      return jsonNoCache(_libPayload);
    }

    if (path.startsWith('library/') && request.method === 'GET') {
      const idNum = parseInt(path.slice('library/'.length), 10);
      if (!idNum) return jsonNoCache({ error: 'Некоректний ID матеріалу' }, 400);
      await ensureLibraryTable(db);
      const item = await db.prepare('SELECT * FROM library_items WHERE id = ?').bind(idNum).first();
      if (!item) return jsonNoCache({ error: 'Матеріал не знайдено' }, 404);
      const reqLang = url.searchParams.get('lang') === 'pl' ? 'pl' : (url.searchParams.get('lang') === 'en' ? 'en' : '');
      let cached_translation = null;
      if (reqLang) {
        const nativeTitle = String(item[`title_${reqLang}`] || '').trim();
        if (nativeTitle) {
          cached_translation = {
            title: nativeTitle,
            subtitle: String(item[`subtitle_${reqLang}`] || ''),
            description: String(item[`description_${reqLang}`] || ''),
            content: String(item[`content_${reqLang}`] || '')
          };
        } else {
          try {
            await ensureAiTables(db);
            const trRow = await db.prepare('SELECT content FROM ai_cache WHERE cache_key = ?').bind(`lib_tr:${idNum}:${reqLang}`).first();
            if (trRow && trRow.content) cached_translation = JSON.parse(trRow.content);
          } catch (_) {}
        }
      }
      return jsonNoCache({ item, cached_translation });
    }

    if (path === 'library/translate-draft' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      const body = await request.json().catch(() => null);
      if (!body || !String(body.title || '').trim()) return jsonNoCache({ error: 'Спочатку заповніть українську назву матеріалу' }, 400);
      const fields = {
        title: String(body.title || '').trim(),
        subtitle: String(body.subtitle || '').trim(),
        description: String(body.description || '').trim(),
        content: String(body.content || '').trim()
      };
      const reqLangs = Array.isArray(body.langs) && body.langs.length ? body.langs : ['en', 'pl'];
      const wantEn = reqLangs.includes('en');
      const wantPl = reqLangs.includes('pl');
      const [enRes, plRes] = await Promise.allSettled([
        wantEn ? translateLibraryFields(env, fields, 'English') : Promise.resolve(null),
        wantPl ? translateLibraryFields(env, fields, 'Polish') : Promise.resolve(null)
      ]);
      const out = { ok: true, en: null, pl: null, errors: [] };
      if (wantEn) {
        if (enRes.status === 'fulfilled' && enRes.value) out.en = enRes.value;
        else out.errors.push('EN: ' + (enRes.reason?.message || 'error'));
      }
      if (wantPl) {
        if (plRes.status === 'fulfilled' && plRes.value) out.pl = plRes.value;
        else out.errors.push('PL: ' + (plRes.reason?.message || 'error'));
      }
      if (!out.en && !out.pl) return jsonNoCache({ error: out.errors.join('; ') || 'Не вдалося перекласти через ШІ' }, 502);
      return jsonNoCache(out);
    }

    if (path === 'library/translate-missing' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureLibraryTable(db);
      const body = await request.json().catch(() => ({}));
      const batchSize = Math.min(3, Math.max(1, parseInt(body?.batchSize || '2', 10) || 2));
      const missingRes = await db.prepare(`
        SELECT * FROM library_items
        WHERE TRIM(COALESCE(title_en, '')) = ''
           OR TRIM(COALESCE(title_pl, '')) = ''
           OR (LENGTH(TRIM(COALESCE(content, ''))) > 0 AND (TRIM(COALESCE(content_en, '')) = '' OR TRIM(COALESCE(content_pl, '')) = ''))
        ORDER BY is_pinned DESC, id DESC
      `).all();
      const allMissing = missingRes.results || [];
      const slice = allMissing.slice(0, batchSize);
      const translated = [];
      const errors = [];

      for (const item of slice) {
        const needEn = !String(item.title_en || '').trim() || (String(item.content || '').trim() && !String(item.content_en || '').trim());
        const needPl = !String(item.title_pl || '').trim() || (String(item.content || '').trim() && !String(item.content_pl || '').trim());
        const [enRes, plRes] = await Promise.allSettled([
          needEn ? translateLibraryFields(env, item, 'English') : Promise.resolve(null),
          needPl ? translateLibraryFields(env, item, 'Polish') : Promise.resolve(null)
        ]);
        const newEn = (enRes.status === 'fulfilled' && enRes.value) ? enRes.value : null;
        const newPl = (plRes.status === 'fulfilled' && plRes.value) ? plRes.value : null;
        if (needEn && !newEn) errors.push(`#${item.id} EN: ${enRes.reason?.message || 'err'}`);
        if (needPl && !newPl) errors.push(`#${item.id} PL: ${plRes.reason?.message || 'err'}`);
        if (newEn || newPl) {
          await db.prepare(`UPDATE library_items
            SET title_en = ?, subtitle_en = ?, description_en = ?, content_en = ?,
                title_pl = ?, subtitle_pl = ?, description_pl = ?, content_pl = ?,
                updated_at = datetime('now')
            WHERE id = ?`).bind(
              newEn ? newEn.title : (item.title_en || ''),
              newEn ? newEn.subtitle : (item.subtitle_en || ''),
              newEn ? newEn.description : (item.description_en || ''),
              newEn ? newEn.content : (item.content_en || ''),
              newPl ? newPl.title : (item.title_pl || ''),
              newPl ? newPl.subtitle : (item.subtitle_pl || ''),
              newPl ? newPl.description : (item.description_pl || ''),
              newPl ? newPl.content : (item.content_pl || ''),
              item.id
            ).run();
          translated.push({ id: item.id, title: item.title, en: !!newEn || !needEn, pl: !!newPl || !needPl });
        }
      }
      await edgeCachePurgePrefix(url.origin, ['/api/library', '/api/library?limit=200']);
      return jsonNoCache({
        ok: true,
        translated,
        translatedCount: translated.length,
        remaining: Math.max(0, allMissing.length - slice.length),
        totalMissingBefore: allMissing.length,
        errors
      });
    }

    if (path === 'library' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureLibraryTable(db);
      const body = await request.json().catch(() => null);
      if (!body || !String(body.title || '').trim()) return jsonNoCache({ error: 'Вкажіть назву матеріалу' }, 400);

      const category = String(body.category || 'links').trim().slice(0, 40);
      const title = String(body.title || '').trim().slice(0, 300);
      const subtitle = String(body.subtitle || '').trim().slice(0, 300);
      const years = String(body.years || '').trim().slice(0, 80);
      const description = String(body.description || '').trim().slice(0, 1500);
      const content = String(body.content || '').trim().slice(0, 50000);
      let title_en = String(body.title_en || '').trim().slice(0, 350);
      let subtitle_en = String(body.subtitle_en || '').trim().slice(0, 350);
      let description_en = String(body.description_en || '').trim().slice(0, 2000);
      let content_en = String(body.content_en || '').trim().slice(0, 50000);
      let title_pl = String(body.title_pl || '').trim().slice(0, 350);
      let subtitle_pl = String(body.subtitle_pl || '').trim().slice(0, 350);
      let description_pl = String(body.description_pl || '').trim().slice(0, 2000);
      let content_pl = String(body.content_pl || '').trim().slice(0, 50000);
      const urlVal = String(body.url || '').trim().slice(0, 1000);
      const sourceType = String(body.source_type || (content && !urlVal ? 'article' : 'drive')).trim().slice(0, 30);
      const isFeatured = body.is_featured ? 1 : 0;
      const isPinned = body.is_pinned ? 1 : 0;

      const trStatus = { en: !!title_en, pl: !!title_pl, errors: [] };
      if (body.auto_translate) {
        const needEn = !title_en;
        const needPl = !title_pl;
        if (needEn || needPl) {
          const baseFields = { title, subtitle, description, content };
          const [enRes, plRes] = await Promise.allSettled([
            needEn ? translateLibraryFields(env, baseFields, 'English') : Promise.resolve(null),
            needPl ? translateLibraryFields(env, baseFields, 'Polish') : Promise.resolve(null)
          ]);
          if (needEn) {
            if (enRes.status === 'fulfilled' && enRes.value) {
              title_en = enRes.value.title; subtitle_en = enRes.value.subtitle;
              description_en = enRes.value.description; content_en = enRes.value.content;
              trStatus.en = true;
            } else trStatus.errors.push('EN: ' + (enRes.reason?.message || 'err'));
          }
          if (needPl) {
            if (plRes.status === 'fulfilled' && plRes.value) {
              title_pl = plRes.value.title; subtitle_pl = plRes.value.subtitle;
              description_pl = plRes.value.description; content_pl = plRes.value.content;
              trStatus.pl = true;
            } else trStatus.errors.push('PL: ' + (plRes.reason?.message || 'err'));
          }
        }
      }

      const ins = await db.prepare(`INSERT INTO library_items
        (category, title, subtitle, years, description, content,
         title_en, subtitle_en, description_en, content_en,
         title_pl, subtitle_pl, description_pl, content_pl,
         url, source_type, is_featured, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        category, title, subtitle, years, description, content,
        title_en, subtitle_en, description_en, content_en,
        title_pl, subtitle_pl, description_pl, content_pl,
        urlVal, sourceType, isFeatured, isPinned
      ).run();
      await edgeCachePurgePrefix(url.origin, ['/api/library', '/api/library?limit=200']);
      if (body.notify_subscribers !== false) {
        try {
          await notifySiteNewsSubscribers(db, env, url.origin, {
            kind: 'site_news',
            title: `Новий матеріал на порталі: ${title}`,
            body: subtitle || description || 'На порталі Кам’янка Волоська з’явилася нова публікація в розділі «Бібліотека та новини».',
            linkHash: '#/library'
          });
        } catch (_) {}
      }
      return jsonNoCache({ ok: true, id: ins.meta?.last_row_id || null, translated: trStatus });
    }

    if (path === 'library/update' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureLibraryTable(db);
      const body = await request.json().catch(() => null);
      const id = Number(body?.id || 0);
      if (!id || !String(body?.title || '').trim()) return jsonNoCache({ error: 'Вкажіть ID та назву матеріалу' }, 400);

      const title = String(body.title || '').trim().slice(0, 300);
      const subtitle = String(body.subtitle || '').trim().slice(0, 300);
      const description = String(body.description || '').trim().slice(0, 1500);
      const content = String(body.content || '').trim().slice(0, 50000);
      let title_en = String(body.title_en || '').trim().slice(0, 350);
      let subtitle_en = String(body.subtitle_en || '').trim().slice(0, 350);
      let description_en = String(body.description_en || '').trim().slice(0, 2000);
      let content_en = String(body.content_en || '').trim().slice(0, 50000);
      let title_pl = String(body.title_pl || '').trim().slice(0, 350);
      let subtitle_pl = String(body.subtitle_pl || '').trim().slice(0, 350);
      let description_pl = String(body.description_pl || '').trim().slice(0, 2000);
      let content_pl = String(body.content_pl || '').trim().slice(0, 50000);

      const trStatus = { en: !!title_en, pl: !!title_pl, errors: [] };
      if (body.auto_translate) {
        const needEn = !title_en || (content && !content_en);
        const needPl = !title_pl || (content && !content_pl);
        if (needEn || needPl) {
          const baseFields = { title, subtitle, description, content };
          const [enRes, plRes] = await Promise.allSettled([
            needEn ? translateLibraryFields(env, baseFields, 'English') : Promise.resolve(null),
            needPl ? translateLibraryFields(env, baseFields, 'Polish') : Promise.resolve(null)
          ]);
          if (needEn) {
            if (enRes.status === 'fulfilled' && enRes.value) {
              title_en = enRes.value.title; subtitle_en = enRes.value.subtitle;
              description_en = enRes.value.description; content_en = enRes.value.content;
              trStatus.en = true;
            } else trStatus.errors.push('EN: ' + (enRes.reason?.message || 'err'));
          }
          if (needPl) {
            if (plRes.status === 'fulfilled' && plRes.value) {
              title_pl = plRes.value.title; subtitle_pl = plRes.value.subtitle;
              description_pl = plRes.value.description; content_pl = plRes.value.content;
              trStatus.pl = true;
            } else trStatus.errors.push('PL: ' + (plRes.reason?.message || 'err'));
          }
        }
      }

      await db.prepare(`UPDATE library_items
        SET category = ?, title = ?, subtitle = ?, years = ?, description = ?, content = ?,
            title_en = ?, subtitle_en = ?, description_en = ?, content_en = ?,
            title_pl = ?, subtitle_pl = ?, description_pl = ?, content_pl = ?,
            url = ?, source_type = ?, is_featured = ?, is_pinned = ?, updated_at = datetime('now')
        WHERE id = ?`
      ).bind(
        String(body.category || 'links').trim().slice(0, 40),
        title, subtitle,
        String(body.years || '').trim().slice(0, 80),
        description, content,
        title_en, subtitle_en, description_en, content_en,
        title_pl, subtitle_pl, description_pl, content_pl,
        String(body.url || '').trim().slice(0, 1000),
        String(body.source_type || 'drive').trim().slice(0, 30),
        body.is_featured ? 1 : 0,
        body.is_pinned ? 1 : 0,
        id
      ).run();
      try {
        await ensureAiTables(db);
        await db.prepare('DELETE FROM ai_cache WHERE cache_key IN (?, ?)').bind(`lib_tr:${id}:en`, `lib_tr:${id}:pl`).run();
      } catch (_) {}
      await edgeCachePurgePrefix(url.origin, ['/api/library', '/api/library?limit=200']);
      return jsonNoCache({ ok: true, translated: trStatus });
    }

    if (path === 'library/delete' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureLibraryTable(db);
      const body = await request.json().catch(() => null);
      const id = Number(body?.id || 0);
      if (!id) return jsonNoCache({ error: 'Некоректний ID' }, 400);
      await db.prepare('DELETE FROM library_items WHERE id = ?').bind(id).run();
      await edgeCachePurgePrefix(url.origin, ['/api/library', '/api/library?limit=200']);
      return jsonNoCache({ ok: true });
    }

    // 1a. POST /api/track (анонімна фіксація переглядів, пошуків та онлайну)
    if (path === 'track' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const sessionId = String(body?.sessionId || '').trim().slice(0, 64);
      if (!sessionId) return jsonNoCache({ ok: true });
      const eventType = ['pageview', 'search', 'family_search', 'person', 'ping'].includes(body?.eventType) ? body.eventType : 'pageview';
      const page = String(body?.page || '').trim().slice(0, 40);
      const targetId = String(body?.targetId || '').trim().slice(0, 40);
      const targetLabel = String(body?.targetLabel || '').trim().slice(0, 140);
      const queryText = String(body?.queryText || '').trim().slice(0, 140);
      const device = body?.device === 'mobile' ? 'mobile' : 'desktop';
      const refSource = normalizeReferrerSource(body?.referrer || '');

      await ensureAnalyticsTables(db);
      let authUser = null;
      try { authUser = await getAuthUser(request, env, db); } catch (_) {}
      const uId = Number(authUser?.id || 0);
      const uName = String(authUser?.name || '').trim().slice(0, 120);
      const uEmail = String(authUser?.email || '').trim().slice(0, 160);
      const uPic = String(authUser?.picture || '').trim().slice(0, 300);
      const country = String(request.cf?.country || '').trim().slice(0, 8);
      const stmts = [
        db.prepare(`
          INSERT INTO analytics_sessions (session_id, first_seen, last_seen, device, referrer, views, user_id, user_name, user_email, user_picture, last_page, last_label, country)
          VALUES (?, datetime('now'), datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(session_id) DO UPDATE SET
            last_seen = datetime('now'),
            device = excluded.device,
            views = analytics_sessions.views + (CASE WHEN ? = 'pageview' THEN 1 ELSE 0 END),
            user_id = CASE WHEN excluded.user_id > 0 THEN excluded.user_id ELSE analytics_sessions.user_id END,
            user_name = CASE WHEN excluded.user_id > 0 THEN excluded.user_name ELSE analytics_sessions.user_name END,
            user_email = CASE WHEN excluded.user_id > 0 THEN excluded.user_email ELSE analytics_sessions.user_email END,
            user_picture = CASE WHEN excluded.user_id > 0 THEN excluded.user_picture ELSE analytics_sessions.user_picture END,
            last_page = CASE WHEN excluded.last_page != '' THEN excluded.last_page ELSE analytics_sessions.last_page END,
            last_label = CASE
              WHEN excluded.last_label != '' THEN excluded.last_label
              WHEN excluded.last_page != '' AND excluded.last_page != analytics_sessions.last_page THEN ''
              ELSE analytics_sessions.last_label
            END,
            country = CASE WHEN excluded.country != '' THEN excluded.country ELSE analytics_sessions.country END
        `).bind(sessionId, device, refSource, eventType === 'pageview' ? 1 : 0, uId, uName, uEmail, uPic, page, targetLabel, country, eventType)
      ];
      if (eventType !== 'ping') {
        stmts.push(
          db.prepare(`
            INSERT INTO analytics_events (day, session_id, event_type, page, target_id, target_label, query_text, referrer, device)
            VALUES (date('now'), ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(sessionId, eventType, page, targetId, targetLabel, queryText, refSource, device)
        );
      }
      await db.batch(stmts);
      return jsonNoCache({ ok: true });
    }

    // ==================== КЕРУВАННЯ КОРИСТУВАЧАМИ, РОЛЯМИ ТА ЖУРНАЛОМ ДІЙ (v19.0) ====================
    if (path === 'admin/users' && request.method === 'GET') {
      const { actor, error } = await requireStaff(request, env, db, 'admin');
      if (error) return error;
      await ensureCabinetTables(db);
      await ensureErrorReportsTable(db);
      await ensureAiTables(db);

      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const roleFilter = (url.searchParams.get('role') || 'all').trim().toLowerCase();

      const [uRes, invRes, bmRes, ntRes, repRes, aiRes] = await Promise.all([
        db.prepare(`
          SELECT id, email, name, picture, role, is_blocked, ai_vip, admin_note, created_at, last_login_at
          FROM users
          ORDER BY last_login_at DESC, id DESC
          LIMIT 500
        `).all(),
        db.prepare('SELECT email, role, admin_note, invited_by, created_at FROM user_role_invites ORDER BY created_at DESC').all(),
        db.prepare('SELECT user_id, COUNT(*) AS c FROM user_bookmarks GROUP BY user_id').all().catch(() => ({ results: [] })),
        db.prepare('SELECT user_id, COUNT(*) AS c FROM user_notes GROUP BY user_id').all().catch(() => ({ results: [] })),
        db.prepare('SELECT LOWER(reporter_email) AS em, COUNT(*) AS c FROM error_reports WHERE reporter_email != "" GROUP BY LOWER(reporter_email)').all().catch(() => ({ results: [] })),
        db.prepare("SELECT user_id, COUNT(*) AS c FROM ai_usage WHERE day = date('now') GROUP BY user_id").all().catch(() => ({ results: [] }))
      ]);

      const bmMap = Object.fromEntries((bmRes.results || []).map(r => [r.user_id, Number(r.c || 0)]));
      const ntMap = Object.fromEntries((ntRes.results || []).map(r => [r.user_id, Number(r.c || 0)]));
      const repMap = Object.fromEntries((repRes.results || []).map(r => [r.em, Number(r.c || 0)]));
      const aiMap = Object.fromEntries((aiRes.results || []).map(r => [r.user_id, Number(r.c || 0)]));

      const allUsers = (uRes.results || []).map(r => {
        const norm = normalizeUserRecord(r, env);
        return {
          ...norm,
          admin_note: r.admin_note || '',
          created_at: r.created_at || '',
          last_login_at: r.last_login_at || '',
          bookmarks_count: bmMap[r.id] || 0,
          notes_count: ntMap[r.id] || 0,
          reports_count: repMap[(r.email || '').toLowerCase()] || 0,
          ai_today: aiMap[r.id] || 0
        };
      });

      const counts = {
        all: allUsers.length,
        owner: allUsers.filter(u => u.role === 'owner').length,
        admin: allUsers.filter(u => u.role === 'admin' || u.role === 'owner').length,
        moderator: allUsers.filter(u => u.role === 'moderator').length,
        user: allUsers.filter(u => u.role === 'user').length,
        blocked: allUsers.filter(u => u.is_blocked).length,
        vip: allUsers.filter(u => u.ai_vip && u.role === 'user').length
      };

      let items = allUsers;
      if (roleFilter === 'admin') items = items.filter(u => u.role === 'admin' || u.role === 'owner');
      else if (roleFilter === 'moderator') items = items.filter(u => u.role === 'moderator');
      else if (roleFilter === 'user') items = items.filter(u => u.role === 'user');
      else if (roleFilter === 'blocked') items = items.filter(u => u.is_blocked);
      else if (roleFilter === 'vip') items = items.filter(u => u.ai_vip);

      if (q) {
        items = items.filter(u =>
          (u.name || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.admin_note || '').toLowerCase().includes(q)
        );
      }

      return jsonNoCache({
        users: items,
        invites: invRes.results || [],
        counts,
        actor: { email: actor.email, name: actor.name, role: actor.role, is_owner: actor.is_owner }
      });
    }

    if (path === 'admin/users/update' && request.method === 'POST') {
      const { actor, error } = await requireStaff(request, env, db, 'admin');
      if (error) return error;
      await ensureCabinetTables(db);
      const body = await request.json().catch(() => ({}));
      const targetId = parseInt(body.user_id || '0', 10);
      if (!targetId) return jsonNoCache({ error: 'Не вказано user_id' }, 400);

      const targetRow = await db.prepare('SELECT id, email, name, role, is_blocked, ai_vip, admin_note FROM users WHERE id = ?').bind(targetId).first();
      if (!targetRow) return jsonNoCache({ error: 'Користувача не знайдено' }, 404);
      const target = normalizeUserRecord(targetRow, env);

      if (target.is_owner) {
        if (body.role !== undefined || body.is_blocked !== undefined) {
          return jsonNoCache({ error: 'Неможливо змінити роль або заблокувати власника порталу' }, 403);
        }
      }
      if (!actor.is_owner && target.role === 'admin') {
        return jsonNoCache({ error: 'Редагувати іншого адміністратора може лише власник порталу' }, 403);
      }

      let newRole = target.role;
      let newBlocked = target.is_blocked;
      let newVip = target.ai_vip;
      let newNote = targetRow.admin_note || '';
      const changes = [];

      if (body.role !== undefined) {
        const reqRole = String(body.role || '').trim().toLowerCase();
        if (!['user', 'moderator', 'admin'].includes(reqRole)) {
          return jsonNoCache({ error: 'Недопустима роль (дозволено: user, moderator, admin)' }, 400);
        }
        if (reqRole === 'admin' && !actor.is_owner) {
          return jsonNoCache({ error: 'Надавати роль адміністратора може лише власник порталу' }, 403);
        }
        if (reqRole !== target.role) {
          newRole = reqRole;
          changes.push(`роль: ${target.role} → ${newRole}`);
        }
      }
      if (body.is_blocked !== undefined) {
        const bVal = body.is_blocked ? 1 : 0;
        if (bVal !== target.is_blocked) {
          newBlocked = bVal;
          changes.push(bVal ? 'заблоковано' : 'розблоковано');
        }
      }
      if (body.ai_vip !== undefined) {
        const vVal = body.ai_vip ? 1 : 0;
        if (vVal !== target.ai_vip) {
          newVip = vVal;
          changes.push(vVal ? 'увімкнено VIP ШІ' : 'вимкнено VIP ШІ');
        }
      }
      if (body.admin_note !== undefined) {
        const nVal = String(body.admin_note || '').trim().slice(0, 300);
        if (nVal !== newNote) {
          newNote = nVal;
          changes.push('оновлено примітку');
        }
      }

      await db.prepare(`
        UPDATE users SET role = ?, is_blocked = ?, ai_vip = ?, admin_note = ? WHERE id = ?
      `).bind(newRole, newBlocked, newVip, newNote, targetId).run();

      if (changes.length) {
        await logAudit(db, actor, 'user_update', `${target.name || target.email} (${target.email})`, changes.join('; '));
      }
      return jsonNoCache({ ok: true, user_id: targetId, role: newRole, is_blocked: newBlocked, ai_vip: newVip, admin_note: newNote });
    }

    if (path === 'admin/users/invite' && request.method === 'POST') {
      const { actor, error } = await requireStaff(request, env, db, 'admin');
      if (error) return error;
      await ensureCabinetTables(db);
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || 'moderator').trim().toLowerCase();
      const note = String(body.admin_note || '').trim().slice(0, 300);

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonNoCache({ error: 'Вкажіть коректний email' }, 400);
      }
      if (!['moderator', 'admin'].includes(role)) {
        return jsonNoCache({ error: 'Дозволено призначати лише moderator або admin' }, 400);
      }
      if (role === 'admin' && !actor.is_owner) {
        return jsonNoCache({ error: 'Призначати адміністраторів може лише власник порталу' }, 403);
      }
      if (isOwnerEmail(email, env)) {
        return jsonNoCache({ error: 'Цей email уже є власником порталу' }, 400);
      }

      // If user already exists, upgrade directly!
      const existing = await db.prepare('SELECT id, email, name, role FROM users WHERE LOWER(email) = LOWER(?)').bind(email).first();
      if (existing) {
        await db.prepare('UPDATE users SET role = ?, admin_note = CASE WHEN ? != "" THEN ? ELSE admin_note END WHERE id = ?')
          .bind(role, note, note, existing.id).run();
        await logAudit(db, actor, 'user_update', `${existing.name || email} (${email})`, `роль: ${existing.role || 'user'} → ${role}`);
        return jsonNoCache({ ok: true, appliedImmediately: true, email, role });
      }

      await db.prepare(`
        INSERT INTO user_role_invites (email, role, admin_note, invited_by, created_at)
        VALUES (?, ?, ?, ?, datetime('now'))
        ON CONFLICT(email) DO UPDATE SET role = excluded.role, admin_note = excluded.admin_note, invited_by = excluded.invited_by, created_at = datetime('now')
      `).bind(email, role, note, actor.email).run();
      await logAudit(db, actor, 'user_invite', email, `Попередньо призначено роль: ${role}${note ? ' · ' + note : ''}`);
      return jsonNoCache({ ok: true, appliedImmediately: false, email, role });
    }

    if (path === 'admin/users/invite-delete' && request.method === 'POST') {
      const { actor, error } = await requireStaff(request, env, db, 'admin');
      if (error) return error;
      await ensureCabinetTables(db);
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || '').trim().toLowerCase();
      if (!email) return jsonNoCache({ error: 'Не вказано email' }, 400);
      const inv = await db.prepare('SELECT role FROM user_role_invites WHERE LOWER(email) = LOWER(?)').bind(email).first();
      if (inv && inv.role === 'admin' && !actor.is_owner) {
        return jsonNoCache({ error: 'Скасувати запрошення адміністратора може лише власник' }, 403);
      }
      await db.prepare('DELETE FROM user_role_invites WHERE LOWER(email) = LOWER(?)').bind(email).run();
      await logAudit(db, actor, 'user_invite_delete', email, 'Скасовано попереднє запрошення');
      return jsonNoCache({ ok: true, email });
    }

    if (path === 'admin/audit-log' && request.method === 'GET') {
      const { actor, error } = await requireStaff(request, env, db, 'moderator');
      if (error) return error;
      await ensureCabinetTables(db);
      const isExport = url.searchParams.get('export') === '1';
      const limit = isExport ? 1000 : Math.min(100, Math.max(10, parseInt(url.searchParams.get('limit') || '50', 10) || 50));
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const day = String(url.searchParams.get('day') || '').trim().slice(0, 10);
      const action = String(url.searchParams.get('action') || '').trim().slice(0, 60);
      const actorEmail = String(url.searchParams.get('actor') || '').trim().slice(0, 160);
      const hideAutoMerge = url.searchParams.get('hideAutoMerge') === '1';
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 100);

      const where = [];
      const binds = [];
      const dayWhere = [];
      const dayBinds = [];

      if (action && action !== 'all') {
        where.push('action = ?'); binds.push(action);
        dayWhere.push('action = ?'); dayBinds.push(action);
      }
      if (actorEmail && actorEmail !== 'all') {
        where.push('actor_email = ?'); binds.push(actorEmail);
        dayWhere.push('actor_email = ?'); dayBinds.push(actorEmail);
      }
      if (hideAutoMerge) {
        const cond = "NOT (action = 'person_merge' AND details LIKE 'Автоматичне об%')";
        where.push(cond);
        dayWhere.push(cond);
      }
      if (q) {
        const likeQ = `%${q}%`;
        const cond = '(target LIKE ? OR details LIKE ? OR actor_name LIKE ? OR action LIKE ?)';
        where.push(cond); binds.push(likeQ, likeQ, likeQ, likeQ);
        dayWhere.push(cond); dayBinds.push(likeQ, likeQ, likeQ, likeQ);
      }
      if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
        where.push('substr(created_at, 1, 10) = ?');
        binds.push(day);
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const dayWhereSql = dayWhere.length ? `WHERE ${dayWhere.join(' AND ')}` : '';
      const offset = (page - 1) * limit;

      const [cntRow, itemsRes, daysRes, actorsRes, actionsRes, allDaysTotalRow] = await Promise.all([
        db.prepare(`SELECT COUNT(*) AS cnt FROM admin_audit_log ${whereSql}`).bind(...binds).first(),
        db.prepare(`SELECT * FROM admin_audit_log ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all(),
        db.prepare(`
          SELECT substr(created_at, 1, 10) AS day,
                 COUNT(*) AS cnt,
                 SUM(CASE WHEN action = 'person_merge' AND details LIKE 'Автоматичне об%' THEN 1 ELSE 0 END) AS auto_merges
          FROM admin_audit_log ${dayWhereSql}
          GROUP BY day
          ORDER BY day DESC
          LIMIT 21
        `).bind(...dayBinds).all(),
        db.prepare(`
          SELECT actor_email, actor_name, actor_role, COUNT(*) AS cnt
          FROM admin_audit_log ${whereSql}
          GROUP BY actor_email
          ORDER BY cnt DESC
          LIMIT 30
        `).bind(...binds).all(),
        db.prepare(`
          SELECT action, COUNT(*) AS cnt
          FROM admin_audit_log ${dayWhereSql}
          GROUP BY action
          ORDER BY cnt DESC
          LIMIT 40
        `).bind(...dayBinds).all(),
        db.prepare(`SELECT COUNT(*) AS cnt FROM admin_audit_log ${dayWhereSql}`).bind(...dayBinds).first()
      ]);

      const total = Number(cntRow?.cnt || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return jsonNoCache({
        items: itemsRes.results || [],
        total,
        allDaysTotal: Number(allDaysTotalRow?.cnt || total),
        page,
        limit,
        totalPages,
        days: daysRes.results || [],
        actors: actorsRes.results || [],
        actions: actionsRes.results || []
      });
    }

    // 1b. GET /api/admin/analytics (зведена статистика порталу + Cloudflare Web Analytics)
    if (path === 'admin/analytics' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;

      const days = Math.min(Math.max(parseInt(url.searchParams.get('days') || '30', 10) || 30, 1), 90);
      await ensureAnalyticsTables(db);
      await ensureCabinetTables(db);

      const [
        onlineRow,
        onlineListRes,
        todayRow,
        d7Row,
        d30Row,
        allRow,
        dailyRes,
        pagesRes,
        searchesRes,
        personsRes,
        sourcesRes,
        devicesRes,
        cabUsersRow,
        cabBmRow,
        cabNotesRow,
        cfCfg
      ] = await Promise.all([
        db.prepare("SELECT COUNT(DISTINCT CASE WHEN COALESCE(user_id, 0) > 0 THEN 'u:' || user_id ELSE 's:' || session_id END) AS cnt FROM analytics_sessions WHERE last_seen >= datetime('now', '-5 minutes')").first(),
        db.prepare(`
          SELECT session_id, first_seen, last_seen, device, referrer, views,
                 user_id, user_name, user_email, user_picture, last_page, last_label, country
          FROM analytics_sessions
          WHERE last_seen >= datetime('now', '-5 minutes')
          ORDER BY last_seen DESC
          LIMIT 50
        `).all(),
        db.prepare("SELECT COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE event_type = 'pageview' AND day = date('now')").first(),
        db.prepare("SELECT COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE event_type = 'pageview' AND day >= date('now', '-6 days')").first(),
        db.prepare("SELECT COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE event_type = 'pageview' AND day >= date('now', '-29 days')").first(),
        db.prepare("SELECT COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE event_type = 'pageview'").first(),
        db.prepare(`SELECT day, COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE event_type = 'pageview' AND day >= date('now', '-' || ? || ' days') GROUP BY day ORDER BY day ASC`).bind(days - 1).all(),
        db.prepare(`SELECT page, COUNT(*) AS views, COUNT(DISTINCT session_id) AS sessions FROM analytics_events WHERE event_type = 'pageview' AND page != '' AND day >= date('now', '-29 days') GROUP BY page ORDER BY views DESC LIMIT 12`).all(),
        db.prepare(`SELECT query_text AS query, COUNT(*) AS cnt FROM analytics_events WHERE event_type IN ('search', 'family_search') AND query_text != '' AND day >= date('now', '-29 days') GROUP BY LOWER(query_text) ORDER BY cnt DESC LIMIT 15`).all(),
        db.prepare(`SELECT target_id AS id, MAX(target_label) AS label, COUNT(*) AS cnt FROM analytics_events WHERE event_type = 'person' AND target_id != '' AND day >= date('now', '-29 days') GROUP BY target_id ORDER BY cnt DESC LIMIT 12`).all(),
        db.prepare(`SELECT referrer AS source, COUNT(*) AS sessions, SUM(views) AS views FROM analytics_sessions WHERE last_seen >= datetime('now', '-30 days') GROUP BY referrer ORDER BY sessions DESC LIMIT 10`).all(),
        db.prepare(`SELECT device, COUNT(*) AS sessions FROM analytics_sessions WHERE last_seen >= datetime('now', '-30 days') GROUP BY device ORDER BY sessions DESC`).all(),
        db.prepare("SELECT COUNT(*) AS cnt FROM users").first(),
        db.prepare("SELECT COUNT(*) AS cnt FROM user_bookmarks").first(),
        db.prepare("SELECT COUNT(*) AS cnt FROM user_notes").first(),
        getCloudflareConfig(db, env)
      ]);

      const cloudflare = await fetchCloudflareWebAnalytics(cfCfg, days);

      // Дедуплікація онлайн-сесій: для авторизованих користувачів об'єднуємо всі відкриті вкладки за user_id
      const onlineMap = new Map();
      for (const r of (onlineListRes.results || [])) {
        const uid = Number(r.user_id || 0);
        const key = uid > 0 ? `u:${uid}` : `s:${r.session_id}`;
        if (onlineMap.has(key)) {
          const prev = onlineMap.get(key);
          prev.views += Number(r.views || 0);
          prev.tabsCount = (prev.tabsCount || 1) + 1;
          if (r.first_seen && (!prev.firstSeen || r.first_seen < prev.firstSeen)) prev.firstSeen = r.first_seen;
          continue;
        }
        onlineMap.set(key, {
          sessionId: r.session_id,
          shortId: String(r.session_id || '').slice(-4).toUpperCase(),
          isAuth: uid > 0,
          userName: r.user_name || '',
          userEmail: r.user_email || '',
          userPicture: r.user_picture || '',
          page: r.last_page || 'home',
          label: r.last_label || '',
          device: r.device || 'desktop',
          country: r.country || '',
          referrer: r.referrer || 'Прямі переходи',
          views: Number(r.views || 0),
          tabsCount: 1,
          firstSeen: r.first_seen || '',
          lastSeen: r.last_seen || ''
        });
      }
      const onlineList = Array.from(onlineMap.values());

      return jsonNoCache({
        onlineNow: Number(onlineRow?.cnt || 0),
        onlineList,
        summary: {
          today: { views: Number(todayRow?.views || 0), sessions: Number(todayRow?.sessions || 0) },
          d7: { views: Number(d7Row?.views || 0), sessions: Number(d7Row?.sessions || 0) },
          d30: { views: Number(d30Row?.views || 0), sessions: Number(d30Row?.sessions || 0) },
          all: { views: Number(allRow?.views || 0), sessions: Number(allRow?.sessions || 0) }
        },
        daily: (dailyRes.results || []).map(r => ({ day: r.day, views: Number(r.views || 0), sessions: Number(r.sessions || 0) })),
        topPages: (pagesRes.results || []).map(r => ({ page: r.page, views: Number(r.views || 0), sessions: Number(r.sessions || 0) })),
        topSearches: (searchesRes.results || []).map(r => ({ query: r.query, count: Number(r.cnt || 0) })),
        topPersons: (personsRes.results || []).map(r => ({ id: r.id, label: r.label || `#${r.id}`, count: Number(r.cnt || 0) })),
        sources: (sourcesRes.results || []).map(r => ({ source: r.source, sessions: Number(r.sessions || 0), views: Number(r.views || 0) })),
        devices: (devicesRes.results || []).map(r => ({ device: r.device, sessions: Number(r.sessions || 0) })),
        cabinet: {
          users: Number(cabUsersRow?.cnt || 0),
          bookmarks: Number(cabBmRow?.cnt || 0),
          notes: Number(cabNotesRow?.cnt || 0)
        },
        cloudflare,
        aiStats: await getAdminAiStats(db, env).catch(() => null)
      });
    }

    // 1c. POST /api/admin/cloudflare-config (збереження налаштувань Cloudflare Web Analytics)
    if (path === 'admin/cloudflare-config' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;

      await ensureAnalyticsTables(db);
      const body = await request.json().catch(() => null);
      const pairs = [
        ['cf_beacon_token', String(body?.beaconToken ?? '').trim()],
        ['cf_site_tag', String(body?.siteTag ?? '').trim()],
        ['cf_account_id', String(body?.accountId ?? '').trim()]
      ];
      if (body?.clearApiToken) {
        pairs.push(['cf_api_token', '']);
      } else if (body?.apiToken !== undefined && String(body.apiToken).trim()) {
        pairs.push(['cf_api_token', String(body.apiToken).trim()]);
      }
      await db.batch(
        pairs.map(([k, v]) =>
          db.prepare("INSERT INTO portal_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')").bind(k, v)
        )
      );
      const cfg = await getCloudflareConfig(db, env);
      const cloudflare = await fetchCloudflareWebAnalytics(cfg, 30);
      return jsonNoCache({ ok: true, cloudflare });
    }

    // 1d. POST /api/admin/ai-limits (налаштування денних лімітів ШІ з адмінки)
    if (path === 'admin/ai-limits' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;

      await ensureAnalyticsTables(db);
      const body = await request.json().catch(() => null);
      const userLimit = Math.max(1, Math.min(500, parseInt(body?.userDailyLimit, 10) || 15));
      const globalLimit = Math.max(10, Math.min(5000, parseInt(body?.globalDailyLimit, 10) || 200));
      await db.batch([
        db.prepare("INSERT INTO portal_settings (key, value, updated_at) VALUES ('ai_user_daily_limit', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')").bind(String(userLimit)),
        db.prepare("INSERT INTO portal_settings (key, value, updated_at) VALUES ('ai_global_daily_limit', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')").bind(String(globalLimit))
      ]);
      const aiStats = await getAdminAiStats(db, env);
      return jsonNoCache({ ok: true, aiStats });
    }

    // GET /api/coverage (матриця збереженості метрик по селах і десятиліттях)
    if (path === 'coverage' && request.method === 'GET') {
      await ensureCoverageNotesTable(db);
      const [bRes, mRes, dRes, nRes] = await Promise.all([
        db.prepare(`SELECT village, (year / 10) * 10 AS decade, COUNT(*) AS cnt FROM births WHERE village != '' AND year BETWEEN 1780 AND 1939 GROUP BY village, decade`).all(),
        db.prepare(`SELECT groom_village AS village, (year / 10) * 10 AS decade, COUNT(*) AS cnt FROM marriages WHERE groom_village != '' AND year BETWEEN 1780 AND 1939 GROUP BY groom_village, decade`).all(),
        db.prepare(`SELECT village, (year / 10) * 10 AS decade, COUNT(*) AS cnt FROM deaths WHERE village != '' AND year BETWEEN 1780 AND 1939 GROUP BY village, decade`).all(),
        db.prepare(`SELECT village, decade, kind, status, note FROM coverage_notes`).all()
      ]);

      const villMap = new Map();
      const ensureCell = (v, dec) => {
        const vn = String(v || '').trim();
        const d = Number(dec);
        if (!vn || Number.isNaN(d) || d < 1780 || d > 1930) return null;
        if (!villMap.has(vn)) villMap.set(vn, { village: vn, total: 0, cells: {} });
        const entry = villMap.get(vn);
        if (!entry.cells[d]) entry.cells[d] = { b: 0, m: 0, d: 0 };
        return { entry, cell: entry.cells[d] };
      };

      for (const r of (bRes.results || [])) {
        const x = ensureCell(r.village, r.decade);
        if (x) { x.cell.b += Number(r.cnt || 0); x.entry.total += Number(r.cnt || 0); }
      }
      for (const r of (mRes.results || [])) {
        const x = ensureCell(r.village, r.decade);
        if (x) { x.cell.m += Number(r.cnt || 0); x.entry.total += Number(r.cnt || 0); }
      }
      for (const r of (dRes.results || [])) {
        const x = ensureCell(r.village, r.decade);
        if (x) { x.cell.d += Number(r.cnt || 0); x.entry.total += Number(r.cnt || 0); }
      }

      // Сортуємо: Кам'янка Волоська перша, далі за загальною кількістю записів (беремо села з >= 20 записами)
      const villages = Array.from(villMap.values())
        .filter(v => v.total >= 20)
        .sort((a, b) => {
          const aMain = isKamiankaMainVillage(a.village) ? 1 : 0;
          const bMain = isKamiankaMainVillage(b.village) ? 1 : 0;
          if (aMain !== bMain) return bMain - aMain;
          return b.total - a.total;
        })
        .slice(0, 22);

      const notes = {};
      for (const n of (nRes.results || [])) {
        notes[`${n.village}|${n.decade}|${n.kind}`] = { status: n.status, note: n.note || '' };
      }

      return jsonNoCache({
        decades: [1780, 1790, 1800, 1810, 1820, 1830, 1840, 1850, 1860, 1870, 1880, 1890, 1900, 1910, 1920, 1930],
        villages,
        notes
      });
    }

    // POST /api/admin/coverage/save (позначити статус книги / додати примітку для клітинки матриці)
    if (path === 'admin/coverage/save' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'admin');
      if (_staffErr) return _staffErr;
      await ensureCoverageNotesTable(db);
      const body = await request.json().catch(() => null);
      const village = String(body?.village || '').trim();
      const decade = Number(body?.decade || 0);
      const kind = ['all', 'birth', 'marriage', 'death'].includes(body?.kind) ? body.kind : 'all';
      const status = ['auto', 'complete', 'partial', 'missing'].includes(body?.status) ? body.status : 'auto';
      const note = String(body?.note || '').trim().slice(0, 300);
      if (!village || decade < 1780 || decade > 1930) {
        return jsonNoCache({ error: 'Некоректні параметри села або десятиліття' }, 400);
      }
      if (status === 'auto' && !note) {
        await db.prepare('DELETE FROM coverage_notes WHERE village = ? AND decade = ? AND kind = ?')
          .bind(village, decade, kind).run();
      } else {
        await db.prepare(
          `INSERT INTO coverage_notes (village, decade, kind, status, note, updated_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(village, decade, kind)
           DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = datetime('now')`
        ).bind(village, decade, kind, status, note).run();
      }
      return jsonNoCache({ ok: true });
    }

    if (path === 'stats') {
      const cacheKey = `${url.origin}/api/stats`;
      const hit = await edgeCacheGet(cacheKey);
      if (hit) return hit;
      const [row, featuredRes, { filters }] = await Promise.all([
        db.prepare('SELECT value_json FROM portal_stats WHERE key = ?').bind('main').first(),
        db.prepare(`
          SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house, b.death_ids,
                 (SELECT d.death_date FROM deaths d WHERE d.id = TRIM(SUBSTR(b.death_ids || ',', 1, INSTR(b.death_ids || ',', ',') - 1)) LIMIT 1) AS death_date
          FROM births b
          WHERE b.marriage_ids != '' AND b.death_ids != '' AND b.grave_ids != ''
          ORDER BY RANDOM()
          LIMIT 40
        `).all(),
        getVocabAndFilters(db)
      ]);
      const stats = row ? JSON.parse(row.value_json) : null;
      return await edgeCachePut(cacheKey, { stats, featured: featuredRes.results || [], filters }, 300, context);
    }

    // 2. GET /api/vocab (словник прізвищ, імен, сіл і книг для автопідказок і мультивибору)
    if (path === 'vocab') {
      const cacheKey = `${url.origin}/api/vocab`;
      const hit = await edgeCacheGet(cacheKey);
      if (hit) return hit;
      const { vocab, filters } = await getVocabAndFilters(db);
      return await edgeCachePut(cacheKey, {
        surnames: vocab.rawSurnames,
        names: vocab.rawNames,
        filters
      }, 600, context);
    }

    // 3. GET /api/search (розумний пошук особи + ролі + рік ± N + нечіткий пошук + повний текст)
    if (path === 'search') {
      const _sNoCache = url.searchParams.get('nocache') === '1';
      const _sCacheKey = url.href;
      if (!_sNoCache) {
        const _sHit = await edgeCacheGet(_sCacheKey);
        if (_sHit) return _sHit;
      }
      const { vocab } = await getVocabAndFilters(db);
      const q = (url.searchParams.get('q') || '').trim();
      const rawSurnames = splitCsv(url.searchParams.get('surnames'));
      const rawNames = splitCsv(url.searchParams.get('names'));
      const rawVillages = splitCsv(url.searchParams.get('villages')).map(v => {
        if (!hasLatinChars(v)) return v;
        const mapped = expandLatinInput(v, 'village')[0];
        return mapped || v;
      });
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

      const enrichPeopleRows = async (rows) => {
        if (!rows || !rows.length) return [];
        const pids = rows.map(x => x.id);
        const ph = pids.map(() => '?').join(',');
        const sRes = await db.prepare(
          `SELECT person_id, entry_type, entry_id FROM person_sources WHERE person_id IN (${ph}) AND status = 'approved'`
        ).bind(...pids).all();
        const sMap = new Map();
        const birthIdByPid = new Map();
        for (const sr of (sRes.results || [])) {
          const pid = Number(sr.person_id);
          if (!sMap.has(pid)) sMap.set(pid, []);
          sMap.get(pid).push(sr.entry_type);
          if (sr.entry_type === 'birth' && !birthIdByPid.has(pid)) birthIdByPid.set(pid, String(sr.entry_id));
        }
        const bIds = [...new Set([...birthIdByPid.values()])];
        const bMap = new Map();
        if (bIds.length) {
          const bPh = bIds.map(() => '?').join(',');
          const bRows = await db.prepare(`SELECT id, father_name, mother_name, mother_maiden FROM births WHERE id IN (${bPh})`).bind(...bIds).all();
          for (const br of (bRows.results || [])) bMap.set(String(br.id), br);
        }
        return rows.map(it => {
          const list = sMap.get(Number(it.id)) || [];
          const br = bMap.get(birthIdByPid.get(Number(it.id)) || '') || null;
          return {
            ...it,
            source_count: list.length,
            source_types: [...new Set(list)],
            father_name: br?.father_name || '',
            mother_name: br?.mother_name || '',
            mother_maiden: br?.mother_maiden || ''
          };
        });
      };

      const hasCriteria = !!(q || rawSurnames.length || rawNames.length || rawVillages.length || !Number.isNaN(yFrom) || !Number.isNaN(yTo));
      if (!hasCriteria) {
        await ensurePersonsSchema(db);
        const [pCnt, pRes, b, m, d, g] = await Promise.all([
          db.prepare("SELECT COUNT(*) AS c FROM persons WHERE status = 'active' AND merged_into_id IS NULL").first(),
          db.prepare("SELECT id, name, surname, maiden_surname, patronymic, gender, village, house, birth_date, death_date, birth_year, death_year, is_birth_approx FROM persons WHERE status = 'active' AND merged_into_id IS NULL ORDER BY id ASC LIMIT 24").all(),
          db.prepare('SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, marriage_ids, death_ids, grave_ids FROM births LIMIT 12').all(),
          db.prepare('SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, bride_name, bride_surname, bride_age, groom_village, bride_village, book FROM marriages LIMIT 8').all(),
          db.prepare('SELECT id, name, surname, death_date, year, village, age, birth_ids FROM deaths LIMIT 8').all(),
          db.prepare('SELECT row_id, id, surname, name, patronymic, birth_date, death_date, cemetery, photo_file, birth_ids FROM graves LIMIT 8').all()
        ]);
        const people = await enrichPeopleRows(pRes.results || []);
        return jsonResp({
          people,
          births: b.results || [], marriages: m.results || [], deaths: d.results || [], graves: g.results || [],
          counts: { people: Number(pCnt?.c || people.length), births: (b.results || []).length, marriages: (m.results || []).length, deaths: (d.results || []).length, graves: (g.results || []).length },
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

      // --- 0) CANONICAL PERSONS (з пагінацією, сортуванням, статтю та фільтром 2+ подій) ---
      await ensurePersonsSchema(db);
      const pPage = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const pPageSize = Math.min(100, Math.max(10, parseInt(url.searchParams.get('pageSize') || '50', 10) || 50));
      const pOffset = (pPage - 1) * pPageSize;
      const pGender = (url.searchParams.get('gender') || '').trim().toUpperCase();
      const pMultiOnly = url.searchParams.get('multiOnly') === '1';
      const pSort = (url.searchParams.get('sort') || 'name').trim();
      const pOrderMap = {
        name: 'surname COLLATE NOCASE ASC, name COLLATE NOCASE ASC, COALESCE(birth_year, 9999) ASC, id ASC',
        year_asc: 'COALESCE(birth_year, 9999) ASC, surname COLLATE NOCASE ASC, name COLLATE NOCASE ASC, id ASC',
        year_desc: 'COALESCE(birth_year, 0) DESC, surname COLLATE NOCASE ASC, name COLLATE NOCASE ASC, id ASC',
        events_desc: "(SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = persons.id AND ps.status = 'approved') DESC, surname COLLATE NOCASE ASC, name COLLATE NOCASE ASC, COALESCE(birth_year, 9999) ASC"
      };
      const pOrderSql = pOrderMap[pSort] || pOrderMap.name;

      const pConds = ["status = 'active'", "merged_into_id IS NULL"];
      const pBinds = [];
      if (quickId) {
        pConds.push('(id = ? OR house = ?)'); pBinds.push(Number(quickId), quickId);
      } else if (singleQuickSurs) {
        const parts = [
          buildInClause('surname', singleQuickSurs, pBinds),
          buildInClause('maiden_surname', singleQuickSurs, pBinds),
          buildInClause('name', singleQuickNames, pBinds)
        ].filter(Boolean);
        if (parts.length) pConds.push(`(${parts.join(' OR ')})`);
      } else if (quickPair || surExp.values.length || nameExp.values.length) {
        const s1 = buildPersonMatchSql('surname', 'name', surExp.values, nameExp.values, pBinds, quickPair);
        const s2 = buildPersonMatchSql('maiden_surname', 'name', surExp.values, nameExp.values, pBinds, quickPair);
        const parts = [s1, s2].filter(Boolean);
        if (parts.length) pConds.push(`(${parts.join(' OR ')})`);
      }
      if (rawVillages.length) pConds.push(buildInClause('village', rawVillages, pBinds));
      if (pGender === 'M' || pGender === 'F') { pConds.push('gender = ?'); pBinds.push(pGender); }
      if (!Number.isNaN(yFrom)) { pConds.push('(birth_year >= ? OR (birth_year IS NULL AND death_year >= ?))'); pBinds.push(yFrom, yFrom); }
      if (!Number.isNaN(yTo)) { pConds.push('(birth_year <= ? OR (birth_year IS NULL AND death_year <= ?))'); pBinds.push(yTo, yTo); }
      if (pMultiOnly) {
        pConds.push("(SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = persons.id AND ps.status = 'approved') >= 2");
      }
      const pWhere = `WHERE ${pConds.join(' AND ')}`;

      const [pCnt, pRes, bCnt, bRes, mRes, dRes, gRes] = await Promise.all([
        db.prepare(`SELECT COUNT(*) AS c FROM persons ${pWhere}`).bind(...pBinds).first(),
        db.prepare(`SELECT id, name, surname, maiden_surname, patronymic, gender, village, house, birth_date, death_date, birth_year, death_year, is_birth_approx FROM persons ${pWhere} ORDER BY ${pOrderSql} LIMIT ? OFFSET ?`).bind(...pBinds, pPageSize, pOffset).all(),
        db.prepare(`SELECT COUNT(*) AS c FROM births ${bWhere}`).bind(...bBinds).first(),
        db.prepare(`SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden, marriage_ids, death_ids, grave_ids FROM births ${bWhere} ORDER BY year ASC LIMIT 50`).bind(...bBinds).all(),
        db.prepare(`SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, bride_name, bride_surname, bride_age, groom_village, bride_village, book FROM marriages ${mWhere} ORDER BY year ASC LIMIT 120`).bind(...mBinds).all(),
        db.prepare(`SELECT id, name, surname, death_date, year, village, age, birth_ids FROM deaths ${dWhere} ORDER BY year ASC LIMIT 150`).bind(...dBinds).all(),
        db.prepare(`SELECT row_id, id, surname, name, patronymic, birth_date, death_date, cemetery, photo_file, birth_ids FROM graves ${gWhere} ORDER BY row_id ASC LIMIT 150`).bind(...gBinds).all()
      ]);
      const peopleItems = await enrichPeopleRows(pRes.results || []);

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

      const _searchPayload = {
        people: peopleItems,
        page: pPage,
        pageSize: pPageSize,
        births: bRes.results || [],
        marriages: mItems.slice(0, 40),
        deaths: dItems.slice(0, 40),
        graves: gItems.slice(0, 40),
        counts: {
          people: pCnt ? Number(pCnt.c) : peopleItems.length,
          births: bCnt ? bCnt.c : (bRes.results || []).length,
          marriages: mItems.length,
          deaths: dItems.length,
          graves: gItems.length
        },
        expanded: {
          surnames: surExp.matched.slice(0, 15),
          names: nameExp.matched.slice(0, 15)
        }
      };
      if (!_sNoCache) return await edgeCachePut(_sCacheKey, _searchPayload, 60, context);
      return jsonResp(_searchPayload);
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

    // 4b. GET /api/people — пошук і каталог канонічних осіб (persons + агреговані person_sources)
    if (path === 'people' && request.method === 'GET') {
      await ensurePersonsSchema(db);
      const { vocab, filters } = await getVocabAndFilters(db);
      const q = (url.searchParams.get('q') || '').trim();
      const mode = ['exact', 'variants', 'fuzzy'].includes(url.searchParams.get('mode'))
        ? url.searchParams.get('mode') : 'variants';
      const surnamesRaw = splitCsv(url.searchParams.get('surnames'));
      const namesRaw = splitCsv(url.searchParams.get('names'));
      const villagesRaw = splitCsv(url.searchParams.get('villages') || url.searchParams.get('village'));
      const gender = (url.searchParams.get('gender') || '').trim().toUpperCase();
      const multiOnly = url.searchParams.get('multiOnly') === '1';
      const yearExact = parseInt(url.searchParams.get('yearExact') || '', 10);
      const yearTol = Math.max(0, Math.min(50, parseInt(url.searchParams.get('yearTol') || '5', 10) || 0));
      let yFrom = parseInt(url.searchParams.get('yFrom') || '', 10);
      let yTo = parseInt(url.searchParams.get('yTo') || '', 10);
      if (!Number.isNaN(yearExact)) {
        yFrom = yearExact - yearTol;
        yTo = yearExact + yearTol;
      }
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const pageSize = Math.min(100, Math.max(10, parseInt(url.searchParams.get('pageSize') || '50', 10) || 50));
      const offset = (page - 1) * pageSize;

      const conds = ["p.status = 'active'", "p.merged_into_id IS NULL"];
      const binds = [];
      const expandedNote = { surnames: [], names: [] };

      if (surnamesRaw.length) {
        const exp = expandTerms(surnamesRaw, 'surname', mode, vocab, 16);
        expandedNote.surnames = exp.matched;
        const c1 = buildInClause('p.surname', exp.values, binds);
        const c2 = buildInClause('p.maiden_surname', exp.values, binds);
        conds.push(`(${c1} OR ${c2})`);
      }
      if (namesRaw.length) {
        const exp = expandTerms(namesRaw, 'name', mode, vocab, 16);
        expandedNote.names = exp.matched;
        conds.push(buildInClause('p.name', exp.values, binds));
      }
      if (villagesRaw.length) {
        const vPh = villagesRaw.map(() => '?').join(',');
        conds.push(`p.village IN (${vPh})`);
        binds.push(...villagesRaw);
      }
      if (gender === 'M' || gender === 'F') {
        conds.push('p.gender = ?');
        binds.push(gender);
      }
      if (!Number.isNaN(yFrom)) { conds.push('p.birth_year >= ?'); binds.push(yFrom); }
      if (!Number.isNaN(yTo)) { conds.push('p.birth_year <= ?'); binds.push(yTo); }
      if (multiOnly) {
        conds.push(`(SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = p.id AND ps.status = 'approved') >= 2`);
      }
      if (q) {
        const cleanId = q.replace(/^#/, '');
        if (/^\d+$/.test(cleanId)) {
          conds.push('(p.id = ? OR p.house = ?)');
          binds.push(Number(cleanId), cleanId);
        } else {
          const like = `%${q}%`;
          conds.push('(p.surname LIKE ? OR p.name LIKE ? OR p.maiden_surname LIKE ? OR p.patronymic LIKE ? OR p.village LIKE ? OR p.bio_note LIKE ?)');
          binds.push(like, like, like, like, like, like);
        }
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const countRow = await db.prepare(`SELECT COUNT(*) AS cnt FROM persons p ${whereSql}`).bind(...binds).first();
      const total = Number(countRow?.cnt || 0);

      const listRes = await db.prepare(`
        SELECT p.id, p.name, p.surname, p.maiden_surname, p.patronymic, p.gender,
               p.village, p.house, p.birth_date, p.death_date, p.birth_year, p.death_year, p.is_birth_approx
        FROM persons p
        ${whereSql}
        ORDER BY p.surname COLLATE NOCASE ASC, p.name COLLATE NOCASE ASC, COALESCE(p.birth_year, 9999) ASC, p.id ASC
        LIMIT ? OFFSET ?
      `).bind(...binds, pageSize, offset).all();

      const items = listRes.results || [];
      if (items.length) {
        const pids = items.map(x => x.id);
        const ph = pids.map(() => '?').join(',');
        const sRes = await db.prepare(
          `SELECT person_id, entry_type FROM person_sources WHERE person_id IN (${ph}) AND status = 'approved'`
        ).bind(...pids).all();
        const sMap = new Map();
        for (const sr of (sRes.results || [])) {
          const pid = Number(sr.person_id);
          if (!sMap.has(pid)) sMap.set(pid, []);
          sMap.get(pid).push(sr.entry_type);
        }
        for (const it of items) {
          const list = sMap.get(Number(it.id)) || [];
          it.source_count = list.length;
          it.source_types = [...new Set(list)];
        }
      }

      return jsonResp({
        total,
        page,
        pageSize,
        items,
        villages: filters.births || [],
        expanded: {
          surnames: [...new Set(expandedNote.surnames)].slice(0, 15),
          names: [...new Set(expandedNote.names)].slice(0, 15)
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


    // 6. GET /api/event?type=birth|marriage|death|grave&id=...
    // Повна картка події з усіма полями відповідної таблиці, прив'язаними канонічними особами, зв'язками та сусідніми записами
    if (path === 'event' && request.method === 'GET') {
      const evType = (url.searchParams.get('type') || 'birth').toLowerCase().trim();
      const evId = (url.searchParams.get('id') || '').trim();
      if (!evId || !['birth', 'marriage', 'death', 'grave'].includes(evType)) {
        return jsonResp({ error: 'Некоректний тип або ID події' }, 400);
      }
      const tableMap = { birth: 'births', marriage: 'marriages', death: 'deaths', grave: 'graves' };
      const tbl = tableMap[evType];
      const row = evType === 'grave'
        ? await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(evId, evId).first()
        : await db.prepare(`SELECT * FROM ${tbl} WHERE id = ?`).bind(evId).first();
      if (!row) return jsonResp({ error: 'Запис події не знайдено' }, 404);

      let extra = {};
      if (row.extra_json) {
        try { extra = JSON.parse(row.extra_json) || {}; } catch (_) {}
      }
      const record = { ...row };
      delete record.search_text;
      delete record.extra_json;

      const fetchList = async (tName, ids) => {
        const cleanIds = [...new Set((ids || []).map(x => String(x || '').trim()).filter(Boolean))].slice(0, 20);
        if (!cleanIds.length) return [];
        const ph = cleanIds.map(() => '?').join(',');
        const res = await db.prepare(`SELECT * FROM ${tName} WHERE id IN (${ph})`).bind(...cleanIds).all();
        return (res.results || []).map(r => { const c = { ...r }; delete c.search_text; delete c.extra_json; return c; });
      };

      const links = {};
      if (evType === 'birth') {
        const [marriages, deaths, graves] = await Promise.all([
          fetchList('marriages', splitIds(row.marriage_ids)),
          fetchList('deaths', splitIds(row.death_ids)),
          fetchList('graves', splitIds(row.grave_ids)),
        ]);
        links.marriages = marriages;
        links.deaths = deaths;
        links.graves = graves;
      } else if (evType === 'marriage') {
        const [gBirths, bBirths, gDeaths, bDeaths, gGraves, bGraves] = await Promise.all([
          fetchList('births', splitIds(row.groom_birth_id)),
          fetchList('births', splitIds(row.bride_birth_id)),
          fetchList('deaths', splitIds(row.groom_death_id)),
          fetchList('deaths', splitIds(row.bride_death_id)),
          fetchList('graves', splitIds(row.groom_grave_id)),
          fetchList('graves', splitIds(row.bride_grave_id)),
        ]);
        links.groomBirth = gBirths[0] || null;
        links.brideBirth = bBirths[0] || null;
        links.groomDeaths = gDeaths;
        links.brideDeaths = bDeaths;
        links.groomGraves = gGraves;
        links.brideGraves = bGraves;
      } else if (evType === 'death') {
        const [births, marriages, graves] = await Promise.all([
          fetchList('births', splitIds(row.birth_ids)),
          fetchList('marriages', splitIds(row.marriage_ids)),
          fetchList('graves', splitIds(row.grave_ids)),
        ]);
        links.births = births;
        links.marriages = marriages;
        links.graves = graves;
      } else if (evType === 'grave') {
        const [births, marriages, deaths] = await Promise.all([
          fetchList('births', splitIds(row.birth_ids)),
          fetchList('marriages', splitIds(row.marriage_ids)),
          fetchList('deaths', splitIds(row.death_ids)),
        ]);
        links.births = births;
        links.marriages = marriages;
        links.deaths = deaths;
      }

      // Прив'язані канонічні особи (persons + person_sources)
      let linkedPersons = [];
      try {
        await ensurePersonsSchema(db);
        const candIds = [...new Set([evId, String(row.id || ''), row.row_id ? String(row.row_id) : ''].filter(Boolean))];
        if (candIds.length) {
          const ph = candIds.map(() => '?').join(',');
          const psRes = await db.prepare(
            `SELECT person_id, entry_role, is_primary FROM person_sources WHERE entry_type = ? AND entry_id IN (${ph}) AND status = 'approved'`
          ).bind(evType, ...candIds).all();
          const roleOrder = { subject: 0, groom: 1, bride: 2 };
          const seenActive = new Set();
          const resolvedList = [];
          for (const ps of (psRes.results || [])) {
            const activePid = await resolveActivePersonId(db, ps.person_id);
            if (!activePid) continue;
            const key = `${activePid}:${ps.entry_role || 'subject'}`;
            if (seenActive.has(key)) continue;
            seenActive.add(key);
            resolvedList.push({ pid: activePid, role: ps.entry_role || 'subject', is_primary: Number(ps.is_primary || 0) });
          }
          if (resolvedList.length) {
            const pids = [...new Set(resolvedList.map(x => x.pid))];
            const pPh = pids.map(() => '?').join(',');
            const [pRowsRes, allSrcRes] = await Promise.all([
              db.prepare(`SELECT id, name, surname, maiden_surname, patronymic, gender, village, house, birth_date, death_date, birth_year, death_year, is_birth_approx FROM persons WHERE id IN (${pPh})`).bind(...pids).all(),
              db.prepare(`SELECT person_id, entry_type FROM person_sources WHERE person_id IN (${pPh}) AND status = 'approved'`).bind(...pids).all(),
            ]);
            const pMap = new Map((pRowsRes.results || []).map(p => [Number(p.id), p]));
            const sMap = new Map();
            for (const sr of (allSrcRes.results || [])) {
              const pid = Number(sr.person_id);
              if (!sMap.has(pid)) sMap.set(pid, []);
              sMap.get(pid).push(sr.entry_type);
            }
            linkedPersons = resolvedList
              .map(item => {
                const p = pMap.get(Number(item.pid));
                if (!p) return null;
                const srcList = sMap.get(Number(item.pid)) || [];
                return {
                  id: p.id,
                  role: item.role,
                  name: p.name || '',
                  surname: p.surname || '',
                  maiden_surname: p.maiden_surname || '',
                  patronymic: p.patronymic || '',
                  gender: p.gender || 'U',
                  village: p.village || '',
                  house: p.house || '',
                  birth_date: p.birth_date || '',
                  death_date: p.death_date || '',
                  birth_year: p.birth_year || null,
                  death_year: p.death_year || null,
                  is_birth_approx: Number(p.is_birth_approx || 0),
                  source_count: srcList.length,
                  source_types: [...new Set(srcList)],
                };
              })
              .filter(Boolean)
              .sort((a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9));
          }
        }
      } catch (_) {}

      let samePage = [];
      if (evType !== 'grave' && row.book && row.page) {
        const spCols = evType === 'marriage'
          ? 'id, marriage_date AS ev_date, groom_name, groom_surname, bride_name, bride_surname, groom_village AS village'
          : (evType === 'birth'
              ? 'id, birth_date AS ev_date, name, surname, village, house'
              : 'id, death_date AS ev_date, name, surname, village, age');
        const spRes = await db.prepare(`SELECT ${spCols} FROM ${tbl} WHERE book = ? AND page = ? AND id != ? LIMIT 12`)
          .bind(row.book, row.page, evId).all();
        samePage = spRes.results || [];
      }

      return jsonResp({ type: evType, record, extra, links, linkedPersons, samePage });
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

      let canonicalPersonBundle = null;
      if (entryType === 'person') {
        canonicalPersonBundle = await loadCanonicalPersonBundle(db, entryId);
        if (!canonicalPersonBundle) return jsonResp({ error: 'Особу не знайдено' }, 404);
        for (const src of (canonicalPersonBundle.sources || [])) {
          if (src.entry_type === 'birth' && !birth) {
            birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(src.entry_id)).first();
            collectFromBirth(birth);
          } else if (src.entry_type === 'marriage') {
            mIdSet.add(String(src.entry_id));
            if (!primaryMarriage) {
              primaryMarriage = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(String(src.entry_id)).first();
              if (!role && (src.entry_role === 'groom' || src.entry_role === 'bride')) role = src.entry_role;
            }
          } else if (src.entry_type === 'death') {
            dIdSet.add(String(src.entry_id));
          } else if (src.entry_type === 'grave') {
            gIdSet.add(String(src.entry_id));
          }
        }
      } else if (entryType === 'birth') {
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

      // Узагальнена шапка особи
      const d0 = deaths[0] || null;
      const g0 = graves[0] || null;
      const m0 = primaryMarriage || marriages[0] || null;
      const isBride = (entryType === 'marriage' || entryType === 'person') && role === 'bride';
      const display = {
        name: birth?.name || (isBride ? m0?.bride_name : m0?.groom_name) || d0?.name || g0?.name || '—',
        surname: birth?.surname || (isBride ? m0?.bride_surname : m0?.groom_surname) || d0?.surname || g0?.surname || '',
        patronymic: g0?.patronymic || '',
        village: birth?.village || (isBride ? m0?.bride_village : m0?.groom_village) || d0?.village || g0?.cemetery || '',
        house: birth?.house || (isBride ? m0?.bride_house : m0?.groom_house) || d0?.house || '',
        birthDate: birth?.birth_date || (birth?.year ? String(birth.year) : '') || g0?.birth_date || '',
        deathDate: d0?.death_date || (d0?.year ? String(d0.year) : '') || g0?.death_date || ''
      };

      if (!canonicalPersonBundle) {
        const linkedPid = await resolveCanonicalPersonId(db, entryType, entryId, role).catch(() => null);
        if (linkedPid) canonicalPersonBundle = await loadCanonicalPersonBundle(db, linkedPid).catch(() => null);
      }

      // Автопошук дітей за шлюбами (із перевіркою mother_name) + схвалені діти з person_relations (для обох батьків!)
      const childMap = new Map();
      const marriagesForKids = marriages.slice(0, 3);
      for (const refM of marriagesForKids) {
        const fName = (refM.groom_name || '').trim();
        const fSur = (refM.groom_surname || '').trim();
        const mName = (refM.bride_name || '').trim();
        const mMaiden = (refM.bride_surname || '').trim();
        if (!fName || !mMaiden) continue;
        const chRes = fSur
          ? await db.prepare(`
              SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url, mother_name
              FROM births
              WHERE surname = ? AND father_name = ? AND mother_maiden = ?
              ORDER BY year ASC LIMIT 35
            `).bind(fSur, fName, mMaiden).all()
          : await db.prepare(`
              SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url, mother_name
              FROM births
              WHERE father_name = ? AND mother_maiden = ?
              ORDER BY year ASC LIMIT 35
            `).bind(fName, mMaiden).all();
        for (const ch of (chRes.results || [])) {
          if (mName && ch.mother_name && !namesMatch(ch.mother_name, mName)) continue;
          const k = String(ch.id);
          if (!childMap.has(k)) childMap.set(k, ch);
        }
      }

      // Підтягуємо підтверджених дітей (status = 'approved') із person_relations — як напряму, так і для другого з батьків!
      try {
        await ensureRelationsTable(db);
        const selfKeys = new Set();
        if (birth?.id) selfKeys.add(`birth:${String(birth.id)}`);
        if (canonicalPersonBundle?.person?.id) selfKeys.add(`person:${String(canonicalPersonBundle.person.id)}`);
        if (entryType && entryId) selfKeys.add(`${entryType}:${String(entryId)}`);
        marriages.forEach(m => { if (m?.id) selfKeys.add(`marriage:${String(m.id)}`); });
        deaths.forEach(d => { if (d?.id) selfKeys.add(`death:${String(d.id)}`); });

        const selfIds = Array.from(new Set(Array.from(selfKeys).map(k => k.split(':')[1]).filter(Boolean)));
        let approvedParentRels = [];
        if (selfIds.length) {
          const sPh = selfIds.map(() => '?').join(',');
          const relRes = await db.prepare(`
            SELECT from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type, relation_status
            FROM person_relations
            WHERE status = 'approved' AND relation_type IN ('father_of', 'mother_of')
              AND to_entry_type IN ('birth', 'person')
              AND from_entry_id IN (${sPh})
          `).bind(...selfIds).all();
          approvedParentRels = relRes.results || [];
        }
        const directKidIds = new Set();
        const directRelMap = new Map();
        const directPersonKidIds = new Set();
        const directPersonRelMap = new Map();
        for (const rel of approvedParentRels) {
          const fk = `${rel.from_entry_type}:${String(rel.from_entry_id)}`;
          const tid = String(rel.to_entry_id || '').trim();
          if (!tid || !selfKeys.has(fk)) continue;
          if (rel.to_entry_type === 'person') {
            directPersonKidIds.add(tid);
            if (!directPersonRelMap.has(tid)) directPersonRelMap.set(tid, rel);
          } else {
            directKidIds.add(tid);
            if (!directRelMap.has(tid)) directRelMap.set(tid, rel);
          }
        }
        if (true) {

          if (directPersonKidIds.size) {
            await ensurePersonsSchema(db);
            const pArr = Array.from(directPersonKidIds).slice(0, 40);
            const pPh = pArr.map(() => '?').join(',');
            const pKids = await db.prepare(`
              SELECT id, name, surname, birth_date, birth_year AS year, village, house
              FROM persons WHERE id IN (${pPh}) AND merged_into_id IS NULL
            `).bind(...pArr).all();
            for (const ch of (pKids.results || [])) {
              const k = `person:${ch.id}`;
              if (!childMap.has(k)) {
                childMap.set(k, {
                  id: String(ch.id),
                  entryType: 'person',
                  personId: Number(ch.id),
                  name: ch.name || '',
                  surname: ch.surname || '',
                  birth_date: ch.birth_date || (ch.year ? String(ch.year) : ''),
                  year: ch.year || null,
                  village: ch.village || '',
                  house: ch.house || '',
                  confirmedRelation: true,
                  relationStatus: directPersonRelMap.get(String(ch.id))?.relation_status || 'biological'
                });
              }
            }
          }

          const pName = canonicalPersonBundle?.person?.name || display.name || '';
          const pSur = canonicalPersonBundle?.person?.surname || display.surname || '';
          const pBirthYr = birth?.year || canonicalPersonBundle?.person?.birth_year || null;

          // 1) Прямі підтверджені діти цього з батьків
          if (directKidIds.size) {
            const arr = Array.from(directKidIds).slice(0, 40);
            const ph = arr.map(() => '?').join(',');
            const dKids = await db.prepare(`
              SELECT id, name, surname, birth_date, year, village, house, book, page, scan_url, father_name, mother_name, mother_maiden
              FROM births WHERE id IN (${ph})
            `).bind(...arr).all();
            for (const ch of (dKids.results || [])) {
              const k = String(ch.id);
              const ex = childMap.get(k) || ch;
              ex.confirmedRelation = true;
              ex.relationStatus = directRelMap.get(k)?.relation_status || 'biological';
              childMap.set(k, ex);
            }
          }

          // 2) Симетрія для другого з батьків (індексований JOIN у базі — БЕЗ повного скану і БЕЗ обрізання на 80!)
          if (pName && pSur) {
            const oKids = await db.prepare(`
              SELECT pr.relation_type, pr.relation_status,
                     b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house, b.book, b.page, b.scan_url,
                     b.father_name, b.mother_name, b.mother_maiden, b.ff_name, b.fm_name, b.fm_maiden, b.mf_name, b.mm_name, b.mm_maiden
              FROM person_relations pr
              JOIN births b ON b.id = pr.to_entry_id
              WHERE pr.status = 'approved' AND pr.to_entry_type = 'birth'
                AND (
                  (pr.relation_type = 'mother_of' AND b.surname = ?)
                  OR (pr.relation_type = 'father_of' AND b.mother_maiden = ?)
                )
            `).bind(pSur, pSur).all();
            if ((oKids.results || []).length) {
              for (const ch of (oKids.results || [])) {
                const k = String(ch.id);
                if (directKidIds.has(k)) continue;
                const rel = { relation_type: ch.relation_type, relation_status: ch.relation_status };
                let matchesCoParent = false;
                if (rel.relation_type === 'mother_of') {
                  // Підтверджено матір -> перевіряємо, чи поточна особа є батьком цієї дитини
                  const fOk = ch.father_name && ch.surname && namesMatch(ch.father_name, pName) && surnamesMatch(ch.surname, pSur);
                  const ageOk = (!pBirthYr || !ch.year) || (ch.year - pBirthYr >= 14 && ch.year - pBirthYr <= 65);
                  const gpOk = !(birth?.father_name && ch.ff_name && !namesMatch(ch.ff_name, birth.father_name));
                  if (fOk && ageOk && gpOk) matchesCoParent = true;
                } else if (rel.relation_type === 'father_of') {
                  // Підтверджено батька -> перевіряємо, чи поточна особа є матір'ю цієї дитини
                  const mOk = ch.mother_name && ch.mother_maiden && namesMatch(ch.mother_name, pName) && surnamesMatch(ch.mother_maiden, pSur);
                  const ageOk = (!pBirthYr || !ch.year) || (ch.year - pBirthYr >= 14 && ch.year - pBirthYr <= 55);
                  const gpOk = !(birth?.father_name && ch.mf_name && !namesMatch(ch.mf_name, birth.father_name));
                  if (mOk && ageOk && gpOk) matchesCoParent = true;
                }
                if (matchesCoParent) {
                  const ex = childMap.get(k) || ch;
                  ex.confirmedRelation = true;
                  ex.relationStatus = rel.relation_status || 'biological';
                  childMap.set(k, ex);
                }
              }
            }
          }
        }
      } catch (_) {}

      let children = Array.from(childMap.values()).sort((a, b) => (a.year || 9999) - (b.year || 9999));

      // Фільтруємо відв'язаних модератором дітей (person_source_blocks.entry_type = 'child_birth')
      if (children.length && canonicalPersonBundle?.person?.id) {
        try {
          const blkCh = await db.prepare(`SELECT entry_id FROM person_source_blocks WHERE person_id = ? AND entry_type = 'child_birth'`).bind(canonicalPersonBundle.person.id).all();
          const blkSet = new Set((blkCh.results || []).map(r => String(r.entry_id)));
          if (blkSet.size) children = children.filter(c => !blkSet.has(String(c.id)));
        } catch (_) {}
      }

      // Підтягуємо канонічні personId для дітей, щоб кнопка у Хронології відкривала картку особи
      if (children.length) {
        try {
          await ensurePersonsSchema(db);
          const cIds = children.map(c => String(c.id));
          const ph = cIds.map(() => '?').join(',');
          const psRes = await db.prepare(`
            SELECT ps.entry_id, COALESCE(p.merged_into_id, ps.person_id) AS person_id
            FROM person_sources ps
            LEFT JOIN persons p ON p.id = ps.person_id
            WHERE ps.entry_type = 'birth' AND ps.entry_id IN (${ph}) AND ps.status = 'approved'
          `).bind(...cIds).all();
          const pidByBirth = new Map((psRes.results || []).map(r => [String(r.entry_id), String(r.person_id)]));
          children.forEach(c => { c.personId = pidByBirth.get(String(c.id)) || null; });
        } catch (_) {}
      }
      const cp = canonicalPersonBundle?.person || null;
      const finalDisplay = cp ? {
        name: cp.name || display.name,
        surname: cp.surname || display.surname,
        patronymic: cp.patronymic || display.patronymic,
        village: cp.village || display.village,
        house: cp.house || display.house,
        birthDate: cp.birth_date || (cp.birth_year ? String(cp.birth_year) : '') || display.birthDate,
        deathDate: cp.death_date || (cp.death_year ? String(cp.death_year) : '') || display.deathDate
      } : display;
      return jsonResp({
        entryType, entryId, role: entryType === 'marriage' ? role : null,
        primaryMarriage, display: finalDisplay, birth, marriages, deaths, graves, siblings, children,
        canonicalPerson: cp ? {
          id: cp.id,
          origin: cp.origin,
          status: cp.status,
          bioNote: cp.bio_note || '',
          sourcesCount: (canonicalPersonBundle?.sources || []).length,
          eventsCount: (canonicalPersonBundle?.events || []).length,
          person: cp,
          sources: canonicalPersonBundle?.sources || [],
          events: canonicalPersonBundle?.events || []
        } : null
      });
    }


    // 6b. GET /api/tree?type=birth|marriage|death|grave&id=...&role=groom|bride
    // Інтерактивне родинне дерево: до 3 поколінь вверх (предки) і до 3 поколінь вниз (нащадки)

    async function loadApprovedRelationsForEntry(db, entryType, entryId) {
      const et = String(entryType || 'birth').trim();
      const eid = String(entryId || '').trim();
      if (!eid) return [];
      try {
        await ensureRelationsTable(db);
        const r = await db.prepare(`
          SELECT * FROM person_relations
          WHERE status = 'approved'
            AND ((from_entry_type = ? AND from_entry_id = ?) OR (to_entry_type = ? AND to_entry_id = ?))
          ORDER BY confirm_count DESC, id ASC
        `).bind(et, eid, et, eid).all();
        return r.results || [];
      } catch (_) {
        return [];
      }
    }

    async function loadApprovedRelationsForBirth(db, birthId) {
      return loadApprovedRelationsForEntry(db, 'birth', birthId);
    }

    async function buildConfirmedAncestorNode(db, vocab, birthId, label, relationStatus, level, maxLevel, visited) {
      const bid = String(birthId || '').trim();
      if (!bid || visited.has(bid)) return null;
      const row = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bid).first();
      if (!row) return null;
      const nextVisited = new Set(visited);
      nextVisited.add(bid);

      let father = null, mother = null;
      if (level < maxLevel) {
        const rels = await loadApprovedRelationsForBirth(db, bid);
        const confF = rels.find(r => r.to_entry_type === 'birth' && String(r.to_entry_id) === bid && r.relation_type === 'father_of');
        const confM = rels.find(r => r.to_entry_type === 'birth' && String(r.to_entry_id) === bid && r.relation_type === 'mother_of');
        const fLabel = level === 1 ? 'Дід' : 'Прадід';
        const mLabel = level === 1 ? 'Баба' : 'Прабаба';
        const [fNode, mNode] = await Promise.all([
          confF
            ? buildConfirmedAncestorNode(db, vocab, confF.from_entry_id, fLabel, confF.relation_status, level + 1, maxLevel, nextVisited)
            : (row.father_name ? buildAncestorBranch(db, vocab, {
                label: fLabel, name: row.father_name, surname: row.surname,
                fatherName: row.ff_name || '', motherName: row.fm_name || '', motherMaiden: row.fm_maiden || '',
                childYear: row.year || null, village: row.village || '', isMother: false
              }, level + 1, maxLevel) : Promise.resolve(null)),
          confM
            ? buildConfirmedAncestorNode(db, vocab, confM.from_entry_id, mLabel, confM.relation_status, level + 1, maxLevel, nextVisited)
            : ((row.mother_name || row.mother_maiden) ? buildAncestorBranch(db, vocab, {
                label: mLabel, name: row.mother_name, surname: row.mother_maiden,
                fatherName: row.mf_name || '', motherName: row.mm_name || '', motherMaiden: row.mm_maiden || '',
                childYear: row.year || null, village: row.village || '', isMother: true
              }, level + 1, maxLevel) : Promise.resolve(null))
        ]);
        father = fNode;
        mother = mNode;
      }

      return {
        label,
        birthId: bid,
        name: row.name || '',
        surname: row.surname || '',
        birthDate: row.birth_date || (row.year ? String(row.year) : ''),
        year: row.year || null,
        village: row.village || '',
        candidatesCount: 0,
        confirmedRelation: true,
        edgeProvenance: {
          level: 'verified',
          code: '✓',
          label: 'Підтверджено вручну',
          detail: 'Зв’язок підтверджено дослідником та схвалено модератором.'
        },
        relationStatus: relationStatus || 'biological',
        inferredSource: 'confirmed',
        inferredSourceLabel: relationStatus === 'adoptive' ? 'прийомні' : (relationStatus === 'out_of_wedlock' ? 'поза шлюбом' : 'підтверджено'),
        father,
        mother
      };
    }

    if (path === 'tree') {
      const { vocab } = await getVocabAndFilters(db);
      const entryType = (url.searchParams.get('type') || 'birth').toLowerCase();
      const entryId = (url.searchParams.get('id') || '').trim();
      let role = (url.searchParams.get('role') || '').toLowerCase();
      if (!entryId) return jsonResp({ error: 'Не вказано ID запису' }, 400);

      let birth = null;
      let primaryMarriage = null;
      const mIdSet = new Set();
      let death0 = null;
      let grave0 = null;

      let canonicalPerson = null;
      let canonicalBundle = null;
      if (entryType === 'person') {
        const bundle = await loadCanonicalPersonBundle(db, entryId);
        if (!bundle) return jsonResp({ error: 'Особу не знайдено' }, 404);
        canonicalBundle = bundle;
        canonicalPerson = bundle.person;
        for (const src of (bundle.sources || [])) {
          if (src.entry_type === 'birth' && !birth) {
            birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(src.entry_id)).first();
            if (birth) splitIds(birth.marriage_ids).forEach(x => mIdSet.add(x));
          } else if (src.entry_type === 'marriage') {
            mIdSet.add(String(src.entry_id));
            if (!primaryMarriage) {
              primaryMarriage = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(String(src.entry_id)).first();
              if (!role && (src.entry_role === 'groom' || src.entry_role === 'bride')) role = src.entry_role;
            }
          } else if (src.entry_type === 'death' && !death0) {
            death0 = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(String(src.entry_id)).first();
            if (death0) splitIds(death0.marriage_ids).forEach(x => mIdSet.add(x));
          } else if (src.entry_type === 'grave' && !grave0) {
            grave0 = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(String(src.entry_id), String(src.entry_id)).first();
          }
        }
      } else if (entryType === 'birth') {
        birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(entryId).first();
        if (!birth) return jsonResp({ error: 'Запис не знайдено' }, 404);
        splitIds(birth.marriage_ids).forEach(x => mIdSet.add(x));
      } else if (entryType === 'marriage') {
        primaryMarriage = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(entryId).first();
        if (!primaryMarriage) return jsonResp({ error: 'Шлюб не знайдено' }, 404);
        if (role !== 'groom' && role !== 'bride') {
          role = primaryMarriage.groom_birth_id ? 'groom' : (primaryMarriage.bride_birth_id ? 'bride' : 'groom');
        }
        mIdSet.add(String(primaryMarriage.id));
        const spBirthId = role === 'bride' ? primaryMarriage.bride_birth_id : primaryMarriage.groom_birth_id;
        if (spBirthId) {
          birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(spBirthId).trim()).first();
          if (birth) splitIds(birth.marriage_ids).forEach(x => mIdSet.add(x));
        }
      } else if (entryType === 'death') {
        death0 = await db.prepare('SELECT * FROM deaths WHERE id = ?').bind(entryId).first();
        if (!death0) return jsonResp({ error: 'Запис не знайдено' }, 404);
        splitIds(death0.marriage_ids).forEach(x => mIdSet.add(x));
        const bIds = splitIds(death0.birth_ids);
        if (bIds.length) {
          birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
          if (birth) splitIds(birth.marriage_ids).forEach(x => mIdSet.add(x));
        }
      } else if (entryType === 'grave') {
        grave0 = await db.prepare('SELECT * FROM graves WHERE row_id = ? OR id = ? LIMIT 1').bind(entryId, entryId).first();
        if (!grave0) return jsonResp({ error: 'Запис не знайдено' }, 404);
        splitIds(grave0.marriage_ids).forEach(x => mIdSet.add(x));
        const bIds = splitIds(grave0.birth_ids);
        if (bIds.length) {
          birth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(bIds[0]).first();
          if (birth) splitIds(birth.marriage_ids).forEach(x => mIdSet.add(x));
        }
      }

      const mIds = [...mIdSet];
      const [mById, mByBirth] = await Promise.all([
        mIds.length ? db.prepare(`SELECT * FROM marriages WHERE id IN (${mIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...mIds).all().then(r => r.results || []) : Promise.resolve([]),
        birth ? db.prepare('SELECT * FROM marriages WHERE groom_birth_id = ? OR bride_birth_id = ? ORDER BY year ASC LIMIT 6').bind(String(birth.id), String(birth.id)).all().then(r => r.results || []) : Promise.resolve([])
      ]);
      const seenM = new Set();
      const marriages = [];
      for (const m of [...(primaryMarriage ? [primaryMarriage] : []), ...mById, ...mByBirth]) {
        if (!m || seenM.has(String(m.id))) continue;
        seenM.add(String(m.id));
        marriages.push(m);
      }

      // На льоту шукаємо повторний шлюб для осіб без запису про народження (М1-А по батьках або М1-Б по адресі ±3 р.)
      if (!birth && marriages.length === 1) {
        const extraMarriages = await findExtraMarriagesWithoutBirth(db, marriages[0], {
          entryType,
          role,
          canonicalPerson,
        });
        for (const em of extraMarriages) {
          if (!em || seenM.has(String(em.id))) continue;
          seenM.add(String(em.id));
          marriages.push(em);
        }
        if (marriages.length > 1) {
          marriages.sort((a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999));
        }
      }

      const isBride = entryType === 'marriage' && role === 'bride';
      const m0 = primaryMarriage || marriages[0] || null;
      const rootName = canonicalPerson?.name || birth?.name || (isBride ? m0?.bride_name : m0?.groom_name) || death0?.name || grave0?.name || '—';
      const rootSurname = canonicalPerson?.surname || birth?.surname || (isBride ? m0?.bride_surname : m0?.groom_surname) || death0?.surname || grave0?.surname || '';
      const rootYear = birth?.year || (canonicalPerson && !canonicalPerson.is_birth_approx ? canonicalPerson.birth_year : null) || null;
      const rootVillage = canonicalPerson?.village || birth?.village || (isBride ? m0?.bride_village : m0?.groom_village) || death0?.village || grave0?.cemetery || '';

      // Обчислюваний рік народження для головної картки, якщо немає запису про народження:
      // Пріоритет 1: вік у записі про шлюб (m.year - age)
      // Пріоритет 2: вік у записі про смерть (death0.year - age)
      let rootEstBirthYear = null;
      let rootEstBirthSource = null;
      if (!rootYear) {
        for (const m of marriages) {
          const isBrideInM = (entryType === 'marriage' && role === 'bride' && String(m.id) === String(primaryMarriage?.id))
            || (birth && String(m.bride_birth_id) === String(birth.id))
            || (!birth && entryType !== 'marriage' && namesMatch(m.bride_name, rootName) && surnamesMatch(m.bride_surname, rootSurname));
          const mAge = parseAgeYears(isBrideInM ? m.bride_age : m.groom_age);
          if (m.year && mAge !== null && mAge >= 14 && mAge <= 85) {
            rootEstBirthYear = m.year - mAge;
            rootEstBirthSource = 'marriage';
            break;
          }
        }
        if (!rootEstBirthYear && canonicalPerson?.birth_year) {
          rootEstBirthYear = Number(canonicalPerson.birth_year);
          rootEstBirthSource = canonicalPerson.origin === 'manual' ? 'manual' : 'person';
        }
        if (!rootEstBirthYear && death0?.year) {
          const dAge = parseAgeYears(death0.age);
          if (dAge !== null && dAge >= 0 && dAge <= 115) {
            rootEstBirthYear = death0.year - dAge;
            rootEstBirthSource = 'death';
          }
        }
      }

      // 1) ПРЕДКИ (до 3 поколінь ВВЕРХ):
      // Пріоритет 1: запис про народження
      // Пріоритет 2: запис про шлюб (батьки нареченого / нареченої)
      // Пріоритет 3: фото пам'ятника (ім'я батька з по батькові)
      let ancestors = { father: null, mother: null };
      let parentFallback = null;

      const rootBirthId = birth ? String(birth.id) : '';
      const rootEntryType = birth ? 'birth' : entryType;
      const rootEntryId = birth ? String(birth.id) : String(entryId || '');
      const rootConfirmedRels = await loadApprovedRelationsForEntry(db, rootEntryType, rootEntryId);

      // Пріоритет 0: підтверджені родинні зв'язки з person_relations (GEDCOM + модерація)
      // Працює для будь-якого типу кореневої картки (birth, marriage, death, grave)
      if (rootConfirmedRels.length) {
        const confFather = rootConfirmedRels.find(r => r.to_entry_type === rootEntryType && String(r.to_entry_id) === rootEntryId && r.relation_type === 'father_of');
        const confMother = rootConfirmedRels.find(r => r.to_entry_type === rootEntryType && String(r.to_entry_id) === rootEntryId && r.relation_type === 'mother_of');
        const vis = new Set(rootBirthId ? [rootBirthId] : []);
        const [cfBranch, cmBranch] = await Promise.all([
          (confFather && confFather.from_entry_type === 'birth') ? buildConfirmedAncestorNode(db, vocab, confFather.from_entry_id, 'Батько', confFather.relation_status, 1, 3, vis) : Promise.resolve(null),
          (confMother && confMother.from_entry_type === 'birth') ? buildConfirmedAncestorNode(db, vocab, confMother.from_entry_id, 'Мати', confMother.relation_status, 1, 3, vis) : Promise.resolve(null)
        ]);
        if (cfBranch) ancestors.father = cfBranch;
        if (cmBranch) ancestors.mother = cmBranch;
      }

      if (birth && (!ancestors.father || !ancestors.mother) && (birth.father_name || birth.mother_name || birth.mother_maiden)) {
        const [fatherBranch, motherBranch] = await Promise.all([
          (!ancestors.father && birth.father_name) ? buildAncestorBranch(db, vocab, {
            label: 'Батько',
            name: birth.father_name,
            surname: birth.surname,
            fatherName: birth.ff_name || '',
            motherName: birth.fm_name || '',
            motherMaiden: birth.fm_maiden || '',
            childYear: birth.year || null,
            childBirthDate: birth.birth_date || '',
            village: birth.village || '',
            isMother: false
          }, 1, 3) : Promise.resolve(null),
          (!ancestors.mother && (birth.mother_name || birth.mother_maiden)) ? buildAncestorBranch(db, vocab, {
            label: 'Мати',
            name: birth.mother_name,
            surname: birth.mother_maiden,
            fatherName: birth.mf_name || '',
            motherName: birth.mm_name || '',
            motherMaiden: birth.mm_maiden || '',
            childYear: birth.year || null,
            childBirthDate: birth.birth_date || '',
            village: birth.village || '',
            isMother: true
          }, 1, 3) : Promise.resolve(null)
        ]);
        if (fatherBranch && !ancestors.father) ancestors.father = fatherBranch;
        if (motherBranch && !ancestors.mother) ancestors.mother = motherBranch;
      }
      if (ancestors.father && ancestors.mother) {
        await enrichAncestorCoupleViaMarriage(db, vocab, ancestors.father, ancestors.mother, 1, 3);
      }

      // Пріоритет 2: якщо батьків немає (або частково відсутні) — беремо із запису про шлюб
      if (!ancestors.father || !ancestors.mother) {
        for (const m of marriages) {
          const isBrideInM = (entryType === 'marriage' && role === 'bride' && String(m.id) === String(primaryMarriage?.id))
            || (birth && String(m.bride_birth_id) === String(birth.id))
            || (!birth && entryType !== 'marriage' && namesMatch(m.bride_name, rootName) && surnamesMatch(m.bride_surname, rootSurname));
          const mFather = String(isBrideInM ? (m.bride_father_name || '') : (m.groom_father_name || '')).trim();
          const mMother = String(isBrideInM ? (m.bride_mother_name || '') : (m.groom_mother_name || '')).trim();
          const mMaiden = String(isBrideInM ? (m.bride_mother_maiden || '') : (m.groom_mother_maiden || '')).trim();
          if (!mFather && !mMother && !mMaiden) continue;

          const mSurname = String(isBrideInM ? (m.bride_surname || rootSurname) : (m.groom_surname || rootSurname)).trim();
          const mVillage = String(isBrideInM ? (m.bride_village || rootVillage) : (m.groom_village || rootVillage)).trim();
          const ageRaw = isBrideInM ? m.bride_age : m.groom_age;
          const ageNum = parseInt(String(ageRaw || '').replace(/[^\d]/g, ''), 10);
          const estChildYr = rootYear || rootEstBirthYear || (m.year ? (m.year - (ageNum >= 14 && ageNum <= 75 ? ageNum : 23)) : null);

          const [fBranch, mBranch] = await Promise.all([
            (!ancestors.father && mFather) ? buildAncestorBranch(db, vocab, {
              label: 'Батько',
              name: mFather,
              surname: mSurname,
              childYear: estChildYr,
              village: mVillage,
              isMother: false
            }, 1, 3) : Promise.resolve(null),
            (!ancestors.mother && (mMother || mMaiden)) ? buildAncestorBranch(db, vocab, {
              label: 'Мати',
              name: mMother,
              surname: mMaiden,
              childYear: estChildYr,
              village: mVillage,
              isMother: true
            }, 1, 3) : Promise.resolve(null)
          ]);

          if (fBranch) {
            fBranch.inferredSource = 'marriage';
            fBranch.inferredSourceLabel = 'зі шлюбу';
            if (fBranch.edgeProvenance && fBranch.edgeProvenance.level === 'unlinked') {
              fBranch.edgeProvenance = {
                level: 'unlinked',
                code: '?',
                label: 'Зі шлюбу (без картки)',
                score: 0,
                detail: 'Ім’я взято із запису про шлюб, але окрему картку народження в базі не прив’язано.'
              };
            }
            ancestors.father = fBranch;
          }
          if (mBranch) {
            mBranch.inferredSource = 'marriage';
            mBranch.inferredSourceLabel = 'зі шлюбу';
            if (mBranch.edgeProvenance && mBranch.edgeProvenance.level === 'unlinked') {
              mBranch.edgeProvenance = {
                level: 'unlinked',
                code: '?',
                label: 'Зі шлюбу (без картки)',
                score: 0,
                detail: 'Ім’я взято із запису про шлюб, але окрему картку народження в базі не прив’язано.'
              };
            }
            ancestors.mother = mBranch;
          }
          if (!parentFallback && (fBranch || mBranch)) {
            parentFallback = {
              source: 'marriage',
              sourceLabel: 'визначено із запису про шлюб',
              marriageId: String(m.id),
              marriageYear: m.year || null,
              fatherName: mFather,
              fatherSurname: mSurname,
              motherName: mMother,
              motherMaiden: mMaiden,
              estChildYear: estChildYr
            };
          }
          if (ancestors.father && ancestors.mother) break;
        }
      }

      // Пріоритет 3: якщо батька досі немає — пробуємо визначити по батькові з фото пам'ятника
      if (!ancestors.father) {
        const graveCandidates = [];
        if (grave0) graveCandidates.push(grave0);
        const gIdsFromEntry = new Set([
          ...splitIds(birth?.grave_ids),
          ...splitIds(death0?.grave_ids),
          ...marriages.flatMap(m => [m.groom_grave_id, m.bride_grave_id].filter(Boolean))
        ]);
        if (!grave0 && gIdsFromEntry.size) {
          const gArr = [...gIdsFromEntry].slice(0, 4);
          const gRes = await db.prepare(`SELECT * FROM graves WHERE id IN (${gArr.map(() => '?').join(',')}) LIMIT 4`).bind(...gArr).all();
          (gRes.results || []).forEach(g => graveCandidates.push(g));
        }
        for (const g of graveCandidates) {
          if (!g || !g.patronymic) continue;
          const inferredFather = fatherNameFromPatronymic(g.patronymic);
          if (!inferredFather) continue;
          const gBirthYr = rootYear || extractYearSimple(g.birth_date) || null;
          const fBranch = await buildAncestorBranch(db, vocab, {
            label: 'Батько',
            name: inferredFather,
            surname: g.surname || rootSurname,
            childYear: gBirthYr,
            village: rootVillage || g.cemetery || '',
            isMother: false
          }, 1, 3);
          if (fBranch) {
            fBranch.inferredSource = 'grave';
            fBranch.inferredSourceLabel = "з пам'ятника";
            fBranch.patronymicRaw = g.patronymic;
            ancestors.father = fBranch;
            if (!parentFallback) {
              parentFallback = {
                source: 'grave',
                sourceLabel: "визначено з пам'ятника (по батькові)",
                graveId: String(g.id || g.row_id || ''),
                patronymic: g.patronymic,
                fatherName: inferredFather,
                fatherSurname: g.surname || rootSurname,
                motherName: '',
                motherMaiden: '',
                estChildYear: gBirthYr
              };
            } else {
              parentFallback.fatherName = inferredFather;
              parentFallback.patronymic = g.patronymic;
            }
          }
          break;
        }
      }

      // 2) НАЩАДКИ (до 3 поколінь ВНИЗ: діти -> онуки -> правнуки)
      // v25.33.0: Визначаємо дату смерті root заздалегідь для жорсткого біологічного фільтра дітей
      let rootDeathInfo = null;
      if (death0 && (death0.death_date || death0.year)) {
        rootDeathInfo = { deathDate: death0.death_date || (death0.year ? String(death0.year) : ''), deathYear: death0.year ? Number(death0.year) : null };
      } else if (canonicalPerson && (canonicalPerson.death_date || canonicalPerson.death_year)) {
        rootDeathInfo = { deathDate: canonicalPerson.death_date || (canonicalPerson.death_year ? String(canonicalPerson.death_year) : ''), deathYear: canonicalPerson.death_year ? Number(canonicalPerson.death_year) : null };
      } else if (birth?.death_ids) {
        const rdm = await loadDeathMapForBirths(db, [birth]);
        rootDeathInfo = rdm.get(String(birth.id)) || null;
      }

      // v25.37.0: Журнал відсіяних кандидатів (потенційні зв'язки для root та активного партнера)
      const excludedCandidates = [];
      const excludedSeen = new Set();
      const rootFullName = `${rootName || ''} ${rootSurname || ''}`.trim();
      const pushExcluded = (item) => {
        if (!item || !item.reasonCode) return;
        const k = `${item.ownerKey || 'root'}|${item.role || ''}|${item.entryType || 'birth'}|${item.id || ''}|${(item.name || '').toLowerCase()}|${(item.surname || '').toLowerCase()}`;
        if (excludedSeen.has(k)) return;
        excludedSeen.add(k);
        excludedCandidates.push(item);
      };

      const gen1Map = new Map();
      let inferredChildrenRole = ''; // 'father' | 'mother' when children are found without a marriage record
      if (marriages.length) {
        const mSlice = marriages.slice(0, 3);
        const chLists = await Promise.all(mSlice.map(m => fetchChildrenForMarriage(db, m, 18)));
        for (let mi = 0; mi < chLists.length; mi++) {
          const mItem = mSlice[mi];
          const rootIsBrideHere = (entryType === 'marriage' && role === 'bride' && String(mItem.id) === String(primaryMarriage?.id))
            || (birth && String(mItem.bride_birth_id) === String(birth.id))
            || (namesNearMatch(mItem.bride_name, rootName) && surnamesMatch(mItem.bride_surname, rootSurname));
          for (const ch of chLists[mi]) {
            if (isDeadBeforeChild(rootDeathInfo, ch.year, ch.birth_date, rootIsBrideHere)) {
              pushExcluded({
                ownerKey: 'root', ownerName: rootFullName, ownerBirthId: birth ? String(birth.id) : '', ownerPersonId: '',
                role: 'child', roleLabel: 'Дитина', relType: rootIsBrideHere ? 'mother_of' : 'father_of',
                entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                reasonCode: 'death_conflict', reasonBadge: 'Конфлікт смерті',
                reasonDetail: `Народження ${ch.birth_date || ch.year || '?'} після смерті ${rootIsBrideHere ? 'матері' : 'батька'} (${rootDeathInfo?.deathDate || rootDeathInfo?.deathYear || '?'}).`
              });
              continue;
            }
            if (!gen1Map.has(String(ch.id))) gen1Map.set(String(ch.id), ch);
          }
        }
      }
      // Пошук дітей напряму в births (в т.ч. від шлюбів, яких немає в marriages, навіть якщо інший шлюб є в базі — v25.30.4)
      if (birth && birth.name && birth.surname && (birth.father_name || birth.mother_maiden)) {
        const sExp = expandTerms([birth.surname], 'surname', 'variants', vocab, 12);
        const nExp = expandTerms([birth.name], 'name', 'variants', vocab, 12);
        if (sExp.values.length && nExp.values.length) {
          const minY = birth.year ? birth.year + 14 : 1750;
          const maxY = birth.year ? birth.year + 60 : 1945;
          const nmLow = String(birth.name || '').trim().toLowerCase();
          const isMaleExc = /^(микола|ілля|ілько|лука|сава|кузьма|хома|никита|микита|єрема|олекса|данило|гаврило|михайло|павло|петро|іван|василь|григорій|степан|дмитро|осип|йосип|федір|андрій|теодозій|теодор|матвій|семен|яків|юрій|роман|богдан|володимир|олександр|антон|тарас|ігнатій|гнатій|леон|марко|назар|орест|сильвестр|тимофій|філіп|пилип|ярослав)$/.test(nmLow);
          const rootIsBrideInM = marriages.some(m => String(m.bride_birth_id) === String(birth.id) || (namesMatch(m.bride_name, birth.name) && surnamesMatch(m.bride_surname, birth.surname)));
          const rootIsGroomInM = marriages.some(m => String(m.groom_birth_id) === String(birth.id) || (namesMatch(m.groom_name, birth.name) && surnamesMatch(m.groom_surname, birth.surname)));
          const rootLooksFemale = rootIsBrideInM ? true : (rootIsGroomInM ? false : (!isMaleExc && /[ая]$/.test(nmLow)));

          const bF = [], bM = [];
          const qF = !rootLooksFemale
            ? db.prepare(`SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids FROM births WHERE ${buildInClause('surname', sExp.values, bF)} AND ${buildInClause('father_name', nExp.values, bF)} AND year >= ? AND year <= ? ORDER BY year ASC LIMIT 35`)
                .bind(...bF, minY, maxY).all().then(r => r.results || [])
            : Promise.resolve([]);
          const qM = rootLooksFemale
            ? db.prepare(`SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids FROM births WHERE ${buildInClause('mother_maiden', sExp.values, bM)} AND ${buildInClause('mother_name', nExp.values, bM)} AND year >= ? AND year <= ? ORDER BY year ASC LIMIT 35`)
                .bind(...bM, minY, maxY).all().then(r => r.results || [])
            : Promise.resolve([]);

          const [candF, candM] = await Promise.all([qF, qM]);
          // Якщо в метриці root замість дівочого прізвища матері записано шлюбне (= прізвище дитини),
          // не відкидаємо дітей, у яких вказано справжнє дівоче прізвище баби, якщо збігаються імена діда й баби.
          const rootMotherMaidenIsMarried = Boolean(birth.mother_maiden && birth.surname && surnamesMatch(birth.mother_maiden, birth.surname));
          for (const ch of candF) {
            if (String(ch.id) === String(birth.id) || gen1Map.has(String(ch.id))) continue;
            if (isDeadBeforeChild(rootDeathInfo, ch.year, ch.birth_date, false)) {
              const fmOkD = birth.mother_maiden && ch.fm_maiden ? surnamesMatch(ch.fm_maiden, birth.mother_maiden) : null;
              const ffOkD = birth.father_name && ch.ff_name ? namesNearMatch(ch.ff_name, birth.father_name) : null;
              const fmNameOkD = birth.mother_name && ch.fm_name ? namesNearMatch(ch.fm_name, birth.mother_name) : null;
              if (ffOkD !== false && fmNameOkD !== false && fmOkD !== false && (ffOkD === true || fmOkD === true)) {
                pushExcluded({
                  ownerKey: 'root', ownerName: rootFullName, ownerBirthId: birth ? String(birth.id) : '', ownerPersonId: '',
                  role: 'child', roleLabel: 'Дитина', relType: 'father_of',
                  entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                  birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                  reasonCode: 'death_conflict', reasonBadge: 'Конфлікт смерті',
                  reasonDetail: `Народження ${ch.birth_date || ch.year || '?'} пізніше ніж через 300 днів після смерті батька (${rootDeathInfo?.deathDate || rootDeathInfo?.deathYear || '?'}).`
                });
              }
              continue;
            }
            const fmOk = birth.mother_maiden && ch.fm_maiden ? surnamesMatch(ch.fm_maiden, birth.mother_maiden) : null;
            let ffOk = birth.father_name && ch.ff_name ? namesMatch(ch.ff_name, birth.father_name) : null;
            let fmNameOk = birth.mother_name && ch.fm_name ? namesMatch(ch.fm_name, birth.mother_name) : null;
            // v25.32.0: якщо дівоче прізвище баби й ім'я одного з діда/баби вже збігаються точно — допускаємо близький варіант для іншого
            if (fmOk === true) {
              if (ffOk === true && fmNameOk === false && namesNearMatch(ch.fm_name, birth.mother_name)) fmNameOk = true;
              else if (fmNameOk === true && ffOk === false && namesNearMatch(ch.ff_name, birth.father_name)) ffOk = true;
            }
            if (ffOk === false || fmNameOk === false || (fmOk === false && !(rootMotherMaidenIsMarried && ffOk === true && fmNameOk !== false))) {
              const gpChildTxt = [ch.ff_name, ch.fm_name ? `${ch.fm_name}${ch.fm_maiden ? ' ' + ch.fm_maiden : ''}` : ''].filter(Boolean).join(' і ');
              const gpRootTxt = [birth.father_name, birth.mother_name ? `${birth.mother_name}${birth.mother_maiden ? ' ' + birth.mother_maiden : ''}` : ''].filter(Boolean).join(' і ');
              if (gpChildTxt) {
                pushExcluded({
                  ownerKey: 'root', ownerName: rootFullName, ownerBirthId: birth ? String(birth.id) : '', ownerPersonId: '',
                  role: 'child', roleLabel: 'Дитина', relType: 'father_of',
                  entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                  birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                  reasonCode: 'gp_mismatch', reasonBadge: 'Інші дід/баба',
                  reasonDetail: `У метриці дитини вказані інші дід/баба (${gpChildTxt}${gpRootTxt ? ` замість ${gpRootTxt}` : ''}) — імовірно дитина тезки.`
                });
              }
              continue;
            }
            if (ffOk === true || fmOk === true) {
              gen1Map.set(String(ch.id), ch);
              inferredChildrenRole = 'father';
            }
          }
          const parseDayNum = (ds) => {
            const m = String(ds || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
            if (!m) return null;
            return Math.floor(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) / 86400000);
          };
          const marriageKids = [...gen1Map.values()];
          const mSpansByFather = new Map();
          for (const mk of marriageKids) {
            const fk = `${String(mk.surname || '').toLowerCase()}|${String(mk.father_name || '').toLowerCase()}`;
            const yr = Number(mk.year || 0);
            if (yr) {
              const sp = mSpansByFather.get(fk) || { min: yr, max: yr, sur: mk.surname || '', fn: mk.father_name || '' };
              if (yr < sp.min) sp.min = yr;
              if (yr > sp.max) sp.max = yr;
              mSpansByFather.set(fk, sp);
            }
          }
          // v25.33.0: Якщо в іншого батька (не з підтверджених шлюбів root) є діти після смерті матері — весь цей союз належить живій сестрі/тезці!
          const confirmedHusbandKeys = new Set();
          for (const mItem of marriages) {
            if (mItem.groom_name && mItem.groom_surname) {
              confirmedHusbandKeys.add(`${surnameStem(mItem.groom_surname)}|${normPhonetic(mItem.groom_name)}`);
            }
          }
          const posthumousOtherFathers = new Set();
          if (rootDeathInfo) {
            for (const ch of candM) {
              if (!isDeadBeforeChild(rootDeathInfo, ch.year, ch.birth_date, true)) continue;
              const fk = `${surnameStem(ch.surname || '')}|${normPhonetic(ch.father_name || '')}`;
              if (fk !== '|' && !confirmedHusbandKeys.has(fk)) posthumousOtherFathers.add(fk);
            }
          }
          for (const ch of candM) {
            if (String(ch.id) === String(birth.id) || gen1Map.has(String(ch.id))) continue;
            if (isDeadBeforeChild(rootDeathInfo, ch.year, ch.birth_date, true)) {
              const mmOkD = birth.mother_maiden && ch.mm_maiden ? surnamesMatch(ch.mm_maiden, birth.mother_maiden) : null;
              const mfOkD = birth.father_name && ch.mf_name ? namesNearMatch(ch.mf_name, birth.father_name) : null;
              const mmNameOkD = birth.mother_name && ch.mm_name ? namesNearMatch(ch.mm_name, birth.mother_name) : null;
              if (mfOkD !== false && mmNameOkD !== false && mmOkD !== false && (mfOkD === true || mmOkD === true)) {
                pushExcluded({
                  ownerKey: 'root', ownerName: rootFullName, ownerBirthId: birth ? String(birth.id) : '', ownerPersonId: '',
                  role: 'child', roleLabel: 'Дитина', relType: 'mother_of',
                  entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                  birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                  reasonCode: 'death_conflict', reasonBadge: 'Конфлікт смерті',
                  reasonDetail: `Народження ${ch.birth_date || ch.year || '?'} після смерті матері (${rootDeathInfo?.deathDate || rootDeathInfo?.deathYear || '?'}).`
                });
              }
              continue;
            }
            if (posthumousOtherFathers.size) {
              const fk = `${surnameStem(ch.surname || '')}|${normPhonetic(ch.father_name || '')}`;
              if (posthumousOtherFathers.has(fk)) {
                const mmOkP = birth.mother_maiden && ch.mm_maiden ? surnamesMatch(ch.mm_maiden, birth.mother_maiden) : null;
                const mfOkP = birth.father_name && ch.mf_name ? namesNearMatch(ch.mf_name, birth.father_name) : null;
                const mmNameOkP = birth.mother_name && ch.mm_name ? namesNearMatch(ch.mm_name, birth.mother_name) : null;
                if (mfOkP !== false && mmNameOkP !== false && mmOkP !== false && (mfOkP === true || mmOkP === true)) {
                  pushExcluded({
                    ownerKey: 'root', ownerName: rootFullName, ownerBirthId: birth ? String(birth.id) : '', ownerPersonId: '',
                    role: 'child', roleLabel: 'Дитина', relType: 'mother_of',
                    entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                    birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                    reasonCode: 'death_conflict', reasonBadge: 'Конфлікт смерті',
                    reasonDetail: `Батько дитини (${ch.father_name || ''} ${ch.surname || ''}) має дітей з цією матір’ю після смерті ${rootFullName} (${rootDeathInfo?.deathDate || rootDeathInfo?.deathYear || '?'}) — союз належить тезці.`
                  });
                }
                continue;
              }
            }
            const mmOk = birth.mother_maiden && ch.mm_maiden ? surnamesMatch(ch.mm_maiden, birth.mother_maiden) : null;
            let mfOk = birth.father_name && ch.mf_name ? namesMatch(ch.mf_name, birth.father_name) : null;
            let mmNameOk = birth.mother_name && ch.mm_name ? namesMatch(ch.mm_name, birth.mother_name) : null;
            if (mmOk === true) {
              if (mfOk === true && mmNameOk === false && namesNearMatch(ch.mm_name, birth.mother_name)) mmNameOk = true;
              else if (mmNameOk === true && mfOk === false && namesNearMatch(ch.mf_name, birth.father_name)) mfOk = true;
            }
            if (mfOk === false || mmNameOk === false || (mmOk === false && !(rootMotherMaidenIsMarried && mfOk === true && mmNameOk !== false))) {
              const gpChildTxt = [ch.mf_name, ch.mm_name ? `${ch.mm_name}${ch.mm_maiden ? ' ' + ch.mm_maiden : ''}` : ''].filter(Boolean).join(' і ');
              const gpRootTxt = [birth.father_name, birth.mother_name ? `${birth.mother_name}${birth.mother_maiden ? ' ' + birth.mother_maiden : ''}` : ''].filter(Boolean).join(' і ');
              if (gpChildTxt) {
                pushExcluded({
                  ownerKey: 'root', ownerName: rootFullName, ownerBirthId: birth ? String(birth.id) : '', ownerPersonId: '',
                  role: 'child', roleLabel: 'Дитина', relType: 'mother_of',
                  entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                  birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                  reasonCode: 'gp_mismatch', reasonBadge: 'Інші дід/баба',
                  reasonDetail: `У метриці дитини вказані інші дід/баба по матері (${gpChildTxt}${gpRootTxt ? ` замість ${gpRootTxt}` : ''}) — імовірно дитина тезки.`
                });
              }
              continue;
            }
            if (mfOk === true || mmOk === true) {
              // Біологічний захист від тезок для матері: інший батько не може мати дитину < 240 днів від дитини з шлюбу або всередині активного діапазону іншого шлюбу
              let maternalConflict = false;
              const chDay = parseDayNum(ch.birth_date);
              for (const mk of marriageKids) {
                const sameFather = surnamesMatch(ch.surname, mk.surname) && namesMatch(ch.father_name, mk.father_name);
                if (sameFather) continue;
                const mkDay = parseDayNum(mk.birth_date);
                if (chDay !== null && mkDay !== null && Math.abs(chDay - mkDay) < 240) {
                  maternalConflict = true;
                  break;
                }
              }
              if (!maternalConflict && ch.year) {
                const cy = Number(ch.year);
                for (const sp of mSpansByFather.values()) {
                  if (surnamesMatch(ch.surname, sp.sur) && namesMatch(ch.father_name, sp.fn)) continue;
                  if (sp.max > sp.min && cy >= sp.min && cy <= sp.max) {
                    maternalConflict = true;
                    break;
                  }
                }
              }
              if (maternalConflict) continue;
              gen1Map.set(String(ch.id), ch);
              inferredChildrenRole = 'mother';
            }
          }
        }
      }
      const gen1Raw = [...gen1Map.values()].sort((a, b) => (a.year || 9999) - (b.year || 9999));

      const childMIdSet = new Set();
      gen1Raw.forEach(c => splitIds(c.marriage_ids).forEach(x => childMIdSet.add(x)));
      const childMIds = [...childMIdSet].slice(0, 30);

      const gpQueries = [];
      const gpPairSeen = new Set();
      const addGpPairQuery = (gSur, gName, bSur) => {
        const gs = String(gSur || '').trim();
        const gn = String(gName || '').trim();
        const bs = String(bSur || '').trim();
        if (!gs || !gn || !bs) return;
        const pk = `${gs.toLowerCase()}|${gn.toLowerCase()}|${bs.toLowerCase()}`;
        if (gpPairSeen.has(pk) || gpPairSeen.size >= 4) return;
        gpPairSeen.add(pk);
        gpQueries.push(
          db.prepare('SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids FROM births WHERE surname = ? AND ff_name = ? AND fm_maiden = ? ORDER BY year ASC LIMIT 40')
            .bind(gs, gn, bs).all().then(r => ({ side: 'pat', rows: r.results || [] })),
          db.prepare('SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids FROM births WHERE mother_maiden = ? AND mf_name = ? AND mm_maiden = ? ORDER BY year ASC LIMIT 40')
            .bind(gs, gn, bs).all().then(r => ({ side: 'mat', rows: r.results || [] }))
        );
      };
      for (const m of marriages.slice(0, 2)) {
        addGpPairQuery(m.groom_surname, m.groom_name, m.bride_surname);
      }
      // Якщо шлюб кореня не знайдено в marriages — беремо пару дід+баба напряму з метрик дітей (gen1Raw)
      if (gen1Raw.length && rootName && rootSurname) {
        const isRootMother = inferredChildrenRole === 'mother';
        for (const ch of gen1Raw) {
          if (isRootMother) {
            if (ch.surname && ch.father_name) addGpPairQuery(ch.surname, ch.father_name, rootSurname);
          } else {
            if (ch.mother_maiden) addGpPairQuery(rootSurname, rootName, ch.mother_maiden);
          }
        }
      }

      const [childMarriagesList, ...gpResults] = await Promise.all([
        childMIds.length ? db.prepare(`SELECT * FROM marriages WHERE id IN (${childMIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...childMIds).all().then(r => r.results || []) : Promise.resolve([]),
        ...gpQueries
      ]);

      const childMarriagesById = new Map(childMarriagesList.map(m => [String(m.id), m]));
      const gen1Nodes = gen1Raw.map(ch => {
        const cmIds = splitIds(ch.marriage_ids);
        const cms = cmIds.map(id => childMarriagesById.get(id)).filter(Boolean)
          .sort((a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999));
        let isFemale = false;
        const spousesList = cms.map(cm => {
          const isGr = String(cm.groom_birth_id) === String(ch.id) || (namesMatch(cm.groom_name, ch.name) && surnamesMatch(cm.groom_surname, ch.surname));
          isFemale = !isGr;
          const spName = isGr ? (cm.bride_name || '') : (cm.groom_name || '');
          const spSur = isGr ? (cm.bride_surname || '') : (cm.groom_surname || '');
          return {
            spouseKey: `m:${cm.id}`,
            name: spName,
            surname: spSur,
            birthId: isGr ? (cm.bride_birth_id ? String(cm.bride_birth_id) : null) : (cm.groom_birth_id ? String(cm.groom_birth_id) : null),
            marriageId: String(cm.id),
            marriageYear: cm.year || null,
            role: isGr ? 'bride' : 'groom',
            village: isGr ? (cm.bride_village || ch.village || '') : (cm.groom_village || ch.village || ''),
            relationStatus: 'married'
          };
        });
        const firstSp = spousesList[0] || null;
        const spouseLabel = firstSp ? `${firstSp.name} ${firstSp.surname}${firstSp.marriageYear ? ` (${firstSp.marriageYear})` : ''}`.trim() : '';
        return {
          id: String(ch.id),
          name: ch.name,
          surname: ch.surname,
          birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''),
          year: ch.year || null,
          village: ch.village || '',
          isFemale,
          spouse: spouseLabel,
          spouseObj: firstSp,
          spouses: spousesList,
          spouseMarriageId: firstSp ? firstSp.marriageId : null,
          _marriage: cms[0] || null,
          _marriages: cms,
          _marriageKids: [],
          children: []
        };
      });

      const gen1MarriageJobs = [];
      for (const n of gen1Nodes) {
        for (const cm of (n._marriages || [])) {
          if (gen1MarriageJobs.length < 16) gen1MarriageJobs.push({ pNode: n, cm, spouseKey: `m:${cm.id}` });
        }
      }
      const gen2FromMarriages = await Promise.all(gen1MarriageJobs.map(j => fetchChildrenForMarriage(db, j.cm, 15)));
      const gen2Seen = new Set();
      const gen2RawById = new Map();
      const allGen2Nodes = [];

      gen1MarriageJobs.forEach(({ pNode, spouseKey }, idx) => {
        for (const gc of gen2FromMarriages[idx]) {
          const gid = String(gc.id);
          if (gen2Seen.has(gid)) continue;
          gen2Seen.add(gid);
          gen2RawById.set(gid, gc);
          pNode._marriageKids.push(gc);
          const gcNode = {
            id: gid, name: gc.name, surname: gc.surname,
            birthDate: gc.birth_date || (gc.year ? String(gc.year) : ''),
            year: gc.year || null, village: gc.village || '',
            spouse: '', spouseMarriageId: null, spouseKey,
            _marriageIds: splitIds(gc.marriage_ids),
            children: []
          };
          pNode.children.push(gcNode);
          allGen2Nodes.push(gcNode);
        }
      });

      const parseDayGen2 = (ds) => {
        const m = String(ds || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
        if (!m) return null;
        return Math.floor(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) / 86400000);
      };
      const hasMaternalConflictGen2 = (pNode, gc) => {
        const mKids = pNode._marriageKids || [];
        if (!mKids.length) return false;
        const gcDay = parseDayGen2(gc.birth_date);
        const spans = new Map();
        for (const mk of mKids) {
          const sameFather = surnamesMatch(gc.surname, mk.surname) && namesMatch(gc.father_name, mk.father_name);
          if (!sameFather) {
            const mkDay = parseDayGen2(mk.birth_date);
            if (gcDay !== null && mkDay !== null && Math.abs(gcDay - mkDay) < 240) return true;
          }
          const yr = Number(mk.year || 0);
          if (yr) {
            const fk = `${String(mk.surname || '').toLowerCase()}|${String(mk.father_name || '').toLowerCase()}`;
            const sp = spans.get(fk) || { min: yr, max: yr, sur: mk.surname || '', fn: mk.father_name || '' };
            if (yr < sp.min) sp.min = yr;
            if (yr > sp.max) sp.max = yr;
            spans.set(fk, sp);
          }
        }
        if (gc.year) {
          const cy = Number(gc.year);
          for (const sp of spans.values()) {
            if (surnamesMatch(gc.surname, sp.sur) && namesMatch(gc.father_name, sp.fn)) continue;
            if (sp.max > sp.min && cy >= sp.min && cy <= sp.max) return true;
          }
        }
        return false;
      };
      const findOrAddGen1Spouse = (pNode, cpFirst, cpLast, spRole, village, hints) => {
        const f = String(cpFirst || '').trim();
        const l = String(cpLast || '').trim();
        if (!f && !l) return null;
        if (!Array.isArray(pNode.spouses)) pNode.spouses = pNode.spouseObj ? [pNode.spouseObj] : [];
        const existing = pNode.spouses.find(s =>
          (!f || !s.name || namesMatch(s.name, f)) &&
          (!l || !s.surname || surnamesMatch(s.surname, l)) &&
          ((f && s.name && namesMatch(s.name, f)) || (l && s.surname && surnamesMatch(s.surname, l)))
        ) || pNode.spouses.find(s => {
          if (!f || !l || !s.name || !s.surname) return false;
          if (!namesNearMatch(s.name, f) || !surnamesMatch(s.surname, l)) return false;
          if (s.marriageYear && hints?.childYear && Number(hints.childYear) < Number(s.marriageYear) - 1) return false;
          const sf = s._hints?.fatherName || '';
          const smm = s._hints?.motherMaiden || '';
          if (sf && hints?.fatherName && !namesNearMatch(sf, hints.fatherName)) return false;
          if (smm && hints?.motherMaiden && !surnamesMatch(smm, hints.motherMaiden)) return false;
          return true;
        });
        if (existing) {
          if (!existing.spouseKey) existing.spouseKey = existing.marriageId ? `m:${existing.marriageId}` : `u:${pNode.spouses.indexOf(existing)}`;
          if (!existing.name && f) existing.name = f;
          if (!existing.surname && l) existing.surname = l;
          return existing.spouseKey;
        }
        const sk = `u:${pNode.spouses.length}`;
        const newSp = {
          spouseKey: sk,
          name: f, surname: l, birthId: null, birthDate: '', marriageId: null, marriageYear: null,
          role: spRole,
          village: village || pNode.village || '',
          relationStatus: 'marriage_not_found',
          _hints: hints || {}
        };
        pNode.spouses.push(newSp);
        if (spRole === 'groom') pNode.isFemale = true;
        if (!pNode.spouseObj) {
          pNode.spouseObj = newSp;
          pNode.spouse = `${[f, l].filter(Boolean).join(' ')} (шлюб не знайдено)`.trim();
        }
        return sk;
      };

      const gen1RawLookup = new Map(gen1Raw.map(c => [String(c.id), c]));
      const gen1DeathMap = await loadDeathMapForBirths(db, gen1Raw);
      for (const res of gpResults) {
        for (const gc of res.rows) {
          const gid = String(gc.id);
          if (gen2Seen.has(gid)) continue;
          const targetParent = gen1Nodes.find(p => {
            if (p.year && gc.year && (gc.year - p.year < 15 || gc.year - p.year > 55)) return false;
            const rawP = gen1RawLookup.get(String(p.id));
            if (res.side === 'pat') {
              const pExact = namesMatch(p.name, gc.father_name);
              const pNear = !pExact && namesNearMatch(p.name, gc.father_name);
              if (!pExact && !pNear) return false;
              if (p.surname && gc.surname && !surnamesMatch(p.surname, gc.surname)) return false;
              const ffEx = rawP?.father_name && gc.ff_name ? namesMatch(rawP.father_name, gc.ff_name) : null;
              const fmEx = rawP?.mother_name && gc.fm_name ? namesMatch(rawP.mother_name, gc.fm_name) : null;
              if (pNear && !(ffEx === true || fmEx === true)) return false;
              if (ffEx === false && !(fmEx === true && namesNearMatch(rawP.father_name, gc.ff_name))) return false;
              if (fmEx === false && !(ffEx === true && namesNearMatch(rawP.mother_name, gc.fm_name))) return false;
              return true;
            } else {
              const pExact = namesMatch(p.name, gc.mother_name);
              const pNear = !pExact && namesNearMatch(p.name, gc.mother_name);
              if (!pExact && !pNear) return false;
              if (p.surname && gc.mother_maiden && !surnamesMatch(p.surname, gc.mother_maiden)) return false;
              const mfEx = rawP?.father_name && gc.mf_name ? namesMatch(rawP.father_name, gc.mf_name) : null;
              const mmEx = rawP?.mother_name && gc.mm_name ? namesMatch(rawP.mother_name, gc.mm_name) : null;
              if (pNear && !(mfEx === true || mmEx === true)) return false;
              if (mfEx === false && !(mmEx === true && namesNearMatch(rawP.father_name, gc.mf_name))) return false;
              if (mmEx === false && !(mfEx === true && namesNearMatch(rawP.mother_name, gc.mm_name))) return false;
              return true;
            }
          });
          if (targetParent) {
            if (isDeadBeforeChild(gen1DeathMap.get(String(targetParent.id)), gc.year, gc.birth_date, res.side === 'mat')) continue;
            if (res.side === 'mat' && hasMaternalConflictGen2(targetParent, gc)) continue;
            const cpFirst = res.side === 'pat' ? (gc.mother_name || '') : (gc.father_name || '');
            const cpLast = res.side === 'pat' ? (gc.mother_maiden || '') : (gc.surname || '');
            const spKey = findOrAddGen1Spouse(
              targetParent, cpFirst, cpLast,
              res.side === 'pat' ? 'bride' : 'groom',
              gc.village || targetParent.village || '',
              {
                fatherName: res.side === 'pat' ? (gc.mf_name || '') : (gc.ff_name || ''),
                motherName: res.side === 'pat' ? (gc.mm_name || '') : (gc.fm_name || ''),
                motherMaiden: res.side === 'pat' ? (gc.mm_maiden || '') : (gc.fm_maiden || ''),
                childYear: gc.year || null
              }
            );
            gen2Seen.add(gid);
            gen2RawById.set(gid, gc);
            const gcNode = {
              id: gid, name: gc.name, surname: gc.surname,
              birthDate: gc.birth_date || (gc.year ? String(gc.year) : ''),
              year: gc.year || null, village: gc.village || '',
              spouse: '', spouseMarriageId: null, spouseKey: spKey,
              _marriageIds: splitIds(gc.marriage_ids),
              children: []
            };
            targetParent.children.push(gcNode);
            allGen2Nodes.push(gcNode);
          }
        }
      }

      // Запасний пошук онуків для дітей gen1 без шлюбу (коли в метриці онука не записано дівоче прізвище баби),
      // плюс підтягування підтверджених онуків із person_relations
      const unfoundGen1 = gen1Nodes.filter(n => !n._marriage && n.children.length === 0 && n.name && n.surname).slice(0, 8);
      if (unfoundGen1.length && rootName && rootSurname) {
        const rootBirthYr = birth?.year || null;
        const fbLists = await Promise.all(unfoundGen1.map(n =>
          db.prepare('SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids FROM births WHERE surname = ? AND father_name = ? AND ff_name = ? ORDER BY year ASC LIMIT 30')
            .bind(n.surname, n.name, rootName).all().then(r => r.results || []).catch(() => [])
        ));
        unfoundGen1.forEach((pNode, idx) => {
          const rawP = gen1RawLookup.get(String(pNode.id));
          for (const gc of fbLists[idx]) {
            const gid = String(gc.id);
            if (gen2Seen.has(gid)) continue;
            if (pNode.year && gc.year && (gc.year - pNode.year < 15 || gc.year - pNode.year > 55)) continue;
            if (rootBirthYr && gc.year && (gc.year - rootBirthYr < 35 || gc.year - rootBirthYr > 95)) continue;
            // Жорсткий veto при конфлікті по бабі (fm_name / fm_maiden)
            if (rawP?.mother_maiden && gc.fm_maiden && !surnamesMatch(gc.fm_maiden, rawP.mother_maiden)) continue;
            if (rawP?.mother_name && gc.fm_name && !namesMatch(gc.fm_name, rawP.mother_name)) continue;
            // Якщо дівочого прізвища баби немає — перевіряємо село (якщо обидва відомі), щоб уникати тезок
            const weakMatch = !gc.fm_maiden;
            if (weakMatch && pNode.village && gc.village && !surnamesMatch(pNode.village, gc.village)) continue;
            if (!pNode.spouseObj && (gc.mother_name || gc.mother_maiden)) {
              pNode.isFemale = false;
              pNode.spouse = `${[gc.mother_name || '', gc.mother_maiden || ''].filter(Boolean).join(' ')} (шлюб не знайдено)`.trim();
              pNode.spouseObj = {
                name: gc.mother_name || '', surname: gc.mother_maiden || '', birthId: null, birthDate: '', marriageId: null, marriageYear: null,
                role: 'bride', village: gc.village || pNode.village || '', relationStatus: 'marriage_not_found',
                _hints: { fatherName: gc.mf_name || '', motherName: gc.mm_name || '', motherMaiden: gc.mm_maiden || '', childYear: gc.year || null }
              };
            }
            gen2Seen.add(gid);
            gen2RawById.set(gid, gc);
            const gcNode = {
              id: gid, name: gc.name, surname: gc.surname,
              birthDate: gc.birth_date || (gc.year ? String(gc.year) : ''),
              year: gc.year || null, village: gc.village || '',
              spouse: '', spouseMarriageId: null,
              _marriageIds: splitIds(gc.marriage_ids),
              _weakMatch: weakMatch,
              children: []
            };
            pNode.children.push(gcNode);
            allGen2Nodes.push(gcNode);
          }
        });
      }

      // Підтягуємо підтверджених онуків із person_relations для дітей 1-го покоління
      if (gen1Nodes.length) {
        try {
          await ensureRelationsTable(db);
          const g1Ids = gen1Nodes.map(n => String(n.id)).slice(0, 25);
          const g1RelRes = await db.prepare(`
            SELECT from_entry_id, to_entry_type, to_entry_id, relation_type, relation_status
            FROM person_relations
            WHERE status = 'approved' AND from_entry_type = 'birth' AND from_entry_id IN (${g1Ids.map(() => '?').join(',')})
              AND relation_type IN ('father_of', 'mother_of')
          `).bind(...g1Ids).all();
          const g1ById = new Map(gen1Nodes.map(n => [String(n.id), n]));
          const missingBirthIds = [];
          const missingByParent = [];
          for (const rel of (g1RelRes.results || [])) {
            const pNode = g1ById.get(String(rel.from_entry_id));
            if (!pNode || rel.to_entry_type !== 'birth') continue;
            const gid = String(rel.to_entry_id);
            const ex = pNode.children.find(c => String(c.id) === gid);
            if (ex) {
              ex.confirmedRelation = true;
              ex.relationStatus = rel.relation_status || 'biological';
            } else if (!gen2Seen.has(gid)) {
              gen2Seen.add(gid);
              missingBirthIds.push(gid);
              missingByParent.push({ pNode, gid, relStatus: rel.relation_status || 'biological', isMat: rel.relation_type === 'mother_of' });
            }
          }
          if (missingBirthIds.length) {
            const uniqMiss = [...new Set(missingBirthIds)].slice(0, 30);
            const missRows = await db.prepare(`
              SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, marriage_ids
              FROM births WHERE id IN (${uniqMiss.map(() => '?').join(',')})
            `).bind(...uniqMiss).all().then(r => r.results || []);
            const missMap = new Map(missRows.map(r => [String(r.id), r]));
            for (const item of missingByParent) {
              const gc = missMap.get(item.gid);
              if (!gc) continue;
              if (!item.pNode.spouseObj) {
                const cpFirst = item.isMat ? (gc.father_name || '') : (gc.mother_name || '');
                const cpLast = item.isMat ? (gc.surname || '') : (gc.mother_maiden || '');
                if (cpFirst || cpLast) {
                  item.pNode.isFemale = item.isMat;
                  item.pNode.spouse = `${[cpFirst, cpLast].filter(Boolean).join(' ')} (шлюб не знайдено)`.trim();
                  item.pNode.spouseObj = {
                    name: cpFirst, surname: cpLast, birthId: null, birthDate: '', marriageId: null, marriageYear: null,
                    role: item.isMat ? 'groom' : 'bride', village: gc.village || item.pNode.village || '',
                    relationStatus: 'marriage_not_found',
                    _hints: {
                      fatherName: item.isMat ? (gc.ff_name || '') : (gc.mf_name || ''),
                      motherName: item.isMat ? (gc.fm_name || '') : (gc.mm_name || ''),
                      motherMaiden: item.isMat ? (gc.fm_maiden || '') : (gc.mm_maiden || ''),
                      childYear: gc.year || null
                    }
                  };
                }
              }
              const gcNode = {
                id: item.gid, name: gc.name, surname: gc.surname,
                birthDate: gc.birth_date || (gc.year ? String(gc.year) : ''),
                year: gc.year || null, village: gc.village || '',
                spouse: '', spouseMarriageId: null,
                _marriageIds: splitIds(gc.marriage_ids),
                confirmedRelation: true, relationStatus: item.relStatus,
                children: []
              };
              item.pNode.children.push(gcNode);
              allGen2Nodes.push(gcNode);
            }
          }
        } catch (_) {}
      }

      const gcMIdSet = new Set();
      allGen2Nodes.forEach(gc => (gc._marriageIds || []).forEach(x => gcMIdSet.add(x)));
      const gcMIds = [...gcMIdSet].slice(0, 20);
      if (gcMIds.length) {
        const gcMarriages = await db.prepare(`SELECT * FROM marriages WHERE id IN (${gcMIds.map(() => '?').join(',')}) ORDER BY year ASC`).bind(...gcMIds).all().then(r => r.results || []);
        const gcMMap = new Map(gcMarriages.map(m => [String(m.id), m]));
        const marriedGen2 = [];
        for (const gc of allGen2Nodes) {
          const cm = (gc._marriageIds || []).map(id => gcMMap.get(id)).find(Boolean) || null;
          if (cm) {
            const isGr = String(cm.groom_birth_id) === String(gc.id) || (namesMatch(cm.groom_name, gc.name) && surnamesMatch(cm.groom_surname, gc.surname));
            gc.isFemale = !isGr;
            const spName = isGr ? (cm.bride_name || '') : (cm.groom_name || '');
            const spSur = isGr ? (cm.bride_surname || '') : (cm.groom_surname || '');
            gc.spouse = `${spName} ${spSur}${cm.year ? ` (${cm.year})` : ''}`.trim();
            gc.spouseObj = {
              name: spName, surname: spSur,
              birthId: isGr ? (cm.bride_birth_id ? String(cm.bride_birth_id) : null) : (cm.groom_birth_id ? String(cm.groom_birth_id) : null),
              marriageId: String(cm.id),
              marriageYear: cm.year || null,
              role: isGr ? 'bride' : 'groom',
              village: isGr ? (cm.bride_village || gc.village || '') : (cm.groom_village || gc.village || ''),
              relationStatus: 'married'
            };
            gc.spouseMarriageId = String(cm.id);
            const allGcMs = (gc._marriageIds || []).map(id => gcMMap.get(id)).filter(Boolean);
            gc.extraSpousesCount = Math.max(0, allGcMs.length - 1);
            gc._marriage = cm;
            gc._allMarriages = allGcMs.slice(0, 3);
            if (gc._allMarriages.length >= 2) {
              gc.spouses = gc._allMarriages.map(mRow => {
                const isG = namesMatch(mRow.groom_name, gc.name) && (surnamesMatch(mRow.groom_surname, gc.surname) || !surnamesMatch(mRow.bride_surname, gc.surname));
                const sN = isG ? (mRow.bride_name || '') : (mRow.groom_name || '');
                const sS = isG ? (mRow.bride_surname || '') : (mRow.groom_surname || '');
                return {
                  spouseKey: `m:${mRow.id}`,
                  name: sN, surname: sS,
                  birthId: isG ? (mRow.bride_birth_id ? String(mRow.bride_birth_id) : null) : (mRow.groom_birth_id ? String(mRow.groom_birth_id) : null),
                  marriageId: String(mRow.id),
                  marriageYear: mRow.year || null,
                  role: isG ? 'bride' : 'groom',
                  village: isG ? (mRow.bride_village || gc.village || '') : (mRow.groom_village || gc.village || ''),
                  relationStatus: 'married'
                };
              });
            }
            marriedGen2.push(gc);
          }
        }
        const gen3Tasks = [];
        marriedGen2.slice(0, 8).forEach(gc => {
          const mList = (gc._allMarriages && gc._allMarriages.length >= 2) ? gc._allMarriages : [gc._marriage];
          mList.forEach(mRow => gen3Tasks.push({ gc, mRow, spKey: `m:${mRow.id}` }));
        });
        const gen3Lists = await Promise.all(gen3Tasks.map(t => fetchChildrenForMarriage(db, t.mRow, 12)));
        gen3Tasks.forEach((t, idx) => {
          if (!Array.isArray(t.gc.children)) t.gc.children = [];
          const seenGgc = new Set(t.gc.children.map(x => String(x.id)));
          for (const ggc of gen3Lists[idx]) {
            if (seenGgc.has(String(ggc.id))) continue;
            seenGgc.add(String(ggc.id));
            t.gc.children.push({
              id: String(ggc.id), name: ggc.name, surname: ggc.surname,
              birthDate: ggc.birth_date || (ggc.year ? String(ggc.year) : ''),
              year: ggc.year || null, village: ggc.village || '',
              spouseKey: t.spKey,
              children: []
            });
          }
        });
      }

      // Підтягуємо birthId і/або шлюб для ВСІХ партнерів дітей (рівень 1, до 12 на дерево) — v25.31.0
      const gen1RawForSp = new Map((gen1Raw || []).map(ch => [String(ch.id), ch]));
      const spEntriesToResolve = [];
      for (const n of gen1Nodes) {
        const list = Array.isArray(n.spouses) && n.spouses.length ? n.spouses : (n.spouseObj ? [n.spouseObj] : []);
        for (const sp of list) {
          if (sp && (!sp.birthId || !sp.marriageId) && sp.name && sp.surname && spEntriesToResolve.length < 12) {
            spEntriesToResolve.push({ n, sp });
          }
        }
      }
      if (spEntriesToResolve.length) {
        await Promise.all(spEntriesToResolve.map(async ({ n, sp }) => {
          const h = sp._hints || {};
          const estChildYr = h.childYear || (sp.marriageYear ? sp.marriageYear + 2 : (n.year ? n.year + 25 : null));
          let res = null;
          if (!sp.birthId) {
            res = await resolveAncestorBirth(db, vocab, {
              name: sp.name,
              surname: sp.surname,
              fatherName: h.fatherName || '',
              motherName: h.motherName || '',
              motherMaiden: h.motherMaiden || '',
              childYear: estChildYr,
              village: sp.village || n.village || ''
            });
            if (res.birth) {
              sp.birthId = String(res.birth.id);
              sp.birthDate = res.birth.birth_date || (res.birth.year ? String(res.birth.year) : '');
              sp.village = res.birth.village || sp.village;
            }
          }
          if (!sp.marriageId && n.name && n.surname) {
            const spIsGroom = sp.role === 'groom' || (!sp.role && !!n.isFemale);
            const nRaw = gen1RawForSp.get(String(n.id)) || null;
            const nFather = nRaw?.father_name || '';
            const nMotherMaiden = nRaw?.mother_maiden || '';
            const foundSpM = await findMarriageForCouple(db, spIsGroom
              ? {
                  groomName: sp.name, groomSurname: sp.surname,
                  brideName: n.name, brideSurname: n.surname,
                  childYear: h.childYear || null,
                  groomFather: h.fatherName || '', groomMotherMaiden: h.motherMaiden || '',
                  brideFather: nFather, brideMotherMaiden: nMotherMaiden
                }
              : {
                  groomName: n.name, groomSurname: n.surname,
                  brideName: sp.name, brideSurname: sp.surname,
                  childYear: h.childYear || null,
                  groomFather: nFather, groomMotherMaiden: nMotherMaiden,
                  brideFather: h.fatherName || '', brideMotherMaiden: h.motherMaiden || ''
                }
            );
            if (foundSpM && foundSpM.m) {
              const fm = foundSpM.m;
              sp.marriageId = String(fm.id);
              sp.marriageYear = fm.year || null;
              sp.relationStatus = 'married';
              if (!sp.village) sp.village = (spIsGroom ? fm.groom_village : fm.bride_village) || sp.village || '';
              if (!sp.birthId) {
                const mBid = spIsGroom ? fm.groom_birth_id : fm.bride_birth_id;
                if (mBid) {
                  sp.birthId = String(mBid);
                } else {
                  const mAge = parseInt(spIsGroom ? fm.groom_age : fm.bride_age, 10);
                  if (fm.year && !isNaN(mAge) && mAge >= 14 && mAge <= 80) {
                    sp.estBirthYear = Number(fm.year) - mAge;
                    sp.estBirthSource = 'marriage';
                  }
                }
              }
            }
          }
          if (!sp.birthId && !sp.estBirthYear) {
            sp.estBirthYear = estChildYr ? (estChildYr - 23) : (n.year || null);
          }
          if (!sp.birthId && res) {
            sp.candidatesCount = res.candidatesCount || 0;
          }
          delete sp._hints;
        }));
      }
      // Хронологічне сортування шлюбів дитини gen1 + ліміт до 3 у дереві (v25.31.0)
      for (const n of gen1Nodes) {
        const list = Array.isArray(n.spouses) && n.spouses.length ? n.spouses : (n.spouseObj ? [n.spouseObj] : []);
        const minKidYrByKey = new Map();
        for (const gc of (n.children || [])) {
          if (gc.spouseKey && gc.year) {
            const prev = minKidYrByKey.get(gc.spouseKey);
            if (!prev || gc.year < prev) minKidYrByKey.set(gc.spouseKey, gc.year);
          }
        }
        list.sort((a, b) => {
          const ya = Number(a.marriageYear || minKidYrByKey.get(a.spouseKey) || 9999);
          const yb = Number(b.marriageYear || minKidYrByKey.get(b.spouseKey) || 9999);
          return ya - yb;
        });
        n.extraSpousesCount = Math.max(0, list.length - 3);
        n.spouses = list.slice(0, 3);
        n.spouseObj = n.spouses[0] || null;
        if (n.spouseObj) {
          n.spouseMarriageId = n.spouseObj.marriageId || null;
          n.spouse = `${n.spouseObj.name || ''} ${n.spouseObj.surname || ''}${n.spouseObj.marriageYear ? ` (${n.spouseObj.marriageYear})` : ''}`.trim();
        }
      }

      const cleanDesc = gen1Nodes.map(n => ({
        id: n.id, name: n.name, surname: n.surname, birthDate: n.birthDate, year: n.year, village: n.village,
        isFemale: !!n.isFemale, spouse: n.spouse, spouseObj: n.spouseObj || null,
        spouses: (n.spouses || []).map(s => { const { _hints, ...rest } = s; return rest; }),
        extraSpousesCount: n.extraSpousesCount || 0,
        spouseMarriageId: n.spouseMarriageId,
        confirmedRelation: false, relationStatus: '',
        children: n.children.sort((a, b) => (a.year || 9999) - (b.year || 9999)).map(gc => ({
          id: gc.id, name: gc.name, surname: gc.surname, birthDate: gc.birthDate, year: gc.year, village: gc.village,
          isFemale: !!gc.isFemale, spouse: gc.spouse, spouseObj: gc.spouseObj || null, spouseMarriageId: gc.spouseMarriageId,
          spouseKey: gc.spouseKey || null, extraSpousesCount: gc.extraSpousesCount || 0,
          confirmedRelation: !!gc.confirmedRelation, relationStatus: gc.relationStatus || '',
          children: gc.children || []
        }))
      }));

      // Додаємо/позначаємо підтверджених дітей із person_relations (усіх типів: birth, marriage, death, grave, person)
      if (rootConfirmedRels.length) {
        const confKids = rootConfirmedRels.filter(r =>
          r.from_entry_type === rootEntryType && String(r.from_entry_id) === rootEntryId
          && (r.relation_type === 'father_of' || r.relation_type === 'mother_of')
        );
        const descByKey = new Map(cleanDesc.map(d => [`${d.entryType || 'birth'}:${String(d.id)}`, d]));
        for (const ck of confKids) {
          const kidType = String(ck.to_entry_type || 'birth').trim();
          const kidId = String(ck.to_entry_id || '').trim();
          const kidKey = `${kidType}:${kidId}`;
          if (descByKey.has(kidKey)) {
            const ex = descByKey.get(kidKey);
            ex.confirmedRelation = true;
            ex.relationStatus = ck.relation_status || 'biological';
            continue;
          }
          if (kidType === 'birth') {
            const kRow = await db.prepare('SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden FROM births WHERE id = ?').bind(kidId).first();
            if (kRow) {
              gen1Raw.push(kRow);
              const kNode = {
                id: String(kRow.id), entryType: 'birth', name: kRow.name || '', surname: kRow.surname || '',
                birthDate: kRow.birth_date || (kRow.year ? String(kRow.year) : ''),
                year: kRow.year || null, village: kRow.village || '',
                spouse: null, spouseMarriageId: null,
                confirmedRelation: true, relationStatus: ck.relation_status || 'biological',
                children: []
              };
              cleanDesc.push(kNode);
              descByKey.set(kidKey, kNode);
            }
          } else if (kidType === 'marriage') {
            const mRow = await db.prepare('SELECT * FROM marriages WHERE id = ?').bind(kidId).first();
            if (mRow) {
              const lbl = String(ck.to_label || '').toLowerCase();
              const brideMatch = mRow.bride_name && lbl.includes(String(mRow.bride_name).toLowerCase());
              const groomMatch = mRow.groom_name && lbl.includes(String(mRow.groom_name).toLowerCase());
              const isBrideKid = brideMatch && !groomMatch;
              const kName = isBrideKid ? (mRow.bride_name || '') : (mRow.groom_name || '');
              const kSur = isBrideKid ? (mRow.bride_surname || '') : (mRow.groom_surname || '');
              const kVil = isBrideKid ? (mRow.bride_village || '') : (mRow.groom_village || '');
              const kAge = parseAgeYears(isBrideKid ? mRow.bride_age : mRow.groom_age);
              const estYr = (mRow.year && kAge !== null && kAge >= 14 && kAge <= 85) ? (Number(mRow.year) - kAge) : null;
              const kNode = {
                id: String(mRow.id), entryType: 'marriage', entryRole: isBrideKid ? 'bride' : 'groom',
                _coParentName: ck.relation_type === 'father_of'
                  ? (isBrideKid ? (mRow.bride_mother_name || '') : (mRow.groom_mother_name || ''))
                  : (isBrideKid ? (mRow.bride_father_name || '') : (mRow.groom_father_name || '')),
                _coParentSurname: ck.relation_type === 'father_of'
                  ? (isBrideKid ? (mRow.bride_mother_maiden || '') : (mRow.groom_mother_maiden || ''))
                  : (isBrideKid ? (mRow.bride_surname || '') : (mRow.groom_surname || '')),
                _coParentRole: ck.relation_type === 'father_of' ? 'bride' : 'groom',
                name: kName, surname: kSur,
                birthDate: estYr ? `ор. ~${estYr}` : (mRow.year ? `шл. ${mRow.year}` : ''),
                year: estYr || (mRow.year ? Number(mRow.year) - 23 : null),
                village: kVil,
                isFemale: isBrideKid,
                spouse: {
                  role: isBrideKid ? 'groom' : 'bride',
                  birthId: isBrideKid ? (mRow.groom_birth_id || null) : (mRow.bride_birth_id || null),
                  marriageId: String(mRow.id),
                  marriageYear: mRow.year || null,
                  name: isBrideKid ? (mRow.groom_name || '') : (mRow.bride_name || ''),
                  surname: isBrideKid ? (mRow.groom_surname || '') : (mRow.bride_surname || ''),
                  village: isBrideKid ? (mRow.groom_village || '') : (mRow.bride_village || ''),
                  relationStatus: 'married'
                },
                spouseMarriageId: String(mRow.id),
                confirmedRelation: true, relationStatus: ck.relation_status || 'biological',
                children: []
              };
              cleanDesc.push(kNode);
              descByKey.set(kidKey, kNode);
            }
          } else if (kidType === 'death') {
            const dRow = await db.prepare('SELECT id, name, surname, death_date, year, village, age FROM deaths WHERE id = ?').bind(kidId).first();
            if (dRow) {
              const dAge = parseAgeYears(dRow.age);
              const estYr = (dRow.year && dAge !== null && dAge >= 0 && dAge <= 115) ? (Number(dRow.year) - dAge) : null;
              const kNode = {
                id: String(dRow.id), entryType: 'death', name: dRow.name || '', surname: dRow.surname || '',
                birthDate: estYr ? `ор. ~${estYr}` : (dRow.year ? `† ${dRow.year}` : ''),
                year: estYr, village: dRow.village || '',
                spouse: null, spouseMarriageId: null,
                confirmedRelation: true, relationStatus: ck.relation_status || 'biological',
                children: []
              };
              cleanDesc.push(kNode);
              descByKey.set(kidKey, kNode);
            }
          } else if (kidType === 'person') {
            await ensurePersonsSchema(db);
            const pRow = await db.prepare('SELECT id, name, surname, birth_date, birth_year, is_birth_approx, village FROM persons WHERE id = ?').bind(kidId).first();
            if (pRow) {
              const kNode = {
                id: String(pRow.id), entryType: 'person', name: pRow.name || '', surname: pRow.surname || '',
                birthDate: pRow.birth_date || (pRow.birth_year ? (pRow.is_birth_approx ? `ор. ~${pRow.birth_year}` : String(pRow.birth_year)) : ''),
                year: pRow.birth_year || null, village: pRow.village || '',
                spouse: null, spouseMarriageId: null,
                confirmedRelation: true, relationStatus: ck.relation_status || 'biological',
                children: []
              };
              cleanDesc.push(kNode);
              descByKey.set(kidKey, kNode);
            }
          }
        }
        cleanDesc.sort((a, b) => (a.year || 9999) - (b.year || 9999));
      }

      const spouses = marriages.map(m => {
        const rootIsGroom = (birth && String(m.groom_birth_id) === String(birth.id))
          || (entryType === 'marriage' && role === 'groom')
          || (namesMatch(m.groom_name, rootName) && surnamesMatch(m.groom_surname, rootSurname));
        return {
          marriageId: String(m.id),
          marriageDate: m.marriage_date || (m.year ? String(m.year) : ''),
          marriageYear: m.year || null,
          role: rootIsGroom ? 'bride' : 'groom',
          birthId: rootIsGroom ? (m.bride_birth_id || null) : (m.groom_birth_id || null),
          name: rootIsGroom ? m.bride_name : m.groom_name,
          surname: rootIsGroom ? m.bride_surname : m.groom_surname,
          village: rootIsGroom ? m.bride_village : m.groom_village,
          relationType: 'spouse_of',
          relationStatus: 'married',
          eventYear: m.year ? String(m.year) : '',
          confirmedRelation: false,
          note: '',
          _marriage: m,
          _isBride: rootIsGroom
        };
      });

      // Додаємо/збагачуємо підтверджених подружжів та партнерів (включно з розлученими та неодруженими)
      if (rootBirthId && rootConfirmedRels.length) {
        const confSpouses = rootConfirmedRels.filter(r => r.relation_type === 'spouse_of' || r.relation_type === 'partner_of');
        for (const cs of confSpouses) {
          const isFrom = cs.from_entry_type === 'birth' && String(cs.from_entry_id) === rootBirthId;
          const spId = String(isFrom ? cs.to_entry_id : cs.from_entry_id);
          const existing = spouses.find(s => s.birthId && String(s.birthId) === spId);
          if (existing) {
            existing.confirmedRelation = true;
            existing.relationType = cs.relation_type;
            existing.relationStatus = cs.relation_status || existing.relationStatus;
            if (cs.event_year) existing.eventYear = cs.event_year;
            if (cs.note) existing.note = cs.note;
          } else {
            const spRow = await db.prepare('SELECT id, name, surname, birth_date, year, village, house FROM births WHERE id = ?').bind(spId).first();
            if (spRow) {
              spouses.push({
                marriageId: null,
                marriageDate: cs.event_year || '',
                marriageYear: extractYearSimple(cs.event_year) || null,
                role: (() => {
                  const nm = String(spRow.name || '').trim().toLowerCase();
                  const isMaleException = /^(микола|ілля|ілько|лука|сава|кузьма|хома|никита|микита|єрема|олекса|данило|гаврило|михайло|павло|петро|іван|василь|григорій|степан|дмитро|осип|йосип|федір|андрій|теодозій|теодор|матвій|семен|яків|юрій|роман|богдан|володимир|олександр|антон|тарас|ігнатій|гнатій|леон|марко|назар|орест|сильвестр|тимофій|філіп|пилип|ярослав)$/.test(nm);
                  const looksFemale = !isMaleException && /[ая]$/.test(nm);
                  return looksFemale ? 'bride' : 'groom';
                })(),
                birthId: String(spRow.id),
                name: spRow.name || '',
                surname: spRow.surname || '',
                birthDate: spRow.birth_date || (spRow.year ? String(spRow.year) : ''),
                year: spRow.year || null,
                village: spRow.village || '',
                house: spRow.house || '',
                relationType: cs.relation_type,
                relationStatus: cs.relation_status || (cs.relation_type === 'partner_of' ? 'unmarried_partners' : 'married'),
                eventYear: cs.event_year || '',
                confirmedRelation: true,
                note: cs.note || '',
                _marriage: null,
                _isBride: false
              });
            }
          }
        }
      }

      // Зіставлення кожної дитини з її справжнім другим із батьків (навіть якщо у root було кілька шлюбів!)
      // Якщо другий із батьків відсутній у spouses (шлюб не зберігся в marriages) — додаємо його як окреме подружжя.
      const gen1RawById = new Map((gen1Raw || []).map(ch => [String(ch.id), ch]));
      const rootLooksFemale = (() => {
        if (entryType === 'marriage' && role === 'bride') return true;
        if (entryType === 'marriage' && role === 'groom') return false;
        if (inferredChildrenRole === 'mother') return true;
        if (inferredChildrenRole === 'father') return false;
        if (spouses.some(s => s.role === 'groom')) return true;
        if (spouses.some(s => s.role === 'bride')) return false;
        const nm = String(rootName || '').trim().toLowerCase();
        const isMaleExc = /^(микола|ілля|ілько|лука|сава|кузьма|хома|никита|микита|єрема|олекса|данило|гаврило|михайло|павло|петро|іван|василь|григорій|степан|дмитро|осип|йосип|федір|андрій|теодозій|теодор|матвій|семен|яків|юрій|роман|богдан|володимир|олександр|антон|тарас|ігнатій|гнатій|леон|марко|назар|орест|сильвестр|тимофій|філіп|пилип|ярослав)$/.test(nm);
        return !isMaleExc && /[ая]$/.test(nm);
      })();

      // Підтягуємо підтвердженого другого з батьків із person_relations для кожної дитини 1-го рівня
      const kidOtherParentRel = new Map();
      if (cleanDesc.length) {
        try {
          await ensureRelationsTable(db);
          const oppRelType = rootLooksFemale ? 'father_of' : 'mother_of';
          const kidIdsByType = { birth: [], marriage: [], death: [], person: [] };
          for (const d of cleanDesc) {
            const kt = d.entryType || 'birth';
            if (kidIdsByType[kt]) kidIdsByType[kt].push(String(d.id));
          }
          const kClauses = [];
          const kBinds = [];
          for (const [kt, ids] of Object.entries(kidIdsByType)) {
            if (!ids.length) continue;
            kClauses.push(`(to_entry_type = ? AND to_entry_id IN (${ids.map(() => '?').join(',')}))`);
            kBinds.push(kt, ...ids);
          }
          if (kClauses.length) {
            const oppRes = await db.prepare(`
              SELECT from_entry_type, from_entry_id, from_label, to_entry_type, to_entry_id
              FROM person_relations
              WHERE status = 'approved' AND relation_type = ? AND (${kClauses.join(' OR ')})
              ORDER BY confirm_count DESC, id ASC
            `).bind(oppRelType, ...kBinds).all();
            for (const r of (oppRes.results || [])) {
              const kk = `${r.to_entry_type}:${r.to_entry_id}`;
              if (!kidOtherParentRel.has(kk)) kidOtherParentRel.set(kk, r);
            }
          }
        } catch (_) {}
      }

      const coGroups = new Map();
      const kidCoInfo = new Map();
      for (const d of cleanDesc) {
        const kt = d.entryType || 'birth';
        const kk = `${kt}:${String(d.id)}`;
        const raw = kt === 'birth' ? gen1RawById.get(String(d.id)) : null;
        let cName = d._coParentName || (raw ? (rootLooksFemale ? String(raw.father_name || '').trim() : String(raw.mother_name || '').trim()) : '');
        let cSur = d._coParentSurname || (raw ? (rootLooksFemale ? String(raw.surname || '').trim() : String(raw.mother_maiden || '').trim()) : '');
        let cBirthId = null;
        const opp = kidOtherParentRel.get(kk);
        if (opp && opp.from_entry_type === 'birth' && opp.from_entry_id) {
          cBirthId = String(opp.from_entry_id);
        }
        if (opp && !cName && opp.from_label) {
          const parts = String(opp.from_label).trim().split(/\s+/);
          if (parts.length >= 2) {
            cName = parts[0];
            cSur = parts.slice(1).join(' ');
          }
        }
        if (cBirthId || cName || cSur) {
          kidCoInfo.set(kk, { birthId: cBirthId, name: cName, surname: cSur });
          // Перевіряємо, чи вже є таке подружжя в spouses (спочатку точний збіг, потім контекстно-захищений близький — v25.32.0)
          const cFather = raw ? (rootLooksFemale ? (raw.ff_name || '') : (raw.mf_name || '')) : '';
          const cMotherMaiden = raw ? (rootLooksFemale ? (raw.fm_maiden || '') : (raw.mm_maiden || '')) : '';
          const matchedExisting = spouses.find(s =>
            (cBirthId && s.birthId && String(s.birthId) === cBirthId) ||
            (cName && cSur && namesMatch(s.name, cName) && surnamesMatch(s.surname, cSur))
          ) || spouses.find(s => {
            if (!cName || !cSur || !s.name || !s.surname) return false;
            if (!namesNearMatch(s.name, cName) || !surnamesMatch(s.surname, cSur)) return false;
            if (s.marriageYear && d.year && Number(d.year) < Number(s.marriageYear) - 1) return false;
            const sm = s._marriage;
            if (sm) {
              const sF = s._isBride ? (sm.bride_father_name || '') : (sm.groom_father_name || '');
              const sMm = s._isBride ? (sm.bride_mother_maiden || '') : (sm.groom_mother_maiden || '');
              if (cFather && sF && !namesNearMatch(cFather, sF)) return false;
              if (cMotherMaiden && sMm && !surnamesMatch(cMotherMaiden, sMm)) return false;
            }
            return true;
          });
          if (!matchedExisting) {
            const gKey = cBirthId ? `bid:${cBirthId}` : `${normPhonetic(cName)}|${surnameStem(cSur)}`;
            if (!coGroups.has(gKey)) {
              coGroups.set(gKey, {
                birthId: cBirthId,
                name: cName,
                surname: cSur,
                count: 0,
                fatherName: raw ? (rootLooksFemale ? (raw.ff_name || '') : (raw.mf_name || '')) : '',
                motherName: raw ? (rootLooksFemale ? (raw.fm_name || '') : (raw.mm_name || '')) : '',
                motherMaiden: raw ? (rootLooksFemale ? (raw.fm_maiden || '') : (raw.mm_maiden || '')) : '',
                childYear: d.year || null,
                village: d.village || rootVillage || ''
              });
            }
            const grp = coGroups.get(gKey);
            grp.count += 1;
            if (!grp.birthId && cBirthId) grp.birthId = cBirthId;
            if (d.year && (!grp.childYear || d.year < grp.childYear)) grp.childYear = d.year;
          }
        }
      }

      // Додаємо виявлених других батьків (напр. першу дружину без запису шлюбу в базі) до spouses
      const sortedGroups = [...coGroups.values()].sort((a, b) => (a.childYear || 9999) - (b.childYear || 9999)).slice(0, 6);
      for (const grp of sortedGroups) {
        let sb = null;
        let spCandCount = 0;
        if (grp.birthId) {
          sb = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(grp.birthId)).first();
        }
        if (!sb && grp.name && grp.surname) {
          const resolved = await resolveAncestorBirth(db, vocab, {
            name: grp.name, surname: grp.surname,
            fatherName: grp.fatherName, motherName: grp.motherName, motherMaiden: grp.motherMaiden,
            childYear: grp.childYear, village: grp.village
          });
          sb = resolved.birth || null;
          spCandCount = resolved.candidatesCount || 0;
        }
        // Повторна перевірка, чи не збігається знайдений birthId із вже наявним у spouses
        if (sb && spouses.some(s => s.birthId && String(s.birthId) === String(sb.id))) continue;
        // v25.30.2: шукаємо спільний шлюб пари в marriages (напр. коли в чоловіка немає births, але є шлюб + канонічна картка)
        let matchedCoupleM = null;
        if (rootName && rootSurname && (sb?.name || grp.name) && (sb?.surname || grp.surname)) {
          const spN = sb?.name || grp.name;
          const spS = sb?.surname || grp.surname;
          const rootF = birth?.father_name || ancestors?.father?.name || '';
          const rootMm = birth?.mother_maiden || ancestors?.mother?.surname || '';
          const foundM = await findMarriageForCouple(db, rootLooksFemale
            ? {
                groomName: spN, groomSurname: spS,
                brideName: rootName, brideSurname: rootSurname,
                childYear: grp.childYear,
                groomFather: grp.fatherName, groomMotherMaiden: grp.motherMaiden,
                brideFather: rootF, brideMotherMaiden: rootMm
              }
            : {
                groomName: rootName, groomSurname: rootSurname,
                brideName: spN, brideSurname: spS,
                childYear: grp.childYear,
                groomFather: rootF, groomMotherMaiden: rootMm,
                brideFather: grp.fatherName, brideMotherMaiden: grp.motherMaiden
              });
          const hasSimultaneousMarriageConflict = Boolean(
            foundM?.usedNearName && foundM?.m?.year &&
            spouses.some(s => s.marriageYear && Math.abs(Number(s.marriageYear) - Number(foundM.m.year)) <= 2)
          );
          if (foundM?.m && !seenM.has(String(foundM.m.id)) && !hasSimultaneousMarriageConflict) {
            matchedCoupleM = foundM.m;
            seenM.add(String(matchedCoupleM.id));
            // Якщо у знайденому шлюбі прив'язаний birth_id партнера, а sb ще не було — підтягуємо
            const spBidFromM = rootLooksFemale ? matchedCoupleM.groom_birth_id : matchedCoupleM.bride_birth_id;
            if (!sb && spBidFromM) {
              sb = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(spBidFromM).trim()).first().catch(() => null);
            }
          }
        }
        const mSpAge = matchedCoupleM ? parseAgeYears(rootLooksFemale ? matchedCoupleM.groom_age : matchedCoupleM.bride_age) : null;
        const estSpFromM = (matchedCoupleM?.year && mSpAge !== null && mSpAge >= 14 && mSpAge <= 85) ? (Number(matchedCoupleM.year) - mSpAge) : null;
        const estSpBirthYr = sb?.year
          ? null
          : (estSpFromM || (grp.childYear ? (grp.childYear - 23) : (birth?.year ? (birth.year + (rootLooksFemale ? -3 : 3)) : null)));
        spouses.push({
          marriageId: matchedCoupleM ? String(matchedCoupleM.id) : null,
          marriageDate: matchedCoupleM?.marriage_date || '',
          marriageYear: matchedCoupleM?.year || null,
          role: rootLooksFemale ? 'groom' : 'bride',
          birthId: sb ? String(sb.id) : null,
          name: sb?.name || grp.name,
          surname: sb?.surname || grp.surname,
          birthDate: sb?.birth_date || (sb?.year ? String(sb.year) : ''),
          year: sb?.year || null,
          estBirthYear: estSpBirthYr,
          candidatesCount: spCandCount,
          village: sb?.village || (matchedCoupleM ? (rootLooksFemale ? matchedCoupleM.groom_village : matchedCoupleM.bride_village) : '') || grp.village || '',
          house: sb?.house || (matchedCoupleM ? (rootLooksFemale ? matchedCoupleM.groom_house : matchedCoupleM.bride_house) : '') || '',
          relationType: 'spouse_of',
          relationStatus: matchedCoupleM ? 'married' : 'marriage_not_found',
          eventYear: matchedCoupleM?.year ? String(matchedCoupleM.year) : '',
          confirmedRelation: Boolean(grp.birthId),
          note: matchedCoupleM
            ? 'Шлюб знайдено за збігом обох подружжів та батьків'
            : 'Взято з метрики народження дитини (запис про шлюб у базі відсутній)',
          _marriage: matchedCoupleM || null,
          _isBride: !rootLooksFemale,
          _sortYear: grp.childYear ? (grp.childYear - 1) : 9999,
          _inferredParents: (grp.fatherName || grp.motherName || grp.motherMaiden)
            ? { fatherName: grp.fatherName, motherName: grp.motherName, motherMaiden: grp.motherMaiden, childYear: sb?.year || (grp.childYear ? grp.childYear - 25 : null), village: sb?.village || grp.village || '' }
            : null
        });
      }

      // v25.64.2: Додаємо схвалені ручні шлюби (прямі та зворотні) у spouses дерева
      try {
        if (!canonicalBundle) {
          const resPid = await resolveCanonicalPersonId(db, entryType, entryId, role || '').catch(() => null);
          if (resPid) canonicalBundle = await loadCanonicalPersonBundle(db, resPid).catch(() => null);
        }
        const manualMarrEvs = (canonicalBundle?.events || []).filter(ev => ev.event_type === 'marriage');
        const rootGender = String(canonicalPerson?.gender || '').toUpperCase();
        const rootIsFem = rootGender === 'F' ? true : (rootGender === 'M' ? false : Boolean(rootLooksFemale));
        for (const ev of manualMarrEvs) {
          let metaObj = {};
          if (ev.meta_json) { try { metaObj = JSON.parse(ev.meta_json) || {}; } catch (_) {} }
          if (metaObj.isEnrichment && marriages.length) continue;
          const spObj = ev.spouse_person || null;
          const descSpM = String(ev.description || '').match(/(?:Подружжя|Spouse|Małżonek):\s*([^(;]+)/i);
          const spFullRaw = String(ev.spouse_name_resolved || (spObj ? `${spObj.name || ''} ${spObj.surname || ''}`.trim() : '') || metaObj.spouse_name || (descSpM ? descSpM[1].trim() : '')).trim();
          if (!spFullRaw && !spObj) continue;
          let spFirst = spObj?.name || '';
          let spLast = spObj?.surname || '';
          if (!spFirst && spFullRaw) {
            const parts = spFullRaw.split(/\s+/).filter(Boolean);
            spFirst = parts[0] || '';
            spLast = parts.slice(1).join(' ');
          }
          const mYr = ev.event_year ? Number(ev.event_year) : null;
          const dupExists = spouses.some(s => {
            if (spObj?.id && s.personId && Number(s.personId) === Number(spObj.id)) return true;
            if (spFirst && spLast && namesMatch(s.name, spFirst) && surnamesMatch(s.surname, spLast)) {
              if (!mYr || !s.marriageYear || Math.abs(Number(s.marriageYear) - mYr) <= 3) return true;
            }
            return false;
          });
          if (dupExists) continue;
          // If linked to a canonical person in DB, also resolve their primary birthId so tree loads their ancestors!
          let spBirthId = null;
          let spBirthDate = '';
          let spBirthYear = spObj?.birth_year || null;
          let spVillage = spObj?.village || ev.place || '';
          if (spObj?.id) {
            const spSrc = await db.prepare(`SELECT entry_id FROM person_sources WHERE person_id = ? AND entry_type = 'birth' AND status = 'approved' LIMIT 1`).bind(spObj.id).first().catch(() => null);
            if (spSrc?.entry_id) {
              spBirthId = String(spSrc.entry_id);
              const spBRow = await db.prepare('SELECT birth_date, year, village FROM births WHERE id = ?').bind(spBirthId).first().catch(() => null);
              if (spBRow) {
                spBirthDate = spBRow.birth_date || (spBRow.year ? String(spBRow.year) : '');
                if (spBRow.year) spBirthYear = Number(spBRow.year);
                if (spBRow.village) spVillage = spBRow.village;
              }
            }
          }
          const spRole = rootIsFem ? 'groom' : 'bride';
          spouses.push({
            personId: spObj?.id ? Number(spObj.id) : null,
            birthId: spBirthId,
            marriageId: null,
            role: spRole,
            name: spFirst || spFullRaw,
            surname: spLast || '',
            birthDate: spBirthDate,
            year: spBirthYear,
            village: spVillage,
            marriageYear: mYr,
            marriageDate: ev.event_date || (mYr ? String(mYr) : ''),
            eventYear: mYr ? String(mYr) : '',
            isManualMarriage: true,
            manualSpouseLinked: Boolean(spObj?.id),
            relationType: 'spouse_of',
            relationStatus: 'manual_marriage',
            confirmedRelation: false,
            note: 'Внесено вручну (ручний шлюб)',
            _marriage: null,
            _isBride: spRole === 'bride',
            _sortYear: mYr || 9998
          });
        }
      } catch (_) {}

      // Сортуємо подружжів хронологічно (перший шлюб / найраніші діти — першими)
      if (spouses.length > 1) {
        spouses.sort((a, b) => (a.marriageYear || a._sortYear || 9999) - (b.marriageYear || b._sortYear || 9999));
      }

      // Прив'язуємо кожну дитину 1-го рівня до точного індексу її другого з батьків (spouseIdx)
      for (const d of cleanDesc) {
        const kk = `${d.entryType || 'birth'}:${String(d.id)}`;
        const info = kidCoInfo.get(kk);
        if (info && spouses.length) {
          let idx = spouses.findIndex(s =>
            (info.birthId && s.birthId && String(s.birthId) === info.birthId) ||
            (info.name && info.surname && namesMatch(s.name, info.name) && surnamesMatch(s.surname, info.surname))
          );
          if (idx < 0 && info.name && info.surname) {
            idx = spouses.findIndex(s =>
              s.name && s.surname && namesNearMatch(s.name, info.name) && surnamesMatch(s.surname, info.surname) &&
              (!s.marriageYear || !d.year || Number(d.year) >= Number(s.marriageYear) - 1)
            );
          }
          d.spouseIdx = idx;
        } else if (spouses.length === 1 && !(d.entryType === 'person' && !kidOtherParentRel.has(kk))) {
          d.spouseIdx = 0;
        } else if (d.entryType === 'person' && !kidOtherParentRel.has(kk)) {
          d.unknownPartner = true;
        }
        delete d._coParentName;
        delete d._coParentSurname;
        delete d._coParentRole;
      }

      // Записуємо кількість дітей для кожного подружжя (для зручного бейджа в перемикачі)
      spouses.forEach((sp, idx) => {
        sp.childrenCount = cleanDesc.filter(d => d.spouseIdx === idx).length;
        delete sp._sortYear;
      });

      // Будуємо власне дерево предків для кожного чоловіка/дружини/партнера (до 3 поколінь вверх!)
      await Promise.all(spouses.slice(0, 4).map(async (sp) => {
        let spAnc = { father: null, mother: null };
        let spBirth = null;
        if (sp.birthId) {
          spBirth = await db.prepare('SELECT * FROM births WHERE id = ?').bind(String(sp.birthId)).first();
          if (spBirth) {
            sp.birthDate = sp.birthDate || spBirth.birth_date || (spBirth.year ? String(spBirth.year) : '');
            sp.year = sp.year || spBirth.year || null;
            sp.village = sp.village || spBirth.village || '';
            sp.house = sp.house || spBirth.house || '';
            if (!sp.deathDate) {
              const sdm = await loadDeathMapForBirths(db, [spBirth]);
              const sdi = sdm.get(String(spBirth.id));
              if (sdi?.deathDate) sp.deathDate = sdi.deathDate;
            }
          }
          const spRels = await loadApprovedRelationsForBirth(db, String(sp.birthId));
          const spConfF = spRels.find(r => r.to_entry_type === 'birth' && String(r.to_entry_id) === String(sp.birthId) && r.relation_type === 'father_of');
          const spConfM = spRels.find(r => r.to_entry_type === 'birth' && String(r.to_entry_id) === String(sp.birthId) && r.relation_type === 'mother_of');
          const spVis = new Set([String(sp.birthId)]);
          const [cf, cm] = await Promise.all([
            spConfF ? buildConfirmedAncestorNode(db, vocab, spConfF.from_entry_id, 'Батько', spConfF.relation_status, 1, 3, spVis) : Promise.resolve(null),
            spConfM ? buildConfirmedAncestorNode(db, vocab, spConfM.from_entry_id, 'Мати', spConfM.relation_status, 1, 3, spVis) : Promise.resolve(null)
          ]);
          if (cf) spAnc.father = cf;
          if (cm) spAnc.mother = cm;
        }
        if (spBirth && (!spAnc.father || !spAnc.mother) && (spBirth.father_name || spBirth.mother_name || spBirth.mother_maiden)) {
          const [fb, mb] = await Promise.all([
            (!spAnc.father && spBirth.father_name) ? buildAncestorBranch(db, vocab, {
              label: 'Батько', name: spBirth.father_name, surname: spBirth.surname,
              fatherName: spBirth.ff_name || '', motherName: spBirth.fm_name || '', motherMaiden: spBirth.fm_maiden || '',
              childYear: spBirth.year || null, village: spBirth.village || '', isMother: false
            }, 1, 3) : Promise.resolve(null),
            (!spAnc.mother && (spBirth.mother_name || spBirth.mother_maiden)) ? buildAncestorBranch(db, vocab, {
              label: 'Мати', name: spBirth.mother_name, surname: spBirth.mother_maiden,
              fatherName: spBirth.mf_name || '', motherName: spBirth.mm_name || '', motherMaiden: spBirth.mm_maiden || '',
              childYear: spBirth.year || null, village: spBirth.village || '', isMother: true
            }, 1, 3) : Promise.resolve(null)
          ]);
          if (fb && !spAnc.father) spAnc.father = fb;
          if (mb && !spAnc.mother) spAnc.mother = mb;
        }
        if ((!spAnc.father || !spAnc.mother) && sp._marriage) {
          const m = sp._marriage;
          const isSpBride = sp._isBride;
          const sf = String(isSpBride ? (m.bride_father_name || '') : (m.groom_father_name || '')).trim();
          const sm = String(isSpBride ? (m.bride_mother_name || '') : (m.groom_mother_name || '')).trim();
          const smm = String(isSpBride ? (m.bride_mother_maiden || '') : (m.groom_mother_maiden || '')).trim();
          const estYr = sp.year || (m.year ? m.year - 23 : null);
          const [fb, mb] = await Promise.all([
            (!spAnc.father && sf) ? buildAncestorBranch(db, vocab, {
              label: 'Батько', name: sf, surname: sp.surname || '', childYear: estYr, village: sp.village || '', isMother: false
            }, 1, 2) : Promise.resolve(null),
            (!spAnc.mother && (sm || smm)) ? buildAncestorBranch(db, vocab, {
              label: 'Мати', name: sm, surname: smm, childYear: estYr, village: sp.village || '', isMother: true
            }, 1, 2) : Promise.resolve(null)
          ]);
          if (fb && !spAnc.father) {
            fb.inferredSource = 'marriage';
            fb.inferredSourceLabel = 'зі шлюбу';
            if (fb.edgeProvenance && fb.edgeProvenance.level === 'unlinked') {
              fb.edgeProvenance = {
                level: 'unlinked',
                code: '?',
                label: 'Зі шлюбу (без картки)',
                score: 0,
                detail: 'Ім’я взято із запису про шлюб, але окрему картку народження в базі не прив’язано.'
              };
            }
            spAnc.father = fb;
          }
          if (mb && !spAnc.mother) {
            mb.inferredSource = 'marriage';
            mb.inferredSourceLabel = 'зі шлюбу';
            if (mb.edgeProvenance && mb.edgeProvenance.level === 'unlinked') {
              mb.edgeProvenance = {
                level: 'unlinked',
                code: '?',
                label: 'Зі шлюбу (без картки)',
                score: 0,
                detail: 'Ім’я взято із запису про шлюб, але окрему картку народження в базі не прив’язано.'
              };
            }
            spAnc.mother = mb;
          }
        }
        if (!spBirth && sp._inferredParents && (!spAnc.father || !spAnc.mother)) {
          const ip = sp._inferredParents;
          const [fb, mb] = await Promise.all([
            (!spAnc.father && ip.fatherName) ? buildAncestorBranch(db, vocab, { label: 'Батько', name: ip.fatherName, surname: sp.surname, childYear: ip.childYear, village: ip.village, isMother: false }, 1, 3) : Promise.resolve(null),
            (!spAnc.mother && (ip.motherName || ip.motherMaiden)) ? buildAncestorBranch(db, vocab, { label: 'Мати', name: ip.motherName, surname: ip.motherMaiden, childYear: ip.childYear, village: ip.village, isMother: true }, 1, 3) : Promise.resolve(null)
          ]);
          if (fb && !spAnc.father) spAnc.father = fb;
          if (mb && !spAnc.mother) spAnc.mother = mb;
        }
        if (spAnc.father && spAnc.mother) {
          await enrichAncestorCoupleViaMarriage(db, vocab, spAnc.father, spAnc.mother, 1, 3);
        }
        sp.ancestors = spAnc;
        // v25.28 + v25.30.2: Інші шлюби активного партнера (резолвимо sp.personId заздалегідь, щоб підтягнути всі його шлюби)
        sp.otherMarriages = [];
        try {
          const otherMMap = new Map();
          const spRole = sp.role === 'bride' ? 'bride' : 'groom';
          if (sp.marriageId) seenM.add(String(sp.marriageId));
          if (!sp.personId) {
            if (sp.birthId) {
              const pr = await db.prepare("SELECT COALESCE(p.merged_into_id, ps.person_id) AS person_id FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id WHERE ps.entry_type = 'birth' AND ps.entry_id = ? AND ps.status = 'approved' LIMIT 1")
                .bind(String(sp.birthId)).first().catch(() => null);
              if (pr?.person_id) sp.personId = String(pr.person_id);
            } else if (sp.marriageId) {
              const pr = await db.prepare("SELECT COALESCE(p.merged_into_id, ps.person_id) AS person_id FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id WHERE ps.entry_type = 'marriage' AND ps.entry_id = ? AND ps.entry_role = ? AND ps.status = 'approved' LIMIT 1")
                .bind(String(sp.marriageId), spRole).first().catch(() => null);
              if (pr?.person_id) sp.personId = String(pr.person_id);
            }
          }
          if (sp.birthId) {
            const omByB = await db.prepare('SELECT * FROM marriages WHERE groom_birth_id = ? OR bride_birth_id = ? ORDER BY year ASC LIMIT 6')
              .bind(String(sp.birthId), String(sp.birthId)).all().then(r => r.results || []).catch(() => []);
            for (const om of omByB) if (om && !seenM.has(String(om.id))) otherMMap.set(String(om.id), om);
          }
          if (sp.personId) {
            const omSrcs = await db.prepare("SELECT entry_id FROM person_sources WHERE person_id = ? AND entry_type = 'marriage' AND status = 'approved' LIMIT 8")
              .bind(Number(sp.personId)).all().then(r => r.results || []).catch(() => []);
            const needIds = omSrcs.map(x => String(x.entry_id)).filter(x => x && !seenM.has(x) && !otherMMap.has(x));
            if (needIds.length) {
              const omRows = await db.prepare(`SELECT * FROM marriages WHERE id IN (${needIds.map(() => '?').join(',')}) ORDER BY year ASC`)
                .bind(...needIds).all().then(r => r.results || []).catch(() => []);
              for (const om of omRows) if (om && !seenM.has(String(om.id))) otherMMap.set(String(om.id), om);
            }
          }
          if (otherMMap.size === 0 && sp._marriage) {
            const omAuto = await findExtraMarriagesWithoutBirth(db, sp._marriage, {
              entryType: 'marriage',
              role: spRole,
              canonicalPerson: null,
            });
            for (const om of omAuto) if (om && !seenM.has(String(om.id))) otherMMap.set(String(om.id), om);
          }
          const buildOmAncestors = async ({ coBirthRow, omRow, coIsBride, surname, village, estYr, hints }) => {
            const omAnc = { father: null, mother: null };
            try {
              if (coBirthRow && (coBirthRow.father_name || coBirthRow.mother_name || coBirthRow.mother_maiden)) {
                const [fb, mb] = await Promise.all([
                  coBirthRow.father_name ? buildAncestorBranch(db, vocab, {
                    label: 'Батько', name: coBirthRow.father_name, surname: coBirthRow.surname || surname || '',
                    fatherName: coBirthRow.ff_name || '', motherName: coBirthRow.fm_name || '', motherMaiden: coBirthRow.fm_maiden || '',
                    childYear: coBirthRow.year || estYr || null, village: coBirthRow.village || village || '', isMother: false
                  }, 1, 2) : Promise.resolve(null),
                  (coBirthRow.mother_name || coBirthRow.mother_maiden) ? buildAncestorBranch(db, vocab, {
                    label: 'Мати', name: coBirthRow.mother_name || '', surname: coBirthRow.mother_maiden || '',
                    fatherName: coBirthRow.mf_name || '', motherName: coBirthRow.mm_name || '', motherMaiden: coBirthRow.mm_maiden || '',
                    childYear: coBirthRow.year || estYr || null, village: coBirthRow.village || village || '', isMother: true
                  }, 1, 2) : Promise.resolve(null)
                ]);
                if (fb) omAnc.father = fb;
                if (mb) omAnc.mother = mb;
              }
              if ((!omAnc.father || !omAnc.mother) && omRow) {
                const sf = String(coIsBride ? (omRow.bride_father_name || '') : (omRow.groom_father_name || '')).trim();
                const sm = String(coIsBride ? (omRow.bride_mother_name || '') : (omRow.groom_mother_name || '')).trim();
                const smm = String(coIsBride ? (omRow.bride_mother_maiden || '') : (omRow.groom_mother_maiden || '')).trim();
                const [fb, mb] = await Promise.all([
                  (!omAnc.father && sf) ? buildAncestorBranch(db, vocab, {
                    label: 'Батько', name: sf, surname: surname || '', childYear: estYr || null, village: village || '', isMother: false
                  }, 1, 2) : Promise.resolve(null),
                  (!omAnc.mother && (sm || smm)) ? buildAncestorBranch(db, vocab, {
                    label: 'Мати', name: sm, surname: smm, childYear: estYr || null, village: village || '', isMother: true
                  }, 1, 2) : Promise.resolve(null)
                ]);
                if (fb && !omAnc.father) { fb.inferredSource = 'marriage'; fb.inferredSourceLabel = 'зі шлюбу'; omAnc.father = fb; }
                if (mb && !omAnc.mother) { mb.inferredSource = 'marriage'; mb.inferredSourceLabel = 'зі шлюбу'; omAnc.mother = mb; }
              }
              if ((!omAnc.father || !omAnc.mother) && hints) {
                const [fb, mb] = await Promise.all([
                  (!omAnc.father && hints.fatherName) ? buildAncestorBranch(db, vocab, {
                    label: 'Батько', name: hints.fatherName, surname: surname || '', childYear: estYr || null, village: village || '', isMother: false
                  }, 1, 2) : Promise.resolve(null),
                  (!omAnc.mother && (hints.motherName || hints.motherMaiden)) ? buildAncestorBranch(db, vocab, {
                    label: 'Мати', name: hints.motherName || '', surname: hints.motherMaiden || '', childYear: estYr || null, village: village || '', isMother: true
                  }, 1, 2) : Promise.resolve(null)
                ]);
                if (fb && !omAnc.father) omAnc.father = fb;
                if (mb && !omAnc.mother) omAnc.mother = mb;
              }
              if (omAnc.father && omAnc.mother) {
                await enrichAncestorCoupleViaMarriage(db, vocab, omAnc.father, omAnc.mother, 1, 2);
              }
            } catch (_) {}
            return omAnc;
          };
          const otherMList = [...otherMMap.values()].sort((a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999)).slice(0, 4);
          const spKnownMarriageKids = [];
          if (sp.marriageId) {
            for (const ch of (gen1Raw || [])) spKnownMarriageKids.push(ch);
          }
          for (const om of otherMList) {
            const coIsBride = spRole === 'groom';
            const coName = String((coIsBride ? om.bride_name : om.groom_name) || '').trim();
            const coSurname = String((coIsBride ? om.bride_surname : om.groom_surname) || '').trim();
            const coBid = (coIsBride ? om.bride_birth_id : om.groom_birth_id) ? String(coIsBride ? om.bride_birth_id : om.groom_birth_id) : null;
            const coVillage = String((coIsBride ? om.bride_village : om.groom_village) || '').trim();
            const coAge = parseAgeYears(coIsBride ? om.bride_age : om.groom_age);
            const coEstBy = (om.year && coAge !== null && coAge >= 14 && coAge <= 85) ? (Number(om.year) - coAge) : null;
            const [coBirthRow, coPidRow, rawKids] = await Promise.all([
              coBid ? db.prepare('SELECT id, birth_date, year, village, father_name, mother_name, mother_maiden, death_ids FROM births WHERE id = ?').bind(coBid).first().catch(() => null) : Promise.resolve(null),
              coBid
                ? db.prepare("SELECT person_id FROM person_sources WHERE entry_type = 'birth' AND entry_id = ? AND status = 'approved' LIMIT 1").bind(coBid).first().catch(() => null)
                : db.prepare("SELECT person_id FROM person_sources WHERE entry_type = 'marriage' AND entry_id = ? AND entry_role = ? AND status = 'approved' LIMIT 1").bind(String(om.id), coIsBride ? 'bride' : 'groom').first().catch(() => null),
              fetchChildrenForMarriage(db, om, 18).catch(() => []),
            ]);
            const kidIds = rawKids.map(k => String(k.id)).filter(Boolean);
            const kidPidMap = new Map();
            if (kidIds.length) {
              const kpRows = await db.prepare(`SELECT entry_id, person_id FROM person_sources WHERE entry_type = 'birth' AND status = 'approved' AND entry_id IN (${kidIds.map(() => '?').join(',')})`)
                .bind(...kidIds).all().then(r => r.results || []).catch(() => []);
              for (const kp of kpRows) kidPidMap.set(String(kp.entry_id), String(kp.person_id));
            }
            const spParentEvalObj = {
              birthId: spBirth ? String(spBirth.id) : (sp.birthId || null),
              marriageId: String(om.id),
              year: spBirth?.year || sp.year || null,
              deathDate: sp.deathDate || '',
              fatherName: spBirth?.father_name || (coIsBride ? om.groom_father_name : om.bride_father_name) || '',
              motherName: spBirth?.mother_name || (coIsBride ? om.groom_mother_name : om.bride_mother_name) || '',
              motherMaiden: spBirth?.mother_maiden || (coIsBride ? om.groom_mother_maiden : om.bride_mother_maiden) || ''
            };
            const coParentEvalObj = {
              birthId: coBirthRow ? String(coBirthRow.id) : (coBid || null),
              marriageId: String(om.id),
              year: coBirthRow?.year || null,
              deathDate: '',
              fatherName: coBirthRow?.father_name || (coIsBride ? om.bride_father_name : om.groom_father_name) || '',
              motherName: coBirthRow?.mother_name || (coIsBride ? om.bride_mother_name : om.groom_mother_name) || '',
              motherMaiden: coBirthRow?.mother_maiden || (coIsBride ? om.bride_mother_maiden : om.groom_mother_maiden) || ''
            };
            const spLbl = `${sp.name || ''} ${sp.surname || ''}`.trim();
            const coLbl = `${coName} ${coSurname}`.trim();
            const coKids = rawKids.map(k => {
              const evSp = evaluateParentChildEdge(spParentEvalObj, k, { isMother: !coIsBride, hasMarriage: true });
              const evCo = evaluateParentChildEdge(coParentEvalObj, k, { isMother: coIsBride, hasMarriage: true });
              const combinedProv = coIsBride
                ? combineCoupleChildEdge(evSp, evCo, spLbl, coLbl)
                : combineCoupleChildEdge(evCo, evSp, coLbl, spLbl);
              return {
                id: String(k.id),
                personId: kidPidMap.get(String(k.id)) || null,
                name: k.name || '',
                surname: k.surname || '',
                birthDate: k.birth_date || (k.year ? String(k.year) : ''),
                year: k.year || null,
                village: k.village || '',
                children: [],
                edgeProvenance: combinedProv,
              };
            });
            const firstRawK = rawKids[0] || null;
            const omAnc = await buildOmAncestors({
              coBirthRow,
              omRow: om,
              coIsBride,
              surname: coSurname,
              village: coBirthRow?.village || coVillage,
              estYr: coBirthRow?.year || coEstBy || (om.year ? om.year - 23 : null),
              hints: firstRawK ? {
                fatherName: coIsBride ? (firstRawK.mf_name || '') : (firstRawK.ff_name || ''),
                motherName: coIsBride ? (firstRawK.mm_name || '') : (firstRawK.fm_name || ''),
                motherMaiden: coIsBride ? (firstRawK.mm_maiden || '') : (firstRawK.fm_maiden || '')
              } : null
            });
            sp.otherMarriages.push({
              marriageId: String(om.id),
              ancestors: omAnc,
              marriageDate: om.marriage_date || (om.year ? String(om.year) : ''),
              marriageYear: om.year || null,
              role: coIsBride ? 'bride' : 'groom',
              birthId: coBid,
              personId: coPidRow?.person_id ? String(coPidRow.person_id) : null,
              name: coName,
              surname: coSurname,
              birthDate: coBirthRow?.birth_date || (coBirthRow?.year ? String(coBirthRow.year) : ''),
              estBirthYear: !coBirthRow ? coEstBy : null,
              village: coBirthRow?.village || coVillage,
              relationType: 'spouse_of',
              relationStatus: 'married',
              eventYear: om.year ? String(om.year) : '',
              confirmedRelation: false,
              childrenCount: coKids.length,
              edgeProvenance: {
                level: 'metric',
                code: 'М',
                label: 'З метрики шлюбу',
                detail: `Прямий запис у книзі шлюбів #${om.id}${om.marriage_date ? ` (${om.marriage_date})` : (om.year ? ` (${om.year} р.)` : '')}.`,
              },
              children: coKids,
            });
            for (const rk of rawKids) spKnownMarriageKids.push(rk);
          }
          // v25.30.6: Пошук "безшлюбних" інших союзів активного партнера через метрики дітей (births)
          // Запускаємо лише коли в root немає власних інших шлюбів (spouses.length === 1) і в партнера є запис народження з батьками
          if (spouses.length === 1 && sp.otherMarriages.length < 4 && spBirth && spBirth.name && spBirth.surname && (spBirth.father_name || spBirth.mother_maiden)) {
            const spIsBride = spRole === 'bride';
            const sExpSp = expandTerms([spBirth.surname], 'surname', 'variants', vocab, 12);
            const nExpSp = expandTerms([spBirth.name], 'name', 'variants', vocab, 12);
            if (sExpSp.values.length && nExpSp.values.length) {
              const minYSp = spBirth.year ? spBirth.year + 14 : 1750;
              const maxYSp = spBirth.year ? spBirth.year + 60 : 1945;
              const bSp = [];
              const spKidRows = spIsBride
                ? await db.prepare(`SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden FROM births WHERE ${buildInClause('mother_maiden', sExpSp.values, bSp)} AND ${buildInClause('mother_name', nExpSp.values, bSp)} AND year >= ? AND year <= ? ORDER BY year ASC LIMIT 35`)
                    .bind(...bSp, minYSp, maxYSp).all().then(r => r.results || []).catch(() => [])
                : await db.prepare(`SELECT id, name, surname, birth_date, year, village, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden FROM births WHERE ${buildInClause('surname', sExpSp.values, bSp)} AND ${buildInClause('father_name', nExpSp.values, bSp)} AND year >= ? AND year <= ? ORDER BY year ASC LIMIT 35`)
                    .bind(...bSp, minYSp, maxYSp).all().then(r => r.results || []).catch(() => []);

              const knownPartners = [{
                name: rootName || '',
                surname: rootSurname || '',
                fatherName: birth?.father_name || ancestors?.father?.name || (sp._marriage ? (spRole === 'bride' ? sp._marriage.groom_father_name : sp._marriage.bride_father_name) : '') || '',
                motherMaiden: birth?.mother_maiden || ancestors?.mother?.surname || (sp._marriage ? (spRole === 'bride' ? sp._marriage.groom_mother_maiden : sp._marriage.bride_mother_maiden) : '') || '',
                marriageYear: sp.marriageYear || null
              }];
              for (const omEx of sp.otherMarriages) {
                knownPartners.push({
                  name: omEx.name || '',
                  surname: omEx.surname || '',
                  fatherName: '',
                  motherMaiden: '',
                  marriageYear: omEx.marriageYear || null
                });
              }
              const isKnownPartner = (cName, cSur, chRow) => knownPartners.some(kp => {
                if (!kp.name || !kp.surname || !surnamesMatch(cSur, kp.surname)) return false;
                if (namesMatch(cName, kp.name)) return true;
                if (!namesNearMatch(cName, kp.name)) return false;
                if (kp.marriageYear && chRow?.year && Number(chRow.year) < Number(kp.marriageYear) - 1) return false;
                const chCoF = chRow ? (spIsBride ? (chRow.ff_name || '') : (chRow.mf_name || '')) : '';
                const chCoMm = chRow ? (spIsBride ? (chRow.fm_maiden || '') : (chRow.mm_maiden || '')) : '';
                if (kp.fatherName && chCoF && !namesNearMatch(chCoF, kp.fatherName)) return false;
                if (kp.motherMaiden && chCoMm && !surnamesMatch(chCoMm, kp.motherMaiden)) return false;
                return true;
              });
              const parseDaySp = (ds) => {
                const m = String(ds || '').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
                if (!m) return null;
                return Math.floor(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) / 86400000);
              };
              const mSpansSp = new Map();
              for (const mk of spKnownMarriageKids) {
                const pNam = spIsBride ? (mk.father_name || '') : (mk.mother_name || '');
                const pSur = spIsBride ? (mk.surname || '') : (mk.mother_maiden || '');
                const yr = Number(mk.year || 0);
                if (yr && (pNam || pSur)) {
                  const fk = `${pSur.toLowerCase()}|${pNam.toLowerCase()}`;
                  const span = mSpansSp.get(fk) || { min: yr, max: yr, sur: pSur, fn: pNam };
                  if (yr < span.min) span.min = yr;
                  if (yr > span.max) span.max = yr;
                  mSpansSp.set(fk, span);
                }
              }
              const spDeathMap = await loadDeathMapForBirths(db, [spBirth]);
              const spDeathInfo = spDeathMap.get(String(spBirth.id)) || null;
              const spMotherMaidenIsMarried = Boolean(spBirth.mother_maiden && spBirth.surname && surnamesMatch(spBirth.mother_maiden, spBirth.surname));
              const coGroupsSp = new Map();
              for (const ch of spKidRows) {
                if (String(ch.id) === String(spBirth.id)) continue;
                if (isDeadBeforeChild(spDeathInfo, ch.year, ch.birth_date, spIsBride)) {
                  const spOwnerIdx = spouses.indexOf(sp);
                  pushExcluded({
                    ownerKey: spOwnerIdx >= 0 ? `spouse:${spOwnerIdx}` : 'spouse:0',
                    ownerName: `${sp.name || ''} ${sp.surname || ''}`.trim(),
                    ownerBirthId: sp.birthId ? String(sp.birthId) : '',
                    ownerPersonId: sp.personId ? String(sp.personId) : '',
                    role: 'child', roleLabel: 'Дитина', relType: spIsBride ? 'mother_of' : 'father_of',
                    entryType: 'birth', id: String(ch.id), name: ch.name || '', surname: ch.surname || '',
                    birthDate: ch.birth_date || (ch.year ? String(ch.year) : ''), year: ch.year || null, village: ch.village || '',
                    reasonCode: 'death_conflict', reasonBadge: 'Конфлікт смерті',
                    reasonDetail: `Народження ${ch.birth_date || ch.year || '?'} після смерті ${spIsBride ? 'матері' : 'батька'} (${spDeathInfo?.deathDate || spDeathInfo?.deathYear || '?'}).`
                  });
                  continue;
                }
                const coFirst = String(spIsBride ? (ch.father_name || '') : (ch.mother_name || '')).trim();
                const coLast = String(spIsBride ? (ch.surname || '') : (ch.mother_maiden || '')).trim();
                if (!coFirst || !coLast) continue;
                if (isKnownPartner(coFirst, coLast, ch)) continue;

                let gpBothOk = false;
                if (spIsBride) {
                  const mmOk = spBirth.mother_maiden && ch.mm_maiden ? surnamesMatch(ch.mm_maiden, spBirth.mother_maiden) : null;
                  let mfOk = spBirth.father_name && ch.mf_name ? namesMatch(ch.mf_name, spBirth.father_name) : null;
                  let mmNameOk = spBirth.mother_name && ch.mm_name ? namesMatch(ch.mm_name, spBirth.mother_name) : null;
                  if (mmOk === true) {
                    if (mfOk === true && mmNameOk === false && namesNearMatch(ch.mm_name, spBirth.mother_name)) mmNameOk = true;
                    else if (mmNameOk === true && mfOk === false && namesNearMatch(ch.mf_name, spBirth.father_name)) mfOk = true;
                  }
                  if (mfOk === false || mmNameOk === false) continue;
                  if (mmOk === false && !(spMotherMaidenIsMarried && mfOk === true && mmNameOk !== false)) continue;
                  if (!(mfOk === true || mmOk === true)) continue;
                  gpBothOk = (mfOk === true && mmOk === true);
                } else {
                  const fmOk = spBirth.mother_maiden && ch.fm_maiden ? surnamesMatch(ch.fm_maiden, spBirth.mother_maiden) : null;
                  let ffOk = spBirth.father_name && ch.ff_name ? namesMatch(ch.ff_name, spBirth.father_name) : null;
                  let fmNameOk = spBirth.mother_name && ch.fm_name ? namesMatch(ch.fm_name, spBirth.mother_name) : null;
                  if (fmOk === true) {
                    if (ffOk === true && fmNameOk === false && namesNearMatch(ch.fm_name, spBirth.mother_name)) fmNameOk = true;
                    else if (fmNameOk === true && ffOk === false && namesNearMatch(ch.ff_name, spBirth.father_name)) ffOk = true;
                  }
                  if (ffOk === false || fmNameOk === false) continue;
                  if (fmOk === false && !(spMotherMaidenIsMarried && ffOk === true && fmNameOk !== false)) continue;
                  if (!(ffOk === true || fmOk === true)) continue;
                  gpBothOk = (ffOk === true && fmOk === true);
                }

                // Захист від тезок: для матері < 240 днів або перетин активного шлюбу; для чоловіка перетин активного шлюбу без збігу обох діда й баби
                let conflict = false;
                if (spIsBride) {
                  const chDay = parseDaySp(ch.birth_date);
                  for (const mk of spKnownMarriageKids) {
                    if (surnamesMatch(coLast, mk.surname) && namesMatch(coFirst, mk.father_name)) continue;
                    const mkDay = parseDaySp(mk.birth_date);
                    if (chDay !== null && mkDay !== null && Math.abs(chDay - mkDay) < 240) {
                      conflict = true;
                      break;
                    }
                  }
                }
                if (!conflict && ch.year) {
                  const cy = Number(ch.year);
                  for (const span of mSpansSp.values()) {
                    if (surnamesMatch(coLast, span.sur) && namesMatch(coFirst, span.fn)) continue;
                    if (span.max > span.min && cy >= span.min && cy <= span.max) {
                      if (spIsBride || !gpBothOk) {
                        conflict = true;
                        break;
                      }
                    }
                  }
                }
                if (conflict) continue;

                // Групуємо дітей за другим із батьків
                let gKey = null;
                for (const [k, g] of coGroupsSp.entries()) {
                  if (namesNearMatch(g.name, coFirst) && surnamesMatch(g.surname, coLast)) { gKey = k; break; }
                }
                if (!gKey) {
                  gKey = `${coLast.toLowerCase()}|${coFirst.toLowerCase()}`;
                  coGroupsSp.set(gKey, { name: coFirst, surname: coLast, kids: [] });
                }
                coGroupsSp.get(gKey).kids.push(ch);
              }

              const extraGroups = [...coGroupsSp.values()].slice(0, Math.max(0, 4 - sp.otherMarriages.length));
              for (const g of extraGroups) {
                g.kids.sort((a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999));
                const firstK = g.kids[0];
                const minKYr = Number(firstK?.year || 0) || null;
                const hintF = spIsBride ? (firstK?.ff_name || '') : (firstK?.mf_name || '');
                const hintM = spIsBride ? (firstK?.fm_name || '') : (firstK?.mm_name || '');
                const hintMm = spIsBride ? (firstK?.fm_maiden || '') : (firstK?.mm_maiden || '');
                const coRes = await resolveAncestorBirth(db, vocab, {
                  name: g.name,
                  surname: g.surname,
                  fatherName: hintF,
                  motherName: hintM,
                  motherMaiden: hintMm,
                  childYear: minKYr,
                  village: firstK?.village || sp.village || ''
                });
                const coB = coRes?.birth || null;
                const kidIdsSp = g.kids.map(k => String(k.id)).filter(Boolean);
                const [coPidRow, kpRowsSp] = await Promise.all([
                  coB?.id
                    ? db.prepare("SELECT COALESCE(p.merged_into_id, ps.person_id) AS person_id FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id WHERE ps.entry_type = 'birth' AND ps.entry_id = ? AND ps.status = 'approved' LIMIT 1").bind(String(coB.id)).first().catch(() => null)
                    : Promise.resolve(null),
                  kidIdsSp.length
                    ? db.prepare(`SELECT ps.entry_id, COALESCE(p.merged_into_id, ps.person_id) AS person_id FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id WHERE ps.entry_type = 'birth' AND ps.status = 'approved' AND ps.entry_id IN (${kidIdsSp.map(() => '?').join(',')})`).bind(...kidIdsSp).all().then(r => r.results || []).catch(() => [])
                    : Promise.resolve([])
                ]);
                const kidPidMapSp = new Map(kpRowsSp.map(kp => [String(kp.entry_id), String(kp.person_id)]));
                const spParentObjU = {
                  birthId: spBirth ? String(spBirth.id) : null,
                  marriageId: null,
                  year: spBirth?.year || null,
                  deathDate: spDeathInfo?.deathDate || sp.deathDate || '',
                  deathYear: spDeathInfo?.deathYear || null,
                  fatherName: spBirth?.father_name || '',
                  motherName: spBirth?.mother_name || '',
                  motherMaiden: spBirth?.mother_maiden || ''
                };
                const coParentObjU = coB ? {
                  birthId: String(coB.id),
                  marriageId: null,
                  year: coB.year || null,
                  deathDate: coRes?.deathDate || '',
                  fatherName: coB.father_name || '',
                  motherName: coB.mother_name || '',
                  motherMaiden: coB.mother_maiden || ''
                } : null;
                const spLblU = `${sp.name || ''} ${sp.surname || ''}`.trim();
                const coLblU = `${g.name || ''} ${g.surname || ''}`.trim();
                const coKidsSp = g.kids.map(k => {
                  const evSp = evaluateParentChildEdge(spParentObjU, k, { isMother: spIsBride, hasMarriage: false });
                  const evCo = evaluateParentChildEdge(coParentObjU, k, { isMother: !spIsBride, hasMarriage: false });
                  const combinedProv = spIsBride
                    ? combineCoupleChildEdge(evCo, evSp, coLblU, spLblU)
                    : combineCoupleChildEdge(evSp, evCo, spLblU, coLblU);
                  return {
                    id: String(k.id),
                    personId: kidPidMapSp.get(String(k.id)) || null,
                    name: k.name || '',
                    surname: k.surname || '',
                    birthDate: k.birth_date || (k.year ? String(k.year) : ''),
                    year: k.year || null,
                    village: k.village || '',
                    children: [],
                    edgeProvenance: combinedProv,
                  };
                });
                const coAncU = await buildOmAncestors({
                  coBirthRow: coB,
                  omRow: null,
                  coIsBride: !spIsBride,
                  surname: g.surname,
                  village: coB?.village || firstK?.village || sp.village || '',
                  estYr: coB?.year || (minKYr ? minKYr - 24 : null),
                  hints: { fatherName: hintF, motherName: hintM, motherMaiden: hintMm }
                });
                sp.otherMarriages.push({
                  marriageId: null,
                  ancestors: coAncU,
                  marriageDate: '',
                  marriageYear: null,
                  role: spIsBride ? 'groom' : 'bride',
                  birthId: coB ? String(coB.id) : null,
                  personId: coPidRow?.person_id ? String(coPidRow.person_id) : null,
                  name: g.name,
                  surname: g.surname,
                  birthDate: coB?.birth_date || (coB?.year ? String(coB.year) : ''),
                  estBirthYear: !coB && minKYr ? (minKYr - 24) : null,
                  candidatesCount: !coB ? (coRes?.candidatesCount || 0) : 0,
                  village: coB?.village || firstK?.village || sp.village || '',
                  relationType: 'spouse_of',
                  relationStatus: 'marriage_not_found',
                  eventYear: '',
                  confirmedRelation: false,
                  childrenCount: coKidsSp.length,
                  edgeProvenance: {
                    level: 'inferred',
                    code: '?',
                    label: 'За метриками дітей',
                    detail: `Союз відновлено за метриками спільних дітей (${coKidsSp.length}); запис про шлюб у базі не знайдено.`,
                  },
                  children: coKidsSp,
                });
              }
              sp.otherMarriages.sort((a, b) => {
                const ya = Number(a.marriageYear || a.children?.[0]?.year || 9999);
                const yb = Number(b.marriageYear || b.children?.[0]?.year || 9999);
                return ya - yb;
              });
            }
          }
        } catch (_) {}
        delete sp._marriage;
        delete sp._isBride;
      }));

      const spMaxDepth = spouses.length && spouses[0].ancestors
        ? Math.max(measureAncestorDepth(spouses[0].ancestors.father), measureAncestorDepth(spouses[0].ancestors.mother))
        : 0;
      const depthUp = Math.max(measureAncestorDepth(ancestors.father), measureAncestorDepth(ancestors.mother), spMaxDepth);
      const depthDown = measureDescendantDepth(cleanDesc);

      // Походження зв'язків (edgeProvenance) для подружжя та нащадків (v23.3)
      for (const sp of spouses) {
        if (sp.confirmedRelation) {
          sp.edgeProvenance = {
            level: 'verified',
            code: '✓',
            label: 'Підтверджено вручну',
            detail: `Подружній зв’язок підтверджено модератором${sp.eventYear ? ` (${sp.eventYear} р.)` : ''}.`
          };
        } else if (sp.marriageId) {
          sp.edgeProvenance = {
            level: 'metric',
            code: 'М',
            label: 'З метрики шлюбу',
            detail: `Прямий запис у книзі шлюбів #${sp.marriageId}${sp.marriageDate ? ` (${sp.marriageDate})` : (sp.marriageYear ? ` (${sp.marriageYear} р.)` : '')}.`
          };
        } else if (sp.relationStatus === 'marriage_not_found') {
          sp.edgeProvenance = {
            level: 'inferred',
            code: '?',
            label: 'Виведено за дітьми',
            detail: 'Окремого запису про шлюб у базі немає — партнера визначено за записами народжень спільних дітей із перевіркою дідів.'
          };
        } else {
          sp.edgeProvenance = {
            level: 'auto',
            code: '~',
            label: 'Автозбіг',
            detail: 'Подружній зв’язок визначено алгоритмічно за збігом імен та дат.'
          };
        }
      }
      const rootConfChildIds = new Set(
        (rootConfirmedRels || [])
          .filter(rel => rel.to_entry_type === 'birth' && (rel.relation_type === 'father_of' || rel.relation_type === 'mother_of'))
          .map(rel => String(rel.to_entry_id))
      );
      for (const ch of (cleanDesc || [])) {
        if (rootConfChildIds.has(String(ch.id))) ch.confirmedRelation = true;
      }
      // Правила автоматичної верифікації зв'язків «батьки → дитина» (v25.22: стоп-правила + критерії А / Б / В)
      const ruleGen1RawById = new Map((gen1Raw || []).map(r => [String(r.id), r]));
      const normRuleTxt = (s) => String(s || '').trim().toLowerCase().replace(/['’`\-]/g, '');
      const rootIsMother = Boolean(role === 'bride' || (spouses.length && spouses[0].role === 'groom'));
      const rootBirthYr = birth?.year ? Number(birth.year) : (canonicalPerson?.birth_year ? Number(canonicalPerson.birth_year) : (rootEstBirthYear ? Number(rootEstBirthYear) : null));
      const rootDeathYr = death0?.year ? Number(death0.year) : (canonicalPerson?.death_year ? Number(canonicalPerson.death_year) : null);
      const rootVillagesSet = new Set([
        normRuleTxt(birth?.village),
        normRuleTxt(canonicalPerson?.village),
        ...(marriages || []).flatMap(m => [normRuleTxt(m.groom_village), normRuleTxt(m.bride_village)])
      ].filter(Boolean));
      const rootHousesSet = new Set([
        String(birth?.house || '').trim(),
        String(canonicalPerson?.house || '').trim(),
        ...(marriages || []).flatMap(m => [String(m.groom_house || '').trim(), String(m.bride_house || '').trim()])
      ].filter(Boolean));

      let ownFatherName = birth?.father_name || '';
      let ownMotherName = birth?.mother_name || '';
      let ownMotherMaiden = birth?.mother_maiden || '';
      if (!ownFatherName && marriages && marriages.length) {
        const m0 = marriages[0];
        if (!rootIsMother) {
          ownFatherName = m0.groom_father_name || '';
          ownMotherName = m0.groom_mother_name || '';
          ownMotherMaiden = m0.groom_mother_maiden || '';
        } else {
          ownFatherName = m0.bride_father_name || '';
          ownMotherName = m0.bride_mother_name || '';
          ownMotherMaiden = m0.bride_mother_maiden || '';
        }
      }

      const confirmedHouses = [];
      const pendingB2Checks = [];
      const pendingGen1 = [];

      for (const d of (cleanDesc || [])) {
        if (d.confirmedRelation) {
          d.edgeProvenance = {
            level: 'verified',
            code: '✓',
            label: 'Підтверджено вручну',
            detail: 'Батьківство підтверджено дослідником та схвалено модератором.'
          };
          const cb = ruleGen1RawById.get(String(d.id));
          if (cb && cb.village && cb.house && cb.year && cb.father_name && cb.mother_name && cb.mother_maiden) {
            confirmedHouses.push({ v: normRuleTxt(cb.village), h: String(cb.house).trim(), y: Number(cb.year), fn: cb.father_name, mn: cb.mother_name, mm: cb.mother_maiden });
          }
          continue;
        }
        const cb = ruleGen1RawById.get(String(d.id));
        if (!cb) {
          d.edgeProvenance = {
            level: 'auto',
            code: '~',
            label: 'Ймовірний зв’язок',
            detail: 'Дитину підтягнуто алгоритмічно — варто перевірити запис.'
          };
          continue;
        }
        const cy = cb.year ? Number(cb.year) : (d.year ? Number(d.year) : null);
        const cVil = normRuleTxt(cb.village || d.village);
        const cHouse = String(cb.house || '').trim();
        const cFn = cb.father_name || '';
        const cMn = cb.mother_name || '';
        const cMm = cb.mother_maiden || '';
        const cSur = cb.surname || d.surname || '';

        // 1. Жорсткі стоп-правила
        let vetoReason = '';
        if (rootBirthYr && cy) {
          const diff = cy - rootBirthYr;
          if (rootIsMother && (diff < 14 || diff > 50)) vetoReason = `вік матері ${diff} р.`;
          else if (!rootIsMother && (diff < 15 || diff > 68)) vetoReason = `вік батька ${diff} р.`;
        }
        if (!vetoReason && rootDeathYr && cy) {
          if (rootIsMother && cy > rootDeathYr) vetoReason = `мати померла (${rootDeathYr}) до народження (${cy})`;
          else if (!rootIsMother && cy > rootDeathYr + 1) vetoReason = `батько помер (${rootDeathYr}) до народження (${cy})`;
        }
        const cGpF = rootIsMother ? (cb.mf_name || '') : (cb.ff_name || '');
        const cGpM = rootIsMother ? (cb.mm_name || '') : (cb.fm_name || '');
        const cGpMm = rootIsMother ? (cb.mm_maiden || '') : (cb.fm_maiden || '');
        let gpMatch = false;
        let gpConflict = false;
        if (ownFatherName && cGpF) {
          const fOk = namesMatch(ownFatherName, cGpF);
          const mOk = (!ownMotherName || !cGpM) || namesMatch(ownMotherName, cGpM);
          const mmOk = (!ownMotherMaiden || !cGpMm) || surnamesMatch(ownMotherMaiden, cGpMm);
          if (fOk && mOk && mmOk) gpMatch = true;
          else if (!fOk || (ownMotherMaiden && cGpMm && !mmOk)) gpConflict = true;
        }
        if (!vetoReason && gpConflict) {
          vetoReason = `розбіжність дідів (${ownFatherName} vs ${cGpF})`;
        }
        if (vetoReason) {
          d.edgeProvenance = {
            level: 'auto',
            code: '~',
            label: 'Потребує перевірки',
            detail: `Автоматичне підтвердження заблоковано: ${vetoReason}.`
          };
          continue;
        }

        const hasBothParents = Boolean(cFn && cMn && cMm);
        let matchedM = null;
        for (const m of (marriages || [])) {
          const my = m.year ? Number(m.year) : null;
          if (my && cy && (cy < my - 1 || cy > my + 30)) continue;
          const gOk = namesMatch(m.groom_name, cFn) && surnamesMatch(m.groom_surname, cSur);
          const bOk = namesMatch(m.bride_name, cMn) && surnamesMatch(m.bride_surname, cMm);
          if (gOk && bOk) { matchedM = m; break; }
        }
        const addrMatch = Boolean(cVil && rootVillagesSet.has(cVil) && cHouse && rootHousesSet.has(cHouse));

        // 2. Критерій А: Збіг 3 поколінь (батьки + діди/баби)
        if (gpMatch && hasBothParents) {
          d.edgeProvenance = {
            level: 'verified',
            code: '✓',
            label: 'Вірний зв’язок (3 покоління)',
            detail: `Автоматично підтверджено: збіг обох батьків та діда/баби (${cGpF}${cGpM ? ' і ' + cGpM : ''}) у метриці народження.`
          };
          if (cVil && cHouse && cy) confirmedHouses.push({ v: cVil, h: cHouse, y: cy, fn: cFn, mn: cMn, mm: cMm });
          continue;
        }

        // 3. Критерій Б1: Підтверджений шлюб + обидва батьки + той самий будинок
        if (matchedM && hasBothParents && addrMatch) {
          d.edgeProvenance = {
            level: 'verified',
            code: '✓',
            label: 'Вірний зв’язок (шлюб + адреса)',
            detail: `Автоматично підтверджено: шлюб${matchedM.year ? ` ${matchedM.year} р.` : ''}, збіг обох батьків і буд. №${cHouse}.`
          };
          if (cVil && cHouse && cy) confirmedHouses.push({ v: cVil, h: cHouse, y: cy, fn: cFn, mn: cMn, mm: cMm });
          continue;
        }

        // Кандидат на Критерій Б2 (унікальна пара в селі ±25 р.) або Критерій В (кластер будинку)
        if (matchedM && hasBothParents && matchedM.year) {
          pendingB2Checks.push({ d, cb, matchedM, cy, cVil, cHouse, cFn, cMn, cMm, cSur });
        } else {
          pendingGen1.push({ d, cb, matchedM, cy, cVil, cHouse, cFn, cMn, cMm });
        }
      }

      // Критерій Б2: перевіряємо унікальність шлюбної пари в селі (±25 р.) одним швидким запитом на пару
      if (pendingB2Checks.length) {
        const uniqCache = new Map();
        for (const item of pendingB2Checks) {
          const m = item.matchedM;
          const my = Number(m.year);
          const key = `${normRuleTxt(m.groom_name)}|${normRuleTxt(m.groom_surname)}|${normRuleTxt(m.bride_name)}|${normRuleTxt(m.bride_surname)}|${my}`;
          let isUnique = uniqCache.get(key);
          if (isUnique === undefined) {
            try {
              const gStem = String(m.groom_surname || '').trim().slice(0, 5);
              const bStem = String(m.bride_surname || '').trim().slice(0, 5);
              const rows = await db.prepare(
                `SELECT id, groom_name, groom_surname, bride_name, bride_surname FROM marriages
                 WHERE year BETWEEN ? AND ? AND groom_surname LIKE ? AND bride_surname LIKE ? LIMIT 10`
              ).bind(my - 25, my + 25, `${gStem}%`, `${bStem}%`).all();
              const sameCouples = (rows.results || []).filter(r =>
                String(r.id) !== String(m.id)
                && namesMatch(r.groom_name, m.groom_name) && surnamesMatch(r.groom_surname, m.groom_surname)
                && namesMatch(r.bride_name, m.bride_name) && surnamesMatch(r.bride_surname, m.bride_surname)
              );
              isUnique = sameCouples.length === 0;
            } catch (_) {
              isUnique = false;
            }
            uniqCache.set(key, isUnique);
          }
          if (isUnique) {
            item.d.edgeProvenance = {
              level: 'verified',
              code: '✓',
              label: 'Вірний зв’язок (унікальна пара)',
              detail: `Автоматично підтверджено: шлюб ${my} р., збіг обох батьків і відсутність пар-тезок у базі (±25 р.).`
            };
            if (item.cVil && item.cHouse && item.cy) {
              confirmedHouses.push({ v: item.cVil, h: item.cHouse, y: item.cy, fn: item.cFn, mn: item.cMn, mm: item.cMm });
            }
          } else {
            pendingGen1.push(item);
          }
        }
      }

      // Критерій В: кластер братів/сестер у тому ж будинку (±20 р.)
      for (const item of pendingGen1) {
        const { d, cy, cVil, cHouse, cFn, cMn, cMm, matchedM } = item;
        const hasBothParents = Boolean(cFn && cMn && cMm);
        const clusterHit = hasBothParents && cVil && cHouse && cy && confirmedHouses.some(h =>
          h.v === cVil && h.h === cHouse && Math.abs(cy - h.y) <= 20
          && namesMatch(h.fn, cFn) && namesMatch(h.mn, cMn) && surnamesMatch(h.mm, cMm)
        );
        if (clusterHit) {
          d.edgeProvenance = {
            level: 'verified',
            code: '✓',
            label: 'Вірний зв’язок (дім сім’ї)',
            detail: `Автоматично підтверджено: спільний буд. №${cHouse} та повний збіг обох батьків із підтвердженою дитиною цієї пари.`
          };
        } else {
          const reason = !cMm
            ? 'У метриці не вказано дівоче прізвище матері — варто перевірити скан.'
            : (matchedM
              ? 'У базі є можливі тезки або інший номер будинку — варто звірити запис.'
              : 'Окремого запису про шлюб і збігу дідів не знайдено — ймовірний автозбіг за іменами батьків.');
          d.edgeProvenance = {
            level: 'auto',
            code: '~',
            label: 'Ймовірний зв’язок',
            detail: reason
          };
        }
      }

      // v25.35.0: Двостороннє узгодження edgeProvenance (Варіант А: max + обидва батьки в detail) для дітей 1-го рівня
      const rootShortLabel = `${rootName || ''} ${rootSurname || ''}`.trim();
      for (const d of (cleanDesc || [])) {
        const cb = ruleGen1RawById.get(String(d.id));
        if (!cb || !d.edgeProvenance) continue;
        const sp = (d.spouseIdx !== undefined && d.spouseIdx >= 0 && spouses[d.spouseIdx]) ? spouses[d.spouseIdx] : null;
        if (!sp) continue;
        const rootEv = {
          level: d.edgeProvenance.level,
          code: d.edgeProvenance.code,
          label: d.edgeProvenance.label,
          short: d.edgeProvenance.level === 'verified'
            ? '✓ підтверджено по 3 поколіннях'
            : (d.edgeProvenance.level === 'metric' ? 'М з метрики шлюбу/народження' : (d.edgeProvenance.level === 'unlinked' ? '? без картки в базі' : '~ потребує перевірки')),
          detail: d.edgeProvenance.detail
        };
        const spParentObj = (sp.birthId || sp.marriageId) ? {
          birthId: sp.birthId || null,
          marriageId: sp.marriageId || null,
          year: sp.year || null,
          deathDate: sp.deathDate || '',
          fatherName: sp.ancestors?.father?.name || '',
          motherName: sp.ancestors?.mother?.name || '',
          motherMaiden: sp.ancestors?.mother?.surname || ''
        } : null;
        const spEv = evaluateParentChildEdge(spParentObj, cb, {
          isMother: !rootIsMother,
          hasMarriage: Boolean(sp.marriageId)
        });
        const spLabel = `${sp.name || ''} ${sp.surname || ''}`.trim();
        d.edgeProvenance = rootIsMother
          ? combineCoupleChildEdge(spEv, rootEv, spLabel, rootShortLabel)
          : combineCoupleChildEdge(rootEv, spEv, rootShortLabel, spLabel);
      }

      // v25.35.0: Єдина глобальна оцінка для онуків/правнуків (2–3 рівні вниз)
      const markSubDescProv = (nodes, parentNode = null) => {
        const parentRaw = parentNode ? gen1RawLookup.get(String(parentNode.id)) : null;
        const parentDeath = parentNode ? gen1DeathMap.get(String(parentNode.id)) : null;
        const pIsMother = Boolean(parentNode?.isFemale);
        const parentEvalBase = parentRaw ? {
          birthId: String(parentRaw.id),
          marriageId: parentNode?._marriage ? String(parentNode._marriage.id) : null,
          year: parentRaw.year || null,
          deathDate: parentDeath?.deathDate || '',
          deathYear: parentDeath?.deathYear || null,
          fatherName: parentRaw.father_name || '',
          motherName: parentRaw.mother_name || '',
          motherMaiden: parentRaw.mother_maiden || ''
        } : null;
        const parentLabel = parentNode ? `${parentNode.name || ''} ${parentNode.surname || ''}`.trim() : '';
        for (const d of (nodes || [])) {
          const gcRaw = gen2RawById.get(String(d.id)) || null;
          if (d.confirmedRelation) {
            d.edgeProvenance = {
              level: 'verified',
              code: '✓',
              label: 'Підтверджено вручну',
              detail: 'Батьківство підтверджено дослідником та схвалено модератором.'
            };
          } else if (parentEvalBase && gcRaw) {
            const spObj = (parentNode?.spouses || []).find(s => s.spouseKey && s.spouseKey === d.spouseKey) || parentNode?.spouseObj || null;
            const hasM = Boolean(spObj?.marriageId);
            const evP = evaluateParentChildEdge(parentEvalBase, gcRaw, { isMother: pIsMother, hasMarriage: hasM });
            const spEvalObj = (spObj && (spObj.birthId || spObj.marriageId)) ? {
              birthId: spObj.birthId || null,
              marriageId: spObj.marriageId || null,
              year: spObj.year || null,
              fatherName: spObj._hints?.fatherName || '',
              motherName: spObj._hints?.motherName || '',
              motherMaiden: spObj._hints?.motherMaiden || ''
            } : null;
            const evSp = evaluateParentChildEdge(spEvalObj, gcRaw, { isMother: !pIsMother, hasMarriage: hasM });
            const spLbl = spObj ? `${spObj.name || ''} ${spObj.surname || ''}`.trim() : '';
            d.edgeProvenance = pIsMother
              ? combineCoupleChildEdge(evSp, evP, spLbl, parentLabel)
              : combineCoupleChildEdge(evP, evSp, parentLabel, spLbl);
          } else if (d.spouseObj && d.spouseObj.marriageId) {
            d.edgeProvenance = {
              level: 'metric',
              code: 'М',
              label: 'З метрики народження',
              detail: 'У записі народження дитини збігаються імена обох батьків та дівоче прізвище матері.'
            };
          } else {
            d.edgeProvenance = {
              level: 'auto',
              code: '~',
              label: 'Ймовірний зв’язок',
              detail: 'Автозбіг за батьками у таблиці народжень — варто звірити номер будинку на скані.'
            };
          }
          if (d.children && d.children.length) markSubDescProv(d.children, d);
        }
      };
      for (const d of (cleanDesc || [])) {
        if (d.children && d.children.length) markSubDescProv(d.children, d);
      }

      // Універсальна звірка підтверджених зв'язків (person_relations) для ВСЬОГО видимого дерева:
      // root, ancestors (будь-яка глибина), spouses[].ancestors та descendants.
      try {
        await ensureRelationsTable(db);
        const nodeKeys = (n) => {
          const ks = [];
          if (!n) return ks;
          if (n.birthId) ks.push(`birth:${String(n.birthId).trim()}`);
          if (n.marriageId) ks.push(`marriage:${String(n.marriageId).trim()}`);
          return ks;
        };
        const allKeySet = new Set();
        const addKey = (k) => { if (k && k.includes(':') && !k.endsWith(':')) allKeySet.add(k); };
        const collectAncKeys = (node) => {
          if (!node) return;
          nodeKeys(node).forEach(addKey);
          collectAncKeys(node.father);
          collectAncKeys(node.mother);
        };
        const collectDescKeys = (list) => {
          for (const d of (list || [])) {
            if (d.id) addKey(`birth:${String(d.id).trim()}`);
            if (d.marriageId) addKey(`marriage:${String(d.marriageId).trim()}`);
            if (d.spouse?.birthId) addKey(`birth:${String(d.spouse.birthId).trim()}`);
            if (d.spouse?.marriageId) addKey(`marriage:${String(d.spouse.marriageId).trim()}`);
            if (d.children?.length) collectDescKeys(d.children);
          }
        };

        addKey(`${birth ? 'birth' : entryType}:${birth ? String(birth.id) : String(entryId || '')}`);
        marriages.forEach(m => { if (m?.id) addKey(`marriage:${String(m.id)}`); });
        collectAncKeys(ancestors.father);
        collectAncKeys(ancestors.mother);
        for (const sp of spouses) {
          if (sp.birthId) addKey(`birth:${String(sp.birthId)}`);
          if (sp.marriageId) addKey(`marriage:${String(sp.marriageId)}`);
          collectAncKeys(sp.ancestors?.father);
          collectAncKeys(sp.ancestors?.mother);
        }
        collectDescKeys(cleanDesc);

        const allIdsByType = { birth: new Set(), marriage: new Set(), death: new Set(), grave: new Set(), person: new Set() };
        for (const k of allKeySet) {
          const [t, id] = k.split(':');
          if (allIdsByType[t] && id) allIdsByType[t].add(id);
        }

        const orClauses = [];
        const orBinds = [];
        for (const [t, idSet] of Object.entries(allIdsByType)) {
          const ids = Array.from(idSet).slice(0, 150);
          if (!ids.length) continue;
          const ph = ids.map(() => '?').join(',');
          orClauses.push(`(to_entry_type = ? AND to_entry_id IN (${ph}))`);
          orBinds.push(t, ...ids);
          orClauses.push(`(from_entry_type = ? AND from_entry_id IN (${ph}))`);
          orBinds.push(t, ...ids);
        }

        if (orClauses.length) {
          const relRes = await db.prepare(`
            SELECT * FROM person_relations
            WHERE status = 'approved' AND (${orClauses.join(' OR ')})
            ORDER BY confirm_count DESC, id ASC
          `).bind(...orBinds).all();
          const allApprovedRels = relRes.results || [];

          if (allApprovedRels.length) {
            const byTo = new Map();
            const pairSet = new Set();
            for (const rel of allApprovedRels) {
              const tk = `${rel.to_entry_type}:${rel.to_entry_id}`;
              if (!byTo.has(tk)) byTo.set(tk, []);
              byTo.get(tk).push(rel);
              pairSet.add(`${rel.from_entry_type}:${rel.from_entry_id}|${rel.relation_type}|${tk}`);
            }

            const makeVerifiedProv = (status) => ({
              level: 'verified',
              code: '✓',
              label: 'Підтверджено',
              score: 100,
              detail: status === 'out_of_wedlock'
                ? 'Підтверджено користувачами / модератором (позашлюбний зв’язок).'
                : (status === 'adoptive'
                    ? 'Підтверджено користувачами / модератором (усиновлення).'
                    : 'Підтверджено користувачами / модератором (біологічний зв’язок).')
            });

            const findParentRel = (keys, relType) => {
              for (const k of keys) {
                const list = byTo.get(k);
                if (!list) continue;
                const hit = list.find(r => r.relation_type === relType);
                if (hit) return hit;
              }
              return null;
            };

            const reconcileAncNode = async (node, level, maxLevel, vis) => {
              if (!node) return;
              const keys = nodeKeys(node);
              const nextVis = new Set(vis);
              if (node.birthId) nextVis.add(String(node.birthId));

              const fRel = findParentRel(keys, 'father_of');
              if (fRel) {
                if (node.father && fRel.from_entry_type === 'birth' && String(node.father.birthId || '') === String(fRel.from_entry_id)) {
                  node.father.matchStatus = 'confirmed';
                  node.father.relationStatus = fRel.relation_status || 'biological';
                  node.father.edgeProvenance = makeVerifiedProv(fRel.relation_status);
                } else if (fRel.from_entry_type === 'birth' && level < maxLevel) {
                  const fLabel = level === 1 ? 'Дід (по батьку)' : 'Прадід';
                  const cf = await buildConfirmedAncestorNode(db, vocab, fRel.from_entry_id, fLabel, fRel.relation_status, level + 1, maxLevel, nextVis);
                  if (cf) {
                    cf.edgeProvenance = makeVerifiedProv(fRel.relation_status);
                    node.father = cf;
                  }
                }
              }

              const mRel = findParentRel(keys, 'mother_of');
              if (mRel) {
                if (node.mother && mRel.from_entry_type === 'birth' && String(node.mother.birthId || '') === String(mRel.from_entry_id)) {
                  node.mother.matchStatus = 'confirmed';
                  node.mother.relationStatus = mRel.relation_status || 'biological';
                  node.mother.edgeProvenance = makeVerifiedProv(mRel.relation_status);
                } else if (mRel.from_entry_type === 'birth' && level < maxLevel) {
                  const mLabel = level === 1 ? 'Баба (по батьку)' : 'Прабаба';
                  const cm = await buildConfirmedAncestorNode(db, vocab, mRel.from_entry_id, mLabel, mRel.relation_status, level + 1, maxLevel, nextVis);
                  if (cm) {
                    cm.edgeProvenance = makeVerifiedProv(mRel.relation_status);
                    node.mother = cm;
                  }
                }
              }

              await Promise.all([
                reconcileAncNode(node.father, level + 1, maxLevel, nextVis),
                reconcileAncNode(node.mother, level + 1, maxLevel, nextVis)
              ]);
            };

            const rootVisSet = new Set(rootBirthId ? [rootBirthId] : []);
            await Promise.all([
              reconcileAncNode(ancestors.father, 1, 3, rootVisSet),
              reconcileAncNode(ancestors.mother, 1, 3, rootVisSet),
              ...spouses.map(async (sp) => {
                if (!sp.ancestors) sp.ancestors = { father: null, mother: null };
                const spVis = new Set(sp.birthId ? [String(sp.birthId)] : []);
                const spWrapper = {
                  birthId: sp.birthId || null,
                  marriageId: sp.marriageId || null,
                  father: sp.ancestors.father || null,
                  mother: sp.ancestors.mother || null
                };
                await reconcileAncNode(spWrapper, 0, 3, spVis);
                sp.ancestors.father = spWrapper.father;
                sp.ancestors.mother = spWrapper.mother;
              })
            ]);

            const reconcileDesc = (list, parentKeys) => {
              for (const d of (list || [])) {
                const dKey = d.id ? `birth:${String(d.id).trim()}` : '';
                if (dKey && parentKeys.length) {
                  const confirmed = parentKeys.some(pk => pairSet.has(`${pk}|father_of|${dKey}`) || pairSet.has(`${pk}|mother_of|${dKey}`));
                  if (confirmed) {
                    d.confirmedRelation = true;
                    d.edgeProvenance = makeVerifiedProv('biological');
                  }
                }
                const nextParentKeys = [];
                if (d.id) nextParentKeys.push(`birth:${String(d.id).trim()}`);
                if (d.marriageId) nextParentKeys.push(`marriage:${String(d.marriageId).trim()}`);
                if (d.spouse?.birthId) nextParentKeys.push(`birth:${String(d.spouse.birthId).trim()}`);
                if (d.spouse?.marriageId) nextParentKeys.push(`marriage:${String(d.spouse.marriageId).trim()}`);
                if (d.children?.length) reconcileDesc(d.children, nextParentKeys);
              }
            };
            const rootParentKeys = [];
            rootParentKeys.push(`${birth ? 'birth' : entryType}:${birth ? String(birth.id) : String(entryId || '')}`);
            marriages.forEach(m => { if (m?.id) rootParentKeys.push(`marriage:${String(m.id)}`); });
            for (const sp of spouses) {
              if (sp.birthId) rootParentKeys.push(`birth:${String(sp.birthId)}`);
              if (sp.marriageId) rootParentKeys.push(`marriage:${String(sp.marriageId)}`);
            }
            reconcileDesc(cleanDesc, rootParentKeys);
          }
        }
      } catch (_) {}

      // Збагачуємо всі вузли дерева канонічними personId із person_sources (v25.7)
      let rootPersonId = canonicalPerson ? String(canonicalPerson.id) : null;
      try {
        await ensurePersonsSchema(db);
        const psBuckets = { birth: new Set(), marriage: new Set(), death: new Set(), grave: new Set() };
        const addPs = (t, id) => {
          const s = String(id || '').trim();
          if (s && psBuckets[t]) psBuckets[t].add(s);
        };
        if (!rootPersonId) {
          if (birth?.id) addPs('birth', birth.id);
          if (primaryMarriage?.id) addPs('marriage', primaryMarriage.id);
          if (death0?.id) addPs('death', death0.id);
          if (grave0?.id) addPs('grave', grave0.id);
          if (grave0?.row_id) addPs('grave', grave0.row_id);
        }
        const collectAncPs = (node) => {
          if (!node) return;
          if (node.birthId) addPs('birth', node.birthId);
          if (node.marriageId) addPs('marriage', node.marriageId);
          collectAncPs(node.father);
          collectAncPs(node.mother);
        };
        const collectDescPs = (list) => {
          for (const d of (list || [])) {
            const dt = d.entryType || 'birth';
            if (d.id && dt !== 'person') addPs(dt, d.id);
            if (d.spouseObj?.birthId) addPs('birth', d.spouseObj.birthId);
            if (d.spouseObj?.marriageId) addPs('marriage', d.spouseObj.marriageId);
            for (const s of (d.spouses || [])) {
              if (s?.birthId) addPs('birth', s.birthId);
              if (s?.marriageId) addPs('marriage', s.marriageId);
            }
            if (d.spouse && typeof d.spouse === 'object') {
              if (d.spouse.birthId) addPs('birth', d.spouse.birthId);
              if (d.spouse.marriageId) addPs('marriage', d.spouse.marriageId);
            }
            if (d.children?.length) collectDescPs(d.children);
          }
        };
        collectAncPs(ancestors.father);
        collectAncPs(ancestors.mother);
        for (const sp of spouses) {
          if (sp.birthId) addPs('birth', sp.birthId);
          if (sp.marriageId) addPs('marriage', sp.marriageId);
          collectAncPs(sp.ancestors?.father);
          collectAncPs(sp.ancestors?.mother);
        }
        collectDescPs(cleanDesc);

        const psQueries = [];
        for (const [t, set] of Object.entries(psBuckets)) {
          const arr = Array.from(set);
          for (let i = 0; i < arr.length; i += 80) {
            const chunk = arr.slice(i, i + 80);
            const ph = chunk.map(() => '?').join(',');
            psQueries.push(
              db.prepare(
                `SELECT ps.entry_type, ps.entry_id, ps.entry_role, COALESCE(p.merged_into_id, ps.person_id) AS person_id
                 FROM person_sources ps
                 LEFT JOIN persons p ON p.id = ps.person_id
                 WHERE ps.entry_type = ? AND ps.entry_id IN (${ph}) AND ps.status = 'approved'`
              ).bind(t, ...chunk).all().then(r => r.results || [])
            );
          }
        }
        const psRows = psQueries.length ? (await Promise.all(psQueries)).flat() : [];
        const psByKey = new Map();
        const psByRoleKey = new Map();
        for (const r of psRows) {
          const et = String(r.entry_type || '');
          const eid = String(r.entry_id || '');
          const er = String(r.entry_role || '').toLowerCase();
          const pid = r.person_id ? String(r.person_id) : '';
          if (!et || !eid || !pid) continue;
          if (er && !psByRoleKey.has(`${et}:${eid}:${er}`)) psByRoleKey.set(`${et}:${eid}:${er}`, pid);
          if (!psByKey.has(`${et}:${eid}`)) psByKey.set(`${et}:${eid}`, pid);
        }
        const lookupPid = (et, eid, er = '') => {
          const s = String(eid || '').trim();
          if (!s) return null;
          if (et === 'person') return s;
          if (et === 'marriage') {
            const r = String(er || '').toLowerCase();
            return r ? (psByRoleKey.get(`marriage:${s}:${r}`) || null) : null;
          }
          return psByKey.get(`${et}:${s}`) || null;
        };

        if (!rootPersonId) {
          rootPersonId =
            (birth?.id ? lookupPid('birth', birth.id) : null) ||
            (primaryMarriage?.id ? lookupPid('marriage', primaryMarriage.id, role) : null) ||
            (death0?.id ? lookupPid('death', death0.id) : null) ||
            (grave0?.row_id ? lookupPid('grave', grave0.row_id) : null) ||
            (grave0?.id ? lookupPid('grave', grave0.id) : null) ||
            null;
        }
        const applyAncPid = (node) => {
          if (!node) return;
          node.personId =
            (node.birthId ? lookupPid('birth', node.birthId) : null) ||
            (node.marriageId ? lookupPid('marriage', node.marriageId, node.marriageRole || 'bride') : null) ||
            null;
          applyAncPid(node.father);
          applyAncPid(node.mother);
        };
        const applyDescPid = (list) => {
          for (const d of (list || [])) {
            const dt = d.entryType || 'birth';
            d.personId = lookupPid(dt, d.id, d.entryRole || '');
            if (d.spouseObj) {
              d.spouseObj.personId =
                (d.spouseObj.birthId ? lookupPid('birth', d.spouseObj.birthId) : null) ||
                (d.spouseObj.marriageId ? lookupPid('marriage', d.spouseObj.marriageId, d.spouseObj.role || 'bride') : null) ||
                null;
            }
            for (const s of (d.spouses || [])) {
              if (!s) continue;
              s.personId =
                (s.birthId ? lookupPid('birth', s.birthId) : null) ||
                (s.marriageId ? lookupPid('marriage', s.marriageId, s.role || 'bride') : null) ||
                null;
            }
            if (d.spouse && typeof d.spouse === 'object') {
              d.spouse.personId =
                (d.spouse.birthId ? lookupPid('birth', d.spouse.birthId) : null) ||
                (d.spouse.marriageId ? lookupPid('marriage', d.spouse.marriageId, d.spouse.role || 'bride') : null) ||
                null;
            }
            if (d.children?.length) applyDescPid(d.children);
          }
        };
        applyAncPid(ancestors.father);
        applyAncPid(ancestors.mother);
        for (const sp of spouses) {
          sp.personId =
            (sp.birthId ? lookupPid('birth', sp.birthId) : null) ||
            (sp.marriageId ? lookupPid('marriage', sp.marriageId, sp.role || 'bride') : null) ||
            null;
          applyAncPid(sp.ancestors?.father);
          applyAncPid(sp.ancestors?.mother);
        }
        applyDescPid(cleanDesc);

        // Дедуплікація нащадків за personId (після злиття дублів записів народження) + захист від самопосилань
        const rPidStr = rootPersonId ? String(rootPersonId) : '';
        if (rPidStr) {
          for (let i = spouses.length - 1; i >= 0; i--) {
            if (spouses[i]?.personId && String(spouses[i].personId) === rPidStr) spouses.splice(i, 1);
          }
          if (ancestors.father?.personId && String(ancestors.father.personId) === rPidStr) ancestors.father = null;
          if (ancestors.mother?.personId && String(ancestors.mother.personId) === rPidStr) ancestors.mother = null;
        }
        const dedupDescByPid = (list, excludePid) => {
          if (!Array.isArray(list)) return [];
          const out = [];
          const byPid = new Map();
          for (const d of list) {
            const dp = d?.personId ? String(d.personId) : '';
            if (excludePid && dp && dp === excludePid) continue;
            if (d.children?.length) d.children = dedupDescByPid(d.children, dp || excludePid);
            if (dp && byPid.has(dp)) {
              const prev = byPid.get(dp);
              if (!prev.spouseObj && d.spouseObj) prev.spouseObj = d.spouseObj;
              if (!prev.confirmedRelation && d.confirmedRelation) prev.confirmedRelation = d.confirmedRelation;
              if (d.children?.length) {
                prev.children = dedupDescByPid([...(prev.children || []), ...d.children], dp);
              }
              continue;
            }
            if (dp) byPid.set(dp, d);
            out.push(d);
          }
          return out;
        };
        const deduped = dedupDescByPid(cleanDesc, rPidStr);
        cleanDesc.length = 0;
        cleanDesc.push(...deduped);
      } catch (_) {}

      // v25.37.0: Фіналізація списку відсіяних кандидатів (додаємо неоднозначних тезок-батьків, прибираємо дублі з дерева, підтягуємо personId)
      let finalExcluded = [];
      try {
        // Неоднозначні батьки для root (2+ тезки)
        const addAmbigAnc = (ancNode, roleKey, roleLbl, relT, oKey, oName, oBid, oPid) => {
          if (!ancNode || ancNode.birthId || Number(ancNode.candidatesCount || 0) < 2) return;
          pushExcluded({
            ownerKey: oKey, ownerName: oName, ownerBirthId: oBid || '', ownerPersonId: oPid || '',
            role: roleKey, roleLabel: roleLbl, relType: relT,
            entryType: 'search', id: '', name: ancNode.name || '', surname: ancNode.surname || '',
            birthDate: ancNode.estBirthYear ? `ор. ~${ancNode.estBirthYear}` : '', year: ancNode.estBirthYear || null,
            village: ancNode.village || '', candidatesCount: Number(ancNode.candidatesCount || 0),
            reasonCode: 'ambiguous_namesake', reasonBadge: `${ancNode.candidatesCount} тезки`,
            reasonDetail: `Знайдено ${ancNode.candidatesCount} тезки у віковому вікні — неможливо обрати автоматично.`
          });
        };
        addAmbigAnc(ancestors?.father, 'father', 'Батько', 'father_of', 'root', rootFullName, birth ? String(birth.id) : '', rootPersonId || '');
        addAmbigAnc(ancestors?.mother, 'mother', 'Мати', 'mother_of', 'root', rootFullName, birth ? String(birth.id) : '', rootPersonId || '');
        for (let si = 0; si < spouses.length; si++) {
          const spItem = spouses[si];
          const spNm = `${spItem.name || ''} ${spItem.surname || ''}`.trim();
          addAmbigAnc(spItem.ancestors?.father, 'father', 'Батько', 'father_of', `spouse:${si}`, spNm, spItem.birthId || '', spItem.personId || '');
          addAmbigAnc(spItem.ancestors?.mother, 'mother', 'Мати', 'mother_of', `spouse:${si}`, spNm, spItem.birthId || '', spItem.personId || '');
        }

        // Збираємо всі birthId та personId, які вже присутні в дереві, щоб не дублювати
        const inTreeBids = new Set();
        const inTreePids = new Set();
        if (birth?.id) inTreeBids.add(String(birth.id));
        if (rootPersonId) inTreePids.add(String(rootPersonId));
        const walkAnc = (a) => {
          if (!a) return;
          for (const side of [a.father, a.mother]) {
            if (!side) continue;
            if (side.birthId) inTreeBids.add(String(side.birthId));
            if (side.personId) inTreePids.add(String(side.personId));
            walkAnc(side.parents);
          }
        };
        walkAnc(ancestors);
        for (const spItem of spouses) {
          if (spItem.birthId) inTreeBids.add(String(spItem.birthId));
          if (spItem.personId) inTreePids.add(String(spItem.personId));
          walkAnc(spItem.ancestors);
          for (const om of (spItem.otherMarriages || [])) {
            if (om.birthId) inTreeBids.add(String(om.birthId));
            if (om.personId) inTreePids.add(String(om.personId));
            for (const ok of (om.children || [])) {
              if (ok.id) inTreeBids.add(String(ok.id));
              if (ok.personId) inTreePids.add(String(ok.personId));
            }
          }
        }
        const walkDesc = (arr) => {
          for (const d of (arr || [])) {
            if (d.id) inTreeBids.add(String(d.id));
            if (d.personId) inTreePids.add(String(d.personId));
            if (d.children?.length) walkDesc(d.children);
          }
        };
        walkDesc(cleanDesc);

        for (const c of excludedCandidates) {
          if (c.ownerKey === 'root' && !c.ownerPersonId && rootPersonId) c.ownerPersonId = String(rootPersonId);
        }
        const filteredEx = excludedCandidates.filter(c => {
          if (c.entryType === 'birth' && c.id && inTreeBids.has(String(c.id))) return false;
          if (c.personId && inTreePids.has(String(c.personId))) return false;
          return true;
        });

        // Batch-резолвінг personId для відсіяних birth записів
        const exBids = [...new Set(filteredEx.filter(c => c.entryType === 'birth' && c.id).map(c => String(c.id)))];
        if (exBids.length) {
          const exPids = await db.prepare(
            `SELECT ps.entry_id, COALESCE(p.merged_into_id, ps.person_id) AS person_id FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id WHERE ps.entry_type = 'birth' AND ps.status = 'approved' AND ps.entry_id IN (${exBids.map(() => '?').join(',')})`
          ).bind(...exBids).all().then(r => r.results || []).catch(() => []);
          const exPidMap = new Map(exPids.map(r => [String(r.entry_id), String(r.person_id)]));
          for (const c of filteredEx) {
            if (c.entryType === 'birth' && c.id && exPidMap.has(String(c.id))) {
              c.personId = exPidMap.get(String(c.id));
            }
          }
        }

        const prio = { death_conflict: 1, marriage_conflict: 2, ambiguous_namesake: 3, gp_mismatch: 4, age_conflict: 5, rejected_manual: 6 };
        const gpCountByOwner = new Map();
        finalExcluded = filteredEx
          .filter(c => !(c.personId && inTreePids.has(String(c.personId))))
          .sort((a, b) => (prio[a.reasonCode] || 9) - (prio[b.reasonCode] || 9) || (Number(a.year) || 9999) - (Number(b.year) || 9999))
          .filter(c => {
            if (c.reasonCode !== 'gp_mismatch') return true;
            if (rootVillage && c.village && c.ownerKey === 'root' && c.village.toLowerCase() !== rootVillage.toLowerCase()) return false;
            const k = c.ownerKey || 'root';
            const n = gpCountByOwner.get(k) || 0;
            if (n >= 5) return false;
            gpCountByOwner.set(k, n + 1);
            return true;
          })
          .slice(0, 20);
      } catch (_) {}

      return jsonResp({
        root: {
          id: birth ? String(birth.id) : entryId,
          type: birth ? 'birth' : entryType,
          birthId: birth ? String(birth.id) : null,
          personId: rootPersonId,
          name: rootName,
          surname: rootSurname,
          birthDate: birth?.birth_date || (birth?.year ? String(birth.year) : '') || grave0?.birth_date || '',
          estBirthYear: rootEstBirthYear || null,
          estBirthSource: rootEstBirthSource || null,
          deathDate: death0?.death_date || grave0?.death_date || '',
          year: rootYear,
          village: rootVillage,
          house: birth?.house || '',
          spouses
        },
        ancestors,
        parentFallback,
        descendants: cleanDesc,
        depthUp,
        depthDown,
        excludedCandidates: finalExcluded
      });
    }

    // 5. GET /api/memories & POST /api/memories/submit & /api/admin/memories*
    if (path === 'memories' && request.method === 'GET') {
      await ensureMemoriesTable(db);
      const tType = (url.searchParams.get('targetType') || '').trim();
      const tId = (url.searchParams.get('targetId') || '').trim();
      const sur = (url.searchParams.get('surname') || '').trim();
      let rows = [];
      if (tType === 'person' && tId) {
        const r = await db.prepare(`
          SELECT id, target_type, target_id, person_name, surname, village, house, photo_year, story, photo_data, author_name, created_at
          FROM descendant_memories
          WHERE status = 'approved' AND ((target_type = 'person' AND target_id = ?) OR (target_type = 'surname' AND LOWER(surname) = LOWER(?)))
          ORDER BY id DESC LIMIT 30
        `).bind(tId, sur || '__none__').all();
        rows = r.results || [];
      } else if (sur) {
        const r = await db.prepare(`
          SELECT id, target_type, target_id, person_name, surname, village, house, photo_year, story, photo_data, author_name, created_at
          FROM descendant_memories
          WHERE status = 'approved' AND LOWER(surname) = LOWER(?)
          ORDER BY id DESC LIMIT 40
        `).bind(sur).all();
        rows = r.results || [];
      } else {
        const r = await db.prepare(`
          SELECT id, target_type, target_id, person_name, surname, village, house, photo_year, story, photo_data, author_name, created_at
          FROM descendant_memories
          WHERE status = 'approved'
          ORDER BY id DESC LIMIT 30
        `).all();
        rows = r.results || [];
      }
      return jsonNoCache({ items: rows });
    }

    if (path === 'memories/submit' && request.method === 'POST') {
      const _blkUser = await getAuthUser(request, env, db); if (_blkUser?.is_blocked) return jsonNoCache({ error: 'Ваш обліковий запис обмежено адміністратором.' }, 403);
      await ensureMemoriesTable(db);
      const body = await request.json().catch(() => ({}));
      const authorName = String(body.author_name || '').trim().slice(0, 120);
      const authorContact = String(body.author_contact || '').trim().slice(0, 160);
      const story = String(body.story || '').trim().slice(0, 2500);
      const photoYear = String(body.photo_year || '').trim().slice(0, 60);
      const photoData = String(body.photo_data || '').trim();
      const targetType = ['person', 'surname', 'house', 'general'].includes(body.target_type) ? body.target_type : 'general';
      const targetId = String(body.target_id || '').trim().slice(0, 120);
      const personName = String(body.person_name || '').trim().slice(0, 160);
      const surname = String(body.surname || '').trim().slice(0, 80);
      const village = String(body.village || '').trim().slice(0, 80);
      const house = String(body.house || '').trim().slice(0, 40);

      if (!authorName) return jsonNoCache({ error: 'Вкажіть ваше ім’я' }, 400);
      if (!story && !photoData) return jsonNoCache({ error: 'Додайте текст спогаду або фото' }, 400);
      if (photoData && photoData.length > 480000) {
        return jsonNoCache({ error: 'Фото занадто велике (макс. ~350 КБ після стиснення)' }, 400);
      }
      if (photoData && !photoData.startsWith('data:image/') && !photoData.startsWith('https://')) {
        return jsonNoCache({ error: 'Непідтримуваний формат фото' }, 400);
      }

      const memUserId = _blkUser?.id || 0;
      const memRepToken = String(body.reporterToken || request.headers.get('X-Reporter-Token') || '').trim().slice(0, 80);
      const profileHash = String(body.profile_hash || '').trim().slice(0, 240);
      const ins = await db.prepare(`
        INSERT INTO descendant_memories (target_type, target_id, person_name, surname, village, house, photo_year, story, photo_data, author_name, author_contact, user_id, reporter_token, profile_hash, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).bind(targetType, targetId, personName, surname, village, house, photoYear, story, photoData, authorName, authorContact, memUserId, memRepToken, profileHash).run();

      return jsonNoCache({ ok: true, id: ins.meta?.last_row_id || null, status: 'pending' });
    }

    function normalizePortalPlace(raw) {
      let s = String(raw || '').trim();
      if (!s) return { place: '', house: '' };
      // Clean postal codes / country / oblast / raion prefixes
      let house = '';
      const houseM = s.match(/(?:,\s*|\s+)(?:буд\.?\s*№?\s*|№\s*)(\d+[а-яa-z]?)(?:\s|$|,|\/)/i)
        || s.match(/(?:,\s*|\s+)(\d{1,3}[а-яa-z]?)\s*$/i);
      if (houseM && !/^(17|18|19|20)\d{2}$/.test(houseM[1]) && houseM[1] !== '80319') {
        house = houseM[1];
      }
      const low = s.toLowerCase().replace(/[’`ʼ]/g, "'");
      const CANON = [
        [/кам[']?янк[аи][- ]+липник|камянк[аи][- ]+липник/, 'Липник'],
        [/кам[']?янк[аи][- ]+волоськ|камінк[аи][- ]+волоськ|kamionk[ai]\s+wo[lł]osk/, "Кам'янка Волоська"],
        [/старе\s+село|stare\s+sio[lł]o/, 'Старе Село'],
        [/помлинів|помлинов|pom[lł]yn[óo]w/, 'Помлинів'],
        [/липник|lipnik/, 'Липник'],
        [/боброїд|bobroid/, 'Боброїди'],
        [/бишків|бишков|byszk[óo]w/, 'Бишків'],
        [/березин[аи]|berezyna/, 'Березина'],
        [/крушин[аи]|kruszyna/, 'Крушина'],
        [/равськ[еа]\s+голе|\bголе\b|\bhole\b/, 'Голе'],
        [/\bкриве\b|krzywe/, 'Криве'],
        [/миляв[аи]|milawa/, 'Милява'],
        [/\bбуди\b|budy/, 'Буди'],
        [/пільц[еі]|pilce/, 'Пільце'],
        [/пирятин|piriatyn/, 'Пирятин'],
        [/мощан[аи]|moszczana/, 'Мощана'],
        [/шляхт[аи]/, 'Шляхта'],
        [/рава[- ]?руськ|rawa\s+ruska/, 'Рава-Руська'],
        [/жовкв[аи]|żółkiew|zolkiew/, 'Жовква'],
        [/\bльвів\b|\blw[óo]w\b|\blviv\b/, 'Львів'],
        [/чернівц[іи]/, 'Чернівці'],
        [/жвирк[аи]/, 'Жвирка']
      ];
      for (const [rx, canon] of CANON) {
        if (rx.test(low)) return { place: canon, house };
      }
      // Generic cleanup for other places
      s = s.replace(/^Україна,\s*Львівська\s+обл\.?,?\s*(?:Жовківський\s+р-н,?\s*)?/i, '')
           .replace(/^(?:с\.|м\.|смт\.?)\s*/i, '')
           .replace(/,\s*Україна(?:\s*\/\s*Ukraine)?$/i, '')
           .trim();
      return { place: s.slice(0, 140), house };
    }

    const NAME_GROUPS = [
      ['яків', 'яков', 'якуб', 'jakub', 'jakób', 'jacob'],
      ['іван', 'іоанн', 'іоан', 'jan', 'ioannes', 'ivan'],
      ['ганна', 'анна', 'anna', 'hanna'],
      ['параскевія', 'параскева', 'параска', 'paraskewa', 'paraskewia'],
      ['оксана', 'ксенія', 'ксеня', 'ksenia', 'oksana'],
      ['михайло', 'михаїл', 'michał', 'michal'],
      ['григорій', 'гриць', 'грицько', 'grzegorz'],
      ['федір', 'теодор', 'феодор', 'teodor', 'fedor'],
      ['олена', 'єлена', 'helena', 'olena'],
      ['василь', 'василій', 'bazyli', 'wasyl'],
      ['петро', 'петр', 'piotr', 'petro'],
      ['микола', 'миколай', 'николай', 'mikołaj', 'mikolaj'],
      ['степан', 'стефан', 'stefan', 'stepan'],
      ['дмитро', 'димитрій', 'dmitro', 'dymitr'],
      ['андрій', 'андрей', 'andrzej', 'andrij'],
      ['катерина', 'єкатерина', 'katarzyna', 'kateryna'],
      ['марія', 'мария', 'мар’я', 'maria', 'mariia'],
      ['пелагія', 'пелагея', 'палагна', 'pelagia'],
      ['євдокія', 'явдоха', 'евдокия', 'eudokia', 'jewdokia'],
      ['анастасія', 'настя', 'anastazja'],
      ['софія', 'зофія', 'zofia', 'sofia'],
      ['агафія', 'гафія', 'agafia'],
      ['текля', 'фекла', 'tekla'],
      ['дарина', 'дар’я', 'дарка', 'daria'],
      ['лука', 'лукаш', 'łukasz', 'lukasz'],
      ['семен', 'симеон', 'szymon', 'semen'],
      ['олексій', 'олекса', 'алексій', 'aleksy', 'oleksa'],
      ['микита', 'никита', 'nikita', 'mykyta'],
      ['костянтин', 'констянтин', 'konstanty'],
      ['йосип', 'осип', 'іосиф', 'józef', 'jozef'],
      ['татяна', 'тетяна', 'tatiana'],
      ['марко', 'марк', 'marek'],
      ['павло', 'павел', 'paweł', 'pawel'],
      ['ілля', 'ілія', 'eliasz'],
      ['матвій', 'матей', 'maciej', 'mateusz'],
      ['роман', 'roman'],
      ['богдан', 'bohdan'],
      ['володимир', 'włodzimierz'],
      ['данило', 'даніїл', 'daniel'],
      ['гаврило', 'гавриїл', 'gabriel'],
      ['тимофій', 'тимко', 'tymoteusz'],
      ['дем’ян', 'демян', 'damian'],
      ['юрій', 'георгій', 'jerzy'],
      ['максим', 'maksym'],
      ['кирило', 'cyryl'],
      ['наталія', 'наталка', 'natalia'],
      ['варвара', 'barbara'],
      ['єва', 'ева', 'ewa'],
      ['ірина', 'ярина', 'irena']
    ];
    const _nameCanonMap = new Map();
    for (let gi = 0; gi < NAME_GROUPS.length; gi++) {
      for (const v of NAME_GROUPS[gi]) _nameCanonMap.set(v, gi);
    }
    const firstNamesMatch = (a, b) => {
      const na = String(a || '').trim().toLowerCase().replace(/[’`ʼ]/g, "'").split(/[\s(]/)[0];
      const nb = String(b || '').trim().toLowerCase().replace(/[’`ʼ]/g, "'").split(/[\s(]/)[0];
      if (!na || !nb) return false;
      if (na === nb) return true;
      const ga = _nameCanonMap.get(na);
      const gb = _nameCanonMap.get(nb);
      if (ga !== undefined && gb !== undefined) return ga === gb;
      if (na.length >= 4 && nb.length >= 4 && na.slice(0, 4) === nb.slice(0, 4)) return true;
      return false;
    };

    const evaluatePersonEventRow = (ev) => {
      const evType = String(ev.event_type || 'other');
      const evDate = String(ev.event_date || '').trim();
      const evYear = ev.event_year ? Number(ev.event_year) : null;
      const place = String(ev.place || '').trim();
      const desc = String(ev.description || '').trim();
      const bYear = ev.person_birth_year ? Number(ev.person_birth_year) : null;
      const pDeathYear = ev.person_death_year ? Number(ev.person_death_year) : null;
      const hasDeathSrc = Number(ev.has_death_src || 0) > 0;
      const hasMarrSrc = Number(ev.has_marriage_src || 0) > 0;
      const age = (evYear && bYear) ? (evYear - bYear) : null;

      // Age / chronological sanity
      const isAgeAnomaly = (age !== null) && (
        age < 0 ||
        (evType === 'death' && age > 105) ||
        (evType === 'marriage' && (age < 14 || age > 75))
      );

      // Existing portal summary
      const diffExisting = [];
      if (ev.person_birth_date || bYear) diffExisting.push(`Народження: ${ev.person_birth_date || bYear}`);
      if (ev.portal_parents) diffExisting.push(`Батьки: ${ev.portal_parents}`);
      else if (ev.person_patronymic) diffExisting.push(`По батькові: ${ev.person_patronymic}`);
      if (ev.portal_marriages_text) diffExisting.push(`Шлюб на порталі: ${ev.portal_marriages_text}`);
      if (ev.portal_children_text) diffExisting.push(`Діти на порталі: ${ev.portal_children_text}`);
      if (evType === 'death') {
        if (hasDeathSrc) diffExisting.push(`Метрика смерті: вже прив’язана${pDeathYear ? ` (${pDeathYear})` : ''}`);
        else if (pDeathYear) diffExisting.push(`У картці вже вказано рік смерті: ${pDeathYear} (без події в хронології)`);
        else diffExisting.push('Дані про смерть на порталі відсутні');
      } else if (evType === 'marriage') {
        if (hasMarrSrc) diffExisting.push('Метрика шлюбу: вже прив’язана до особи');
        else diffExisting.push('Запису про шлюб на порталі ще немає');
      }

      // What new info will be added
      const diffAdds = [];
      if (evType === 'death') {
        if (evDate) {
          if (pDeathYear && evYear === pDeathYear && evDate.length > 4) diffAdds.push(`+ Уточнення дати смерті: ${evDate}`);
          else if (!pDeathYear) diffAdds.push(`+ Дата смерті: ${evDate}`);
          else if (evYear && pDeathYear && evYear !== pDeathYear) diffAdds.push(`⚠ Інша дата смерті: ${evDate} (зараз у картці ${pDeathYear})`);
          else diffAdds.push(`+ Подія в Хронологію: ${evDate}`);
        }
        if (place) diffAdds.push(`+ Місце смерті: ${place}`);
      } else if (evType === 'marriage') {
        if (evDate) diffAdds.push(`+ Дата шлюбу: ${evDate}`);
        if (place) diffAdds.push(`+ Місце шлюбу: ${place}`);
        const spM = desc.match(/Подружжя:\s*([^(]+)/i);
        if (spM && spM[1].trim()) diffAdds.push(`+ Подружжя: ${spM[1].trim()}`);
      } else {
        if (evDate) diffAdds.push(`+ Дата: ${evDate}`);
        if (place) diffAdds.push(`+ Місце: ${place}`);
      }
      if (!diffAdds.length && desc) diffAdds.push(`+ Опис: ${desc.slice(0, 90)}`);

      // Triage classification
      let triage = 'yellow';
      let triageCode = 'archive_era';
      let triageReason = 'Архівний період (≤1938) — варто перевірити наявність метрики';

      const gender = String(ev.person_gender || '').toUpperCase();
      const maxChildYr = ev.portal_children_max_year ? Number(ev.portal_children_max_year) : null;
      const maxMarrYr = ev.latest_marriage_year ? Number(ev.latest_marriage_year) : null;
      const isChildConflict = evType === 'death' && evYear && maxChildYr && (gender === 'F' ? evYear < maxChildYr : evYear < maxChildYr - 1);
      const isMarrConflict = evType === 'death' && evYear && maxMarrYr && evYear < maxMarrYr;

      let matchContext = null;
      if (ev.meta_json) {
        try {
          const parsedMc = JSON.parse(ev.meta_json);
          if (parsedMc && typeof parsedMc === 'object') matchContext = parsedMc;
        } catch (_) {}
      }

      if (evType === 'death' && hasDeathSrc) {
        triage = 'red';
        triageCode = 'dup_metric';
        triageReason = `Дубль: в особи вже є офіційна метрика смерті${pDeathYear ? ` (${pDeathYear})` : ''}`;
      } else if (isChildConflict) {
        triage = 'red';
        triageCode = 'conflict_child';
        triageReason = `Конфлікт: пропонована смерть (${evYear}) раніше народження дитини (${maxChildYr})`;
      } else if (isMarrConflict) {
        triage = 'red';
        triageCode = 'conflict_marriage';
        triageReason = `Конфлікт: пропонована смерть (${evYear}) раніше за шлюб (${maxMarrYr})`;
      } else if (isAgeAnomaly) {
        triage = 'red';
        triageCode = 'age_anomaly';
        triageReason = `Аномалія віку: ${age} р. (нар. ${bYear}, подія ${evYear})`;
      } else if (evType === 'death' && pDeathYear && evYear && Math.abs(evYear - pDeathYear) > 2) {
        triage = 'red';
        triageCode = 'conflict_year';
        triageReason = `Конфлікт року смерті: у картці ${pDeathYear}, у GEDCOM — ${evDate || evYear}`;
      } else if (evYear && evYear > 1938) {
        triage = 'green';
        triageCode = 'post_1938';
        triageReason = `Після 1938 р. (поза архівом 1784–1938)${age !== null ? `, вік ${age} р.` : ''}`;
      } else if (evType === 'death' && pDeathYear && evYear && evYear === pDeathYear && !hasDeathSrc) {
        triage = 'green';
        triageCode = 'confirms_year';
        triageReason = `Підтверджує рік смерті ${pDeathYear} у картці${evDate.length > 4 || place ? ' та додає деталі' : ''}`;
      } else if (!evYear) {
        triage = 'yellow';
        triageCode = 'no_year';
        triageReason = 'Вказано лише місце без року — потребує перевірки';
      } else {
        triage = 'yellow';
        triageCode = 'archive_era';
        triageReason = `Архівний період (${evYear})${age !== null ? `, вік ${age} р.` : ''} — перевірте, чи немає метрики в базі`;
      }

      return {
        ...ev,
        age_at_event: age,
        triage,
        triage_code: triageCode,
        triage_reason: triageReason,
        diff_existing: diffExisting,
        diff_adds: diffAdds,
        match_context: matchContext
      };
    };

    if (path === 'admin/person-events' && request.method === 'GET') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const statusF = String(url.searchParams.get('status') || 'pending').trim().toLowerCase();
      const typeF = String(url.searchParams.get('type') || 'all').trim().toLowerCase();
      const tierF = String(url.searchParams.get('tier') || 'all').trim().toLowerCase();
      const validTypes = ['birth', 'baptism', 'marriage', 'death', 'burial', 'migration', 'other'];
      const validTiers = ['green', 'yellow', 'red'];
      const hasSt = ['pending', 'approved', 'rejected'].includes(statusF);
      const hasTp = validTypes.includes(typeF);
      const hasTier = validTiers.includes(tierF);
      const page = Math.max(1, parseInt(String(url.searchParams.get('page') || '1'), 10) || 1);
      const limit = Math.min(100, Math.max(10, parseInt(String(url.searchParams.get('limit') || '50'), 10) || 50));
      const offset = (page - 1) * limit;

      const cntRows = await db.prepare(`SELECT status, COUNT(*) AS cnt FROM person_events GROUP BY status`).all();
      const counts = { pending: 0, approved: 0, rejected: 0, all: 0 };
      for (const cr of (cntRows.results || [])) {
        const st = String(cr.status || '');
        const n = Number(cr.cnt || 0);
        if (st in counts) counts[st] = n;
        counts.all += n;
      }

      const tpRows = hasSt
        ? await db.prepare(`SELECT event_type, COUNT(*) AS cnt FROM person_events WHERE status = ? GROUP BY event_type`).bind(statusF).all()
        : await db.prepare(`SELECT event_type, COUNT(*) AS cnt FROM person_events GROUP BY event_type`).all();
      const typeCounts = { all: 0, death: 0, marriage: 0, birth: 0, other: 0 };
      for (const tr of (tpRows.results || [])) {
        const tp = String(tr.event_type || 'other');
        const n = Number(tr.cnt || 0);
        typeCounts[tp] = (typeCounts[tp] || 0) + n;
        typeCounts.all += n;
      }

      const conds = [];
      const binds = [];
      if (hasSt) { conds.push('e.status = ?'); binds.push(statusF); }
      if (hasTp) { conds.push('e.event_type = ?'); binds.push(typeF); }
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

      // Load all rows for current status+type (small table, ~420 rows) to compute exact triage counts & filter by tier
      const allRaw = await db.prepare(`
        SELECT e.*,
               p.name AS person_name, p.surname AS person_surname, p.village AS person_village, p.house AS person_house,
               p.birth_year AS person_birth_year, p.death_year AS person_death_year,
               p.gender AS person_gender, p.patronymic AS person_patronymic, p.maiden_surname AS person_maiden_surname, p.birth_date AS person_birth_date, p.death_date AS person_death_date,
               u.name AS author_name, u.email AS author_email,
               (SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = e.person_id AND ps.entry_type = 'death' AND ps.status = 'approved') AS has_death_src,
               (SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = e.person_id AND ps.entry_type = 'marriage' AND ps.status = 'approved') AS has_marriage_src
        FROM person_events e
        LEFT JOIN persons p ON p.id = e.person_id
        LEFT JOIN users u ON u.id = e.created_by_user_id
        ${where}
        ORDER BY CASE e.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, e.id DESC
      `).bind(...binds).all();

      const rawRows = allRaw.results || [];
      const uniquePids = [...new Set(rawRows.map(x => Number(x.person_id)).filter(Boolean))];
      const parentsByPid = new Map();
      const marrByPid = new Map();
      const childrenByPid = new Map();
      for (let i = 0; i < uniquePids.length; i += 80) {
        const chunk = uniquePids.slice(i, i + 80);
        const ph = chunk.map(() => '?').join(',');
        const [bRes, mRes, cRes, manMRes] = await Promise.all([
          db.prepare(`
            SELECT ps.person_id, b.id AS birth_id, b.father_name, b.mother_name, b.mother_maiden, b.surname, b.scan_url
            FROM person_sources ps
            JOIN births b ON b.id = ps.entry_id
            WHERE ps.status = 'approved' AND ps.entry_type = 'birth' AND ps.person_id IN (${ph})
          `).bind(...chunk).all().catch(() => ({ results: [] })),
          db.prepare(`
            SELECT ps.person_id, ps.entry_role, m.id AS marriage_id, m.year, m.marriage_date, m.groom_name, m.groom_surname, m.groom_age, m.bride_name, m.bride_surname, m.bride_age, m.scan_url
            FROM person_sources ps
            JOIN marriages m ON m.id = ps.entry_id
            WHERE ps.status = 'approved' AND ps.entry_type = 'marriage' AND ps.person_id IN (${ph})
          `).bind(...chunk).all().catch(() => ({ results: [] })),
          db.prepare(`
            SELECT ps.person_id AS pid, COUNT(DISTINCT pr.to_entry_id) AS cnt, MIN(cb.year) AS min_y, MAX(cb.year) AS max_y
            FROM person_sources ps
            JOIN person_relations pr ON pr.from_entry_type = ps.entry_type AND pr.from_entry_id = ps.entry_id
            JOIN births cb ON cb.id = pr.to_entry_id
            WHERE ps.status = 'approved' AND pr.status = 'approved' AND pr.relation_type IN ('father_of', 'mother_of') AND pr.to_entry_type = 'birth' AND ps.person_id IN (${ph})
            GROUP BY ps.person_id
          `).bind(...chunk).all().catch(() => ({ results: [] })),
          db.prepare(`
            SELECT person_id, description, meta_json
            FROM person_events
            WHERE status = 'approved' AND event_type = 'marriage' AND person_id IN (${ph})
          `).bind(...chunk).all().catch(() => ({ results: [] }))
        ]);
        for (const br of (bRes.results || [])) {
          const pid = Number(br.person_id);
          if (parentsByPid.has(pid)) continue;
          const fTxt = br.father_name ? `${br.father_name}${br.surname ? ' ' + br.surname : ''}` : '';
          const mTxt = br.mother_name ? `${br.mother_name}${br.mother_maiden ? ' (' + br.mother_maiden + ')' : ''}` : '';
          const full = [fTxt, mTxt].filter(Boolean).join(' та ');
          parentsByPid.set(pid, { full, father: fTxt, mother: mTxt, rawFather: br.father_name || '', rawMother: br.mother_name || '', rawMotherMaiden: br.mother_maiden || '', surname: br.surname || '', birthScanUrl: br.scan_url || '', birthId: br.birth_id || '' });
        }
        for (const mr of (mRes.results || [])) {
          const pid = Number(mr.person_id);
          const arr = marrByPid.get(pid) || [];
          const sp = mr.entry_role === 'groom'
            ? `${mr.bride_name || ''} ${mr.bride_surname || ''}`.trim()
            : `${mr.groom_name || ''} ${mr.groom_surname || ''}`.trim();
          const husbSur = mr.entry_role === 'bride' ? String(mr.groom_surname || '').trim() : '';
          const selfAge = mr.entry_role === 'groom' ? (mr.groom_age || '') : (mr.bride_age || '');
          arr.push({ id: String(mr.marriage_id || ''), entry_role: mr.entry_role || 'groom', year: mr.year ? Number(mr.year) : null, date: mr.marriage_date || '', spouse: sp, age: selfAge, scan_url: mr.scan_url || '', text: `${mr.marriage_date || mr.year || ''}${sp ? ' (' + sp + ')' : ''}`.trim(), husbSur });
          marrByPid.set(pid, arr);
        }
        for (const mm of (manMRes.results || [])) {
          const pid = Number(mm.person_id);
          let spTxt = '';
          try { const mObj = mm.meta_json ? JSON.parse(mm.meta_json) : null; spTxt = mObj?.gedSpouse || mObj?.spouse_name || ''; } catch (_) {}
          const hs = extractSpouseSurnameFromText(spTxt || mm.description || '');
          if (hs) {
            const arr = marrByPid.get(pid) || [];
            arr.push({ year: null, text: '', husbSur: hs, manualOnly: true });
            marrByPid.set(pid, arr);
          }
        }
        for (const cr of (cRes.results || [])) {
          childrenByPid.set(Number(cr.pid), { cnt: Number(cr.cnt || 0), minY: cr.min_y ? Number(cr.min_y) : null, maxY: cr.max_y ? Number(cr.max_y) : null });
        }
      }
      const enrichedRaw = rawRows.map(ev => {
        const pid = Number(ev.person_id);
        const mArr = marrByPid.get(pid) || [];
        const cInfo = childrenByPid.get(pid);
        const maxMarrYr = mArr.reduce((mx, x) => (x.year && (!mx || x.year > mx) ? x.year : mx), null);
        const marrTxt = mArr.length ? mArr.map(x => x.text).filter(Boolean).join('; ') : '';
        const childTxt = cInfo && cInfo.cnt ? `${cInfo.cnt}${cInfo.minY ? ` (${cInfo.minY}${cInfo.maxY && cInfo.maxY !== cInfo.minY ? '–' + cInfo.maxY : ''})` : ''}` : '';
        const pObj = parentsByPid.get(pid);
        // Collect married surnames for female persons (v25.66.0)
        const marriedSurnames = [];
        if (isFemalePerson(ev.person_gender, ev.person_name)) {
          const addMs = (s) => {
            const t = String(s || '').trim();
            if (t.length >= 2 && !marriedSurnames.some(x => x.toLowerCase() === t.toLowerCase())) marriedSurnames.push(t);
          };
          for (const m of mArr) { if (m.husbSur) addMs(m.husbSur); }
          try {
            const metaObj = ev.meta_json ? JSON.parse(ev.meta_json) : null;
            if (metaObj?.gedSpouse) {
              for (const spPart of String(metaObj.gedSpouse).split(/[,;]+/)) {
                const hs = extractSpouseSurnameFromText(spPart);
                if (hs) addMs(hs);
              }
            }
          } catch (_) {}
        }
        return {
          ...ev,
          portal_parents: pObj ? pObj.full : '',
          portal_father: pObj ? pObj.father : '',
          portal_mother: pObj ? pObj.mother : '',
          portal_birth_scan_url: pObj ? (pObj.birthScanUrl || '') : '',
          portal_marriages_text: marrTxt,
          portal_marriages_items: mArr.filter(x => !x.manualOnly && x.id),
          married_surnames: marriedSurnames,
          latest_marriage_year: maxMarrYr,
          portal_children_text: childTxt,
          portal_children_max_year: cInfo?.maxY || null
        };
      });
      const evaluated = enrichedRaw.map(evaluatePersonEventRow);
      const tierCounts = { all: evaluated.length, green: 0, yellow: 0, red: 0, dup_metric: 0 };
      for (const ev of evaluated) {
        if (ev.triage in tierCounts) tierCounts[ev.triage]++;
        if (ev.triage_code === 'dup_metric') tierCounts.dup_metric++;
      }

      const filtered = hasTier ? evaluated.filter(ev => ev.triage === tierF) : evaluated;
      const totalForTab = filtered.length;
      const pageItems = filtered.slice(offset, offset + limit);

      // Enrich current page with detailed children names & siblings names (max 50 persons, fast batched queries)
      const pagePids = [...new Set(pageItems.map(x => Number(x.person_id)).filter(Boolean))];
      if (pagePids.length) {
        const phP = pagePids.map(() => '?').join(',');
        const [chListRes, sibListRes] = await Promise.all([
          db.prepare(`
            SELECT ps.person_id AS pid, cb.name, cb.year
            FROM person_sources ps
            JOIN person_relations pr ON pr.from_entry_type = ps.entry_type AND pr.from_entry_id = ps.entry_id
            JOIN births cb ON cb.id = pr.to_entry_id
            WHERE ps.status = 'approved' AND pr.status = 'approved'
              AND pr.relation_type IN ('father_of', 'mother_of') AND pr.to_entry_type = 'birth'
              AND ps.person_id IN (${phP})
            ORDER BY cb.year ASC
          `).bind(...pagePids).all().catch(() => ({ results: [] })),
          db.prepare(`
            SELECT ps.person_id AS pid, sb.name, sb.surname, sb.year, sb.village, sb.house, sb.id AS sib_bid, b.id AS own_bid
            FROM person_sources ps
            JOIN births b ON b.id = ps.entry_id
            JOIN births sb ON sb.village = b.village
              AND sb.surname = b.surname
              AND sb.father_name = b.father_name
              AND sb.id != b.id
              AND ABS(COALESCE(sb.year, 0) - COALESCE(b.year, 0)) <= 22
            WHERE ps.status = 'approved' AND ps.entry_type = 'birth'
              AND b.father_name IS NOT NULL AND b.father_name != ''
              AND b.village IS NOT NULL AND b.village != ''
              AND ps.person_id IN (${phP})
            ORDER BY sb.year ASC
          `).bind(...pagePids).all().catch(() => ({ results: [] }))
        ]);
        const chMap = new Map();
        for (const r of (chListRes.results || [])) {
          const pid = Number(r.pid);
          const arr = chMap.get(pid) || [];
          const lbl = `${r.name || ''}${r.year ? ' (' + r.year + ')' : ''}`.trim();
          if (lbl && !arr.includes(lbl) && arr.length < 8) arr.push(lbl);
          chMap.set(pid, arr);
        }
        const sibMap = new Map();
        for (const r of (sibListRes.results || [])) {
          const pid = Number(r.pid);
          const arr = sibMap.get(pid) || [];
          const lbl = `${r.name || ''}${r.year ? ' (' + r.year + ')' : ''}`.trim();
          if (lbl && !arr.includes(lbl) && arr.length < 8) arr.push(lbl);
          sibMap.set(pid, arr);
        }
        // Fetch linked deaths/graves with scan/photo URLs + fast indexed sibling person_id lookup (no duplicate self-join!)
        const sibBidSet = [...new Set((sibListRes.results || []).map(r => String(r.sib_bid || '')).filter(Boolean))];
        const [dSrcRes, gSrcRes] = await Promise.all([
          db.prepare(`
            SELECT ps.person_id AS pid, d.id, d.year, d.death_date, d.scan_url
            FROM person_sources ps JOIN deaths d ON d.id = ps.entry_id
            WHERE ps.status = 'approved' AND ps.entry_type = 'death' AND ps.person_id IN (${phP})
          `).bind(...pagePids).all().catch(() => ({ results: [] })),
          db.prepare(`
            SELECT ps.person_id AS pid, g.id, g.surname, g.name, g.patronymic, g.birth_date, g.death_date, g.cemetery, g.photo_url
            FROM person_sources ps JOIN graves g ON g.id = ps.entry_id
            WHERE ps.status = 'approved' AND ps.entry_type = 'grave' AND ps.person_id IN (${phP})
          `).bind(...pagePids).all().catch(() => ({ results: [] }))
        ]);
        const sibBidToPid = new Map();
        for (let si = 0; si < sibBidSet.length; si += 80) {
          const sl = sibBidSet.slice(si, si + 80);
          const sph = sl.map(() => '?').join(',');
          const spsR = await db.prepare(
            `SELECT entry_id, person_id FROM person_sources WHERE entry_type = 'birth' AND status = 'approved' AND entry_id IN (${sph})`
          ).bind(...sl).all().catch(() => ({ results: [] }));
          for (const sr of (spsR.results || [])) {
            sibBidToPid.set(String(sr.entry_id), Number(sr.person_id));
          }
        }
        const dSrcMap = new Map();
        for (const r of (dSrcRes.results || [])) {
          const arr = dSrcMap.get(Number(r.pid)) || [];
          arr.push({ id: String(r.id), year: r.year, date: r.death_date || '', scan_url: r.scan_url || '' });
          dSrcMap.set(Number(r.pid), arr);
        }
        const gSrcMap = new Map();
        for (const r of (gSrcRes.results || [])) {
          const arr = gSrcMap.get(Number(r.pid)) || [];
          const fullG = [r.surname, r.name, r.patronymic].filter(Boolean).join(' ');
          const datesG = [r.birth_date, r.death_date].filter(Boolean).join(' — ');
          arr.push({ id: String(r.id), label: `${fullG}${datesG ? ' · ' + datesG : ''}${r.cemetery ? ' (' + r.cemetery + ')' : ''}`.trim(), photo_url: r.photo_url || '' });
          gSrcMap.set(Number(r.pid), arr);
        }
        const sibItemsMap = new Map();
        for (const r of (sibListRes.results || [])) {
          const pid = Number(r.pid);
          const spid = sibBidToPid.get(String(r.sib_bid || '')) || 0;
          if (!spid || spid === pid) continue;
          const arr = sibItemsMap.get(pid) || [];
          if (!arr.some(x => x.id === spid) && arr.length < 10) {
            arr.push({ id: spid, label: `${r.surname || ''} ${r.name || ''} (нар. ${r.year || '?'}${r.village ? ', ' + r.village : ''}${r.house ? ' №' + r.house : ''})`.trim() });
            sibItemsMap.set(pid, arr);
          }
        }
        for (const ev of pageItems) {
          const pid = Number(ev.person_id);
          ev.portal_children_list = chMap.get(pid) || [];
          ev.portal_siblings_list = sibMap.get(pid) || [];
          ev.portal_deaths_items = dSrcMap.get(pid) || [];
          ev.portal_graves_items = gSrcMap.get(pid) || [];
          ev.portal_siblings_items = sibItemsMap.get(pid) || [];
          // Deterministic Action Plan for death-before-marriage conflicts (e.g. #1216)
          if (ev.status === 'pending' && ev.event_type === 'death' && ev.event_year && Array.isArray(ev.portal_marriages_items)) {
            const laterMarrs = ev.portal_marriages_items.filter(m => m.year && Number(m.year) > Number(ev.event_year));
            if (laterMarrs.length) {
              const steps = laterMarrs.map((m, idx) => {
                const ageNum = parseInt(String(m.age || ''), 10);
                const estBy = (m.year && Number.isFinite(ageNum) && ageNum > 10 && ageNum < 90) ? ` (~${Number(m.year) - ageNum} р.н.)` : '';
                return {
                  id: `detach_m_${m.id}_${idx}`,
                  type: 'detach_to_new',
                  entry_type: 'marriage',
                  entry_id: String(m.id),
                  person_id: pid,
                  label: `Відділити шлюб ${m.date || m.year}${m.spouse ? ' (' + m.spouse + ')' : ''} від #${pid} у нову особу${estBy}`
                };
              });
              steps.push({
                id: `approve_ev_${ev.id}`,
                type: 'approve_event',
                event_id: ev.id,
                label: `Додати смерть ${ev.event_date || ev.event_year} (GEDCOM) до картки #${pid}`
              });
              ev.action_plan = steps;
            }
          }
        }
      }

      // Attach metric_hint for yellow archive-era items on the current page (fast targeted lookup)
      const yellowItems = pageItems.filter(ev => ev.triage === 'yellow' && ev.event_year && ev.event_year <= 1938 && ev.person_surname);
      if (yellowItems.length) {
        const hints = await Promise.all(yellowItems.map(async (ev) => {
          const sur = String(ev.person_surname || '').trim();
          const yr = Number(ev.event_year);
          const isFem = isFemalePerson(ev.person_gender, ev.person_name);
          const marriedSurs = isFem && Array.isArray(ev.married_surnames) ? ev.married_surnames : [];
          const baseSurs = [...marriedSurs, sur, ev.person_maiden_surname].filter(Boolean);
          const allSurs = [...new Set(baseSurs.flatMap(s => expandSurnameGenderForms(s)))].slice(0, 12);
          const allSursLow = new Set(allSurs.map(s => s.toLowerCase()));
          const marriedLow = new Set(marriedSurs.flatMap(s => expandSurnameGenderForms(s)).map(s => s.toLowerCase()));
          const surPh = allSurs.map(() => '?').join(',');
          try {
            if (ev.event_type === 'death' && allSurs.length) {
              const r = await db.prepare(`
                SELECT id, year, village, house, name, surname, age, scan_url
                FROM deaths
                WHERE surname IN (${surPh}) AND year BETWEEN ? AND ?
                LIMIT 20
              `).bind(...allSurs, yr - 1, yr + 1).all();
              const hits = (r.results || []).filter(x => {
                if (!firstNamesMatch(ev.person_name, x.name)) return false;
                const dAge = parseInt(String(x.age || ''), 10);
                if (Number.isFinite(dAge) && ev.age_at_event !== null && ev.age_at_event !== undefined) {
                  if (Math.abs(dAge - Number(ev.age_at_event)) > 10) return false;
                }
                return true;
              });
              if (hits.length) {
                const best = hits.find(x => Number(x.year) === yr && marriedLow.has(String(x.surname || '').toLowerCase()))
                  || hits.find(x => Number(x.year) === yr)
                  || hits.find(x => marriedLow.has(String(x.surname || '').toLowerCase()))
                  || hits[0];
                const psRow = await db.prepare(`
                  SELECT COALESCE(p.merged_into_id, ps.person_id) AS pid
                  FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id
                  WHERE ps.entry_type = 'death' AND ps.entry_id = ? AND ps.status = 'approved'
                  LIMIT 1
                `).bind(String(best.id)).first();
                const hintPid = (psRow && Number(psRow.pid) && Number(psRow.pid) !== Number(ev.person_id)) ? Number(psRow.pid) : null;
                return [ev.id, { entry_type: 'death', entry_id: String(best.id), entry_role: 'subject', hint_person_id: hintPid, year: best.year, village: best.village || '', label: `${best.name || ''} ${best.surname || ''} (${best.year || ''}${best.age ? ', ' + (/р\.?$/i.test(String(best.age).trim()) ? String(best.age).trim() : String(best.age).trim() + ' р.') : ''}${best.village ? ', ' + best.village : ''})`.trim(), scan_url: best.scan_url || '', hash: `#/profile/death/${encodeURIComponent(best.id)}` }];
              }
            } else if (ev.event_type === 'marriage' && allSurs.length) {
              const r = await db.prepare(`
                SELECT id, year, groom_village, bride_village, groom_name, groom_surname, bride_name, bride_surname, scan_url
                FROM marriages
                WHERE (groom_surname IN (${surPh}) OR bride_surname IN (${surPh})) AND year BETWEEN ? AND ?
                LIMIT 20
              `).bind(...allSurs, ...allSurs, yr - 1, yr + 1).all();
              const hits = (r.results || []).filter(x => {
                const gMatch = !isFem && allSursLow.has(String(x.groom_surname || '').toLowerCase()) && firstNamesMatch(ev.person_name, x.groom_name);
                const bMatch = allSursLow.has(String(x.bride_surname || '').toLowerCase()) && firstNamesMatch(ev.person_name, x.bride_name);
                return gMatch || bMatch;
              });
              if (hits.length) {
                let evSpName = '';
                try {
                  const mo = ev.meta_json ? JSON.parse(ev.meta_json) : null;
                  evSpName = String(mo?.spouse_name || '').trim();
                } catch (_) {}
                if (!evSpName) {
                  const dm = String(ev.description || '').match(/(?:Подружжя|Spouse|Małżonek):\s*([^(;]+)/i);
                  if (dm) evSpName = dm[1].trim();
                }
                const spToks = evSpName.toLowerCase().replace(/[’'`"()]/g, '').split(/\s+/).filter(w => w.length >= 2);
                const scoreHit = (x) => {
                  let s = Number(x.year) === yr ? 20 : 0;
                  if (spToks.length) {
                    const xIsGroom = !isFem && allSursLow.has(String(x.groom_surname || '').toLowerCase()) && firstNamesMatch(ev.person_name, x.groom_name);
                    const oName = String(xIsGroom ? x.bride_name : x.groom_name || '').toLowerCase();
                    const oSur = String(xIsGroom ? x.bride_surname : x.groom_surname || '').toLowerCase();
                    if (oName && spToks.some(t => firstNamesMatch(t, oName))) s += 40;
                    if (oSur && spToks.some(t => oSur.startsWith(t.slice(0, 4)) || t.startsWith(oSur.slice(0, 4)))) s += 35;
                  }
                  return s;
                };
                const best = [...hits].sort((a, b) => scoreHit(b) - scoreHit(a))[0];
                const isGroom = !isFem && allSursLow.has(String(best.groom_surname || '').toLowerCase()) && firstNamesMatch(ev.person_name, best.groom_name);
                const role = isGroom ? 'groom' : 'bride';
                const psRow = await db.prepare(`
                  SELECT COALESCE(p.merged_into_id, ps.person_id) AS pid
                  FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id
                  WHERE ps.entry_type = 'marriage' AND ps.entry_id = ? AND ps.entry_role = ? AND ps.status = 'approved'
                  LIMIT 1
                `).bind(String(best.id), role).first();
                const hintPid = (psRow && Number(psRow.pid) && Number(psRow.pid) !== Number(ev.person_id)) ? Number(psRow.pid) : null;
                const vill = best.groom_village || best.bride_village || '';
                return [ev.id, { entry_type: 'marriage', entry_id: String(best.id), entry_role: role, hint_person_id: hintPid, year: best.year, village: vill, label: `${best.groom_name || ''} ${best.groom_surname || ''} + ${best.bride_name || ''} ${best.bride_surname || ''} (${best.year || ''})`.trim(), scan_url: best.scan_url || '', hash: `#/profile/marriage/${encodeURIComponent(best.id)}` }];
              }
            }
          } catch (_) {}
          return [ev.id, null];
        }));
        const hintMap = new Map(hints.filter(([, v]) => v));
        const hasBridgeReason = (mc) => {
          const rs = Array.isArray(mc?.reasons) ? mc.reasons : [];
          return rs.some(r => /батько|мати|дівоче|точна дата|father|mother|maiden|exact|ojciec|matka/i.test(String(r || '')));
        };
        for (const ev of pageItems) {
          if (hintMap.has(ev.id)) {
            const h = hintMap.get(ev.id);
            if (h.hint_person_id && !hasBridgeReason(ev.match_context)) {
              h.unbridged_warning = true;
            }
            ev.metric_hint = h;
          }
        }
      }

      // Enrich marriage events with structured spouse info & inferred year
      const linkedSpIds = new Set();
      for (const ev of pageItems) {
        if (ev.event_type !== 'marriage') continue;
        let metaObj = {};
        if (ev.meta_json) { try { metaObj = JSON.parse(ev.meta_json) || {}; } catch (_) {} }
        const mcSpRaw = String(ev.match_context?.gedSpouse || '').trim();
        const descSpM = String(ev.description || '').match(/(?:Подружжя|Spouse|Małżonek):\s*([^(;]+)/i);
        const spFromMc = mcSpRaw ? mcSpRaw.split(';')[0].replace(/\s*\([^)]*\)\s*$/g, '').trim() : '';
        ev.spouse_name = String(metaObj.spouse_name || (descSpM ? descSpM[1].trim() : '') || spFromMc || '').trim();
        ev.spouse_person_id = Number.isFinite(Number(metaObj.spouse_person_id)) && Number(metaObj.spouse_person_id) > 0 ? Number(metaObj.spouse_person_id) : null;
        ev.spouse_match_score = Number.isFinite(Number(metaObj.spouse_match_score)) && Number(metaObj.spouse_match_score) > 0 ? Number(metaObj.spouse_match_score) : null;
        if (ev.spouse_person_id) linkedSpIds.add(ev.spouse_person_id);
        if (!ev.event_date && !ev.event_year && mcSpRaw) {
          const spParts = mcSpRaw.split(/;\s*/).filter(Boolean);
          let targetPart = '';
          if (spParts.length === 1) {
            targetPart = spParts[0];
          } else if (ev.spouse_name) {
            const normSp = (s) => String(s || '').toLowerCase().replace(/[`'’ʼ]/g, '').replace(/\s+/g, ' ').trim();
            const want = normSp(ev.spouse_name);
            targetPart = spParts.find(pt => {
              const cleaned = normSp(pt.replace(/\s*\([^)]*\)\s*$/g, ''));
              return cleaned && (cleaned === want || cleaned.includes(want) || want.includes(cleaned));
            }) || '';
          }
          const ym = targetPart ? targetPart.match(/(1[6-9]\d{2}|20[0-2]\d)/) : null;
          if (ym) ev.inferred_marriage_year = Number(ym[1]);
        }
      }
      if (linkedSpIds.size) {
        const arr = [...linkedSpIds];
        const ph = arr.map(() => '?').join(',');
        const spRes = await db.prepare(`SELECT id, name, surname, maiden_surname, birth_date, birth_year, village, house FROM persons WHERE id IN (${ph})`).bind(...arr).all().catch(() => ({ results: [] }));
        const spById = new Map((spRes.results || []).map(r => [Number(r.id), r]));
        for (const ev of pageItems) {
          if (ev.spouse_person_id && spById.has(ev.spouse_person_id)) {
            ev.spouse_linked = spById.get(ev.spouse_person_id);
          }
        }
      }

      return jsonNoCache({
        items: pageItems,
        counts,
        typeCounts,
        tierCounts,
        status: statusF,
        type: hasTp ? typeF : 'all',
        tier: hasTier ? tierF : 'all',
        page,
        limit,
        total: totalForTab,
        totalPages: Math.max(1, Math.ceil(totalForTab / limit))
      });
    }

    if (path === 'admin/person-events/search-metrics' && request.method === 'GET') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const evType = String(url.searchParams.get('type') || 'death').trim().toLowerCase();
      const surnameRaw = String(url.searchParams.get('surname') || '').trim();
      const nameRaw = String(url.searchParams.get('name') || '').trim();
      const spSurnameRaw = String(url.searchParams.get('spouse_surname') || '').trim();
      const spNameRaw = String(url.searchParams.get('spouse_name') || '').trim();
      const rawSurTokens = surnameRaw.split(/[,;]+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
      const surTokens = [...new Set(rawSurTokens.flatMap(s => expandSurnameGenderForms(s)))].slice(0, 18);
      const nameTokens = nameRaw.split(/[,;]+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
      const rawSpSurTokens = spSurnameRaw.split(/[,;]+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
      const spSurTokens = [...new Set(rawSpSurTokens.flatMap(s => expandSurnameGenderForms(s)))].slice(0, 18);
      const spNameTokens = spNameRaw.split(/[,;]+/).map(s => s.trim()).filter(Boolean).slice(0, 10);
      const yFrom = parseInt(String(url.searchParams.get('year_from') || ''), 10) || 0;
      const yTo = parseInt(String(url.searchParams.get('year_to') || ''), 10) || 0;
      const village = String(url.searchParams.get('village') || '').trim();
      const house = String(url.searchParams.get('house') || '').trim();
      const curPid = parseInt(String(url.searchParams.get('person_id') || ''), 10) || 0;
      const birthYrParam = parseInt(String(url.searchParams.get('birth_year') || ''), 10) || 0;

      // Build smart similar name & surname suggestions (v25.62.0 + v25.74.5 spouse support)
      const capFirst = (w) => w ? (w.charAt(0).toUpperCase() + w.slice(1)) : '';
      const expandNamesList = (toks) => {
        const set = new Set();
        for (const nt of toks) {
          set.add(capFirst(nt));
          const grp = NAME_SYNONYM_MAP.get(nt.toLowerCase());
          if (Array.isArray(grp)) {
            for (const g of grp) {
              if (/^[а-яіїєґ']/i.test(g)) set.add(capFirst(g));
            }
          }
        }
        return [...set].slice(0, 6);
      };
      const expandedSurnamesSet = new Set(surTokens.map(capFirst));
      if (surTokens.length) {
        const baseSur = surTokens[0];
        const stem = baseSur.length >= 4 ? baseSur.slice(0, 3) : baseSur.slice(0, 2);
        if (stem.length >= 2) {
          try {
            const sSql = evType === 'marriage'
              ? `SELECT DISTINCT groom_surname AS s FROM marriages WHERE LOWER(groom_surname) LIKE LOWER(?) UNION SELECT DISTINCT bride_surname AS s FROM marriages WHERE LOWER(bride_surname) LIKE LOWER(?) LIMIT 20`
              : `SELECT DISTINCT surname AS s FROM deaths WHERE LOWER(surname) LIKE LOWER(?) LIMIT 20`;
            const sBinds = evType === 'marriage' ? [`${stem}%`, `${stem}%`] : [`${stem}%`];
            const sRes = await db.prepare(sSql).bind(...sBinds).all();
            for (const row of (sRes.results || [])) {
              const sv = String(row.s || '').trim();
              if (sv && Math.abs(sv.length - baseSur.length) <= 4 && expandedSurnamesSet.size < 6) {
                expandedSurnamesSet.add(sv);
              }
            }
          } catch (_) {}
        }
      }
      const expandedSpSurnamesSet = new Set(spSurTokens.map(capFirst));
      if (evType === 'marriage' && spSurTokens.length) {
        const baseSp = spSurTokens[0];
        const stem = baseSp.length >= 4 ? baseSp.slice(0, 3) : baseSp.slice(0, 2);
        if (stem.length >= 2) {
          try {
            const sRes = await db.prepare(`SELECT DISTINCT groom_surname AS s FROM marriages WHERE LOWER(groom_surname) LIKE LOWER(?) UNION SELECT DISTINCT bride_surname AS s FROM marriages WHERE LOWER(bride_surname) LIKE LOWER(?) LIMIT 20`).bind(`${stem}%`, `${stem}%`).all();
            for (const row of (sRes.results || [])) {
              const sv = String(row.s || '').trim();
              if (sv && Math.abs(sv.length - baseSp.length) <= 4 && expandedSpSurnamesSet.size < 6) {
                expandedSpSurnamesSet.add(sv);
              }
            }
          } catch (_) {}
        }
      }
      const expanded = {
        surnames: [...expandedSurnamesSet].slice(0, 6),
        names: expandNamesList(nameTokens),
        spouse_surnames: [...expandedSpSurnamesSet].slice(0, 6),
        spouse_names: expandNamesList(spNameTokens)
      };

      if (evType === 'marriage') {
        const conds = [];
        const binds = [];
        const buildSideCond = (prefix, sToks, nToks) => {
          const parts = [];
          const b = [];
          if (sToks.length) {
            parts.push(`(${sToks.map(() => `LOWER(${prefix}_surname) LIKE LOWER(?)`).join(' OR ')})`);
            for (const st of sToks) b.push(`%${st}%`);
          }
          if (nToks.length) {
            parts.push(`(${nToks.map(() => `LOWER(${prefix}_name) LIKE LOWER(?)`).join(' OR ')})`);
            for (const nt of nToks) b.push(`%${nt}%`);
          }
          return { sql: parts.length ? `(${parts.join(' AND ')})` : '', binds: b };
        };
        const hasMain = surTokens.length > 0 || nameTokens.length > 0;
        const hasSp = spSurTokens.length > 0 || spNameTokens.length > 0;
        if (hasMain && hasSp) {
          const gMain = buildSideCond('groom', surTokens, nameTokens);
          const bSp = buildSideCond('bride', spSurTokens, spNameTokens);
          const bMain = buildSideCond('bride', surTokens, nameTokens);
          const gSp = buildSideCond('groom', spSurTokens, spNameTokens);
          conds.push(`((${gMain.sql} AND ${bSp.sql}) OR (${bMain.sql} AND ${gSp.sql}))`);
          binds.push(...gMain.binds, ...bSp.binds, ...bMain.binds, ...gSp.binds);
        } else if (hasMain) {
          const gMain = buildSideCond('groom', surTokens, nameTokens);
          const bMain = buildSideCond('bride', surTokens, nameTokens);
          conds.push(`(${gMain.sql} OR ${bMain.sql})`);
          binds.push(...gMain.binds, ...bMain.binds);
        } else if (hasSp) {
          const gSp = buildSideCond('groom', spSurTokens, spNameTokens);
          const bSp = buildSideCond('bride', spSurTokens, spNameTokens);
          conds.push(`(${gSp.sql} OR ${bSp.sql})`);
          binds.push(...gSp.binds, ...bSp.binds);
        }
        const effFrom = yFrom > 1500 ? yFrom : (birthYrParam > 1600 ? birthYrParam + 13 : 0);
        const effTo = yTo > 1500 ? yTo : (birthYrParam > 1600 ? birthYrParam + 75 : 0);
        if (effFrom > 1500) { conds.push('year >= ?'); binds.push(effFrom); }
        if (effTo > 1500) { conds.push('year <= ?'); binds.push(effTo); }
        if (village) {
          conds.push('(LOWER(groom_village) = LOWER(?) OR LOWER(bride_village) = LOWER(?))');
          binds.push(village, village);
        }
        if (house) {
          conds.push('(LOWER(groom_house) LIKE LOWER(?) OR LOWER(bride_house) LIKE LOWER(?))');
          binds.push(`%${house}%`, `%${house}%`);
        }
        if (!conds.length) return jsonNoCache({ items: [], expanded });
        const rows = await db.prepare(`
          SELECT id, marriage_date, year, groom_name, groom_surname, groom_age, groom_village, groom_house,
                 bride_name, bride_surname, bride_age, bride_village, bride_house,
                 groom_father_name, bride_father_name, book, page, note, scan_url
          FROM marriages
          WHERE ${conds.join(' AND ')}
          ORDER BY year ASC, id ASC
          LIMIT 40
        `).bind(...binds).all();
        const list = rows.results || [];
        const eids = list.map(x => String(x.id));
        const psMap = new Map();
        if (eids.length) {
          const ph = eids.map(() => '?').join(',');
          const psRows = await db.prepare(`
            SELECT ps.entry_id, ps.entry_role, COALESCE(p.merged_into_id, ps.person_id) AS pid
            FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id
            WHERE ps.status = 'approved' AND ps.entry_type = 'marriage' AND ps.entry_id IN (${ph})
          `).bind(...eids).all();
          for (const pr of (psRows.results || [])) {
            psMap.set(`${pr.entry_id}:${pr.entry_role}`, Number(pr.pid));
          }
        }
        const surLows = surTokens.map(s => s.toLowerCase());
        const namLows = nameTokens.map(s => s.toLowerCase());
        const items = list.map(m => {
          const bSur = String(m.bride_surname || '').toLowerCase();
          const gSur = String(m.groom_surname || '').toLowerCase();
          const bNam = String(m.bride_name || '').toLowerCase();
          const gNam = String(m.groom_name || '').toLowerCase();
          const hitBrideSur = !surLows.length || surLows.some(s => bSur.includes(s));
          const hitGroomSur = !surLows.length || surLows.some(s => gSur.includes(s));
          const hitBrideNam = !namLows.length || namLows.some(n => bNam.includes(n));
          const hitGroomNam = !namLows.length || namLows.some(n => gNam.includes(n));
          const isBride = (hitBrideSur && hitBrideNam) && !(hitGroomSur && hitGroomNam);
          const role = isBride ? 'bride' : 'groom';
          const linkedPid = psMap.get(`${m.id}:${role}`) || null;
          const alreadyLinked = Boolean(linkedPid && curPid && linkedPid === curPid);
          const hintPid = (linkedPid && linkedPid !== curPid) ? linkedPid : null;
          const vill = isBride ? (m.bride_village || m.groom_village || '') : (m.groom_village || m.bride_village || '');
          const hou = isBride ? (m.bride_house || m.groom_house || '') : (m.groom_house || m.bride_house || '');
          const title = `${m.groom_name || ''} ${m.groom_surname || ''} + ${m.bride_name || ''} ${m.bride_surname || ''}`.trim();
          const dt = m.marriage_date || (m.year ? String(m.year) : '');
          const noteParts = [
            m.groom_father_name ? `батько нар.: ${m.groom_father_name}` : '',
            m.bride_father_name ? `батько нар-ї: ${m.bride_father_name}` : '',
            m.note || '',
            m.book ? `${m.book}${m.page ? ', с. ' + m.page : ''}` : ''
          ].filter(Boolean);
          return {
            entry_type: 'marriage',
            entry_id: String(m.id),
            entry_role: role,
            hint_person_id: hintPid,
            already_linked: alreadyLinked,
            date: dt,
            year: m.year || null,
            age: isBride ? (m.bride_age || '') : (m.groom_age || ''),
            village: vill,
            house: hou,
            title,
            note: noteParts.join(' · '),
            has_scan: Boolean(m.scan_url),
            label: `${title} (${dt}${vill ? ', ' + vill : ''}${hou ? ', буд. №' + hou : ''})`.trim(),
            hash: `#/profile/marriage/${encodeURIComponent(m.id)}`
          };
        });
        items.sort((a, b) => Number(Boolean(a.already_linked)) - Number(Boolean(b.already_linked)));
        return jsonNoCache({ items, expanded });
      } else {
        const conds = [];
        const binds = [];
        if (surTokens.length) {
          conds.push(`(${surTokens.map(() => 'LOWER(surname) LIKE LOWER(?)').join(' OR ')})`);
          for (const st of surTokens) binds.push(`%${st}%`);
        }
        if (nameTokens.length) {
          conds.push(`(${nameTokens.map(() => 'LOWER(name) LIKE LOWER(?)').join(' OR ')})`);
          for (const nt of nameTokens) binds.push(`%${nt}%`);
        }
        if (yFrom > 1500) { conds.push('year >= ?'); binds.push(yFrom); }
        if (yTo > 1500) { conds.push('year <= ?'); binds.push(yTo); }
        if (village) { conds.push('LOWER(village) = LOWER(?)'); binds.push(village); }
        if (house) { conds.push('LOWER(house) LIKE LOWER(?)'); binds.push(`%${house}%`); }
        if (!conds.length) return jsonNoCache({ items: [], expanded });
        const rows = await db.prepare(`
          SELECT id, name, surname, death_date, year, village, house, age, book, page, note, scan_url
          FROM deaths
          WHERE ${conds.join(' AND ')}
          ORDER BY year ASC, id ASC
          LIMIT 40
        `).bind(...binds).all();
        const list = rows.results || [];
        const eids = list.map(x => String(x.id));
        const psMap = new Map();
        if (eids.length) {
          const ph = eids.map(() => '?').join(',');
          const psRows = await db.prepare(`
            SELECT ps.entry_id, COALESCE(p.merged_into_id, ps.person_id) AS pid
            FROM person_sources ps LEFT JOIN persons p ON p.id = ps.person_id
            WHERE ps.status = 'approved' AND ps.entry_type = 'death' AND ps.entry_id IN (${ph})
          `).bind(...eids).all();
          for (const pr of (psRows.results || [])) {
            psMap.set(String(pr.entry_id), Number(pr.pid));
          }
        }
        const items = list.map(d => {
          const linkedPid = psMap.get(String(d.id)) || null;
          const hintPid = (linkedPid && linkedPid !== curPid) ? linkedPid : null;
          const title = `${d.name || ''} ${d.surname || ''}`.trim();
          const dt = d.death_date || (d.year ? String(d.year) : '');
          const ageStr = d.age ? (/р\.?|міс|дн|тиж/i.test(String(d.age)) ? String(d.age).trim() : `${String(d.age).trim()} р.`) : '';
          const noteParts = [d.note || '', d.book ? `${d.book}${d.page ? ', с. ' + d.page : ''}` : ''].filter(Boolean);
          return {
            entry_type: 'death',
            entry_id: String(d.id),
            entry_role: 'subject',
            hint_person_id: hintPid,
            date: dt,
            year: d.year || null,
            age: ageStr,
            village: d.village || '',
            house: d.house || '',
            title,
            note: noteParts.join(' · '),
            has_scan: Boolean(d.scan_url),
            label: `${title} (${dt}${ageStr ? ', ' + ageStr : ''}${d.village ? ', ' + d.village : ''}${d.house ? ', буд. №' + d.house : ''})`.trim(),
            hash: `#/profile/death/${encodeURIComponent(d.id)}`
          };
        });
        return jsonNoCache({ items, expanded });
      }
    }

    if (path === 'admin/person-events/moderate' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const action = String(body.action || '').trim().toLowerCase();
      if (!['approve', 'reject', 'delete', 'update'].includes(action)) {
        return jsonNoCache({ error: 'Невідома дія' }, 400);
      }

      const backfillDeathYears = async (idsList) => {
        if (!idsList || !idsList.length) return;
        for (let i = 0; i < idsList.length; i += 60) {
          const chunk = idsList.slice(i, i + 60);
          const ph = chunk.map(() => '?').join(',');
          const rows = await db.prepare(`SELECT person_id, event_year FROM person_events WHERE id IN (${ph}) AND event_type = 'death' AND event_year IS NOT NULL`).bind(...chunk).all();
          const stmts = (rows.results || []).map(r => db.prepare(`UPDATE persons SET death_year = ? WHERE id = ? AND death_year IS NULL`).bind(Number(r.event_year), Number(r.person_id)));
          if (stmts.length) await db.batch(stmts);
        }
      };

      if (body.all_pending === true) {
        const validTypes = ['birth', 'baptism', 'marriage', 'death', 'burial', 'migration', 'other'];
        const evTypeF = String(body.event_type || '').trim().toLowerCase();
        const tierScope = String(body.tier || '').trim().toLowerCase(); // 'green' | 'dup_metric' | ''
        const hasTp = validTypes.includes(evTypeF);

        if (tierScope === 'green' || tierScope === 'dup_metric') {
          const conds = ["e.status = 'pending'"];
          const binds = [];
          if (hasTp) { conds.push('e.event_type = ?'); binds.push(evTypeF); }
          const allPend = await db.prepare(`
            SELECT e.*, p.birth_year AS person_birth_year, p.death_year AS person_death_year,
                   (SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = e.person_id AND ps.entry_type = 'death' AND ps.status = 'approved') AS has_death_src,
                   (SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = e.person_id AND ps.entry_type = 'marriage' AND ps.status = 'approved') AS has_marriage_src
            FROM person_events e
            LEFT JOIN persons p ON p.id = e.person_id
            WHERE ${conds.join(' AND ')}
          `).bind(...binds).all();
          const matchedIds = (allPend.results || [])
            .map(evaluatePersonEventRow)
            .filter(ev => tierScope === 'dup_metric' ? ev.triage_code === 'dup_metric' : ev.triage === 'green')
            .map(ev => Number(ev.id));
          if (!matchedIds.length) return jsonNoCache({ ok: true, affected: 0 });
          const newSt = action === 'approve' ? 'approved' : 'rejected';
          let affected = 0;
          for (let i = 0; i < matchedIds.length; i += 80) {
            const chunk = matchedIds.slice(i, i + 80);
            const ph = chunk.map(() => '?').join(',');
            const r = action === 'delete'
              ? await db.prepare(`DELETE FROM person_events WHERE id IN (${ph})`).bind(...chunk).run()
              : await db.prepare(`UPDATE person_events SET status = ? WHERE id IN (${ph})`).bind(newSt, ...chunk).run();
            affected += Number(r.meta?.changes || 0);
          }
          if (action === 'approve') await backfillDeathYears(matchedIds);
          return jsonNoCache({ ok: true, status: newSt, affected });
        }

        if (action === 'delete') {
          const r = hasTp
            ? await db.prepare(`DELETE FROM person_events WHERE status = 'pending' AND event_type = ?`).bind(evTypeF).run()
            : await db.prepare(`DELETE FROM person_events WHERE status = 'pending'`).run();
          return jsonNoCache({ ok: true, affected: Number(r.meta?.changes || 0) });
        }
        const newSt = action === 'approve' ? 'approved' : 'rejected';
        const pendIdsRes = hasTp
          ? await db.prepare(`SELECT id FROM person_events WHERE status = 'pending' AND event_type = ?`).bind(evTypeF).all()
          : await db.prepare(`SELECT id FROM person_events WHERE status = 'pending'`).all();
        const pendIds = (pendIdsRes.results || []).map(x => Number(x.id));
        const r = hasTp
          ? await db.prepare(`UPDATE person_events SET status = ? WHERE status = 'pending' AND event_type = ?`).bind(newSt, evTypeF).run()
          : await db.prepare(`UPDATE person_events SET status = ? WHERE status = 'pending'`).bind(newSt).run();
        if (action === 'approve') await backfillDeathYears(pendIds);
        return jsonNoCache({ ok: true, status: newSt, affected: Number(r.meta?.changes || 0) });
      }

      const rawIds = Array.isArray(body.ids) ? body.ids : (body.id ? [body.id] : []);
      const ids = [...new Set(rawIds.map(x => parseInt(String(x), 10)).filter(n => Number.isFinite(n) && n > 0))].slice(0, 200);
      if (!ids.length) return jsonNoCache({ error: 'Не обрано жодної події' }, 400);
      const ph = ids.map(() => '?').join(',');
      if (action === 'delete') {
        const r = await db.prepare(`DELETE FROM person_events WHERE id IN (${ph})`).bind(...ids).run();
        return jsonNoCache({ ok: true, deleted: Number(r.meta?.changes || ids.length) });
      }
      // Optional inline edits for single event (date, place, house, spouse_name, spouse_person_id)
      const hasInlineEdits = ids.length === 1 && (
        body.event_date !== undefined || body.event_year !== undefined || body.place !== undefined ||
        body.house !== undefined || body.spouse_name !== undefined || body.spouse_person_id !== undefined
      );
      if (hasInlineEdits) {
        const curEv = await db.prepare('SELECT id, person_id, event_date, event_year, place, house, meta_json FROM person_events WHERE id = ?').bind(ids[0]).first();
        if (curEv) {
          let metaObj = {};
          if (curEv.meta_json) { try { metaObj = JSON.parse(curEv.meta_json) || {}; } catch (_) {} }
          if (body.spouse_name !== undefined) {
            const sn = String(body.spouse_name || '').trim().slice(0, 120);
            if (sn) metaObj.spouse_name = sn; else delete metaObj.spouse_name;
          }
          if (body.spouse_person_id !== undefined) {
            if (body.spouse_person_id === null || body.spouse_person_id === '' || Number(body.spouse_person_id) <= 0) {
              delete metaObj.spouse_person_id;
              delete metaObj.spouse_match_score;
            } else {
              const rSp = await resolveActivePersonId(db, Number(body.spouse_person_id));
              if (rSp && rSp !== Number(curEv.person_id)) metaObj.spouse_person_id = rSp;
            }
          }
          const nextDate = body.event_date !== undefined ? String(body.event_date || '').trim().slice(0, 60) : (curEv.event_date || '');
          const yrFromNext = nextDate.match(/(1[6-9]\d{2}|20[0-2]\d)/);
          let nextYear = curEv.event_year;
          if (body.event_year !== undefined) {
            const parsedY = parseInt(String(body.event_year ?? ''), 10);
            nextYear = (Number.isFinite(parsedY) && parsedY > 1500) ? parsedY : (yrFromNext ? Number(yrFromNext[1]) : null);
          } else if (body.event_date !== undefined && yrFromNext) {
            nextYear = Number(yrFromNext[1]);
          }
          const nextPlace = body.place !== undefined ? String(body.place || '').trim().slice(0, 160) : (curEv.place || '');
          const nextHouse = body.house !== undefined ? String(body.house || '').trim().slice(0, 40) : (curEv.house || '');
          await db.prepare('UPDATE person_events SET event_date = ?, event_year = ?, place = ?, house = ?, meta_json = ? WHERE id = ?')
            .bind(nextDate, nextYear, nextPlace, nextHouse, JSON.stringify(metaObj), ids[0]).run();
        }
      }
      if (action === 'update') {
        return jsonNoCache({ ok: true, updated: 1 });
      }
      const newSt = action === 'approve' ? 'approved' : 'rejected';
      const r = await db.prepare(`UPDATE person_events SET status = ? WHERE id IN (${ph})`).bind(newSt, ...ids).run();
      let closedMirrors = 0;
      if (action === 'approve') {
        await backfillDeathYears(ids);
        // Auto-close mirror pending manual marriage event on linked spouse so moderator never approves the same manual marriage twice
        try {
          const apprRows = await db.prepare(`SELECT id, person_id, event_type, event_year, meta_json FROM person_events WHERE id IN (${ph}) AND event_type = 'marriage'`).bind(...ids).all();
          for (const ar of (apprRows.results || [])) {
            let mObj = {};
            if (ar.meta_json) { try { mObj = JSON.parse(ar.meta_json) || {}; } catch (_) {} }
            const spPid = Number(mObj.spouse_person_id || 0);
            if (spPid > 0 && spPid !== Number(ar.person_id)) {
              const candMirrors = await db.prepare(`SELECT id, event_year, meta_json FROM person_events WHERE person_id = ? AND event_type = 'marriage' AND status = 'pending' AND id != ?`).bind(spPid, ar.id).all();
              for (const cm of (candMirrors.results || [])) {
                const yrOk = !ar.event_year || !cm.event_year || Math.abs(Number(ar.event_year) - Number(cm.event_year)) <= 2;
                let cmMeta = {};
                if (cm.meta_json) { try { cmMeta = JSON.parse(cm.meta_json) || {}; } catch (_) {} }
                const spBackOk = !cmMeta.spouse_person_id || Number(cmMeta.spouse_person_id) === Number(ar.person_id);
                if (yrOk && spBackOk) {
                  await db.prepare(`UPDATE person_events SET status = 'rejected' WHERE id = ?`).bind(cm.id).run();
                  closedMirrors++;
                }
              }
            }
          }
        } catch (_) {}
      }
      return jsonNoCache({ ok: true, status: newSt, affected: Number(r.meta?.changes || ids.length), closedMirrors });
    }

    if (path === 'admin/person-events/queue-extra-marriage' && request.method === 'POST') {
      const { user: staffUser, error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const srcEvId = parseInt(String(body.source_event_id || ''), 10) || 0;
      const spName = String(body.spouse_name || '').trim().slice(0, 120);
      const evYr = parseInt(String(body.event_year || ''), 10) || null;
      if (!srcEvId || (!spName && !evYr)) return jsonNoCache({ error: 'Не вказано дані шлюбу' }, 400);
      const srcEv = await db.prepare('SELECT * FROM person_events WHERE id = ?').bind(srcEvId).first();
      if (!srcEv) return jsonNoCache({ error: 'Вихідну подію не знайдено' }, 404);

      const dup = await db.prepare(
        `SELECT id FROM person_events WHERE person_id = ? AND event_type = 'marriage' AND status != 'rejected' AND (event_year = ? OR (? != '' AND description LIKE ?)) LIMIT 1`
      ).bind(srcEv.person_id, evYr || -1, spName, `%${spName}%`).first();
      if (dup) return jsonNoCache({ ok: true, alreadyExists: true, id: dup.id });

      let meta = {};
      try { meta = srcEv.meta_json ? JSON.parse(srcEv.meta_json) : {}; } catch (_) {}
      meta.spouse_name = spName;
      delete meta.spouse_person_id;
      delete meta.spouse_match_score;
      const desc = spName ? `Подружжя: ${spName} (із родинного дерева GEDCOM)` : 'Із родинного дерева (GEDCOM)';
      const ins = await db.prepare(
        `INSERT INTO person_events (person_id, event_type, event_date, event_year, is_approx, place, house, description, source_entry_type, source_entry_id, status, meta_json, created_by_user_id)
         VALUES (?, 'marriage', ?, ?, 0, '', '', ?, 'gedcom', '', 'pending', ?, ?)`
      ).bind(srcEv.person_id, evYr ? String(evYr) : '', evYr, desc, JSON.stringify(meta), staffUser?.id || 1).run();
      return jsonNoCache({ ok: true, id: Number(ins.meta?.last_row_id || 0) });
    }

    if (path === 'admin/records/fix-fields' && request.method === 'POST') {
      const { user: staffUser, error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const tbl = String(body.table_name || '').trim().toLowerCase();
      const recId = String(body.record_id || '').trim();
      const updates = body.updates && typeof body.updates === 'object' ? body.updates : {};
      const reason = String(body.reason || '').trim().slice(0, 300);
      const srcEvId = parseInt(String(body.source_event_id || ''), 10) || null;
      const ALLOW = {
        births: new Set(['mother_name', 'mother_maiden', 'mf_name', 'mm_name', 'mm_maiden', 'father_name', 'ff_name', 'fm_name', 'fm_maiden', 'name', 'surname', 'birth_date', 'house', 'village', 'note']),
        marriages: new Set(['groom_name', 'groom_surname', 'groom_father_name', 'groom_mother_name', 'groom_mother_maiden', 'bride_name', 'bride_surname', 'bride_father_name', 'bride_mother_name', 'bride_mother_maiden', 'marriage_date', 'groom_house', 'bride_house', 'note']),
        deaths: new Set(['name', 'surname', 'father_name', 'mother_name', 'death_date', 'age', 'house', 'village', 'note']),
        graves: new Set(['name', 'surname', 'birth_date', 'death_date', 'cemetery', 'note'])
      };
      if (!ALLOW[tbl] || !recId) return jsonNoCache({ error: 'Некоректна таблиця або ID запису' }, 400);
      const curRow = await db.prepare(`SELECT * FROM ${tbl} WHERE id = ?`).bind(recId).first();
      if (!curRow) return jsonNoCache({ error: `Запис ${tbl} #${recId} не знайдено` }, 404);
      const setClauses = [];
      const setBinds = [];
      const changed = [];
      for (const [k, rawV] of Object.entries(updates)) {
        if (!ALLOW[tbl].has(k)) continue;
        const newVal = String(rawV ?? '').trim().slice(0, 300);
        const oldVal = String(curRow[k] ?? '').trim();
        if (newVal === oldVal) continue;
        setClauses.push(`${k} = ?`);
        setBinds.push(newVal);
        changed.push({ field: k, oldVal, newVal });
      }
      if (!changed.length) return jsonNoCache({ ok: true, changed: [], message: 'Поля вже актуальні' });
      await db.prepare(`UPDATE ${tbl} SET ${setClauses.join(', ')} WHERE id = ?`).bind(...setBinds, recId).run();
      const bookVal = String(curRow.book || '');
      const pageVal = String(curRow.page || '');
      for (const ch of changed) {
        await db.prepare(
          `INSERT INTO record_corrections (table_name, record_id, book, page, field_name, old_value, new_value, reason, source_event_id, applied_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(tbl, recId, bookVal, pageVal, ch.field, ch.oldVal, ch.newVal, reason, srcEvId, staffUser?.id || 0).run();
      }
      // If mother fields changed on a birth record, drop stale auto mother_of links in person_relations
      if (tbl === 'births' && changed.some(c => c.field === 'mother_name' || c.field === 'mother_maiden')) {
        await db.prepare(`DELETE FROM person_relations WHERE relation_type = 'mother_of' AND to_entry_type = 'birth' AND to_entry_id = ?`).bind(recId).run().catch(() => {});
      }
      const summary = changed.map(c => `${c.field}: "${c.oldVal}" → "${c.newVal}"`).join('; ');
      await logAudit(db, staffUser, 'record_index_fix', `${tbl} #${recId}`, `Виправлено індексацію ${tbl} #${recId}: ${summary}${reason ? ` (${reason})` : ''}`);
      return jsonNoCache({ ok: true, changed });
    }

    if (path === 'admin/record-corrections' && request.method === 'GET') {
      const { error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const fmt = String(url.searchParams.get('format') || 'json').toLowerCase();
      const onlyUnexp = url.searchParams.get('only_unexported') === '1';
      const rowsRes = await db.prepare(
        `SELECT * FROM record_corrections ${onlyUnexp ? 'WHERE exported_to_sheets = 0' : ''} ORDER BY id DESC LIMIT 1000`
      ).all();
      const items = rowsRes.results || [];
      if (fmt === 'csv') {
        const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const header = ['ID', 'Таблиця', 'ID запису', 'Книга', 'Стор.', 'Поле', 'Було', 'Стало', 'Причина', 'Дата', 'В Sheets'];
        const lines = [header.map(csvEsc).join(',')];
        for (const r of items) {
          lines.push([r.id, r.table_name, r.record_id, r.book, r.page, r.field_name, r.old_value, r.new_value, r.reason, r.created_at, r.exported_to_sheets ? 'Так' : 'Ні'].map(csvEsc).join(','));
        }
        return new Response('\uFEFF' + lines.join('\r\n'), {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="kamianka_index_corrections.csv"',
            'Cache-Control': 'no-store'
          }
        });
      }
      return jsonNoCache({ items, unexportedCount: items.filter(x => !x.exported_to_sheets).length });
    }

    if (path === 'admin/record-corrections/mark-exported' && request.method === 'POST') {
      const { error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const ids = Array.isArray(body.ids) ? body.ids.map(x => parseInt(String(x), 10)).filter(n => n > 0) : [];
      if (ids.length) {
        const ph = ids.map(() => '?').join(',');
        await db.prepare(`UPDATE record_corrections SET exported_to_sheets = 1 WHERE id IN (${ph})`).bind(...ids).run();
      } else {
        await db.prepare(`UPDATE record_corrections SET exported_to_sheets = 1 WHERE exported_to_sheets = 0`).run();
      }
      return jsonNoCache({ ok: true });
    }

    if (path === 'admin/person-events/move-to-new-person' && request.method === 'POST') {
      const { user: staffUser, error: staffErr } = await requireStaff(request, env, db, 'moderator');
      if (staffErr) return staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const evId = parseInt(String(body.event_id || body.id || ''), 10) || 0;
      if (!evId) return jsonNoCache({ error: 'Не вказано event_id' }, 400);
      const ev = await db.prepare('SELECT * FROM person_events WHERE id = ?').bind(evId).first();
      if (!ev) return jsonNoCache({ error: 'Подію не знайдено' }, 404);
      const oldP = await db.prepare('SELECT * FROM persons WHERE id = ?').bind(ev.person_id).first();
      let meta = {};
      try { meta = ev.meta_json ? JSON.parse(ev.meta_json) : {}; } catch (_) {}

      const gedFull = String(meta.gedName || '').trim();
      const parts = gedFull.split(/\s+/).filter(Boolean);
      const newName = parts.length >= 2 ? parts[0] : (oldP?.name || parts[0] || '');
      const newSurname = parts.length >= 2 ? parts.slice(1).join(' ') : (oldP?.surname || '');
      const newBd = String(meta.gedBirthDate || '').trim();
      const ym = newBd.match(/(1[7-9]\d{2}|20[0-2]\d)/);
      const newBy = ym ? Number(ym[1]) : null;
      const gPlaceRaw = String(meta.gedBirthPlace || ev.place || oldP?.village || '').trim();
      const newVil = gPlaceRaw.split(',')[0].replace(/^с\.\s*/i, '').trim() || (oldP?.village || '');
      const houseM = gPlaceRaw.match(/(?:буд\.?\s*№?|№|\b)(\d+[а-яА-Яa-zA-Z]?)\s*$/);
      const newHouse = String(ev.house || (houseM ? houseM[1] : '') || '').trim();
      const newDd = ev.event_type === 'death' ? String(ev.event_date || ev.event_year || '') : '';
      const newDy = ev.event_type === 'death' && ev.event_year ? Number(ev.event_year) : null;
      const bioParts = [];
      if (meta.gedFather) bioParts.push(`Батько (GEDCOM): ${meta.gedFather}`);
      if (meta.gedMother) bioParts.push(`Мати (GEDCOM): ${meta.gedMother}`);
      const bioNote = bioParts.join('; ');

      const ins = await db.prepare(
        `INSERT INTO persons (name, surname, gender, village, house, birth_date, birth_year, death_date, death_year, is_birth_approx, bio_note, origin, status, created_by_user_id, updated_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'gedcom_split', 'active', ?, ?)`
      ).bind(
        newName, newSurname, oldP?.gender || '', newVil, newHouse,
        newBd, newBy, newDd, newDy, newBd && !/^\d{2}\.\d{2}\.\d{4}$/.test(newBd) ? 1 : 0,
        bioNote, staffUser?.id || 0, staffUser?.id || 0
      ).run();
      const newPid = Number(ins.meta?.last_row_id || 0);
      if (!newPid) return jsonNoCache({ error: 'Не вдалося створити картку особи' }, 500);

      await db.prepare(`UPDATE person_events SET person_id = ?, status = 'approved' WHERE id = ?`).bind(newPid, evId).run();
      const newFullName = `${newName} ${newSurname}`.trim() || `Особа #${newPid}`;
      await logAudit(db, staffUser, 'person_create_from_gedcom', `#${newPid}`, `Створено окрему картку #${newPid} (${newFullName}, нар. ${newBd || '?'}) та перенесено подію #${evId} із #${ev.person_id}`);
      return jsonNoCache({ ok: true, newPersonId: newPid, newPersonName: newFullName, movedEventId: evId, oldPersonId: ev.person_id });
    }

    if (path === 'admin/person-events/deep-ai-check' && request.method === 'POST') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const eventId = parseInt(String(body.event_id || ''), 10) || 0;
      let mainPid = parseInt(String(body.person_id || ''), 10) || 0;
      const dupPid = parseInt(String(body.dup_person_id || ''), 10) || 0;
      const extraImgBase64 = String(body.extra_image_base64 || '').trim();
      const extraImgMime = String(body.extra_image_mime || 'image/jpeg').trim();

      let evRow = null;
      if (eventId) {
        evRow = await db.prepare('SELECT * FROM person_events WHERE id = ?').bind(eventId).first();
        if (evRow && !mainPid) mainPid = Number(evRow.person_id || 0);
      }
      if (!mainPid) return jsonNoCache({ error: 'Не вказано особу для перевірки' }, 400);

      // Helper to load full dossier of a person + collect scans
      const loadDossier = async (pid, roleTag) => {
        if (!pid) return null;
        const bundle = await loadCanonicalPersonBundle(db, pid);
        if (!bundle || !bundle.person) return null;
        const p = bundle.person;
        const srcs = bundle.sources || [];
        const bIds = srcs.filter(s => s.entry_type === 'birth').map(s => String(s.entry_id));
        const mIds = srcs.filter(s => s.entry_type === 'marriage').map(s => String(s.entry_id));
        const dIds = srcs.filter(s => s.entry_type === 'death').map(s => String(s.entry_id));
        const gIds = srcs.filter(s => s.entry_type === 'grave').map(s => String(s.entry_id));
        const qByIds = async (tbl, ids, cols) => {
          if (!ids.length) return [];
          const ph = ids.map(() => '?').join(',');
          const r = await db.prepare(`SELECT ${cols} FROM ${tbl} WHERE id IN (${ph})`).bind(...ids).all().catch(() => ({ results: [] }));
          return r.results || [];
        };
        const [births, marriages, deaths, graves] = await Promise.all([
          qByIds('births', bIds, 'id, birth_date, year, name, surname, village, house, father_name, mother_name, mother_maiden, ff_name, fm_name, fm_maiden, mf_name, mm_name, mm_maiden, status, book, page, note, scan_url'),
          qByIds('marriages', mIds, 'id, marriage_date, year, groom_name, groom_surname, groom_age, groom_village, groom_house, groom_father_name, groom_mother_name, groom_mother_maiden, bride_name, bride_surname, bride_age, bride_village, bride_house, bride_father_name, bride_mother_name, bride_mother_maiden, witnesses, book, page, note, scan_url'),
          qByIds('deaths', dIds, 'id, death_date, year, name, surname, age, village, house, book, page, note, scan_url'),
          qByIds('graves', gIds, 'id, name, surname, birth_date, death_date, cemetery, note, photo_url')
        ]);
        // Human tag for this card (e.g. "Основна · Нар. 1832" or "Дубль · Шлюб 1856")
        const bYr = births[0]?.year || p.birth_year || '';
        const mYr = marriages[0]?.year || '';
        const dYr = deaths[0]?.year || p.death_year || '';
        const shortDesc = births.length && bYr ? `Нар. ${bYr}`
          : (marriages.length && mYr ? `Шлюб ${mYr}`
          : (deaths.length && dYr ? `Смерть ${dYr}`
          : (bYr ? `~${bYr}` : 'картка')));
        const cardTag = `${roleTag} · ${shortDesc}`;

        const scans = [];
        for (const b of births) {
          if (b.scan_url) scans.push({ url: b.scan_url, cardTag, tagCls: roleTag === 'Дубль' ? 'tag-dup' : 'tag-main', humanLabel: `${roleTag} · Народження ${b.birth_date || b.year || ''}`.trim(), hint: `Народження: ${b.name || ''} ${b.surname || ''}, дата ${b.birth_date || b.year || ''}, буд. №${b.house || '?'}, стор. ${b.page || '?'}` });
        }
        for (const m of marriages) {
          if (m.scan_url) scans.push({ url: m.scan_url, cardTag, tagCls: roleTag === 'Дубль' ? 'tag-dup' : 'tag-main', humanLabel: `${roleTag} · Шлюб ${m.marriage_date || m.year || ''}`.trim(), hint: `Шлюб: ${m.groom_name || ''} ${m.groom_surname || ''} + ${m.bride_name || ''} ${m.bride_surname || ''}, дата ${m.marriage_date || m.year || ''}, стор. ${m.page || '?'}` });
        }
        for (const d of deaths) {
          if (d.scan_url) scans.push({ url: d.scan_url, cardTag, tagCls: roleTag === 'Дубль' ? 'tag-dup' : 'tag-main', humanLabel: `${roleTag} · Смерть ${d.death_date || d.year || ''}`.trim(), hint: `Смерть: ${d.name || ''} ${d.surname || ''}, дата ${d.death_date || d.year || ''}, вік ${d.age || '?'}, буд. №${d.house || '?'}, стор. ${d.page || '?'}` });
        }
        return { p, cardTag, births, marriages, deaths, graves, events: bundle.events || [], scans };
      };

      const [mainD, dupD] = await Promise.all([
        loadDossier(mainPid, 'Основна'),
        dupPid ? loadDossier(dupPid, 'Дубль') : Promise.resolve(null)
      ]);
      if (!mainD) return jsonNoCache({ error: 'Основну картку не знайдено' }, 404);

      // Extract Google Drive file ID and fetch up to 4 scans as base64
      const extractGdriveId = (u) => {
        const s = String(u || '');
        const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,})/);
        if (m1) return m1[1];
        const m2 = s.match(/drive\.google\.com\/open\?[^#]*id=([a-zA-Z0-9_-]{15,})/);
        if (m2) return m2[1];
        const m3 = s.match(/drive\.google\.com\/uc\?[^#]*id=([a-zA-Z0-9_-]{15,})/);
        if (m3) return m3[1];
        return null;
      };
      const arrayBufToBase64 = (buf) => {
        const bytes = new Uint8Array(buf);
        let bin = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(bin);
      };

      const allScans = [];
      const seenUrls = new Set();
      for (const s of [...(dupD?.scans || []), ...(mainD?.scans || [])]) {
        if (!s.url || seenUrls.has(s.url)) continue;
        seenUrls.add(s.url);
        allScans.push(s);
      }

      const scanResults = [];
      const geminiImages = [];
      let hasLockedScans = false;

      for (const sc of allScans.slice(0, 4)) {
        const gid = extractGdriveId(sc.url);
        if (gid) {
          try {
            const ctrl = new AbortController();
            const tm = setTimeout(() => ctrl.abort(), 9000);
            const imgUrl = `https://lh3.googleusercontent.com/d/${gid}=w2000`;
            const resp = await fetch(imgUrl, { signal: ctrl.signal, redirect: 'follow' });
            clearTimeout(tm);
            const ct = String(resp.headers.get('content-type') || '').toLowerCase();
            if (resp.ok && ct.startsWith('image/')) {
              const ab = await resp.arrayBuffer();
              if (ab.byteLength > 2000 && ab.byteLength <= 3800000) {
                geminiImages.push({
                  mimeType: ct.split(';')[0],
                  data: arrayBufToBase64(ab),
                  label: `${sc.humanLabel} (${sc.hint})`
                });
                scanResults.push({ tag: sc.humanLabel, tagCls: sc.tagCls, status: 'ok', text: 'прочитано (Google Drive)' });
                continue;
              }
            }
            scanResults.push({ tag: sc.humanLabel, tagCls: sc.tagCls, status: 'locked', text: 'не вдалося завантажити з Google Drive' });
            hasLockedScans = true;
          } catch (_) {
            scanResults.push({ tag: sc.humanLabel, tagCls: sc.tagCls, status: 'locked', text: 'таймаут завантаження Google Drive' });
            hasLockedScans = true;
          }
        } else if (/familysearch\.org/i.test(sc.url)) {
          scanResults.push({ tag: sc.humanLabel, tagCls: sc.tagCls, status: 'locked', text: 'FamilySearch (потрібен вхід)' });
          hasLockedScans = true;
        } else {
          scanResults.push({ tag: sc.humanLabel, tagCls: sc.tagCls, status: 'locked', text: 'зовнішнє посилання' });
          hasLockedScans = true;
        }
      }

      if (extraImgBase64 && extraImgBase64.length > 100 && extraImgBase64.length < 5500000) {
        geminiImages.push({
          mimeType: extraImgMime.startsWith('image/') ? extraImgMime : 'image/jpeg',
          data: extraImgBase64,
          label: 'Додатковий скріншот скану (завантажено модератором вручну)'
        });
        scanResults.push({ tag: 'Скріншот модератора', tagCls: 'tag-ged', status: 'ok', text: 'прочитано' });
      }

      const fmtDossierForPrompt = (D) => {
        if (!D) return 'Немає';
        return JSON.stringify({
          cardLabel: D.cardTag,
          person: { name: D.p.name, surname: D.p.surname, maiden: D.p.maiden_surname, marriedSurnames: isFemalePerson(D.p.gender, D.p.name) ? [...new Set((D.marriages || []).map(m => String(m.groom_surname || '').trim()).filter(Boolean))] : [], gender: D.p.gender, birth: D.p.birth_date || D.p.birth_year, death: D.p.death_date || D.p.death_year, village: D.p.village, house: D.p.house },
          births: D.births.map(b => ({ id: String(b.id), date: b.birth_date || b.year, name: `${b.name} ${b.surname}`, village: b.village, house: b.house, father: b.father_name, mother: `${b.mother_name || ''} ${b.mother_maiden ? '(' + b.mother_maiden + ')' : ''}`.trim(), grandparents_paternal: [b.ff_name, b.fm_name, b.fm_maiden].filter(Boolean).join(' '), mf_name: b.mf_name || '', mm_name: b.mm_name || '', mm_maiden: b.mm_maiden || '', page: b.page, note: b.note })),
          marriages: D.marriages.map(m => ({ id: String(m.id), date: m.marriage_date || m.year, groom: `${m.groom_name} ${m.groom_surname} (${m.groom_age || '?'} р., ${m.groom_village || ''} №${m.groom_house || ''})`, groom_parents: [m.groom_father_name, m.groom_mother_name, m.groom_mother_maiden].filter(Boolean).join(' / '), bride: `${m.bride_name} ${m.bride_surname} (${m.bride_age || '?'} р., ${m.bride_village || ''} №${m.bride_house || ''})`, bride_parents: [m.bride_father_name, m.bride_mother_name, m.bride_mother_maiden].filter(Boolean).join(' / '), witnesses: m.witnesses, page: m.page, note: m.note })),
          deaths: D.deaths.map(d => ({ date: d.death_date || d.year, name: `${d.name} ${d.surname}`, age: d.age, village: d.village, house: d.house, page: d.page, note: d.note })),
          graves: D.graves.map(g => ({ name: `${g.name} ${g.surname}`, birth: g.birth_date, death: g.death_date, cemetery: g.cemetery, note: g.note }))
        });
      };

      let gedMeta = null;
      if (evRow?.meta_json) {
        try { gedMeta = JSON.parse(evRow.meta_json); } catch (_) {}
      }
      const baseScore = Number(gedMeta?.score || (dupD ? 75 : 80));

      const collectObs1850 = (D) => {
        if (!D) return [];
        const out = [];
        const add = (v, h, y, lbl) => { if (v && h) out.push({ v, h, y: parseYear1850(y), lbl }); };
        add(D.p?.village, D.p?.house, D.p?.birth_year || D.p?.birth_date || D.p?.death_year || D.p?.death_date, D.cardTag || 'картка');
        for (const b of (D.births || [])) add(b.village, b.house, b.year || b.birth_date, `нар. ${b.year || b.birth_date || ''}`);
        for (const d of (D.deaths || [])) add(d.village, d.house, d.year || d.death_date, `см. ${d.year || d.death_date || ''}`);
        for (const m of (D.marriages || [])) {
          add(m.groom_village, m.groom_house, m.year || m.marriage_date, `шл. ${m.year || ''}`);
          add(m.bride_village, m.bride_house, m.year || m.marriage_date, `шл. ${m.year || ''}`);
        }
        return out;
      };
      const continuityNotes = [];
      const seenContKey = new Set();
      const mainObs = collectObs1850(mainD);
      const otherObs = dupD ? collectObs1850(dupD) : [];
      if (evRow && (evRow.place || evRow.house)) {
        otherObs.push({ v: evRow.place, h: evRow.house || gedMeta?.gedHouse || '', y: parseYear1850(evRow.event_year || evRow.event_date), lbl: 'GEDCOM' });
      }
      for (const a of mainObs) {
        for (const b of otherObs) {
          const hc = evaluateHouseContinuity(a.v, a.h, a.y, b.v, b.h, b.y);
          if (hc) {
            const k = `${hc.level}:${hc.kvHouse}:${hc.hamlet}:${hc.hamletHouse}`;
            if (!seenContKey.has(k)) { seenContKey.add(k); continuityNotes.push(hc.summaryUa); }
          }
        }
      }
      if (!continuityNotes.length) {
        for (const obs of [...mainObs.slice(0, 2), ...otherObs.slice(0, 2)]) {
          const eq = estimateHouse1850Equivalent(obs.v, obs.h, obs.y);
          if (eq) {
            const k = `eq:${eq.fromVillage}:${eq.fromHouse}`;
            if (!seenContKey.has(k)) {
              seenContKey.add(k);
              continuityNotes.push(eq.direction === 'to_post1850'
                ? `${eq.fromVillage} №${eq.fromHouse} (${obs.lbl}) → після 1850 р. орієнтовно ${eq.targetVillage}, буд. №${eq.estHouse}`
                : `${eq.fromVillage} №${eq.fromHouse} (${obs.lbl}) → до 1850 р. орієнтовно ${eq.targetVillage}, буд. №${eq.estHouse}`);
            }
          }
        }
      }

      const systemPrompt = `Ти — досвідчений архівний генеалог Галичини (парафія Кам'янка Волоська, греко-католицькі та римо-католицькі метричні книги XVIII–XX ст. латиною, польською та українською).
Твоє завдання — провести ГЛИБОКУ перевірку карток та УВАЖНО ПРОЧИТАТИ ВСІ ПРИКРІПЛЕНІ СКАНИ МЕТРИК.
КРИТИЧНІ ПРАВИЛА:
1. НІКОЛИ не називай записи технічними номерами (#1150748, #4952, #34576 тощо)! Завжди пиши людською мовою за типом події і датою: "метрика шлюбу 16.11.1856", "метрика народження 07.01.1832", "картка зі шлюбом 1807 р.", "основна картка (нар. 1789 р.)".
2. На кожному скані знайди потрібний рядок за датою/ПІБ/будинком/сторінкою й перевір, чи індексатор НЕ ПРОПУСТИВ важливі дані: батьків (особливо матір і дівоче прізвище), дідів/бабів, статус (вдівець/вдова, позашлюбний), свідків/хресних, номер будинку або пізніші приписки на полях (наприклад, "cop. 1856").
3. Якщо на скані текст нерозбірливий або потрібного запису не видно — чесно напиши про це, НІЧОГО НЕ ВИГАДУЙ!
4. ІСТОРИЧНА СПАДКОВІСТЬ НУМЕРАЦІЇ БУДИНКІВ (~1850–1855 рр.): До ~1850 р. вся парафія мала єдину наскрізну нумерацію як "Кам'янка Волоська" (№1–950+), а після ~1850–1855 рр. кожен присілок (Старе Село, Липник, Голе, Крушина, Буди, Криве, Милява, Пирятин, Бишків, Боброїди, Помлинів) отримав власну нумерацію з №1. Якщо у блоці АНАЛІЗ СПАДКОВОСТІ БУДИНКІВ (~1850) нижче підтверджено, що будинок у "Кам'янці Волоській" до 1850 р. відповідає тому самому або сусідньому будинку (±1–2) у присілку після 1850 р. — це НЕ переїзд і НЕ конфлікт адреси, а сильне підтвердження тієї самої родини/господарства! Обов'язково врахуй це в аргументах ЗА/ПРОТИ та оцінці score_after.
5. ПРІЗВИЩЕ ОДРУЖЕНИХ ЖІНОК ЗА ЧОЛОВІКОМ: У галицьких метричних книгах про смерть та на цвинтарних пам'ятниках одружені жінки та вдови зазвичай записані під прізвищем чоловіка (наприклад, народжена Олена Серафин у шлюбі з Іваном Чаусом помирає як Олена Чаус). Якщо у картці жінки (або в GEDCOM) є шлюб із цим чоловіком, збіг прізвища померлої з прізвищем чоловіка — це НЕ конфлікт прізвищ, а сильне підтвердження тієї самої особи!
6. КРИТИЧНО ПРО ШКАЛУ ОЦІНКИ ТА КОЛЬОРИ:
   - "score_after" (0..100) — це ВИКЛЮЧНО ймовірність того, що ці дві картки є ОДНІЄЮ Й ТІЄЮ САМОЮ ОСОБОЮ (або що подію можна додати до цієї особи). НЕ впевненість у твоєму аналізі!
   - Якщо ти довів, що це ДВІ РІЗНІ ЛЮДИНИ (наприклад, два брати-тезки, де старший помер дитиною за припискою "mort:", або різні батьки, або конфлікт віку/дат) — "verdict" ОБОВ'ЯЗКОВО має бути "reject", а "score_after" — НИЗЬКИМ (від 0 до 15)!
   - "impactCls": став "imp-up" (зелений) ТІЛЬКИ якщо знахідка підтверджує тотожність (що це одна й та сама людина для злиття). Став "imp-down" (червоний), якщо знахідка СПРОСТОВУЄ злиття або доводить, що це різні люди (наприклад, приписка "mort:" про дитячу смерть першої дитини, інший вік, інша родина)!
7. Поверни СТРОГО JSON українською мовою без markdown-обгорток:
{
  "verdict": "merge" | "approve" | "review" | "reject",
  "verdict_title": "короткий чіткий заголовок людською мовою",
  "verdict_sub": "1 речення пояснення головного висновку",
  "score_after": число 0..100,
  "findings": [
    {
      "tag": "Скан шлюбу 16.11.1856",
      "tagCls": "tag-dup" | "tag-main",
      "text": "що саме знайдено на скані (або підтверджено), чого не було в індексі",
      "impact": "як це впливає на ймовірність злиття (+20% / пряма суперечність — різні особи / без змін)",
      "impactCls": "imp-up" | "imp-down" | "imp-neutral"
    }
  ],
  "pros": ["короткий аргумент ЗА 1", "..."],
  "cons": ["короткий аргумент ПРОТИ або ризик 1", "..."],
  "recommended_action": "чітка порада модератору, яку дію виконати",
  "index_corrections": [
    {
      "table": "births",
      "record_id": "ID запису з масиву births (наприклад, 12384)",
      "updates": { "mother_name": "ім'я матері українською", "mother_maiden": "дівоче прізвище матері українською", "mf_name": "ім'я діда по матері", "mm_name": "ім'я баби по матері", "mm_maiden": "дівоче прізвище баби по матері" },
      "scan_quote": "дослівна цитата зі скану латиницею або кирилицею (наприклад, mater: Anna filia Basilii Banach...)",
      "reason": "помилка індексації в базі: на скані вказано іншу матір/батька"
    }
  ]
}
8. ПЕРЕВІРКА ПОМИЛОК ІНДЕКСАЦІЇ (КРИТИЧНО): Якщо між індексом бази і GEDCOM є розбіжність по БАТЬКАХ (наприклад, інша мати чи інше дівоче прізвище матері) — КАТЕГОРИЧНО ЗАБОРОНЕНО сліпо довіряти індексу бази! Перечитай графу "Родители / Parentes / mater" на скані народження ЛІТЕРА ЗА ЛІТЕРОЮ, зацитуй точний рядок зі скану у findings, і якщо на скані написана інша мати/батько, ніж у полі mother/father бази — ОБОВ'ЯЗКОВО заповни масив "index_corrections" точними виправленнями для бази! ВАЖЛИВО: якщо виправляєш матір (mother_name / mother_maiden), ОБОВ'ЯЗКОВО перевір і заповни в updates також ОБОХ її батьків зі скану — діда по матері (mf_name) та бабу по матері (mm_name і mm_maiden), щоб у базі не лишилися старі дід і баба від іншої матері! Якщо помилок індексації немає, поверни "index_corrections": [].`;

      const userPrompt = `Перевір ${dupD ? 'чи є ці дві картки однією і тією самою людиною (і чи варто їх зливати)' : 'чи коректно додавати подію з GEDCOM до цієї особи'}.
ОСНОВНА КАРТКА (${mainD.cardTag}):
${fmtDossierForPrompt(mainD)}
${dupD ? `
КАРТКА-ДУБЛЬ (${dupD.cardTag}):
${fmtDossierForPrompt(dupD)}` : ''}
${evRow ? `
ЗАПРОПОНОВАНА ПОДІЯ З GEDCOM:
${JSON.stringify({ type: evRow.event_type, date: evRow.event_date || evRow.event_year, place: evRow.place, house: evRow.house, description: evRow.description, gedContext: gedMeta })}` : ''}
${(() => {
  const b0 = (mainD.births || [])[0];
  const pMot = b0 ? `${b0.mother_name || ''} ${b0.mother_maiden ? '(' + b0.mother_maiden + ')' : ''}`.trim() : '';
  const gMot = String(gedMeta?.gedMother || '').trim();
  const pFat = b0 ? String(b0.father_name || '').trim() : '';
  const gFat = String(gedMeta?.gedFather || '').trim();
  const warns = [];
  if (pMot && gMot && pMot.toLowerCase().slice(0, 3) !== gMot.toLowerCase().slice(0, 3)) {
    warns.push(`КОНФЛІКТ МАТЕРІ: в індексі бази (births #${b0.id}) записано "${pMot}", а у GEDCOM — "${gMot}". НЕ вір індексу бази! Обов'язково прочитай на скані народження графу "mater / Родители" літера за літерою, зацитуй її дослівно і заповни index_corrections, якщо індексатор помилився!`);
  }
  if (pFat && gFat && pFat.toLowerCase().slice(0, 3) !== gFat.toLowerCase().slice(0, 3)) {
    warns.push(`КОНФЛІКТ БАТЬКА: в індексі бази (births #${b0.id}) записано "${pFat}", а у GEDCOM — "${gFat}". Перечитай графу "Parentes" на скані літера за літерою і заповни index_corrections, якщо індексатор помилився!`);
  }
  return warns.length ? '\n⚠️ УВАГА — ВИЯВЛЕНО РОЗБІЖНІСТЬ ПО БАТЬКАХ:\n- ' + warns.join('\n- ') : '';
})()}${continuityNotes.length ? `\nАНАЛІЗ СПАДКОВОСТІ БУДИНКІВ (~1850, за 357 сімейними якорями бази):\n- ${continuityNotes.join('\n- ')}` : ''}\nПрикріплено сканів для візуального читання: ${geminiImages.length}. Початкова оцінка збігу до читання сканів: ${baseScore}%.`;

      try {
        const aiRes = await callGeminiApi(env, {
          systemPrompt,
          userPrompt,
          images: geminiImages,
          jsonMode: true,
          temperature: 0.15,
          maxTokens: 2600,
          lang: 'ua'
        });
        const parsed = parseGeminiJson(aiRes.text || '');
        let finalVerdict = String(parsed.verdict || 'review').toLowerCase();
        const combinedText = `${parsed.verdict_title || ''} ${parsed.verdict_sub || ''} ${parsed.recommended_action || ''}`.toLowerCase();
        const clearlyDifferent = /не зливати|різні особи|різних осіб|різних братів|двох різних|різні люди|різних людей|не об'єднувати|не об’єднувати|помер у дитинстві|помер дитиною|дитяч\w* смерт/.test(combinedText);
        if (clearlyDifferent) finalVerdict = 'reject';
        let finalScore = Number.isFinite(Number(parsed.score_after)) ? Math.max(0, Math.min(100, Number(parsed.score_after))) : baseScore;
        if (finalVerdict === 'reject' && finalScore > 20) finalScore = Math.min(15, Math.max(2, 100 - finalScore));
        const normFindings = (Array.isArray(parsed.findings) ? parsed.findings.slice(0, 8) : []).map(f => {
          const item = { ...f };
          if (finalVerdict === 'reject') {
            const ft = `${item.text || ''} ${item.impact || ''}`.toLowerCase();
            if (item.impactCls === 'imp-up' && /mort|смерт|помер|конфлікт|супереч|різн|інш|дубля|другого|брат|не 18|не відпов/.test(ft)) {
              item.impactCls = 'imp-down';
            }
          }
          return item;
        });
        // Build executable safe action_plan for the UI from AI verdict + dossier context (v25.74.2)
        const aiActionPlan = [];
        if (evRow && evRow.status === 'pending') {
          const evPid = Number(evRow.person_id);
          const evYear = evRow.event_year ? Number(evRow.event_year) : null;
          // Check if death precedes a linked marriage on mainD -> split marriage + approve death
          const linkedMarrs = Array.isArray(mainD?.marriages) ? mainD.marriages : [];
          const laterMarrs = (evRow.event_type === 'death' && evYear)
            ? linkedMarrs.filter(m => m.year && Number(m.year) > evYear && m.id)
            : [];
          if (laterMarrs.length && /відділ|розділ|брат|тезк|дитяч|помер у дитинстві|помер дитиною|шлюб/i.test(combinedText)) {
            for (const m of laterMarrs) {
              aiActionPlan.push({
                id: `ai_detach_m_${m.id}`,
                type: 'detach_to_new',
                entry_type: 'marriage',
                entry_id: String(m.id),
                person_id: evPid,
                label: `Відділити шлюб ${m.marriage_date || m.year} від #${evPid} у нову особу (молодший брат/сестра)`
              });
            }
            aiActionPlan.push({
              id: `ai_approve_ev_${evRow.id}`,
              type: 'approve_event',
              event_id: evRow.id,
              label: `Додати смерть ${evRow.event_date || evRow.event_year} (GEDCOM) до картки #${evPid}`
            });
          } else if (finalVerdict === 'reject') {
            const wantsSeparateCard = /створ\w*\s+(?:окрем\w*\s+)?картк|окрем\w*\s+картк|молодш\w*\s+(?:брат|сестр)|брат\w*-тезк|сестр\w*-тезк/i.test(combinedText);
            if (wantsSeparateCard) {
              const gLbl = [gedMeta?.gedName, gedMeta?.gedBirthDate ? `нар. ${gedMeta.gedBirthDate}` : ''].filter(Boolean).join(', ');
              aiActionPlan.push({
                id: `ai_move_new_${evRow.id}`,
                type: 'move_event_to_new_person',
                event_id: evRow.id,
                label: `Створити окрему картку (${gLbl || 'молодший родич із GEDCOM'}) та перенести туди подію #${evRow.id} (прибрати з #${evPid})`
              });
            }
            aiActionPlan.push({
              id: `ai_reject_ev_${evRow.id}`,
              type: 'reject_event',
              event_id: evRow.id,
              label: wantsSeparateCard
                ? `Або просто відхилити заявку #${evRow.id} (без створення нової картки)`
                : `Відхилити заявку #${evRow.id} (інша особа)`
            });
          } else if (finalVerdict === 'approve' || finalVerdict === 'merge') {
            // 1) Any verified archival index corrections found on the scan
            const rawCorrs = Array.isArray(parsed.index_corrections) ? parsed.index_corrections : [];
            const validBirthById = new Map((mainD.births || []).map(b => [String(b.id), b]));
            const validMarrById = new Map((mainD.marriages || []).map(m => [String(m.id), m]));
            const validDeathById = new Map((mainD.deaths || []).map(d => [String(d.id), d]));
            const fieldLabels = {
              mother_name: 'мати', mother_maiden: 'дівоче матері', mf_name: 'дід по матері',
              mm_name: 'баба по матері', mm_maiden: 'дівоче баби', father_name: 'батько',
              groom_mother_name: 'мати нар.', bride_mother_name: 'мати нар-ї'
            };
            for (const c of rawCorrs.slice(0, 3)) {
              const t = String(c?.table || '').toLowerCase();
              const rid = String(c?.record_id || '').trim();
              const upd = c?.updates && typeof c.updates === 'object' ? c.updates : {};
              const curR = t === 'births' ? validBirthById.get(rid) : (t === 'marriages' ? validMarrById.get(rid) : (t === 'deaths' ? validDeathById.get(rid) : null));
              if (!curR) continue;
              const cleanUpd = {};
              const diffParts = [];
              for (const [fk, fv] of Object.entries(upd)) {
                const nv = String(fv ?? '').trim();
                const ov = String(curR[fk] ?? '').trim();
                if (!nv || nv === ov) continue;
                cleanUpd[fk] = nv;
                diffParts.push(`${fieldLabels[fk] || fk}: ${ov || '—'} → ${nv}`);
              }
              if (diffParts.length) {
                aiActionPlan.push({
                  id: `ai_fix_${t}_${rid}`,
                  type: 'fix_record_fields',
                  table_name: t,
                  record_id: rid,
                  person_id: evPid,
                  source_event_id: evRow.id,
                  updates: cleanUpd,
                  reason: String(c.reason || c.scan_quote || 'Виправлення за сканом метрики').slice(0, 260),
                  label: `Виправити індексацію (${t === 'births' ? 'народження' : (t === 'marriages' ? 'шлюб' : 'смерть')} #${rid}): ${diffParts.join(', ')}`
                });
              }
            }
            // 2) Link archive metric (if dupD has the target marriage/death) OR approve GEDCOM event
            const dupSrcMarr = dupD && evRow.event_type === 'marriage' ? (dupD.marriages || [])[0] : null;
            const dupSrcDeath = dupD && evRow.event_type === 'death' ? (dupD.deaths || [])[0] : null;
            if (dupSrcMarr) {
              const isFemMain = isFemalePerson(mainD.p?.gender, mainD.p?.name);
              aiActionPlan.push({
                id: `ai_link_m_${dupSrcMarr.id}`,
                type: 'link_metric',
                event_id: evRow.id,
                person_id: evPid,
                entry_type: 'marriage',
                entry_id: String(dupSrcMarr.id),
                entry_role: isFemMain ? 'bride' : 'groom',
                label: `Приєднати і злити архівний шлюб ${dupSrcMarr.marriage_date || dupSrcMarr.year} (#${dupSrcMarr.id}) до картки #${evPid}`
              });
            } else if (dupSrcDeath) {
              aiActionPlan.push({
                id: `ai_link_d_${dupSrcDeath.id}`,
                type: 'link_metric',
                event_id: evRow.id,
                person_id: evPid,
                entry_type: 'death',
                entry_id: String(dupSrcDeath.id),
                entry_role: 'subject',
                label: `Приєднати і злити архівну смерть ${dupSrcDeath.death_date || dupSrcDeath.year} (#${dupSrcDeath.id}) до картки #${evPid}`
              });
            } else {
              aiActionPlan.push({
                id: `ai_approve_ev_${evRow.id}`,
                type: 'approve_event',
                event_id: evRow.id,
                label: `Схвалити подію #${evRow.id} (${evRow.event_date || evRow.event_year || evRow.event_type}) для картки #${evPid}`
              });
            }
          }
        }
        return jsonNoCache({
          verdict: finalVerdict,
          verdict_title: parsed.verdict_title || 'Потрібне рішення модератора',
          verdict_sub: parsed.verdict_sub || '',
          score_before: baseScore,
          score_after: finalScore,
          scans: scanResults,
          findings: normFindings,
          pros: Array.isArray(parsed.pros) ? parsed.pros.slice(0, 6) : [],
          cons: Array.isArray(parsed.cons) ? parsed.cons.slice(0, 6) : [],
          recommended_action: parsed.recommended_action || '',
          action_plan: aiActionPlan,
          has_locked_scans: hasLockedScans,
          main_tag: mainD.cardTag,
          dup_tag: dupD ? dupD.cardTag : null
        });
      } catch (err) {
        return jsonNoCache({ error: err?.message || 'Помилка ШІ-перевірки' }, err?.status || 500);
      }
    }

    if (path === 'admin/person-events/ai-check' && request.method === 'POST') {
      const { error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(x => parseInt(String(x), 10)).filter(n => Number.isFinite(n) && n > 0))].slice(0, 15);
      if (!ids.length) return jsonNoCache({ error: 'Немає подій для перевірки ШІ' }, 400);

      const ph = ids.map(() => '?').join(',');
      const rowsRes = await db.prepare(`
        SELECT e.*,
               p.name AS person_name, p.surname AS person_surname, p.village AS person_village, p.house AS person_house,
               p.birth_year AS person_birth_year, p.death_year AS person_death_year,
               p.patronymic AS person_patronymic, p.maiden_surname AS person_maiden_surname, p.birth_date AS person_birth_date, p.death_date AS person_death_date,
               (SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = e.person_id AND ps.entry_type = 'death' AND ps.status = 'approved') AS has_death_src,
               (SELECT COUNT(*) FROM person_sources ps WHERE ps.person_id = e.person_id AND ps.entry_type = 'marriage' AND ps.status = 'approved') AS has_marriage_src
        FROM person_events e
        LEFT JOIN persons p ON p.id = e.person_id
        WHERE e.id IN (${ph})
      `).bind(...ids).all();
      const items = (rowsRes.results || []).map(evaluatePersonEventRow);
      if (!items.length) return jsonNoCache({ results: [] });

      const compactList = items.map(ev => ({
        id: ev.id,
        event_type: ev.event_type,
        proposed_date: ev.event_date || '',
        proposed_year: ev.event_year || null,
        proposed_place: ev.place || '',
        proposed_desc: ev.description || '',
        person: `${ev.person_name || ''} ${ev.person_surname || ''}`.trim(),
        birth_year: ev.person_birth_year || null,
        portal_death_year: ev.person_death_year || null,
        has_metric_death: Number(ev.has_death_src || 0) > 0,
        has_metric_marriage: Number(ev.has_marriage_src || 0) > 0,
        village: ev.person_village || '',
        house: ev.person_house || '',
        house_continuity_1850: (evaluateHouseContinuity(ev.person_village, ev.person_house, ev.person_birth_year, ev.place, ev.house, ev.event_year)?.summaryUa) || '',
        triage_hint: ev.triage_reason
      }));

      const aiRes = await callGeminiApi(env, {
        systemPrompt: 'Ти — експерт-генеалог і модератор архівного порталу Кам’янки Волоської (1784–1938). Враховуй реформу нумерації ~1850–1855 рр. (єдина Кам’янка Волоська → окремі присілки зі своєю нумерацією; дивись поле house_continuity_1850). Проаналізуй список пропонованих подій життя з GEDCOM-дерев. Для кожної події поверни короткий вердикт: "approve" (виглядає достовірно і доповнює картку), "review" (потрібна ручна перевірка архіву/метрики), або "reject" (дубль метрики, конфлікт дат або неправдоподібно) та стисле пояснення українською (1 коротке речення до 120 символів). Відповідай СУВОРО у JSON форматі: {"results":[{"id":123,"verdict":"approve","reason":"..."}]}.',
        userPrompt: JSON.stringify(compactList),
        jsonMode: true,
        temperature: 0.15,
        maxTokens: 1800
      });
      const parsed = parseAiJson(aiRes.text);
      const list = Array.isArray(parsed?.results) ? parsed.results : [];
      return jsonNoCache({ ok: true, results: list });
    }

    if (path === 'admin/person-events/link-metric' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensurePersonsSchema(db);
      const body = await request.json().catch(() => ({}));
      const eventId = parseInt(String(body.event_id || '0'), 10) || 0;
      const rawPid = parseInt(String(body.person_id || '0'), 10) || 0;
      const entryType = String(body.entry_type || '').trim().toLowerCase();
      const entryId = String(body.entry_id || '').trim();
      const entryRole = String(body.entry_role || (entryType === 'death' ? 'subject' : 'groom')).trim().toLowerCase();
      if (!rawPid || !entryId || !['death', 'marriage', 'birth'].includes(entryType)) {
        return jsonNoCache({ error: 'Некоректні параметри прив’язки метрики' }, 400);
      }

      const tgtPid = await resolveActivePersonId(db, rawPid);
      if (!tgtPid) return jsonNoCache({ error: 'Особу не знайдено' }, 404);

      // Check if this metric record is already attached to another active person -> merge safely
      const other = await db.prepare(`
        SELECT ps.person_id
        FROM person_sources ps JOIN persons p ON p.id = ps.person_id
        WHERE ps.entry_type = ? AND ps.entry_id = ? AND ps.entry_role = ?
          AND ps.status = 'approved' AND p.status != 'merged' AND ps.person_id != ?
        LIMIT 1
      `).bind(entryType, entryId, entryRole, tgtPid).first();

      let mergedFromPersonId = null;
      if (other && Number(other.person_id) !== tgtPid) {
        const mRes = await mergePersonsSafe(db, other.person_id, tgtPid, _staffActor);
        if (mRes && mRes.merged) mergedFromPersonId = mRes.srcPid;
      }

      // Ensure approved link exists in person_sources
      const existsLink = await db.prepare(`
        SELECT id FROM person_sources WHERE person_id = ? AND entry_type = ? AND entry_id = ? AND entry_role = ? LIMIT 1
      `).bind(tgtPid, entryType, entryId, entryRole).first();
      if (existsLink) {
        await db.prepare(`UPDATE person_sources SET status = 'approved' WHERE id = ?`).bind(existsLink.id).run();
      } else {
        await db.prepare(`
          INSERT INTO person_sources (person_id, entry_type, entry_id, entry_role, status, created_by_user_id)
          VALUES (?, ?, ?, ?, 'approved', ?)
        `).bind(tgtPid, entryType, entryId, entryRole, Number(_staffActor?.id || 0)).run();
      }

      // Backfill death_year / death_date if linking a death metric
      if (entryType === 'death') {
        const dRow = await db.prepare(`SELECT year, death_date FROM deaths WHERE id = ? LIMIT 1`).bind(entryId).first();
        if (dRow && dRow.year) {
          await db.prepare(`UPDATE persons SET death_year = COALESCE(death_year, ?), death_date = CASE WHEN COALESCE(death_date, '') = '' THEN ? ELSE death_date END WHERE id = ?`)
            .bind(Number(dRow.year), String(dRow.death_date || ''), tgtPid).run();
        }
      }

      // Close the pending GEDCOM event (replaced by official archive metric)
      if (eventId) {
        await db.prepare(`UPDATE person_events SET status = 'rejected' WHERE id = ?`).bind(eventId).run();
      }

      return jsonNoCache({ ok: true, mergedFromPersonId, intoPersonId: tgtPid });
    }

    if (path === 'admin/memories' && request.method === 'GET') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureMemoriesTable(db);
      const statusF = String(url.searchParams.get('status') || 'all').trim().toLowerCase();
      const page = Math.max(1, parseInt(String(url.searchParams.get('page') || '1'), 10) || 1);
      const limit = Math.min(100, Math.max(10, parseInt(String(url.searchParams.get('limit') || '50'), 10) || 50));
      const offset = (page - 1) * limit;

      const cntRows = await db.prepare(`SELECT status, COUNT(*) AS cnt FROM descendant_memories GROUP BY status`).all();
      const counts = { pending: 0, approved: 0, rejected: 0, all: 0 };
      for (const cr of (cntRows.results || [])) {
        const st = String(cr.status || '');
        const n = Number(cr.cnt || 0);
        if (st in counts) counts[st] = n;
        counts.all += n;
      }

      const hasSt = ['pending', 'approved', 'rejected'].includes(statusF);
      const where = hasSt ? 'WHERE status = ?' : '';
      const binds = hasSt ? [statusF] : [];
      const totalForTab = hasSt ? counts[statusF] : counts.all;

      const r = await db.prepare(`
        SELECT * FROM descendant_memories
        ${where}
        ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, id DESC
        LIMIT ? OFFSET ?
      `).bind(...binds, limit, offset).all();
      const rawItems = r.results || [];
      const items = await Promise.all(rawItems.map(async m => ({
        ...m,
        resolved_hash: await resolveMemoryProfileHash(db, m)
      })));
      return jsonNoCache({
        items,
        counts,
        status: statusF,
        page,
        limit,
        total: totalForTab,
        totalPages: Math.max(1, Math.ceil(totalForTab / limit))
      });
    }

    if (path === 'admin/memories/moderate' && request.method === 'POST') {
      const { actor: _staffActor, error: _staffErr } = await requireStaff(request, env, db, 'moderator');
      if (_staffErr) return _staffErr;
      await ensureMemoriesTable(db);
      const body = await request.json().catch(() => ({}));
      const id = parseInt(body.id || '0', 10);
      const action = String(body.action || '').trim();
      if (!id) return jsonNoCache({ error: 'Не вказано ID' }, 400);
      if (action === 'delete') {
        await db.prepare('DELETE FROM descendant_memories WHERE id = ?').bind(id).run();
        return jsonNoCache({ ok: true, deleted: id });
      }
      const prev = await db.prepare('SELECT status, author_reply FROM descendant_memories WHERE id = ?').bind(id).first();
      if (!prev) return jsonNoCache({ error: 'Спогад не знайдено' }, 404);
      const status = action === 'approve' ? 'approved' : (action === 'reject' ? 'rejected' : (action === 'reply' ? prev.status : ''));
      if (!status) return jsonNoCache({ error: 'Невідома дія' }, 400);
      const hasReply = typeof body.author_reply === 'string';
      const nextReply = hasReply ? body.author_reply.trim().slice(0, 1500) : (prev.author_reply || '');
      const statusChanged = prev.status !== status;
      const replyChanged = hasReply && nextReply !== (prev.author_reply || '');
      const resetNotify = statusChanged || (replyChanged && nextReply !== '');
      await db.prepare(`
        UPDATE descendant_memories
        SET status = ?,
            story = COALESCE(?, story),
            photo_year = COALESCE(?, photo_year),
            admin_note = COALESCE(?, admin_note),
            author_reply = ?,
            reviewed_at = datetime('now'),
            user_notified_at = CASE WHEN ? = 1 THEN '' ELSE user_notified_at END
        WHERE id = ?
      `).bind(
        status,
        typeof body.story === 'string' ? body.story : null,
        typeof body.photo_year === 'string' ? body.photo_year : null,
        typeof body.admin_note === 'string' ? body.admin_note : null,
        nextReply,
        resetNotify ? 1 : 0,
        id
      ).run();
      await logAudit(db, _staffActor, 'memory_moderate', `Спогад #${id}`, `Статус: ${status}${nextReply ? ' · подяка збережена' : ''}`);
      if (status === 'approved' && statusChanged) {
        try {
          const fullM = await db.prepare('SELECT * FROM descendant_memories WHERE id = ?').bind(id).first();
          if (fullM) {
            const mHash = await resolveMemoryProfileHash(db, fullM);
            const label = fullM.target_type === 'surname' ? `рід ${fullM.surname}` : (fullM.person_name || fullM.surname || 'картку');
            await notifyWatchersForCard(db, env, url.origin, {
              entryId: fullM.target_id,
              surname: fullM.surname,
              excludeUserId: fullM.user_id || 0,
              kind: 'tree_memory',
              title: fullM.photo_data ? `Нове родинне фото: ${label}` : `Новий спогад: ${label}`,
              body: `${fullM.author_name ? fullM.author_name + ' поділився(лася) спогадом' : 'Додано новий спогад'}${fullM.story ? ': «' + String(fullM.story).slice(0, 140) + '»' : '.'}`,
              linkHash: mHash
            });
          }
        } catch (_) {}
      }
      return jsonNoCache({ ok: true, id, status, author_reply: nextReply });
    }

    // 5a. GET /api/surnames (каталог прізвищ) & GET /api/surname?q=... (публічна сторінка роду)
    if (path === 'surnames' && request.method === 'GET') {
      const _surCacheKey = url.href;
      const _surHit = await edgeCacheGet(_surCacheKey);
      if (_surHit) return _surHit;
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const letter = (url.searchParams.get('letter') || '').trim().toUpperCase();
      const res = await db.prepare(`
        SELECT surname, COUNT(*) AS cnt, MIN(year) AS min_y, MAX(year) AS max_y
        FROM births
        WHERE surname IS NOT NULL AND TRIM(surname) != ''
        GROUP BY surname
        ORDER BY cnt DESC
        LIMIT 400
      `).all();
      let items = (res.results || []).map(r => ({
        surname: r.surname,
        count: Number(r.cnt || 0),
        minYear: Number(r.min_y || 0) || null,
        maxYear: Number(r.max_y || 0) || null
      }));
      if (letter) items = items.filter(x => x.surname.toUpperCase().startsWith(letter));
      if (q) items = items.filter(x => x.surname.toLowerCase().includes(q));
      return await edgeCachePut(_surCacheKey, { items: items.slice(0, 200), total: items.length }, 300, context);
    }

    if (path === 'surname' && request.method === 'GET') {
      const rawQ = (url.searchParams.get('q') || '').trim();
      if (!rawQ) return jsonResp({ error: 'Вкажіть прізвище' }, 400);
      const { vocab } = await getVocabAndFilters(db);
      let variants = expandTerms([rawQ], 'surname', 'variants', vocab, 20);
      if (!variants.length) variants = [rawQ];
      const ph = variants.map(() => '?').join(',');

      await ensureFbTopicsTable(db);
      // SQLite LOWER() is ASCII-only; include exact, Title-Case, and lowercase forms for Cyrillic matching
      const vForms = [...new Set(variants.flatMap(v => {
        const s = String(v || '').trim();
        if (!s) return [];
        return [s, s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(), s.toLowerCase()];
      }))];
      const vPh = vForms.map(() => '?').join(',');
      const [bRes, mRes, dRes, gRes, fbRes] = await Promise.all([
        db.prepare(`SELECT id, name, surname, birth_date, year, village, house, father_name, mother_name, mother_maiden FROM births WHERE surname IN (${vPh})`).bind(...vForms).all(),
        db.prepare(`SELECT id, marriage_date, year, groom_name, groom_surname, groom_village, bride_name, bride_surname, bride_village FROM marriages WHERE groom_surname IN (${vPh}) OR bride_surname IN (${vPh})`).bind(...vForms, ...vForms).all(),
        db.prepare(`SELECT COUNT(*) AS cnt, MIN(year) AS min_y, MAX(year) AS max_y FROM deaths WHERE surname IN (${vPh})`).bind(...vForms).first(),
        db.prepare(`SELECT COUNT(*) AS cnt FROM graves WHERE surname IN (${vPh})`).bind(...vForms).first(),
        db.prepare(`SELECT id, title, description, url, surnames, village, created_at FROM fb_topics ORDER BY id DESC LIMIT 120`).all()
      ]);

      const births = bRes.results || [];
      const marriages = mRes.results || [];
      const deathsCount = Number(dRes?.cnt || 0);
      const gravesCount = Number(gRes?.cnt || 0);

      // Canonical surname (most frequent exact form in births)
      const formCounts = new Map();
      for (const b of births) {
        if (b.surname) formCounts.set(b.surname, (formCounts.get(b.surname) || 0) + 1);
      }
      const sortedForms = [...formCounts.entries()].sort((a, b) => b[1] - a[1]);
      const canonical = sortedForms[0]?.[0] || rawQ;
      const seenVariants = sortedForms.map(([f, c]) => ({ form: f, count: c }));

      // Villages + top houses
      const villMap = new Map();
      const decMap = new Map();
      let minYear = 9999, maxYear = 0;

      const trackYear = (y) => {
        const yn = Number(y || 0);
        if (yn >= 1750 && yn <= 1950) {
          if (yn < minYear) minYear = yn;
          if (yn > maxYear) maxYear = yn;
          const dec = Math.floor(yn / 10) * 10;
          decMap.set(dec, (decMap.get(dec) || 0) + 1);
        }
      };

      for (const b of births) {
        trackYear(b.year);
        const v = (b.village || '').trim() || 'Не вказано';
        if (!villMap.has(v)) villMap.set(v, { village: v, count: 0, houses: new Map() });
        const vo = villMap.get(v);
        vo.count++;
        const h = (b.house || '').trim();
        if (h) vo.houses.set(h, (vo.houses.get(h) || 0) + 1);
      }

      const varSet = new Set(variants.map(v => v.toLowerCase()));
      const alliedMap = new Map();
      for (const m of marriages) {
        trackYear(m.year);
        const gs = (m.groom_surname || '').trim();
        const bs = (m.bride_surname || '').trim();
        if (gs && !varSet.has(gs.toLowerCase())) alliedMap.set(gs, (alliedMap.get(gs) || 0) + 1);
        if (bs && !varSet.has(bs.toLowerCase())) alliedMap.set(bs, (alliedMap.get(bs) || 0) + 1);
      }
      if (dRes?.min_y && Number(dRes.min_y) < minYear) minYear = Number(dRes.min_y);
      if (dRes?.max_y && Number(dRes.max_y) > maxYear) maxYear = Number(dRes.max_y);

      const villages = [...villMap.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 12)
        .map(v => ({
          village: v.village,
          count: v.count,
          houses: [...v.houses.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, c]) => ({ house: h, count: c }))
        }));

      const decades = [];
      for (let d = 1780; d <= 1930; d += 10) {
        decades.push({ decade: d, count: decMap.get(d) || 0 });
      }

      const alliedSurnames = [...alliedMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16)
        .map(([surname, count]) => ({ surname, count }));

      const earliestBirths = [...births]
        .filter(b => Number(b.year || 0) > 1700)
        .sort((a, b) => Number(a.year) - Number(b.year))
        .slice(0, 6);

      const earliestMarriages = [...marriages]
        .filter(m => Number(m.year || 0) > 1700)
        .sort((a, b) => Number(a.year) - Number(b.year))
        .slice(0, 6);

      const fbTopics = (fbRes.results || []).filter(t => {
        const s = String(t.surnames || '').toLowerCase();
        return variants.some(v => s.includes(v.toLowerCase()));
      }).slice(0, 6);

      return jsonResp({
        query: rawQ,
        canonical,
        counts: {
          births: births.length,
          marriages: marriages.length,
          deaths: deathsCount,
          graves: gravesCount,
          total: births.length + marriages.length + deathsCount + gravesCount
        },
        minYear: minYear < 9999 ? minYear : null,
        maxYear: maxYear > 0 ? maxYear : null,
        variants: seenVariants,
        villages,
        decades,
        alliedSurnames,
        earliestBirths,
        earliestMarriages,
        fbTopics
      });
    }

    // 5b. GET /api/person/kumivstvo?name=...&surname=...&altSurname=...&year=...&deathYear=...&village=...
    if (path === 'person/kumivstvo') {
      const pName = (url.searchParams.get('name') || '').trim();
      const pSurname = (url.searchParams.get('surname') || '').trim();
      const altSurname = (url.searchParams.get('altSurname') || '').trim();
      const pVillage = (url.searchParams.get('village') || '').trim();
      const birthYear = parseInt(url.searchParams.get('year') || '0', 10) || 0;
      const deathYear = parseInt(url.searchParams.get('deathYear') || '0', 10) || 0;

      if (!pName || !pSurname) {
        return jsonNoCache({ items: [], counts: { godfather: 0, godmother: 0, witness: 0, total: 0 }, window: null });
      }

      const minYear = birthYear >= 1700 && birthYear <= 1945 ? birthYear + 14 : 1750;
      const maxYear = birthYear >= 1700 && birthYear <= 1945
        ? (deathYear > birthYear ? Math.min(1945, deathYear) : Math.min(1945, birthYear + 80))
        : 1945;

      const normTok = (s) => String(s || '').toLowerCase().replace(/[’'`"«»().,]/g, '').replace(/ґ/g, 'г').trim();
      const surnameCandidates = [normTok(pSurname)];
      if (altSurname && normTok(altSurname) && normTok(altSurname) !== normTok(pSurname)) {
        surnameCandidates.push(normTok(altSurname));
      }
      const targetNameNorm = normTok(pName);

      const matchesPerson = (rawStr) => {
        if (!rawStr) return false;
        const words = normTok(rawStr).split(/[\s,;/]+/).filter(Boolean);
        if (words.length < 2) return false;
        const hasName = words.includes(targetNameNorm);
        const hasSur = surnameCandidates.some(sc => words.includes(sc));
        return hasName && hasSur;
      };

      const vNorm = normTok(pVillage);
      const isSameVillage = (v1, v2) => {
        if (!vNorm) return false;
        const a = normTok(v1), b = normTok(v2);
        return (a && (a === vNorm || a.includes(vNorm) || vNorm.includes(a))) ||
               (b && (b === vNorm || b.includes(vNorm) || vNorm.includes(b)));
      };

      const queries = surnameCandidates.map(sc => buildFtsQuery(`${targetNameNorm} ${sc}`)).filter(Boolean);
      const birthRowsMap = new Map();
      const marriageRowsMap = new Map();

      if (queries.length) {
        await Promise.all(queries.map(async (fts) => {
          const [bRes, mRes] = await Promise.all([
            db.prepare(`
              SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house,
                     b.father_name, b.mother_name, b.mother_maiden, b.book, b.page, b.scan_url, b.extra_json
              FROM births_fts f
              JOIN births b ON b.id = f.id
              WHERE births_fts MATCH ? AND b.year BETWEEN ? AND ?
              LIMIT 150
            `).bind(fts, minYear, maxYear).all(),
            db.prepare(`
              SELECT m.id, m.marriage_date, m.year, m.groom_name, m.groom_surname, m.groom_village, m.groom_house,
                     m.bride_name, m.bride_surname, m.bride_village, m.bride_house, m.witnesses, m.book, m.page, m.scan_url
              FROM marriages_fts f
              JOIN marriages m ON m.id = f.id
              WHERE marriages_fts MATCH ? AND m.year BETWEEN ? AND ?
              LIMIT 100
            `).bind(fts, minYear, maxYear).all()
          ]);
          for (const r of (bRes.results || [])) birthRowsMap.set(r.id, r);
          for (const r of (mRes.results || [])) marriageRowsMap.set(r.id, r);
        }));
      }

      const items = [];
      let gfCount = 0, gmCount = 0, witCount = 0;

      for (const r of birthRowsMap.values()) {
        let ex = {};
        try { ex = JSON.parse(r.extra_json || '{}'); } catch {}
        const gfMatch = matchesPerson(ex.godfather);
        const gmMatch = matchesPerson(ex.godmother);
        if (!gfMatch && !gmMatch) continue;
        const role = gfMatch ? 'godfather' : 'godmother';
        if (role === 'godfather') gfCount++;
        else gmCount++;
        const parents = [r.father_name, [r.mother_name, r.mother_maiden ? `(${r.mother_maiden})` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' та ');
        items.push({
          kind: 'birth',
          role,
          id: r.id,
          year: Number(r.year || 0) || null,
          date: r.birth_date || (r.year ? String(r.year) : ''),
          village: r.village || '',
          house: r.house || '',
          title: `${r.surname || ''} ${r.name || ''}`.trim(),
          parents,
          matchedText: gfMatch ? ex.godfather : ex.godmother,
          sameVillage: isSameVillage(r.village, ''),
          book: r.book || '',
          page: r.page || '',
          scan_url: r.scan_url || ''
        });
      }

      for (const m of marriageRowsMap.values()) {
        const witParts = String(m.witnesses || '').split(',').map(x => x.trim()).filter(Boolean);
        const matchedW = witParts.find(w => matchesPerson(w));
        if (!matchedW) continue;
        witCount++;
        const vills = [m.groom_village, m.bride_village].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' / ');
        items.push({
          kind: 'marriage',
          role: 'witness',
          id: m.id,
          year: Number(m.year || 0) || null,
          date: m.marriage_date || (m.year ? String(m.year) : ''),
          village: vills,
          house: m.groom_house || m.bride_house || '',
          title: `${m.groom_surname || ''} ${m.groom_name || ''} & ${m.bride_surname || ''} ${m.bride_name || ''}`.trim(),
          parents: '',
          matchedText: matchedW,
          sameVillage: isSameVillage(m.groom_village, m.bride_village),
          book: m.book || '',
          page: m.page || '',
          scan_url: m.scan_url || ''
        });
      }

      items.sort((a, b) => {
        if (a.sameVillage !== b.sameVillage) return a.sameVillage ? -1 : 1;
        return (a.year || 9999) - (b.year || 9999);
      });

      const totalFound = items.length;
      return jsonNoCache({
        items: items.slice(0, 40),
        totalFound,
        counts: { godfather: gfCount, godmother: gmCount, witness: witCount, total: totalFound },
        window: { minYear, maxYear }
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


// ============================================================================
// v25.26: Дедуплікація шлюбів (М1-А, М1-Б ±3 р.) та смертей (М2) + пошук повторних шлюбів без народження
// ============================================================================
function normDedupVillage(v) {
  return String(v || '').toLowerCase().replace(/[’`ʼ]/g, "'").replace(/\s+/g, ' ').trim();
}

function stripVillagePrefix(v) {
  const s = normDedupVillage(v);
  const m = s.match(/^(?:кам'янк[аиі]|кам'янці)[\s-]+(.+)$/i);
  if (m && m[1] && !/^волоськ/i.test(m[1].trim())) return m[1].trim();
  return s;
}

function dedupVillagesMatch(a, b) {
  const na = normDedupVillage(a);
  const nb = normDedupVillage(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  return stripVillagePrefix(na) === stripVillagePrefix(nb);
}

function normDedupHouse(h) {
  const s = String(h || '').trim().toLowerCase().replace(/^№\s*/, '').replace(/\s+/g, '');
  if (!s || s === '-' || s === '—' || s === '0') return '';
  return s;
}

function dedupNameStems(name) {
  const raw = String(name || '').toLowerCase().replace(/[’`ʼ]/g, "'").trim();
  if (!raw) return [];
  const variants = new Set([raw]);
  const grp = NAME_SYNONYM_MAP.get(raw);
  if (grp) grp.forEach(v => variants.add(String(v).toLowerCase()));
  const stems = new Set();
  for (const v of variants) {
    const clean = v.replace(/[^а-яіїєґa-z']/gi, '');
    if (!clean) continue;
    if (clean.length <= 3) {
      stems.add(clean);
    } else if (clean.length <= 5) {
      stems.add(clean.slice(0, clean.length - 1));
    } else {
      stems.add(clean.slice(0, Math.min(clean.length - 1, 6)));
      stems.add(clean.slice(0, Math.min(clean.length - 2, 5)));
    }
  }
  return [...stems].filter(s => s.length >= 2);
}

function noteContainsName(noteLower, name) {
  if (!noteLower || !name) return false;
  const stems = dedupNameStems(name);
  for (const st of stems) {
    const esc = st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^а-яіїєґa-z'])${esc}`, 'i');
    if (re.test(noteLower)) return true;
  }
  return false;
}

function noteContainsSurname(noteLower, notePhon, surname) {
  if (!noteLower || !surname) return false;
  const raw = String(surname).toLowerCase().replace(/[’`ʼ]/g, "'").trim();
  const st = surnameStem(raw);
  const candidates = new Set([raw, st].filter(x => x && x.length >= 3));
  for (const c of candidates) {
    const esc = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^а-яіїєґa-z'])${esc}`, 'i');
    if (re.test(noteLower)) return true;
  }
  if (notePhon && st && st.length >= 3) {
    const pst = normPhonetic(st);
    if (pst.length >= 3 && notePhon.includes(pst)) return true;
  }
  return false;
}

function extractMarriageSide(m, role) {
  const isBride = role === 'bride';
  const year = Number(m?.year) || null;
  const age = parseAgeYears(isBride ? m?.bride_age : m?.groom_age);
  const estBy = (year && age !== null && age >= 14 && age <= 85) ? (year - age) : null;
  return {
    role: isBride ? 'bride' : 'groom',
    year,
    name: String((isBride ? m?.bride_name : m?.groom_name) || '').trim(),
    surname: String((isBride ? m?.bride_surname : m?.groom_surname) || '').trim(),
    village: String((isBride ? m?.bride_village : m?.groom_village) || '').trim(),
    house: String((isBride ? m?.bride_house : m?.groom_house) || '').trim(),
    father: String((isBride ? m?.bride_father_name : m?.groom_father_name) || '').trim(),
    motherName: String((isBride ? m?.bride_mother_name : m?.groom_mother_name) || '').trim(),
    motherMaiden: String((isBride ? m?.bride_mother_maiden : m?.groom_mother_maiden) || '').trim(),
    spouseName: String((isBride ? m?.groom_name : m?.bride_name) || '').trim(),
    spouseSurname: String((isBride ? m?.groom_surname : m?.bride_surname) || '').trim(),
    estBy,
  };
}

function dedupAddressMatch(vA, hA, yA, vB, hB, yB) {
  const nhA = normDedupHouse(hA);
  const nhB = normDedupHouse(hB);
  if (!vA || !vB || !nhA || !nhB) return null;
  if (dedupVillagesMatch(vA, vB) && nhA === nhB) {
    return { kind: 'exact', label: `${vB}, буд. №${nhB}` };
  }
  const hc = evaluateHouseContinuity(vA, nhA, yA, vB, nhB, yB);
  if (hc && hc.level === 'exact_or_adjacent') {
    const tag = hc.diff === 0 ? 'точний якір' : `±${hc.diff}`;
    return {
      kind: 'cont1850',
      diff: hc.diff,
      label: `спадковість ~1850: Кам'янка Волоська №${hc.kvHouse} ≈ ${hc.hamlet} №${hc.hamletHouse} (${tag})`,
    };
  }
  return null;
}

function matchMarriagePairRule(a, b) {
  if (!a || !b || a.role !== b.role) return null;
  if (!namesMatch(a.name, b.name) || !surnamesMatch(a.surname, b.surname)) return null;
  const sameYear = a.year && b.year && a.year === b.year;
  const sameSpouse = namesMatch(a.spouseName, b.spouseName) && surnamesMatch(a.spouseSurname, b.spouseSurname);
  if (a.year && b.year) {
    const dy = Math.abs(a.year - b.year);
    if (dy > 35) return null;
    if (sameYear && !sameSpouse) return null;
  }
  // Жорстка перевірка конфлікту батьків (якщо вказані в обох шлюбах — мусять збігатися)
  if (a.father && b.father && !namesMatch(a.father, b.father)) return null;
  if (a.motherMaiden && b.motherMaiden && !surnamesMatch(a.motherMaiden, b.motherMaiden)) return null;
  if (a.motherName && b.motherName && !namesMatch(a.motherName, b.motherName)) return null;

  const hA = normDedupHouse(a.house);
  const hB = normDedupHouse(b.house);
  const sameHouse = !!(hA && hB && hA === hB);
  const vA = normDedupVillage(a.village);
  const vB = normDedupVillage(b.village);
  const sameVillage = !!(vA && vB && dedupVillagesMatch(vA, vB));
  const addrHit = dedupAddressMatch(a.village, hA, a.year, b.village, hB, b.year);
  const hc1850 = (!sameVillage && a.village && b.village) ? evaluateHouseContinuity(a.village, hA, a.year, b.village, hB, b.year) : null;
  const estDiff = (a.estBy !== null && b.estBy !== null) ? Math.abs(a.estBy - b.estBy) : null;

  // Правило М1-А: збіг обох батьків (батько + дівоче матері) + est_by ±5 р. + без конфлікту села
  if (a.father && b.father && a.motherMaiden && b.motherMaiden) {
    if (estDiff !== null && estDiff > 5) return null;
    if (vA && vB && !sameVillage && !sameHouse && !addrHit && !hc1850?.match) return null;
    return {
      rule: 'm1a',
      reason: `Збіг обох батьків (${a.father} і ${a.motherName ? a.motherName + ' ' : ''}${a.motherMaiden})` + (estDiff !== null ? `, нар. ±${estDiff} р.` : ''),
    };
  }

  // Правило М1-Б: те саме село + точний № будинку (або якір ~1850) + est_by ±3 р. + без конфлікту батьків
  if (addrHit && estDiff !== null && estDiff <= 3) {
    return {
      rule: 'm1b',
      reason: `${addrHit.label}, нар. ±${estDiff} р. (без конфлікту батьків)`,
    };
  }

  return null;
}

async function findExtraMarriagesWithoutBirth(db, m0, { entryType, role, canonicalPerson }) {
  if (!m0) return [];
  let inferredRole = null;
  if (entryType === 'marriage' && (role === 'groom' || role === 'bride')) {
    inferredRole = role;
  } else if (canonicalPerson) {
    const gMatch = namesMatch(m0.groom_name, canonicalPerson.name) && surnamesMatch(m0.groom_surname, canonicalPerson.surname);
    const bMatch = namesMatch(m0.bride_name, canonicalPerson.name) && surnamesMatch(m0.bride_surname, canonicalPerson.surname);
    if (bMatch && !gMatch) inferredRole = 'bride';
    else if (gMatch && !bMatch) inferredRole = 'groom';
    else if (canonicalPerson.gender === 'F') inferredRole = 'bride';
    else if (canonicalPerson.gender === 'M') inferredRole = 'groom';
  }
  if (!inferredRole) return [];

  const side0 = extractMarriageSide(m0, inferredRole);
  if (side0.estBy === null && canonicalPerson?.birth_year) side0.estBy = Number(canonicalPerson.birth_year);
  if (!side0.name || !side0.surname) return [];
  const hasParents = !!(side0.father && side0.motherMaiden);
  const hasAddrAge = !!(normDedupVillage(side0.village) && normDedupHouse(side0.house) && side0.estBy !== null);
  if (!hasParents && !hasAddrAge) return [];

  const stem = surnameStem(side0.surname);
  const prefix = (stem.length >= 3 ? stem.slice(0, Math.min(stem.length, 4)) : side0.surname.slice(0, 3));
  if (!prefix) return [];

  const surCol = inferredRole === 'bride' ? 'bride_surname' : 'groom_surname';
  const pLow = prefix.toLowerCase();
  const pCap = pLow.charAt(0).toUpperCase() + pLow.slice(1);
  const pUp = pLow.toUpperCase();
  const y0 = Number(m0.year) || null;
  const rows = y0
    ? await db.prepare(
        `SELECT * FROM marriages WHERE id != ? AND year >= ? AND year <= ? AND (${surCol} LIKE ? OR ${surCol} LIKE ? OR ${surCol} LIKE ?) ORDER BY year ASC LIMIT 400`
      ).bind(String(m0.id), y0 - 35, y0 + 35, `${pCap}%`, `${pLow}%`, `${pUp}%`).all().then(r => r.results || []).catch(() => [])
    : await db.prepare(
        `SELECT * FROM marriages WHERE id != ? AND (${surCol} LIKE ? OR ${surCol} LIKE ? OR ${surCol} LIKE ?) ORDER BY year ASC LIMIT 400`
      ).bind(String(m0.id), `${pCap}%`, `${pLow}%`, `${pUp}%`).all().then(r => r.results || []).catch(() => []);

  const out = [];
  for (const cand of rows) {
    const sideC = extractMarriageSide(cand, inferredRole);
    const hit = matchMarriagePairRule(side0, sideC);
    if (hit) out.push(cand);
  }
  return out;
}

function isPlaceholderPersonName(name) {
  const s = String(name || '').toLowerCase().trim();
  if (!s || s.length < 2) return true;
  if (/^[-—?.\s]+$/.test(s)) return true;
  if (/(мертвонар|невідом|безімен|невизнач|nn\b|n\.n\.|stillborn|nieznan)/i.test(s)) return true;
  return false;
}

function isTwinNote(note) {
  return /(близн|двійн|gemell|twin|bliźni)/i.test(String(note || ''));
}

function isFullDateStr(d) {
  const s = String(d || '').trim();
  return /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(s) || /^\d{4}-\d{2}-\d{2}$/.test(s);
}

async function planMarriageDeathDedup(db, {
  enableB0 = false,
  enableD1 = false,
  enableD2 = false,
  enableM1A = true,
  enableM1B = true,
  enableM3 = false,
  enableB1 = false,
  enableB2 = false,
  enableM2 = true,
  enableG2 = false,
  enableG1 = false,
} = {}) {
  const b0 = [];
  const d1 = [];
  const d2 = [];
  const m1a = [];
  const m1b = [];
  const m3 = [];
  const b1 = [];
  const b2 = [];
  const m2 = [];
  const g2 = [];
  const g1 = [];
  const redirectMap = new Map();

  const resolveRedirect = (pid) => {
    let cur = Number(pid);
    const seen = new Set();
    while (redirectMap.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = redirectMap.get(cur);
    }
    return cur;
  };

  const scheduleMerge = (arr, op) => {
    const rSrc = resolveRedirect(op.source_id);
    const rTgt = resolveRedirect(op.target_id);
    if (!rSrc || !rTgt || rSrc === rTgt) return false;
    redirectMap.set(rSrc, rTgt);
    arr.push({ ...op, source_id: rSrc, target_id: rTgt });
    return true;
  };

  // Один швидкий лінійний запит замість корельованих EXISTS/COUNT підзапитів у SQL (усуває перевищення CPU D1)
  const allSrcRows = await db.prepare(
    `SELECT person_id, entry_type FROM person_sources WHERE status = 'approved'`
  ).all().then(r => r.results || []);
  const pTypes = new Map(); // pid -> Set(entry_type)
  const pSrcCnt = new Map(); // pid -> count
  for (const r of allSrcRows) {
    const pid = Number(r.person_id);
    let s = pTypes.get(pid);
    if (!s) { s = new Set(); pTypes.set(pid, s); }
    s.add(r.entry_type);
    pSrcCnt.set(pid, (pSrcCnt.get(pid) || 0) + 1);
  }
  const hasType = (pid, t) => !!(pTypes.get(Number(pid))?.has(t));
  const srcCount = (pid) => pSrcCnt.get(Number(pid)) || 0;

  // --- B0: Точні дублі народжень ---
  if (enableB0) {
    const rows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname,
             b.id AS birth_id, b.birth_date, b.year, b.name AS b_name, b.surname AS b_surname,
             b.village, b.house, b.father_name, b.mother_name, b.mother_maiden, b.note
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN births b ON b.id = ps.entry_id
      WHERE ps.entry_type = 'birth' AND ps.status = 'approved'
        AND p.status != 'merged'
        AND b.birth_date IS NOT NULL AND LENGTH(TRIM(b.birth_date)) >= 8
    `).all().then(r => r.results || []);

    const groups = new Map();
    for (const r of rows) {
      const name = String(r.b_name || r.p_name || '').trim();
      const sur = String(r.b_surname || r.p_surname || '').trim();
      const bd = String(r.birth_date || '').trim();
      const vill = stripVillagePrefix(r.village);
      const house = normDedupHouse(r.house);
      if (isPlaceholderPersonName(name) || !sur || !isFullDateStr(bd) || !vill || !house) continue;
      if (isTwinNote(r.note)) continue;
      const key = `${bd}|${vill}|${house}|${normPhonetic(surnameStem(sur)).slice(0, 4)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...r, _name: name, _sur: sur, _bd: bd, _house: house, _cnt: srcCount(r.person_id) });
    }

    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const byPid = new Map();
      for (const it of list) { if (!byPid.has(Number(it.person_id))) byPid.set(Number(it.person_id), it); }
      const uniq = [...byPid.values()];
      if (uniq.length < 2) continue;
      uniq.sort((a, b) => (b._cnt - a._cnt) || (Number(a.person_id) - Number(b.person_id)));
      for (let i = 0; i < uniq.length; i++) {
        for (let j = i + 1; j < uniq.length; j++) {
          const A = uniq[i], B = uniq[j];
          if (!namesMatch(A._name, B._name) || !surnamesMatch(A._sur, B._sur)) continue;
          if (A.father_name && B.father_name && !namesMatch(A.father_name, B.father_name)) continue;
          if (A.mother_maiden && B.mother_maiden && !surnamesMatch(A.mother_maiden, B.mother_maiden)) continue;
          if (A.mother_name && B.mother_name && !namesMatch(A.mother_name, B.mother_name)) continue;
          scheduleMerge(b0, {
            rule: 'b0',
            source_id: Number(B.person_id),
            target_id: Number(A.person_id),
            reason: `Ідентична дата нар. ${A._bd}, ${A.village}, буд. №${A._house}` + (A.father_name ? ` (батько ${A.father_name})` : ''),
            label: `${A._name} ${A._sur} (#${B.person_id} → #${A.person_id} нар. ${A._bd})`,
            source_info: `нар. ${B._bd}, ${B.village} №${B._house}`,
            target_info: `нар. ${A._bd}, ${A.village} №${A._house}`,
          });
        }
      }
    }
  }

  // --- D1: Точні дублі за датою смерті та будинком ---
  if (enableD1) {
    const rows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
             d.id AS death_id, d.death_date, d.year AS death_year, d.name AS d_name, d.surname AS d_surname,
             d.village, d.house, d.age, d.note
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN deaths d ON d.id = ps.entry_id
      WHERE ps.entry_type = 'death' AND ps.status = 'approved'
        AND p.status != 'merged'
        AND d.death_date IS NOT NULL AND LENGTH(TRIM(d.death_date)) >= 8
    `).all().then(r => r.results || []);

    const groups = new Map();
    for (const r of rows) {
      const name = String(r.d_name || r.p_name || '').trim();
      const sur = String(r.d_surname || r.p_surname || '').trim();
      const dd = String(r.death_date || '').trim();
      const vill = stripVillagePrefix(r.village);
      const house = normDedupHouse(r.house);
      if (isPlaceholderPersonName(name) || !sur || !isFullDateStr(dd) || !vill || !house) continue;
      if (isTwinNote(r.note)) continue;
      const key = `${dd}|${vill}|${house}|${normPhonetic(surnameStem(sur)).slice(0, 4)}`;
      if (!groups.has(key)) groups.set(key, []);
      const pid = Number(r.person_id);
      groups.get(key).push({
        ...r, _name: name, _sur: sur, _dd: dd, _house: house,
        _hb: hasType(pid, 'birth') ? 1 : 0,
        _hm: hasType(pid, 'marriage') ? 1 : 0,
        _cnt: srcCount(pid),
      });
    }

    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const byPid = new Map();
      for (const it of list) {
        const pid = resolveRedirect(Number(it.person_id));
        if (!byPid.has(pid)) byPid.set(pid, { ...it, person_id: pid });
      }
      const uniq = [...byPid.values()];
      if (uniq.length < 2) continue;
      uniq.sort((a, b) => (b._hb - a._hb) || (b._hm - a._hm) || (b._cnt - a._cnt) || (a.person_id - b.person_id));
      for (let i = 0; i < uniq.length; i++) {
        for (let j = i + 1; j < uniq.length; j++) {
          const A = uniq[i], B = uniq[j];
          if (!namesMatch(A._name, B._name) || !surnamesMatch(A._sur, B._sur)) continue;
          if (A._hb && B._hb && A.p_birth_year && B.p_birth_year && Math.abs(Number(A.p_birth_year) - Number(B.p_birth_year)) > 3) continue;
          scheduleMerge(d1, {
            rule: 'd1',
            source_id: B.person_id,
            target_id: A.person_id,
            reason: `Точна дата смерті ${A._dd}, ${A.village}, буд. №${A._house}`,
            label: `${A._name} ${A._sur} (#${B.person_id} → #${A.person_id} см. ${A._dd})`,
            source_info: `см. ${B._dd}, ${B.village} №${B._house}`,
            target_info: `см. ${A._dd}, ${A.village} №${A._house}`,
          });
        }
      }
    }
  }

  // --- М1-А та М1-Б (шлюбні картки без народження) ---
  if (enableM1A || enableM1B) {
    const mRows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
             p.village AS p_village, p.house AS p_house,
             ps.entry_id AS marriage_id, ps.entry_role AS source_role,
             m.year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
             m.groom_father_name, m.groom_mother_name, m.groom_mother_maiden,
             m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house,
             m.bride_father_name, m.bride_mother_name, m.bride_mother_maiden
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN marriages m ON m.id = ps.entry_id
      WHERE ps.entry_type = 'marriage' AND ps.status = 'approved'
        AND p.status != 'merged'
    `).all().then(r => r.results || []);

    const byPerson = new Map();
    for (const r of mRows) {
      if (hasType(r.person_id, 'birth')) continue;
      const pid = resolveRedirect(Number(r.person_id));
      const role = r.source_role === 'bride' ? 'bride' : 'groom';
      const side = extractMarriageSide(r, role);
      if (!side.name) side.name = String(r.p_name || '').trim();
      if (!side.surname) side.surname = String(r.p_surname || '').trim();
      if (!side.village) side.village = String(r.p_village || '').trim();
      if (!side.house) side.house = String(r.p_house || '').trim();
      if (side.estBy === null && r.p_birth_year) side.estBy = Number(r.p_birth_year);
      side.personId = pid;
      side.marriageId = String(r.marriage_id);
      if (!byPerson.has(pid)) byPerson.set(pid, []);
      byPerson.get(pid).push(side);
    }

    const buckets = new Map();
    for (const [pid, sides] of byPerson.entries()) {
      sides.sort((a, b) => (a.year || 9999) - (b.year || 9999));
      const rep = sides[0];
      if (isPlaceholderPersonName(rep.name) || !rep.surname) continue;
      const key = `${rep.role}|${normPhonetic(surnameStem(rep.surname)).slice(0, 3)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ pid, sides, rep });
    }

    const plannedPairs = [];
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const A = list[i], B = list[j];
          let bestHit = null;
          for (const sa of A.sides) {
            for (const sb of B.sides) {
              const hit = matchMarriagePairRule(sa, sb);
              if (hit && (!bestHit || (bestHit.rule === 'm1b' && hit.rule === 'm1a'))) {
                bestHit = { ...hit, sa, sb };
              }
            }
          }
          if (!bestHit) continue;
          if (bestHit.rule === 'm1a' && !enableM1A) continue;
          if (bestHit.rule === 'm1b' && !enableM1B) continue;
          const yA = A.rep.year || 9999, yB = B.rep.year || 9999;
          const [tgt, src] = (yA < yB || (yA === yB && A.pid < B.pid)) ? [A, B] : [B, A];
          plannedPairs.push({
            rule: bestHit.rule,
            source_id: src.pid,
            target_id: tgt.pid,
            reason: bestHit.reason,
            label: `${tgt.rep.name} ${tgt.rep.surname} (#${src.pid} шл. ${src.rep.year || '?'} → #${tgt.pid} шл. ${tgt.rep.year || '?'})`,
            source_info: `шл. ${src.rep.year || '?'} (${src.rep.spouseName} ${src.rep.spouseSurname})`.trim(),
            target_info: `шл. ${tgt.rep.year || '?'} (${tgt.rep.spouseName} ${tgt.rep.spouseSurname})`.trim(),
          });
        }
      }
    }
    plannedPairs.sort((a, b) => (a.rule === b.rule ? a.target_id - b.target_id : (a.rule === 'm1a' ? -1 : 1)));
    for (const op of plannedPairs) scheduleMerge(op.rule === 'm1a' ? m1a : m1b, op);
  }

  // --- Індекс народжень для M3, B1, B2 ---
  if (enableM3 || enableB1 || enableB2) {
    const birthRows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname,
             b.year AS b_year, b.birth_date, b.name AS b_name, b.surname AS b_surname,
             b.village, b.house, b.father_name, b.mother_name, b.mother_maiden
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN births b ON b.id = ps.entry_id
      WHERE ps.entry_type = 'birth' AND ps.status = 'approved'
        AND p.status != 'merged' AND b.year IS NOT NULL
    `).all().then(r => r.results || []);

    const birthsByKey = new Map();
    for (const r of birthRows) {
      const rawPid = Number(r.person_id);
      const pid = resolveRedirect(rawPid);
      const name = String(r.b_name || r.p_name || '').trim();
      const sur = String(r.b_surname || r.p_surname || '').trim();
      if (isPlaceholderPersonName(name) || !sur) continue;
      const item = {
        pid, name, surname: sur, year: Number(r.b_year),
        birthDate: String(r.birth_date || '').trim(),
        village: String(r.village || '').trim(),
        house: normDedupHouse(r.house),
        father: String(r.father_name || '').trim(),
        motherName: String(r.mother_name || '').trim(),
        motherMaiden: String(r.mother_maiden || '').trim(),
        hasMarriage: hasType(rawPid, 'marriage'),
        hasDeath: hasType(rawPid, 'death'),
      };
      const k = normPhonetic(surnameStem(sur)).slice(0, 3);
      if (!k) continue;
      if (!birthsByKey.has(k)) birthsByKey.set(k, []);
      birthsByKey.get(k).push(item);
    }

    // --- M3 ---
    if (enableM3) {
      const mOnlyRows = await db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               ps.entry_role AS source_role,
               m.year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
               m.groom_father_name, m.groom_mother_name, m.groom_mother_maiden,
               m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house,
               m.bride_father_name, m.bride_mother_name, m.bride_mother_maiden
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN marriages m ON m.id = ps.entry_id
        WHERE ps.entry_type = 'marriage' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []);

      const usedBirthForM3 = new Set();
      const seenM3Src = new Set();
      for (const r of mOnlyRows) {
        if (hasType(r.person_id, 'birth')) continue;
        const srcPid = resolveRedirect(Number(r.person_id));
        if (seenM3Src.has(srcPid)) continue;
        const role = r.source_role === 'bride' ? 'bride' : 'groom';
        const side = extractMarriageSide(r, role);
        if (!side.name) side.name = String(r.p_name || '').trim();
        if (!side.surname) side.surname = String(r.p_surname || '').trim();
        if (side.estBy === null && r.p_birth_year) side.estBy = Number(r.p_birth_year);
        if (isPlaceholderPersonName(side.name) || !side.surname || !side.year) continue;

        const cands = birthsByKey.get(normPhonetic(surnameStem(side.surname)).slice(0, 3)) || [];
        const sHouse = normDedupHouse(side.house);
        const hits = new Map();
        for (const b of cands) {
          if (b.hasMarriage || b.pid === srcPid) continue;
          if (!namesMatch(side.name, b.name) || !surnamesMatch(side.surname, b.surname)) continue;
          const ageAtM = side.year - b.year;
          if (ageAtM < 14 || ageAtM > 75) continue;
          if (side.father && b.father && !namesMatch(side.father, b.father)) continue;
          if (side.motherMaiden && b.motherMaiden && !surnamesMatch(side.motherMaiden, b.motherMaiden)) continue;
          if (side.motherName && b.motherName && !namesMatch(side.motherName, b.motherName)) continue;

          const estDiff = side.estBy !== null ? Math.abs(side.estBy - b.year) : null;
          const sameVill = !!(side.village && b.village && dedupVillagesMatch(side.village, b.village));
          const sameHouse = !!(sHouse && b.house && sHouse === b.house);
          const addrHit = dedupAddressMatch(side.village, sHouse, side.year, b.village, b.house, b.year);
          const hc1850 = (!sameVill && side.village && b.village) ? evaluateHouseContinuity(side.village, sHouse, side.year, b.village, b.house, b.year) : null;
          const bothParents = !!(side.father && b.father && side.motherMaiden && b.motherMaiden);

          let reason = '';
          if (bothParents && (estDiff === null || estDiff <= 5) && (!side.village || !b.village || sameVill || sameHouse || !!addrHit || !!hc1850?.match)) {
            reason = `Збіг обох батьків (${b.father} і ${b.motherName ? b.motherName + ' ' : ''}${b.motherMaiden})` + (estDiff !== null ? `, нар. ±${estDiff} р.` : '');
          } else if (addrHit && estDiff !== null && estDiff <= 2) {
            reason = `${addrHit.label}, нар. ±${estDiff} р. (без конфлікту батьків)`;
          } else continue;
          if (!hits.has(b.pid)) hits.set(b.pid, { b, reason });
        }
        if (hits.size !== 1) continue;
        const [[tgtPid, info]] = hits.entries();
        if (usedBirthForM3.has(tgtPid)) continue;
        seenM3Src.add(srcPid);
        usedBirthForM3.add(tgtPid);
        scheduleMerge(m3, {
          rule: 'm3',
          source_id: srcPid,
          target_id: tgtPid,
          reason: info.reason,
          label: `${info.b.name} ${info.b.surname} (#${srcPid} шл. ${side.year} → #${tgtPid} нар. ${info.b.birthDate || info.b.year})`,
          source_info: `шл. ${side.year} (${side.spouseName} ${side.spouseSurname})`.trim(),
          target_info: `нар. ${info.b.birthDate || info.b.year}, ${info.b.village}`,
        });
      }
    }

    // --- B1 & B2 ---
    if (enableB1 || enableB2) {
      const dOnlyRows = await db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village, d.house
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []);

      const usedBirthForDeath = new Set();
      for (const d of dOnlyRows) {
        if (hasType(d.person_id, 'birth') || hasType(d.person_id, 'marriage')) continue;
        const srcPid = resolveRedirect(Number(d.person_id));
        const dName = String(d.d_name || d.p_name || '').trim();
        const dSur = String(d.d_surname || d.p_surname || '').trim();
        const dYear = Number(d.death_year) || null;
        const dVill = String(d.village || '').trim();
        const dHouse = normDedupHouse(d.house);
        if (isPlaceholderPersonName(dName) || !dSur || !dYear || !dVill || !dHouse) continue;
        const dAge = parseAgeYears(d.d_age);
        const dEstBy = dAge !== null ? (dYear - dAge) : (d.p_birth_year ? Number(d.p_birth_year) : null);
        if (dEstBy === null) continue;
        const ageSpan = dYear - dEstBy;
        const isChild = ageSpan >= 0 && ageSpan <= 15;
        if (isChild && !enableB1) continue;
        if (!isChild && !enableB2) continue;
        const maxDiff = isChild ? 1 : 2;

        const cands = birthsByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
        const hits = new Map();
        for (const b of cands) {
          if (b.hasDeath || b.pid === srcPid || dYear < b.year || Math.abs(dEstBy - b.year) > maxDiff) continue;
          if (!namesMatch(dName, b.name) || !surnamesMatch(dSur, b.surname)) continue;
          const addrHit = dedupAddressMatch(dVill, dHouse, dYear, b.village, b.house, b.year);
          if (!addrHit) continue;
          if (!hits.has(b.pid)) hits.set(b.pid, { b, addrHit });
        }
        if (hits.size !== 1) continue;
        const [[tgtPid, hitInfo]] = hits.entries();
        const { b, addrHit } = hitInfo;
        if (usedBirthForDeath.has(tgtPid)) continue;
        usedBirthForDeath.add(tgtPid);
        scheduleMerge(isChild ? b1 : b2, {
          rule: isChild ? 'b1' : 'b2',
          source_id: srcPid,
          target_id: tgtPid,
          reason: `${addrHit.label}, ${isChild ? 'дитина' : 'дорослий'}, нар. ±${Math.abs(dEstBy - b.year)} р. (унікальний збіг)`,
          label: `${b.name} ${b.surname} (#${srcPid} см. ${d.death_date || dYear} → #${tgtPid} нар. ${b.birthDate || b.year})`,
          source_info: `см. ${d.death_date || dYear} (вік ${d.d_age || '?'})`,
          target_info: `нар. ${b.birthDate || b.year}, ${b.village} №${b.house}`,
        });
      }
    }
  }

  // --- М2 ---
  if (enableM2) {
    const SPOUSE_CUE_RE = /(вдів|вдов|дружин|жінк|чоловік|муж|жона|з дому|по\s+[А-ЯІЇЄҐ])/i;
    const [dRows, pRows] = await Promise.all([
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               p.village AS p_village, p.house AS p_house,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village AS d_village, d.house AS d_house, d.note AS d_note
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
          AND d.note IS NOT NULL AND TRIM(d.note) != ''
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               p.village AS p_village, p.house AS p_house,
               ps.entry_role AS source_role,
               m.year AS m_year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
               m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN marriages m ON m.id = ps.entry_id
        WHERE ps.entry_type = 'marriage' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []),
    ]);

    const marriedByKey = new Map();
    const addMarriedKey = (sur, item) => {
      const k = normPhonetic(surnameStem(sur)).slice(0, 3);
      if (!k) return;
      if (!marriedByKey.has(k)) marriedByKey.set(k, []);
      marriedByKey.get(k).push(item);
    };
    for (const r of pRows) {
      if (hasType(r.person_id, 'death')) continue;
      const role = r.source_role === 'bride' ? 'bride' : 'groom';
      const side = extractMarriageSide(r, role);
      const estBy = r.p_birth_year ? Number(r.p_birth_year) : side.estBy;
      const item = {
        pid: resolveRedirect(Number(r.person_id)),
        role,
        name: side.name || String(r.p_name || '').trim(),
        surname: side.surname || String(r.p_surname || '').trim(),
        husbandSurname: role === 'bride' ? String(r.groom_surname || '').trim() : '',
        spouseName: side.spouseName,
        spouseSurname: side.spouseSurname,
        mYear: Number(r.m_year) || null,
        estBy,
        village: side.village || String(r.p_village || '').trim(),
        house: side.house || String(r.p_house || '').trim(),
      };
      addMarriedKey(item.surname, item);
      if (item.husbandSurname && item.husbandSurname !== item.surname) addMarriedKey(item.husbandSurname, item);
    }

    const usedTargets = new Set();
    for (const d of dRows) {
      if (hasType(d.person_id, 'birth') || hasType(d.person_id, 'marriage')) continue;
      if (redirectMap.has(Number(d.person_id))) continue;
      const srcPid = resolveRedirect(Number(d.person_id));
      const note = String(d.d_note || '').trim();
      if (!SPOUSE_CUE_RE.test(note)) continue;
      const noteLower = note.toLowerCase().replace(/[’`ʼ]/g, "'");
      const notePhon = normPhonetic(noteLower);
      const dName = String(d.d_name || d.p_name || '').trim();
      const dSurname = String(d.d_surname || d.p_surname || '').trim();
      const dYear = Number(d.death_year) || null;
      const dAge = parseAgeYears(d.d_age);
      const dEstBy = d.p_birth_year ? Number(d.p_birth_year) : ((dYear && dAge !== null && dAge >= 14 && dAge <= 105) ? dYear - dAge : null);
      const dVillage = String(d.d_village || d.p_village || '').trim();
      const dHouse = normDedupHouse(d.d_house || d.p_house);

      const cands = marriedByKey.get(normPhonetic(surnameStem(dSurname)).slice(0, 3)) || [];
      const matchedTargetMap = new Map();
      for (const c of cands) {
        if (!namesMatch(dName, c.name)) continue;
        const surOk = c.role === 'bride'
          ? (surnamesMatch(dSurname, c.husbandSurname) || surnamesMatch(dSurname, c.surname))
          : surnamesMatch(dSurname, c.surname);
        if (!surOk) continue;
        if (dYear && c.mYear && dYear < c.mYear) continue;
        if (dEstBy !== null && c.estBy !== null && Math.abs(dEstBy - c.estBy) > 5) continue;
        if (!noteContainsName(noteLower, c.spouseName)) continue;

        const cHouse = normDedupHouse(c.house);
        const sameHouse = !!(dHouse && cHouse && dHouse === cHouse);
        const sameVillage = !!(dVillage && c.village && dedupVillagesMatch(dVillage, c.village));
        const addrHit = dedupAddressMatch(dVillage, dHouse, dYear, c.village, cHouse, c.mYear);
        const villageCore = stripVillagePrefix(c.village);
        const villageInNote = !!(villageCore && villageCore.length >= 4 && noteLower.includes(villageCore.slice(0, Math.min(villageCore.length, 6))));
        if (!sameHouse && !sameVillage && !villageInNote && !addrHit) continue;
        if (!sameHouse && !addrHit && c.role === 'groom' && c.spouseSurname && !noteContainsSurname(noteLower, notePhon, c.spouseSurname)) continue;

        const cPid = resolveRedirect(c.pid);
        if (!matchedTargetMap.has(cPid)) matchedTargetMap.set(cPid, { c, sameHouse, addrHit });
      }
      if (matchedTargetMap.size !== 1) continue;
      const [[tgtPid, info]] = matchedTargetMap.entries();
      if (usedTargets.has(tgtPid)) continue;
      usedTargets.add(tgtPid);
      scheduleMerge(m2, {
        rule: 'm2',
        source_id: srcPid,
        target_id: tgtPid,
        reason: `Примітка смерті підтверджує подружжя (${info.c.spouseName} ${info.c.spouseSurname})` + (info.addrHit?.kind === 'cont1850' ? `, ${info.addrHit.label}` : (info.sameHouse ? `, буд. №${dHouse}` : '')),
        label: `${dName} ${dSurname} (#${srcPid} см. ${dYear || '?'} → #${tgtPid} шл. ${info.c.mYear || '?'})`,
        source_info: `см. ${d.death_date || dYear || '?'} — «${note.slice(0, 75)}${note.length > 75 ? '…' : ''}»`,
        target_info: `шл. ${info.c.mYear || '?'} (${info.c.spouseName} ${info.c.spouseSurname})`.trim(),
      });
    }
  }

  // --- D2: Смерті заміжніх жінок за прізвищем чоловіка (село + буд. № чоловіка, вік ±3 р., строго 1-до-1) ---
  if (enableD2) {
    const [pendingEvRows, brideRows, deathRows] = await Promise.all([
      db.prepare(`SELECT DISTINCT person_id FROM person_events WHERE status = 'pending'`).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               m.year AS m_year, m.groom_name, m.groom_surname, m.groom_village, m.groom_house,
               m.bride_name, m.bride_surname, m.bride_age
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN marriages m ON m.id = ps.entry_id
        WHERE ps.entry_type = 'marriage' AND ps.entry_role = 'bride' AND ps.status = 'approved'
          AND p.status != 'merged'
          AND m.groom_surname IS NOT NULL AND TRIM(m.groom_surname) != ''
          AND m.groom_village IS NOT NULL AND TRIM(m.groom_village) != ''
          AND m.groom_house IS NOT NULL AND TRIM(m.groom_house) != ''
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village AS d_village, d.house AS d_house
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
          AND d.year IS NOT NULL
          AND d.village IS NOT NULL AND TRIM(d.village) != ''
          AND d.house IS NOT NULL AND TRIM(d.house) != ''
          AND d.age IS NOT NULL AND TRIM(d.age) != ''
      `).all().then(r => r.results || []),
    ]);

    const pendingPids = new Set(pendingEvRows.map(r => Number(r.person_id)));
    const bridesByKey = new Map();
    const seenBrideEntry = new Set();

    for (const r of brideRows) {
      const rawPid = Number(r.person_id);
      if (hasType(rawPid, 'death') || pendingPids.has(rawPid)) continue;
      const pid = resolveRedirect(rawPid);
      const bName = String(r.bride_name || r.p_name || '').trim();
      const bSur = String(r.p_surname || r.bride_surname || '').trim();
      const gName = String(r.groom_name || '').trim();
      const gSur = String(r.groom_surname || '').trim();
      const gVill = String(r.groom_village || '').trim();
      const gHouse = normDedupHouse(r.groom_house);
      const mYear = Number(r.m_year) || null;
      if (isPlaceholderPersonName(bName) || !gSur || !gVill || !gHouse) continue;
      if (bSur && surnamesMatch(bSur, gSur)) continue;

      const brideAge = parseAgeYears(r.bride_age);
      const estBy = r.p_birth_year
        ? Number(r.p_birth_year)
        : ((mYear && brideAge !== null && brideAge >= 14 && brideAge <= 75) ? (mYear - brideAge) : null);
      if (estBy === null || estBy < 1750 || estBy > 1940) continue;

      const groomForms = expandSurnameGenderForms(gSur);
      if (!groomForms.length) groomForms.push(gSur);
      const dedupEntryKey = `${pid}|${normPhonetic(surnameStem(gSur))}|${stripVillagePrefix(gVill)}|${gHouse}|${mYear || ''}`;
      if (seenBrideEntry.has(dedupEntryKey)) continue;
      seenBrideEntry.add(dedupEntryKey);

      const item = {
        pid,
        name: bName,
        maidenSurname: bSur,
        maidenLabel: bSur ? `${bName} ${bSur}` : bName,
        groomFull: `${gName} ${gSur}`.trim(),
        groomSurname: gSur,
        groomForms,
        groomVillage: gVill,
        groomHouse: gHouse,
        mYear,
        estBy,
      };
      const addedBuckets = new Set();
      for (const f of groomForms) {
        const k = normPhonetic(surnameStem(f)).slice(0, 3);
        if (!k || addedBuckets.has(k)) continue;
        addedBuckets.add(k);
        if (!bridesByKey.has(k)) bridesByKey.set(k, []);
        bridesByKey.get(k).push(item);
      }
    }

    const srcToTgts = new Map();
    const tgtToSrcs = new Map();
    for (const d of deathRows) {
      const rawPid = Number(d.person_id);
      if (hasType(rawPid, 'birth') || hasType(rawPid, 'marriage')) continue;
      if (pendingPids.has(rawPid) || redirectMap.has(rawPid)) continue;
      const srcPid = resolveRedirect(rawPid);
      const dName = String(d.d_name || d.p_name || '').trim();
      const dSur = String(d.d_surname || d.p_surname || '').trim();
      const dYear = Number(d.death_year) || null;
      const dVill = String(d.d_village || '').trim();
      const dHouse = normDedupHouse(d.d_house);
      const dAge = parseAgeYears(d.d_age);
      if (isPlaceholderPersonName(dName) || !dSur || !dYear || !dVill || !dHouse) continue;
      if (dAge === null || dAge < 15 || dAge > 105) continue;
      const dEstBy = dYear - dAge;

      const cands = bridesByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
      for (const c of cands) {
        const tgtPid = resolveRedirect(c.pid);
        if (tgtPid === srcPid) continue;
        if (!namesMatch(dName, c.name)) continue;
        if (!c.groomForms.some(f => surnamesMatch(dSur, f))) continue;
        const addrHit = dedupAddressMatch(dVill, dHouse, dYear, c.groomVillage, c.groomHouse, c.mYear);
        if (!addrHit) continue;
        if (c.mYear && dYear < c.mYear) continue;
        const lifeSpan = dYear - c.estBy;
        if (lifeSpan < 15 || lifeSpan > 100) continue;
        const ageDiff = Math.abs(dEstBy - c.estBy);
        if (ageDiff > 3) continue;

        if (!srcToTgts.has(srcPid)) srcToTgts.set(srcPid, new Map());
        const tMap = srcToTgts.get(srcPid);
        if (!tMap.has(tgtPid)) {
          tMap.set(tgtPid, { d, c, dName, dSur, dYear, dVill, dHouse, ageDiff, addrHit });
        }
        if (!tgtToSrcs.has(tgtPid)) tgtToSrcs.set(tgtPid, new Set());
        tgtToSrcs.get(tgtPid).add(srcPid);
      }
    }

    for (const [srcPid, tMap] of srcToTgts.entries()) {
      if (tMap.size !== 1) continue;
      const [[tgtPid, info]] = tMap.entries();
      if ((tgtToSrcs.get(tgtPid)?.size || 0) !== 1) continue;
      const { d, c, dName, dSur, dYear, dVill, dHouse, ageDiff, addrHit } = info;
      scheduleMerge(d2, {
        rule: 'd2',
        source_id: srcPid,
        target_id: tgtPid,
        reason: `Смерть за прізвищем чоловіка (${c.groomFull} · ${addrHit.label}, нар. ±${ageDiff} р.)`,
        label: `${dName} ${dSur} (#${srcPid} см. ${d.death_date || dYear} → #${tgtPid} ${c.maidenLabel})`,
        source_info: `см. ${d.death_date || dYear} (вік ${d.d_age}, ${dVill} №${dHouse})`,
        target_info: `шл. ${c.mYear || '?'} (${c.groomFull}, ${c.groomVillage} №${c.groomHouse})`,
      });
    }
  }

  // --- G2 та G1 ---
  if (enableG2 || enableG1) {
    const graveRows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.patronymic AS p_patronymic,
             p.birth_date AS p_bd, p.death_date AS p_dd, p.birth_year AS p_by, p.death_year AS p_dy,
             g.name AS g_name, g.surname AS g_surname, g.patronymic AS g_patronymic,
             g.birth_date AS g_bd, g.death_date AS g_dd, g.cemetery
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      LEFT JOIN graves g ON g.id = ps.entry_id
      WHERE ps.entry_type = 'grave' AND ps.status = 'approved'
        AND p.status != 'merged'
    `).all().then(r => r.results || []);

    const graves = [];
    const seenGPid = new Set();
    for (const r of graveRows) {
      if (hasType(r.person_id, 'birth') || hasType(r.person_id, 'marriage') || hasType(r.person_id, 'death')) continue;
      const pid = resolveRedirect(Number(r.person_id));
      if (seenGPid.has(pid)) continue;
      seenGPid.add(pid);
      const name = String(r.g_name || r.p_name || '').trim();
      const sur = String(r.g_surname || r.p_surname || '').trim();
      if (isPlaceholderPersonName(name) || !sur) continue;
      const bd = String(r.g_bd || r.p_bd || '').trim();
      const dd = String(r.g_dd || r.p_dd || '').trim();
      const by = Number(r.p_by) || extractYearSimple(bd) || null;
      const dy = Number(r.p_dy) || extractYearSimple(dd) || null;
      const pat = String(r.g_patronymic || r.p_patronymic || '').trim();
      const inferredFather = pat ? fatherNameFromPatronymic(pat) : '';
      graves.push({ pid, name, surname: sur, bd, dd, by, dy, pat, inferredFather, cemetery: String(r.cemetery || '').trim() });
    }

    if (enableG2) {
      const gBuckets = new Map();
      for (const g of graves) {
        const k = normPhonetic(surnameStem(g.surname)).slice(0, 3);
        if (!gBuckets.has(k)) gBuckets.set(k, []);
        gBuckets.get(k).push(g);
      }
      for (const list of gBuckets.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => a.pid - b.pid);
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const A = list[i], B = list[j];
            if (!namesMatch(A.name, B.name) || !surnamesMatch(A.surname, B.surname)) continue;
            if (A.inferredFather && B.inferredFather && !namesMatch(A.inferredFather, B.inferredFather)) continue;
            if (A.cemetery && B.cemetery && !dedupVillagesMatch(A.cemetery, B.cemetery)) continue;
            const exactBd = isFullDateStr(A.bd) && isFullDateStr(B.bd) && A.bd === B.bd;
            const exactDd = isFullDateStr(A.dd) && isFullDateStr(B.dd) && A.dd === B.dd;
            const bothYrs = !!(A.by && B.by && A.by === B.by && A.dy && B.dy && A.dy === B.dy);
            if (!exactBd && !exactDd && !bothYrs) continue;
            scheduleMerge(g2, {
              rule: 'g2',
              source_id: B.pid,
              target_id: A.pid,
              reason: `Дубль пам’ятника (${exactBd ? 'нар. ' + A.bd : (exactDd ? 'см. ' + A.dd : A.by + '–' + A.dy)})`,
              label: `${A.name} ${A.surname} (#${B.pid} → #${A.pid} пам’ятник)`,
              source_info: `${B.bd || B.by || '?'} — ${B.dd || B.dy || '?'}`,
              target_info: `${A.bd || A.by || '?'} — ${A.dd || A.dy || '?'}`,
            });
          }
        }
      }
    }

    if (enableG1) {
      const [targetRows, bfRows] = await Promise.all([
        db.prepare(`SELECT id AS person_id, name, surname, birth_date, death_date, birth_year, death_year FROM persons WHERE status != 'merged'`).all().then(r => r.results || []),
        db.prepare(`SELECT ps.person_id, b.father_name FROM person_sources ps JOIN births b ON b.id = ps.entry_id WHERE ps.entry_type = 'birth' AND ps.status = 'approved' AND b.father_name != ''`).all().then(r => r.results || []),
      ]);
      const fatherByPid = new Map();
      for (const r of bfRows) fatherByPid.set(Number(r.person_id), String(r.father_name || '').trim());

      const tByKey = new Map();
      for (const r of targetRows) {
        const rawPid = Number(r.person_id);
        if (hasType(rawPid, 'grave')) continue;
        if (!hasType(rawPid, 'birth') && !hasType(rawPid, 'marriage') && !hasType(rawPid, 'death')) continue;
        const pid = resolveRedirect(rawPid);
        const name = String(r.name || '').trim();
        const sur = String(r.surname || '').trim();
        if (isPlaceholderPersonName(name) || !sur) continue;
        const k = normPhonetic(surnameStem(sur)).slice(0, 3);
        if (!k) continue;
        if (!tByKey.has(k)) tByKey.set(k, []);
        tByKey.get(k).push({
          pid, name, surname: sur,
          bd: String(r.birth_date || '').trim(),
          dd: String(r.death_date || '').trim(),
          by: Number(r.birth_year) || null,
          dy: Number(r.death_year) || null,
          father: fatherByPid.get(rawPid) || '',
        });
      }

      const usedForG1 = new Set();
      for (const g of graves) {
        if (redirectMap.has(g.pid)) continue;
        if (!isFullDateStr(g.bd) && !isFullDateStr(g.dd) && !(g.by && g.dy)) continue;
        const cands = tByKey.get(normPhonetic(surnameStem(g.surname)).slice(0, 3)) || [];
        const hits = new Map();
        for (const t of cands) {
          if (t.pid === g.pid) continue;
          if (!namesMatch(g.name, t.name) || !surnamesMatch(g.surname, t.surname)) continue;
          if (g.inferredFather && t.father && !namesMatch(g.inferredFather, t.father)) continue;
          const exactBd = isFullDateStr(g.bd) && isFullDateStr(t.bd) && g.bd === t.bd;
          const exactDd = isFullDateStr(g.dd) && isFullDateStr(t.dd) && g.dd === t.dd;
          const bothYrs = !!(g.by && t.by && g.by === t.by && g.dy && t.dy && g.dy === t.dy);
          if (!exactBd && !exactDd && !bothYrs) continue;
          const reason = exactBd ? `Точна дата нар. ${g.bd}` : (exactDd ? `Точна дата см. ${g.dd}` : `Збіг обох років (${g.by}–${g.dy})`);
          if (!hits.has(t.pid)) hits.set(t.pid, { t, reason });
        }
        if (hits.size !== 1) continue;
        const [[tgtPid, info]] = hits.entries();
        if (usedForG1.has(tgtPid)) continue;
        usedForG1.add(tgtPid);
        scheduleMerge(g1, {
          rule: 'g1',
          source_id: g.pid,
          target_id: tgtPid,
          reason: `Пам’ятник → картка: ${info.reason}` + (g.pat ? ` (${g.pat})` : ''),
          label: `${g.name} ${g.surname} (#${g.pid} пам’ятник → #${tgtPid})`,
          source_info: `${g.bd || g.by || '?'} — ${g.dd || g.dy || '?'}`,
          target_info: `${info.t.bd || info.t.by || '?'} — ${info.t.dd || info.t.dy || '?'}`,
        });
      }
    }
  }

  return { b0, d1, d2, m1a, m1b, m3, b1, b2, m2, g2, g1 };
}
