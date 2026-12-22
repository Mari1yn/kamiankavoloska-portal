// Extracted from index.html (Wave 2 modularization, v25.79.0)
// ~1850 house-number continuity calculator, house chips, and client-side female surname helpers.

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
        ['Пільце', /пільц|пильц|pilce/],
        ['Березина', /березин|berezyn|brzezin/],
        ['Мощана', /мощан|moszczan|moshchan/]
      ];
      for (const [canon, rx] of map) {
        if (rx.test(s)) return canon;
      }
      return null;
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
            summaryUa: `Спадковість будинку (~1850): Кам'янка Волоська №${kvH} ≈ ${hamV} №${hamH} (орієнтовно №${est.estHouse}${diff ? ', ±' + diff : ''})`
          };
        }
        if (diff <= 12) {
          return {
            match: true, level: 'same_hamlet', diff, kvHouse: kvH, hamlet: hamV, hamletHouse: hamH, expectedHamletHouse: est.estHouse,
            summaryUa: `Той самий присілок (~1850): Кам'янка Волоська №${kvH} → ${hamV} (орієнтовно №${est.estHouse}, факт №${hamH})`
          };
        }
        return {
          match: false, level: 'same_hamlet_far', diff, kvHouse: kvH, hamlet: hamV, hamletHouse: hamH, expectedHamletHouse: est.estHouse,
          summaryUa: `Той самий присілок ${hamV} (~1850), інша частина: КВ №${kvH} → орієнтовно №${est.estHouse} vs факт №${hamH}`
        };
      }
      return {
        match: false, level: 'different_hamlet', kvHouse: kvH, hamlet: hamV, hamletHouse: hamH,
        expectedHamlet: est.targetVillage, expectedHamletHouse: est.estHouse,
        summaryUa: `Інший присілок (~1850): Кам'янка Волоська №${kvH} → ${est.targetVillage} (орієнтовно №${est.estHouse}), а не ${hamV} №${hamH}`
      };
    }

    function formatHouse1850HintText(village, house, year) {
      const eq = estimateHouse1850Equivalent(village, house, year);
      if (!eq) return '';
      const lang = state.lang || 'ua';
      const tvDisp = lang !== 'ua' ? translitCyr(eq.targetVillage, lang, 'village') : eq.targetVillage;
      const numRange = (eq.exact || eq.low === eq.high) ? `${eq.estHouse}` : `${eq.low}–${eq.high}`;
      if (eq.direction === 'to_post1850') {
        if (lang === 'en') return `post-1850 approx. ${tvDisp}, house #${numRange}`;
        if (lang === 'pl') return `po 1850 r. orientacyjnie ${tvDisp}, dom nr ${numRange}`;
        return `після 1850 р. орієнтовно ${tvDisp}, буд. №${numRange}`;
      } else {
        if (lang === 'en') return `pre-1850 approx. ${tvDisp}, house #${numRange}`;
        if (lang === 'pl') return `przed 1850 r. orientacyjnie ${tvDisp}, dom nr ${numRange}`;
        return `до 1850 р. орієнтовно ${tvDisp}, буд. №${numRange}`;
      }
    }

    // Married-surname helpers for women (v25.68.0)
const FEMALE_NAMES_CLIENT = new Set([
  'олена','марія','анна','ганна','катерина','параскевія','параска','тетяна','єва','євдокія',
  'пелагія','анастасія','настя','юстина','юлія','софія','ксенія','оксана','варвара','ірина',
  'ольга','наталія','розалія','агафія','текля','агапія','меланія','єфросинія','аполонія',
  'уляна','зофія','францішка','антоніна','павлина','вікторія','кароліна','магдалина',
  'стефанія','ядвіга','гелена','домініка','броніслава','йосифа','христина','марта','зіновія',
  'февронія','агрипина','лукія','людмила','надія','віра','любов','єлизавета','маланка',
  'палагна','ярина','докія','фенна','аксинія','теодозія','теодора','йоанна','людвіка','емілія'
]);
function isFemalePersonClient(gender, name) {
  const g = String(gender || '').trim().toUpperCase();
  if (g === 'F' || g === 'Ж') return true;
  if (g === 'M' || g === 'Ч') return false;
  const first = String(name || '').trim().toLowerCase().split(/[\s,/()]+/)[0] || '';
  return FEMALE_NAMES_CLIENT.has(first);
}
function extractSpouseSurnameClient(raw) {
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

function renderHouse1850Hint(village, house, year) {
      const txt = formatHouse1850HintText(village, house, year);
      if (!txt) return '';
      const lang = state.lang || 'ua';
      const tip = lang === 'en'
        ? 'Estimated house number equivalent across the ~1850–1855 parish renumbering (based on 357 family anchors)'
        : (lang === 'pl'
          ? 'Orientacyjny odpowiednik numeru domu sprzed/po reformie ~1850–1855 r. (na podstawie 357 rodzinnych kotwic)'
          : 'Орієнтовна відповідність номера будинку за реформою ~1850–1855 рр. (на основі 357 сімейних якорів у базі)');
      return ` <span class="inline-block text-[11px] font-medium text-ink/80 bg-[#FAF3E6] border border-burgundy/20 rounded-md px-1.5 py-0.5 align-baseline" title="${esc(tip)}">${esc(txt)}</span>`;
    }

    function renderHouseChip(village, house, cls, year) {
      const v = String(village || '').trim();
      const h = String(house || '').trim();
      const lang = state.lang || 'ua';
      const vDisp = (v && lang !== 'ua') ? translitCyr(v, lang, 'village') : v;
      const hPref = lang === 'pl' ? 'dom nr ' : (lang === 'en' ? 'house #' : 'буд. №');
      if (!v && !h) return '—';
      if (!v || !h) return `${esc(vDisp || '—')}${h ? `, ${hPref}${esc(h)}` : ''}`;
      const hintHtml = renderHouse1850Hint(v, h, year);
      return `${esc(vDisp)}, <a href="#/${houseHash(v, h)}" class="${cls || 'underline decoration-borderwarm hover:decoration-burgundy text-ink hover:text-burgundy font-medium transition-colors'}" title="${esc(vDisp)}, ${hPref}${esc(h)}">${hPref}${esc(h)}</a>${hintHtml}`;
    }
