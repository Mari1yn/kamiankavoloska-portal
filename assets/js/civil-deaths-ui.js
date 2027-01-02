// =========================================================================
// DALO Civil Registry: Death Acts UI (Акти про смерть · ДАЛО Р-3321-21-26, 1941)
// Mirrors civil-marriages-ui.js: multi-tag autocomplete, precision modes,
// collapsible advanced field search, village chips & full UK/EN/PL i18n.
// =========================================================================
(function () {
  const PAGE_SIZE = 25;

  const cdState = {
    surnames: [],
    names: [],
    villages: [],
    mode: 'variants',
    q: '',
    father: '',
    sex: '',
    nationality: '',
    cause: '',
    birthYearFrom: '',
    birthYearTo: '',
    showAdv: false,
    page: 1,
    total: 0,
    totalAll: 249,
    villagesList: [],
    facets: { surnames: [], names: [], fathers: [], causes: [], villages: [] },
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
      [/Біла[\s-]Крим['’]?янка/gi, isPl ? 'Biała Krymianka' : 'Bila Krymianka'],
      [/Біла\s+Колонія/gi, isPl ? 'Biała Kolonia' : 'Bila Koloniia'],
      [/Біла\s+Підліся/gi, isPl ? 'Biała Podlesie' : 'Bila Pidlisia'],
      [/Біла\s+Мурована/gi, isPl ? 'Biała Murowana' : 'Bila Murovana'],
      [/Кам['’]яна\s+Гора/gi, isPl ? 'Kamienna Góra' : 'Kamiana Hora'],
      [/Старе\s+Село/gi, isPl ? 'Stare Sioło' : 'Stare Selo'],
      [/Кам['’]янка[\s-]Волоська/gi, isPl ? 'Kamionka Wołoska' : 'Kamianka Voloska'],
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

  function cSex(v) {
    const s = String(v || '').trim().toUpperCase();
    if (s === 'Ч' || s === 'M') return cTr('Чол.', 'M', 'M');
    if (s === 'Ж' || s === 'F') return cTr('Жін.', 'F', 'K');
    return '';
  }

  function cNat(v) {
    const s = String(v || '').trim();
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
      'німець': ['German', 'Niemiec'],
      'німкеня': ['German', 'Niemka'],
    }[s.toLowerCase()];
    return m ? (getLang() === 'pl' ? m[1] : m[0]) : s;
  }

  function cArchiveRef(v) {
    const s = String(v || '').trim();
    if (!s || getLang() === 'ua') return s;
    return s.replace(/ДАЛО/g, 'DALO').replace(/Р-/g, 'R-');
  }

  function cAge(v) {
    let s = String(v || '').trim();
    if (!s || getLang() === 'ua') return s;
    const isPl = getLang() === 'pl';
    s = s
      .replace(/років|роки|рік|р\./gi, isPl ? 'l.' : 'y.')
      .replace(/місяців|місяці|місяць|міс\./gi, isPl ? 'mies.' : 'mo.')
      .replace(/тижнів|тижні|тиждень|тиж\./gi, isPl ? 'tyg.' : 'wk.')
      .replace(/днів|дні|день|дн\./gi, isPl ? 'dni' : 'd.');
    return s;
  }

  function hasActiveFilters() {
    return Boolean(
      cdState.surnames.length || cdState.names.length || cdState.villages.length ||
      cdState.q || cdState.father || cdState.sex || cdState.nationality ||
      cdState.cause || cdState.birthYearFrom || cdState.birthYearTo
    );
  }

  function countAdvFilters() {
    let n = 0;
    if (cdState.father) n++;
    if (cdState.sex) n++;
    if (cdState.nationality) n++;
    if (cdState.cause) n++;
    if (cdState.birthYearFrom || cdState.birthYearTo) n++;
    if (cdState.q) n++;
    return n;
  }

  window.kvApplyCivilDeathsParams = function (opts = {}) {
    if (opts.reset) {
      cdState.surnames = [];
      cdState.names = [];
      cdState.villages = [];
      cdState.mode = 'variants';
      cdState.q = '';
      cdState.father = '';
      cdState.sex = '';
      cdState.nationality = '';
      cdState.cause = '';
      cdState.birthYearFrom = '';
      cdState.birthYearTo = '';
      cdState.page = 1;
    }
    if (typeof opts.q === 'string') cdState.q = opts.q;
    if (typeof opts.village === 'string' && opts.village) {
      cdState.villages = [opts.village];
    }
    if (opts.page) cdState.page = Math.max(1, parseInt(opts.page, 10) || 1);
  };

  function getFacetPairs(kind) {
    if (kind === 'surname') return cdState.facets.surnames || [];
    if (kind === 'name') return cdState.facets.names || [];
    if (kind === 'village') return cdState.facets.villages || [];
    if (kind === 'father') return cdState.facets.fathers || [];
    if (kind === 'cause') return cdState.facets.causes || [];
    return [];
  }

  function displayFacetVal(val, kind) {
    if (kind === 'surname') return cSurname(val);
    if (kind === 'name' || kind === 'father') return cName(val);
    if (kind === 'village') return cVillage(val);
    return val;
  }

  function mountCdMultiTag(containerId, kind, placeholder, selectedArr, onChange) {
    const host = document.getElementById(containerId);
    if (!host) return;
    const isLatin = getLang() !== 'ua';

    host.innerHTML = `
      <div class="relative">
        <div class="cd-tag-box min-h-[42px] px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white flex flex-wrap items-center gap-1.5 focus-within:ring-2 focus-within:ring-burgundy/25 focus-within:border-burgundy cursor-text">
          <div class="cd-tags flex flex-wrap gap-1"></div>
          <input type="text" class="cd-tag-input flex-1 min-w-[110px] text-sm text-ink bg-transparent outline-none py-0.5 placeholder:text-muted/70" placeholder="${cEsc(placeholder)}" autocomplete="off" />
        </div>
        <div class="cd-tag-dd hidden absolute left-0 right-0 top-full mt-1 bg-white border border-borderwarm rounded-xl shadow-lg max-h-60 overflow-y-auto z-30 py-1"></div>
      </div>
    `;

    const box = host.querySelector('.cd-tag-box');
    const tagsEl = host.querySelector('.cd-tags');
    const input = host.querySelector('.cd-tag-input');
    const dd = host.querySelector('.cd-tag-dd');

    function renderTags() {
      tagsEl.innerHTML = selectedArr.map((val, idx) => `
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-burgundyLight text-burgundy text-xs font-semibold">
          ${cEsc(displayFacetVal(val, kind))}
          <button type="button" data-rm="${idx}" class="hover:text-ink leading-none">&times;</button>
        </span>
      `).join('');
      tagsEl.querySelectorAll('button[data-rm]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedArr.splice(Number(btn.dataset.rm), 1);
          renderTags();
          onChange();
        });
      });
    }

    function openDd(query) {
      const qRaw = String(query || '').trim().toLowerCase();
      const pairs = getFacetPairs(kind);
      const matches = [];
      for (const [rawVal, cnt] of pairs) {
        if (selectedArr.includes(rawVal)) continue;
        const disp = displayFacetVal(rawVal, kind);
        if (!qRaw || rawVal.toLowerCase().includes(qRaw) || disp.toLowerCase().includes(qRaw)) {
          matches.push([rawVal, disp, cnt]);
          if (matches.length >= 25) break;
        }
      }
      if (!matches.length) {
        if (qRaw) {
          dd.innerHTML = `<button type="button" data-pick-raw="${cEsc(query.trim())}" class="w-full text-left px-3 py-2 text-xs text-ink hover:bg-parchment/70 flex items-center justify-between">
            <span>${cTr('Додати:', 'Add:', 'Dodaj:')} <strong>${cEsc(query.trim())}</strong></span>
            <span class="text-[10px] text-muted">Enter</span>
          </button>`;
          dd.classList.remove('hidden');
          dd.querySelector('button[data-pick-raw]').addEventListener('mousedown', (e) => {
            e.preventDefault();
            const v = e.currentTarget.dataset.pickRaw;
            if (v && !selectedArr.includes(v)) selectedArr.push(v);
            input.value = '';
            dd.classList.add('hidden');
            renderTags();
            onChange();
          });
        } else {
          dd.classList.add('hidden');
        }
        return;
      }
      dd.innerHTML = matches.map(([rawVal, disp, cnt]) => `
        <button type="button" data-pick="${cEsc(rawVal)}" class="w-full text-left px-3 py-1.5 text-sm hover:bg-parchment/70 flex items-center justify-between gap-2">
          <span class="text-ink font-medium truncate">${cEsc(disp)}${isLatin && disp !== rawVal ? ` <span class="text-[11px] text-muted">(${cEsc(rawVal)})</span>` : ''}</span>
          <span class="text-[11px] font-mono text-muted shrink-0">${cnt}</span>
        </button>
      `).join('');
      dd.classList.remove('hidden');
      dd.querySelectorAll('button[data-pick]').forEach(btn => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const v = btn.dataset.pick;
          if (v && !selectedArr.includes(v)) selectedArr.push(v);
          input.value = '';
          dd.classList.add('hidden');
          renderTags();
          onChange();
        });
      });
    }

    box.addEventListener('click', () => input.focus());
    input.addEventListener('focus', () => openDd(input.value));
    input.addEventListener('input', () => openDd(input.value));
    input.addEventListener('blur', () => setTimeout(() => dd.classList.add('hidden'), 140));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const v = input.value.trim();
        if (v) {
          const pairs = getFacetPairs(kind);
          const hit = pairs.find(([rv]) => rv.toLowerCase() === v.toLowerCase() || displayFacetVal(rv, kind).toLowerCase() === v.toLowerCase());
          const valToAdd = hit ? hit[0] : v;
          if (!selectedArr.includes(valToAdd)) selectedArr.push(valToAdd);
          input.value = '';
          dd.classList.add('hidden');
          renderTags();
          onChange();
        }
      } else if (e.key === 'Backspace' && !input.value && selectedArr.length) {
        selectedArr.pop();
        renderTags();
        onChange();
      }
    });

    renderTags();
    return { renderTags };
  }

  function renderDeathCard(r) {
    const fullName = [cName(r.first_name), cSurname(r.surname)].filter(Boolean).join(' ') || r.id;
    const sexBadge = cSex(r.sex);
    const nat = cNat(r.nationality);
    const age = cAge(r.age_text);
    const birthInfo = [r.birth_date || (r.birth_year ? String(r.birth_year) : '')].filter(Boolean).join('');
    const cause = String(r.cause_of_death || '').trim();
    const resAddr = cAddress(r.residence || r.village);

    return `
      <article class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm hover:border-burgundy/40 transition-colors space-y-3" data-no-i18n="1">
        <div class="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-borderwarm/60">
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="px-2 py-0.5 rounded-lg bg-burgundyLight text-burgundy font-bold font-mono">${cEsc(r.id)}</span>
            <span class="px-2 py-0.5 rounded-lg bg-ivory text-ink font-semibold border border-borderwarm/80">${cTr('Акт', 'Act', 'Akt')} №${cEsc(r.act_no || '—')}</span>
            <span class="text-muted font-medium">${cEsc(cArchiveRef(r.archive_ref || 'ДАЛО Р-3321-21-26'))}${r.ark ? ` · ${cTr('арк.', 'fol.', 'k.')} ${cEsc(r.ark)}` : ''}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="inline-flex items-center gap-1 font-semibold text-ink"><i data-lucide="calendar" class="w-3.5 h-3.5 text-burgundy"></i>${cEsc(r.death_date || r.reg_date || r.year || '—')}</span>
            ${r.village ? `<span class="px-2 py-0.5 rounded-full bg-parchment text-ink font-medium">${cEsc(cVillage(r.village))}</span>` : ''}
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-serif text-lg font-bold text-ink leading-snug">${cEsc(fullName)}</h3>
              ${sexBadge ? `<span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-parchment text-muted">${cEsc(sexBadge)}</span>` : ''}
              ${age ? `<span class="px-2 py-0.5 rounded-md bg-ivory border border-borderwarm text-xs font-semibold text-ink">${cEsc(age)}</span>` : ''}
            </div>
            ${cause ? `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-burgundy/10 text-burgundy text-xs font-semibold"><i data-lucide="activity" class="w-3 h-3"></i>${cEsc(cause)}</span>` : ''}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-xs text-muted">
            ${r.father_name ? `<div><span class="font-semibold text-ink/80">${cTr('Батько:', 'Father:', 'Ojciec:')}</span> ${cEsc(cName(r.father_name))}</div>` : ''}
            ${birthInfo ? `<div><span class="font-semibold text-ink/80">${cTr('Народження:', 'Birth:', 'Urodzenie:')}</span> ${cEsc(birthInfo)}</div>` : ''}
            ${nat ? `<div><span class="font-semibold text-ink/80">${cTr('Національність:', 'Nationality:', 'Narodowość:')}</span> ${cEsc(nat)}</div>` : ''}
            ${resAddr ? `<div class="sm:col-span-2 lg:col-span-2"><span class="font-semibold text-ink/80">${cTr('Місце проживання:', 'Residence:', 'Miejsce zamieszkania:')}</span> ${cEsc(resAddr)}</div>` : ''}
            ${r.occupation || r.means_of_support ? `<div><span class="font-semibold text-ink/80">${cTr('Заняття:', 'Occupation:', 'Zawód:')}</span> ${cEsc([r.occupation, r.means_of_support].filter(Boolean).join(' · '))}</div>` : ''}
            ${r.declarant ? `<div class="sm:col-span-2 lg:col-span-3"><span class="font-semibold text-ink/80">${cTr('Заявник:', 'Declarant:', 'Zgłaszający:')}</span> ${cEsc(r.declarant)}</div>` : ''}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-borderwarm/50">
          <div class="flex flex-wrap items-center gap-1.5">
            <a href="#/event/civil-death/${encodeURIComponent(r.id)}" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors">
              ${cTr('Повна картка акту →', 'Full act card →', 'Pełna karta aktu →')}
            </a>
            ${r.person_id ? `
              <button type="button" data-open-canonical-person="${cEsc(r.person_id)}" class="open-canonical-person-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sageLight text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors">
                <i data-lucide="user" class="w-3.5 h-3.5"></i>${cTr('Картка особи', 'Person profile', 'Karta osoby')}
              </button>` : ''}
            ${r.birth_id ? `
              <a href="#/event/birth/${encodeURIComponent(r.birth_id)}" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory border border-borderwarm text-xs font-semibold text-ink hover:border-sage hover:text-sage transition-colors">
                ${cTr('Метрика народж.', 'Birth record', 'Akt ur.')} #${cEsc(r.birth_id)}
              </a>` : ''}
          </div>
          ${r.scan_url ? `
            <a href="${cEsc(r.scan_url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory border border-borderwarm text-xs font-semibold text-burgundy hover:bg-burgundy hover:text-white hover:border-burgundy transition-colors">
              <i data-lucide="external-link" class="w-3.5 h-3.5"></i>${cTr('Скан ДАЛО ↗', 'DALO scan ↗', 'Skan DALO ↗')}
            </a>` : ''}
        </div>
      </article>
    `;
  }

  function renderPagination(total, page) {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (pages <= 1) return '';
    const btns = [];
    const addBtn = (p, label, active, disabled) => {
      btns.push(`<button type="button" data-cd-page="${p}" ${disabled ? 'disabled' : ''} class="cd-page-btn px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${active ? 'bg-burgundy text-white border-burgundy' : (disabled ? 'bg-ivory/50 text-muted/50 border-borderwarm/50 cursor-not-allowed' : 'bg-white text-ink border-borderwarm hover:border-burgundy hover:text-burgundy')}">${label}</button>`);
    };
    addBtn(page - 1, '←', false, page <= 1);
    const start = Math.max(1, page - 2);
    const end = Math.min(pages, page + 2);
    if (start > 1) { addBtn(1, '1', false, false); if (start > 2) btns.push('<span class="px-1 text-muted text-xs">…</span>'); }
    for (let p = start; p <= end; p++) addBtn(p, String(p), p === page, false);
    if (end < pages) { if (end < pages - 1) btns.push('<span class="px-1 text-muted text-xs">…</span>'); addBtn(pages, String(pages), false, false); }
    addBtn(page + 1, '→', false, page >= pages);
    return `<div class="flex flex-wrap items-center justify-center gap-1.5 pt-2">${btns.join('')}</div>`;
  }

  window.kvRenderCivilDeathsShell = function () {
    const advCnt = countAdvFilters();
    return `
      <div class="space-y-5" data-no-i18n="1">
        <div class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-burgundyLight text-burgundy">
                  <i data-lucide="landmark" class="w-3.5 h-3.5"></i>
                  ${cTr('ДАЛО Р-3321-21-26 · 1941', 'DALO R-3321-21-26 · 1941', 'DALO R-3321-21-26 · 1941')}
                </span>
                <span id="cd-total-badge" class="px-2.5 py-1 rounded-full text-xs font-semibold bg-ivory border border-borderwarm text-ink">
                  ${cdState.totalAll} ${cTr('актів', 'acts', 'aktów')}
                </span>
              </div>
              <h1 class="font-serif text-2xl sm:text-3xl font-bold text-ink">
                ${cTr('Акти про смерть (ДАЛО · РАЦС)', 'Civil Death Acts (DALO · RATS)', 'Akty zgonu (DALO · USC)')}
              </h1>
              <p class="text-sm text-muted max-w-3xl">
                ${cTr(
                  'Радянські актові записи про смерть 1941 року по селах Кам’янки Волоської (Магерівський р-н, Львівська обл.): точні дати смерті й народження, вік, причина смерті, місце проживання, заняття, заявники та прямі скани кожного акту.',
                  '1941 civil registry death acts for Kamianka Voloska villages (Maheriv district, Lviv region): exact death and birth dates, age, cause of death, residence, occupation, declarants, and direct archival scans.',
                  'Akty zgonu USC z 1941 r. dla wsi Kamionki Wołoskiej (rejon magierowski, obwód lwowski): dokładne daty zgonu i urodzenia, wiek, przyczyna zgonu, miejsce zamieszkania, zawód, zgłaszający oraz skany każdego aktu.'
                )}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <button type="button" id="cd-goto-marriages" class="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-900 hover:bg-sky-700 hover:text-white transition-colors">
                ${cTr('Акти про шлюб (ДАЛО) →', 'DALO Marriage Acts →', 'Akty ślubu (DALO) →')}
              </button>
              <button type="button" id="cd-reset-btn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy hover:border-burgundy transition-colors">
                <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>${cTr('Скинути', 'Reset', 'Wyczyść')}
              </button>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm space-y-3.5">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Прізвище (можна кілька)', 'Surname (multi)', 'Nazwisko (wiele)')}</label>
              <div id="cd-mt-surnames"></div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr("Ім'я (можна кілька)", 'First name (multi)', 'Imię (wiele)')}</label>
              <div id="cd-mt-names"></div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Село / сільрада', 'Village / Council', 'Wieś / Rada')}</label>
              <div id="cd-mt-villages"></div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="inline-flex items-center rounded-xl border border-borderwarm bg-parchment/60 p-0.5 text-xs font-semibold">
              ${[
                ['exact', cTr('Точно', 'Exact', 'Dokładnie')],
                ['variants', cTr('Варіанти', 'Variants', 'Warianty')],
                ['fuzzy', cTr('Нечітко', 'Fuzzy', 'Przybliżone')]
              ].map(([m, lbl]) => `
                <button type="button" data-cd-mode="${m}" class="cd-mode-btn px-2.5 py-1 rounded-lg transition-colors ${cdState.mode === m ? 'bg-white text-burgundy shadow-sm' : 'text-muted hover:text-ink'}">${lbl}</button>
              `).join('')}
            </div>

            <button type="button" id="cd-adv-toggle" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-ivory/70 text-xs font-semibold text-ink hover:border-burgundy transition-colors">
              <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-burgundy"></i>
              <span>${cTr('Додаткові фільтри', 'Advanced filters', 'Więcej filtrów')}</span>
              ${advCnt ? `<span class="px-1.5 py-0.2 rounded-full bg-burgundy text-white text-[10px]">${advCnt}</span>` : ''}
            </button>
          </div>

          <div id="cd-adv-panel" class="${cdState.showAdv ? '' : 'hidden'} pt-3 border-t border-borderwarm/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Ім’я батька', "Father's name", 'Imię ojca')}</label>
              <input id="cd-father" type="text" value="${cEsc(cdState.father)}" placeholder="${cTr('Напр. Іван, Петро...', 'e.g. Ivan, Petro...', 'np. Iwan, Petro...')}" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink focus:outline-none focus:border-burgundy" />
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Причина смерті', 'Cause of death', 'Przyczyna zgonu')}</label>
              <input id="cd-cause" type="text" value="${cEsc(cdState.cause)}" placeholder="${cTr('Напр. туберкульоз, старість...', 'e.g. tuberculosis, old age...', 'np. gruźlica, starość...')}" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink focus:outline-none focus:border-burgundy" />
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Стать', 'Sex', 'Płeć')}</label>
              <select id="cd-sex" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink bg-white focus:outline-none focus:border-burgundy">
                <option value="">${cTr('Усі', 'All', 'Wszystkie')}</option>
                <option value="m" ${cdState.sex === 'm' ? 'selected' : ''}>${cTr('Чоловіча', 'Male', 'Mężczyźni')}</option>
                <option value="f" ${cdState.sex === 'f' ? 'selected' : ''}>${cTr('Жіноча', 'Female', 'Kobiety')}</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Національність', 'Nationality', 'Narodowość')}</label>
              <select id="cd-nat" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink bg-white focus:outline-none focus:border-burgundy">
                <option value="">${cTr('Усі', 'All', 'Wszystkie')}</option>
                <option value="ukrainian" ${cdState.nationality === 'ukrainian' ? 'selected' : ''}>${cTr('Українці', 'Ukrainian', 'Ukraińcy')}</option>
                <option value="polish" ${cdState.nationality === 'polish' ? 'selected' : ''}>${cTr('Поляки', 'Polish', 'Polacy')}</option>
                <option value="jewish" ${cdState.nationality === 'jewish' ? 'selected' : ''}>${cTr('Євреї', 'Jewish', 'Żydzi')}</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Рік народження (від — до)', 'Birth year (from — to)', 'Rok urodzenia (od — do)')}</label>
              <div class="flex items-center gap-2">
                <input id="cd-by-from" type="number" min="1820" max="1945" value="${cEsc(cdState.birthYearFrom)}" placeholder="1860" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink focus:outline-none focus:border-burgundy" />
                <span class="text-muted">—</span>
                <input id="cd-by-to" type="number" min="1820" max="1945" value="${cEsc(cdState.birthYearTo)}" placeholder="1941" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink focus:outline-none focus:border-burgundy" />
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase tracking-wider text-muted mb-1">${cTr('Повнотекстовий пошук / ID акту', 'Full-text search / Act ID', 'Szukanie pełnotekstowe / ID aktu')}</label>
              <input id="cd-q" type="text" value="${cEsc(cdState.q)}" placeholder="${cTr('CD-0001, заявник, адреса...', 'CD-0001, declarant, address...', 'CD-0001, zgłaszający, adres...')}" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-sm text-ink focus:outline-none focus:border-burgundy" />
            </div>
          </div>

          <div id="cd-village-chips" class="flex flex-wrap items-center gap-1.5 pt-1"></div>
        </div>

        <div id="cd-results-status" class="text-xs font-semibold text-muted px-1"></div>
        <div id="cd-results-list" class="space-y-3">
          <div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${cTr('Завантаження актів про смерть…', 'Loading civil death acts…', 'Ładowanie aktów zgonu…')}</div>
        </div>
        <div id="cd-pagination"></div>
      </div>
    `;
  };

  window.kvBindCivilDeathsShell = function () {
    let debounceTimer = null;
    const scheduleLoad = (resetPage = true, immediate = false) => {
      if (resetPage) cdState.page = 1;
      clearTimeout(debounceTimer);
      if (immediate) loadList();
      else debounceTimer = setTimeout(loadList, 220);
    };

    const mtSur = mountCdMultiTag('cd-mt-surnames', 'surname', cTr('Прізвище…', 'Surname…', 'Nazwisko…'), cdState.surnames, () => scheduleLoad(true, true));
    const mtNam = mountCdMultiTag('cd-mt-names', 'name', cTr("Ім'я…", 'First name…', 'Imię…'), cdState.names, () => scheduleLoad(true, true));
    const mtVil = mountCdMultiTag('cd-mt-villages', 'village', cTr('Село…', 'Village…', 'Wieś…'), cdState.villages, () => scheduleLoad(true, true));

    document.getElementById('cd-goto-marriages')?.addEventListener('click', () => {
      if (typeof window.navigate === 'function') window.navigate('civil-marriages');
      else window.location.hash = '#/civil-marriages';
    });

    document.getElementById('cd-reset-btn')?.addEventListener('click', () => {
      window.kvApplyCivilDeathsParams({ reset: true });
      const ids = ['cd-father', 'cd-cause', 'cd-sex', 'cd-nat', 'cd-by-from', 'cd-by-to', 'cd-q'];
      ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      mtSur?.renderTags();
      mtNam?.renderTags();
      mtVil?.renderTags();
      document.querySelectorAll('.cd-mode-btn').forEach(b => {
        const active = b.dataset.cdMode === cdState.mode;
        b.className = `cd-mode-btn px-2.5 py-1 rounded-lg transition-colors ${active ? 'bg-white text-burgundy shadow-sm' : 'text-muted hover:text-ink'}`;
      });
      loadList();
    });

    document.querySelectorAll('.cd-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        cdState.mode = btn.dataset.cdMode || 'variants';
        document.querySelectorAll('.cd-mode-btn').forEach(b => {
          const active = b.dataset.cdMode === cdState.mode;
          b.className = `cd-mode-btn px-2.5 py-1 rounded-lg transition-colors ${active ? 'bg-white text-burgundy shadow-sm' : 'text-muted hover:text-ink'}`;
        });
        scheduleLoad(true, true);
      });
    });

    document.getElementById('cd-adv-toggle')?.addEventListener('click', () => {
      cdState.showAdv = !cdState.showAdv;
      document.getElementById('cd-adv-panel')?.classList.toggle('hidden', !cdState.showAdv);
    });

    const bindInput = (id, key, immediate = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(immediate ? 'change' : 'input', () => {
        cdState[key] = el.value.trim();
        scheduleLoad(true, immediate);
      });
    };
    bindInput('cd-father', 'father', false);
    bindInput('cd-cause', 'cause', false);
    bindInput('cd-sex', 'sex', true);
    bindInput('cd-nat', 'nationality', true);
    bindInput('cd-by-from', 'birthYearFrom', false);
    bindInput('cd-by-to', 'birthYearTo', false);
    bindInput('cd-q', 'q', false);

    function renderVillageChips() {
      const host = document.getElementById('cd-village-chips');
      if (!host) return;
      const list = cdState.villagesList || [];
      if (!list.length) { host.innerHTML = ''; return; }
      host.innerHTML = `
        <button type="button" data-cd-vil="" class="cd-vil-chip px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${!cdState.villages.length ? 'bg-burgundy text-white border-burgundy' : 'bg-ivory text-ink border-borderwarm hover:border-burgundy'}">${cTr('Усі села', 'All villages', 'Wszystkie wsie')} (${cdState.totalAll})</button>
        ${list.slice(0, 14).map(v => {
          const active = cdState.villages.includes(v.village);
          return `<button type="button" data-cd-vil="${cEsc(v.village)}" class="cd-vil-chip px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${active ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-ink border-borderwarm hover:border-burgundy'}">${cEsc(cVillage(v.village))} <span class="opacity-70">${v.c}</span></button>`;
        }).join('')}
      `;
      host.querySelectorAll('.cd-vil-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const v = btn.dataset.cdVil || '';
          if (!v) {
            cdState.villages.length = 0;
          } else {
            const i = cdState.villages.indexOf(v);
            if (i >= 0) cdState.villages.splice(i, 1);
            else cdState.villages.push(v);
          }
          mtVil?.renderTags();
          scheduleLoad(true, true);
        });
      });
    }

    async function loadList() {
      const mySeq = ++cdState.reqSeq;
      const listEl = document.getElementById('cd-results-list');
      const statusEl = document.getElementById('cd-results-status');
      const pagEl = document.getElementById('cd-pagination');
      if (!listEl) return;

      const qs = new URLSearchParams();
      if (cdState.q) qs.set('q', cdState.q);
      if (cdState.surnames.length) qs.set('surnames', cdState.surnames.join(','));
      if (cdState.names.length) qs.set('names', cdState.names.join(','));
      if (cdState.villages.length) qs.set('villages', cdState.villages.join(','));
      if (cdState.mode) qs.set('mode', cdState.mode);
      if (cdState.father) qs.set('father', cdState.father);
      if (cdState.sex) qs.set('sex', cdState.sex);
      if (cdState.nationality) qs.set('nationality', cdState.nationality);
      if (cdState.cause) qs.set('cause', cdState.cause);
      if (cdState.birthYearFrom) qs.set('birthYearFrom', cdState.birthYearFrom);
      if (cdState.birthYearTo) qs.set('birthYearTo', cdState.birthYearTo);
      qs.set('page', String(cdState.page));
      qs.set('pageSize', String(PAGE_SIZE));

      try {
        const res = typeof window.apiGet === 'function'
          ? await window.apiGet(`civil-deaths?${qs.toString()}`)
          : await fetch(`/api/civil-deaths?${qs.toString()}`).then(r => r.json());
        if (mySeq !== cdState.reqSeq) return;

        cdState.total = Number(res.total || 0);
        if (!hasActiveFilters() && cdState.total > 0) cdState.totalAll = cdState.total;
        if (Array.isArray(res.villages)) cdState.villagesList = res.villages;
        if (res.facets) cdState.facets = res.facets;

        const badge = document.getElementById('cd-total-badge');
        if (badge) badge.textContent = `${cdState.totalAll} ${cTr('актів', 'acts', 'aktów')}`;

        renderVillageChips();

        const items = res.items || [];
        if (statusEl) {
          statusEl.textContent = cTr(
            `Знайдено актів: ${cdState.total} (сторінка ${cdState.page} із ${Math.max(1, Math.ceil(cdState.total / PAGE_SIZE))})`,
            `Found acts: ${cdState.total} (page ${cdState.page} of ${Math.max(1, Math.ceil(cdState.total / PAGE_SIZE))})`,
            `Znaleziono aktów: ${cdState.total} (strona ${cdState.page} z ${Math.max(1, Math.ceil(cdState.total / PAGE_SIZE))})`
          );
        }

        if (!items.length) {
          listEl.innerHTML = `<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${cTr('За заданими фільтрами актів не знайдено.', 'No death acts match the selected filters.', 'Nie znaleziono aktów zgonu dla podanych filtrów.')}</div>`;
        } else {
          listEl.innerHTML = items.map(renderDeathCard).join('');
          if (typeof window.bindResultClicks === 'function') window.bindResultClicks(listEl);
        }

        if (pagEl) {
          pagEl.innerHTML = renderPagination(cdState.total, cdState.page);
          pagEl.querySelectorAll('.cd-page-btn').forEach(btn => {
            btn.addEventListener('click', () => {
              const p = Number(btn.dataset.cdPage);
              if (!p || p === cdState.page) return;
              cdState.page = p;
              loadList();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            });
          });
        }

        if (window.lucide && typeof window.lucide.createIcons === 'function') {
          window.lucide.createIcons();
        }
      } catch (err) {
        if (mySeq !== cdState.reqSeq) return;
        listEl.innerHTML = `<div class="bg-white rounded-2xl border border-burgundy/30 p-6 text-sm text-burgundy">${cEsc(err.message || String(err))}</div>`;
      }
    }

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    loadList();
  };
})();
