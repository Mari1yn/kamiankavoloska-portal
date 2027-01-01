// Extracted from index.html (Wave 2 modularization, v25.79.0)
// GEDCOM parser, Latin-to-Ukrainian transliterator, Smart Matcher helpers, and enriched GEDCOM builder.

    // ==================== v21.0: GEDCOM SMART MATCHER & TWO-WAY SYNC ====================
    const GED_GIVEN_MAP = {
      jan: 'Іван', john: 'Іван', iwan: 'Іван', ivan: 'Іван', joannes: 'Іван',
      anna: 'Ганна', hanna: 'Ганна', anne: 'Ганна',
      maria: 'Марія', mary: 'Марія', mariya: 'Марія', maryja: 'Марія',
      katarzyna: 'Катерина', catherine: 'Катерина', kateryna: 'Катерина', katharina: 'Катерина',
      michal: 'Михайло', michael: 'Михайло', mykhailo: 'Михайло', mychajlo: 'Михайло',
      wasyl: 'Василь', basil: 'Василь', vasyl: 'Василь', bazyli: 'Василь',
      piotr: 'Петро', peter: 'Петро', petro: 'Петро', petrus: 'Петро',
      pawel: 'Павло', paul: 'Павло', pavlo: 'Павло', paulus: 'Павло',
      jozef: 'Йосиф', joseph: 'Йосиф', yosyf: 'Йосиф', osyp: 'Осип',
      andrzej: 'Андрій', andrew: 'Андрій', andrii: 'Андрій', andrij: 'Андрій',
      mikolaj: 'Микола', nicholas: 'Микола', mykola: 'Микола', nicolaus: 'Микола',
      grzegorz: 'Григорій', gregory: 'Григорій', hryhorii: 'Григорій', hryhorij: 'Григорій',
      stefan: 'Стефан', stephen: 'Стефан', stepan: 'Степан', szczepan: 'Стефан',
      dymitr: 'Дмитро', dmytro: 'Дмитро', demetrius: 'Дмитро',
      teodor: 'Федір', fedor: 'Федір', fedir: 'Федір', theodore: 'Федір',
      tomasz: 'Тома', thomas: 'Тома', toma: 'Тома',
      antoni: 'Антон', anthony: 'Антон', anton: 'Антон',
      aleksander: 'Олександр', alexander: 'Олександр', oleksandr: 'Олександр',
      wlodzimierz: 'Володимир', volodymyr: 'Володимир', vladimir: 'Володимир',
      anastazja: 'Анастасія', anastasia: 'Анастасія', anastasiya: 'Анастасія',
      paraskewia: 'Параскева', paraskeva: 'Параскева', praskovia: 'Параскева',
      eudokia: 'Євдокія', yevdokiya: 'Євдокія', awdotia: 'Євдокія',
      tekla: 'Текля', thecla: 'Текля',
      zofia: 'Софія', sophia: 'Софія', sofia: 'Софія',
      helena: 'Олена', helen: 'Олена', olena: 'Олена',
      julia: 'Юлія', yulia: 'Юлія', julianna: 'Юліанна',
      ksenia: 'Ксенія', pelagia: 'Пелагія', tatiana: 'Тетяна', tetyana: 'Тетяна',
      magdalena: 'Магдалина', rozalia: 'Розалія', agnieszka: 'Агнеса', ewa: 'Єва',
      jakub: 'Яків', jacob: 'Яків', yakiv: 'Яків',
      stanislaw: 'Станіслав', kazimierz: 'Казимир', franciszek: 'Франц',
      szymon: 'Семен', semen: 'Семен', simon: 'Семен',
      lukasz: 'Лука', luka: 'Лука', mateusz: 'Матвій', matwij: 'Матвій',
      ilko: 'Ілько', ilia: 'Ілля', elias: 'Ілля', prokop: 'Прокіп', daniel: 'Данило', danylo: 'Данило'
    };

    function gedLatinToUkr(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (/[А-Яа-яІіЇїЄєҐґ]/.test(s)) return s;
      const clean = s.toLowerCase()
        .replace(/ł/g, 'l').replace(/ó/g, 'o').replace(/ą/g, 'a').replace(/ę/g, 'e')
        .replace(/ś/g, 's').replace(/ć/g, 'c').replace(/ń/g, 'n').replace(/ź/g, 'z').replace(/ż/g, 'zh')
        .normalize('NFD').replace(/[̀-ͯ]/g, '');
      const firstTok = clean.split(/[\s-]+/)[0];
      if (GED_GIVEN_MAP[firstTok]) return GED_GIVEN_MAP[firstTok];
      let out = clean
        .replace(/szcz/g, 'щ').replace(/shch/g, 'щ')
        .replace(/cz/g, 'ч').replace(/ch/g, 'х').replace(/sz/g, 'ш').replace(/sh/g, 'ш')
        .replace(/rz/g, 'ж').replace(/zh/g, 'ж').replace(/dz/g, 'дз').replace(/kh/g, 'х')
        .replace(/ts/g, 'ц').replace(/ya/g, 'я').replace(/ja/g, 'я').replace(/yu/g, 'ю').replace(/ju/g, 'ю').replace(/ye/g, 'є').replace(/je/g, 'є')
        .replace(/a/g, 'а').replace(/b/g, 'б').replace(/c/g, 'ц').replace(/d/g, 'д')
        .replace(/e/g, 'е').replace(/f/g, 'ф').replace(/g/g, 'г').replace(/h/g, 'г')
        .replace(/i/g, 'і').replace(/j/g, 'й').replace(/k/g, 'к').replace(/l/g, 'л')
        .replace(/m/g, 'м').replace(/n/g, 'н').replace(/o/g, 'о').replace(/p/g, 'п')
        .replace(/q/g, 'к').replace(/r/g, 'р').replace(/s/g, 'с').replace(/t/g, 'т')
        .replace(/u/g, 'у').replace(/v/g, 'в').replace(/w/g, 'в').replace(/x/g, 'кс')
        .replace(/y/g, 'и').replace(/z/g, 'з');
      return out.charAt(0).toUpperCase() + out.slice(1);
    }

    const GED_MONTHS_MAP = {
      jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
      sty: 1, lut: 2, kwi: 4, maj: 5, cze: 6, lip: 7, sie: 8, wrz: 9, paz: 10, 'paź': 10, lis: 11, gru: 12,
      'січ': 1, 'лют': 2, 'бер': 3, 'кві': 4, 'тра': 5, 'чер': 6, 'лип': 7, 'сер': 8, 'вер': 9, 'жов': 10, 'лис': 11, 'гру': 12,
      'янв': 1, 'фев': 2, 'мар': 3, 'апр': 4, 'май': 5, 'мая': 5, 'июн': 6, 'июл': 7, 'авг': 8, 'сен': 9, 'окт': 10, 'ноя': 11, 'дек': 12
    };

    const GED_PARISH_VILLAGES = [
      ["Кам'янка Волоська", /кам['’ʼ]?[яі]нк[аи][\s\-]+волоськ|kamiank[\w\s\-]+wolosk/i],
      ['Липник', /липник|lipnik|lypnyk/i],
      ['Помлинів', /помлин[іо]в|pomlyn/i],
      ['Старе Село', /старе\s+село|stare\s+sio[lł]o/i],
      ['Мощана', /мощан|moszczan|moshchan/i],
      ['Березина', /березин|berezyn|brzezina/i],
      ['Буди', /\bбуди\b|\bбудах\b|\bbudy\b/i],
      ['Бишків', /бишк[іо]в|byszk|byshk/i],
      ['Криве', /\bкрив[ео]\b|\bkrzyw/i],
      ['Крушина', /крушин|kruszyn|krushyn/i],
      ['Боброїди', /бобро[їі]д|bobroid/i],
      ['Пільце', /пільц|пильц|pilce/i],
      ['Голе', /\bгол[ео]\b|\bhole\b/i],
      ['Пирятин', /пирятин|pyriatyn|piratyn/i],
      ['Милява', /миляв|mylaw|miliaw/i],
      ['Лавриків', /лаврик|lawryk|ławryk/i],
      ['Рава-Руська', /рава[\s\-]+руськ|rawa[\s\-]+ruska/i]
    ];

    function gedText(ua, en, pl) {
      return state.lang === 'en' ? en : (state.lang === 'pl' ? pl : ua);
    }

    function gedTr(val, prefer) {
      if (!val) return '';
      return (state.lang && state.lang !== 'ua') ? translitCyr(String(val), state.lang, prefer) : String(val);
    }

    function decodeGedcomBytes(buf) {
      let bytes = new Uint8Array(buf);
      // v25.68.0: support UTF-16 LE/BE BOM (Ancestry/Windows) and Windows-1251/ANSI (Drevo Zhizni)
      if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
        return new TextDecoder('utf-16le', { fatal: false }).decode(bytes.subarray(2)).replace(/\r?\n\s*\d+\s+CONC\s+/g, '');
      }
      if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
        return new TextDecoder('utf-16be', { fatal: false }).decode(bytes.subarray(2)).replace(/\r?\n\s*\d+\s+CONC\s+/g, '');
      }
      if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
        bytes = bytes.subarray(3);
      }
      // Reassemble mid-UTF8 CONC splits at byte level (MyHeritage FTB bug)
      const out = [];
      for (let i = 0; i < bytes.length; ) {
        if (bytes[i] === 0x0A || (bytes[i] === 0x0D && bytes[i + 1] === 0x0A)) {
          let j = bytes[i] === 0x0D ? i + 2 : i + 1;
          while (j < bytes.length && bytes[j] === 0x20) j++;
          const dStart = j;
          while (j < bytes.length && bytes[j] >= 0x30 && bytes[j] <= 0x39) j++;
          if (j > dStart && bytes[j] === 0x20 &&
              bytes[j + 1] === 0x43 && bytes[j + 2] === 0x4F && bytes[j + 3] === 0x4E && bytes[j + 4] === 0x43 && bytes[j + 5] === 0x20) {
            i = j + 6;
            continue;
          }
        }
        out.push(bytes[i++]);
      }
      const u8 = new Uint8Array(out);
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(u8);
      } catch (_) {
        try {
          return new TextDecoder('windows-1251', { fatal: false }).decode(u8);
        } catch (__) {
          return new TextDecoder('utf-8', { fatal: false }).decode(u8);
        }
      }
    }

    function parseGedcomDate(dateStr) {
      const raw = String(dateStr || '').trim();
      if (!raw) return { year: 0, month: 0, day: 0, approx: false };
      const low = raw.toLowerCase();
      const approx = /\b(abt|bef|aft|est|cal|bet|from|to)\b|приблиз|приблизитель|примерн|близьк|між|между|після|до\s+\d/i.test(low);
      const ym = low.match(/(?:^|\D)(1[6-9]\d{2}|20[0-2]\d)(?:\D|$)/);
      if (!ym) return { year: 0, month: 0, day: 0, approx };
      const year = Number(ym[1]);
      let month = 0, day = 0;
      const dm = low.match(new RegExp(`(?:^|\\D)(\\d{1,2})\\s+([a-zа-яіїєґąćęłńóśźż]+)\\.?\\s+${year}`));
      if (dm) {
        const d = Number(dm[1]);
        const m = GED_MONTHS_MAP[dm[2].slice(0, 3)] || 0;
        if (d >= 1 && d <= 31 && m) { day = d; month = m; }
      } else {
        const dm2 = low.match(new RegExp(`(?:^|\\D)(\\d{1,2})\\.(\\d{1,2})\\.${year}`));
        if (dm2) {
          const d = Number(dm2[1]), m = Number(dm2[2]);
          if (d >= 1 && d <= 31 && m >= 1 && m <= 12) { day = d; month = m; }
        }
      }
      return { year, month, day, approx };
    }

    function parseGedcomYear(dateStr) {
      return parseGedcomDate(dateStr).year;
    }

    function stripGedParens(s) {
      let out = String(s || ''), prev = '';
      while (out !== prev) { prev = out; out = out.replace(/\([^()]*\)/g, ' '); }
      return out.replace(/\s+/g, ' ').trim();
    }

    function cleanGedHomoglyphs(s) {
      const str = String(s || '');
      return /[А-Яа-яІіЇїЄєҐґ]/.test(str) ? str.replace(/i/g, 'і').replace(/I/g, 'І') : str;
    }

    function extractGedVillageHouse(plac) {
      const raw = String(plac || '').trim();
      if (!raw) return { village: '', house: '', isKamianka: false };
      const noZip = raw.replace(/\b\d{5}\b/g, ' ');
      let village = '';
      for (const [canon, re] of GED_PARISH_VILLAGES) {
        if (re.test(noZip)) { village = canon; break; }
      }
      let house = '';
      const hm = noZip.match(/(?:буд\.?|дом|№|#)\s*(\d{1,4}[а-яa-z]?)/i)
        || noZip.match(/,\s*(\d{1,3}[а-яa-z]?)(?=\s*$|,)/)
        || noZip.match(/(?:[^\d\s])\s+(\d{1,3}[а-яa-z]?)(?=\s*$|\s*[,(])/);
      if (hm) house = hm[1];
      const isKamianka = Boolean(village);
      if (!village) {
        const parts = noZip.split(',').map(x => x.trim()).filter(Boolean);
        const nonCountry = parts.find(p => !/^(україна|ukraine|ukraina|львівська|волинська|вінницька|жовківський)/i.test(p));
        village = gedLatinToUkr(stripGedParens((nonCountry || parts[0] || '').replace(/^(с\.|м\.|смт\.?)\s*/i, '')));
      }
      return { village, house, isKamianka };
    }

    function parseGedcomText(text) {
      const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
      const indis = new Map();
      const fams = new Map();
      let curType = '', curObj = null, curSub = '';
      for (const line of lines) {
        const m = line.match(/^\s*(\d+)\s+(?:(@[^@]+@)\s+)?([A-Z0-9_]+)(?:\s+(.*))?$/);
        if (!m) continue;
        const lvl = Number(m[1]);
        const xref = m[2] || '';
        const tag = m[3];
        const val = (m[4] || '').trim();
        if (lvl === 0) {
          curSub = '';
          if (tag === 'INDI' && xref) {
            curType = 'INDI';
            curObj = { gedId: xref, nameRaw: '', givnTag: '', surnTag: '', marnmTag: '', surnameRaw: '', sex: '', birthDate: '', birthPlace: '', deathDate: '', deathPlace: '', hasDeath: false, famc: '', famcPedi: '', fams: [], note: '' };
            indis.set(xref, curObj);
          } else if (tag === 'FAM' && xref) {
            curType = 'FAM';
            curObj = { id: xref, famId: xref, husb: '', wife: '', chil: [], hasMarr: false, marrDate: '', marrPlace: '', hasDiv: false, divDate: '', divPlace: '', famStatus: '' };
            fams.set(xref, curObj);
          } else {
            curType = ''; curObj = null;
          }
          continue;
        }
        if (!curObj) continue;
        if (curType === 'INDI') {
          if (lvl === 1) {
            curSub = tag;
            if (tag === 'NAME' && !curObj.nameRaw) {
              const sm = val.match(/\/([^/]*)\//);
              curObj.surnameRaw = sm ? sm[1].trim() : '';
              curObj.nameRaw = val.replace(/\/[^/]*\//g, '').trim();
            } else if (tag === 'SEX') curObj.sex = val;
            else if (tag === 'DEAT') curObj.hasDeath = true;
            else if (tag === 'FAMC' && !curObj.famc) curObj.famc = val;
            else if (tag === 'FAMS') curObj.fams.push(val);
            else if (tag === 'NOTE') curObj.note = (curObj.note ? curObj.note + ' ' : '') + val;
          } else if (lvl === 2) {
            if (curSub === 'NAME') {
              if (tag === 'GIVN' && !curObj.givnTag) curObj.givnTag = val;
              if (tag === 'SURN' && !curObj.surnTag) curObj.surnTag = val;
              if (tag === '_MARNM' && !curObj.marnmTag) curObj.marnmTag = val;
            }
            if (curSub === 'BIRT' && tag === 'DATE' && !curObj.birthDate) curObj.birthDate = val;
            if (curSub === 'BIRT' && tag === 'PLAC' && !curObj.birthPlace) curObj.birthPlace = val;
            if (curSub === 'DEAT' && tag === 'DATE' && !curObj.deathDate) curObj.deathDate = val;
            if (curSub === 'DEAT' && tag === 'PLAC' && !curObj.deathPlace) curObj.deathPlace = val;
            if (curSub === 'NOTE' && (tag === 'CONT' || tag === 'CONC')) curObj.note += (tag === 'CONT' ? ' ' : '') + val;
            if (curSub === 'FAMC' && tag === 'PEDI') curObj.famcPedi = val.toLowerCase();
          }
        } else if (curType === 'FAM') {
          if (lvl === 1) {
            curSub = tag;
            if (tag === 'HUSB') curObj.husb = val;
            else if (tag === 'WIFE') curObj.wife = val;
            else if (tag === 'CHIL') curObj.chil.push(val);
            else if (tag === 'MARR') curObj.hasMarr = true;
            else if (tag === 'DIV' || tag === 'DIVF') curObj.hasDiv = true;
            else if (tag === '_STAT' || tag === 'STAT' || tag === '_MSTAT') curObj.famStatus = (curObj.famStatus ? curObj.famStatus + ' ' : '') + val;
          } else if (lvl === 2 && curSub === 'MARR') {
            if (tag === 'DATE' && !curObj.marrDate) curObj.marrDate = val;
            if (tag === 'PLAC' && !curObj.marrPlace) curObj.marrPlace = val;
          } else if (lvl === 2 && (curSub === 'DIV' || curSub === 'DIVF')) {
            if (tag === 'DATE' && !curObj.divDate) curObj.divDate = val;
            if (tag === 'PLAC' && !curObj.divPlace) curObj.divPlace = val;
          }
        }
      }

      // Pre-parse dates for family-graph living detection & birth-year estimation
      for (const ind of indis.values()) {
        ind._b = parseGedcomDate(ind.birthDate);
        ind._d = parseGedcomDate(ind.deathDate);
      }
      for (const fm of fams.values()) {
        fm._m = parseGedcomDate(fm.marrDate);
      }

      const historical = [];
      let skippedLiving = 0;
      let kamiankaCount = 0;
      let emptyPlaceCount = 0;
      const knownKeys = new Set();
      const normKey = s => cleanGedHomoglyphs(stripGedParens(s)).trim().toLowerCase().replace(/[’'`"ʼ?]/g, '').replace(/ї/g, 'і').replace(/є/g, 'е');

      const extractCleanSurnames = (rawStr) => {
        const cleaned = cleanGedHomoglyphs(stripGedParens(rawStr)).replace(/[?]/g, '').trim();
        if (!cleaned) return [];
        const parts = cleaned.split('/').map(x => gedLatinToUkr(x.trim())).filter(x => x.length >= 2);
        return [...new Set(parts)];
      };
      const extractCleanGiven = (ind) => {
        const raw = cleanGedHomoglyphs(stripGedParens(ind.givnTag || ind.nameRaw)).replace(/[?]/g, '').trim();
        const tok = (raw.split(/[\s/]+/)[0] || '').trim();
        return gedLatinToUkr(tok);
      };

      for (const ind of indis.values()) {
        const bYear = ind._b.year;
        const dYear = ind._d.year;

        const parentYears = [], childYears = [], marrYears = [], spouseYears = [];
        let fatherName = '', fatherFull = '', motherName = '', motherMaiden = '', motherFull = '';
        const siblingsArr = [];
        if (ind.famc && fams.has(ind.famc)) {
          const fm = fams.get(ind.famc);
          if (fm.husb && indis.has(fm.husb)) {
            const fa = indis.get(fm.husb);
            fatherName = extractCleanGiven(fa);
            const faS = extractCleanSurnames(fa.surnTag || fa.surnameRaw)[0] || '';
            fatherFull = [fatherName, faS].filter(Boolean).join(' ').trim();
            if (fa._b.year) parentYears.push(fa._b.year);
          }
          if (fm.wife && indis.has(fm.wife)) {
            const mo = indis.get(fm.wife);
            motherName = extractCleanGiven(mo);
            const mm = extractCleanSurnames(mo.surnTag || mo.surnameRaw);
            motherMaiden = mm[0] || '';
            motherFull = motherName ? `${motherName}${motherMaiden ? ' (' + motherMaiden + ')' : ''}` : '';
            if (mo._b.year) parentYears.push(mo._b.year);
          }
          for (const sid of (fm.chil || [])) {
            if (sid === ind.gedId || !indis.has(sid)) continue;
            const sb = indis.get(sid);
            const sbG = extractCleanGiven(sb);
            if (sbG) siblingsArr.push({ y: sb._b.year || 9999, txt: `${sbG}${sb._b.year ? ' (' + sb._b.year + ')' : ''}` });
          }
        }
        siblingsArr.sort((a, b) => a.y - b.y);
        const siblings = siblingsArr.slice(0, 6).map(x => x.txt);

        let spouseName = '', spouseGedId = '', marriageDate = '', marriagePlace = '', firstMarrYear = 0;
        const spousesList = [];
        const marriagesList = [];
        const childrenArr = [];
        for (const fid of ind.fams) {
          const fm = fams.get(fid);
          if (!fm) continue;
          if (fm._m.year) {
            marrYears.push(fm._m.year);
            if (!firstMarrYear) firstMarrYear = fm._m.year;
          }
          const spId = fm.husb === ind.gedId ? fm.wife : fm.husb;
          if (spId && indis.has(spId)) {
            const sp = indis.get(spId);
            if (sp._b.year) spouseYears.push(sp._b.year);
            const spG = extractCleanGiven(sp);
            const spS = extractCleanSurnames(sp.surnTag || sp.surnameRaw || sp.marnmTag)[0] || '';
            const spFull = `${spG} ${spS}`.trim();
            if (spFull) {
              if (!spouseName) { spouseName = spFull; spouseGedId = spId; }
              const spEntry = fm._m.year ? `${spFull} (шлюб ${fm._m.year})` : spFull;
              if (!spousesList.includes(spEntry)) spousesList.push(spEntry);
            }
          }
          if (!marriageDate && fm.marrDate) marriageDate = fm.marrDate;
          if (!marriagePlace && fm.marrPlace) marriagePlace = fm.marrPlace;
          const _spObj = (spId && indis.has(spId)) ? indis.get(spId) : null;
          const _spFullM = _spObj ? `${extractCleanGiven(_spObj)} ${extractCleanSurnames(_spObj.surnTag || _spObj.surnameRaw || _spObj.marnmTag)[0] || ''}`.trim() : '';
          if (fm.marrDate || fm.marrPlace || _spFullM) {
            marriagesList.push({ date: fm.marrDate || '', place: fm.marrPlace || '', year: fm._m.year || 0, spouseName: _spFullM, spouseGedId: spId || '' });
          }
          for (const cid of (fm.chil || [])) {
            if (!indis.has(cid)) continue;
            const ch = indis.get(cid);
            if (ch._b.year) childYears.push(ch._b.year);
            const chG = extractCleanGiven(ch);
            if (chG) childrenArr.push({ y: ch._b.year || 9999, txt: `${chG}${ch._b.year ? ' (' + ch._b.year + ')' : ''}` });
          }
        }
        childrenArr.sort((a, b) => a.y - b.y);
        const children = childrenArr.slice(0, 6).map(x => x.txt);

        // Strict living-person filter (direct + family-graph inference)
        const isLiving = !ind.hasDeath && !dYear && (
          bYear >= 1939 ||
          (!bYear && (
            parentYears.some(y => y >= 1915) ||
            childYears.some(y => y >= 1965) ||
            marrYears.some(y => y >= 1960)
          ))
        );
        if (isLiving) { skippedLiving++; continue; }

        const primarySurns = extractCleanSurnames(ind.surnTag || ind.surnameRaw);
        const marriedSurns = extractCleanSurnames(ind.marnmTag);
        const baseSurns = primarySurns.length ? primarySurns : marriedSurns;
        const namUkr = extractCleanGiven(ind);
        if (!baseSurns.length || !namUkr) continue;

        const surUkr = baseSurns[0];
        const surnameVariants = [...baseSurns];
        for (const sv of baseSurns) {
          if (/ь/i.test(sv)) surnameVariants.push(sv.replace(/ь/gi, ''));
          if (/и/i.test(sv)) surnameVariants.push(sv.replace(/и/i, 'і'));
        }

        const place = ind.birthPlace || ind.deathPlace || marriagePlace || '';
        const vh = extractGedVillageHouse(place);
        if (vh.isKamianka) kamiankaCount++;
        else if (!place) emptyPlaceCount++;

        let estBirthYear = 0;
        if (!bYear) {
          if (childYears.length) estBirthYear = Math.min(...childYears) - 25;
          else if (marrYears.length) estBirthYear = Math.min(...marrYears) - 22;
          else if (parentYears.length) estBirthYear = Math.max(...parentYears) + 25;
          else if (spouseYears.length) estBirthYear = spouseYears[0];
        }

        knownKeys.add(`${normKey(surUkr)}|${normKey(namUkr)}|${bYear || ''}`);

        historical.push({
          gedId: ind.gedId,
          nameRaw: ind.givnTag || ind.nameRaw,
          surnameRaw: ind.surnTag || ind.surnameRaw || ind.marnmTag,
          name: namUkr,
          surname: surUkr,
          surnameVariants: [...new Set(surnameVariants)].slice(0, 4),
          birthDate: ind.birthDate,
          birthYear: bYear,
          birthMonth: ind._b.month,
          birthDay: ind._b.day,
          estBirthYear,
          deathDate: ind.deathDate,
          deathYear: dYear,
          deathPlace: ind.deathPlace,
          marriageYear: firstMarrYear,
          place,
          village: vh.village,
          house: vh.house,
          isKamianka: vh.isKamianka,
          birthPlace: ind.birthPlace || '',
          fatherName,
          fatherFull,
          motherName,
          motherMaiden,
          motherFull,
          spouseName,
          spouseGedId,
          marriages: marriagesList,
          spouses: spousesList.slice(0, 3),
          children,
          siblings,
          marriageDate,
          marriagePlace,
          sex: ind.sex || '',
          note: String(ind.note || '').trim().slice(0, 300)
        });
      }
      const pediByGedId = {};
      for (const ind of indis.values()) { if (ind.famcPedi) pediByGedId[ind.gedId] = ind.famcPedi; }
      return {
        totalIndis: indis.size,
        skippedLiving,
        kamiankaCount,
        emptyPlaceCount,
        otherRegionCount: Math.max(0, historical.length - kamiankaCount - emptyPlaceCount),
        historical,
        families: [...fams.values()],
        pediByGedId,
        knownKeys: [...knownKeys]
      };
    }

    function extractGedcomRelations(families, matches, pediByGedId = {}) {
      const byGedId = new Map();
      for (const m of (matches || [])) {
        if (!m.gedId || !m.entry_id) continue;
        const prev = byGedId.get(m.gedId);
        if (!prev || m.score > prev.score) byGedId.set(m.gedId, m);
      }
      const seen = new Set();
      const out = [];
      const hPref = gedText('буд. №', 'house #', 'dom nr ');
      const normN = s => cleanGedHomoglyphs(stripGedParens(s)).trim().toLowerCase().replace(/[’'`"ʼ?]/g, '').replace(/ї/g, 'і').replace(/є/g, 'е').split(/[\s,/(]+/)[0] || '';
      const givenClose = (a, b) => {
        const na = normN(a), nb = normN(b);
        if (!na || !nb) return true;
        const ca = (GED_GIVEN_MAP[na] || na).toLowerCase(), cb = (GED_GIVEN_MAP[nb] || nb).toLowerCase();
        if (ca === cb) return true;
        return ca.length >= 4 && cb.length >= 4 && (ca.startsWith(cb.slice(0, 4)) || cb.startsWith(ca.slice(0, 4)));
      };
      const addRel = (fromM, toM, relType, relStatus, eventYear, note) => {
        if (!fromM || !toM || (fromM.entry_type === toM.entry_type && fromM.entry_id === toM.entry_id)) return;
        // Підтримуємо лише картки birth/person (щоб сервер нічого не відкидав мовчки)
        if (!['birth', 'person'].includes(fromM.entry_type || 'birth') || !['birth', 'person'].includes(toM.entry_type || 'birth')) return;
        let f = fromM, t = toM;
        if ((relType === 'spouse_of' || relType === 'partner_of') && String(f.entry_id) > String(t.entry_id)) {
          [f, t] = [t, f];
        }
        const key = `${f.entry_type}:${f.entry_id}|${t.entry_type}:${t.entry_id}|${relType}`;
        if (seen.has(key)) return;
        seen.add(key);
        const warnings = [];
        if ((relType === 'father_of' || relType === 'mother_of') && Number(f.year) > 1600 && Number(t.year) > 1600) {
          const diff = Number(t.year) - Number(f.year);
          if (diff < 14) warnings.push(gedText(`Замала різниця у віці (${diff} р.)`, `Age gap too small (${diff} yrs)`, `Zbyt mała różnica wieku (${diff} l.)`));
          if (relType === 'mother_of' && diff > 55) warnings.push(gedText(`Велика різниця у віці (${diff} р.)`, `Large age gap (${diff} yrs)`, `Duża różnica wieku (${diff} l.)`));
          if (relType === 'father_of' && diff > 72) warnings.push(gedText(`Велика різниця у віці (${diff} р.)`, `Large age gap (${diff} yrs)`, `Duża różnica wieku (${diff} l.)`));
        }
        // Перевірка конфлікту імені батька/матері з метрикою дитини
        const parentFirst = String(f.person_label || '').replace(String(f.surname || ''), '').trim();
        if (relType === 'father_of' && t.father_name && parentFirst && !givenClose(t.father_name, parentFirst)) {
          warnings.push(gedText(`У метриці дитини інший батько: ${t.father_name}`, `Child's metric lists different father: ${t.father_name}`, `W metryce dziecka inny ojciec: ${t.father_name}`));
        }
        if (relType === 'mother_of' && t.mother_name && parentFirst && !givenClose(t.mother_name, parentFirst)) {
          warnings.push(gedText(`У метриці дитини інша мати: ${t.mother_name}`, `Child's metric lists different mother: ${t.mother_name}`, `W metryce dziecka inna matka: ${t.mother_name}`));
        }
        out.push({
          key,
          from_entry_type: f.entry_type || 'birth',
          from_entry_id: f.entry_id,
          from_label: f.person_label,
          from_meta: [f.date || f.year, gedTr(f.village, 'village'), f.house ? hPref + f.house : ''].filter(Boolean).join(' · '),
          from_hash: f.hash,
          to_entry_type: t.entry_type || 'birth',
          to_entry_id: t.entry_id,
          to_label: t.person_label,
          to_meta: [t.date || t.year, gedTr(t.village, 'village'), t.house ? hPref + t.house : ''].filter(Boolean).join(' · '),
          to_hash: t.hash,
          relation_type: relType,
          relation_status: relStatus,
          event_year: eventYear || '',
          note: note || '',
          warnings
        });
      };

      for (const fm of (families || [])) {
        const hM = fm.husb ? byGedId.get(fm.husb) : null;
        const wM = fm.wife ? byGedId.get(fm.wife) : null;
        const stRaw = String(fm.famStatus || '').toLowerCase();
        const isDivorced = Boolean(fm.hasDiv || fm.divDate || /divorc|розлу|rozw|separat/i.test(stRaw));
        const isUnmarried = Boolean(/not\s*married|unmarried|partner|неодруж|позашлюб|цивільн|bez\s*ślub|single/i.test(stRaw));
        const mYear = parseGedcomYear(fm.marrDate);
        const dYear = parseGedcomYear(fm.divDate);
        const divTxt = dYear ? `${gedText('розл.', 'div.', 'rozw.')} ${dYear}` : (isDivorced ? gedText('розлучені', 'divorced', 'rozwiedzeni') : '');
        const coupleYears = [mYear ? String(mYear) : '', divTxt].filter(Boolean).join(' · ');

        if (hM && wM) {
          if (isUnmarried) addRel(hM, wM, 'partner_of', 'unmarried_partners', coupleYears, '');
          else if (isDivorced) addRel(hM, wM, 'spouse_of', 'divorced', coupleYears, '');
          else addRel(hM, wM, 'spouse_of', 'married', coupleYears, '');
        }
        for (const cId of (fm.chil || [])) {
          const cM = byGedId.get(cId);
          if (!cM) continue;
          const pedi = String(pediByGedId[cId] || '');
          const childStatus = /adopt/i.test(pedi) ? 'adoptive' : (isUnmarried ? 'out_of_wedlock' : 'biological');
          if (hM) addRel(hM, cM, 'father_of', childStatus, '', '');
          if (wM) addRel(wM, cM, 'mother_of', childStatus, '', '');
        }
      }
      return out;
    }

    function gedMatchKey(m) {
      if ((m.entry_type === 'marriage' || m.entry_type === 'marriage_permit' || m.entry_type === 'civil_marriage') && m.entry_role) return `${m.entry_type}:${m.entry_id}:${m.entry_role}`;
      return `${m.entry_type || 'birth'}:${m.entry_id}`;
    }

    function gedBmKey(m) {
      return `${m.entry_type || 'birth'}:${m.entry_id}`;
    }

    function getGedExistingBookmarkMap() {
      const map = new Map();
      (state.cabinet?.bookmarks || []).forEach(b => {
        if (!b || !b.entry_id) return;
        map.set(`${b.entry_type || 'birth'}:${b.entry_id}`, b.tree_status || 'in_tree');
      });
      return map;
    }

    function loadGedLastSummary() {
      try {
        const raw = localStorage.getItem('kv_gedcom_last_summary');
        return raw ? JSON.parse(raw) : null;
      } catch (_) { return null; }
    }

    function saveGedLastSummary(g) {
      try {
        const unmatchedParish = (g.unmatched || []).filter(u => u.bucket === 'parish').length;
        localStorage.setItem('kv_gedcom_last_summary', JSON.stringify({
          fileName: g.fileName || '',
          at: new Date().toISOString(),
          totalIndis: g.totalIndis || 0,
          skippedLiving: g.skippedLiving || 0,
          highCount: (g.matches || []).filter(m => m.confidence === 'high').length,
          medCount: (g.matches || []).filter(m => m.confidence !== 'high').length,
          discCount: (g.discoveries || []).length,
          unmatchedParish
        }));
      } catch (_) {}
    }

    function classifyUnmatchedGedcom(historical, matches) {
      const matchedGedIds = new Set((matches || []).map(m => m.gedId).filter(Boolean));
      const out = [];
      for (const p of (historical || [])) {
        if (!p || !p.gedId || matchedGedIds.has(p.gedId)) continue;
        const y = Number(p.birthYear || p.estBirthYear || 0) || 0;
        let bucket = 'other_region';
        if (y > 0 && (y < 1784 || y > 1938)) {
          bucket = 'out_of_range';
        } else if (p.isKamianka) {
          bucket = 'parish';
        } else if (!String(p.place || '').trim()) {
          bucket = 'no_place';
        } else {
          bucket = 'other_region';
        }
        out.push({
          gedId: p.gedId,
          label: `${p.surnameRaw || p.surname || ''} ${p.nameRaw || p.name || ''}`.trim() || p.gedId,
          surname: p.surname || '',
          name: p.name || '',
          birthDate: p.birthDate || (p.birthYear ? String(p.birthYear) : (p.estBirthYear ? `~${p.estBirthYear}` : '')),
          deathDate: p.deathDate || (p.deathYear ? String(p.deathYear) : ''),
          year: y,
          place: p.place || p.village || '',
          village: p.village || '',
          house: p.house || '',
          fatherName: p.fatherName || '',
          motherName: p.motherName || '',
          motherMaiden: p.motherMaiden || '',
          bucket
        });
      }
      const order = { parish: 0, no_place: 1, out_of_range: 2, other_region: 3 };
      out.sort((a, b) => (order[a.bucket] - order[b.bucket]) || (a.year - b.year) || a.label.localeCompare(b.label, 'uk'));
      return out;
    }

    function formatGedcomDateFromPortal(dateStr, yearVal) {
      const months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
      const s = String(dateStr || '').trim();
      const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
      if (m) {
        const d = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const y = parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${d} ${months[mo - 1]} ${y}`;
      }
      const yMatch = s.match(/(\d{4})/);
      if (yMatch) return yMatch[1];
      return yearVal ? String(yearVal) : '';
    }

    function wrapGedcomLines(level, tag, text) {
      const clean = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
      if (!clean) return [];
      const out = [];
      const paragraphs = clean.split('\n');
      const maxChars = 110;
      const maxUtf8Bytes = 210; // GEDCOM 5.5.1 max 255 UTF-8 bytes per line including level+tag
      const charUtf8Len = (cp) => (cp <= 0x7F ? 1 : cp <= 0x7FF ? 2 : cp <= 0xFFFF ? 3 : 4);
      paragraphs.forEach((para, pIdx) => {
        let curTag = pIdx === 0 ? tag : 'CONT';
        let curLvl = pIdx === 0 ? level : level + 1;
        if (!para.length) {
          out.push(`${curLvl} ${curTag}`);
          return;
        }
        let pos = 0;
        while (pos < para.length) {
          let end = pos, bytes = 0, chars = 0;
          while (end < para.length && chars < maxChars) {
            const cp = para.codePointAt(end);
            const step = cp > 0xFFFF ? 2 : 1;
            const b = charUtf8Len(cp);
            if (bytes + b > maxUtf8Bytes && end > pos) break;
            bytes += b;
            end += step;
            chars++;
          }
          if (end === pos) end = Math.min(para.length, pos + 1);
          const slice = para.slice(pos, end);
          out.push(`${curLvl} ${curTag} ${slice}`);
          pos = end;
          curLvl = level + 1;
          curTag = 'CONC';
        }
      });
      return out;
    }

    function buildEnrichedGedcom(g, opts) {
      const o = Object.assign({ addSources: true, addNotes: true, addDiscoveries: true }, opts || {});
      const rawText = String(g?.rawText || '');
      if (!rawText) return { content: '', enrichedCount: 0, addedRelativesCount: 0, linkedToFamCount: 0 };

      const origin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : 'https://kamiankavoloska.org';
      const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);

      // Split into top-level records (starting with '0 ')
      const records = [];
      let cur = null;
      for (const line of lines) {
        if (/^0\s+/.test(line)) {
          if (cur) records.push(cur);
          cur = { header: line, lines: [line], id: '', tag: '' };
          const mId = line.match(/^0\s+(@[^@]+@)\s+(\S+)/);
          if (mId) { cur.id = mId[1]; cur.tag = mId[2]; }
          else {
            const mTag = line.match(/^0\s+(\S+)/);
            if (mTag) cur.tag = mTag[1];
          }
        } else if (cur) {
          cur.lines.push(line);
        }
      }
      if (cur) records.push(cur);

      // Map gedId -> best match (ONLY historical matched persons; living persons are never in matches!)
      const matchByGedId = new Map();
      (g.matches || []).forEach(m => {
        if (!m || !m.gedId) return;
        const prev = matchByGedId.get(m.gedId);
        if (!prev || m.score > prev.score) matchByGedId.set(m.gedId, m);
      });

      // Map matched portal entry_id -> FAM id (where that person is CHIL) so discoveries can attach as siblings
      const childGedToFamId = new Map();
      const famById = new Map();
      for (const fm of (g.families || [])) {
        const fid = fm && (fm.id || fm.famId);
        if (!fid) continue;
        famById.set(fid, fm);
        for (const cId of (fm.chil || [])) {
          if (!childGedToFamId.has(cId)) childGedToFamId.set(cId, fid);
        }
      }
      // Extract given names of all INDI records for parent mother-name verification
      const indiGivenById = new Map();
      for (const rec of records) {
        if (rec.tag !== 'INDI' || !rec.id) continue;
        let givn = '';
        for (const ln of rec.lines) {
          const mg = ln.match(/^2\s+GIVN\s+(.+)$/);
          if (mg) { givn = mg[1].trim(); break; }
          const mn = ln.match(/^1\s+NAME\s+(.+)$/);
          if (mn && !givn) givn = mn[1].replace(/\/[^/]*\//g, '').trim();
        }
        if (givn) indiGivenById.set(rec.id, givn);
      }
      const normExpGiven = (s) => {
        const fw = cleanGedHomoglyphs(stripGedParens(s || '')).trim().toLowerCase()
          .replace(/[’'`"ʼ?]/g, '').replace(/ї/g, 'і').replace(/є/g, 'е').replace(/ґ/g, 'г').split(/[\s,/(]+/)[0] || '';
        return (GED_GIVEN_MAP[fw] || fw).toLowerCase();
      };
      const expGivenCompat = (a, b) => {
        const ca = normExpGiven(a), cb = normExpGiven(b);
        if (!ca || !cb) return true;
        if (ca === cb) return true;
        return ca.length >= 4 && cb.length >= 4 && (ca.startsWith(cb.slice(0, 4)) || cb.startsWith(ca.slice(0, 4)));
      };
      const isInvalidExpGiven = (nm) => {
        const raw = String(nm || '').trim().toLowerCase();
        if (!raw || raw.includes('?') || /мертвонародж|невідом|без ім|безімен|невизнач|unnamed|stillborn|unknown|martwo/i.test(raw)) return true;
        return raw.replace(/[^a-zа-яіїєґąćęłńóśźż]/gi, '').length < 2;
      };
      const famByPortalSurnameFather = new Map();
      (g.matches || []).forEach(m => {
        if (!m || !m.gedId || !m.surname || !m.father_name) return;
        const fId = childGedToFamId.get(m.gedId);
        if (!fId) return;
        const key = `${String(m.surname).toLowerCase()}|${normExpGiven(m.father_name)}|${String(m.village || '').toLowerCase()}`;
        if (!famByPortalSurnameFather.has(key)) famByPortalSurnameFather.set(key, fId);
      });

      const famExtraChildren = new Map(); // famId -> [newIndiId]
      const newIndiRecords = [];
      let addedRelativesCount = 0;
      let linkedToFamCount = 0;
      let skippedUnattachedCount = 0;
      let skippedMotherConflictCount = 0;

      if (o.addDiscoveries) {
        const selectedDiscs = [
          ...(g.discoveries || []).filter(d => g.selectedDiscIds && g.selectedDiscIds[`${d.entry_type || 'birth'}:${d.entry_id}`]),
          ...(g.appliedDiscoveries || [])
        ];
        const usedIds = new Set(records.map(r => r.id).filter(Boolean));
        for (const d of selectedDiscs) {
          const baseId = `@I_KV_${String(d.entry_id || '').replace(/[^A-Za-z0-9_]/g, '')}@`;
          if (usedIds.has(baseId)) continue;
          const given = String(d.name || '').trim() || String(d.person_label || '').replace(d.surname || '', '').trim();
          const sur = String(d.surname || '').trim();
          if (isInvalidExpGiven(given)) continue;

          // Locate parent FAM — v25.68.0: NEVER add unattached floating relatives without a real parent FAM
          let targetFamId = d.sibling_ged_id ? (childGedToFamId.get(d.sibling_ged_id) || '') : '';
          const faMatch = String(d.relationHint || '').match(/(?:батько|father|ojciec):?\s+([^\s,)]+)/i);
          const faName = d.father_name || (faMatch ? faMatch[1] : '');
          if (!targetFamId && faName && d.surname) {
            const fk = `${String(d.surname).toLowerCase()}|${normExpGiven(faName)}|${String(d.village || '').toLowerCase()}`;
            targetFamId = famByPortalSurnameFather.get(fk) || '';
          }
          if (!targetFamId || !famById.has(targetFamId)) {
            skippedUnattachedCount++;
            continue;
          }
          // Cross-check mother name against target FAM's WIFE before attaching CHIL
          const targetFam = famById.get(targetFamId);
          const moMatch = String(d.relationHint || '').match(/(?:мати|mother|matka):?\s+([^\s,)]+)/i);
          const discMo = d.mother_name || (moMatch ? moMatch[1] : '');
          const famWifeGiven = targetFam && targetFam.wife ? (indiGivenById.get(targetFam.wife) || '') : '';
          if (discMo && famWifeGiven && !expGivenCompat(discMo, famWifeGiven)) {
            skippedMotherConflictCount++;
            continue;
          }

          usedIds.add(baseId);
          const recLines = [
            `0 ${baseId} INDI`,
            `1 NAME ${given} /${sur}/`,
            ...(given ? [`2 GIVN ${given}`] : []),
            ...(sur ? [`2 SURN ${sur}`] : [])
          ];
          const bDate = formatGedcomDateFromPortal(d.birth_date, d.year);
          const bPlac = [d.village, d.house ? `буд. ${d.house}` : '', "Кам'янка Волоська, Львівська область, Україна"].filter(Boolean).join(', ');
          if (bDate || bPlac) {
            recLines.push('1 BIRT');
            if (bDate) recLines.push(`2 DATE ${bDate}`);
            if (bPlac) recLines.push(`2 PLAC ${bPlac}`);
          }
          recLines.push(`1 FAMC ${targetFamId}`);
          if (!famExtraChildren.has(targetFamId)) famExtraChildren.set(targetFamId, []);
          famExtraChildren.get(targetFamId).push(baseId);
          linkedToFamCount++;

          if (o.addSources) {
            recLines.push('1 SOUR @S_KV_PORTAL@');
            recLines.push(`2 PAGE ${origin}/${d.hash || ''}`);
          }
          recLines.push(...wrapGedcomLines(1, 'NOTE', `Додано з порталу kamiankavoloska.org: ${d.relationHint || d.person_label}`));
          newIndiRecords.push(recLines.join('\r\n'));
          addedRelativesCount++;
        }
      }

      let enrichedCount = 0;
      const hasPortalSour = records.some(r => r.id === '@S_KV_PORTAL@');
      const outChunks = [];
      let trlrChunk = '0 TRLR';

      for (const rec of records) {
        if (rec.tag === 'TRLR') {
          trlrChunk = rec.lines.join('\r\n');
          continue;
        }
        const recLines = rec.lines.slice();
        if (rec.tag === 'INDI' && rec.id && matchByGedId.has(rec.id)) {
          const m = matchByGedId.get(rec.id);
          const alreadyHasKvSour = recLines.some(l => l.includes('@S_KV_PORTAL@'));
          let touched = false;
          if (o.addSources && !alreadyHasKvSour) {
            recLines.push('1 SOUR @S_KV_PORTAL@');
            recLines.push(`2 PAGE ${origin}/${m.hash || ''}`);
            recLines.push('2 DATA');
            const summary = `${m.person_label || ''} (${m.date || m.year || ''}) · ${m.village || ''}${m.house ? ' #' + m.house : ''} [${m.score}%]`;
            recLines.push(...wrapGedcomLines(3, 'TEXT', summary));
            touched = true;
          }
          if (o.addNotes && Array.isArray(m.enrichments) && m.enrichments.length) {
            const alreadyHasKvNote = recLines.some(l => l.includes('kamiankavoloska.org:'));
            if (!alreadyHasKvNote) {
              recLines.push(...wrapGedcomLines(1, 'NOTE', `kamiankavoloska.org: ${m.enrichments.join('; ')}`));
              touched = true;
            }
          }
          if (touched) enrichedCount++;
        } else if (rec.tag === 'FAM' && rec.id && famExtraChildren.has(rec.id)) {
          for (const newChildId of famExtraChildren.get(rec.id)) {
            recLines.push(`1 CHIL ${newChildId}`);
          }
        }
        outChunks.push(recLines.join('\r\n'));
      }

      for (const ni of newIndiRecords) outChunks.push(ni);

      if ((o.addSources || addedRelativesCount > 0) && !hasPortalSour) {
        outChunks.push([
          '0 @S_KV_PORTAL@ SOUR',
          "1 TITL Портал генеалогії Кам'янки Волоської (kamiankavoloska.org)",
          "1 AUTH Генеалогічний архів Кам'янки Волоської (1784-1938)",
          '1 PUBL https://kamiankavoloska.org'
        ].join('\r\n'));
      }

      outChunks.push(trlrChunk);
      return {
        content: '\uFEFF' + outChunks.join('\r\n') + '\r\n',
        enrichedCount,
        addedRelativesCount,
        linkedToFamCount
      };
    }
