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

    function _parseExtraJson(raw) {
      if (!raw) return {};
      if (typeof raw === 'object') return raw;
      try { return JSON.parse(raw); } catch (_) { return {}; }
    }

    function _getExtraVal(extraObj, ...keys) {
      for (const [k, v] of Object.entries(extraObj || {})) {
        if (v == null || !String(v).trim()) continue;
        const lk = k.toLowerCase();
        if (keys.some(kw => lk.includes(kw))) return String(v).trim();
      }
      return '';
    }

    function _fmtEventDateDisplay(raw) {
      const s = String(raw || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1');
      return s;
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

      const { display = {}, birth: b, marriages = [], deaths = [], graves = [], children = [], canonicalPerson: cp } = pd || {};
      const cpEvents = Array.isArray(cp?.events) ? cp.events : [];
      const lines = [];
      const fullName = l === 'ua'
        ? [display.surname, display.name, display.patronymic].filter(Boolean).join(' ')
        : [trN(display.name), trS(display.surname)].filter(Boolean).join(' ');
      lines.push(l === 'pl' ? 'Źródło: Portal genealogiczny Kamionka Wołoska (kamiankavoloska.org)' : (l === 'en' ? 'Source: Kamianka Voloska Genealogy Portal (kamiankavoloska.org)' : "Джерело: Генеалогічний портал Кам'янка Волоська (kamiankavoloska.org)"));
      if (fullName) lines.push(`${l === 'pl' ? 'Osoba' : (l === 'en' ? 'Person' : 'Особа')}: ${fullName}`);
      if (cp?.person?.married_surnames) {
        lines.push(`${l === 'pl' ? 'Nazwisko po ślubie' : (l === 'en' ? 'Married surname' : 'Прізвище у шлюбі')}: ${l !== 'ua' ? translitCyr(cp.person.married_surnames, l, 'surname') : cp.person.married_surnames}`);
      }
      if (display.village) lines.push(`${l === 'pl' ? 'Miejscowość' : (l === 'en' ? 'Place' : 'Населений пункт')}: ${trV(display.village)}${display.house ? `, ${hPref}${display.house}` : ''}`);
      if (cp?.bioNote) lines.push(`${l === 'pl' ? 'Biografia' : (l === 'en' ? 'Bio note' : 'Біографія')}: ${cp.bioNote}`);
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
      const permitEvs = cpEvents.filter(ev => ev.event_type === 'marriage_permit');
      permitEvs.forEach((ev, idx) => {
        const pLbl = l === 'pl' ? 'Pozwolenie na ślub' : (l === 'en' ? 'Marriage permit' : 'Дозвіл на шлюб');
        const dt = _fmtEventDateDisplay(ev.event_date || ev.event_year || '—');
        const gFull = `${trN(ev.permit_groom_name)} ${trS(ev.permit_groom_surname)}`.trim();
        const bFull = `${trN(ev.permit_bride_name)} ${trS(ev.permit_bride_surname)}`.trim();
        const pair = (gFull && bFull) ? ` — ${gFull} + ${bFull}` : '';
        const ref = `${l === 'pl' ? 'LMUM, sygn. Rl 709' : (l === 'en' ? 'LMUM, Call No. Rl 709' : 'ЛМУМ, шифр Рл 709')}${ev.source_entry_id ? `, ${ev.source_entry_id}` : ''}`;
        lines.push(`${pLbl}${permitEvs.length > 1 ? ` #${idx + 1}` : ''}: ${dt}${pair} (${ref})`);
        if (ev.permit_issuer) lines.push(`${l === 'pl' ? 'Wystawca pozwolenia' : (l === 'en' ? 'Permit issuer' : 'Видавник дозволу')}: ${l !== 'ua' ? translitCyr(ev.permit_issuer, l) : ev.permit_issuer}`);
        if (ev.permit_scan_url) lines.push(`${l === 'pl' ? 'Skan pozwolenia' : (l === 'en' ? 'Permit scan' : 'Скан дозволу')}: ${ev.permit_scan_url}`);
      });
      marriages.forEach((m, idx) => {
        const mLbl = l === 'pl' ? 'Ślub' : (l === 'en' ? 'Marriage' : 'Шлюб');
        lines.push(`${mLbl}${marriages.length > 1 ? ` #${idx + 1}` : ''}: ${m.marriage_date || m.year || '—'} — ${trN(m.groom_name)} ${trS(m.groom_surname)} + ${trN(m.bride_name)} ${trS(m.bride_surname)} (${bkLbl} ${m.book || '—'}${m.page ? `, ${pgLbl} ${m.page}` : ''}, ID #${m.id})`);
        if (m.witnesses) lines.push(`${l === 'pl' ? 'Świadkowie ślubu' : (l === 'en' ? 'Marriage witnesses' : 'Свідки шлюбу')}: ${l !== 'ua' ? translitCyr(m.witnesses, l) : m.witnesses}`);
        if (m.scan_url) lines.push(`${l === 'pl' ? 'Skan ślubu' : (l === 'en' ? 'Marriage scan' : 'Скан шлюбу')}: ${m.scan_url}`);
      });
      const manualEvs = cpEvents.filter(ev => ev.event_type !== 'marriage_permit' && !ev.source_entry_id);
      manualEvs.forEach(ev => {
        const evNames = l === 'pl'
          ? { birth: 'Urodzenie', baptism: 'Chrzest', marriage: 'Ślub', death: 'Zgon', migration: 'Migracja', other: 'Wydarzenie' }
          : (l === 'en'
            ? { birth: 'Birth', baptism: 'Baptism', marriage: 'Marriage', death: 'Death', migration: 'Migration', other: 'Life event' }
            : { birth: 'Народження', baptism: 'Хрещення', marriage: 'Шлюб', death: 'Смерть', migration: 'Переїзд', other: 'Подія' });
        const dt = _fmtEventDateDisplay(ev.event_date || ev.event_year || '');
        const pl = ev.place ? `${trV(ev.place)}${ev.house ? `, ${hPref}${ev.house}` : ''}` : '';
        const sp = ev.spouse_name_resolved || (ev.spouse_person ? `${trN(ev.spouse_person.name)} ${trS(ev.spouse_person.surname)}`.trim() : '');
        const parts = [dt, sp, pl, ev.description].filter(Boolean).join(' · ');
        if (parts) lines.push(`${evNames[ev.event_type] || evNames.other}: ${parts}`);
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
      const cardId = cp?.id || (b ? b.id : (pd.entryId || ''));
      const cardUrl = cp?.id
        ? `https://kamiankavoloska.org/#/profile/person/${encodeURIComponent(cp.id)}`
        : (b ? `https://kamiankavoloska.org/s/person/${encodeURIComponent(b.id)}` : window.location.href);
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
      const type = evData?.type || 'birth';
      const r = evData?.record || {};
      const extra = _parseExtraJson(r.extra_json);
      const getEx = (...keys) => _getExtraVal(extra, ...keys);
      const _l = state.lang || 'ua';
      const _trN = v => (v && _l !== 'ua') ? translitCyr(v, _l, 'name') : (v || '');
      const _trS = v => (v && _l !== 'ua') ? translitCyr(v, _l, 'surname') : (v || '');
      const _trV = v => (v && _l !== 'ua') ? translitCyr(v, _l, 'village') : (v || '');
      const _origLbl = _l === 'pl' ? 'Oryginał:' : (_l === 'en' ? 'Original:' : 'Оригінал:');
      const _hShort = _l === 'pl' ? 'dom nr ' : (_l === 'en' ? 'house #' : 'буд. №');
      const _nee = _l === 'pl' ? 'z domu' : (_l === 'en' ? 'née' : 'з дому');
      const _and = _l === 'pl' ? 'i' : (_l === 'en' ? 'and' : 'та');
      const _fmtPlace = (v, house) => {
        const base = formatPlaceForMyHeritage(v, _l);
        return house ? `${base}, ${_hShort}${house}` : base;
      };
      const evUrl = `https://kamiankavoloska.org/s/event/${encodeURIComponent(type)}/${encodeURIComponent(r.id)}`;
      const rows = [];
      const noteLines = [_l === 'pl' ? 'Źródło: Portal genealogiczny Kamionka Wołoska (kamiankavoloska.org)' : (_l === 'en' ? 'Source: Kamianka Voloska Genealogy Portal (kamiankavoloska.org)' : "Джерело: Генеалогічний портал Кам'янка Волоська (kamiankavoloska.org)")];

      if (type === 'birth') {
        const fullName = `${_trN(r.name)} ${_trS(r.surname)}`.trim();
        const bGed = toGedcomDate(r.birth_date || r.year);
        const bapRaw = getEx('хрещ', 'bapt');
        const bapGed = bapRaw ? toGedcomDate(bapRaw) : '';
        const place = _fmtPlace(r.village, r.house);
        const godparents = getEx('хресн', 'кум');
        const father = [_trN(r.father_name), _trS(toMaleSurname(r.surname || ''))].filter(Boolean).join(' ');
        const mother = [_trN(r.mother_name), r.mother_maiden ? `(${_nee} ${_trS(r.mother_maiden)})` : ''].filter(Boolean).join(' ');

        rows.push({ label: _l === 'pl' ? 'Typ zdarzenia w MyHeritage' : (_l === 'en' ? 'MyHeritage event type' : 'Тип події в MyHeritage'), val: _l === 'pl' ? 'Urodzenie (Birth)' : (_l === 'en' ? 'Birth' : 'Народження (Birth)') });
        if (bGed) rows.push({ label: _l === 'pl' ? 'Data urodzenia (format MyHeritage)' : (_l === 'en' ? 'Birth date (MyHeritage format)' : 'Дата народження (формат MyHeritage)'), val: bGed, hint: r.birth_date && r.birth_date !== bGed ? `${_origLbl} ${r.birth_date}` : '' });
        if (bapGed) rows.push({ label: _l === 'pl' ? 'Data chrztu' : (_l === 'en' ? 'Baptism date' : 'Дата хрещення'), val: bapGed, hint: bapRaw !== bapGed ? `${_origLbl} ${bapRaw}` : '' });
        rows.push({ label: _l === 'pl' ? 'Miejsce urodzenia' : (_l === 'en' ? 'Place of birth' : 'Місце народження'), val: place });
        if (fullName) rows.push({ label: _l === 'pl' ? 'Imię i nazwisko dziecka' : (_l === 'en' ? 'Child full name' : "Ім'я та прізвище дитини"), val: fullName });
        if (father) rows.push({ label: _l === 'pl' ? 'Ojciec' : (_l === 'en' ? 'Father' : 'Батько'), val: father });
        if (mother) rows.push({ label: _l === 'pl' ? 'Matka' : (_l === 'en' ? 'Mother' : 'Мати'), val: mother });
        if (godparents) rows.push({ label: _l === 'pl' ? 'Rodzice chrzestni' : (_l === 'en' ? 'Godparents' : 'Хресні батьки'), val: _l !== 'ua' ? translitCyr(godparents, _l) : godparents });
        if (r.scan_url) rows.push({ label: _l === 'pl' ? 'Skan metryki' : (_l === 'en' ? 'Record scan URL' : 'Скан метрики'), val: r.scan_url });

        noteLines.push(`${_l === 'pl' ? 'Akt: Urodzenie' : (_l === 'en' ? 'Event: Birth' : 'Подія: Народження')} — ${fullName || '#' + r.id}`);
        if (r.birth_date || r.year) noteLines.push(`${_l === 'pl' ? 'Data urodzenia:' : (_l === 'en' ? 'Date of birth:' : 'Дата народження:')} ${r.birth_date || r.year}`);
        if (bapRaw) noteLines.push(`${_l === 'pl' ? 'Data chrztu:' : (_l === 'en' ? 'Date of baptism:' : 'Дата хрещення:')} ${bapRaw}`);
        if (r.village) noteLines.push(`${_l === 'pl' ? 'Miejsce:' : (_l === 'en' ? 'Place:' : 'Місце:')} ${_trV(r.village)}${r.house ? `, ${_hShort}${r.house}` : ''}`);
        if (father || mother) noteLines.push(`${_l === 'pl' ? 'Rodzice:' : (_l === 'en' ? 'Parents:' : 'Батьки:')} ${father || '—'} ${_and} ${mother || '—'}`);
        if (godparents) noteLines.push(`${_l === 'pl' ? 'Rodzice chrzestni:' : (_l === 'en' ? 'Godparents:' : 'Хресні батьки:')} ${_l !== 'ua' ? translitCyr(godparents, _l) : godparents}`);
        if (r.note) noteLines.push(`${_l === 'pl' ? 'Uwagi:' : (_l === 'en' ? 'Note:' : 'Примітка:')} ${r.note}`);
      } else if (type === 'marriage') {
        const groom = `${_trN(r.groom_name)} ${_trS(r.groom_surname)}`.trim();
        const bride = `${_trN(r.bride_name)} ${_trS(r.bride_surname)}`.trim();
        const mGed = toGedcomDate(r.marriage_date || r.year);
        const place = _fmtPlace(r.groom_village || r.bride_village, r.groom_house || r.bride_house);
        const ageWord = _l === 'pl' ? 'wiek' : (_l === 'en' ? 'age' : 'вік');
        rows.push({ label: _l === 'pl' ? 'Typ zdarzenia w MyHeritage' : (_l === 'en' ? 'MyHeritage event type' : 'Тип події в MyHeritage'), val: _l === 'pl' ? 'Małżeństwo (Marriage)' : (_l === 'en' ? 'Marriage' : 'Шлюб (Marriage)') });
        if (mGed) rows.push({ label: _l === 'pl' ? 'Data ślubu (format MyHeritage)' : (_l === 'en' ? 'Marriage date (MyHeritage format)' : 'Дата шлюбу (формат MyHeritage)'), val: mGed, hint: r.marriage_date && r.marriage_date !== mGed ? `${_origLbl} ${r.marriage_date}` : '' });
        rows.push({ label: _l === 'pl' ? 'Miejsce ślubu' : (_l === 'en' ? 'Place of marriage' : 'Місце шлюбу'), val: place });
        if (groom) rows.push({ label: _l === 'pl' ? 'Pan młody' : (_l === 'en' ? 'Groom' : 'Наречений'), val: groom, hint: [r.groom_age ? `${ageWord} ${r.groom_age}` : '', _trV(r.groom_village), r.groom_house ? `${_hShort}${r.groom_house}` : ''].filter(Boolean).join(' · ') });
        if (bride) rows.push({ label: _l === 'pl' ? 'Panna młoda' : (_l === 'en' ? 'Bride' : 'Наречена'), val: bride, hint: [r.bride_age ? `${ageWord} ${r.bride_age}` : '', _trV(r.bride_village), r.bride_house ? `${_hShort}${r.bride_house}` : ''].filter(Boolean).join(' · ') });
        if (r.witnesses) rows.push({ label: _l === 'pl' ? 'Świadkowie' : (_l === 'en' ? 'Witnesses' : 'Свідки'), val: _l !== 'ua' ? translitCyr(r.witnesses, _l) : r.witnesses });
        if (r.scan_url) rows.push({ label: _l === 'pl' ? 'Skan metryki' : (_l === 'en' ? 'Record scan URL' : 'Скан метрики'), val: r.scan_url });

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
        const place = _fmtPlace(r.village, r.house);
        const cause = getEx('причин', 'cause', 'хвороб');
        rows.push({ label: _l === 'pl' ? 'Typ zdarzenia w MyHeritage' : (_l === 'en' ? 'MyHeritage event type' : 'Тип події в MyHeritage'), val: _l === 'pl' ? 'Zgon (Death)' : (_l === 'en' ? 'Death' : 'Смерть (Death)') });
        if (dGed) rows.push({ label: _l === 'pl' ? 'Data zgonu (format MyHeritage)' : (_l === 'en' ? 'Death date (MyHeritage format)' : 'Дата смерті (формат MyHeritage)'), val: dGed, hint: r.death_date && r.death_date !== dGed ? `${_origLbl} ${r.death_date}` : '' });
        rows.push({ label: _l === 'pl' ? 'Miejsce zgonu' : (_l === 'en' ? 'Place of death' : 'Місце смерті'), val: place });
        if (r.age) rows.push({ label: _l === 'pl' ? 'Wiek w chwili śmierci' : (_l === 'en' ? 'Age at death' : 'Вік на момент смерті'), val: r.age });
        if (cause) rows.push({ label: _l === 'pl' ? 'Przyczyna zgonu' : (_l === 'en' ? 'Cause of death' : 'Причина смерті'), val: cause });
        if (fullName) rows.push({ label: _l === 'pl' ? 'Osoba' : (_l === 'en' ? 'Person' : 'Особа'), val: fullName });
        if (r.scan_url) rows.push({ label: _l === 'pl' ? 'Skan metryki' : (_l === 'en' ? 'Record scan URL' : 'Скан метрики'), val: r.scan_url });

        noteLines.push(`${_l === 'pl' ? 'Akt: Zgon' : (_l === 'en' ? 'Event: Death' : 'Подія: Смерть')} — ${fullName || '#' + r.id}`);
        if (r.death_date || r.year) noteLines.push(`${_l === 'pl' ? 'Data zgonu:' : (_l === 'en' ? 'Date of death:' : 'Дата смерті:')} ${r.death_date || r.year}`);
        if (r.age) noteLines.push(`${_l === 'pl' ? 'Wiek:' : (_l === 'en' ? 'Age:' : 'Вік:')} ${r.age}`);
        if (cause) noteLines.push(`${_l === 'pl' ? 'Przyczyna zgonu:' : (_l === 'en' ? 'Cause of death:' : 'Причина смерті:')} ${cause}`);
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
      const _l = state.lang || 'ua';
      const _copyLbl = _l === 'pl' ? 'Kopiuj' : (_l === 'en' ? 'Copy' : 'Копіювати');
      const _copiedLbl = _l === 'pl' ? '✓ Skopiowano' : (_l === 'en' ? '✓ Copied' : '✓ Скопійовано');
      const _copyNoteLbl = _l === 'pl' ? 'Kopiuj notatkę' : (_l === 'en' ? 'Copy note' : 'Копіювати нотатку');
      const _noteHdr = _l === 'pl' ? 'Gotowa notatka / Źródło dla zdarzenia w MyHeritage' : (_l === 'en' ? 'Ready-made note / Source for event in MyHeritage' : 'Готова нотатка / Джерело для події в MyHeritage');
      const _introHtml = _l === 'pl'
        ? 'Jeśli osoba jest już w Twoim drzewie w <strong>MyHeritage</strong>, otwórz jej kartę → <em>Dodaj fakt / zdarzenie</em> i skopiuj poniższe pola jednym kliknięciem. Daty są już w formacie MyHeritage (<code class="font-mono text-[11px]">DD MMM YYYY</code>).'
        : (_l === 'en'
          ? 'If the person is already in your <strong>MyHeritage</strong> tree, open their card → <em>Add fact / event</em> and copy the fields below with one click. Dates are already in MyHeritage format (<code class="font-mono text-[11px]">DD MMM YYYY</code>).'
          : 'Якщо особа вже є у вашому дереві на <strong>MyHeritage</strong>, відкрийте її картку → <em>Додати факт / подію</em> і скопіюйте поля нижче по одному кліку. Дати вже у форматі MyHeritage (<code class="font-mono text-[11px]">DD MMM YYYY</code>).');
      const { rows, note } = buildEventMyHeritagePayload(d);
      body.innerHTML = `
        <p class="text-xs text-muted leading-relaxed">${_introHtml}</p>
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
            <label class="text-[11px] font-semibold uppercase tracking-wide text-muted">${_noteHdr}</label>
            <button type="button" id="mh-copy-note-btn" class="px-3 py-1 rounded-lg bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">${_copyNoteLbl}</button>
          </div>
          <textarea id="mh-note-preview" readonly rows="6" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory/60 text-xs font-mono text-ink leading-relaxed focus:outline-none">${esc(note)}</textarea>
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
        await navigator.clipboard.writeText(note).catch(() => {});
        showToast(_l === 'pl' ? 'Skopiowano notatkę zdarzenia!' : (_l === 'en' ? 'Event note copied!' : 'Нотатку події з джерелом та сканом скопійовано!'));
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

    function buildPersonMyHeritageSections(pd, _ml) {
      const { display = {}, birth: b, marriages = [], deaths = [], graves = [], siblings = [], children = [], canonicalPerson: cp } = pd || {};
      const cpEvents = Array.isArray(cp?.events) ? cp.events : [];
      const _trN = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'name') : (v || '');
      const _trS = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'surname') : (v || '');
      const _trV = v => (v && _ml !== 'ua') ? translitCyr(v, _ml, 'village') : (v || '');
      const _trAge = a => (!a || _ml === 'ua') ? (a || '') : String(a)
        .replace(/(^|[\s\d])р\./gi, _ml === 'pl' ? '$1l.' : '$1yrs')
        .replace(/(^|[\s\d])міс\./gi, _ml === 'pl' ? '$1mies.' : '$1mos')
        .replace(/(^|[\s\d])дн\./gi, _ml === 'pl' ? '$1dni' : '$1days');
      const _origLbl = _ml === 'pl' ? 'Oryginał:' : (_ml === 'en' ? 'Original:' : 'Оригінал:');
      const _hShort = _ml === 'pl' ? 'dom nr ' : (_ml === 'en' ? 'house #' : 'буд. №');
      const _nee = _ml === 'pl' ? 'z domu' : (_ml === 'en' ? 'née' : 'з дому');
      const _and = _ml === 'pl' ? 'i' : (_ml === 'en' ? 'and' : 'та');
      const _bkLbl = _ml === 'pl' ? 'Ks.' : (_ml === 'en' ? 'Book' : 'Кн.');
      const _pgLbl = _ml === 'pl' ? 'str.' : (_ml === 'en' ? 'p.' : 'стор.');
      const _ageWord = _ml === 'pl' ? 'wiek' : (_ml === 'en' ? 'age' : 'вік');
      const _srcHeader = _ml === 'pl' ? 'Źródło: Portal genealogiczny Kamionka Wołoska (kamiankavoloska.org)' : (_ml === 'en' ? 'Source: Kamianka Voloska Genealogy Portal (kamiankavoloska.org)' : "Джерело: Генеалогічний портал Кам'янка Волоська (kamiankavoloska.org)");
      const _fmtPlace = (v, house) => {
        const base = formatPlaceForMyHeritage(v, _ml);
        return house ? `${base}, ${_hShort}${house}` : base;
      };
      const t = (ua, en, pl) => _ml === 'pl' ? pl : (_ml === 'en' ? en : ua);
      const sections = [];

      // 1. Основні дані особи
      const basicRows = [];
      if (display.name) basicRows.push({ label: t("Ім'я", 'First name', 'Imię'), val: _trN(display.name) });
      const baseSurname = cp?.person?.maiden_surname || display.surname || '';
      if (baseSurname) {
        basicRows.push({
          label: cp?.person?.maiden_surname && cp?.person?.married_surnames
            ? t('Прізвище (дівоче)', 'Maiden surname', 'Nazwisko panieńskie')
            : t('Прізвище', 'Surname', 'Nazwisko'),
          val: _trS(baseSurname)
        });
      }
      if (cp?.person?.married_surnames) {
        basicRows.push({
          label: t('Прізвище у шлюбі', 'Married surname', 'Nazwisko po ślubie'),
          val: _ml !== 'ua' ? translitCyr(cp.person.married_surnames, _ml, 'surname') : cp.person.married_surnames
        });
      }
      if (display.patronymic) {
        basicRows.push({ label: t('По батькові', 'Patronymic', 'Imię ojca'), val: _trN(display.patronymic) });
      }
      if (cp?.bioNote) {
        basicRows.push({ label: t('Біографічна примітка', 'Biography note', 'Notatka biograficzna'), val: cp.bioNote });
      }
      if (basicRows.length) {
        sections.push({
          id: 'mh-sec-basic',
          pill: t('Основне', 'Basic', 'Podstawowe'),
          title: t('Основні дані особи', 'Basic person info', 'Dane podstawowe'),
          icon: 'user',
          accent: 'text-ink',
          rows: basicRows
        });
      }

      // 2. Народження
      const bExtra = _parseExtraJson(b?.extra_json);
      const bapRaw = _getExtraVal(bExtra, 'хрещ', 'bapt');
      const bapEv = cpEvents.find(ev => ev.event_type === 'baptism');
      const manualBirthEv = !b ? cpEvents.find(ev => ev.event_type === 'birth') : null;
      const bRawDate = b?.birth_date || b?.year || manualBirthEv?.event_date || manualBirthEv?.event_year || display.birthDate || '';
      const bGed = toGedcomDate(bRawDate);
      const bVillage = b?.village || manualBirthEv?.place || display.village || '';
      const bHouse = b?.house || manualBirthEv?.house || display.house || '';
      const birthRows = [];
      if (bGed) birthRows.push({ label: t('Дата народження (формат MyHeritage)', 'Birth date (MyHeritage format)', 'Data urodzenia (format MyHeritage)'), val: bGed, hint: bRawDate && String(bRawDate) !== bGed ? `${_origLbl} ${_fmtEventDateDisplay(bRawDate)}` : '' });
      const bapDateStr = bapRaw || bapEv?.event_date || bapEv?.event_year || '';
      const bapGed = bapDateStr ? toGedcomDate(bapDateStr) : '';
      if (bapGed) birthRows.push({ label: t('Дата хрещення', 'Baptism date', 'Data chrztu'), val: bapGed, hint: String(bapDateStr) !== bapGed ? `${_origLbl} ${_fmtEventDateDisplay(bapDateStr)}` : '' });
      if (bVillage || bHouse) birthRows.push({ label: t('Місце народження', 'Place of birth', 'Miejsce urodzenia'), val: _fmtPlace(bVillage, bHouse) });
      if (b) {
        const father = [_trN(b.father_name), _trS(toMaleSurname(b.surname || ''))].filter(Boolean).join(' ');
        const mother = [_trN(b.mother_name), b.mother_maiden ? `(${_nee} ${_trS(b.mother_maiden)})` : ''].filter(Boolean).join(' ');
        if (father) birthRows.push({ label: t('Батько', 'Father', 'Ojciec'), val: father });
        if (mother) birthRows.push({ label: t('Мати', 'Mother', 'Matka'), val: mother });
        const fmtGp = (fn, mn, mm) => {
          const fStr = _trN(fn);
          const mStr = [_trN(mn), mm ? `(${_nee} ${_trS(mm)})` : ''].filter(Boolean).join(' ');
          return [fStr, mStr].filter(Boolean).join(` ${_and} `);
        };
        const gpPat = fmtGp(b.ff_name, b.fm_name, b.fm_maiden);
        const gpMat = fmtGp(b.mf_name, b.mm_name, b.mm_maiden);
        if (gpPat) birthRows.push({ label: t('Дід і баба по батькові', 'Paternal grandparents', 'Dziadkowie ze strony ojca'), val: gpPat });
        if (gpMat) birthRows.push({ label: t('Дід і баба по матері', 'Maternal grandparents', 'Dziadkowie ze strony matki'), val: gpMat });
        const godparents = _getExtraVal(bExtra, 'хресн', 'кум');
        if (godparents) birthRows.push({ label: t('Хресні батьки', 'Godparents', 'Rodzice chrzestni'), val: _ml !== 'ua' ? translitCyr(godparents, _ml) : godparents });
        if (b.note) birthRows.push({ label: t('Примітка народження', 'Birth note', 'Uwagi do urodzenia'), val: b.note });
        if (b.book || b.page || b.id) {
          birthRows.push({ label: t('Архівний запис', 'Archival reference', 'Wpis archiwalny'), val: `${_bkLbl} ${b.book || '—'}${b.page ? `, ${_pgLbl} ${b.page}` : ''} · #${b.id}` });
        }
        if (b.scan_url) birthRows.push({ label: t('Скан народження', 'Birth scan URL', 'Skan urodzenia'), val: b.scan_url });
      }
      if (birthRows.length) {
        const bNote = [_srcHeader, `${t('Подія: Народження', 'Event: Birth', 'Akt: Urodzenie')} — ${_trN(display.name)} ${_trS(baseSurname)}`.trim()];
        if (bRawDate) bNote.push(`${t('Дата народження:', 'Date of birth:', 'Data urodzenia:')} ${_fmtEventDateDisplay(bRawDate)}`);
        if (bVillage) bNote.push(`${t('Місце:', 'Place:', 'Miejsce:')} ${_trV(bVillage)}${bHouse ? `, ${_hShort}${bHouse}` : ''}`);
        if (b?.book || b?.id) bNote.push(`${t('Архівний запис:', 'Archival record:', 'Wpis archiwalny:')} ${_bkLbl} ${b.book || '—'}${b.page ? `, ${_pgLbl} ${b.page}` : ''} · #${b.id}`);
        if (b?.scan_url) bNote.push(`${t('Скан метрики:', 'Record scan:', 'Skan metryki:')} ${b.scan_url}`);
        sections.push({
          id: 'mh-sec-birth',
          pill: t('Народження', 'Birth', 'Urodzenie'),
          title: t('Народження', 'Birth', 'Urodzenie'),
          icon: 'baby',
          accent: 'text-sage',
          rows: birthRows,
          note: bNote.join('\n')
        });
      }

      // 3. Дозволи поміщика на шлюб (marriage_permit)
      const permitEvs = cpEvents.filter(ev => ev.event_type === 'marriage_permit');
      permitEvs.forEach((ev, idx) => {
        const pRows = [];
        const pRawDate = ev.event_date || ev.event_year || '';
        const pGed = toGedcomDate(pRawDate);
        if (pGed) pRows.push({ label: t('Дата дозволу (формат MyHeritage)', 'Permit date (MyHeritage format)', 'Data pozwolenia (format MyHeritage)'), val: pGed, hint: pRawDate && String(pRawDate) !== pGed ? `${_origLbl} ${_fmtEventDateDisplay(pRawDate)}` : '' });
        const pVillage = ev.permit_groom_village || ev.permit_bride_village || ev.place || '';
        const pHouse = ev.permit_groom_house || ev.permit_bride_house || ev.house || '';
        if (pVillage || pHouse) pRows.push({ label: t('Місце', 'Place', 'Miejsce'), val: _fmtPlace(pVillage, pHouse) });
        const gFull = `${_trN(ev.permit_groom_name)} ${_trS(ev.permit_groom_surname)}`.trim();
        const bFull = `${_trN(ev.permit_bride_name)} ${_trS(ev.permit_bride_surname)}`.trim();
        if (gFull) {
          pRows.push({
            label: t('Наречений (за дозволом)', 'Groom (per permit)', 'Pan młody (wg pozwolenia)'),
            val: gFull,
            hint: [ev.permit_groom_status || '', _trV(ev.permit_groom_village), ev.permit_groom_house ? `${_hShort}${ev.permit_groom_house}` : ''].filter(Boolean).join(' · ')
          });
        }
        if (bFull) {
          pRows.push({
            label: t('Наречена (за дозволом)', 'Bride (per permit)', 'Panna młoda (wg pozwolenia)'),
            val: bFull,
            hint: [ev.permit_bride_status || '', _trV(ev.permit_bride_village), ev.permit_bride_house ? `${_hShort}${ev.permit_bride_house}` : ''].filter(Boolean).join(' · ')
          });
        }
        if (ev.permit_issuer) {
          pRows.push({ label: t('Видавник дозволу', 'Permit issuer', 'Wystawca pozwolenia'), val: _ml !== 'ua' ? translitCyr(ev.permit_issuer, _ml) : ev.permit_issuer });
        }
        if (ev.description && !(gFull && bFull)) {
          pRows.push({ label: t('Опис', 'Description', 'Opis'), val: ev.description });
        }
        const pRef = `${t('ЛМУМ, шифр Рл 709', 'LMUM, Call No. Rl 709', 'LMUM, sygn. Rl 709')}${ev.source_entry_id ? ` · ${ev.source_entry_id}` : ''}`;
        pRows.push({ label: t('Архівний шифр', 'Archival reference', 'Sygnatura archiwalna'), val: pRef });
        if (ev.permit_scan_url) {
          pRows.push({ label: t('Скан дозволу на шлюб', 'Permit scan URL', 'Skan pozwolenia'), val: ev.permit_scan_url });
        }
        const pNote = [
          _srcHeader,
          `${t('Подія: Дозвіл поміщика на шлюб', 'Event: Landlord marriage permit', 'Akt: Pozwolenie na ślub')}${gFull && bFull ? ` — ${gFull} + ${bFull}` : ''}`,
          pRawDate ? `${t('Дата дозволу:', 'Permit date:', 'Data pozwolenia:')} ${_fmtEventDateDisplay(pRawDate)}` : '',
          gFull ? `${t('Наречений:', 'Groom:', 'Pan młody:')} ${gFull}${ev.permit_groom_village ? `, ${_trV(ev.permit_groom_village)}` : ''}${ev.permit_groom_house ? `, ${_hShort}${ev.permit_groom_house}` : ''}` : '',
          bFull ? `${t('Наречена:', 'Bride:', 'Panna młoda:')} ${bFull}${ev.permit_bride_village ? `, ${_trV(ev.permit_bride_village)}` : ''}${ev.permit_bride_house ? `, ${_hShort}${ev.permit_bride_house}` : ''}` : '',
          ev.permit_issuer ? `${t('Видавник:', 'Issuer:', 'Wystawca:')} ${_ml !== 'ua' ? translitCyr(ev.permit_issuer, _ml) : ev.permit_issuer}` : '',
          `${t('Джерело:', 'Source:', 'Źródło:')} ${pRef}`,
          ev.permit_scan_url ? `${t('Скан дозволу:', 'Permit scan:', 'Skan pozwolenia:')} ${ev.permit_scan_url}` : ''
        ].filter(Boolean).join('\n');
        sections.push({
          id: `mh-sec-permit-${idx}`,
          pill: permitEvs.length > 1 ? `${t('Дозвіл', 'Permit', 'Pozwolenie')} #${idx + 1}` : t('Дозвіл на шлюб', 'Marriage permit', 'Pozwolenie na ślub'),
          title: `${t('Дозвіл на шлюб', 'Marriage permit', 'Pozwolenie na ślub')}${permitEvs.length > 1 ? ` #${idx + 1}` : ''}`,
          icon: 'scroll-text',
          accent: 'text-ochre',
          rows: pRows,
          note: pNote
        });
      });

      // 4. Шлюби (метричні + ручні)
      marriages.forEach((m, idx) => {
        const mRows = [];
        const mRawDate = m.marriage_date || m.year || '';
        const mGed = toGedcomDate(mRawDate);
        const groom = `${_trN(m.groom_name)} ${_trS(m.groom_surname)}`.trim();
        const bride = `${_trN(m.bride_name)} ${_trS(m.bride_surname)}`.trim();
        if (mGed) mRows.push({ label: t('Дата шлюбу (формат MyHeritage)', 'Marriage date (MyHeritage format)', 'Data ślubu (format MyHeritage)'), val: mGed, hint: mRawDate && String(mRawDate) !== mGed ? `${_origLbl} ${mRawDate}` : '' });
        const mPlace = _fmtPlace(m.groom_village || m.bride_village, m.groom_house || m.bride_house);
        mRows.push({ label: t('Місце шлюбу', 'Place of marriage', 'Miejsce ślubu'), val: mPlace });
        if (groom) mRows.push({ label: t('Наречений', 'Groom', 'Pan młody'), val: groom, hint: [m.groom_age ? `${_ageWord} ${m.groom_age}` : '', _trV(m.groom_village), m.groom_house ? `${_hShort}${m.groom_house}` : ''].filter(Boolean).join(' · ') });
        if (m.groom_father_name || m.groom_mother_name) {
          mRows.push({ label: t('Батьки нареченого', "Groom's parents", 'Rodzice pana młodego'), val: `${_trN(m.groom_father_name) || '—'} ${_and} ${_trN(m.groom_mother_name) || '—'}${m.groom_mother_maiden ? ` (${_nee} ${_trS(m.groom_mother_maiden)})` : ''}` });
        }
        if (bride) mRows.push({ label: t('Наречена', 'Bride', 'Panna młoda'), val: bride, hint: [m.bride_age ? `${_ageWord} ${m.bride_age}` : '', _trV(m.bride_village), m.bride_house ? `${_hShort}${m.bride_house}` : ''].filter(Boolean).join(' · ') });
        if (m.bride_father_name || m.bride_mother_name) {
          mRows.push({ label: t('Батьки нареченої', "Bride's parents", 'Rodzice panny młodej'), val: `${_trN(m.bride_father_name) || '—'} ${_and} ${_trN(m.bride_mother_name) || '—'}${m.bride_mother_maiden ? ` (${_nee} ${_trS(m.bride_mother_maiden)})` : ''}` });
        }
        if (m.witnesses) mRows.push({ label: t('Свідки', 'Witnesses', 'Świadkowie'), val: _ml !== 'ua' ? translitCyr(m.witnesses, _ml) : m.witnesses });
        if (m.note) mRows.push({ label: t('Примітка шлюбу', 'Marriage note', 'Uwagi do ślubu'), val: m.note });
        if (m.book || m.page || m.id) {
          mRows.push({ label: t('Архівний запис', 'Archival reference', 'Wpis archiwalny'), val: `${_bkLbl} ${m.book || '—'}${m.page ? `, ${_pgLbl} ${m.page}` : ''} · #${m.id}` });
        }
        if (m.scan_url) mRows.push({ label: t('Скан шлюбу', 'Marriage scan URL', 'Skan ślubu'), val: m.scan_url });

        const mNote = [
          _srcHeader,
          `${t('Подія: Шлюб', 'Event: Marriage', 'Akt: Małżeństwo')} — ${groom} + ${bride}`,
          mRawDate ? `${t('Дата шлюбу:', 'Marriage date:', 'Data ślubu:')} ${mRawDate}` : '',
          groom ? `${t('Наречений:', 'Groom:', 'Pan młody:')} ${groom}${m.groom_age ? `, ${_ageWord}: ${m.groom_age}` : ''}${m.groom_village ? `, ${_trV(m.groom_village)}` : ''}${m.groom_house ? `, ${_hShort}${m.groom_house}` : ''}` : '',
          bride ? `${t('Наречена:', 'Bride:', 'Panna młoda:')} ${bride}${m.bride_age ? `, ${_ageWord}: ${m.bride_age}` : ''}${m.bride_village ? `, ${_trV(m.bride_village)}` : ''}${m.bride_house ? `, ${_hShort}${m.bride_house}` : ''}` : '',
          m.witnesses ? `${t('Свідки:', 'Witnesses:', 'Świadkowie:')} ${_ml !== 'ua' ? translitCyr(m.witnesses, _ml) : m.witnesses}` : '',
          (m.book || m.id) ? `${t('Архівний запис:', 'Archival record:', 'Wpis archiwalny:')} ${_bkLbl} ${m.book || '—'}${m.page ? `, ${_pgLbl} ${m.page}` : ''} · #${m.id}` : '',
          m.scan_url ? `${t('Скан метрики:', 'Record scan:', 'Skan metryki:')} ${m.scan_url}` : ''
        ].filter(Boolean).join('\n');

        sections.push({
          id: `mh-sec-marr-${idx}`,
          pill: marriages.length > 1 ? `${t('Шлюб', 'Marriage', 'Ślub')} #${idx + 1}` : t('Шлюб', 'Marriage', 'Ślub'),
          title: `${t('Шлюб', 'Marriage', 'Ślub')}${marriages.length > 1 ? ` #${idx + 1}` : ''}${m.year ? ` (${m.year})` : ''}`,
          icon: 'heart',
          accent: 'text-burgundy',
          rows: mRows,
          note: mNote
        });
      });

      // Ручні шлюби з canonicalPerson.events (без метричного source_entry_id)
      const manualMarrs = cpEvents.filter(ev => ev.event_type === 'marriage' && !ev.source_entry_id);
      manualMarrs.forEach((ev, idx) => {
        const mrRows = [];
        const rawDt = ev.event_date || ev.event_year || '';
        const gedDt = toGedcomDate(rawDt);
        const spName = ev.spouse_name_resolved || (ev.spouse_person ? `${_trN(ev.spouse_person.name)} ${_trS(ev.spouse_person.surname)}`.trim() : '');
        if (gedDt) mrRows.push({ label: t('Дата шлюбу (формат MyHeritage)', 'Marriage date (MyHeritage format)', 'Data ślubu (format MyHeritage)'), val: gedDt, hint: rawDt && String(rawDt) !== gedDt ? `${_origLbl} ${_fmtEventDateDisplay(rawDt)}` : '' });
        if (ev.place || ev.house) mrRows.push({ label: t('Місце шлюбу', 'Place of marriage', 'Miejsce ślubu'), val: _fmtPlace(ev.place, ev.house) });
        if (spName) mrRows.push({ label: t('Подружжя', 'Spouse', 'Małżonek'), val: spName });
        if (ev.description) mrRows.push({ label: t('Опис / примітка', 'Description / note', 'Opis / uwagi'), val: ev.description });
        if (mrRows.length) {
          sections.push({
            id: `mh-sec-mmarr-${idx}`,
            pill: t('Шлюб (вручну)', 'Marriage (manual)', 'Ślub (ręczny)'),
            title: `${t('Шлюб (внесено вручну)', 'Marriage (manual)', 'Ślub (wpis ręczny)')}${ev.event_year ? ` (${ev.event_year})` : ''}`,
            icon: 'heart',
            accent: 'text-burgundy',
            rows: mrRows
          });
        }
      });

      // 5. Інші події життя (переїзд, інші ручні події)
      const otherEvs = cpEvents.filter(ev => ['migration', 'other'].includes(ev.event_type));
      otherEvs.forEach((ev, idx) => {
        const oRows = [];
        const rawDt = ev.event_date || ev.event_year || '';
        const gedDt = toGedcomDate(rawDt);
        if (gedDt) oRows.push({ label: t('Дата події', 'Event date', 'Data zdarzenia'), val: gedDt, hint: rawDt && String(rawDt) !== gedDt ? `${_origLbl} ${_fmtEventDateDisplay(rawDt)}` : '' });
        if (ev.place || ev.house) oRows.push({ label: t('Місце події', 'Event place', 'Miejsce zdarzenia'), val: _fmtPlace(ev.place, ev.house) });
        if (ev.description) oRows.push({ label: t('Опис події', 'Event description', 'Opis zdarzenia'), val: ev.description });
        if (oRows.length) {
          const evLbl = ev.event_type === 'migration' ? t('Переїзд', 'Migration', 'Migracja') : t('Подія життя', 'Life event', 'Wydarzenie');
          sections.push({
            id: `mh-sec-other-${idx}`,
            pill: evLbl,
            title: `${evLbl}${ev.event_year ? ` (${ev.event_year})` : ''}`,
            icon: ev.event_type === 'migration' ? 'map-pin' : 'bookmark',
            accent: 'text-ochre',
            rows: oRows
          });
        }
      });

      // 6. Смерть
      const deathList = deaths.length ? deaths : (cpEvents.filter(ev => ev.event_type === 'death').map(ev => ({
        death_date: ev.event_date,
        year: ev.event_year,
        village: ev.place,
        house: ev.house,
        note: ev.description
      })));
      deathList.forEach((d, idx) => {
        const dRows = [];
        const dExtra = _parseExtraJson(d.extra_json);
        const dRawDate = d.death_date || d.year || '';
        const dGed = toGedcomDate(dRawDate);
        if (dGed) dRows.push({ label: t('Дата смерті (формат MyHeritage)', 'Death date (MyHeritage format)', 'Data zgonu (format MyHeritage)'), val: dGed, hint: dRawDate && String(dRawDate) !== dGed ? `${_origLbl} ${_fmtEventDateDisplay(dRawDate)}` : '' });
        if (d.village || d.house) dRows.push({ label: t('Місце смерті', 'Place of death', 'Miejsce zgonu'), val: _fmtPlace(d.village, d.house) });
        if (d.age) dRows.push({ label: t('Вік на момент смерті', 'Age at death', 'Wiek w chwili śmierci'), val: _trAge(d.age) });
        const cause = _getExtraVal(dExtra, 'причин', 'cause', 'хвороб');
        if (cause) dRows.push({ label: t('Причина смерті', 'Cause of death', 'Przyczyna zgonu'), val: cause });
        if (d.note) dRows.push({ label: t('Примітка смерті', 'Death note', 'Uwagi do zgonu'), val: d.note });
        if (d.book || d.page || d.id) {
          dRows.push({ label: t('Архівний запис', 'Archival reference', 'Wpis archiwalny'), val: `${_bkLbl} ${d.book || '—'}${d.page ? `, ${_pgLbl} ${d.page}` : ''} · #${d.id}` });
        }
        if (d.scan_url) dRows.push({ label: t('Скан смерті', 'Death scan URL', 'Skan zgonu'), val: d.scan_url });

        const dNote = [
          _srcHeader,
          `${t('Подія: Смерть', 'Event: Death', 'Akt: Zgon')} — ${_trN(display.name)} ${_trS(display.surname)}`.trim(),
          dRawDate ? `${t('Дата смерті:', 'Date of death:', 'Data zgonu:')} ${_fmtEventDateDisplay(dRawDate)}` : '',
          d.age ? `${t('Вік:', 'Age:', 'Wiek:')} ${_trAge(d.age)}` : '',
          cause ? `${t('Причина смерті:', 'Cause of death:', 'Przyczyna zgonu:')} ${cause}` : '',
          d.village ? `${t('Місце:', 'Place:', 'Miejsce:')} ${_trV(d.village)}${d.house ? `, ${_hShort}${d.house}` : ''}` : '',
          (d.book || d.id) ? `${t('Архівний запис:', 'Archival record:', 'Wpis archiwalny:')} ${_bkLbl} ${d.book || '—'}${d.page ? `, ${_pgLbl} ${d.page}` : ''} · #${d.id}` : '',
          d.scan_url ? `${t('Скан метрики:', 'Record scan:', 'Skan metryki:')} ${d.scan_url}` : ''
        ].filter(Boolean).join('\n');

        if (dRows.length) {
          sections.push({
            id: `mh-sec-death-${idx}`,
            pill: deathList.length > 1 ? `${t('Смерть', 'Death', 'Zgon')} #${idx + 1}` : t('Смерть', 'Death', 'Zgon'),
            title: `${t('Смерть', 'Death', 'Zgon')}${deathList.length > 1 ? ` #${idx + 1}` : ''}${d.year ? ` (${d.year})` : ''}`,
            icon: 'flower-2',
            accent: 'text-ink',
            rows: dRows,
            note: dNote
          });
        }
      });

      // 7. Пам'ятник / Поховання
      graves.forEach((g, idx) => {
        const gRows = [];
        if (g.cemetery) gRows.push({ label: t('Цвинтар', 'Cemetery', 'Cmentarz'), val: _trV(g.cemetery) });
        if (g.birth_date || g.death_date) gRows.push({ label: t("Дати на пам'ятнику", 'Gravestone dates', 'Daty na nagrobku'), val: `${g.birth_date || '?'} — ${g.death_date || '?'}` });
        if (g.note) gRows.push({ label: t('Напис / примітка', 'Inscription / note', 'Napis / uwagi'), val: g.note });
        if (g.photo_url) gRows.push({ label: t("Фото пам'ятника", 'Gravestone photo URL', 'Zdjęcie nagrobka'), val: g.photo_url });
        if (gRows.length) {
          sections.push({
            id: `mh-sec-grave-${idx}`,
            pill: t("Пам'ятник", 'Gravestone', 'Nagrobek'),
            title: `${t("Пам'ятник / Поховання", 'Gravestone / Burial', 'Nagrobek / Pochówek')}${graves.length > 1 ? ` #${idx + 1}` : ''}`,
            icon: 'landmark',
            accent: 'text-muted',
            rows: gRows
          });
        }
      });

      // 8. Родина (діти, брати й сестри)
      const famRows = [];
      if (children.length) {
        famRows.push({
          label: `${t('Діти', 'Children', 'Dzieci')} (${children.length})`,
          val: children.map(c => `${_trN(c.name)} ${_trS(c.surname)} (${c.birth_date || c.year || '?'})`).join('; ')
        });
      }
      if (siblings.length) {
        famRows.push({
          label: `${t('Брати й сестри', 'Siblings', 'Rodzeństwo')} (${siblings.length})`,
          val: siblings.map(s => `${_trN(s.name)} ${_trS(s.surname)} (${s.birth_date || s.year || '?'})`).join('; ')
        });
      }
      if (famRows.length) {
        sections.push({
          id: 'mh-sec-family',
          pill: t('Родина', 'Family', 'Rodzina'),
          title: t('Родина', 'Family', 'Rodzina'),
          icon: 'users',
          accent: 'text-sage',
          rows: famRows
        });
      }

      return sections;
    }

    function renderMyHeritageModalBody() {
      const body = document.getElementById('mh-body');
      const pd = state.personData;
      if (!body || !pd || !pd.display) return;
      const { display, birth: b, marriages = [], children = [] } = pd;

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
      const _copyLbl = _ml === 'pl' ? 'Kopiuj' : (_ml === 'en' ? 'Copy' : 'Копіювати');
      const _copiedLbl = _ml === 'pl' ? '✓ Skopiowano' : (_ml === 'en' ? '✓ Copied' : '✓ Скопійовано');
      const _secNoteLbl = _ml === 'pl' ? 'Kopiuj notatkę' : (_ml === 'en' ? 'Copy note' : 'Нотатка');

      if (activeMhTab === 'copy') {
        const sections = buildPersonMyHeritageSections(pd, _ml);
        const flatRows = [];
        const secNotes = {};
        sections.forEach(sec => {
          sec._indexedRows = sec.rows.map(r => {
            const idx = flatRows.length;
            flatRows.push(r);
            return { ...r, _idx: idx };
          });
          if (sec.note) secNotes[sec.id] = sec.note;
        });

        const sourceNote = buildPersonSourceNote(pd, _ml);
        const introHtml = _ml === 'pl'
          ? 'Wszystkie pola i wydarzenia z karty osoby — kopiuj jednym kliknięciem do <strong>MyHeritage</strong>. Daty są już w formacie <code class="font-mono text-[11px]">DD MMM YYYY</code>.'
          : (_ml === 'en'
            ? 'All fields and events from this person card — copy with one click into <strong>MyHeritage</strong>. Dates are already formatted as <code class="font-mono text-[11px]">DD MMM YYYY</code>.'
            : 'Усі поля та події з картки особи — копіюйте одним кліком у <strong>MyHeritage</strong>. Дати вже у форматі <code class="font-mono text-[11px]">DD MMM YYYY</code>.');
        const noteLabel = _ml === 'pl'
          ? 'Gotowa notatka zbiorcza / Źródło (do sekcji Biografia lub Źródła)'
          : (_ml === 'en'
            ? 'Full summary note / Source (for Biography or Sources)'
            : 'Зведена нотатка / Джерело для всієї особи (Біографія або Джерела)');
        const copyNoteLbl = _ml === 'pl' ? 'Kopiuj notatkę' : (_ml === 'en' ? 'Copy note' : 'Копіювати нотатку');
        const notePillLbl = _ml === 'pl' ? 'Notatka' : (_ml === 'en' ? 'Summary note' : 'Зведена нотатка');

        body.innerHTML = `
          <p class="text-xs text-muted leading-relaxed">${introHtml}</p>
          ${sections.length > 1 ? `
            <div class="flex flex-wrap gap-1.5">
              ${sections.map(sec => `
                <button type="button" data-mh-jump="${sec.id}" class="mh-jump-pill px-2.5 py-1 rounded-full bg-ivory border border-borderwarm text-[11px] font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">${esc(sec.pill)}</button>
              `).join('')}
              <button type="button" data-mh-jump="mh-sec-summary-note" class="mh-jump-pill px-2.5 py-1 rounded-full bg-burgundy/10 border border-burgundy/25 text-[11px] font-semibold text-burgundy hover:bg-burgundy hover:text-white transition-colors">${notePillLbl}</button>
            </div>
          ` : ''}
          <div class="space-y-3.5">
            ${sections.map(sec => `
              <div id="${sec.id}" class="rounded-2xl border border-borderwarm bg-white overflow-hidden">
                <div class="px-3.5 py-2 bg-ivory/75 border-b border-borderwarm flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <i data-lucide="${sec.icon}" class="w-3.5 h-3.5 shrink-0 ${sec.accent || 'text-ink'}"></i>
                    <span class="text-xs font-bold text-ink truncate">${esc(sec.title)}</span>
                    <span class="px-1.5 py-0.5 rounded-full bg-white border border-borderwarm text-[10px] font-semibold text-muted">${sec._indexedRows.length}</span>
                  </div>
                  ${sec.note ? `<button type="button" data-mh-sec-note="${sec.id}" class="mh-copy-sec-note-btn shrink-0 px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-[11px] font-semibold text-burgundy hover:bg-burgundy hover:text-white transition-colors">${_secNoteLbl}</button>` : ''}
                </div>
                <div class="p-2.5 space-y-1.5">
                  ${sec._indexedRows.map(r => `
                    <div class="flex items-center justify-between gap-2 rounded-xl border border-borderwarm/70 bg-parchment/45 px-3 py-2">
                      <div class="min-w-0">
                        <p class="text-[10px] font-semibold uppercase tracking-wide text-muted">${esc(r.label)}</p>
                        <p class="text-sm font-semibold text-ink break-words">${esc(r.val)}</p>
                        ${r.hint ? `<p class="text-[11px] text-muted">${esc(r.hint)}</p>` : ''}
                      </div>
                      <button type="button" data-mh-copy="${r._idx}" class="mh-copy-field-btn shrink-0 px-3 py-1.5 rounded-lg bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">${_copyLbl}</button>
                    </div>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>
          <div id="mh-sec-summary-note" class="space-y-1.5 pt-1">
            <div class="flex items-center justify-between gap-2">
              <label class="text-[11px] font-semibold uppercase tracking-wide text-muted">${noteLabel}</label>
              <button type="button" id="mh-copy-note-btn" class="px-3 py-1 rounded-lg bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">${copyNoteLbl}</button>
            </div>
            <textarea id="mh-note-preview" readonly rows="6" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-ivory/60 text-xs font-mono text-ink leading-relaxed focus:outline-none">${esc(sourceNote)}</textarea>
          </div>
        `;
        body.querySelectorAll('.mh-jump-pill').forEach(btn => btn.addEventListener('click', () => {
          const target = document.getElementById(btn.dataset.mhJump);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));
        body.querySelectorAll('.mh-copy-field-btn').forEach(btn => btn.addEventListener('click', async () => {
          const item = flatRows[Number(btn.dataset.mhCopy)];
          if (!item) return;
          await navigator.clipboard.writeText(item.val).catch(() => {});
          btn.textContent = _copiedLbl;
          btn.classList.add('border-sage', 'text-sage');
          setTimeout(() => { btn.textContent = _copyLbl; btn.classList.remove('border-sage', 'text-sage'); }, 1500);
        }));
        body.querySelectorAll('.mh-copy-sec-note-btn').forEach(btn => btn.addEventListener('click', async () => {
          const txt = secNotes[btn.dataset.mhSecNote];
          if (!txt) return;
          await navigator.clipboard.writeText(txt).catch(() => {});
          btn.textContent = _copiedLbl;
          setTimeout(() => { btn.textContent = _secNoteLbl; }, 1500);
        }));
        document.getElementById('mh-copy-note-btn')?.addEventListener('click', async () => {
          await navigator.clipboard.writeText(sourceNote).catch(() => {});
          showToast(_ml === 'pl' ? 'Skopiowano notatkę ze źródłami i skanami!' : (_ml === 'en' ? 'Summary note with sources copied!' : 'Нотатку з джерелами та сканами скопійовано!'));
        });
      } else {
        const relCount = (b && (b.father_name || b.mother_name) ? 1 : 0) + marriages.length + children.length;
        const gedTitle = _ml === 'pl' ? 'Standardowy plik GEDCOM 5.5.1 (UTF-8)' : (_ml === 'en' ? 'Standard GEDCOM 5.5.1 file (UTF-8)' : 'Стандартний файл GEDCOM 5.5.1 (UTF-8)');
        const gedDesc = _ml === 'pl'
          ? 'Odpowiedni do importu w <strong>MyHeritage Family Tree Builder</strong> (menu <em>Plik → Importuj GEDCOM</em>), <strong>Gramps</strong>, <strong>Family Tree Maker</strong>, <strong>RootsMagic</strong> i <strong>Ahnenblatt</strong>. Zawiera daty, miejsca, powiązania rodzinne i pełne linki do skanów archiwalnych w wybranym języku.'
          : (_ml === 'en'
            ? 'Suitable for import into <strong>MyHeritage Family Tree Builder</strong> (menu <em>File → Import GEDCOM</em>), <strong>Gramps</strong>, <strong>Family Tree Maker</strong>, <strong>RootsMagic</strong>, and <strong>Ahnenblatt</strong>. Includes dates, places, family links, and full archival scan URLs in your selected language.'
            : 'Підходить для імпорту в <strong>MyHeritage Family Tree Builder</strong> (меню <em>Файл → Імпорт GEDCOM</em>), <strong>Gramps</strong>, <strong>Family Tree Maker</strong>, <strong>RootsMagic</strong> та <strong>Ahnenblatt</strong>. Містить дати, місця, родинні зв\'язки та повні посилання на архівні скани.');
        const singleTitle = _ml === 'pl' ? 'Tylko ta osoba' : (_ml === 'en' ? 'This person only' : 'Тільки ця особа');
        const singleDesc = _ml === 'pl' ? '1 profil (INDI) z datami, miejscami i pełną notatką źródłową.' : (_ml === 'en' ? '1 profile (INDI) with dates, places, and full source note.' : '1 профіль (INDI) з датами, місцями та повною нотаткою джерел.');
        const famTitle = _ml === 'pl' ? 'Osoba + rodzina' : (_ml === 'en' ? 'Person + family' : 'Особа + родина');
        const famDesc = _ml === 'pl' ? `Zawiera rodziców, małżonków i dzieci (${relCount} powiązań).` : (_ml === 'en' ? `Includes parents, spouses, and children (${relCount} links).` : `Включає батьків, подружжя та дітей (${relCount} зв'язків).`);
        const webTip = _ml === 'pl' ? 'Wskazówka: aby dodać jedną osobę do istniejącego drzewa w wersji webowej MyHeritage, wygodniej użyć pierwszej zakładki.' : (_ml === 'en' ? 'Tip: to add one person to an existing tree in web MyHeritage, the first tab is faster.' : 'Порада: щоб додати одну особу до наявного дерева у веб-версії MyHeritage, зручніше скористатися першою вкладкою.');
        body.innerHTML = `
          <div class="rounded-2xl border border-borderwarm bg-parchment/50 p-4 space-y-2">
            <p class="text-sm font-bold text-ink">${gedTitle}</p>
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
          showToast(_ml === 'pl' ? 'Pobrano plik GEDCOM (.ged)!' : (_ml === 'en' ? 'GEDCOM (.ged) file downloaded!' : 'Файл GEDCOM (.ged) завантажено!'));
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
