// Marriage Permits (ЛМУМ, шифр Рл 709, 1806–1844) UI module for kamiankavoloska.org
(function () {
  'use strict';

  const permitCache = new Map();
  let permitState = {
    q: '',
    facet: 'all',
    docType: 'all',
    page: 1,
    pageSize: 25,
    data: null,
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

  function getDocTypeLabel(dt) {
    const map = {
      marriage_permit: pTr('Дозвіл домінії', 'Dominial Permit', 'Pozwolenie dominikalne'),
      banns_attestat: pTr('Атестат оповідей', 'Banns Certificate', 'Swiadectwo zapowiedzi'),
      baptism_extract: pTr('Витяг про хрещення', 'Baptism Extract', 'Wyciag z chrztu'),
      guardianship_consent: pTr('Згода опіки', 'Guardianship Consent', 'Zgoda opieki'),
      banns_entry: pTr('Запис оповідей', 'Banns Entry', 'Zapis zapowiedzi')
    };
    return map[dt] || dt || '';
  }

  function getTagLabel(tag) {
    const map = {
      military: pTr('Військові / Абшит', 'Military / Abszet', 'Wojskowi / Abszyt'),
      prymak: pTr('Приймак', 'Prymak (live-in groom)', 'Prymak'),
      adds_parents: pTr('Додає батьків', 'Adds parents', 'Dodaje rodzicow'),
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
      groom_father: pTr('Батько нареченого', 'Groom father', 'Ojciec pana mlodego'),
      bride_father: pTr('Батько нареченої', 'Bride father', 'Ojciec panny mlodej'),
      groom_surname: pTr('Прізвище нареченого', 'Groom surname', 'Nazwisko pana mlodego'),
      bride_surname: pTr('Прізвище нареченої', 'Bride surname', 'Nazwisko panny mlodej'),
      bride_name: pTr("Ім'я нареченої", 'Bride given name', 'Imie panny mlodej'),
      groom_name: pTr("Ім'я нареченого", 'Groom given name', 'Imie pana mlodego'),
      groom_house: pTr('Будинок нареченого', 'Groom house', 'Dom pana mlodego'),
      bride_house: pTr('Будинок нареченої', 'Bride house', 'Dom panny mlodej')
    };
    return map[field] || field || '';
  }

  function getDiffKindLabel(kind) {
    const map = {
      fill: pTr('Доповнює пропуск', 'Fills gap', 'Uzupelnia brak'),
      alias: pTr('Придомок', 'Alias', 'Przydomek'),
      widow_surname: pTr('Прізвище вдови', 'Widow surname', 'Nazwisko wdowy'),
      diff: pTr('Розбіжність', 'Difference', 'Rozbieznosc')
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
    const map = {
      pl: pTr('Польська', 'Polish', 'Polski'),
      de: pTr('Німецька', 'German', 'Niemiecki'),
      la: pTr('Латина', 'Latin', 'Lacina'),
      uk: pTr('Українська', 'Ukrainian', 'Ukrainski')
    };
    return map[code] || code || '—';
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
      ? pTr('Абшит (нім. Abschied) — офіційне свідоцтво про відставку з австрійської військової служби, без якого солдатам заборонялося одружуватися.', 'Abszet / Abschied — official discharge certificate from Austrian military service, required before soldiers could marry.', 'Abszyt (niem. Abschied) — oficjalne swiadectwo zwolnienia ze sluzby w armii austriackiej, wymagane do zawarcia slubu.')
      : '';
    const tagsHtml = tags.length
      ? `<div class="flex flex-wrap gap-1.5">${tags.map(tg => {
          const ttl = getTagTitle(tg);
          return `<span${ttl ? ` title="${pEsc(ttl)}"` : ''} class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getTagClass(tg)}">${pEsc(getTagLabel(tg))}</span>`;
        }).join('')}</div>`
      : '';

    const diffsHtml = diffs.length
      ? `<div class="space-y-2">
          <div class="text-[11px] font-bold uppercase tracking-wider text-muted">${pEsc(pTr('Уточнення порівняно з метрикою', 'Clarifications vs. metric book', 'Uzupelnienia wzgledem metryki'))}</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${diffs.map(d => {
              const st = getDiffClasses(d.kind);
              const mVal = d.metric
                ? pEsc(d.metric)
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
                    <span class="font-bold text-ink">${pEsc(d.permit)}</span>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>`
      : '';

    const extraHtml = permit.extra_persons
      ? `<div class="rounded-xl bg-white/90 border border-borderwarm p-3 text-xs text-ink/90">
          <strong class="text-ink">${pEsc(pTr('Додаткові особи / деталі:', 'Extra persons / details:', 'Dodatkowe osoby / szczegoly:'))}</strong>
          ${pEsc(permit.extra_persons)}
        </div>`
      : '';

    const versoHtml = permit.verso_file
      ? `<span class="inline-flex items-center px-2 py-0.5 rounded bg-ivory text-muted border border-borderwarm text-[11px] font-mono">${pEsc(pTr('Зворот', 'Verso', 'Rewers'))}: ${pEsc(permit.verso_file)}</span>`
      : '';

    const groomNameHtml = permit.groom_person_id
      ? `<a href="#/profile/person/${pEsc(permit.groom_person_id)}" class="font-bold text-burgundy hover:underline text-sm">${pEsc(permit.groom_name)} ${pEsc(permit.groom_surname)}</a>`
      : `<div class="font-bold text-ink text-sm">${pEsc(permit.groom_name)} ${pEsc(permit.groom_surname)}</div>`;

    const brideNameHtml = permit.bride_person_id
      ? `<a href="#/profile/person/${pEsc(permit.bride_person_id)}" class="font-bold text-burgundy hover:underline text-sm">${pEsc(permit.bride_name)} ${pEsc(permit.bride_surname)}</a>`
      : `<div class="font-bold text-ink text-sm">${pEsc(permit.bride_name)} ${pEsc(permit.bride_surname)}</div>`;

    const marriageLinkHtml = (options.showMarriageLink && permit.d1_marriage_id)
      ? `<a href="#/event/marriage/${pEsc(permit.d1_marriage_id)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-burgundyLight/60 text-burgundy border border-burgundy/25 hover:bg-burgundy hover:text-white transition-colors">
          <span>💍 ${pEsc(pTr('Картка шлюбу', 'Marriage card', 'Karta slubu'))} #${pEsc(permit.d1_marriage_id)}</span>
        </a>`
      : '';

    const popoutLinkHtml = options.showPopoutLink
      ? `<a href="#/permit/${encodeURIComponent(permit.file_name)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-ink border border-borderwarm hover:border-burgundy hover:text-burgundy transition-colors">${pEsc(pTr('Окрема сторінка', 'Full page', 'Pelna strona'))} ↗</a>`
      : '';

    return `
      <div class="rounded-2xl border border-amber-300/70 bg-gradient-to-b from-[#FDFBF7] to-[#FAF5EA] p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-2 border-b border-borderwarm pb-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-bold text-ink">📜 ${pEsc(pTr('Дозвіл на шлюб · ЛМУМ, шифр Рл 709', 'Marriage Permit · LMUM, Rl 709', 'Pozwolenie na slub · LMUM, Rl 709'))}</span>
              <span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-ochreLight text-ochre border border-ochre/30">${pEsc(getDocTypeLabel(permit.doc_type))}</span>
              <span class="text-xs font-mono text-muted">${pEsc(permit.file_name)}</span>
              ${versoHtml}
            </div>
            <div class="text-xs text-muted flex flex-wrap items-center gap-x-3 gap-y-1">
              <span><strong class="text-ink">${pEsc(pTr('Дата:', 'Date:', 'Data:'))}</strong> ${pEsc(fmtPermitDate(permit.doc_date, permit.year))}</span>
              ${permit.issuer ? `<span><strong class="text-ink">${pEsc(pTr('Видавник:', 'Issuer:', 'Wystawca:'))}</strong> ${pEsc(permit.issuer)}</span>` : ''}
              <span><strong class="text-ink">${pEsc(pTr('Мова:', 'Language:', 'Jezyk:'))}</strong> ${pEsc(getDocLangLabel(permit.language))}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            ${marriageLinkHtml}
            ${popoutLinkHtml}
            ${permit.scan_url ? `<a href="${pEsc(permit.scan_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-ochre text-white hover:bg-ochre/90 transition-colors">${pEsc(pTr('Відкрити скан', 'Open scan', 'Otworz skan'))} ↗</a>` : ''}
          </div>
        </div>

        ${tagsHtml}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="bg-white/90 rounded-xl border border-borderwarm p-3 space-y-0.5">
            <div class="text-[11px] uppercase tracking-wide text-muted font-semibold">${pEsc(pTr('Наречений', 'Groom', 'Pan mlody'))}</div>
            ${groomNameHtml}
            ${permit.groom_father ? `<div class="text-muted">${pEsc(pTr('Батько:', 'Father:', 'Ojciec:'))} ${pEsc(permit.groom_father)}</div>` : ''}
            ${permit.groom_status ? `<div class="text-ochre font-medium">${pEsc(permit.groom_status)}</div>` : ''}
            <div class="text-muted">${pEsc(permit.groom_village || '—')}${permit.groom_house ? `, ${pEsc(pTr('буд.', 'house', 'dom'))} ${pEsc(permit.groom_house)}` : ''}</div>
          </div>
          <div class="bg-white/90 rounded-xl border border-borderwarm p-3 space-y-0.5">
            <div class="text-[11px] uppercase tracking-wide text-muted font-semibold">${pEsc(pTr('Наречена', 'Bride', 'Panna mloda'))}</div>
            ${brideNameHtml}
            ${permit.bride_father ? `<div class="text-muted">${pEsc(pTr('Батько:', 'Father:', 'Ojciec:'))} ${pEsc(permit.bride_father)}</div>` : ''}
            ${permit.bride_status ? `<div class="text-ochre font-medium">${pEsc(permit.bride_status)}</div>` : ''}
            <div class="text-muted">${pEsc(permit.bride_village || '—')}${permit.bride_house ? `, ${pEsc(pTr('буд.', 'house', 'dom'))} ${pEsc(permit.bride_house)}` : ''}</div>
          </div>
        </div>

        ${diffsHtml}

        ${permit.translation_uk ? `
          <div class="space-y-1">
            <div class="text-[11px] font-bold uppercase tracking-wider text-muted">${pEsc(pTr('Український переклад', 'Ukrainian translation', 'Tlumaczenie ukrainskie'))}</div>
            <p class="text-sm text-ink leading-relaxed bg-white/90 rounded-xl border border-borderwarm p-3.5">${pEsc(permit.translation_uk)}</p>
          </div>
        ` : ''}

        ${extraHtml}

        ${permit.original_text ? `
          <div class="space-y-2">
            <button type="button" data-kv-toggle-orig="${pEsc(origKey)}" class="kv-toggle-orig-btn inline-flex items-center gap-1.5 text-xs font-semibold text-ochre hover:text-burgundy transition-colors">
              <span>${isOrigOpen ? '▾' : '▸'}</span>
              <span>${pEsc(isOrigOpen ? pTr('Сховати оригінал тексту', 'Hide original archival text', 'Ukryj tekst oryginalny') : pTr('Показати оригінал тексту', 'Show original archival text', 'Pokaz tekst oryginalny'))}</span>
            </button>
            <div data-kv-orig-box="${pEsc(origKey)}" class="${isOrigOpen ? '' : 'hidden'} rounded-r-xl p-3.5 text-xs sm:text-sm text-ink leading-relaxed italic font-serif bg-[#F4EFE4] border-l-4 border-ochre">${pEsc(permit.original_text)}</div>
          </div>
        ` : ''}

        ${permit.d1_match_note ? `<div class="text-xs text-muted pt-2 border-t border-borderwarm/80"><strong class="text-ink">${pEsc(pTr('Примітка зіставлення:', 'Matching note:', 'Notatka powiazania:'))}</strong> ${pEsc(permit.d1_match_note)}</div>` : ''}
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
            <span>${pEsc(pTr('Архівний дозвіл на шлюб', 'Archival Marriage Permit', 'Archiwalne pozwolenie na slub'))}${permits.length > 1 ? ` (${permits.length})` : ''}</span>
          </h2>
          <span class="text-xs font-medium px-2.5 py-1 rounded-full bg-sageLight text-sage">${pEsc(pTr('Оригінал метрики збережено без перезапису', 'Original metric preserved without overwrite', 'Oryginal metryki zachowany bez nadpisywania'))}</span>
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
            : pTr('Показати оригінал тексту', 'Show original archival text', 'Pokaz tekst oryginalny');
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
          ${pEsc(pTr('Завантаження архівного документа...', 'Loading archival document...', 'Ladowanie dokumentu archiwalnego...'))} (${pEsc(fileOrId || '')})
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
      document.title = `${p.file_name} (${fmtPermitDate(p.doc_date, p.year)}) — ${p.groom_surname || ''} × ${p.bride_surname || ''} | kamiankavoloska.org`;

      const marriageCardHtml = m
        ? `<section class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-burgundyLight text-burgundy">💍 ${pEsc(pTr('Пов’язаний запис у метриці шлюбів', 'Linked metric book marriage record', 'Powiazany wpis w ksiedze slubow'))}</span>
                <span class="text-xs font-mono text-muted">#${pEsc(m.id)}</span>
              </div>
              <div class="font-serif text-lg font-bold text-ink">
                ${pEsc(m.groom_name)} ${pEsc(m.groom_surname)} × ${pEsc(m.bride_name)} ${pEsc(m.bride_surname)}
              </div>
              <div class="text-xs text-muted">
                ${pEsc(fmtPermitDate(m.marriage_date, m.year))}${m.book ? ` · ${pEsc(pTr('Кн.', 'Book', 'Ks.'))} ${pEsc(m.book)}${m.page ? `, ${pEsc(pTr('стор.', 'p.', 'str.'))} ${pEsc(m.page)}` : ''}` : ''}
              </div>
            </div>
            <a href="#/event/marriage/${pEsc(m.id)}" class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors shrink-0">
              ${pEsc(pTr('Відкрити картку шлюбу →', 'Open marriage card →', 'Otworz karte slubu →'))}
            </a>
          </section>`
        : `<section class="bg-ochreLight/40 rounded-2xl border border-ochre/30 p-4 text-xs sm:text-sm text-ink">
            <strong>${pEsc(pTr('Немає в метричних книгах:', 'Not in metric books:', 'Brak w ksiegach metrykalnych:'))}</strong>
            ${pEsc(pTr('Цей шлюб зберігся лише в архівній справі дозволів на одруження (ЛМУМ, шифр Рл 709).', 'This marriage is preserved only in the archival marriage permits collection (LMUM, Rl 709).', 'Ten slub zachowal sie wylacznie w archiwalnym zbiorze pozwolen na slub (LMUM, Rl 709).'))}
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
              ${pEsc(p.groom_name)} ${pEsc(p.groom_surname)}
              <span class="text-muted font-sans font-normal mx-1">×</span>
              ${pEsc(p.bride_name)} ${pEsc(p.bride_surname)}
            </h1>
            <p class="text-sm text-muted">
              <strong class="text-burgundy">${pEsc(fmtPermitDate(p.doc_date, p.year))}</strong>
              ${p.issuer ? ` · ${pEsc(p.issuer)}` : ''}
            </p>
          </div>
        </section>

        ${renderPermitBlock(p, 'fullpage', { showMarriageLink: false, showPopoutLink: false, expandOriginalByDefault: true })}

        ${marriageCardHtml}
      `;
      window.kvBindPermitInteractions(mount);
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
    if (params.q !== undefined) permitState.q = String(params.q || '');
    if (params.tag) permitState.facet = String(params.tag);
    else if (params.unlinked === '1') permitState.facet = 'unlinked';
    else if (params.reset) permitState.facet = 'all';
    if (params.doc_type) permitState.docType = String(params.doc_type);
    else if (params.reset) permitState.docType = 'all';
    if (params.page) permitState.page = Math.max(1, parseInt(params.page, 10) || 1);
    else if (params.reset) permitState.page = 1;
  };

  window.kvRenderPermitsShell = function () {
    return `
      <div class="space-y-5">
        <div class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink">📜 ${pEsc(pTr('Дозволи на одруження (1806–1844)', 'Marriage Permits (1806–1844)', 'Pozwolenia na slub (1806–1844)'))}</h1>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-ochreLight text-ochre border border-ochre/30">${pEsc(pTr('ЛМУМ, шифр Рл 709', 'LMUM, Call No. Rl 709', 'LMUM, sygn. Rl 709'))}</span>
              </div>
              <p class="text-xs sm:text-sm text-muted mt-1">${pEsc(pTr('Повнотекстовий пошук по 490 дозволах домінії та церковних атестатах Кам’янки Волоської (український переклад, оригінали польською/німецькою/латиною, придомки, військові абшити, свідки).', 'Full-text search across 490 dominial marriage permits and banns certificates of Kamianka Voloska (translations, Polish/German/Latin originals, aliases, military discharge papers, witnesses).', 'Pelnotekstowe wyszukiwanie wsrod 490 pozwolen dominikalnych i swiadectw zapowiedzi Kamionki Woloskiej (tlumaczenia, oryginaly, przydomki, wojskowe abszyty, swiadkowie).'))}</p>
            </div>
            <button type="button" id="kv-permits-back-search" class="px-3 py-1.5 rounded-xl bg-ivory border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors shrink-0">← ${pEsc(pTr('Загальний пошук', 'General search', 'Wyszukiwanie ogolne'))}</button>
          </div>

          <div class="flex flex-col sm:flex-row gap-3">
            <div class="relative flex-1">
              <input id="kv-permits-q" type="text" value="${pEsc(permitState.q)}" placeholder="${pEsc(pTr('Прізвище, придомок, полк, абшит, свідок, село або текст...', 'Surname, alias, regiment, Abszet, witness, village or text...', 'Nazwisko, przydomek, pulk, abszyt, swiadek, wies lub tekst...'))}" class="w-full pl-4 pr-9 py-2.5 text-sm rounded-xl border border-borderwarm bg-parchment/50 focus:bg-white focus:outline-none focus:border-burgundy transition-colors" autocomplete="off" />
              <button type="button" id="kv-permits-q-clear" class="${permitState.q ? '' : 'hidden'} absolute right-2.5 top-2.5 text-xs font-bold text-muted hover:text-ink px-1.5 py-0.5 rounded">✕</button>
            </div>
            <div class="sm:w-64">
              <select id="kv-permits-doctype" class="w-full py-2.5 px-3 text-sm rounded-xl border border-borderwarm bg-parchment/50 focus:bg-white focus:outline-none focus:border-burgundy"></select>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="text-muted font-semibold">${pEsc(pTr('Приклади пошуку:', 'Quick examples:', 'Przyklady:'))}</span>
            ${['Маццукеллі', 'абшит', 'Бобровий', 'Пантелеймон', 'приймак'].map(ex =>
              `<button type="button" data-kv-quick-q="${pEsc(ex)}" class="kv-quick-q px-2.5 py-0.5 rounded-lg bg-ochreLight/70 text-ochre border border-ochre/25 hover:bg-ochre hover:text-white transition-colors font-medium">${pEsc(ex)}</button>`
            ).join('')}
          </div>

          <div id="kv-permits-facets" class="flex flex-wrap gap-1.5 pt-2 border-t border-borderwarm/70"></div>
        </div>

        <div id="kv-permits-results" class="space-y-3">
          <div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${pEsc(pTr('Завантаження дозволів...', 'Loading permits...', 'Ladowanie pozwolen...'))}</div>
        </div>
      </div>
    `;
  };

  let searchDebounce = null;

  async function fetchAndRenderPermits() {
    const resMount = document.getElementById('kv-permits-results');
    const facetsMount = document.getElementById('kv-permits-facets');
    const dtSelect = document.getElementById('kv-permits-doctype');
    if (!resMount) return;

    const mySeq = ++permitState.reqSeq;
    const qs = new URLSearchParams({
      page: String(permitState.page),
      pageSize: String(permitState.pageSize)
    });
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
      const f = data.facets || { total: 0, linked: 0, unlinked: 0, doc_types: {}, tags: {} };

      if (dtSelect) {
        const dts = f.doc_types || {};
        const opts = [
          { v: 'all', l: `${pTr('Усі типи документів', 'All document types', 'Wszystkie typy dokumentow')} (${f.total || 0})` },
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
            permitState.page = 1;
            fetchAndRenderPermits();
          });
        });
      }

      const total = Number(data.total || 0);
      const totalPages = Math.max(1, Math.ceil(total / permitState.pageSize));
      const curPage = Math.min(permitState.page, totalPages);

      if (!items.length) {
        resMount.innerHTML = `
          <div class="bg-white rounded-2xl border border-borderwarm p-10 text-center space-y-3">
            <p class="text-sm text-muted">${pEsc(pTr('За вашим запитом дозволів не знайдено.', 'No permits match your query.', 'Brak pozwolen dla tego zapytania.'))}</p>
            <button type="button" id="kv-permits-reset-btn" class="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors">${pEsc(pTr('Скинути фільтри', 'Reset filters', 'Resetuj filtry'))}</button>
          </div>`;
        document.getElementById('kv-permits-reset-btn')?.addEventListener('click', () => {
          permitState.q = '';
          permitState.facet = 'all';
          permitState.docType = 'all';
          permitState.page = 1;
          const qi = document.getElementById('kv-permits-q');
          if (qi) qi.value = '';
          document.getElementById('kv-permits-q-clear')?.classList.add('hidden');
          fetchAndRenderPermits();
        });
        return;
      }

      const cardsHtml = items.map(p => {
        const linkedBadge = p.d1_marriage_id
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sageLight text-sage">${pEsc(pTr('Шлюб у метриці', 'In metric book', 'Slub w metryce'))} #${pEsc(p.d1_marriage_id)}</span>`
          : `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ochreLight text-ochre">${pEsc(pTr('Немає в метриках', 'Not in metrics', 'Brak w metrykach'))}</span>`;
        const tagChips = (p.tags || []).map(tg =>
          `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getTagClass(tg)}">${pEsc(getTagLabel(tg))}</span>`
        ).join('');
        const diffCount = Array.isArray(p.diffs) ? p.diffs.length : 0;
        const diffChip = diffCount
          ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-900 border border-amber-200">${pEsc(pTr('Уточнень:', 'Clarifications:', 'Uzupelnien:'))} ${diffCount}</span>`
          : '';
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
              ${pEsc(p.groom_name)} ${pEsc(p.groom_surname)}
              <span class="text-muted font-sans font-normal mx-1">×</span>
              ${pEsc(p.bride_name)} ${pEsc(p.bride_surname)}
            </div>
            <div class="text-xs text-muted">
              ${pEsc([p.groom_village ? `${p.groom_village}${p.groom_house ? ` #${p.groom_house}` : ''}` : '', p.bride_village ? `${p.bride_village}${p.bride_house ? ` #${p.bride_house}` : ''}` : ''].filter(Boolean).join(' · '))}
            </div>
            ${p.translation_uk ? `<p class="text-xs sm:text-sm text-ink/85 line-clamp-2">${pEsc(p.translation_uk)}</p>` : ''}
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div class="flex flex-wrap gap-1.5">${tagChips}${diffChip}</div>
              <span class="text-xs font-semibold text-burgundy">${pEsc(pTr('Відкрити в новій вкладці ↗', 'Open in new tab ↗', 'Otworz w nowej karcie ↗'))}</span>
            </div>
          </a>
        `;
      }).join('');

      const pagerHtml = totalPages > 1
        ? `<div class="flex items-center justify-between gap-2 pt-2">
            <button type="button" id="kv-permits-prev" ${curPage <= 1 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy disabled:opacity-40">← ${pEsc(pTr('Попередня', 'Previous', 'Poprzednia'))}</button>
            <span class="text-xs font-semibold text-muted">${pEsc(pTr('Сторінка', 'Page', 'Strona'))} ${curPage} / ${totalPages}</span>
            <button type="button" id="kv-permits-next" ${curPage >= totalPages ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy disabled:opacity-40">${pEsc(pTr('Наступна', 'Next', 'Nastepna'))} →</button>
          </div>`
        : '';

      resMount.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted">
          <span class="font-semibold text-ink">${pEsc(pTr('Знайдено документів:', 'Documents found:', 'Znaleziono dokumentow:'))} ${total}</span>
          <span>${pEsc(pTr('Кожен документ відкривається на окремій сторінці в новій вкладці', 'Each document opens on a full page in a new tab', 'Kazdy dokument otwiera sie na pelnej stronie w nowej karcie'))}</span>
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
    } catch (err) {
      if (mySeq !== permitState.reqSeq) return;
      resMount.innerHTML = `<div class="bg-white rounded-2xl border border-red-200 p-6 text-center text-sm text-burgundy">${pEsc(err.message || 'Error')}</div>`;
    }
  }

  window.kvBindPermitsShell = function () {
    const qInput = document.getElementById('kv-permits-q');
    const qClear = document.getElementById('kv-permits-q-clear');
    const dtSelect = document.getElementById('kv-permits-doctype');

    document.getElementById('kv-permits-back-search')?.addEventListener('click', () => {
      if (typeof window.navigate === 'function') window.navigate('search');
      else window.location.hash = '#/search';
    });

    qInput?.addEventListener('input', (e) => {
      permitState.q = e.target.value;
      permitState.page = 1;
      qClear?.classList.toggle('hidden', !permitState.q);
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(fetchAndRenderPermits, 260);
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

    fetchAndRenderPermits();
  };
})();
