// Marriage Permits (ЛМУМ, шифр Рл 709, 1806–1844) UI module for kamiankavoloska.org
(function () {
  'use strict';

  const permitCache = new Map();
  let permitState = {
    surnames: [],
    names: [],
    villages: [],
    mode: 'variants',
    q: '',
    father: '',
    yearFrom: '',
    yearTo: '',
    facet: 'all',
    docType: 'all',
    showAdv: false,
    page: 1,
    pageSize: 25,
    data: null,
    facets: { surnames: [], names: [], villages: [], total: 490, unlinked: 0, doc_types: {}, tags: {} },
    openOriginals: {},
    reqSeq: 0,
    detailReqSeq: 0
  };

  function getLang() {
    const raw = (typeof window.kvGetLang === 'function' ? window.kvGetLang() : (window.state && window.state.lang)) || 'ua';
    return raw === 'en' ? 'en' : (raw === 'pl' ? 'pl' : 'ua');
  }

  function pEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtPermitDate(rawDate, fallbackYear) {
    const s = String(rawDate || '').trim();
    if (!s) return fallbackYear ? String(fallbackYear) : '—';
    const mFull = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (mFull) return `${mFull[3]}.${mFull[2]}.${mFull[1]}`;
    const mYm = s.match(/^(\d{4})-(\d{2})$/);
    if (mYm) return `${mYm[2]}.${mYm[1]}`;
    return s;
  }

  function pTr(ua, en, pl) {
    const l = getLang();
    if (l === 'en') return en;
    if (l === 'pl') return pl;
    return ua;
  }

  function pTranslit(val, prefer) {
    const s = String(val == null ? '' : val);
    const l = getLang();
    if (!s || l === 'ua') return s;
    if (typeof window.translitCyr === 'function') {
      return window.translitCyr(s, l, prefer || 'any');
    }
    return s;
  }

  function pName(val) {
    return pTranslit(val, 'name');
  }

  function pSurname(val) {
    return pTranslit(val, 'surname');
  }

  function pVillage(val) {
    return pTranslit(val, 'village');
  }

  function pFullName(name, surname) {
    return [pName(name), pSurname(surname)].filter(Boolean).join(' ');
  }

  function pFather(val) {
    const raw = String(val == null ? '' : val).trim();
    const l = getLang();
    if (!raw || l === 'ua') return raw;
    let s = raw;
    const reps = l === 'pl'
      ? [
          [/(^|[\s(])пок\./gi, '$1zm.'],
          [/покійного/gi, 'zmarłego'],
          [/покійний/gi, 'zmarły'],
          [/чоловік/gi, 'mąż'],
          [/перекреслено/gi, 'przekreślone'],
          [/прийомний/gi, 'przybrany'],
          [/вітчим/gi, 'ojczym'],
          [/мати/gi, 'matka'],
          [/невідомо/gi, 'nieznany']
        ]
      : [
          [/(^|[\s(])пок\./gi, '$1late'],
          [/покійного/gi, 'late'],
          [/покійний/gi, 'late'],
          [/чоловік/gi, 'husband'],
          [/перекреслено/gi, 'crossed out'],
          [/прийомний/gi, 'adoptive'],
          [/вітчим/gi, 'stepfather'],
          [/мати/gi, 'mother'],
          [/невідомо/gi, 'unknown']
        ];
    for (const [rx, rep] of reps) s = s.replace(rx, rep);
    return pTranslit(s, 'name');
  }

  function pStatus(val) {
    const raw = String(val == null ? '' : val).trim();
    const l = getLang();
    if (!raw || l === 'ua') return raw;
    let s = raw;
    const reps = l === 'pl'
      ? [
          [/відставний солдат/gi, 'urlopowany żołnierz'],
          [/відставний військовий/gi, 'były wojskowy'],
          [/перекреслено/gi, 'przekreślone'],
          [/неповнолітня/gi, 'niepełnoletnia'],
          [/неповнолітній/gi, 'niepełnoletni'],
          [/з іншої парафії/gi, 'z innej parafii'],
          [/греко-католик/gi, 'grekokatolik'],
          [/римо-католик/gi, 'rzymokatolik'],
          [/парубок/gi, 'kawaler'],
          [/дівка/gi, 'panna'],
          [/панна/gi, 'panna'],
          [/вдівець/gi, 'wdowiec'],
          [/вдова/gi, 'wdowa'],
          [/піддана/gi, 'poddana'],
          [/підданий/gi, 'poddany'],
          [/приймак/gi, 'prymak'],
          [/солдат/gi, 'żołnierz'],
          [/військовий/gi, 'wojskowy'],
          [/резервіст/gi, 'rezerwista'],
          [/рядовик/gi, 'szeregowiec'],
          [/капрал/gi, 'kapral'],
          [/селянин/gi, 'włościanin'],
          [/міщанин/gi, 'mieszczanin'],
          [/сирота/gi, 'sierota'],
          [/опікун/gi, 'opiekun'],
          [/абшит/gi, 'abszyt']
        ]
      : [
          [/відставний солдат/gi, 'discharged soldier'],
          [/відставний військовий/gi, 'discharged serviceman'],
          [/перекреслено/gi, 'crossed out'],
          [/неповнолітня/gi, 'minor'],
          [/неповнолітній/gi, 'minor'],
          [/з іншої парафії/gi, 'from another parish'],
          [/греко-католик/gi, 'Greek Catholic'],
          [/римо-католик/gi, 'Roman Catholic'],
          [/парубок/gi, 'bachelor'],
          [/дівка/gi, 'maiden'],
          [/панна/gi, 'maiden'],
          [/вдівець/gi, 'widower'],
          [/вдова/gi, 'widow'],
          [/піддана/gi, 'subject'],
          [/підданий/gi, 'subject'],
          [/приймак/gi, 'prymak (live-in groom)'],
          [/солдат/gi, 'soldier'],
          [/військовий/gi, 'serviceman'],
          [/резервіст/gi, 'reservist'],
          [/рядовик/gi, 'private'],
          [/капрал/gi, 'corporal'],
          [/селянин/gi, 'peasant'],
          [/міщанин/gi, 'burgher'],
          [/сирота/gi, 'orphan'],
          [/опікун/gi, 'guardian'],
          [/абшит/gi, 'Abszet']
        ];
    for (const [rx, rep] of reps) s = s.replace(rx, rep);
    return pTranslit(s, 'any');
  }

  function pIssuer(val) {
    const raw = String(val == null ? '' : val).trim();
    const l = getLang();
    if (!raw || l === 'ua') return raw;
    let s = raw;
    const reps = l === 'pl'
      ? [
          [/представник домінії/gi, 'przedstawiciel dominium'],
          [/уряд домінії/gi, 'urząd dominikalny'],
          [/домінія/gi, 'dominium'],
          [/мандатор/gi, 'mandatariusz'],
          [/юстиціарій/gi, 'justycjariusz'],
          [/адміністратор/gi, 'administrator'],
          [/парох/gi, 'proboszcz'],
          [/капелан/gi, 'kapelan'],
          [/військове командування/gi, 'dowództwo wojskowe'],
          [/командування полку/gi, 'dowództwo pułku'],
          [/піхотний полк/gi, 'pułk piechoty'],
          [/(^|[\s(])о\.\s+/gi, '$1ks. ']
        ]
      : [
          [/представник домінії/gi, 'dominial representative'],
          [/уряд домінії/gi, 'dominial office'],
          [/домінія/gi, 'dominium'],
          [/мандатор/gi, 'mandatarius'],
          [/юстиціарій/gi, 'justiciar'],
          [/адміністратор/gi, 'administrator'],
          [/парох/gi, 'parish priest'],
          [/капелан/gi, 'chaplain'],
          [/військове командування/gi, 'military command'],
          [/командування полку/gi, 'regiment command'],
          [/піхотний полк/gi, 'infantry regiment'],
          [/(^|[\s(])о\.\s+/gi, '$1Fr. ']
        ];
    for (const [rx, rep] of reps) s = s.replace(rx, rep);
    return pTranslit(s, 'surname');
  }

  function pDiffVal(val, field) {
    const raw = String(val == null ? '' : val).trim();
    if (!raw || getLang() === 'ua') return raw;
    if (field === 'groom_father' || field === 'bride_father') return pFather(raw);
    if (field === 'groom_surname' || field === 'bride_surname') return pSurname(raw);
    if (field === 'groom_name' || field === 'bride_name') return pName(raw);
    return pTranslit(raw, 'any');
  }

  function pOrigText(val) {
    const raw = String(val == null ? '' : val);
    const l = getLang();
    if (!raw || l === 'ua') return raw;
    const reps = l === 'pl'
      ? [
          [/\[перекреслено:/gi, '[przekreślone:'],
          [/\[Нижче німецькою/gi, '[Poniżej po niemiecku'],
          [/\[Нижче польською/gi, '[Poniżej po polsku'],
          [/\[Нижче латиною/gi, '[Poniżej po łacinie'],
          [/\[На звороті/gi, '[Na odwrocie'],
          [/\[Зворот/gi, '[Rewers'],
          [/\[Дописка/gi, '[Dopisek'],
          [/\[Примітка/gi, '[Uwaga'],
          [/\[Німецькою/gi, '[Po niemiecku'],
          [/\[Польською/gi, '[Po polsku'],
          [/\[Латиною/gi, '[Po łacinie'],
          [/\[нерозбірливо\]/gi, '[nieczytelne]']
        ]
      : [
          [/\[перекреслено:/gi, '[crossed out:'],
          [/\[Нижче німецькою/gi, '[Below in German'],
          [/\[Нижче польською/gi, '[Below in Polish'],
          [/\[Нижче латиною/gi, '[Below in Latin'],
          [/\[На звороті/gi, '[On verso'],
          [/\[Зворот/gi, '[Verso'],
          [/\[Дописка/gi, '[Postscript'],
          [/\[Примітка/gi, '[Note'],
          [/\[Німецькою/gi, '[In German'],
          [/\[Польською/gi, '[In Polish'],
          [/\[Латиною/gi, '[In Latin'],
          [/\[нерозбірливо\]/gi, '[illegible]']
        ];
    let s = raw;
    for (const [rx, rep] of reps) s = s.replace(rx, rep);
    return s;
  }

  function getDocTypeLabel(dt) {
    const map = {
      marriage_permit: pTr('Дозвіл домінії', 'Dominial Permit', 'Pozwolenie dominikalne'),
      banns_attestat: pTr('Атестат оповідей', 'Banns Certificate', 'Świadectwo zapowiedzi'),
      baptism_extract: pTr('Витяг про хрещення', 'Baptism Extract', 'Wyciąg z chrztu'),
      guardianship_consent: pTr('Згода опіки', 'Guardianship Consent', 'Zgoda opieki'),
      banns_entry: pTr('Запис оповідей', 'Banns Entry', 'Zapis zapowiedzi')
    };
    return map[dt] || dt || '';
  }

  function getTagLabel(tag) {
    const map = {
      military: pTr('Військові / Абшит', 'Military / Abszet', 'Wojskowi / Abszyt'),
      prymak: pTr('Приймак', 'Prymak (live-in groom)', 'Prymak'),
      adds_parents: pTr('Додає батьків', 'Adds parents', 'Dodaje rodziców'),
      alias_surname: pTr('Придомок', 'Alias surname', 'Przydomek'),
      guardianship: pTr('Опіка', 'Guardianship', 'Opieka'),
      widow_widower: pTr('Вдівець / Вдова', 'Widow / Widower', 'Wdowiec / Wdowa'),
      external_parish: pTr('Інша парафія', 'External parish', 'Inna parafia')
    };
    return map[tag] || tag || '';
  }

  function getTagClass(tag) {
    const map = {
      military: 'bg-blue-50 text-blue-800 border-blue-200',
      prymak: 'bg-teal-50 text-teal-800 border-teal-200',
      adds_parents: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      alias_surname: 'bg-purple-50 text-purple-800 border-purple-200',
      guardianship: 'bg-rose-50 text-rose-800 border-rose-200',
      widow_widower: 'bg-stone-100 text-stone-700 border-stone-300',
      external_parish: 'bg-amber-50 text-amber-800 border-amber-200'
    };
    return map[tag] || 'bg-ivory text-ink border-borderwarm';
  }

  function getDiffFieldLabel(field) {
    const map = {
      groom_father: pTr('Батько нареченого', 'Groom father', 'Ojciec pana młodego'),
      bride_father: pTr('Батько нареченої', 'Bride father', 'Ojciec panny młodej'),
      groom_surname: pTr('Прізвище нареченого', 'Groom surname', 'Nazwisko pana młodego'),
      bride_surname: pTr('Прізвище нареченої', 'Bride surname', 'Nazwisko panny młodej'),
      bride_name: pTr("Ім'я нареченої", 'Bride given name', 'Imię panny młodej'),
      groom_name: pTr("Ім'я нареченого", 'Groom given name', 'Imię pana młodego'),
      groom_house: pTr('Будинок нареченого', 'Groom house', 'Dom pana młodego'),
      bride_house: pTr('Будинок нареченої', 'Bride house', 'Dom panny młodej')
    };
    return map[field] || field || '';
  }

  function getDiffKindLabel(kind) {
    const map = {
      fill: pTr('Доповнює пропуск', 'Fills gap', 'Uzupełnia brak'),
      alias: pTr('Придомок', 'Alias', 'Przydomek'),
      widow_surname: pTr('Прізвище вдови', 'Widow surname', 'Nazwisko wdowy'),
      diff: pTr('Розбіжність', 'Difference', 'Rozbieżność')
    };
    return map[kind] || kind || '';
  }

  function getDiffClasses(kind) {
    if (kind === 'fill') {
      return { row: 'bg-emerald-50/75 border-emerald-200', badge: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    }
    if (kind === 'alias' || kind === 'widow_surname') {
      return { row: 'bg-purple-50/75 border-purple-200', badge: 'bg-purple-100 text-purple-900 border-purple-300' };
    }
    return { row: 'bg-amber-50/80 border-amber-200', badge: 'bg-amber-100 text-amber-900 border-amber-300' };
  }

  function getDocLangLabel(code) {
    const raw = String(code || '').trim();
    if (!raw) return '—';
    const map = {
      pl: pTr('Польська', 'Polish', 'Polski'),
      de: pTr('Німецька', 'German', 'Niemiecki'),
      la: pTr('Латина', 'Latin', 'Łacina'),
      uk: pTr('Українська', 'Ukrainian', 'Ukraiński')
    };
    return raw.split('/').map(part => {
      const k = part.trim().toLowerCase();
      return map[k] || part.trim();
    }).join(' / ');
  }

  function renderPermitBlock(permit, contextKey, opts) {
    if (!permit) return '';
    const options = opts || {};
    const origKey = `${contextKey}:${permit.file_name}`;
    const defaultOpen = Boolean(options.expandOriginalByDefault);
    const isOrigOpen = origKey in permitState.openOriginals ? Boolean(permitState.openOriginals[origKey]) : defaultOpen;
    const tags = Array.isArray(permit.tags) ? permit.tags : [];
    const diffs = Array.isArray(permit.diffs) ? permit.diffs : [];

    const getTagTitle = (tg) => tg === 'military'
      ? pTr('Абшит (нім. Abschied) — офіційне свідоцтво про відставку з австрійської військової служби, без якого солдатам заборонялося одружуватися.', 'Abszet / Abschied — official discharge certificate from Austrian military service, required before soldiers could marry.', 'Abszyt (niem. Abschied) — oficjalne świadectwo zwolnienia ze służby w armii austriackiej, wymagane do zawarcia ślubu.')
      : '';
    const tagsHtml = tags.length
      ? `<div class="flex flex-wrap gap-1.5">${tags.map(tg => {
          const ttl = getTagTitle(tg);
          return `<span${ttl ? ` title="${pEsc(ttl)}"` : ''} class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getTagClass(tg)}">${pEsc(getTagLabel(tg))}</span>`;
        }).join('')}</div>`
      : '';

    const diffsHtml = diffs.length
      ? `<div class="space-y-2">
          <div class="text-[11px] font-bold uppercase tracking-wider text-muted">${pEsc(pTr('Уточнення порівняно з метрикою', 'Clarifications vs. metric book', 'Uzupełnienia względem metryki'))}</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${diffs.map(d => {
              const st = getDiffClasses(d.kind);
              const mVal = d.metric
                ? pEsc(pDiffVal(d.metric, d.field))
                : `<span class="italic text-muted">${pEsc(pTr('не вказано', 'blank', 'brak'))}</span>`;
              return `
                <div class="rounded-xl border p-2.5 ${st.row}">
                  <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="text-xs font-semibold text-ink">${pEsc(getDiffFieldLabel(d.field))}</span>
                    <span class="text-[11px] font-medium px-2 py-0.5 rounded-full border ${st.badge}">${pEsc(getDiffKindLabel(d.kind))}</span>
                  </div>
                  <div class="text-xs text-ink/85 flex items-center flex-wrap gap-1.5">
                    <span class="text-muted">${pEsc(pTr('У метриці:', 'In metric:', 'W metryce:'))}</span>
                    <span class="font-medium">${mVal}</span>
                    <span class="text-muted font-bold">→</span>
                    <span class="text-muted">${pEsc(pTr('У дозволі:', 'In permit:', 'W pozwoleniu:'))}</span>
                    <span class="font-bold text-ink">${pEsc(pDiffVal(d.permit, d.field))}</span>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>`
      : '';

    const extraHtml = permit.extra_persons
      ? `<div class="rounded-xl bg-white/90 border border-borderwarm p-3 text-xs text-ink/90">
          <strong class="text-ink">${pEsc(pTr('Додаткові особи / деталі:', 'Extra persons / details:', 'Dodatkowe osoby / szczegóły:'))}</strong>
          <span data-no-i18n="1" data-note-src="${pEsc(permit.extra_persons)}">${pEsc(permit.extra_persons)}</span>
        </div>`
      : '';

    const versoHtml = permit.verso_file
      ? `<span class="inline-flex items-center px-2 py-0.5 rounded bg-ivory text-muted border border-borderwarm text-[11px] font-mono">${pEsc(pTr('Зворот', 'Verso', 'Rewers'))}: ${pEsc(permit.verso_file)}</span>`
      : '';

    const groomDisplay = pFullName(permit.groom_name, permit.groom_surname);
    const brideDisplay = pFullName(permit.bride_name, permit.bride_surname);

    const groomNameHtml = permit.groom_person_id
      ? `<a href="#/profile/person/${pEsc(permit.groom_person_id)}" class="font-bold text-burgundy hover:underline text-sm">${pEsc(groomDisplay)}</a>`
      : `<div class="font-bold text-ink text-sm">${pEsc(groomDisplay)}</div>`;

    const brideNameHtml = permit.bride_person_id
      ? `<a href="#/profile/person/${pEsc(permit.bride_person_id)}" class="font-bold text-burgundy hover:underline text-sm">${pEsc(brideDisplay)}</a>`
      : `<div class="font-bold text-ink text-sm">${pEsc(brideDisplay)}</div>`;

    const marriageLinkHtml = (options.showMarriageLink && permit.d1_marriage_id)
      ? `<a href="#/event/marriage/${pEsc(permit.d1_marriage_id)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-burgundyLight/60 text-burgundy border border-burgundy/25 hover:bg-burgundy hover:text-white transition-colors">
          <span>💍 ${pEsc(pTr('Картка шлюбу', 'Marriage card', 'Karta ślubu'))} #${pEsc(permit.d1_marriage_id)}</span>
        </a>`
      : '';

    const popoutLinkHtml = options.showPopoutLink
      ? `<a href="#/permit/${encodeURIComponent(permit.file_name)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-ink border border-borderwarm hover:border-burgundy hover:text-burgundy transition-colors">${pEsc(pTr('Окрема сторінка', 'Full page', 'Pełna strona'))} ↗</a>`
      : '';

    return `
      <div class="rounded-2xl border border-amber-300/70 bg-gradient-to-b from-[#FDFBF7] to-[#FAF5EA] p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-2 border-b border-borderwarm pb-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-bold text-ink">📜 ${pEsc(pTr('Дозвіл на шлюб · ЛМУМ, шифр Рл 709', 'Marriage Permit · LMUM, Rl 709', 'Pozwolenie na ślub · LMUM, Rl 709'))}</span>
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-ochreLight text-ochre border border-ochre/30">${pEsc(getDocTypeLabel(permit.doc_type))}</span>
              <span class="text-xs font-mono text-muted">${pEsc(permit.file_name)}</span>
              ${versoHtml}
            </div>
            <div class="text-xs text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
              <span><strong class="text-ink">${pEsc(pTr('Дата:', 'Date:', 'Data:'))}</strong> ${pEsc(fmtPermitDate(permit.doc_date, permit.year))}</span>
              ${permit.issuer ? `<span><strong class="text-ink">${pEsc(pTr('Видавник:', 'Issuer:', 'Wystawca:'))}</strong> ${pEsc(pIssuer(permit.issuer))}</span>` : ''}
              <span><strong class="text-ink">${pEsc(pTr('Мова:', 'Language:', 'Język:'))}</strong> ${pEsc(getDocLangLabel(permit.language))}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            ${marriageLinkHtml}
            ${popoutLinkHtml}
            ${permit.scan_url ? `<a href="${pEsc(permit.scan_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-ochre text-white hover:bg-ochre/90 transition-colors">${pEsc(pTr('Відкрити скан', 'Open scan', 'Otwórz skan'))} ↗</a>` : ''}
          </div>
        </div>

        ${tagsHtml}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="bg-white/90 rounded-xl border border-borderwarm p-3 space-y-0.5">
            <div class="text-[11px] uppercase tracking-wide text-muted font-semibold">${pEsc(pTr('Наречений', 'Groom', 'Pan młody'))}</div>
            ${groomNameHtml}
            ${permit.groom_father ? `<div class="text-muted">${pEsc(pTr('Батько:', 'Father:', 'Ojciec:'))} ${pEsc(pFather(permit.groom_father))}</div>` : ''}
            ${permit.groom_status ? `<div class="text-ochre font-medium">${pEsc(pStatus(permit.groom_status))}</div>` : ''}
            <div class="text-muted">${pEsc(permit.groom_village ? pVillage(permit.groom_village) : '—')}${permit.groom_house ? `, ${pEsc(pTr('буд.', 'house', 'dom'))} ${pEsc(permit.groom_house)}` : ''}</div>
          </div>
          <div class="bg-white/90 rounded-xl border border-borderwarm p-3 space-y-0.5">
            <div class="text-[11px] uppercase tracking-wide text-muted font-semibold">${pEsc(pTr('Наречена', 'Bride', 'Panna młoda'))}</div>
            ${brideNameHtml}
            ${permit.bride_father ? `<div class="text-muted">${pEsc(pTr('Батько:', 'Father:', 'Ojciec:'))} ${pEsc(pFather(permit.bride_father))}</div>` : ''}
            ${permit.bride_status ? `<div class="text-ochre font-medium">${pEsc(pStatus(permit.bride_status))}</div>` : ''}
            <div class="text-muted">${pEsc(permit.bride_village ? pVillage(permit.bride_village) : '—')}${permit.bride_house ? `, ${pEsc(pTr('буд.', 'house', 'dom'))} ${pEsc(permit.bride_house)}` : ''}</div>
          </div>
        </div>

        ${diffsHtml}

        ${permit.translation_uk ? `
          <div class="space-y-1">
            <div class="text-[11px] font-bold uppercase tracking-wider text-muted">${pEsc(pTr('Український переклад', 'Translation', 'Tłumaczenie'))}</div>
            <p data-no-i18n="1" data-note-src="${pEsc(permit.translation_uk)}" class="text-sm text-ink leading-relaxed bg-white/90 rounded-xl border border-borderwarm p-3.5">${pEsc(permit.translation_uk)}</p>
          </div>
        ` : ''}

        ${extraHtml}

        ${permit.original_text ? `
          <div class="space-y-2">
            <button type="button" data-kv-toggle-orig="${pEsc(origKey)}" class="kv-toggle-orig-btn inline-flex items-center gap-1.5 text-xs font-semibold text-ochre hover:text-burgundy transition-colors">
              <span>${isOrigOpen ? '▾' : '▸'}</span>
              <span>${pEsc(isOrigOpen ? pTr('Сховати оригінал тексту', 'Hide original archival text', 'Ukryj tekst oryginalny') : pTr('Показати оригінал тексту', 'Show original archival text', 'Pokaż tekst oryginalny'))}</span>
            </button>
            <div data-kv-orig-box="${pEsc(origKey)}" data-no-i18n="1" class="${isOrigOpen ? '' : 'hidden'} rounded-r-xl p-3.5 text-xs sm:text-sm text-ink leading-relaxed italic font-serif bg-[#F4EFE4] border-l-4 border-ochre">${pEsc(pOrigText(permit.original_text))}</div>
          </div>
        ` : ''}

        ${permit.d1_match_note ? `<div class="text-xs text-muted pt-2 border-t border-borderwarm/80"><strong class="text-ink">${pEsc(pTr('Примітка зіставлення:', 'Matching note:', 'Notatka powiązania:'))}</strong> <span data-no-i18n="1" data-note-src="${pEsc(permit.d1_match_note)}">${pEsc(permit.d1_match_note)}</span></div>` : ''}
      </div>
    `;
  }

  window.kvRenderPermitsSection = function (permits) {
    if (!Array.isArray(permits) || !permits.length) return '';
    permits.forEach(p => { if (p && p.file_name) permitCache.set(p.file_name.toUpperCase(), p); });
    return `
      <section class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-serif text-xl font-bold text-ink flex items-center gap-2">
            <span>📜</span>
            <span>${pEsc(pTr('Архівний дозвіл на шлюб', 'Archival Marriage Permit', 'Archiwalne pozwolenie na ślub'))}${permits.length > 1 ? ` (${permits.length})` : ''}</span>
          </h2>
          <span class="text-xs font-medium px-2.5 py-1 rounded-full bg-sageLight text-sage">${pEsc(pTr('Оригінал метрики збережено без перезапису', 'Original metric preserved without overwrite', 'Oryginał metryki zachowany bez nadpisywania'))}</span>
        </div>
        <div class="space-y-4">
          ${permits.map(p => renderPermitBlock(p, 'event', { showMarriageLink: false, showPopoutLink: true })).join('')}
        </div>
      </section>
    `;
  };

  window.kvBindPermitInteractions = function (container) {
    if (!container) return;
    container.querySelectorAll('.kv-toggle-orig-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-kv-toggle-orig');
        if (!key) return;
        const box = container.querySelector(`[data-kv-orig-box="${CSS.escape(key)}"]`);
        const isCurrentlyHidden = box ? box.classList.contains('hidden') : true;
        const nextOpen = isCurrentlyHidden;
        permitState.openOriginals[key] = nextOpen;
        if (box) box.classList.toggle('hidden', !nextOpen);
        const spans = btn.querySelectorAll('span');
        if (spans.length >= 2) {
          spans[0].textContent = nextOpen ? '▾' : '▸';
          spans[1].textContent = nextOpen
            ? pTr('Сховати оригінал тексту', 'Hide original archival text', 'Ukryj tekst oryginalny')
            : pTr('Показати оригінал тексту', 'Show original archival text', 'Pokaż tekst oryginalny');
        }
      });
    });
  };

  // Backwards-compatible helper: opens dedicated permit page in a new tab
  window.kvOpenPermitModal = function (fileOrId) {
    const key = String(fileOrId || '').trim();
    if (!key) return;
    const url = `#/permit/${encodeURIComponent(key)}`;
    window.open(url, '_blank', 'noopener');
  };

  // ===========================================================================
  // DEDICATED FULL-PAGE PERMIT VIEW (#/permit/:fileOrId)
  // ===========================================================================
  window.kvRenderPermitPageShell = function (fileOrId) {
    return `
      <div class="max-w-4xl mx-auto space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <a href="#/permits" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">
            ← ${pEsc(pTr('Усі дозволи (490)', 'All permits (490)', 'Wszystkie pozwolenia (490)'))}
          </a>
          <button type="button" id="kv-permit-copy-url" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">
            🔗 ${pEsc(pTr('Копіювати посилання', 'Copy link', 'Kopiuj link'))}
          </button>
        </div>

        <div id="kv-permit-page-mount" class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">
          ${pEsc(pTr('Завантаження архівного документа...', 'Loading archival document...', 'Ładowanie dokumentu archiwalnego...'))} (${pEsc(fileOrId || '')})
        </div>
      </div>
    `;
  };

  window.kvBindPermitPage = async function (fileOrId) {
    const mount = document.getElementById('kv-permit-page-mount');
    const copyBtn = document.getElementById('kv-permit-copy-url');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const href = window.location.href;
        const done = () => {
          copyBtn.textContent = `✓ ${pTr('Скопійовано', 'Copied', 'Skopiowano')}`;
          setTimeout(() => {
            copyBtn.textContent = `🔗 ${pTr('Копіювати посилання', 'Copy link', 'Kopiuj link')}`;
          }, 2000);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(href).then(done).catch(() => done());
        } else {
          done();
        }
      });
    }
    if (!mount) return;
    const key = String(fileOrId || '').trim();
    if (!key) {
      mount.innerHTML = `<div class="text-burgundy font-semibold">${pEsc(pTr('Не вказано номер документа.', 'Document ID is missing.', 'Brak numeru dokumentu.'))}</div>`;
      return;
    }

    const mySeq = ++permitState.detailReqSeq;
    try {
      const resp = await fetch(`/api/permits/${encodeURIComponent(key)}`);
      const data = await resp.json();
      if (mySeq !== permitState.detailReqSeq) return;
      if (!resp.ok || !data.permit) throw new Error(data.error || 'Not found');

      const p = data.permit;
      const m = data.marriage || null;
      permitCache.set(String(p.file_name || key).toUpperCase(), p);
      document.title = `${p.file_name} (${fmtPermitDate(p.doc_date, p.year)}) — ${pSurname(p.groom_surname || '')} × ${pSurname(p.bride_surname || '')} | kamiankavoloska.org`;

      const marriageCardHtml = m
        ? `<section class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-burgundyLight text-burgundy">💍 ${pEsc(pTr('Пов’язаний запис у метриці шлюбів', 'Linked metric book marriage record', 'Powiązany wpis w księdze ślubów'))}</span>
                <span class="text-xs font-mono text-muted">#${pEsc(m.id)}</span>
              </div>
              <div class="font-serif text-lg font-bold text-ink">
                ${pEsc(pFullName(m.groom_name, m.groom_surname))} × ${pEsc(pFullName(m.bride_name, m.bride_surname))}
              </div>
              <div class="text-xs text-muted">
                ${pEsc(fmtPermitDate(m.marriage_date, m.year))}${m.book ? ` · ${pEsc(pTr('Кн.', 'Book', 'Ks.'))} ${pEsc(m.book)}${m.page ? `, ${pEsc(pTr('стор.', 'p.', 'str.'))} ${pEsc(m.page)}` : ''}` : ''}
              </div>
            </div>
            <a href="#/event/marriage/${pEsc(m.id)}" class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors shrink-0">
              ${pEsc(pTr('Відкрити картку шлюбу →', 'Open marriage card →', 'Otwórz kartę ślubu →'))}
            </a>
          </section>`
        : `<section class="bg-ochreLight/40 rounded-2xl border border-ochre/30 p-4 text-xs sm:text-sm text-ink">
            <strong>${pEsc(pTr('Немає в метричних книгах:', 'Not in metric books:', 'Brak w księgach metrykalnych:'))}</strong>
            ${pEsc(pTr('Цей шлюб зберігся лише в архівній справі дозволів на одруження (ЛМУМ, шифр Рл 709).', 'This marriage is preserved only in the archival marriage permits collection (LMUM, Rl 709).', 'Ten ślub zachował się wyłącznie w archiwalnym zbiorze pozwoleń na ślub (LMUM, Rl 709).'))}
          </section>`;

      mount.className = 'space-y-5';
      mount.innerHTML = `
        <section class="bg-white rounded-2xl border border-borderwarm shadow-sm overflow-hidden">
          <div class="h-1.5 bg-gradient-to-r from-ochre via-burgundy to-sage"></div>
          <div class="p-5 sm:p-6 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-ochreLight text-ochre">${pEsc(getDocTypeLabel(p.doc_type))}</span>
              <span class="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-ivory text-muted">${pEsc(p.file_name)}</span>
              ${p.verso_file ? `<span class="px-2 py-0.5 rounded-full text-xs font-mono bg-ivory text-muted">${pEsc(pTr('Зворот', 'Verso', 'Rewers'))}: ${pEsc(p.verso_file)}</span>` : ''}
            </div>
            <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink leading-tight">
              ${pEsc(pFullName(p.groom_name, p.groom_surname))}
              <span class="text-muted font-sans font-normal mx-1">×</span>
              ${pEsc(pFullName(p.bride_name, p.bride_surname))}
            </h1>
            <p class="text-sm text-muted">
              <strong class="text-burgundy">${pEsc(fmtPermitDate(p.doc_date, p.year))}</strong>
              ${p.issuer ? ` · ${pEsc(pIssuer(p.issuer))}` : ''}
            </p>
          </div>
        </section>

        ${renderPermitBlock(p, 'fullpage', { showMarriageLink: false, showPopoutLink: false, expandOriginalByDefault: true })}

        ${marriageCardHtml}
      `;
      window.kvBindPermitInteractions(mount);
      if (typeof window.kvScheduleHydrateNotes === 'function') window.kvScheduleHydrateNotes();
    } catch (err) {
      if (mySeq !== permitState.detailReqSeq) return;
      mount.innerHTML = `<div class="text-burgundy font-semibold">${pEsc(err.message || pTr('Документ не знайдено.', 'Document not found.', 'Nie znaleziono dokumentu.'))}</div>`;
    }
  };

  // ===========================================================================
  // PERMITS SEARCH ROUTE (#/permits)
  // ===========================================================================
  window.kvApplyPermitsParams = function (params) {
    if (!params) return;
    if (params.reset) {
      permitState.surnames = [];
      permitState.names = [];
      permitState.villages = [];
      permitState.mode = 'variants';
      permitState.q = '';
      permitState.father = '';
      permitState.yearFrom = '';
      permitState.yearTo = '';
      permitState.facet = 'all';
      permitState.docType = 'all';
      permitState.page = 1;
    }
    if (params.q !== undefined) permitState.q = String(params.q || '');
    if (params.surnames) permitState.surnames = String(params.surnames).split(',').map(s => s.trim()).filter(Boolean);
    if (params.names) permitState.names = String(params.names).split(',').map(s => s.trim()).filter(Boolean);
    if (params.villages) permitState.villages = String(params.villages).split(',').map(s => s.trim()).filter(Boolean);
    if (params.mode && ['exact', 'variants', 'fuzzy'].includes(params.mode)) permitState.mode = params.mode;
    if (params.father !== undefined) permitState.father = String(params.father || '');
    if (params.year_from !== undefined) permitState.yearFrom = String(params.year_from || '');
    if (params.year_to !== undefined) permitState.yearTo = String(params.year_to || '');
    if (params.tag) permitState.facet = String(params.tag);
    else if (params.unlinked === '1') permitState.facet = 'unlinked';
    if (params.doc_type) permitState.docType = String(params.doc_type);
    if (params.page) permitState.page = Math.max(1, parseInt(params.page, 10) || 1);
    if (permitState.q || permitState.father || (permitState.docType && permitState.docType !== 'all')) {
      permitState.showAdv = true;
    }
  };

  function mountPermitTagInputs() {
    if (typeof window.mountTagInput !== 'function') return;
    window.mountTagInput(
      'kv-permits-surnames-host',
      'permits-surnames',
      permitState.surnames,
      pTr('Прізвище...', 'Surname...', 'Nazwisko...'),
      () => (permitState.facets && permitState.facets.surnames && permitState.facets.surnames.length) ? permitState.facets.surnames : [],
      (vals, immediate) => {
        permitState.surnames = vals;
        permitState.page = 1;
        triggerPermitsSearch(immediate);
      }
    );
    window.mountTagInput(
      'kv-permits-names-host',
      'permits-names',
      permitState.names,
      pTr("Ім'я...", 'Given name...', 'Imię...'),
      () => (permitState.facets && permitState.facets.names && permitState.facets.names.length) ? permitState.facets.names : [],
      (vals, immediate) => {
        permitState.names = vals;
        permitState.page = 1;
        triggerPermitsSearch(immediate);
      }
    );
    window.mountTagInput(
      'kv-permits-villages-host',
      'permits-villages',
      permitState.villages,
      pTr('Село...', 'Village...', 'Wieś...'),
      () => (permitState.facets && permitState.facets.villages && permitState.facets.villages.length) ? permitState.facets.villages : [],
      (vals, immediate) => {
        permitState.villages = vals;
        permitState.page = 1;
        triggerPermitsSearch(immediate);
      }
    );
  }

  function updatePermitModeButtons() {
    document.querySelectorAll('.kv-permit-mode-btn').forEach(btn => {
      const m = btn.getAttribute('data-mode');
      const active = m === permitState.mode;
      btn.className = `kv-permit-mode-btn px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
        active
          ? 'bg-burgundy text-white border-burgundy'
          : 'bg-white text-ink border-borderwarm hover:border-burgundy/50'
      }`;
    });
  }

  window.kvRenderPermitsShell = function () {
    const quickExamples = [
      { q: 'Маццукеллі', label: pTr('Маццукеллі', 'Mazzuchelli', 'Mazzuchelli') },
      { q: 'абшит', label: pTr('абшит', 'Abszet', 'abszyt') },
      { q: 'Бобровий', label: pTr('Бобровий', 'Bobrovyi', 'Bobrowy') },
      { q: 'Пантелеймон', label: pTr('Пантелеймон', 'Panteleimon', 'Pantelejmon') },
      { q: 'приймак', label: pTr('приймак', 'prymak', 'prymak') }
    ];
    return `
      <div class="space-y-5">
        <div class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink">${pEsc(pTr('Дозволи на одруження (1806–1844)', 'Marriage Permits (1806–1844)', 'Pozwolenia na ślub (1806–1844)'))}</h1>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-ochreLight text-ochre border border-ochre/30">${pEsc(pTr('ЛМУМ, шифр Рл 709', 'LMUM, Call No. Rl 709', 'LMUM, sygn. Rl 709'))}</span>
              </div>
              <p class="text-xs text-muted mt-1">
                ${pEsc(pTr('Знайдено документів:', 'Documents found:', 'Znaleziono dokumentów:'))}
                <strong id="kv-permits-total-badge" class="text-ink">${permitState.facets?.total || 490}</strong>
              </p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" id="kv-permits-adv-toggle" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-borderwarm bg-ivory/70 hover:bg-ivory text-xs font-semibold text-ink transition-colors">
                <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-burgundy"></i>
                <span>${pEsc(pTr('Розширений пошук по полях', 'Advanced field search', 'Wyszukiwanie zaawansowane'))}</span>
              </button>
              <button type="button" id="kv-permits-reset-top" class="px-3 py-2 rounded-xl text-xs font-semibold text-muted hover:text-burgundy transition-colors">
                ${pEsc(pTr('Скинути', 'Reset', 'Resetuj'))}
              </button>
            </div>
          </div>

          <!-- Primary 3-column multi-tag search (matches Marriage Registry) -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1.5">${pEsc(pTr('Прізвище (можна кілька)', 'Surname (multiple)', 'Nazwisko (wiele)'))}</label>
              <div id="kv-permits-surnames-host"></div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1.5">${pEsc(pTr("Ім'я (можна кілька)", 'Given name (multiple)', 'Imię (wiele)'))}</label>
              <div id="kv-permits-names-host"></div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1.5">${pEsc(pTr('Село (можна кілька)', 'Village (multiple)', 'Wieś (wiele)'))}</label>
              <div id="kv-permits-villages-host"></div>
            </div>
          </div>

          <!-- Precision mode + year range + unlinked toggle -->
          <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs font-medium text-muted mr-1">${pEsc(pTr('Точність:', 'Precision:', 'Dokładność:'))}</span>
              <button type="button" data-mode="exact" class="kv-permit-mode-btn">${pEsc(pTr('Точний', 'Exact', 'Dokładny'))}</button>
              <button type="button" data-mode="variants" class="kv-permit-mode-btn">${pEsc(pTr('Варіації імен + рід', 'Name variants + gender', 'Warianty imion + rodzaj'))}</button>
              <button type="button" data-mode="fuzzy" class="kv-permit-mode-btn">${pEsc(pTr('Нечіткий (1–2 літери)', 'Fuzzy (1–2 letters)', 'Przybliżony (1–2 litery)'))}</button>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>${pEsc(pTr('Рік:', 'Year:', 'Rok:'))}</span>
              <input id="kv-permits-year-from" type="number" min="1790" max="1860" value="${pEsc(permitState.yearFrom)}" placeholder="${pEsc(pTr('Від', 'From', 'Od'))}" class="w-20 px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs text-ink focus:outline-none focus:border-burgundy" />
              <span>–</span>
              <input id="kv-permits-year-to" type="number" min="1790" max="1860" value="${pEsc(permitState.yearTo)}" placeholder="${pEsc(pTr('До', 'To', 'Do'))}" class="w-20 px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs text-ink focus:outline-none focus:border-burgundy" />
              <label class="inline-flex items-center gap-1.5 ml-1 px-2.5 py-1.5 rounded-xl border border-borderwarm bg-ivory/40 text-xs font-medium text-ink cursor-pointer hover:border-ochre">
                <input id="kv-permits-unlinked-chk" type="checkbox" ${permitState.facet === 'unlinked' ? 'checked' : ''} class="rounded text-burgundy focus:ring-burgundy" />
                <span>${pEsc(pTr('Немає в метриках', 'Not in metrics', 'Brak w metrykach'))}</span>
              </label>
            </div>
          </div>

          <!-- Collapsible Advanced Field Search -->
          <div id="kv-permits-adv-panel" class="${permitState.showAdv ? '' : 'hidden'} pt-3 border-t border-borderwarm/70 space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div class="sm:col-span-2">
                <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${pEsc(pTr('Повнотекстовий пошук / оригінал / файл', 'Full-text search / original / file', 'Wyszukiwanie pełnotekstowe / oryginał / plik'))}</label>
                <div class="relative">
                  <input id="kv-permits-q" type="text" value="${pEsc(permitState.q)}" placeholder="${pEsc(pTr('Придомок, полк, абшит, свідок, текст або файл...', 'Alias, regiment, Abszet, witness, text or file...', 'Przydomek, pułk, abszyt, świadek, tekst lub plik...'))}" class="w-full pl-3 pr-8 py-2 text-xs rounded-xl border border-borderwarm bg-parchment/40 focus:bg-white focus:outline-none focus:border-burgundy" autocomplete="off" />
                  <button type="button" id="kv-permits-q-clear" class="${permitState.q ? '' : 'hidden'} absolute right-2 top-1.5 text-xs font-bold text-muted hover:text-ink px-1 py-0.5 rounded">✕</button>
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${pEsc(pTr("Ім'я батька", "Father's name", 'Imię ojca'))}</label>
                <input id="kv-permits-father" type="text" value="${pEsc(permitState.father)}" placeholder="${pEsc(pTr('Напр. Іван, Василь...', 'e.g. Ivan, Vasyl...', 'Np. Jan, Bazyli...'))}" class="w-full px-3 py-2 text-xs rounded-xl border border-borderwarm bg-parchment/40 focus:bg-white focus:outline-none focus:border-burgundy" />
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${pEsc(pTr('Тип документа', 'Document type', 'Typ dokumentu'))}</label>
                <select id="kv-permits-doctype" class="w-full py-2 px-3 text-xs rounded-xl border border-borderwarm bg-parchment/40 focus:bg-white focus:outline-none focus:border-burgundy"></select>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <span class="text-muted font-semibold">${pEsc(pTr('Приклади пошуку:', 'Quick examples:', 'Przykłady:'))}</span>
              ${quickExamples.map(ex =>
                `<button type="button" data-kv-quick-q="${pEsc(ex.q)}" class="kv-quick-q px-2.5 py-0.5 rounded-lg bg-ochreLight/70 text-ochre border border-ochre/25 hover:bg-ochre hover:text-white transition-colors font-medium">${pEsc(ex.label)}</button>`
              ).join('')}
            </div>
          </div>

          <div id="kv-permits-facets" class="flex flex-wrap gap-1.5 pt-2 border-t border-borderwarm/70"></div>
        </div>

        <div id="kv-permits-results" class="space-y-3">
          <div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${pEsc(pTr('Завантаження дозволів...', 'Loading permits...', 'Ładowanie pozwoleń...'))}</div>
        </div>
      </div>
    `;
  };

  let searchDebounce = null;
  function triggerPermitsSearch(immediate) {
    clearTimeout(searchDebounce);
    if (immediate) {
      fetchAndRenderPermits();
    } else {
      searchDebounce = setTimeout(fetchAndRenderPermits, 240);
    }
  }

  function resetAllPermitsFilters() {
    permitState.surnames = [];
    permitState.names = [];
    permitState.villages = [];
    permitState.mode = 'variants';
    permitState.q = '';
    permitState.father = '';
    permitState.yearFrom = '';
    permitState.yearTo = '';
    permitState.facet = 'all';
    permitState.docType = 'all';
    permitState.page = 1;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('kv-permits-q', '');
    setVal('kv-permits-father', '');
    setVal('kv-permits-year-from', '');
    setVal('kv-permits-year-to', '');
    const chk = document.getElementById('kv-permits-unlinked-chk');
    if (chk) chk.checked = false;
    document.getElementById('kv-permits-q-clear')?.classList.add('hidden');
    updatePermitModeButtons();
    mountPermitTagInputs();
    fetchAndRenderPermits();
  }

  async function fetchAndRenderPermits() {
    const resMount = document.getElementById('kv-permits-results');
    const facetsMount = document.getElementById('kv-permits-facets');
    const dtSelect = document.getElementById('kv-permits-doctype');
    const totalBadge = document.getElementById('kv-permits-total-badge');
    if (!resMount) return;

    const mySeq = ++permitState.reqSeq;
    const qs = new URLSearchParams({
      page: String(permitState.page),
      pageSize: String(permitState.pageSize),
      mode: permitState.mode || 'variants'
    });
    if (permitState.surnames.length) qs.set('surnames', permitState.surnames.join(','));
    if (permitState.names.length) qs.set('names', permitState.names.join(','));
    if (permitState.villages.length) qs.set('villages', permitState.villages.join(','));
    if (permitState.father.trim()) qs.set('father', permitState.father.trim());
    if (permitState.yearFrom.trim()) qs.set('year_from', permitState.yearFrom.trim());
    if (permitState.yearTo.trim()) qs.set('year_to', permitState.yearTo.trim());
    if (permitState.q.trim()) qs.set('q', permitState.q.trim());
    if (permitState.docType && permitState.docType !== 'all') qs.set('doc_type', permitState.docType);
    if (permitState.facet === 'unlinked') qs.set('unlinked', '1');
    else if (permitState.facet && permitState.facet !== 'all') qs.set('tag', permitState.facet);

    try {
      const resp = await fetch(`/api/permits?${qs.toString()}`);
      const data = await resp.json();
      if (mySeq !== permitState.reqSeq) return;
      if (!resp.ok) throw new Error(data.error || 'API error');
      permitState.data = data;
      const items = Array.isArray(data.items) ? data.items : [];
      items.forEach(p => { if (p && p.file_name) permitCache.set(p.file_name.toUpperCase(), p); });
      const f = data.facets || { total: 0, linked: 0, unlinked: 0, doc_types: {}, tags: {}, surnames: [], names: [], villages: [] };
      const hadFacets = permitState.facets && permitState.facets.surnames && permitState.facets.surnames.length > 0;
      permitState.facets = f;
      if (!hadFacets && f.surnames && f.surnames.length) {
        // Tag inputs use optionsGetter dynamically, no need to remount and lose focus
      }

      const total = Number(data.total || 0);
      if (totalBadge) totalBadge.textContent = String(total);

      if (dtSelect) {
        const dts = f.doc_types || {};
        const opts = [
          { v: 'all', l: `${pTr('Усі типи документів', 'All document types', 'Wszystkie typy dokumentów')} (${f.total || 0})` },
          { v: 'marriage_permit', l: `${getDocTypeLabel('marriage_permit')} (${dts.marriage_permit || 0})` },
          { v: 'banns_attestat', l: `${getDocTypeLabel('banns_attestat')} (${dts.banns_attestat || 0})` },
          { v: 'baptism_extract', l: `${getDocTypeLabel('baptism_extract')} (${dts.baptism_extract || 0})` },
          { v: 'guardianship_consent', l: `${getDocTypeLabel('guardianship_consent')} (${dts.guardianship_consent || 0})` },
          { v: 'banns_entry', l: `${getDocTypeLabel('banns_entry')} (${dts.banns_entry || 0})` }
        ];
        dtSelect.innerHTML = opts.map(o => `<option value="${pEsc(o.v)}" ${o.v === permitState.docType ? 'selected' : ''}>${pEsc(o.l)}</option>`).join('');
      }

      if (facetsMount) {
        const tCounts = f.tags || {};
        const chips = [
          { k: 'all', l: pTr('Усі', 'All', 'Wszystkie'), c: f.total || 0 },
          { k: 'unlinked', l: pTr('Немає в метриках', 'Not in metrics', 'Brak w metrykach'), c: f.unlinked || 0 },
          { k: 'military', l: getTagLabel('military'), c: tCounts.military || 0 },
          { k: 'alias_surname', l: getTagLabel('alias_surname'), c: tCounts.alias_surname || 0 },
          { k: 'adds_parents', l: getTagLabel('adds_parents'), c: tCounts.adds_parents || 0 },
          { k: 'prymak', l: getTagLabel('prymak'), c: tCounts.prymak || 0 },
          { k: 'widow_widower', l: getTagLabel('widow_widower'), c: tCounts.widow_widower || 0 },
          { k: 'guardianship', l: getTagLabel('guardianship'), c: tCounts.guardianship || 0 },
          { k: 'external_parish', l: getTagLabel('external_parish'), c: tCounts.external_parish || 0 }
        ];
        facetsMount.innerHTML = chips.map(ch => {
          const active = ch.k === permitState.facet
            ? 'bg-ink text-white border-ink'
            : 'bg-parchment/60 text-ink border-borderwarm hover:border-ochre hover:bg-ochreLight/40';
          return `<button type="button" data-kv-facet="${pEsc(ch.k)}" class="kv-facet-btn px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${active}">${pEsc(ch.l)} <span class="opacity-75">· ${ch.c}</span></button>`;
        }).join('');
        facetsMount.querySelectorAll('.kv-facet-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            permitState.facet = btn.getAttribute('data-kv-facet') || 'all';
            const chk = document.getElementById('kv-permits-unlinked-chk');
            if (chk) chk.checked = permitState.facet === 'unlinked';
            permitState.page = 1;
            fetchAndRenderPermits();
          });
        });
      }

      const totalPages = Math.max(1, Math.ceil(total / permitState.pageSize));
      const curPage = Math.min(permitState.page, totalPages);
      const curLang = getLang();

      if (!items.length) {
        resMount.innerHTML = `
          <div class="bg-white rounded-2xl border border-borderwarm p-10 text-center space-y-3">
            <p class="text-sm text-muted">${pEsc(pTr('За вашим запитом дозволів не знайдено.', 'No permits match your query.', 'Brak pozwoleń dla tego zapytania.'))}</p>
            <button type="button" id="kv-permits-reset-btn" class="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors">${pEsc(pTr('Скинути фільтри', 'Reset filters', 'Resetuj filtry'))}</button>
          </div>`;
        document.getElementById('kv-permits-reset-btn')?.addEventListener('click', resetAllPermitsFilters);
        return;
      }

      const cardsHtml = items.map(p => {
        const linkedBadge = p.d1_marriage_id
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sageLight text-sage">${pEsc(pTr('Шлюб у метриці', 'In metric book', 'Ślub w metryce'))} #${pEsc(p.d1_marriage_id)}</span>`
          : `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ochreLight text-ochre">${pEsc(pTr('Немає в метриках', 'Not in metrics', 'Brak w metrykach'))}</span>`;
        const tagChips = (p.tags || []).map(tg =>
          `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getTagClass(tg)}">${pEsc(getTagLabel(tg))}</span>`
        ).join('');
        const diffCount = Array.isArray(p.diffs) ? p.diffs.length : 0;
        const diffChip = diffCount
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-900 border border-amber-200">${pEsc(pTr('Уточнень:', 'Clarifications:', 'Uzupełnień:'))} ${diffCount}</span>`
          : '';
        const useOrigPreview = curLang === 'pl' && Boolean(p.original_text);
        const previewText = useOrigPreview
          ? pOrigText(p.original_text)
          : (p.translation_uk || pOrigText(p.original_text) || '');
        const previewNoteAttr = (!useOrigPreview && p.translation_uk && curLang !== 'ua')
          ? ` data-note-src="${pEsc(p.translation_uk)}"`
          : '';
        const previewClass = curLang === 'pl' && p.original_text
          ? 'text-xs sm:text-sm text-ink/85 line-clamp-2 italic font-serif'
          : 'text-xs sm:text-sm text-ink/85 line-clamp-2';
        return `
          <a href="#/permit/${encodeURIComponent(p.file_name)}" target="_blank" rel="noopener noreferrer" class="block bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 hover:border-ochre hover:shadow-md transition-all space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-mono font-bold text-ochre bg-ochreLight/70 px-2 py-0.5 rounded-md">${pEsc(fmtPermitDate(p.doc_date, p.year))}</span>
                <span class="text-xs font-semibold text-muted">${pEsc(getDocTypeLabel(p.doc_type))}</span>
                <span class="text-xs font-mono text-muted">${pEsc(p.file_name)}</span>
              </div>
              ${linkedBadge}
            </div>
            <div class="text-base font-serif font-bold text-ink">
              ${pEsc(pFullName(p.groom_name, p.groom_surname))}
              <span class="text-muted font-sans font-normal mx-1">×</span>
              ${pEsc(pFullName(p.bride_name, p.bride_surname))}
            </div>
            <div class="text-xs text-muted">
              ${pEsc([p.groom_village ? `${pVillage(p.groom_village)}${p.groom_house ? ` #${p.groom_house}` : ''}` : '', p.bride_village ? `${pVillage(p.bride_village)}${p.bride_house ? ` #${p.bride_house}` : ''}` : ''].filter(Boolean).join(' · '))}
            </div>
            ${previewText ? `<p data-no-i18n="1"${previewNoteAttr} class="${previewClass}">${pEsc(previewText)}</p>` : ''}
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div class="flex flex-wrap gap-1.5">${tagChips}${diffChip}</div>
              <span class="text-xs font-semibold text-burgundy">${pEsc(pTr('Відкрити в новій вкладці ↗', 'Open in new tab ↗', 'Otwórz w nowej karcie ↗'))}</span>
            </div>
          </a>
        `;
      }).join('');

      const pagerHtml = totalPages > 1
        ? `<div class="flex items-center justify-between gap-2 pt-2">
            <button type="button" id="kv-permits-prev" ${curPage <= 1 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy disabled:opacity-40">← ${pEsc(pTr('Попередня', 'Previous', 'Poprzednia'))}</button>
            <span class="text-xs font-semibold text-muted">${pEsc(pTr('Сторінка', 'Page', 'Strona'))} ${curPage} / ${totalPages}</span>
            <button type="button" id="kv-permits-next" ${curPage >= totalPages ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy disabled:opacity-40">${pEsc(pTr('Наступна', 'Next', 'Następna'))} →</button>
          </div>`
        : '';

      resMount.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted">
          <span class="font-semibold text-ink">${pEsc(pTr('Знайдено документів:', 'Documents found:', 'Znaleziono dokumentów:'))} ${total}</span>
          <span>${pEsc(pTr('Кожен документ відкривається на окремій сторінці в новій вкладці', 'Each document opens on a full page in a new tab', 'Każdy dokument otwiera się na pełnej stronie w nowej karcie'))}</span>
        </div>
        <div class="space-y-3">${cardsHtml}</div>
        ${pagerHtml}
      `;

      document.getElementById('kv-permits-prev')?.addEventListener('click', () => {
        if (permitState.page > 1) { permitState.page--; fetchAndRenderPermits(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      });
      document.getElementById('kv-permits-next')?.addEventListener('click', () => {
        if (permitState.page < totalPages) { permitState.page++; fetchAndRenderPermits(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      });
      if (typeof window.kvScheduleHydrateNotes === 'function') window.kvScheduleHydrateNotes();
      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    } catch (err) {
      if (mySeq !== permitState.reqSeq) return;
      resMount.innerHTML = `<div class="bg-white rounded-2xl border border-red-200 p-6 text-center text-sm text-burgundy">${pEsc(err.message || 'Error')}</div>`;
    }
  }

  window.kvBindPermitsShell = function () {
    const qInput = document.getElementById('kv-permits-q');
    const qClear = document.getElementById('kv-permits-q-clear');
    const dtSelect = document.getElementById('kv-permits-doctype');

    mountPermitTagInputs();
    updatePermitModeButtons();

    document.querySelectorAll('.kv-permit-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        permitState.mode = btn.getAttribute('data-mode') || 'variants';
        permitState.page = 1;
        updatePermitModeButtons();
        fetchAndRenderPermits();
      });
    });

    document.getElementById('kv-permits-adv-toggle')?.addEventListener('click', () => {
      permitState.showAdv = !permitState.showAdv;
      document.getElementById('kv-permits-adv-panel')?.classList.toggle('hidden', !permitState.showAdv);
    });

    document.getElementById('kv-permits-reset-top')?.addEventListener('click', resetAllPermitsFilters);

    document.getElementById('kv-permits-year-from')?.addEventListener('input', (e) => {
      permitState.yearFrom = String(e.target.value || '').trim();
      permitState.page = 1;
      triggerPermitsSearch(false);
    });
    document.getElementById('kv-permits-year-to')?.addEventListener('input', (e) => {
      permitState.yearTo = String(e.target.value || '').trim();
      permitState.page = 1;
      triggerPermitsSearch(false);
    });
    document.getElementById('kv-permits-unlinked-chk')?.addEventListener('change', (e) => {
      permitState.facet = e.target.checked ? 'unlinked' : 'all';
      permitState.page = 1;
      fetchAndRenderPermits();
    });
    document.getElementById('kv-permits-father')?.addEventListener('input', (e) => {
      permitState.father = String(e.target.value || '').trim();
      permitState.page = 1;
      triggerPermitsSearch(false);
    });

    qInput?.addEventListener('input', (e) => {
      permitState.q = e.target.value;
      permitState.page = 1;
      qClear?.classList.toggle('hidden', !permitState.q);
      triggerPermitsSearch(false);
    });

    qClear?.addEventListener('click', () => {
      permitState.q = '';
      permitState.page = 1;
      if (qInput) qInput.value = '';
      qClear.classList.add('hidden');
      fetchAndRenderPermits();
    });

    dtSelect?.addEventListener('change', (e) => {
      permitState.docType = e.target.value || 'all';
      permitState.page = 1;
      fetchAndRenderPermits();
    });

    document.querySelectorAll('.kv-quick-q').forEach(btn => {
      btn.addEventListener('click', () => {
        permitState.q = btn.getAttribute('data-kv-quick-q') || '';
        permitState.facet = 'all';
        permitState.docType = 'all';
        permitState.page = 1;
        if (qInput) qInput.value = permitState.q;
        qClear?.classList.toggle('hidden', !permitState.q);
        fetchAndRenderPermits();
      });
    });

    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    fetchAndRenderPermits();
  };
})();
