// Extracted from index.html (Wave 3 modularization, v25.80.0)
// MyHeritage transfer modal, source notes builder, and GEDCOM 5.5.1 exporter.

    // ==================== ПЕРЕНЕСЕННЯ В MYHERITAGE ТА ЕКСПОРТ GEDCOM 5.5.1 ====================
    const GEDCOM_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

    function toGedcomDate(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      let m = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/);
      if (m) {
        const d = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const y = m[3];
        if (mo >= 1 && mo <= 12) return `${d} ${GEDCOM_MONTHS[mo - 1]} ${y}`;
      }
      m = s.match(/^(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})/);
      if (m) {
        const y = m[1];
        const mo = parseInt(m[2], 10);
        const d = parseInt(m[3], 10);
        if (mo >= 1 && mo <= 12) return `${d} ${GEDCOM_MONTHS[mo - 1]} ${y}`;
      }
      m = s.match(/(\d{4})/);
      return m ? m[1] : s;
    }

    function formatPlaceForMyHeritage(village, langOverride) {
      const l = langOverride || state.lang || 'ua';
      const v = String(village || '').trim();
      const isKv = v.toLowerCase().includes("кам'янка") || v.toLowerCase().includes("кам’янка");
      if (l === 'en') {
        if (!v) return 'Kamianka Voloska, Zhovkva district, Galicia, Ukraine';
        const tv = translitCyr(v, 'en', 'village');
        return isKv ? `${tv}, Zhovkva district, Galicia, Ukraine` : `${tv}, Kamianka Voloska, Zhovkva district, Galicia, Ukraine`;
      }
      if (l === 'pl') {
        if (!v) return 'Kamionka Wołoska, powiat żółkiewski, Galicja, Ukraina';
        const tv = translitCyr(v, 'pl', 'village');
        return isKv ? `${tv}, powiat żółkiewski, Galicja, Ukraina` : `${tv}, Kamionka Wołoska, powiat żółkiewski, Galicja, Ukraina`;
      }
      if (!v) return "Кам'янка Волоська, Жовківський повіт, Галичина, Україна";
      if (isKv) return `${v}, Жовківський повіт, Галичина, Україна`;
      return `${v}, Кам'янка Волоська, Жовківський повіт, Галичина, Україна`;
    }

    function gedLine(level, tag, val) {
      const text = String(val == null ? '' : val).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      if (!text) return `${level} ${tag}`;
      const lines = text.split('\n');
      const out = [];
      lines.forEach((ln, idx) => {
        const chunks = [];
        let rem = ln;
        while (rem.length > 200) {
          chunks.push(rem.slice(0, 200));
          rem = rem.slice(200);
        }
        chunks.push(rem);
        chunks.forEach((ch, cIdx) => {
          if (idx === 0 && cIdx === 0) out.push(`${level} ${tag} ${ch}`);
          else if (cIdx === 0) out.push(`${level + 1} CONT ${ch}`);
          else out.push(`${level + 1} CONC ${ch}`);
        });
      });
      return out.join('\n');
    }

    function buildPersonSourceNote(pd, langOverride) {
      const l = langOverride || state.lang || 'ua';
      const trN = v => (v && l !== 'ua') ? translitCyr(v, l, 'name') : (v || '');
      const trS = v => (v && l !== 'ua') ? translitCyr(v, l, 'surname') : (v || '');
      const trV = v => (v && l !== 'ua') ? translitCyr(v, l, 'village') : (v || '');
      const trAgeG = a => (!a || l === 'ua') ? (a || '') : String(a)
        .replace(/(^|[\s\d])р\./gi, l === 'pl' ? '$1l.' : '$1yrs')
        .replace(/(^|[\s\d])міс\./gi, l === 'pl' ? '$1mies.' : '$1mos')
        .replace(/(^|[\s\d])дн\./gi, l === 'pl' ? '$1dni' : '$1days');
      const hPref = l === 'pl' ? 'dom nr ' : (l === 'en' ? 'house #' : 'буд. №');
      const bkLbl = l === 'pl' ? 'Ks.' : (l === 'en' ? 'Book' : 'Кн.');
      const pgLbl = l === 'pl' ? 'str.' : (l === 'en' ? 'p.' : 'стор.');
      const codeLbl = l === 'pl' ? 'Kod' : (l === 'en' ? 'Code' : 'Код');
      const neeW = l === 'pl' ? 'z domu' : (l === 'en' ? 'née' : 'з дому');
      const andW = l === 'pl' ? 'i' : (l === 'en' ? 'and' : 'та');

      const { display = {}, birth: b, marriages = [], deaths = [], graves = [], children = [] } = pd || {};
      const lines = [];
      const fullName = l === 'ua'
        ? [display.surname, display.name, display.patronymic].filter(Boolean).join(' ')
        : [trN(display.name), trS(display.surname)].filter(Boolean).join(' ');
      lines.push(l === 'pl' ? 'Źródło: Portal genealogiczny Kamionka Wołoska (kamiankavoloska.org)' : (l === 'en' ? 'Source: Kamianka Voloska Genealogy Portal (kamiankavoloska.org)' : "Джерело: Генеалогічний портал Кам'янка Волоська (kamiankavoloska.org)"));
      if (fullName) lines.push(`${l === 'pl' ? 'Osoba' : (l === 'en' ? 'Person' : 'Особа')}: ${fullName}`);
      if (display.village) lines.push(`${l === 'pl' ? 'Miejscowość' : (l === 'en' ? 'Place' : 'Населений пункт')}: ${trV(display.village)}${display.house ? `, ${hPref}${display.house}` : ''}`);
      if (b) {
        lines.push(`${l === 'pl' ? 'Urodzenie' : (l === 'en' ? 'Birth' : 'Народження')}: ${b.birth_date || b.year || '—'} (${bkLbl} ${b.book || '—'}${b.page ? `, ${pgLbl} ${b.page}` : ''}, ${codeLbl} #${b.id})`);
        const father = [trN(b.father_name), trS(toMaleSurname(b.surname || ''))].filter(Boolean).join(' ');
        const mother = [trN(b.mother_name), b.mother_maiden ? `(${neeW} ${trS(b.mother_maiden)})` : ''].filter(Boolean).join(' ');
        if (father || mother) lines.push(`${l === 'pl' ? 'Rodzice' : (l === 'en' ? 'Parents' : 'Батьки')}: ${father || '—'} ${andW} ${mother || '—'}`);
        const fmtGp = (fn, mn, mm) => {
          const fStr = trN(fn);
          const mStr = [trN(mn), mm ? `(${neeW} ${trS(mm)})` : ''].filter(Boolean).join(' ');
          return [fStr, mStr].filter(Boolean).join(` ${andW} `);
        };
        const gpPat = fmtGp(b.ff_name, b.fm_name, b.fm_maiden);
        const gpMat = fmtGp(b.mf_name, b.mm_name, b.mm_maiden);
        if (gpPat) lines.push(`${l === 'pl' ? 'Dziadkowie ze strony ojca' : (l === 'en' ? 'Paternal grandparents' : 'Дід і баба по батькові')}: ${gpPat}`);
        if (gpMat) lines.push(`${l === 'pl' ? 'Dziadkowie ze strony matki' : (l === 'en' ? 'Maternal grandparents' : 'Дід і баба по матері')}: ${gpMat}`);
        if (b.scan_url) lines.push(`${l === 'pl' ? 'Skan urodzenia' : (l === 'en' ? 'Birth scan' : 'Скан народження')}: ${b.scan_url}`);
      }
      marriages.forEach((m, idx) => {
        const mLbl = l === 'pl' ? 'Ślub' : (l === 'en' ? 'Marriage' : 'Шлюб');
        lines.push(`${mLbl}${marriages.length > 1 ? ` #${idx + 1}` : ''}: ${m.marriage_date || m.year || '—'} — ${trN(m.groom_name)} ${trS(m.groom_surname)} + ${trN(m.bride_name)} ${trS(m.bride_surname)} (${bkLbl} ${m.book || '—'}${m.page ? `, ${pgLbl} ${m.page}` : ''}, ID #${m.id})`);
        if (m.witnesses) lines.push(`${l === 'pl' ? 'Świadkowie ślubu' : (l === 'en' ? 'Marriage witnesses' : 'Свідки шлюбу')}: ${l !== 'ua' ? translitCyr(m.witnesses, l) : m.witnesses}`);
        if (m.scan_url) lines.push(`${l === 'pl' ? 'Skan ślubu' : (l === 'en' ? 'Marriage scan' : 'Скан шлюбу')}: ${m.scan_url}`);
      });
      if (children.length) {
        lines.push(`${l === 'pl' ? 'Dzieci' : (l === 'en' ? 'Children' : 'Діти')} (${children.length}): ${children.map(c => `${trN(c.name)} ${trS(c.surname)} (${c.year || '?'})`).join('; ')}`);
      }
      deaths.forEach(d => {
        const ageTxt = d.age ? `, ${l === 'pl' ? 'wiek' : (l === 'en' ? 'age' : 'вік')}: ${trAgeG(d.age)}` : '';
        lines.push(`${l === 'pl' ? 'Zgon' : (l === 'en' ? 'Death' : 'Смерть')}: ${d.death_date || d.year || '—'}${ageTxt} (${bkLbl} ${d.book || '—'}${d.page ? `, ${pgLbl} ${d.page}` : ''}, ID #${d.id})`);
        if (d.scan_url) lines.push(`${l === 'pl' ? 'Skan zgonu' : (l === 'en' ? 'Death scan' : 'Скан смерті')}: ${d.scan_url}`);
      });
      graves.forEach(g => {
        const cem = g.cemetery ? trV(g.cemetery) : (l === 'pl' ? 'cmentarz' : (l === 'en' ? 'cemetery' : 'цвинтар'));
        lines.push(`${l === 'pl' ? 'Nagrobek' : (l === 'en' ? 'Gravestone' : "Пам'ятник")} (${cem}): ${g.birth_date || '?'} — ${g.death_date || '?'}${g.photo_url ? ` (${g.photo_url})` : ''}`);
      });
      const cardId = b ? b.id : (pd.entryId || '');
      const cardUrl = b ? `https://kamiankavoloska.org/s/person/${encodeURIComponent(b.id)}` : window.location.href;
      if (cardId) lines.push(`${l === 'pl' ? 'Link do karty' : (l === 'en' ? 'Profile link' : 'Посилання на картку')}: ${cardUrl}`);
      return lines.join('\n');
    }

    function buildGedcom551(pd, includeFamily = true, langOverride) {
      const l = langOverride || state.lang || 'ua';
      const trN = v => (v && l !== 'ua') ? translitCyr(v, l, 'name') : (v || '');
      const trS = v => (v && l !== 'ua') ? translitCyr(v, l, 'surname') : (v || '');
      const gedLang = l === 'pl' ? 'Polish' : (l === 'en' ? 'English' : 'Ukrainian');
      const portalName = l === 'pl' ? 'Portal Kamionka Wołoska' : (l === 'en' ? 'Kamianka Voloska Portal' : "Портал Кам'янка Волоська");
      const sourTitl = l === 'pl' ? 'Portal genealogiczny Kamionka Wołoska (kamiankavoloska.org)' : (l === 'en' ? 'Kamianka Voloska Genealogy Portal (kamiankavoloska.org)' : "Генеалогічний портал Кам'янка Волоська (kamiankavoloska.org)");

      const { display = {}, birth: b, marriages = [], deaths = [], graves = [], children = [] } = pd || {};
      const lines = [
        '0 HEAD',
        '1 SOUR KAMIANKAVOLOSKA',
        `2 NAME ${portalName}`,
        '2 VERS 1.0',
        '2 CORP kamiankavoloska.org',
        '1 GEDC',
        '2 VERS 5.5.1',
        '2 FORM LINEAGE-LINKED',
        '1 CHAR UTF-8',
        `1 LANG ${gedLang}`,
        `1 DATE ${toGedcomDate(new Date().toISOString().slice(0, 10))}`
      ];

      let nextIndi = 1;
      let nextFam = 1;
      const newIndiId = () => `@I${nextIndi++}@`;
      const newFamId = () => `@F${nextFam++}@`;

      const mainId = newIndiId();
      const famcIds = [];
      const famsIds = [];
      const extraIndis = [];
      const fams = [];

      // Батьки (якщо є запис про народження)
      if (includeFamily && b && (b.father_name || b.mother_name || b.mother_maiden)) {
        const fId = newFamId();
        famcIds.push(fId);
        let husbId = '', wifeId = '';
        if (b.father_name) {
          husbId = newIndiId();
          const fNam = trN(b.father_name);
          const fSur = trS(toMaleSurname(b.surname || ''));
          extraIndis.push([
            `0 ${husbId} INDI`,
            `1 NAME ${fNam} /${fSur}/`,
            `2 GIVN ${fNam}`,
            fSur ? `2 SURN ${fSur}` : '',
            '1 SEX M',
            `1 FAMS ${fId}`
          ].filter(Boolean).join('\n'));
        }
        if (b.mother_name || b.mother_maiden) {
          wifeId = newIndiId();
          const mNam = b.mother_name ? trN(b.mother_name) : '?';
          const mSur = b.mother_maiden ? trS(b.mother_maiden) : '';
          extraIndis.push([
            `0 ${wifeId} INDI`,
            `1 NAME ${mNam} /${mSur}/`,
            `2 GIVN ${mNam}`,
            mSur ? `2 SURN ${mSur}` : '',
            '1 SEX F',
            `1 FAMS ${fId}`
          ].filter(Boolean).join('\n'));
        }
        fams.push([
          `0 ${fId} FAM`,
          husbId ? `1 HUSB ${husbId}` : '',
          wifeId ? `1 WIFE ${wifeId}` : '',
          `1 CHIL ${mainId}`
        ].filter(Boolean).join('\n'));
      }

      // Шлюби та діти
      const isMainBride = (pd.role === 'bride') || (marriages[0] && b && String(marriages[0].bride_birth_id) === String(b.id));
      const mainSex = isMainBride ? 'F' : ((pd.role === 'groom' || (marriages[0] && b && String(marriages[0].groom_birth_id) === String(b.id))) ? 'M' : '');

      if (includeFamily && (marriages.length || children.length)) {
        const mList = marriages.length ? marriages : [null];
        mList.forEach((m, idx) => {
          const fId = newFamId();
          famsIds.push(fId);
          let spouseId = '';
          let mainIsWife = isMainBride;
          if (m) {
            const byIdWife = b && String(m.bride_birth_id) === String(b.id);
            const byIdHusb = b && String(m.groom_birth_id) === String(b.id);
            if (byIdWife) mainIsWife = true;
            else if (byIdHusb) mainIsWife = false;
            const spNameRaw = mainIsWife ? (m.groom_name || '') : (m.bride_name || '');
            const spSurRaw = mainIsWife ? (m.groom_surname || '') : (m.bride_surname || '');
            const spName = spNameRaw ? trN(spNameRaw) : '?';
            const spSur = spSurRaw ? trS(spSurRaw) : '';
            const spSex = mainIsWife ? 'M' : 'F';
            spouseId = newIndiId();
            extraIndis.push([
              `0 ${spouseId} INDI`,
              `1 NAME ${spName} /${spSur}/`,
              `2 GIVN ${spName}`,
              spSur ? `2 SURN ${spSur}` : '',
              `1 SEX ${spSex}`,
              `1 FAMS ${fId}`
            ].filter(Boolean).join('\n'));
          }
          const famLines = [
            `0 ${fId} FAM`,
            mainIsWife ? (spouseId ? `1 HUSB ${spouseId}` : '') : `1 HUSB ${mainId}`,
            mainIsWife ? `1 WIFE ${mainId}` : (spouseId ? `1 WIFE ${spouseId}` : '')
          ].filter(Boolean);
          if (m) {
            famLines.push('1 MARR');
            const md = toGedcomDate(m.marriage_date || m.year);
            if (md) famLines.push(`2 DATE ${md}`);
            famLines.push(`2 PLAC ${formatPlaceForMyHeritage(m.groom_village || m.bride_village || display.village, l)}`);
            if (m.witnesses) {
              const witLbl = l === 'pl' ? 'Świadkowie' : (l === 'en' ? 'Witnesses' : 'Свідки');
              famLines.push(gedLine(2, 'NOTE', `${witLbl}: ${l !== 'ua' ? translitCyr(m.witnesses, l) : m.witnesses}`));
            }
          }
          if (idx === 0 && children.length) {
            children.forEach(ch => {
              const chId = newIndiId();
              const chB = toGedcomDate(ch.birth_date || ch.year);
              const chNam = ch.name ? trN(ch.name) : '?';
              const chSur = ch.surname ? trS(ch.surname) : '';
              extraIndis.push([
                `0 ${chId} INDI`,
                `1 NAME ${chNam} /${chSur}/`,
                ch.name ? `2 GIVN ${chNam}` : '',
                chSur ? `2 SURN ${chSur}` : '',
                chB ? `1 BIRT\n2 DATE ${chB}\n2 PLAC ${formatPlaceForMyHeritage(ch.village || display.village, l)}` : '',
                `1 FAMC ${fId}`
              ].filter(Boolean).join('\n'));
              famLines.push(`1 CHIL ${chId}`);
            });
          }
          fams.push(famLines.join('\n'));
        });
      }

      // Головна особа
      const mainNam = display.name ? trN(display.name) : '?';
      const mainSur = display.surname ? trS(display.surname) : '';
      const mainMarriedList = parseMarriedSurnamesClient(state.personData?.canonicalPerson?.person?.married_surnames || state.personData?.canonicalPerson?.married_surnames || '');
      const mainMarnm = (mainSex === 'F' && mainMarriedList.length) ? trS(mainMarriedList[mainMarriedList.length - 1]) : '';
      const mainLines = [
        `0 ${mainId} INDI`,
        `1 NAME ${mainNam} /${mainSur}/`,
        display.name ? `2 GIVN ${mainNam}` : '',
        mainSur ? `2 SURN ${mainSur}` : '',
        mainMarnm ? `2 _MARNM ${mainMarnm}` : '',
        mainSex ? `1 SEX ${mainSex}` : ''
      ].filter(Boolean);

      if (b || display.birthDate) {
        const bd = toGedcomDate(b?.birth_date || b?.year || display.birthDate);
        mainLines.push('1 BIRT');
        if (bd) mainLines.push(`2 DATE ${bd}`);
        mainLines.push(`2 PLAC ${formatPlaceForMyHeritage(b?.village || display.village, l)}`);
      }
      if (deaths.length || display.deathDate) {
        const d0 = deaths[0];
        const dd = toGedcomDate(d0?.death_date || d0?.year || display.deathDate);
        mainLines.push('1 DEAT');
        if (dd) mainLines.push(`2 DATE ${dd}`);
        mainLines.push(`2 PLAC ${formatPlaceForMyHeritage(d0?.village || display.village, l)}`);
      }
      if (graves.length) {
        const g0 = graves[0];
        mainLines.push('1 BURI');
        mainLines.push(`2 PLAC ${formatPlaceForMyHeritage(g0.cemetery || display.village, l)}`);
      }
      famcIds.forEach(fid => mainLines.push(`1 FAMC ${fid}`));
      famsIds.forEach(fid => mainLines.push(`1 FAMS ${fid}`));
      mainLines.push(gedLine(1, 'NOTE', buildPersonSourceNote(pd, l)));
      mainLines.push('1 SOUR @S1@');

      lines.push(mainLines.join('\n'));
      extraIndis.forEach(x => lines.push(x));
      fams.forEach(x => lines.push(x));
      lines.push([
        '0 @S1@ SOUR',
        `1 TITL ${sourTitl}`,
        '1 AUTH kamiankavoloska.org',
        `1 NOTE ${b ? `https://kamiankavoloska.org/s/person/${encodeURIComponent(b.id)}` : 'https://kamiankavoloska.org'}`
      ].join('\n'));
      lines.push('0 TRLR');
      return lines.join('\n') + '\n';
    }

    let activeMhTab = 'copy';
    let activeMhMode = 'person';

    function buildEventMyHeritagePayload(evData) {
      const type = evData.type;
      const r = evData.record || {};
      const ex = evData.extra || {};
      const getEx = (...keys) => {
        for (const k of keys) {
          for (const [ek, ev] of Object.entries(ex)) {
            if (ek.toLowerCase().includes(k.toLowerCase()) && String(ev || '').trim()) return String(ev).trim();
          }
        }
        return '';
      };
      const _l = state.lang || 'ua';
      const _trN = v => (v && _l !== 'ua') ? translitCyr(v, _l, 'name') : (v || '');
      const _trS = v => (v && _l !== 'ua') ? translitCyr(v, _l, 'surname') : (v || '');
      const _trV = v => (v && _l !== 'ua') ? translitCyr(v, _l, 'village') : (v || '');
      const _origLbl = _l === 'pl' ? 'Oryginał:' : (_l === 'en' ? 'Original:' : 'Оригінал:');
      const _houseLbl = _l === 'pl' ? 'Dom nr ' : (_l === 'en' ? 'House #' : 'Будинок №');
      const _hShort = _l === 'pl' ? 'dom nr ' : (_l === 'en' ? 'house #' : 'буд. №');
      const _nee = _l === 'pl' ? 'z domu' : (_l === 'en' ? 'née' : 'з дому');
      const _and = _l === 'pl' ? 'i' : (_l === 'en' ? 'and' : 'та');
      const _fmtPlace = (v) => {
        if (_l === 'ua') return formatPlaceForMyHeritage(v);
        const vv = _trV(v);
        if (_l === 'pl') return vv ? `${vv}, Kamionka Wołoska, powiat żółkiewski, Galicja, Ukraina` : 'Kamionka Wołoska, powiat żółkiewski, Galicja, Ukraina';
        return vv ? `${vv}, Kamianka Voloska, Zhovkva district, Galicia, Ukraine` : 'Kamianka Voloska, Zhovkva district, Galicia, Ukraine';
      };
      const evUrl = `https://kamiankavoloska.org/s/event/${encodeURIComponent(type)}/${encodeURIComponent(r.id)}`;
      const rows = [];
      const noteLines = [_l === 'pl' ? 'Źródło: Portal genealogiczny Kamionka Wołoska (kamiankavoloska.org)' : (_l === 'en' ? 'Source: Kamianka Voloska Genealogy Portal (kamiankavoloska.org)' : "Джерело: Генеалогічний портал Кам'янка Волоська (kamiankavoloska.org)")];

      if (type === 'birth') {
        const fullName = `${_trN(r.name)} ${_trS(r.surname)}`.trim();
        const bGed = toGedcomDate(r.birth_date || r.year);
        const bapRaw = getEx('хрещ', 'bapt');
        const bapGed = bapRaw ? toGedcomDate(bapRaw) : '';
        const place = _fmtPlace(r.village);
        const godparents = getEx('хресн', 'кум');
        rows.push({ label: 'Тип події в MyHeritage', val: _l === 'pl' ? 'Urodzenie (Birth)' : (_l === 'en' ? 'Birth' : 'Народження (Birth)') });
        if (bGed) rows.push({ label: 'Дата народження (формат MyHeritage)', val: bGed, hint: r.birth_date && r.birth_date !== bGed ? `${_origLbl} ${r.birth_date}` : '' });
        if (bapGed) rows.push({ label: 'Дата хрещення', val: bapGed, hint: bapRaw !== bapGed ? `${_origLbl} ${bapRaw}` : '' });
        rows.push({ label: 'Місце народження', val: r.house ? `${place}, ${_hShort}${r.house}` : place });
        if (fullName) rows.push({ label: "Ім'я та прізвище дитини", val: fullName });

        noteLines.push(`${_l === 'pl' ? 'Akt: Urodzenie' : (_l === 'en' ? 'Event: Birth' : 'Подія: Народження')} — ${fullName || '#' + r.id}`);
        if (r.birth_date || r.year) noteLines.push(`${_l === 'pl' ? 'Data urodzenia:' : (_l === 'en' ? 'Date of birth:' : 'Дата народження:')} ${r.birth_date || r.year}`);
        if (bapRaw) noteLines.push(`${_l === 'pl' ? 'Data chrztu:' : (_l === 'en' ? 'Date of baptism:' : 'Дата хрещення:')} ${bapRaw}`);
        if (r.village) noteLines.push(`${_l === 'pl' ? 'Miejsce:' : (_l === 'en' ? 'Place:' : 'Місце:')} ${_trV(r.village)}${r.house ? `, ${_hShort}${r.house}` : ''}`);
        const father = [_trN(r.father_name), _trS(toMaleSurname(r.surname || ''))].filter(Boolean).join(' ');
        const mother = [_trN(r.mother_name), r.mother_maiden ? `(${_nee} ${_trS(r.mother_maiden)})` : ''].filter(Boolean).join(' ');
        if (father || mother) noteLines.push(`${_l === 'pl' ? 'Rodzice:' : (_l === 'en' ? 'Parents:' : 'Батьки:')} ${father || '—'} ${_and} ${mother || '—'}`);
        if (godparents) noteLines.push(`${_l === 'pl' ? 'Rodzice chrzestni:' : (_l === 'en' ? 'Godparents:' : 'Хресні батьки:')} ${_l !== 'ua' ? translitCyr(godparents, _l) : godparents}`);
        if (r.note) noteLines.push(`${_l === 'pl' ? 'Uwagi:' : (_l === 'en' ? 'Note:' : 'Примітка:')} ${r.note}`);
      } else if (type === 'marriage') {
        const groom = `${_trN(r.groom_name)} ${_trS(r.groom_surname)}`.trim();
        const bride = `${_trN(r.bride_name)} ${_trS(r.bride_surname)}`.trim();
        const mGed = toGedcomDate(r.marriage_date || r.year);
        const place = _fmtPlace(r.groom_village || r.bride_village);
        const ageWord = _l === 'pl' ? 'wiek' : (_l === 'en' ? 'age' : 'вік');
        rows.push({ label: 'Тип події в MyHeritage', val: _l === 'pl' ? 'Małżeństwo (Marriage)' : (_l === 'en' ? 'Marriage' : 'Шлюб (Marriage)') });
        if (mGed) rows.push({ label: 'Дата шлюбу (формат MyHeritage)', val: mGed, hint: r.marriage_date && r.marriage_date !== mGed ? `${_origLbl} ${r.marriage_date}` : '' });
        rows.push({ label: 'Місце шлюбу', val: place });
        if (groom) rows.push({ label: 'Наречений', val: groom, hint: [r.groom_age ? `${ageWord} ${r.groom_age}` : '', _trV(r.groom_village)].filter(Boolean).join(' · ') });
        if (bride) rows.push({ label: 'Наречена', val: bride, hint: [r.bride_age ? `${ageWord} ${r.bride_age}` : '', _trV(r.bride_village)].filter(Boolean).join(' · ') });
        if (r.witnesses) rows.push({ label: 'Свідки', val: _l !== 'ua' ? translitCyr(r.witnesses, _l) : r.witnesses });

        noteLines.push(`${_l === 'pl' ? 'Akt: Małżeństwo' : (_l === 'en' ? 'Event: Marriage' : 'Подія: Шлюб')} — ${groom} + ${bride}`);
        if (r.marriage_date || r.year) noteLines.push(`${_l === 'pl' ? 'Data ślubu:' : (_l === 'en' ? 'Marriage date:' : 'Дата шлюбу:')} ${r.marriage_date || r.year}`);
        if (groom) noteLines.push(`${_l === 'pl' ? 'Pan młody:' : (_l === 'en' ? 'Groom:' : 'Наречений:')} ${groom}${r.groom_age ? `, ${ageWord}: ${r.groom_age}` : ''}${r.groom_village ? `, ${_trV(r.groom_village)}` : ''}${r.groom_house ? `, ${_hShort}${r.groom_house}` : ''}`);
        if (r.groom_father_name || r.groom_mother_name) noteLines.push(`${_l === 'pl' ? 'Rodzice pana młodego:' : (_l === 'en' ? "Groom's parents:" : 'Батьки нареченого:')} ${_trN(r.groom_father_name) || '—'} ${_and} ${_trN(r.groom_mother_name) || '—'}${r.groom_mother_maiden ? ` (${_nee} ${_trS(r.groom_mother_maiden)})` : ''}`);
        if (bride) noteLines.push(`${_l === 'pl' ? 'Panna młoda:' : (_l === 'en' ? 'Bride:' : 'Наречена:')} ${bride}${r.bride_age ? `, ${ageWord}: ${r.bride_age}` : ''}${r.bride_village ? `, ${_trV(r.bride_village)}` : ''}${r.bride_house ? `, ${_hShort}${r.bride_house}` : ''}`);
        if (r.bride_father_name || r.bride_mother_name) noteLines.push(`${_l === 'pl' ? 'Rodzice panny młodej:' : (_l === 'en' ? "Bride's parents:" : 'Батьки нареченої:')} ${_trN(r.bride_father_name) || '—'} ${_and} ${_trN(r.bride_mother_name) || '—'}${r.bride_mother_maiden ? ` (${_nee} ${_trS(r.bride_mother_maiden)})` : ''}`);
        if (r.witnesses) noteLines.push(`${_l === 'pl' ? 'Świadkowie:' : (_l === 'en' ? 'Witnesses:' : 'Свідки:')} ${_l !== 'ua' ? translitCyr(r.witnesses, _l) : r.witnesses}`);
        if (r.note) noteLines.push(`${_l === 'pl' ? 'Uwagi:' : (_l === 'en' ? 'Note:' : 'Примітка:')} ${r.note}`);
      } else {
        const fullName = `${_trN(r.name)} ${_trS(r.surname)}`.trim();
        const dGed = toGedcomDate(r.death_date || r.year);
        const place = _fmtPlace(r.village);
        rows.push({ label: 'Тип події в MyHeritage', val: _l === 'pl' ? 'Zgon (Death)' : (_l === 'en' ? 'Death' : 'Смерть (Death)') });
        if (dGed) rows.push({ label: 'Дата смерті (формат MyHeritage)', val: dGed, hint: r.death_date && r.death_date !== dGed ? `${_origLbl} ${r.death_date}` : '' });
        rows.push({ label: 'Місце смерті', val: r.house ? `${place}, ${_hShort}${r.house}` : place });
        if (r.age) rows.push({ label: 'Вік на момент смерті', val: r.age });
        if (fullName) rows.push({ label: 'Особа', val: fullName });

        noteLines.push(`${_l === 'pl' ? 'Akt: Zgon' : (_l === 'en' ? 'Event: Death' : 'Подія: Смерть')} — ${fullName || '#' + r.id}`);
        if (r.death_date || r.year) noteLines.push(`${_l === 'pl' ? 'Data zgonu:' : (_l === 'en' ? 'Date of death:' : 'Дата смерті:')} ${r.death_date || r.year}`);
        if (r.age) noteLines.push(`${_l === 'pl' ? 'Wiek:' : (_l === 'en' ? 'Age:' : 'Вік:')} ${r.age}`);
        if (r.village) noteLines.push(`${_l === 'pl' ? 'Miejsce:' : (_l === 'en' ? 'Place:' : 'Місце:')} ${_trV(r.village)}${r.house ? `, ${_hShort}${r.house}` : ''}`);
        if (r.note) noteLines.push(`${_l === 'pl' ? 'Uwagi:' : (_l === 'en' ? 'Note:' : 'Примітка:')} ${r.note}`);
      }

      if (r.book || r.page || r.id) {
        const archLbl = _l === 'pl' ? 'Wpis archiwalny: Ks.' : (_l === 'en' ? 'Archival record: Book' : 'Архівний запис: Кн.');
        const pgLbl = _l === 'pl' ? ', str. ' : (_l === 'en' ? ', p. ' : ', стор. ');
        const codeLbl = _l === 'pl' ? ' · Kod #' : (_l === 'en' ? ' · ID #' : ' · Код #');
        noteLines.push(`${archLbl} ${r.book || '—'}${r.page ? `${pgLbl}${r.page}` : ''}${codeLbl}${r.id}`);
      }
      if (r.scan_url) noteLines.push(`${_l === 'pl' ? 'Skan metryki:' : (_l === 'en' ? 'Record scan:' : 'Скан метрики:')} ${r.scan_url}`);
      noteLines.push(`${_l === 'pl' ? 'Karta zdarzenia:' : (_l === 'en' ? 'Event card:' : 'Картка події:')} ${evUrl}`);
      return { rows, note: noteLines.join('\n') };
    }

    function renderEventMyHeritageBody() {
      const body = document.getElementById('mh-body');
      const d = state.eventData;
      if (!body || !d || !d.record) return;
      const { rows, note } = buildEventMyHeritagePayload(d);
      body.innerHTML = `
        <p class="text-xs text-muted leading-relaxed">Якщо особа вже є у вашому дереві на <strong>MyHeritage</strong>, відкрийте її картку → <em>Додати факт / подію</em> і скопіюйте поля нижче по одному кліку. Дати вже у форматі MyHeritage (<code class="font-mono text-[11px]">DD MMM YYYY</code>).</p>
        <div class="space-y-2">
          ${rows.map((r, i) => `
            <div class="flex items-center justify-between gap-2 rounded-xl border border-borderwarm bg-parchment/50 px-3.5 py-2.5">
              <div class="min-w-0">
                <p class="text-[10.5px] font-semibold uppercase tracking-wide text-muted">${esc(r.label)}</p>
                <p class="text-sm font-semibold text-ink break-words">${esc(r.val)}</p>
                ${r.hint ? `<p class="text-[11px] text-muted">${esc(r.hint)}</p>` : ''}
              </div>
              <button type="button" data-mh-copy="${i}" class="mh-copy-field-btn shrink-0 px-3 py-1.5 rounded-lg bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">Копіювати</button>
            </div>
          `).join('')}
        </div>
        <div class="space-y-1.5 pt-1">
          <div class="flex items-center justify-between gap-2">
            <label class="text-[11px] font-semibold uppercase tracking-wide text-muted">Готова нотатка / Джерело для події в MyHeritage</label>
            <button type="button" id="mh-copy-note-btn" class="px-3 py-1 rounded-lg bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">Копіювати нотатку</button>
          </div>
          <textarea id="mh-note-preview" readonly rows="6" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory/60 text-xs font-mono text-ink leading-relaxed focus:outline-none">${esc(note)}</textarea>
        </div>
      `;
      body.querySelectorAll('.mh-copy-field-btn').forEach(btn => btn.addEventListener('click', async () => {
        const item = rows[Number(btn.dataset.mhCopy)];
        if (!item) return;
        await navigator.clipboard.writeText(item.val).catch(() => {});
        btn.textContent = '✓ Скопійовано';
        btn.classList.add('border-sage', 'text-sage');
        setTimeout(() => { btn.textContent = 'Копіювати'; btn.classList.remove('border-sage', 'text-sage'); }, 1500);
      }));
      document.getElementById('mh-copy-note-btn')?.addEventListener('click', async () => {
        await navigator.clipboard.writeText(note).catch(() => {});
        showToast('Нотатку події з джерелом та сканом скопійовано!');
      });
      lucide.createIcons();
    }

    function openEventMyHeritageModal() {
      const d = state.eventData;
      if (!d || !d.record) return;
      activeMhMode = 'event';
      const r = d.record;
      const _ml = state.lang || 'ua';
      const _trN = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'name') : (v || '');
      const _trS = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'surname') : (v || '');
      const typeNames = _ml === 'pl' ? { birth: 'Urodzenie', marriage: 'Ślub', death: 'Zgon' } : (_ml === 'en' ? { birth: 'Birth', marriage: 'Marriage', death: 'Death' } : { birth: 'Народження', marriage: 'Шлюб', death: 'Смерть' });
      const title = d.type === 'marriage'
        ? `${_trN(r.groom_name)} ${_trS(r.groom_surname)} + ${_trN(r.bride_name)} ${_trS(r.bride_surname)}`.trim()
        : `${_trN(r.name)} ${_trS(r.surname)}`.trim();
      const sub = document.getElementById('mh-person-subtitle');
      if (sub) sub.textContent = `${typeNames[d.type] || (_ml === 'pl' ? 'Akt' : (_ml === 'en' ? 'Event' : 'Подія'))} #${r.id} · ${title}`;
      document.getElementById('mh-tabs-bar')?.classList.add('hidden');
      const modal = document.getElementById('myheritage-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      renderEventMyHeritageBody();
    }

    function renderMyHeritageModalBody() {
      const body = document.getElementById('mh-body');
      const pd = state.personData;
      if (!body || !pd || !pd.display) return;
      const { display, birth: b, marriages = [], deaths = [], children = [] } = pd;

      document.querySelectorAll('.mh-tab-btn').forEach(btn => {
        const on = btn.dataset.mhtab === activeMhTab;
        btn.classList.toggle('border-burgundy', on);
        btn.classList.toggle('text-burgundy', on);
        btn.classList.toggle('border-transparent', !on);
        btn.classList.toggle('text-muted', !on);
      });

      const _ml = state.lang || 'ua';
      const _trN = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'name') : (v || '');
      const _trS = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'surname') : (v || '');
      const _trAgeM = a => (!a || _ml === 'ua') ? (a || '') : String(a)
        .replace(/(^|[\s\d])р\./gi, _ml === 'pl' ? '$1l.' : '$1yrs')
        .replace(/(^|[\s\d])міс\./gi, _ml === 'pl' ? '$1mies.' : '$1mos')
        .replace(/(^|[\s\d])дн\./gi, _ml === 'pl' ? '$1dni' : '$1days');
      const _origLbl = _ml === 'pl' ? 'Oryginał:' : (_ml === 'en' ? 'Original:' : 'Оригінал:');
      const _ageLbl = _ml === 'pl' ? 'Wiek:' : (_ml === 'en' ? 'Age:' : 'Вік:');
      const _copyLbl = _ml === 'pl' ? 'Kopiuj' : (_ml === 'en' ? 'Copy' : 'Копіювати');
      const _copiedLbl = _ml === 'pl' ? '✓ Skopiowano' : (_ml === 'en' ? '✓ Copied' : '✓ Скопійовано');

      if (activeMhTab === 'copy') {
        const bGed = toGedcomDate(b?.birth_date || b?.year || display.birthDate);
        const dGed = toGedcomDate(deaths[0]?.death_date || deaths[0]?.year || display.deathDate);
        const m0 = marriages[0];
        const mGed = m0 ? toGedcomDate(m0.marriage_date || m0.year) : '';
        const bHouse = b?.house || display.house;
        const _hShortP = _ml === 'pl' ? 'dom nr ' : (_ml === 'en' ? 'house #' : 'буд. №');
        const placeStr = formatPlaceForMyHeritage(b?.village || display.village, _ml) + (bHouse ? `, ${_hShortP}${bHouse}` : '');
        const rows = [
          { label: _ml === 'pl' ? 'Imię' : (_ml === 'en' ? 'First name' : "Ім'я"), val: _trN(display.name) },
          { label: _ml === 'pl' ? 'Nazwisko' : (_ml === 'en' ? 'Surname' : 'Прізвище'), val: _trS(display.surname) },
          { label: _ml === 'pl' ? 'Data urodzenia (format MyHeritage)' : (_ml === 'en' ? 'Birth date (MyHeritage format)' : 'Дата народження (формат MyHeritage)'), val: bGed, hint: b?.birth_date && b.birth_date !== bGed ? `${_origLbl} ${b.birth_date}` : '' },
          { label: _ml === 'pl' ? 'Miejsce urodzenia' : (_ml === 'en' ? 'Place of birth' : 'Місце народження'), val: placeStr },
          m0 ? { label: _ml === 'pl' ? 'Data ślubu' : (_ml === 'en' ? 'Marriage date' : 'Дата шлюбу'), val: mGed, hint: `${_trN(m0.groom_name)} ${_trS(m0.groom_surname)} + ${_trN(m0.bride_name)} ${_trS(m0.bride_surname)}`.trim() } : null,
          dGed ? { label: _ml === 'pl' ? 'Data zgonu' : (_ml === 'en' ? 'Death date' : 'Дата смерті'), val: dGed, hint: deaths[0]?.age ? `${_ageLbl} ${_trAgeM(deaths[0].age)}` : '' } : null
        ].filter(r => r && r.val);

        const sourceNote = buildPersonSourceNote(pd, _ml);
        const introHtml = _ml === 'pl'
          ? 'Otwórz swoje drzewo w <strong>MyHeritage</strong> w sąsiedniej karcie i kliknij „Dodaj osobę”. Kopiuj poniższe pola jednym kliknięciem — daty są już w formacie MyHeritage (<code class="font-mono text-[11px]">DD MMM YYYY</code>).'
          : (_ml === 'en'
            ? 'Open your tree in <strong>MyHeritage</strong> in another tab and click "Add person". Copy the fields below with one click — dates are already in MyHeritage format (<code class="font-mono text-[11px]">DD MMM YYYY</code>).'
            : 'Відкрийте своє дерево в <strong>MyHeritage</strong> у сусідній вкладці та натисніть «Додати особу». Копіюйте поля нижче по одному кліку — дати вже у форматі MyHeritage (<code class="font-mono text-[11px]">DD MMM YYYY</code>).');
        const noteLabel = _ml === 'pl'
          ? 'Gotowa notatka / Źródło (do sekcji Biografia lub Źródła)'
          : (_ml === 'en'
            ? 'Ready-made note / Source (for Biography or Sources)'
            : 'Готова нотатка / Джерело (для розділу «Біографія» або «Джерела»)');
        const copyNoteLbl = _ml === 'pl' ? 'Kopiuj notatkę' : (_ml === 'en' ? 'Copy note' : 'Копіювати нотатку');
        body.innerHTML = `
          <p class="text-xs text-muted leading-relaxed">${introHtml}</p>
          <div class="space-y-2">
            ${rows.map((r, i) => `
              <div class="flex items-center justify-between gap-2 rounded-xl border border-borderwarm bg-parchment/50 px-3.5 py-2.5">
                <div class="min-w-0">
                  <p class="text-[10.5px] font-semibold uppercase tracking-wide text-muted">${esc(r.label)}</p>
                  <p class="text-sm font-semibold text-ink break-words">${esc(r.val)}</p>
                  ${r.hint ? `<p class="text-[11px] text-muted">${esc(r.hint)}</p>` : ''}
                </div>
                <button type="button" data-mh-copy="${i}" class="mh-copy-field-btn shrink-0 px-3 py-1.5 rounded-lg bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">${_copyLbl}</button>
              </div>
            `).join('')}
          </div>
          <div class="space-y-1.5 pt-1">
            <div class="flex items-center justify-between gap-2">
              <label class="text-[11px] font-semibold uppercase tracking-wide text-muted">${noteLabel}</label>
              <button type="button" id="mh-copy-note-btn" class="px-3 py-1 rounded-lg bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">${copyNoteLbl}</button>
            </div>
            <textarea id="mh-note-preview" readonly rows="6" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory/60 text-xs font-mono text-ink leading-relaxed focus:outline-none">${esc(sourceNote)}</textarea>
          </div>
        `;
        body.querySelectorAll('.mh-copy-field-btn').forEach(btn => btn.addEventListener('click', async () => {
          const item = rows[Number(btn.dataset.mhCopy)];
          if (!item) return;
          await navigator.clipboard.writeText(item.val).catch(() => {});
          btn.textContent = _copiedLbl;
          btn.classList.add('border-sage', 'text-sage');
          setTimeout(() => { btn.textContent = _copyLbl; btn.classList.remove('border-sage', 'text-sage'); }, 1500);
        }));
        document.getElementById('mh-copy-note-btn')?.addEventListener('click', async () => {
          await navigator.clipboard.writeText(sourceNote).catch(() => {});
          showToast('Нотатку з джерелами та сканами скопійовано!');
        });
      } else {
        const relCount = (b && (b.father_name || b.mother_name) ? 1 : 0) + marriages.length + children.length;
        const gedTitle = _ml === 'pl' ? 'Standardowy plik GEDCOM 5.5.1 (UTF-8)' : (_ml === 'en' ? 'Standard GEDCOM 5.5.1 file (UTF-8)' : 'Стандартний файл GEDCOM 5.5.1 (UTF-8)');
        const gedDesc = _ml === 'pl'
          ? 'Odpowiedni do importu w <strong>MyHeritage Family Tree Builder</strong> (menu <em>Plik → Importuj GEDCOM</em>), <strong>Gramps</strong>, <strong>Family Tree Maker</strong>, <strong>RootsMagic</strong> i <strong>Ahnenblatt</strong>. Zawiera daty, miejsca, powiązania rodzinne i pełne linki do skanów archiwalnych w wybranym języku.'
          : (_ml === 'en'
            ? 'Suitable for import into <strong>MyHeritage Family Tree Builder</strong> (menu <em>File → Import GEDCOM</em>), <strong>Gramps</strong>, <strong>Family Tree Maker</strong>, <strong>RootsMagic</strong>, and <strong>Ahnenblatt</strong>. Includes dates, places, family links, and full archival scan URLs in your selected language.'
            : 'Підходить для імпорту в <strong>MyHeritage Family Tree Builder</strong> (меню <em>Файл → Імпортувати GEDCOM</em>), <strong>Gramps</strong>, <strong>Family Tree Maker</strong>, <strong>RootsMagic</strong> та <strong>Ahnenblatt</strong>. Містить дати, місця, родинні зв’язки та повні посилання на архівні скани.');
        const singleTitle = _ml === 'pl' ? 'Tylko ta osoba' : (_ml === 'en' ? 'Person only' : 'Лише ця особа');
        const singleDesc = _ml === 'pl' ? '1 rekord INDI z datami urodzenia, zgonu, pochówku i pełną notatką źródeł.' : (_ml === 'en' ? '1 INDI record with birth, death, burial dates and full source citations.' : '1 запис INDI з датами народження, смерті, поховання та повною нотаткою джерел.');
        const famTitle = _ml === 'pl' ? 'Osoba + najbliższa rodzina' : (_ml === 'en' ? 'Person + close family' : 'Особа + найближча родина');
        const famDesc = _ml === 'pl'
          ? `Zawiera rodziców, małżonków (${marriages.length}) i dzieci (${children.length}) ze sformowanymi rodzinami FAM.${relCount ? '' : ' (Nie znaleziono dodatkowych krewnych w karcie.)'}`
          : (_ml === 'en'
            ? `Includes parents, spouses (${marriages.length}), and children (${children.length}) with structured FAM records.${relCount ? '' : ' (No additional relatives found on this card.)'}`
            : `Включає батьків, подружжя (${marriages.length}) та дітей (${children.length}) зі сформованими сім’ями FAM.${relCount ? '' : ' (Додаткових родичів у картці не знайдено.)'}`);
        const webTip = _ml === 'pl'
          ? 'Wskazówka dla webowej wersji MyHeritage: jeśli chcesz dodać 1 osobę do już istniejącego drzewa online (zamiast tworzyć nowe drzewo z GEDCOM), skorzystaj z pierwszej zakładki <strong>„Szybkie przeniesienie do MyHeritage online”</strong>.'
          : (_ml === 'en'
            ? 'Tip for web MyHeritage: if you want to add 1 person to an existing online tree (rather than creating a new tree from GEDCOM), use the first tab <strong>"Quick transfer to web MyHeritage"</strong>.'
            : 'Порада для веб-версії MyHeritage: якщо ви хочете додати 1 особу в уже існуюче дерево онлайн (а не створювати нове дерево з GEDCOM), скористайтесь першою вкладкою <strong>«Швидке перенесення у веб-MyHeritage»</strong>.');
        body.innerHTML = `
          <div class="rounded-xl border border-borderwarm bg-parchment/55 p-4 space-y-2">
            <p class="text-sm font-semibold text-ink">${gedTitle}</p>
            <p class="text-xs text-muted leading-relaxed">${gedDesc}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button type="button" id="mh-dl-ged-single" class="text-left p-4 rounded-2xl border border-borderwarm bg-white hover:border-burgundy transition-colors space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-bold text-ink">${singleTitle}</span>
                <span class="px-2 py-0.5 rounded-full bg-ivory text-[10.5px] font-mono font-semibold text-muted">.ged</span>
              </div>
              <p class="text-xs text-muted">${singleDesc}</p>
            </button>
            <button type="button" id="mh-dl-ged-family" class="text-left p-4 rounded-2xl border border-sage/50 bg-sageLight/25 hover:border-sage transition-colors space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm font-bold text-ink">${famTitle}</span>
                <span class="px-2 py-0.5 rounded-full bg-sageLight text-[10.5px] font-mono font-semibold text-sage">.ged</span>
              </div>
              <p class="text-xs text-muted">${famDesc}</p>
            </button>
          </div>
          <p class="text-[11.5px] text-muted">${webTip}</p>
        `;
        const dlGed = (withFam) => {
          const content = buildGedcom551(pd, withFam, _ml);
          const slug = `${_trS(display.surname) || 'person'}_${_trN(display.name) || ''}`.replace(/[^a-zA-Zа-яА-ЯіІїЇєЄґҐ0-9]+/g, '_').replace(/^_|_$/g, '');
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `kamiankavoloska_${slug || 'record'}${withFam ? '_family' : ''}.ged`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1500);
          showToast('Файл GEDCOM (.ged) завантажено!');
        };
        document.getElementById('mh-dl-ged-single')?.addEventListener('click', () => dlGed(false));
        document.getElementById('mh-dl-ged-family')?.addEventListener('click', () => dlGed(true));
      }
      lucide.createIcons();
    }

    function openMyHeritageModal() {
      const pd = state.personData;
      if (!pd || !pd.display) return;
      activeMhMode = 'person';
      activeMhTab = 'copy';
      document.getElementById('mh-tabs-bar')?.classList.remove('hidden');
      const sub = document.getElementById('mh-person-subtitle');
      const _mhl = state.lang || 'ua';
      const _mhName = _mhl !== 'ua' ? `${translitCyr(pd.display.name || '', _mhl, 'name')} ${translitCyr(pd.display.surname || '', _mhl, 'surname')}`.trim() : `${pd.display.name || ''} ${pd.display.surname || ''}`.trim();
      if (sub) sub.textContent = `${_mhName} (${pd.display.birthDate || '?'} — ${pd.display.deathDate || '?'})`.trim();
      const modal = document.getElementById('myheritage-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      renderMyHeritageModalBody();
    }

    function closeMyHeritageModal() {
      const modal = document.getElementById('myheritage-modal');
      if (!modal) return;
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
