// DALO Civil Registry Marriage Acts (ДАЛО ф. Р-3321, оп. 21, спр. 3, 1940) UI module for kamiankavoloska.org
(function () {
  'use strict';

  let cmState = {
    q: '',
    village: '',
    page: 1,
    pageSize: 25,
    data: null,
    reqSeq: 0
  };

  function getLang() {
    const raw = (typeof window.kvGetLang === 'function' ? window.kvGetLang() : (window.state && window.state.lang)) || 'ua';
    return raw === 'en' ? 'en' : (raw === 'pl' ? 'pl' : 'ua');
  }

  function cEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cTr(ua, en, pl) {
    const l = getLang();
    if (l === 'en') return en;
    if (l === 'pl') return pl;
    return ua;
  }

  function cTranslit(val, prefer) {
    const s = String(val == null ? '' : val).trim();
    const l = getLang();
    if (!s || l === 'ua') return s;
    if (typeof window.translitCyr === 'function') {
      return window.translitCyr(s, l, prefer || 'any');
    }
    return s;
  }

  function cName(val) {
    return cTranslit(val, 'name');
  }

  function cSurname(val) {
    return cTranslit(val, 'surname');
  }

  function cVillage(val) {
    return cTranslit(val, 'village');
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

  function syncUrlHash() {
    const sp = new URLSearchParams();
    if (cmState.q) sp.set('q', cmState.q);
    if (cmState.village) sp.set('village', cmState.village);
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
      cmState.q = '';
      cmState.village = '';
      cmState.page = 1;
    }
    if (p.q !== undefined) cmState.q = String(p.q || '').trim();
    if (p.village !== undefined) cmState.village = String(p.village || '').trim();
    if (p.page !== undefined) cmState.page = Math.max(1, Number(p.page) || 1);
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
    const gMar = cMarital(item.groom_marital_status);
    if (gMar) gMeta.push(gMar);

    const bMeta = [];
    if (item.bride_father) bMeta.push(`${cTr('батько', 'father', 'ojciec')}: ${cName(item.bride_father)}`);
    if (item.bride_age) bMeta.push(`${item.bride_age} ${cTr('р.', 'y.o.', 'l.')}`);
    if (item.bride_birth_date) bMeta.push(`${cTr('нар.', 'b.', 'ur.')} ${item.bride_birth_date}`);
    const bMar = cMarital(item.bride_marital_status);
    if (bMar) bMeta.push(bMar);

    const gAddr = item.groom_address ? cTranslit(item.groom_address, 'village') : '';
    const bAddr = item.bride_address ? cTranslit(item.bride_address, 'village') : '';

    return `
      <article class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm hover:border-sky-400/70 transition-colors" data-no-i18n="1">
        <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="px-2 py-0.5 rounded-full font-semibold bg-sky-100 text-sky-900 border border-sky-200">🏛️ ${cEsc(id)}</span>
            <span class="px-2 py-0.5 rounded-full font-semibold bg-parchment text-ink border border-borderwarm">${cEsc(dt)}</span>
            ${vill ? `<button type="button" data-cm-pick-village="${cEsc(item.village)}" class="px-2 py-0.5 rounded-full font-medium bg-ivory text-burgundy border border-borderwarm hover:bg-burgundyLight/50 transition-colors">${cEsc(vill)}</button>` : ''}
            <span class="text-[11px] text-muted">${cEsc(refMeta)}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${item.scan_url ? `<a href="${cEsc(item.scan_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-ochreLight text-ochre hover:bg-ochre hover:text-white transition-colors"><i data-lucide="external-link" class="w-3.5 h-3.5"></i><span>${cEsc(cTr('Скан', 'Scan', 'Skan'))}</span></a>` : ''}
            <button type="button" data-cm-open="${cEsc(id)}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-700 text-white hover:bg-sky-800 transition-colors">
              <span>${cEsc(cTr('Детальніше', 'Details', 'Szczegóły'))}</span>
              <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>

        <button type="button" data-cm-open="${cEsc(id)}" class="text-left block w-full group mb-3">
          <h3 class="font-serif text-lg sm:text-xl font-bold text-ink group-hover:text-sky-800 transition-colors leading-snug">
            ${cEsc(groomFull)} <span class="text-sky-700/70 font-normal mx-1">×</span> ${cEsc(brideFull)}
          </h3>
        </button>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          <div class="rounded-xl bg-parchment/55 border border-borderwarm/70 px-3 py-2.5">
            <div class="flex items-center justify-between gap-2 mb-1">
              <span class="text-[10px] font-bold uppercase tracking-wider text-muted">${cEsc(cTr('Наречений', 'Groom', 'Pan młody'))}</span>
              ${item.groom_person_id ? `<button type="button" data-cm-person="${cEsc(item.groom_person_id)}" class="text-[11px] font-semibold text-burgundy hover:underline">${cEsc(cTr('Профіль →', 'Profile →', 'Profil →'))}</button>` : ''}
            </div>
            <p class="font-semibold text-ink">${cEsc(groomFull)}</p>
            ${gMeta.length ? `<p class="text-muted mt-0.5">${cEsc(gMeta.join(' · '))}</p>` : ''}
            ${gAddr ? `<p class="text-muted/90 mt-0.5 truncate" title="${cEsc(gAddr)}">${cEsc(gAddr)}</p>` : ''}
          </div>
          <div class="rounded-xl bg-parchment/55 border border-borderwarm/70 px-3 py-2.5">
            <div class="flex items-center justify-between gap-2 mb-1">
              <span class="text-[10px] font-bold uppercase tracking-wider text-muted">${cEsc(cTr('Наречена', 'Bride', 'Panna młoda'))}</span>
              ${item.bride_person_id ? `<button type="button" data-cm-person="${cEsc(item.bride_person_id)}" class="text-[11px] font-semibold text-burgundy hover:underline">${cEsc(cTr('Профіль →', 'Profile →', 'Profil →'))}</button>` : ''}
            </div>
            <p class="font-semibold text-ink">${cEsc(brideFull)}</p>
            ${bMeta.length ? `<p class="text-muted mt-0.5">${cEsc(bMeta.join(' · '))}</p>` : ''}
            ${bAddr ? `<p class="text-muted/90 mt-0.5 truncate" title="${cEsc(bAddr)}">${cEsc(bAddr)}</p>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  function renderResultsBody(data) {
    const items = (data && Array.isArray(data.items)) ? data.items : [];
    const total = Number(data?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / cmState.pageSize));
    const curPage = Math.min(cmState.page, totalPages);

    const summaryEl = document.getElementById('cm-results-summary');
    if (summaryEl) {
      summaryEl.textContent = cTr(
        `Знайдено актів: ${total} · сторінка ${curPage} з ${totalPages}`,
        `Found acts: ${total} · page ${curPage} of ${totalPages}`,
        `Znaleziono aktów: ${total} · strona ${curPage} z ${totalPages}`
      );
    }

    const listEl = document.getElementById('cm-results-list');
    if (!listEl) return;

    if (!items.length) {
      listEl.innerHTML = `
        <div class="bg-white rounded-2xl border border-borderwarm p-8 text-center space-y-2" data-no-i18n="1">
          <p class="font-serif text-lg font-bold text-ink">${cEsc(cTr('За вашим запитом актів не знайдено', 'No civil marriage acts matched your query', 'Nie znaleziono aktów pasujących do zapytania'))}</p>
          <p class="text-xs text-muted">${cEsc(cTr('Спробуйте змінити прізвище або скинути фільтр села.', 'Try another surname or clear the village filter.', 'Spróbuj innego nazwiska lub wyczyść filtr miejscowości.'))}</p>
        </div>
      `;
    } else {
      listEl.innerHTML = items.map(renderItemCard).join('');
    }

    const pagEl = document.getElementById('cm-pagination');
    if (pagEl) {
      if (totalPages <= 1) {
        pagEl.innerHTML = '';
      } else {
        pagEl.innerHTML = `
          <div class="flex items-center justify-between gap-3 pt-2" data-no-i18n="1">
            <button type="button" id="cm-prev-page" ${curPage <= 1 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-borderwarm bg-white text-ink hover:bg-parchment disabled:opacity-40 disabled:cursor-not-allowed transition-colors">← ${cEsc(cTr('Попередня', 'Previous', 'Poprzednia'))}</button>
            <span class="text-xs font-medium text-muted">${cEsc(cTr(`Сторінка ${curPage} з ${totalPages}`, `Page ${curPage} of ${totalPages}`, `Strona ${curPage} z ${totalPages}`))}</span>
            <button type="button" id="cm-next-page" ${curPage >= totalPages ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-semibold border border-borderwarm bg-white text-ink hover:bg-parchment disabled:opacity-40 disabled:cursor-not-allowed transition-colors">${cEsc(cTr('Наступна', 'Next', 'Następna'))} →</button>
          </div>
        `;
      }
    }

    // Populate village dropdown and quick chips
    const villages = (data && Array.isArray(data.villages)) ? data.villages : [];
    const selEl = document.getElementById('cm-village-select');
    if (selEl && villages.length) {
      const totalAll = villages.reduce((acc, v) => acc + Number(v.c || 0), 0);
      const opts = [
        `<option value="">${cEsc(cTr(`Усі села (${totalAll})`, `All villages (${totalAll})`, `Wszystkie miejscowości (${totalAll})`))}</option>`,
        ...villages.map(v => {
          const rawV = String(v.village || '');
          const sel = rawV === cmState.village ? ' selected' : '';
          return `<option value="${cEsc(rawV)}"${sel}>${cEsc(cVillage(rawV))} (${Number(v.c || 0)})</option>`;
        })
      ];
      selEl.innerHTML = opts.join('');
    }

    const chipsEl = document.getElementById('cm-village-chips');
    if (chipsEl && villages.length) {
      const top = villages.slice(0, 7);
      chipsEl.innerHTML = [
        `<button type="button" data-cm-chip="" class="px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${!cmState.village ? 'bg-sky-700 text-white border-sky-700' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${cEsc(cTr('Усі', 'All', 'Wszystkie'))}</button>`,
        ...top.map(v => {
          const rawV = String(v.village || '');
          const active = rawV === cmState.village;
          return `<button type="button" data-cm-chip="${cEsc(rawV)}" class="px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${active ? 'bg-sky-700 text-white border-sky-700' : 'bg-white text-ink border-borderwarm hover:bg-parchment'}">${cEsc(cVillage(rawV))} <span class="opacity-70">(${Number(v.c || 0)})</span></button>`;
        })
      ].join('');
    }

    bindDynamicResultEvents();
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function bindDynamicResultEvents() {
    document.querySelectorAll('[data-cm-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-cm-open');
        if (!id) return;
        if (typeof window.navigate === 'function') {
          window.navigate('event', { type: 'civil_marriage', id });
        } else {
          window.location.hash = `#/event/civil-marriage/${encodeURIComponent(id)}`;
        }
      });
    });

    document.querySelectorAll('[data-cm-person]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.getAttribute('data-cm-person');
        if (!pid) return;
        window.location.hash = `#/profile/person/${encodeURIComponent(pid)}`;
      });
    });

    document.querySelectorAll('[data-cm-pick-village], [data-cm-chip]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const v = btn.getAttribute('data-cm-pick-village') ?? btn.getAttribute('data-cm-chip') ?? '';
        cmState.village = v;
        cmState.page = 1;
        syncUrlHash();
        loadCivilMarriages();
      });
    });

    document.getElementById('cm-prev-page')?.addEventListener('click', () => {
      if (cmState.page > 1) {
        cmState.page -= 1;
        syncUrlHash();
        loadCivilMarriages();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    document.getElementById('cm-next-page')?.addEventListener('click', () => {
      const total = Number(cmState.data?.total || 0);
      const totalPages = Math.max(1, Math.ceil(total / cmState.pageSize));
      if (cmState.page < totalPages) {
        cmState.page += 1;
        syncUrlHash();
        loadCivilMarriages();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  async function loadCivilMarriages() {
    const seq = ++cmState.reqSeq;
    const listEl = document.getElementById('cm-results-list');
    if (listEl && !cmState.data) {
      listEl.innerHTML = `<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted" data-no-i18n="1">${cEsc(cTr('Завантаження актів ДАЛО…', 'Loading DALO civil acts…', 'Ładowanie aktów DALO…'))}</div>`;
    }
    try {
      const sp = new URLSearchParams();
      sp.set('limit', String(cmState.pageSize));
      sp.set('offset', String((cmState.page - 1) * cmState.pageSize));
      if (cmState.q) sp.set('q', cmState.q);
      if (cmState.village) sp.set('village', cmState.village);
      const res = typeof window.apiGet === 'function'
        ? await window.apiGet(`civil-marriages?${sp.toString()}`)
        : await fetch(`/api/civil-marriages?${sp.toString()}`).then(r => r.json());
      if (seq !== cmState.reqSeq) return;
      cmState.data = res;
      renderResultsBody(res);
    } catch (err) {
      if (seq !== cmState.reqSeq) return;
      if (listEl) {
        listEl.innerHTML = `<div class="bg-white rounded-2xl border border-burgundy/30 p-6 text-center text-sm text-burgundy" data-no-i18n="1">${cEsc(cTr('Не вдалося завантажити акти ДАЛО', 'Failed to load DALO civil acts', 'Nie udało się załadować aktów DALO'))}: ${cEsc(err?.message || err)}</div>`;
      }
    }
  }

  window.kvRenderCivilMarriagesShell = function () {
    return `
      <section class="space-y-5" data-no-i18n="1">
        <div class="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 via-white to-parchment/70 p-5 sm:p-7 shadow-sm">
          <div class="flex flex-wrap items-center gap-2 mb-2.5">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-100 text-sky-900 border border-sky-200">
              <i data-lucide="landmark" class="w-3.5 h-3.5"></i>
              <span>${cEsc(cTr('ДАЛО · ф. Р-3321, оп. 21, спр. 3 · 1940', 'DALO · f. R-3321, op. 21, spr. 3 · 1940', 'DALO · z. R-3321, inw. 21, spr. 3 · 1940'))}</span>
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white text-muted border border-borderwarm">${cEsc(cTr('180 актів · 180 сканів', '180 acts · 180 scans', '180 aktów · 180 skanów'))}</span>
          </div>
          <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink leading-tight">
            ${cEsc(cTr('Акти про шлюб (РАЦС · ДАЛО)', 'Civil Marriage Acts (DALO · RATS)', 'Akty małżeństwa (DALO · USC)'))}
          </h1>
          <p class="text-sm text-muted mt-2 max-w-3xl leading-relaxed">
            ${cEsc(cTr(
              'Книга державної реєстрації шлюбів Магерівського району Львівської області за 1940 рік (Державний архів Львівської області). Містить детальні відомості про наречених, дати народження, батьків, адреси, професії та прямі посилання на скани.',
              'Civil marriage register of Maheriv district, Lviv region, for 1940 (State Archive of Lviv Oblast). Includes detailed personal data, birth dates, parents, addresses, occupations, and direct scan links.',
              'Księga cywilnej rejestracji małżeństw rejonu magierowskiego obwodu lwowskiego z 1940 r. (Państwowe Archiwum Obwodu Lwowskiego). Zawiera szczegółowe dane nowożeńców, daty urodzenia, rodziców, adresy, zawody oraz bezpośrednie linki do skanów.'
            ))}
          </p>
        </div>

        <form id="cm-filter-form" class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm space-y-3">
          <div class="flex flex-col sm:flex-row gap-2.5">
            <div class="relative flex-1">
              <i data-lucide="search" class="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
              <input id="cm-search-input" type="search" value="${cEsc(cmState.q)}" placeholder="${cEsc(cTr('Прізвище, ім’я, батько, село або ID (напр. Лібер, CM-0001)…', 'Surname, name, father, village, or ID (e.g. Liber, CM-0001)…', 'Nazwisko, imię, ojciec, wieś lub ID (np. Liber, CM-0001)…'))}" class="w-full pl-10 pr-3 py-2.5 rounded-xl border border-borderwarm bg-parchment/40 text-sm text-ink placeholder:text-muted/80 focus:outline-none focus:border-sky-600 focus:bg-white transition-colors" />
            </div>
            <select id="cm-village-select" aria-label="${cEsc(cTr('Фільтр по селу', 'Filter by village', 'Filtruj według miejscowości'))}" class="sm:w-64 px-3 py-2.5 rounded-xl border border-borderwarm bg-parchment/40 text-sm text-ink focus:outline-none focus:border-sky-600 focus:bg-white transition-colors">
              <option value="">${cEsc(cTr('Усі села (180)', 'All villages (180)', 'Wszystkie miejscowości (180)'))}</option>
            </select>
            <div class="flex gap-2 shrink-0">
              <button type="submit" class="px-4 py-2.5 rounded-xl bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors">${cEsc(cTr('Знайти', 'Search', 'Szukaj'))}</button>
              <button type="button" id="cm-reset-btn" class="px-3 py-2.5 rounded-xl border border-borderwarm bg-white text-muted hover:text-ink text-sm font-medium transition-colors" title="${cEsc(cTr('Скинути фільтри', 'Reset filters', 'Wyczyść filtry'))}">✕</button>
            </div>
          </div>
          <div id="cm-village-chips" class="flex flex-wrap items-center gap-1.5"></div>
        </form>

        <div class="flex items-center justify-between gap-2 px-1">
          <p id="cm-results-summary" class="text-xs font-medium text-muted">${cEsc(cTr('Завантаження…', 'Loading…', 'Ładowanie…'))}</p>
        </div>

        <div id="cm-results-list" class="space-y-3"></div>
        <div id="cm-pagination"></div>
      </section>
    `;
  };

  window.kvBindCivilMarriagesShell = function () {
    const form = document.getElementById('cm-filter-form');
    const input = document.getElementById('cm-search-input');
    const sel = document.getElementById('cm-village-select');
    const resetBtn = document.getElementById('cm-reset-btn');
    let debounceTimer = null;

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      cmState.q = (input?.value || '').trim();
      cmState.village = sel?.value || '';
      cmState.page = 1;
      syncUrlHash();
      loadCivilMarriages();
    });

    input?.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const nextQ = (input.value || '').trim();
        if (nextQ !== cmState.q) {
          cmState.q = nextQ;
          cmState.page = 1;
          syncUrlHash();
          loadCivilMarriages();
        }
      }, 300);
    });

    sel?.addEventListener('change', () => {
      cmState.village = sel.value || '';
      cmState.page = 1;
      syncUrlHash();
      loadCivilMarriages();
    });

    resetBtn?.addEventListener('click', () => {
      cmState.q = '';
      cmState.village = '';
      cmState.page = 1;
      if (input) input.value = '';
      if (sel) sel.value = '';
      syncUrlHash();
      loadCivilMarriages();
    });

    loadCivilMarriages();
  };
})();
