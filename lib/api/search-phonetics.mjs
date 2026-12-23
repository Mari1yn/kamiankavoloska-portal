// Extracted from functions/api/[[path]].js (Wave 2 modularization, v25.79.0)
// Phonetic search, Latin/Cyrillic transliteration, vocab cache, and SQL clause builders.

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
  ['володимир', 'влодзімєж'],
  ['дарія', 'дарина', "дар'я", 'одарка', 'дарка', 'одарія'],
  ['ірина', 'ярина', 'орися', 'орина'],
  ['наталія', 'наталка', 'наталя'],
  ['юстина', 'устина', 'устя'],
  ['микита', 'никита', 'микитко'],
  ["дем'ян", 'демян', 'даміан'],
  ['кирило', 'кирил', 'курило'],
  ['марко', 'марк', 'маркіян']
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

export {
  splitCsv,
  splitIds,
  NAME_GROUPS,
  NAME_SYNONYM_MAP,
  LATIN_NAME_MAP,
  LATIN_VILLAGE_MAP,
  hasLatinChars,
  stripPolishDiacritics,
  translitLatinToCyrVariants,
  expandLatinInput,
  normPhonetic,
  surnameStem,
  levenshtein,
  getVocabAndFilters,
  prepareVocab,
  expandTerms,
  buildInClause,
  buildLikeOrClause,
  buildFtsQuery,
  parseYearFromDate,
  parseAgeYears,
  buildPersonMatchSql
};
