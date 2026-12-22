// Extracted from functions/api/[[path]].js (Wave 2 modularization, v25.79.0)
// ~1850 Kamianka Voloska house-number continuity map & house-link analysis.

import { splitCsv } from './search-phonetics.mjs';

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
  } else if (s.length >= 6 && /(ова|ева|єва)$/i.test(low)) {
    add(s.slice(0, -1));
    add(s.slice(0, -3));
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
    // Після ~1850 р. єдиної «Кам'янки Волоської» не існувало — нумерація виключно по присілках
    if (direction === 'forward' && isKamiankaMainVillage(tv)) return;
    if (direction === 'backward' && !isKamiankaMainVillage(tv)) return;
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
  const earlyBirths = isKamiankaMainVillage(village)
    ? births.filter(b => Number(b.year || 0) > 0 && Number(b.year) <= 1856)
    : [];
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

export {
  ensureHouseLinksTable,
  splitCsvIds,
  isKamiankaMainVillage,
  HOUSE_1850_DATA,
  parseHouseNum1850,
  parseYear1850,
  normVillage1850,
  FEMALE_FIRST_NAMES_SET,
  isFemalePerson,
  expandSurnameGenderForms,
  extractSpouseSurnameFromText,
  estimateHouse1850Equivalent,
  evaluateHouseContinuity,
  computeHouseContinuity
};
