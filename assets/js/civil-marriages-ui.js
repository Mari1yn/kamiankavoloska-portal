// =========================================================================
// DALO Civil Registry: Marriage Acts UI (Акти РАЦС · ДАЛО Р-3321-21-3, 1940)
// Matches the rich Registry search UX: multi-tag autocomplete, precision
// modes, collapsible advanced field search, village chips & UK/EN/PL i18n.
// =========================================================================
(function () {
  const PAGE_SIZE = 25;

  const cmState = {
    surnames: [],
    names: [],
    villages: [],
    mode: 'variants',
    q: '',
    father: '',
    nationality: '',
    marital: '',
    birthYearFrom: '',
    birthYearTo: '',
    showAdv: false,
    page: 1,
    total: 0,
    totalAll: 180,
    villagesList: [],
    facets: { surnames: [], names: [], fathers: [], villages: [] },
    reqSeq: 0,
  };

  function getLang() {
    const raw = (typeof window.kvGetLang === 'function' ? window.kvGetLang() : (window.state && window.state.lang)) || 'ua';
    return raw === 'en' ? 'en' : (raw === 'pl' ? 'pl' : 'ua');
  }

  function cTr(ua, en, pl) {
    const l = getLang();
    if (l === 'pl') return pl;
    if (l === 'en') return en;
    return ua;
  }

  function cEsc(s) {
    if (typeof window.esc === 'function') return window.esc(s);
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cTranslit(val, kind) {
    const s = String(val || '').trim();
    if (!s) return '';
    const l = getLang();
    if (l === 'ua') return s;
    if (typeof window.translitCyr === 'function') {
      return window.translitCyr(s, l, kind);
    }
    return s;
  }

  function cName(v) { return cTranslit(v, 'name'); }
  function cSurname(v) { return cTranslit(v, 'surname'); }
  function cVillage(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    if (getLang() === 'pl' && s === 'Біла') return 'Biała';
    return cTranslit(s, 'village');
  }

  function cAddress(v) {
    let s = String(v || '').trim();
    if (!s) return '';
    const l = getLang();
    if (l === 'ua') return s;
    const isPl = l === 'pl';
    const repls = [
      [/Магерівський\s+р-н/gi, isPl ? 'rejon magierowski' : 'Maheriv district'],
      [/р-н\s+Магерів/gi, isPl ? 'rejon magierowski' : 'Maheriv district'],
      [/Львівська\s+обл\.?/gi, isPl ? 'obwód lwowski' : 'Lviv region'],
      [/обл\.?\s+Львівська/gi, isPl ? 'obwód lwowski' : 'Lviv region'],
      [/обл\.?\s+Львів(?!ськ)/gi, isPl ? 'obwód lwowski' : 'Lviv region'],
      [/Біла\s+Колонія/gi, isPl ? 'Biała Kolonia' : 'Bila Koloniia'],
      [/Біла\s+Крименка/gi, isPl ? 'Biała Krymienka' : 'Bila Krymenka'],
      [/Біла\s+Підліся/gi, isPl ? 'Biała Podlesie' : 'Bila Pidlisia'],
      [/Біла\s+Мурована/gi, isPl ? 'Biała Murowana' : 'Bila Murovana'],
      [/Кам['’]яна\s+Гора/gi, isPl ? 'Kamienna Góra' : 'Kamiana Hora'],
      [/Старе\s+Село/gi, isPl ? 'Stare Sioło' : 'Stare Selo'],
      [/Кам['’]янка/gi, isPl ? 'Kamionka' : 'Kamianka'],
      [/Магерів/gi, isPl ? 'Magierów' : 'Maheriv'],
      [/Монастирок/gi, isPl ? 'Monastyrek' : 'Monastyrok'],
      [/Городжів/gi, isPl ? 'Horodzów' : 'Horodzhiv'],
      [/Дубрівка/gi, isPl ? 'Dąbrówka' : 'Dubrivka'],
      [/Бишків/gi, isPl ? 'Byszków' : 'Byshkiv'],
      [/Замок/gi, isPl ? 'Zamek' : 'Zamok'],
      [/Липник/gi, isPl ? 'Lipnik' : 'Lypnyk'],
      [/Голе/gi, isPl ? 'Hołe' : 'Hole'],
      [/Біла/gi, isPl ? 'Biała' : 'Bila'],
      [/Колонія/gi, isPl ? 'Kolonia' : 'Koloniia'],
      [/Сільрада/gi, isPl ? 'Rada wiejska' : 'Village council'],
      [/сільрада/gi, isPl ? 'rada wiejska' : 'village council'],
      [/с\/р/gi, isPl ? 'rada wiejska' : 'village council'],
      [/присілок/gi, isPl ? 'przysiółek' : 'hamlet'],
      [/хутір/gi, isPl ? 'chutor' : 'hamlet'],
      [/буд\.\s*№?/gi, isPl ? 'dom nr ' : 'house #'],
      [/вул\./gi, isPl ? 'ul.' : 'St.'],
      [/(^|[\s,(])с\.\s*/gi, isPl ? '$1wieś ' : '$1v. '],
      [/№/g, isPl ? 'nr ' : '#'],
    ];
    for (const [rx, rep] of repls) s = s.replace(rx, rep);
    return cTranslit(s, 'village');
  }

  function cFullName(name, surnameBefore, surnameAfter) {
    const n = cName(name);
    const sb = cSurname(surnameBefore);
    const sa = cSurname(surnameAfter);
    const base = [n, sb].filter(Boolean).join(' ');
    if (sa && sb && sa.toLowerCase() !== sb.toLowerCase()) {
      return `${base} → ${sa}`;
    }
    return base || '—';
  }

  function cMarital(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    const l = getLang();
    if (l === 'ua') return s;
    const low = s.toLowerCase();
    if (low.includes('не перебуває') || low.includes('не одруж') || low.includes('незаміж')) {
      return l === 'pl' ? 'stan wolny' : 'unmarried';
    }
    if (low.includes('парубок') || low.includes('холост')) {
      return l === 'pl' ? 'kawaler' : 'bachelor';
    }
    if (low.includes('дівчина')) {
      return l === 'pl' ? 'panna' : 'spinster';
    }
    if (low.includes('вдівець') || low.includes('удовець') || low.includes('удівець')) return l === 'pl' ? 'wdowiec' : 'widower';
    if (low.includes('вдова') || low.includes('удова')) return l === 'pl' ? 'wdowa' : 'widow';
    if (low.includes('розлуч') || low.includes('розвед')) return l === 'pl' ? 'rozwiedziony/a' : 'divorced';
    return s;
  }

  function cNat(val) {
    const s = String(val || '').trim();
    if (!s || getLang() === 'ua') return s;
    const m = {
      'українець': ['Ukrainian', 'Ukrainiec'],
      'українка': ['Ukrainian', 'Ukrainka'],
      'поляк': ['Polish', 'Polak'],
      'полька': ['Polish', 'Polka'],
      'єврей': ['Jewish', 'Żyd'],
      'єврейка': ['Jewish', 'Żydówka'],
      'росіянин': ['Russian', 'Rosjanin'],
      'росіянка': ['Russian', 'Rosjanka'],
    }[s.toLowerCase()];
    return m ? (getLang() === 'pl' ? m[1] : m[0]) : s;
  }

  function syncUrlHash() {
    const sp = new URLSearchParams();
    if (cmState.surnames.length) sp.set('surnames', cmState.surnames.join(','));
    if (cmState.names.length) sp.set('names', cmState.names.join(','));
    if (cmState.villages.length) sp.set('villages', cmState.villages.join(','));
    if (cmState.mode && cmState.mode !== 'variants') sp.set('mode', cmState.mode);
    if (cmState.q) sp.set('q', cmState.q);
    if (cmState.father) sp.set('father', cmState.father);
    if (cmState.nationality) sp.set('nationality', cmState.nationality);
    if (cmState.marital) sp.set('marital', cmState.marital);
    if (cmState.birthYearFrom) sp.set('birthYearFrom', cmState.birthYearFrom);
    if (cmState.birthYearTo) sp.set('birthYearTo', cmState.birthYearTo);
    if (cmState.page > 1) sp.set('page', String(cmState.page));
    const qs = sp.toString();
    const target = qs ? `#/civil-marriages?${qs}` : '#/civil-marriages';
    if (window.location.hash !== target) {
      if (window.state) window.state._skipNextHash = true;
      window.location.hash = target;
    }
  }

  window.kvApplyCivilMarriagesParams = function (params) {
    const p = params || {};
    if (p.reset) {
      cmState.surnames = [];
      cmState.names = [];
      cmState.villages = [];
      cmState.mode = 'variants';
      cmState.q = '';
      cmState.father = '';
      cmState.nationality = '';
      cmState.marital = '';
      cmState.birthYearFrom = '';
      cmState.birthYearTo = '';
      cmState.page = 1;
    }
    const splitVal = (v) => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
    if (p.surnames !== undefined) cmState.surnames = splitVal(p.surnames);
    if (p.names !== undefined) cmState.names = splitVal(p.names);
    if (p.villages !== undefined) cmState.villages = splitVal(p.villages);
    else if (p.village !== undefined) cmState.villages = splitVal(p.village);
    if (p.mode !== undefined && ['exact', 'variants', 'fuzzy'].includes(p.mode)) cmState.mode = p.mode;
    if (p.q !== undefined) cmState.q = String(p.q || '').trim();
    if (p.father !== undefined) cmState.father = String(p.father || '').trim();
    if (p.nationality !== undefined) cmState.nationality = String(p.nationality || '').trim();
    if (p.marital !== undefined) cmState.marital = String(p.marital || '').trim();
    if (p.birthYearFrom !== undefined) cmState.birthYearFrom = String(p.birthYearFrom || '').trim();
    if (p.birthYearTo !== undefined) cmState.birthYearTo = String(p.birthYearTo || '').trim();
    if (p.page !== undefined) cmState.page = Math.max(1, Number(p.page) || 1);
    if (cmState.father || cmState.nationality || cmState.marital || cmState.birthYearFrom || cmState.birthYearTo || cmState.q) {
      cmState.showAdv = true;
    }
  };

  function renderItemCard(item) {
    const id = String(item.id || '');
    const groomFull = cFullName(item.groom_name, item.groom_surname_before, item.groom_surname_after);
    const brideFull = cFullName(item.bride_name, item.bride_surname_before, item.bride_surname_after);
    const vill = cVillage(item.village);
    const dt = String(item.marriage_date || item.year || '—');
    const arkLabel = item.ark ? `${cTr('арк.', 'fol.', 'k.')} ${item.ark}` : '';
    const actLabel = item.act_no ? `${cTr('акт №', 'act #', 'akt nr ')}${item.act_no}` : '';
    const rawRef = String(item.archive_ref || 'ДАЛО Р-3321-21-3');
    const refDisp = getLang() === 'ua' ? rawRef : rawRef.replace(/ДАЛО/g, 'DALO').replace(/Р-/g, 'R-');
    const refMeta = [refDisp, arkLabel, actLabel].filter(Boolean).join(' · ');

    const gMeta = [];
    if (item.groom_father) gMeta.push(`${cTr('батько', 'father', 'ojciec')}: ${cName(item.groom_father)}`);
    if (item.groom_age) gMeta.push(`${item.groom_age} ${cTr('р.', 'y.o.', 'l.')}`);
    if (item.groom_birth_date) gMeta.push(`${cTr('нар.', 'b.', 'ur.')} ${item.groom_birth_date}`);
    if (item.groom_nationality) gMeta.push(cNat(item.groom_nationality));
    const gMar = cMarital(item.groom_marital_status);
    if (gMar) gMeta.push(gMar);

    const bMeta = [];
    if (item.bride_father) bMeta.push(`${cTr('батько', 'father', 'ojciec')}: ${cName(item.bride_father)}`);
    if (item.bride_age) bMeta.push(`${item.bride_age} ${cTr('р.', 'y.o.', 'l.')}`);
    if (item.bride_birth_date) bMeta.push(`${cTr('нар.', 'b.', 'ur.')} ${item.bride_birth_date}`);
    if (item.bride_nationality) bMeta.push(cNat(item.bride_nationality));
    const bMar = cMarital(item.bride_marital_status);
    if (bMar) bMeta.push(bMar);

    const gAddr = item.groom_address ? cAddress(item.groom_address) : '';
    const bAddr = item.bride_address ? cAddress(item.bride_address) : '';

    return `
      <article class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-2xs hover:border-sky-700/40 transition-colors" data-no-i18n="1">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-borderwarm/70">
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-900">🏛️ ${cEsc(id)}</span>
            <span class="text-sm font-semibold text-ink">${cEsc(dt)}</span>
            ${vill ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-parchment text-ink border border-borderwarm/80">${cEsc(vill)}</span>` : ''}
            <span class="text-xs text-muted">${cEsc(refMeta)}</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${item.scan_url ? `<a href="${cEsc(item.scan_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-ochreLight text-ochre hover:bg-ochre hover:text-white transition-colors"><i data-lucide="external-link" class="w-3.5 h-3.5"></i><span>${cEsc(cTr('Скан', 'Scan', 'Skan'))}</span></a>` : ''}
            <button type="button" data-cm-open="${cEsc(id)}" class="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-sky-700 text-white hover:bg-sky-800 transition-colors">
              <span>${cEsc(cTr('Детальніше', 'Details', 'Szczegóły'))}</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3">
          <div class="rounded-xl bg-parchment/55 border border-borderwarm/70 p-3 space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider text-muted">${cEsc(cTr('Наречений', 'Groom', 'Pan młody'))}</span>
              ${item.groom_person_id ? `<button type="button" data-cm-person="${cEsc(item.groom_person_id)}" class="text-[11px] font-semibold text-burgundy hover:underline">${cEsc(cTr('Профіль →', 'Profile →', 'Profil →'))}</button>` : ''}
            </div>
            <p class="font-serif text-base font-bold text-ink leading-snug">${cEsc(groomFull)}</p>
            ${gMeta.length ? `<p class="text-xs text-muted">${cEsc(gMeta.join(' · '))}</p>` : ''}
            ${gAddr ? `<p class="text-[11px] text-muted/90">${cEsc(gAddr)}</p>` : ''}
          </div>
          <div class="rounded-xl bg-parchment/55 border border-borderwarm/70 p-3 space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider text-muted">${cEsc(cTr('Наречена', 'Bride', 'Panna młoda'))}</span>
              ${item.bride_person_id ? `<button type="button" data-cm-person="${cEsc(item.bride_person_id)}" class="text-[11px] font-semibold text-burgundy hover:underline">${cEsc(cTr('Профіль →', 'Profile →', 'Profil →'))}</button>` : ''}
            </div>
            <p class="font-serif text-base font-bold text-ink leading-snug">${cEsc(brideFull)}</p>
            ${bMeta.length ? `<p class="text-xs text-muted">${cEsc(bMeta.join(' · '))}</p>` : ''}
            ${bAddr ? `<p class="text-[11px] text-muted/90">${cEsc(bAddr)}</p>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  function renderResults(data) {
    const listEl = document.getElementById('cm-results-list');
    const summaryEl = document.getElementById('cm-results-summary');
    const countEl = document.getElementById('cm-total-count');
    const pagerEl = document.getElementById('cm-pagination');
    if (!listEl) return;

    const items = Array.isArray(data?.items) ? data.items : [];
    const total = Number(data?.total || 0);
    cmState.total = total;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const curPage = Math.min(cmState.page, totalPages);
    cmState.page = curPage;

    if (countEl) {
      countEl.textContent = cTr(`Знайдено записів: ${total}`, `Records found: ${total}`, `Znaleziono wpisów: ${total}`);
    }
    if (summaryEl) {
      summaryEl.textContent = cTr(
        `Показано ${items.length} з ${total} · сторінка ${curPage} з ${totalPages}`,
        `Showing ${items.length} of ${total} · page ${curPage} of ${totalPages}`,
        `Pokazano ${items.length} z ${total} · strona ${curPage} z ${totalPages}`
      );
    }

    if (!items.length) {
      listEl.innerHTML = `
        <div class="bg-white rounded-2xl border border-borderwarm p-8 text-center space-y-2" data-no-i18n="1">
          <p class="font-serif text-lg font-bold text-ink">${cEsc(cTr('За вашим запитом актів не знайдено', 'No civil marriage acts matched your query', 'Nie znaleziono aktów pasujących do zapytania'))}</p>
          <p class="text-xs text-muted">${cEsc(cTr('Спробуйте змінити точність пошуку на «Варіації імен + рід» або скинути фільтри.', 'Try switching precision to "Name variants + family" or resetting filters.', 'Spróbuj zmienić dokładność na „Warianty imion + ród” lub wyczyść filtry.'))}</p>
        </div>
      `;
    } else {
      listEl.innerHTML = items.map(renderItemCard).join('');
    }

    if (pagerEl) {
      if (totalPages <= 1) {
        pagerEl.innerHTML = '';
      } else {
        pagerEl.innerHTML = `
          <div class="flex items-center justify-between gap-2 pt-2" data-no-i18n="1">
            <button type="button" id="cm-prev-page" ${curPage <= 1 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-borderwarm bg-white text-ink hover:bg-parchment disabled:opacity-40 disabled:cursor-not-allowed transition-colors">← ${cEsc(cTr('Попередня', 'Previous', 'Poprzednia'))}</button>
            <span class="text-xs font-medium text-muted">${cEsc(cTr(`Сторінка ${curPage} з ${totalPages}`, `Page ${curPage} of ${totalPages}`, `Strona ${curPage} z ${totalPages}`))}</span>
            <button type="button" id="cm-next-page" ${curPage >= totalPages ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-borderwarm bg-white text-ink hover:bg-parchment disabled:opacity-40 disabled:cursor-not-allowed transition-colors">${cEsc(cTr('Наступна', 'Next', 'Następna'))} →</button>
          </div>
        `;
        document.getElementById('cm-prev-page')?.addEventListener('click', () => {
          if (cmState.page > 1) {
            cmState.page -= 1;
            loadCivilMarriages(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        });
        document.getElementById('cm-next-page')?.addEventListener('click', () => {
          if (cmState.page < totalPages) {
            cmState.page += 1;
            loadCivilMarriages(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        });
      }
    }

    listEl.querySelectorAll('[data-cm-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cmId = btn.dataset.cmOpen;
        if (cmId && typeof window.navigate === 'function') {
          window.navigate('event', { type: 'civil_marriage', id: cmId });
        }
      });
    });

    listEl.querySelectorAll('[data-cm-person]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.cmPerson;
        if (pid && typeof window.navigate === 'function') {
          window.navigate('person', pid);
        }
      });
    });

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function renderVillageChips(villages) {
    const chipsEl = document.getElementById('cm-village-chips');
    if (!chipsEl || !Array.isArray(villages) || !villages.length) return;
    const top = villages.slice(0, 8);
    const activeSet = new Set(cmState.villages);
    const chips = [
      `<button type="button" data-cm-chip="" class="px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${!cmState.villages.length ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${cEsc(cTr('Усі', 'All', 'Wszystkie'))}</button>`,
      ...top.map(v => {
        const active = activeSet.has(v.village);
        return `<button type="button" data-cm-chip="${cEsc(v.village)}" class="px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${active ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${cEsc(cVillage(v.village))} <span class="opacity-75">(${Number(v.c || 0)})</span></button>`;
      })
    ];
    chipsEl.innerHTML = chips.join('');
    chipsEl.querySelectorAll('[data-cm-chip]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.cmChip || '';
        cmState.villages = val ? [val] : [];
        cmState.page = 1;
        mountTagInputs();
        loadCivilMarriages(true);
      });
    });
  }

  async function loadCivilMarriages(updateHash) {
    const mySeq = ++cmState.reqSeq;
    const listEl = document.getElementById('cm-results-list');
    if (listEl) {
      listEl.innerHTML = `<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted" data-no-i18n="1">${cEsc(cTr('Завантаження актів ДАЛО…', 'Loading DALO civil acts…', 'Ładowanie aktów DALO…'))}</div>`;
    }
    if (updateHash) syncUrlHash();

    const qs = new URLSearchParams();
    qs.set('limit', String(PAGE_SIZE));
    qs.set('offset', String((cmState.page - 1) * PAGE_SIZE));
    qs.set('mode', cmState.mode || 'variants');
    if (cmState.surnames.length) qs.set('surnames', cmState.surnames.join(','));
    if (cmState.names.length) qs.set('names', cmState.names.join(','));
    if (cmState.villages.length) qs.set('villages', cmState.villages.join(','));
    if (cmState.q) qs.set('q', cmState.q);
    if (cmState.father) qs.set('father', cmState.father);
    if (cmState.nationality) qs.set('nationality', cmState.nationality);
    if (cmState.marital) qs.set('marital', cmState.marital);
    if (cmState.birthYearFrom) qs.set('birthYearFrom', cmState.birthYearFrom);
    if (cmState.birthYearTo) qs.set('birthYearTo', cmState.birthYearTo);

    try {
      const resp = await fetch(`/api/civil-marriages?${qs.toString()}`);
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'API error');
      if (mySeq !== cmState.reqSeq) return;
      if (Array.isArray(data?.villages) && data.villages.length) {
        cmState.villagesList = data.villages;
        cmState.totalAll = data.villages.reduce((acc, x) => acc + Number(x.c || 0), 0) || 180;
      }
      if (data?.facets) {
        cmState.facets = {
          surnames: Array.isArray(data.facets.surnames) ? data.facets.surnames : [],
          names: Array.isArray(data.facets.names) ? data.facets.names : [],
          fathers: Array.isArray(data.facets.fathers) ? data.facets.fathers : [],
          villages: Array.isArray(data.facets.villages) ? data.facets.villages : [],
        };
      }
      renderVillageChips(cmState.villagesList);
      renderResults(data);
    } catch (err) {
      if (mySeq !== cmState.reqSeq) return;
      if (listEl) {
        listEl.innerHTML = `<div class="bg-white rounded-2xl border border-burgundy/30 p-6 text-center text-sm text-burgundy" data-no-i18n="1">${cEsc(cTr('Не вдалося завантажити акти ДАЛО', 'Failed to load DALO civil acts', 'Nie udało się załadować aktów DALO'))}: ${cEsc(err?.message || err)}</div>`;
      }
    }
  }

  let debounceTimer = null;
  function triggerSearch(immediate) {
    cmState.page = 1;
    clearTimeout(debounceTimer);
    if (immediate) loadCivilMarriages(true);
    else debounceTimer = setTimeout(() => loadCivilMarriages(true), 280);
  }

  function mountTagInputs() {
    if (typeof window.mountTagInput !== 'function') return;
    window.mountTagInput(
      'cm-surnames-host',
      'cm_sur',
      cmState.surnames,
      cTr('Прізвище...', 'Surname...', 'Nazwisko...'),
      () => cmState.facets.surnames.length ? cmState.facets.surnames : ((window.state?.vocab?.surnames) || []),
      (vals, imm) => { cmState.surnames = vals; triggerSearch(imm); }
    );
    window.mountTagInput(
      'cm-names-host',
      'cm_nam',
      cmState.names,
      cTr("Ім'я...", 'First name...', 'Imię...'),
      () => cmState.facets.names.length ? cmState.facets.names : ((window.state?.vocab?.names) || []),
      (vals, imm) => { cmState.names = vals; triggerSearch(imm); }
    );
    window.mountTagInput(
      'cm-villages-host',
      'cm_vil',
      cmState.villages,
      cTr('Село...', 'Village...', 'Miejscowość...'),
      () => cmState.facets.villages,
      (vals, imm) => { cmState.villages = vals; triggerSearch(imm); }
    );
  }

  function updateModeButtons() {
    document.querySelectorAll('[data-cm-mode]').forEach(btn => {
      const active = btn.dataset.cmMode === cmState.mode;
      btn.className = `px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${active ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-ink border-borderwarm hover:border-burgundy'}`;
    });
  }

  window.renderCivilMarriages = function () {
    const modeBtns = [
      ['exact', cTr('Точний', 'Exact', 'Dokładny')],
      ['variants', cTr('Варіації імен + рід', 'Name variants + family', 'Warianty imion + ród')],
      ['fuzzy', cTr('Нечіткий (1–2 літери)', 'Fuzzy (1–2 letters)', 'Przybliżony (1–2 litery)')],
    ];
    return `
      <div class="max-w-5xl mx-auto space-y-5" data-no-i18n="1">
        <section class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2 mb-1">
                <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink leading-tight">
                  ${cEsc(cTr('Реєстр актів РАЦС (ДАЛО)', 'Civil Registry Marriage Acts (DALO)', 'Rejestr aktów USC (DALO)'))}
                </h1>
                <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-900">🏛️ ${cEsc(cTr('ДАЛО Р-3321-21-3 · 1940', 'DALO R-3321-21-3 · 1940', 'DALO R-3321-21-3 · 1940'))}</span>
              </div>
              <p id="cm-total-count" class="text-xs font-semibold text-muted">${cEsc(cTr('Знайдено записів: 180', 'Records found: 180', 'Znaleziono wpisów: 180'))}</p>
            </div>
            <div class="flex items-center gap-2.5">
              <button type="button" id="cm-adv-toggle" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment/70 hover:bg-parchment text-xs font-semibold text-ink transition-colors">
                <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-burgundy"></i>
                <span>${cEsc(cTr('Розширений пошук по полях', 'Advanced field search', 'Wyszukiwanie zaawansowane'))}</span>
              </button>
              <button type="button" id="cm-reset-btn" class="text-xs font-semibold text-muted hover:text-burgundy transition-colors px-1.5 py-1">
                ${cEsc(cTr('Скинути', 'Reset', 'Wyczyść'))}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr('Прізвище (можна кілька)', 'Surname (multiple)', 'Nazwisko (można kilka)'))}</label>
              <div id="cm-surnames-host"></div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr("Ім'я (можна кілька)", 'First name (multiple)', 'Imię (można kilka)'))}</label>
              <div id="cm-names-host"></div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr('Село (можна кілька)', 'Village (multiple)', 'Miejscowość (można kilka)'))}</label>
              <div id="cm-villages-host"></div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs text-muted mr-1">${cEsc(cTr('Точність:', 'Precision:', 'Dokładność:'))}</span>
              ${modeBtns.map(([val, lbl]) => `
                <button type="button" data-cm-mode="${val}" class="px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${cmState.mode === val ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-ink border-borderwarm hover:border-burgundy'}">${cEsc(lbl)}</button>
              `).join('')}
            </div>
            <div class="flex items-center gap-1.5 text-xs text-muted">
              <span>${cEsc(cTr('Рік нар.:', 'Birth year:', 'Rok ur.:'))}</span>
              <input id="cm-by-from" type="number" min="1860" max="1926" value="${cEsc(cmState.birthYearFrom)}" placeholder="${cEsc(cTr('Від', 'From', 'Od'))}" class="w-16 px-2 py-1 rounded-lg border border-borderwarm bg-white text-xs text-ink focus:outline-none focus:border-burgundy" />
              <span>–</span>
              <input id="cm-by-to" type="number" min="1860" max="1926" value="${cEsc(cmState.birthYearTo)}" placeholder="${cEsc(cTr('До', 'To', 'Do'))}" class="w-16 px-2 py-1 rounded-lg border border-borderwarm bg-white text-xs text-ink focus:outline-none focus:border-burgundy" />
            </div>
          </div>

          <div id="cm-adv-panel" class="${cmState.showAdv ? '' : 'hidden'} pt-3 border-t border-borderwarm/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr('Ім’я батька', "Father's name", 'Imię ojca'))}</label>
              <input id="cm-father-inp" type="text" value="${cEsc(cmState.father)}" placeholder="${cEsc(cTr('Напр. Іван, Григорій...', 'e.g. Ivan, Hryhoriy...', 'np. Jan, Grzegorz...'))}" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-parchment/30 text-xs text-ink focus:outline-none focus:border-burgundy focus:bg-white" />
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr('Національність', 'Nationality', 'Narodowość'))}</label>
              <select id="cm-nat-sel" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-parchment/30 text-xs text-ink focus:outline-none focus:border-burgundy focus:bg-white">
                <option value="">${cEsc(cTr('Усі національності', 'All nationalities', 'Wszystkie narodowości'))}</option>
                <option value="ukrainian" ${cmState.nationality === 'ukrainian' ? 'selected' : ''}>${cEsc(cTr('Українець / Українка', 'Ukrainian', 'Ukrainiec / Ukrainka'))}</option>
                <option value="polish" ${cmState.nationality === 'polish' ? 'selected' : ''}>${cEsc(cTr('Поляк / Полька', 'Polish', 'Polak / Polka'))}</option>
                <option value="jewish" ${cmState.nationality === 'jewish' ? 'selected' : ''}>${cEsc(cTr('Єврей / Єврейка', 'Jewish', 'Żyd / Żydówka'))}</option>
                <option value="russian" ${cmState.nationality === 'russian' ? 'selected' : ''}>${cEsc(cTr('Росіянин / Росіянка', 'Russian', 'Rosjanin / Rosjanka'))}</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr('Сімейний стан', 'Marital status', 'Stan cywilny'))}</label>
              <select id="cm-marital-sel" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-parchment/30 text-xs text-ink focus:outline-none focus:border-burgundy focus:bg-white">
                <option value="">${cEsc(cTr('Будь-який', 'Any', 'Dowolny'))}</option>
                <option value="single" ${cmState.marital === 'single' ? 'selected' : ''}>${cEsc(cTr('У шлюбі не перебуває', 'Unmarried', 'Stan wolny'))}</option>
                <option value="widowed" ${cmState.marital === 'widowed' ? 'selected' : ''}>${cEsc(cTr('Удова / Удовець', 'Widow / Widower', 'Wdowa / Wdowiec'))}</option>
                <option value="divorced" ${cmState.marital === 'divorced' ? 'selected' : ''}>${cEsc(cTr('Розведена / Розведений', 'Divorced', 'Rozwiedziony/a'))}</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cEsc(cTr('Пошук у тексті / ID акту', 'Full-text / Act ID', 'Tekst / kod aktu'))}</label>
              <input id="cm-q-inp" type="search" value="${cEsc(cmState.q)}" placeholder="${cEsc(cTr('CM-0004, Колонія, коваль...', 'CM-0004, address, job...', 'CM-0004, adres, zawód...'))}" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-parchment/30 text-xs text-ink focus:outline-none focus:border-burgundy focus:bg-white" />
            </div>
          </div>

          <div id="cm-village-chips" class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-borderwarm/50"></div>
        </section>

        <div class="flex items-center justify-between px-1">
          <p id="cm-results-summary" class="text-xs font-medium text-muted">${cEsc(cTr('Завантаження…', 'Loading…', 'Ładowanie…'))}</p>
        </div>

        <div id="cm-results-list" class="space-y-3"></div>
        <div id="cm-pagination"></div>
      </div>
    `;
  };

  window.bindCivilMarriages = function () {
    mountTagInputs();

    document.querySelectorAll('[data-cm-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        cmState.mode = btn.dataset.cmMode || 'variants';
        updateModeButtons();
        triggerSearch(true);
      });
    });

    document.getElementById('cm-adv-toggle')?.addEventListener('click', () => {
      cmState.showAdv = !cmState.showAdv;
      document.getElementById('cm-adv-panel')?.classList.toggle('hidden', !cmState.showAdv);
    });

    document.getElementById('cm-father-inp')?.addEventListener('input', (e) => {
      cmState.father = String(e.target.value || '').trim();
      triggerSearch(false);
    });
    document.getElementById('cm-nat-sel')?.addEventListener('change', (e) => {
      cmState.nationality = String(e.target.value || '').trim();
      triggerSearch(true);
    });
    document.getElementById('cm-marital-sel')?.addEventListener('change', (e) => {
      cmState.marital = String(e.target.value || '').trim();
      triggerSearch(true);
    });
    document.getElementById('cm-q-inp')?.addEventListener('input', (e) => {
      cmState.q = String(e.target.value || '').trim();
      triggerSearch(false);
    });
    document.getElementById('cm-by-from')?.addEventListener('input', (e) => {
      cmState.birthYearFrom = String(e.target.value || '').trim();
      triggerSearch(false);
    });
    document.getElementById('cm-by-to')?.addEventListener('input', (e) => {
      cmState.birthYearTo = String(e.target.value || '').trim();
      triggerSearch(false);
    });

    document.getElementById('cm-reset-btn')?.addEventListener('click', () => {
      cmState.surnames = [];
      cmState.names = [];
      cmState.villages = [];
      cmState.mode = 'variants';
      cmState.q = '';
      cmState.father = '';
      cmState.nationality = '';
      cmState.marital = '';
      cmState.birthYearFrom = '';
      cmState.birthYearTo = '';
      cmState.page = 1;
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal('cm-father-inp', '');
      setVal('cm-nat-sel', '');
      setVal('cm-marital-sel', '');
      setVal('cm-q-inp', '');
      setVal('cm-by-from', '');
      setVal('cm-by-to', '');
      updateModeButtons();
      mountTagInputs();
      loadCivilMarriages(true);
    });

    loadCivilMarriages(false);
  };

  window.kvRenderCivilMarriagesShell = window.renderCivilMarriages;
  window.kvBindCivilMarriagesShell = window.bindCivilMarriages;
})();
