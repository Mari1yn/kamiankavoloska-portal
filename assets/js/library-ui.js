// Extracted from index.html (Wave 4 modularization, v25.81.0)
// Library catalog, home news block, article viewer modal, and article editor modal.

    // ==================== БІБЛІОТЕКА ДЖЕРЕЛ, СТАТЕЙ ТА НОВИН (v8) ====================
    const LIB_CATS = [
      { id: 'all', label: 'Усі матеріали', icon: 'library' },
      { id: 'news', label: 'Новини', icon: 'newspaper' },
      { id: 'metrics_gk', label: 'Метрики ГКЦ', icon: 'book-open' },
      { id: 'metrics_rk', label: 'Метрики РКЦ', icon: 'book' },
      { id: 'familysearch', label: 'FamilySearch', icon: 'globe' },
      { id: 'inventories', label: 'Інвентарі та кадастри', icon: 'scroll-text' },
      { id: 'articles', label: 'Книги та статті', icon: 'file-text' },
      { id: 'archives', label: 'Інші архіви', icon: 'landmark' },
      { id: 'cemeteries', label: 'Цвинтарі', icon: 'camera' },
      { id: 'links', label: 'Корисні ресурси', icon: 'compass' }
    ];
    const LIB_CAT_MAP = Object.fromEntries(LIB_CATS.map(c => [c.id, c]));
    const LIB_CAT_BADGE = {
      news: 'bg-burgundyLight text-burgundy',
      metrics_gk: 'bg-sageLight text-sage',
      metrics_rk: 'bg-ochreLight text-ochre',
      familysearch: 'bg-emerald-50 text-emerald-700',
      inventories: 'bg-amber-50 text-amber-800',
      articles: 'bg-indigo-50 text-indigo-700',
      archives: 'bg-ivory text-ink',
      cemeteries: 'bg-stone-100 text-stone-700',
      links: 'bg-sky-50 text-sky-700'
    };
    const LIB_SRC_ICON = {
      folder: 'folder-open',
      pdf: 'file-text',
      drive: 'hard-drive',
      familysearch: 'globe',
      article: 'newspaper',
      external: 'external-link'
    };

    function fmtLibDate(iso) {
      if (!iso) return '';
      const d = String(iso).slice(0, 10).split('-');
      return d.length === 3 ? `${d[2]}.${d[1]}.${d[0]}` : iso;
    }

    function renderHomeNewsBlock() {
      const items = state.library.featured || [];
      if (!items.length) return '';
      return `
        <section class="space-y-4">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 class="font-serif text-2xl font-bold text-ink flex items-center gap-2">
                <i data-lucide="newspaper" class="w-5 h-5 text-burgundy"></i>
                Новини та останні надходження бібліотеки
              </h2>
              <p class="text-xs text-muted mt-0.5">Свіжі статті, архівні описи, метричні книги та корисні джерела</p>
            </div>
            <button type="button" id="home-goto-library" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-burgundy hover:border-burgundy transition-colors">
              <i data-lucide="library" class="w-3.5 h-3.5"></i>Уся бібліотека →
            </button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            ${items.slice(0, 6).map(it => {
              const catInfo = LIB_CAT_MAP[it.category] || { label: it.category, icon: 'file-text' };
              const badgeCls = LIB_CAT_BADGE[it.category] || 'bg-ivory text-ink';
              return `
                <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm card-hover flex flex-col justify-between gap-3">
                  <div class="space-y-2">
                    <div class="flex flex-wrap items-center justify-between gap-1.5">
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}">${esc(catInfo.label)}</span>
                      <span class="text-[11px] font-mono text-muted">${esc(it.years || fmtLibDate(it.created_at))}</span>
                    </div>
                    <h3 class="font-serif text-base font-bold text-ink leading-snug">${esc((state.lang && state.lang !== 'ua' && it.tr_title) ? it.tr_title : it.title)}</h3>
                    ${(it.tr_description || it.description) ? `<p class="text-xs text-muted leading-relaxed line-clamp-3">${esc((state.lang && state.lang !== 'ua' && it.tr_description) ? it.tr_description : it.description)}</p>` : ''}
                  </div>
                  <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-borderwarm/60">
                    ${it.has_content ? `<button type="button" data-lib-read="${it.id}" class="lib-read-btn inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline"><i data-lucide="book-open" class="w-3.5 h-3.5"></i>Читати →</button>` : ''}
                    ${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-xs font-semibold text-sage hover:underline"><i data-lucide="external-link" class="w-3.5 h-3.5"></i>Відкрити джерело</a>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      `;
    }

    async function loadLibraryData() {
      try {
        const res = await apiGet('library?limit=200' + (state.lang && state.lang !== 'ua' ? '&lang=' + state.lang : ''));
        state.library.items = res.items || [];
        state.library.counts = res.counts || { all: state.library.items.length };
        state.library.featured = state.library.items.filter(it => it.is_featured === 1).sort((a, b) => b.id - a.id).slice(0, 6);
        state.library.loaded = true;
      } catch (err) {
        showToast('Не вдалося завантажити бібліотеку: ' + err.message);
      }
      if (state.route === 'library') {
        document.getElementById('app-root').innerHTML = renderLibraryPage();
        bindLibraryEvents();
        lucide.createIcons();
        if (state.library.targetId) {
          const tid = Number(state.library.targetId);
          const found = (state.library.items || []).find(x => Number(x.id) === tid);
          if (found) {
            if (found.has_content) openLibraryArticleModal(tid);
            else setTimeout(() => document.getElementById(`lib-card-${tid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
          }
        }
      } else if (state.route === 'admin') {
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
      }
    }

    function renderLibraryPage() {
      const lib = state.library;
      const isAdmin = isStaff();
      const q = (lib.q || '').trim().toLowerCase();
      let list = lib.items || [];
      if (lib.cat && lib.cat !== 'all') list = list.filter(it => it.category === lib.cat);
      if (q) {
        list = list.filter(it => `${it.title} ${it.subtitle} ${it.years} ${it.description} ${it.tr_title || ''} ${it.tr_subtitle || ''} ${it.tr_description || ''}`.toLowerCase().includes(q));
      }

      return `
        <div class="space-y-6">
          <section class="bg-white rounded-3xl border border-borderwarm p-6 sm:p-8 shadow-sm">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div class="max-w-3xl">
                <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-ivory border border-borderwarm text-xs font-semibold text-burgundy mb-3">
                  <i data-lucide="library" class="w-3.5 h-3.5"></i>
                  Архів першоджерел · ${lib.counts.all || 0} матеріалів
                </div>
                <h1 class="font-serif text-3xl sm:text-4xl font-bold text-ink">Бібліотека та джерела Кам’янки Волоської</h1>
                <p class="text-sm text-muted mt-2 leading-relaxed">
                  Прямі посилання на метричні книги на Google Диску, фонди FamilySearch та AGAD, інвентарні описи 1762 та 1817 рр., кадастрові мапи, краєзнавчі книги, статті та фотоархіви цвинтарів.
                </p>
              </div>
              <div class="shrink-0">
                <button type="button" id="lib-ai-ocr-btn" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors shadow-xs">
                  <i data-lucide="scan-text" class="w-4 h-4 text-burgundy"></i>ШІ-розшифровка скану
                </button>
              </div>
            </div>

            <div class="mt-5 flex flex-col sm:flex-row gap-3">
              <div class="relative flex-1">
                <i data-lucide="search" class="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2"></i>
                <input id="lib-search-input" type="text" value="${esc(lib.q)}" placeholder="Пошук за назвою, роками, шифром (напр. 1817, Липник, Чавс, FamilySearch)..." class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-borderwarm bg-parchment/40 text-sm focus:outline-none focus:border-burgundy focus:bg-white" />
              </div>
              ${lib.q ? `<button type="button" id="lib-clear-q" class="px-3.5 py-2.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy">Очистити</button>` : ''}
            </div>

            <div class="flex flex-wrap gap-1.5 mt-4">
              ${LIB_CATS.map(c => {
                const cnt = c.id === 'all' ? (lib.counts.all || 0) : (lib.counts[c.id] || 0);
                const active = lib.cat === c.id;
                return `
                  <button type="button" data-lib-cat="${c.id}" class="lib-cat-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-borderwarm transition-colors ${active ? 'pill-active' : 'bg-white text-ink hover:border-burgundy'}">
                    <i data-lucide="${c.icon}" class="w-3.5 h-3.5"></i>${esc(c.label)} <span class="opacity-75">(${cnt})</span>
                  </button>
                `;
              }).join('')}
            </div>
          </section>

          ${!lib.loaded ? `
            <div class="bg-white rounded-2xl border border-borderwarm p-10 text-center text-sm text-muted">Завантаження каталогу джерел...</div>
          ` : (list.length ? `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              ${list.map(it => {
                const catInfo = LIB_CAT_MAP[it.category] || { label: it.category, icon: 'file-text' };
                const badgeCls = LIB_CAT_BADGE[it.category] || 'bg-ivory text-ink';
                const srcIc = LIB_SRC_ICON[it.source_type] || 'external-link';
                return `
                  <article id="lib-card-${it.id}" class="bg-white rounded-2xl border ${Number(lib.targetId) === Number(it.id) ? 'border-burgundy ring-2 ring-burgundy/25' : (it.is_pinned ? 'border-burgundy/40' : 'border-borderwarm')} p-5 shadow-sm card-hover flex flex-col justify-between gap-3">
                    <div class="space-y-2">
                      <div class="flex flex-wrap items-center justify-between gap-1.5">
                        <div class="flex items-center gap-1.5">
                          <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}">${esc(catInfo.label)}</span>
                          ${it.is_pinned ? `<span class="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-ochreLight text-ochre" title="Закріплено">★</span>` : ''}
                        </div>
                        ${it.years ? `<span class="text-[11px] font-mono text-muted">${esc(it.years)}</span>` : ''}
                      </div>
                      <h2 class="font-serif text-lg font-bold text-ink leading-snug">${esc((state.lang && state.lang !== 'ua' && it.tr_title) ? it.tr_title : it.title)}</h2>
                      ${(it.tr_subtitle || it.subtitle) ? `<p class="text-xs font-medium text-burgundy/90">${esc((state.lang && state.lang !== 'ua' && it.tr_subtitle) ? it.tr_subtitle : it.subtitle)}</p>` : ''}
                      ${(it.tr_description || it.description) ? `<p class="text-xs text-muted leading-relaxed">${esc((state.lang && state.lang !== 'ua' && it.tr_description) ? it.tr_description : it.description)}</p>` : ''}
                    </div>
                    <div class="pt-3 border-t border-borderwarm/70 flex flex-wrap items-center justify-between gap-2">
                      <div class="flex flex-wrap items-center gap-1.5">
                        ${it.has_content ? `<button type="button" data-lib-read="${it.id}" class="lib-read-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90"><i data-lucide="book-open" class="w-3.5 h-3.5"></i>Читати</button>` : ''}
                        ${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sageLight text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors"><i data-lucide="${srcIc}" class="w-3.5 h-3.5"></i>Відкрити ↗</a>` : ''}
                        <button type="button" data-lib-share="${it.id}" class="lib-share-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-muted hover:text-burgundy hover:border-burgundy text-xs font-semibold transition-colors" title="Поділитися матеріалом"><i data-lucide="share-2" class="w-3.5 h-3.5"></i></button>
                      </div>
                      ${isAdmin ? `
                        <div class="flex items-center gap-1">
                          <button type="button" data-lib-edit="${it.id}" class="lib-edit-btn p-1.5 rounded-lg border border-borderwarm text-muted hover:text-burgundy hover:border-burgundy" title="Редагувати"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                          <button type="button" data-lib-del="${it.id}" class="lib-del-btn p-1.5 rounded-lg border border-borderwarm text-muted hover:text-burgundy hover:border-burgundy" title="Видалити"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                        </div>
                      ` : ''}
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="bg-white rounded-2xl border border-borderwarm p-10 text-center text-sm text-muted">За вашим запитом у цій категорії джерел не знайдено.</div>
          `)}
        </div>
      `;
    }

    async function openLibraryArticleModal(id) {
      const modal = document.getElementById('detail-modal');
      const titleEl = document.getElementById('modal-title');
      const bodyEl = document.getElementById('modal-body');
      modalLockBackdrop = false;
      modalDirtyGuard = null;
      setDetailModalWide(true);
      document.getElementById('modal-kicker').textContent = 'Бібліотека та новини';
      titleEl.textContent = 'Завантаження матеріалу...';
      bodyEl.innerHTML = '<div class="py-8 text-center text-sm text-muted">Завантаження...</div>';
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      try {
        const curLang = state.lang || 'ua';
        const res = await apiGet(`library/${id}${curLang !== 'ua' ? `?lang=${curLang}` : ''}`);
        const it = res.item;
        const catInfo = LIB_CAT_MAP[it.category] || { label: it.category };
        const translationsByLang = {};
        if (curLang !== 'ua' && res.cached_translation) {
          translationsByLang[curLang] = res.cached_translation;
        }
        let activeLang = (curLang !== 'ua' && translationsByLang[curLang]) ? curLang : 'ua';
        const zoomHintTxt = curLang === 'en' ? 'Click to enlarge' : (curLang === 'pl' ? 'Kliknij, aby powiększyć' : 'Натисніть, щоб збільшити');
        const fmtInline = (s) => esc(s)
          .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-ink">$1</strong>')
          .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
          .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-parchment border border-borderwarm/70 text-[12px] font-mono text-burgundy">$1</code>');
        const fmtParas = (txt) => String(txt || '').split(/\n{2,}/).map(raw => {
          const b = raw.trim();
          if (!b) return '';
          const imgM = b.match(/^!\[([^\]]*)\]\((\/assets\/[^\s)]+)\)$/);
          if (imgM) {
            const cap = imgM[1] || '';
            const src = imgM[2];
            return `<figure class="my-4 rounded-2xl border border-borderwarm bg-ivory overflow-hidden shadow-sm">
              <img src="${esc(src)}" alt="${esc(cap)}" loading="lazy" data-article-zoom="${esc(src)}" data-article-cap="${esc(cap)}" class="w-full h-auto block cursor-zoom-in hover:opacity-95 transition-opacity" />
              ${cap ? `<figcaption class="px-3.5 py-2 text-xs text-muted bg-[#FDFBF7] border-t border-borderwarm flex items-center justify-between gap-2"><span>${esc(cap)}</span><span class="text-[11px] font-semibold text-burgundy shrink-0">${esc(zoomHintTxt)}</span></figcaption>` : ''}
            </figure>`;
          }
          if (b.startsWith('## ')) {
            return `<h3 class="font-serif text-lg sm:text-xl font-bold text-ink mt-6 mb-2 pt-4 border-t border-borderwarm/70">${fmtInline(b.slice(3))}</h3>`;
          }
          if (b.startsWith('### ')) {
            return `<h4 class="font-serif text-base font-bold text-burgundy mt-4 mb-1.5">${fmtInline(b.slice(4))}</h4>`;
          }
          if (b.startsWith('> ')) {
            const inner = b.split('\n').map(l => l.replace(/^>\s?/, '')).join('\n');
            return `<div class="my-3 rounded-r-xl border-l-4 border-sage bg-sage/10 px-4 py-3 text-sm text-ink leading-relaxed">${fmtInline(inner).replace(/\n/g, '<br>')}</div>`;
          }
          const lines = b.split('\n').map(l => l.trim()).filter(Boolean);
          if (lines.length && lines.every(l => l.startsWith('- ') || l.startsWith('• '))) {
            return `<ul class="list-disc pl-5 space-y-1.5 text-sm text-ink leading-relaxed my-2">${lines.map(l => `<li>${fmtInline(l.slice(2))}</li>`).join('')}</ul>`;
          }
          return `<p class="text-sm text-ink leading-relaxed whitespace-pre-line">${fmtInline(b)}</p>`;
        }).join('');
        const parasUa = fmtParas(it.content || it.description || '');
        const initTr = activeLang !== 'ua' ? translationsByLang[activeLang] : null;
        const initTitle = initTr ? (initTr.title || it.title) : it.title;
        const initSub = initTr ? (initTr.subtitle || it.subtitle) : it.subtitle;
        const initParas = initTr ? fmtParas(initTr.content || initTr.description || '') : parasUa;

        const aiLangOpts = [
          ['de', 'DE — Deutsch'],
          ['fr', 'FR — Français'],
          ['es', 'ES — Español'],
          ['it', 'IT — Italiano'],
          ['cs', 'CS — Čeština'],
          ['sk', 'SK — Slovenčina'],
          ['pt', 'PT — Português'],
          ['nl', 'NL — Nederlands'],
          ['ro', 'RO — Română'],
          ['hu', 'HU — Magyar'],
          ['sv', 'SV — Svenska'],
          ['lt', 'LT — Lietuvių'],
          ['he', 'HE — עברית'],
          ['tr', 'TR — Türkçe'],
          ['ja', 'JA — 日本語'],
          ['ko', 'KO — 한국어'],
          ['zh', 'ZH — 中文'],
          ['custom', curLang === 'en' ? 'Other language...' : (curLang === 'pl' ? 'Inny język...' : 'Інша мова...')]
        ];
        const defaultSelectLang = 'de';
        const trBtnText = curLang === 'en' ? 'Translate with AI' : (curLang === 'pl' ? 'Przetłumacz przez AI' : 'Перекласти через ШІ');
        const origBtnText = curLang === 'en' ? 'Show original (UA)' : (curLang === 'pl' ? 'Pokaż oryginał (UA)' : 'Показати оригінал (UA)');

        titleEl.textContent = initTitle;
        bodyEl.innerHTML = `
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="px-2.5 py-0.5 rounded-full font-semibold ${LIB_CAT_BADGE[it.category] || 'bg-ivory text-ink'}">${esc(catInfo.label)}</span>
              ${it.years ? `<span class="font-mono text-muted">${esc(it.years)}</span>` : ''}
              ${initSub ? `<span id="lib-modal-subtitle" class="text-muted">· ${esc(initSub)}</span>` : '<span id="lib-modal-subtitle" class="text-muted hidden"></span>'}
              <span id="lib-modal-lang-badge" class="${activeLang !== 'ua' ? '' : 'hidden'} px-2 py-0.5 rounded-full font-semibold bg-sageLight text-sage text-[11px]">${activeLang !== 'ua' ? activeLang.toUpperCase() : ''}</span>
              <span class="text-muted ml-auto">Додано: ${esc(fmtLibDate(it.created_at))}</span>
            </div>
            <div id="lib-modal-content-box" class="space-y-3 bg-parchment/50 border border-borderwarm rounded-2xl p-5">
              ${initParas || '<p class="text-sm text-muted">Текст відсутній.</p>'}
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <select id="lib-modal-tr-lang" aria-label="Target language" class="px-2.5 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink focus:outline-none focus:border-sage">
                  ${aiLangOpts.map(([code, lbl]) => `<option value="${code}" ${code === defaultSelectLang ? 'selected' : ''}>${lbl}</option>`).join('')}
                </select>
                <input id="lib-modal-tr-custom" type="text" placeholder="${curLang === 'en' ? 'Language name...' : (curLang === 'pl' ? 'Nazwa języka...' : 'Назва мови...')}" class="hidden w-32 px-2.5 py-2 rounded-xl border border-borderwarm bg-white text-xs text-ink focus:outline-none focus:border-sage" />
                <button type="button" id="lib-modal-ai-tr-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sageLight border border-sage/30 text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors">
                  <i data-lucide="languages" class="w-3.5 h-3.5"></i><span>${trBtnText}</span>
                </button>
                <button type="button" id="lib-modal-orig-btn" class="${activeLang !== 'ua' ? '' : 'hidden'} inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-borderwarm bg-white text-muted hover:text-ink text-xs font-semibold transition-colors">
                  ${origBtnText}
                </button>
              </div>
              <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="lib-modal-share-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-parchment border border-borderwarm text-ink text-xs font-semibold hover:border-burgundy hover:text-burgundy transition-colors">
                <i data-lucide="share-2" class="w-3.5 h-3.5 text-burgundy"></i>Поділитися матеріалом
              </button>
              ${it.url ? `
                <a href="${esc(it.url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">
                  <i data-lucide="external-link" class="w-3.5 h-3.5"></i>Відкрити першоджерело ↗
                </a>
              ` : ''}
              </div>
            </div>
          </div>
        `;
        document.getElementById('lib-modal-share-btn')?.addEventListener('click', () => {
          openShareModal(buildLibraryShareCtx(it));
        });
        const syncLibCardTranslation = (tr, langCode) => {
          if (!tr || langCode !== state.lang) return;
          for (const arr of [state.library.items || [], state.library.featured || []]) {
            const found = arr.find(x => Number(x.id) === Number(it.id));
            if (found) {
              found.has_tr = true;
              found.tr_title = tr.title || found.title;
              found.tr_subtitle = tr.subtitle || found.subtitle;
              found.tr_description = tr.description || found.description;
            }
          }
          if (state.route === 'library') {
            document.getElementById('app-root').innerHTML = renderLibraryPage();
            bindLibraryEvents();
            lucide.createIcons();
            applyStaticI18n();
          } else if (state.route === 'home') {
            renderRouteShell();
          }
        };
        const applyView = (langKey, trObj, badgeText) => {
          const contentBox = document.getElementById('lib-modal-content-box');
          const subEl = document.getElementById('lib-modal-subtitle');
          const badgeEl = document.getElementById('lib-modal-lang-badge');
          const origBtn = document.getElementById('lib-modal-orig-btn');
          activeLang = langKey;
          if (langKey === 'ua' || !trObj) {
            titleEl.textContent = it.title;
            if (subEl) {
              subEl.textContent = it.subtitle ? '· ' + it.subtitle : '';
              subEl.classList.toggle('hidden', !it.subtitle);
            }
            if (contentBox) contentBox.innerHTML = parasUa || '<p class="text-sm text-muted">Текст відсутній.</p>';
            if (badgeEl) badgeEl.classList.add('hidden');
            if (origBtn) origBtn.classList.add('hidden');
          } else {
            titleEl.textContent = trObj.title || it.title;
            const sTxt = trObj.subtitle || it.subtitle || '';
            if (subEl) {
              subEl.textContent = sTxt ? '· ' + sTxt : '';
              subEl.classList.toggle('hidden', !sTxt);
            }
            if (contentBox) contentBox.innerHTML = fmtParas(trObj.content || trObj.description || '') || parasUa;
            if (badgeEl) {
              badgeEl.textContent = badgeText || langKey.toUpperCase();
              badgeEl.classList.remove('hidden');
            }
            if (origBtn) origBtn.classList.remove('hidden');
          }
        };
        const selLang = document.getElementById('lib-modal-tr-lang');
        const customInp = document.getElementById('lib-modal-tr-custom');
        selLang?.addEventListener('change', () => {
          if (customInp) customInp.classList.toggle('hidden', selLang.value !== 'custom');
          if (selLang.value === 'custom') customInp?.focus();
        });
        document.getElementById('lib-modal-orig-btn')?.addEventListener('click', () => applyView('ua', null, ''));
        document.getElementById('lib-modal-ai-tr-btn')?.addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          const lblSpan = btn.querySelector('span') || btn;
          let targetCode = selLang ? selLang.value : 'en';
          let targetName = '';
          if (targetCode === 'custom') {
            targetName = (customInp?.value || '').trim();
            if (!targetName) {
              customInp?.focus();
              showToast(curLang === 'en' ? 'Enter target language name' : (curLang === 'pl' ? 'Wpisz nazwę języka' : 'Вкажіть назву мови для перекладу'));
              return;
            }
            targetCode = targetName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 14) || 'custom';
          }
          if (translationsByLang[targetCode]) {
            applyView(targetCode, translationsByLang[targetCode], targetName || targetCode.toUpperCase());
            return;
          }
          try {
            btn.disabled = true;
            lblSpan.textContent = curLang === 'en' ? 'Translating...' : (curLang === 'pl' ? 'Tłumaczenie...' : 'Переклад ШІ...');
            const trRes = await apiPost('ai/translate-library', { id: it.id, lang: targetCode, langName: targetName || undefined });
            if (!trRes?.translated) throw new Error('Empty translation');
            translationsByLang[targetCode] = trRes.translated;
            applyView(targetCode, trRes.translated, trRes.langName || targetCode.toUpperCase());
            syncLibCardTranslation(trRes.translated, targetCode);
            showToast(trRes.cached
              ? (curLang === 'en' ? 'Loaded saved translation' : (curLang === 'pl' ? 'Załadowano zapisane tłumaczenie' : 'Завантажено збережений переклад'))
              : (curLang === 'en' ? 'Translated with AI' : (curLang === 'pl' ? 'Przetłumaczono przez AI' : 'Перекладено через ШІ')));
          } catch (e) {
            showToast((curLang === 'en' ? 'Error: ' : (curLang === 'pl' ? 'Błąd: ' : 'Помилка: ')) + (e?.message || e));
          } finally {
            btn.disabled = false;
            lblSpan.textContent = trBtnText;
          }
        });
        applyStaticI18n();
        lucide.createIcons();
      } catch (err) {
        bodyEl.innerHTML = `<p class="text-sm text-burgundy">Помилка завантаження: ${esc(err.message)}</p>`;
      }
    }

    async function openLibraryEditorModal(editId) {
      let item = null;
      if (editId) {
        try {
          const res = await apiGet(`library/${editId}`);
          item = res.item;
        } catch (err) {
          showToast('Не вдалося відкрити матеріал: ' + err.message);
          return;
        }
      }
      let draft = null;
      if (!item) {
        try { draft = JSON.parse(sessionStorage.getItem('kv_lib_draft') || 'null'); } catch (_) {}
      }
      const src = item || draft || {};
      const modal = document.getElementById('detail-modal');
      const titleEl = document.getElementById('modal-title');
      const bodyEl = document.getElementById('modal-body');
      modalLockBackdrop = true;
      setDetailModalWide(true);
      document.getElementById('modal-kicker').textContent = item ? 'Редагування матеріалу (UA / EN / PL)' : 'Новий тримовний матеріал';
      titleEl.textContent = item ? `Редагувати матеріал #${item.id}` : 'Додати матеріал у Бібліотеку / Новини';
      const hasAdminKey = isStaff();
      const hasEnInit = !!(src.title_en && String(src.title_en).trim());
      const hasPlInit = !!(src.title_pl && String(src.title_pl).trim());
      bodyEl.innerHTML = `
        <form id="lib-editor-form" class="space-y-3.5">
          ${!hasAdminKey ? `
            <div class="p-3 rounded-xl bg-ochreLight/50 border border-ochre/30">
              <label class="block text-xs font-semibold text-ink mb-1">Код доступу адміністратора *</label>
              <input id="le-admin-key" type="password" required placeholder="Введіть код адміністратора" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
            </div>
          ` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label class="block text-xs font-semibold text-muted mb-1">Категорія *</label>
              <select id="le-cat" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">
                ${LIB_CATS.filter(c => c.id !== 'all').map(c => `<option value="${c.id}" ${(src.category || 'news') === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-muted mb-1">Тип джерела</label>
              <select id="le-srctype" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">
                ${[
                  ['folder', 'Папка Google Диску'],
                  ['pdf', 'PDF-файл / книга'],
                  ['drive', 'Документ Google Диску'],
                  ['familysearch', 'FamilySearch'],
                  ['article', 'Стаття / Новина на сайті'],
                  ['external', 'Зовнішній вебсайт']
                ].map(([v, l]) => `<option value="${v}" ${(src.source_type || 'article') === v ? 'selected' : ''}>${l}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-muted mb-1">Роки охоплення</label>
              <input id="le-years" type="text" value="${esc(src.years || '')}" placeholder="Напр. 1786–1822 або 2026" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-muted mb-1">Посилання URL (Google Диск, FamilySearch, сайт — необов’язково для статті)</label>
            <input id="le-url" type="url" value="${esc(src.url || '')}" placeholder="https://drive.google.com/..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
          </div>

          <div class="rounded-2xl border border-borderwarm bg-parchment/40 p-3.5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-borderwarm/70">
              <div class="flex flex-wrap items-center gap-1.5" role="tablist">
                <button type="button" data-le-tab="ua" class="le-lang-tab px-3 py-1.5 rounded-xl text-xs font-semibold bg-burgundy text-white">UA · Українська *</button>
                <button type="button" data-le-tab="en" class="le-lang-tab px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-borderwarm text-ink hover:border-burgundy">EN · English <span id="le-dot-en" class="${hasEnInit ? 'text-sage' : 'text-muted'}">●</span></button>
                <button type="button" data-le-tab="pl" class="le-lang-tab px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-borderwarm text-ink hover:border-burgundy">PL · Polski <span id="le-dot-pl" class="${hasPlInit ? 'text-sage' : 'text-muted'}">●</span></button>
              </div>
              <button type="button" id="le-ai-translate-now" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sageLight border border-sage/30 text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors">
                <i data-lucide="sparkles" class="w-3.5 h-3.5"></i><span>Перекласти зараз (EN + PL)</span>
              </button>
            </div>

            <div id="le-pane-ua" class="le-lang-pane space-y-3">
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Назва матеріалу / заголовок статті (UA) *</label>
                <input id="le-title" type="text" required value="${esc(src.title || '')}" placeholder="Напр. Інвентарний опис 1817 р. або Нова стаття про присілок Помлинів" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Підзаголовок / шифр архіву / автор (UA)</label>
                <input id="le-subtitle" type="text" value="${esc(src.subtitle || '')}" placeholder="Напр. ЦДІАЛ ф. 201, оп. 4а, спр. 2359" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Короткий опис (UA — показується на картці та в блоці новин)</label>
                <textarea id="le-desc" rows="2" placeholder="1–2 речення про зміст джерела або статті..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">${esc(src.description || '')}</textarea>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Повний текст статті / розшифровки (UA)</label>
                <textarea id="le-content" rows="10" placeholder="Вставте текст статті, історичної довідки чи інструкції..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">${esc(src.content || '')}</textarea>
              </div>
            </div>

            <div id="le-pane-en" class="le-lang-pane hidden space-y-3">
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Title / Article Headline (English)</label>
                <input id="le-title-en" type="text" value="${esc(src.title_en || '')}" placeholder="Auto-filled by AI or enter manually..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Subtitle / Archive Reference (English)</label>
                <input id="le-subtitle-en" type="text" value="${esc(src.subtitle_en || '')}" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Short Description (English)</label>
                <textarea id="le-desc-en" rows="2" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">${esc(src.description_en || '')}</textarea>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Full Article Text (English)</label>
                <textarea id="le-content-en" rows="10" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">${esc(src.content_en || '')}</textarea>
              </div>
            </div>

            <div id="le-pane-pl" class="le-lang-pane hidden space-y-3">
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Tytuł materiału / artykułu (Polski)</label>
                <input id="le-title-pl" type="text" value="${esc(src.title_pl || '')}" placeholder="Wypełniane automatycznie przez AI lub ręcznie..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Podtytuł / sygnatura archiwalna (Polski)</label>
                <input id="le-subtitle-pl" type="text" value="${esc(src.subtitle_pl || '')}" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Krótki opis (Polski)</label>
                <textarea id="le-desc-pl" rows="2" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">${esc(src.description_pl || '')}</textarea>
              </div>
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Pełny tekst artykułu (Polski)</label>
                <textarea id="le-content-pl" rows="10" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm">${esc(src.content_pl || '')}</textarea>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
            <label class="inline-flex items-center gap-2 text-xs font-semibold text-sage cursor-pointer">
              <input id="le-auto-tr" type="checkbox" checked class="rounded border-borderwarm text-sage" />
              Автоматично перекласти порожні EN та PL поля через ШІ при збереженні
            </label>
            <label class="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input id="le-featured" type="checkbox" ${(src.is_featured !== undefined ? src.is_featured : 1) ? 'checked' : ''} class="rounded border-borderwarm text-burgundy" />
              Показувати у блоці «Новини та оновлення» на головній
            </label>
            <label class="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input id="le-pinned" type="checkbox" ${src.is_pinned ? 'checked' : ''} class="rounded border-borderwarm text-burgundy" />
              Закріпити зверху в категорії
            </label>
          </div>
          <p id="le-err" class="text-xs text-burgundy hidden"></p>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-borderwarm">
            <button type="button" id="le-cancel" class="px-4 py-2 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-ink">Скасувати</button>
            <button type="submit" id="le-submit-btn" class="px-5 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">${item ? 'Зберегти зміни' : 'Опублікувати'}</button>
          </div>
        </form>
      `;
      modal.classList.remove('hidden');
      modal.classList.add('flex');
      lucide.createIcons();

      const updateLangDots = () => {
        const dotEn = document.getElementById('le-dot-en');
        const dotPl = document.getElementById('le-dot-pl');
        const hasEn = !!(document.getElementById('le-title-en')?.value || '').trim();
        const hasPl = !!(document.getElementById('le-title-pl')?.value || '').trim();
        if (dotEn) { dotEn.classList.toggle('text-sage', hasEn); dotEn.classList.toggle('text-muted', !hasEn); }
        if (dotPl) { dotPl.classList.toggle('text-sage', hasPl); dotPl.classList.toggle('text-muted', !hasPl); }
      };

      document.querySelectorAll('.le-lang-tab').forEach(tabBtn => {
        tabBtn.addEventListener('click', () => {
          const target = tabBtn.dataset.leTab;
          document.querySelectorAll('.le-lang-tab').forEach(b => {
            const active = b.dataset.leTab === target;
            b.className = 'le-lang-tab px-3 py-1.5 rounded-xl text-xs font-semibold ' + (active ? 'bg-burgundy text-white' : 'bg-white border border-borderwarm text-ink hover:border-burgundy');
          });
          document.querySelectorAll('.le-lang-pane').forEach(p => {
            p.classList.toggle('hidden', p.id !== `le-pane-${target}`);
          });
        });
      });

      document.getElementById('le-ai-translate-now')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const lbl = btn.querySelector('span') || btn;
        const keyInput = document.getElementById('le-admin-key');
        const key = (state.admin.key || (keyInput ? keyInput.value.trim() : '')).trim();
        const errEl = document.getElementById('le-err');
        errEl.classList.add('hidden');
        if (!key) { errEl.textContent = 'Спочатку введіть код адміністратора'; errEl.classList.remove('hidden'); return; }
        const uaTitle = (document.getElementById('le-title')?.value || '').trim();
        if (!uaTitle) { errEl.textContent = 'Спочатку заповніть українську назву матеріалу'; errEl.classList.remove('hidden'); return; }
        btn.disabled = true;
        lbl.textContent = 'Переклад EN + PL...';
        try {
          const trRes = await apiPost('library/translate-draft', {
            title: uaTitle,
            subtitle: (document.getElementById('le-subtitle')?.value || '').trim(),
            description: (document.getElementById('le-desc')?.value || '').trim(),
            content: (document.getElementById('le-content')?.value || '').trim(),
            langs: ['en', 'pl']
          }, { 'X-Admin-Key': key });
          if (trRes.en) {
            document.getElementById('le-title-en').value = trRes.en.title || '';
            document.getElementById('le-subtitle-en').value = trRes.en.subtitle || '';
            document.getElementById('le-desc-en').value = trRes.en.description || '';
            document.getElementById('le-content-en').value = trRes.en.content || '';
          }
          if (trRes.pl) {
            document.getElementById('le-title-pl').value = trRes.pl.title || '';
            document.getElementById('le-subtitle-pl').value = trRes.pl.subtitle || '';
            document.getElementById('le-desc-pl').value = trRes.pl.description || '';
            document.getElementById('le-content-pl').value = trRes.pl.content || '';
          }
          updateLangDots();
          editorDirty = true;
          showToast('Переклад на EN та PL готовий! Можете переглянути вкладки та зберегти.');
        } catch (err) {
          errEl.textContent = err.message || 'Помилка перекладу';
          errEl.classList.remove('hidden');
        } finally {
          btn.disabled = false;
          lbl.textContent = 'Перекласти зараз (EN + PL)';
        }
      });

      let editorDirty = false;
      const formEl = document.getElementById('lib-editor-form');
      formEl?.addEventListener('input', () => {
        editorDirty = true;
        updateLangDots();
        if (!item) {
          try {
            sessionStorage.setItem('kv_lib_draft', JSON.stringify({
              category: document.getElementById('le-cat')?.value || 'news',
              source_type: document.getElementById('le-srctype')?.value || 'article',
              title: document.getElementById('le-title')?.value || '',
              subtitle: document.getElementById('le-subtitle')?.value || '',
              years: document.getElementById('le-years')?.value || '',
              url: document.getElementById('le-url')?.value || '',
              description: document.getElementById('le-desc')?.value || '',
              content: document.getElementById('le-content')?.value || '',
              title_en: document.getElementById('le-title-en')?.value || '',
              subtitle_en: document.getElementById('le-subtitle-en')?.value || '',
              description_en: document.getElementById('le-desc-en')?.value || '',
              content_en: document.getElementById('le-content-en')?.value || '',
              title_pl: document.getElementById('le-title-pl')?.value || '',
              subtitle_pl: document.getElementById('le-subtitle-pl')?.value || '',
              description_pl: document.getElementById('le-desc-pl')?.value || '',
              content_pl: document.getElementById('le-content-pl')?.value || '',
              is_featured: document.getElementById('le-featured')?.checked ? 1 : 0,
              is_pinned: document.getElementById('le-pinned')?.checked ? 1 : 0
            }));
          } catch (_) {}
        }
      });
      modalDirtyGuard = () => editorDirty;
      document.getElementById('le-cancel')?.addEventListener('click', () => closeModal(false));
      document.getElementById('lib-editor-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const keyInput = document.getElementById('le-admin-key');
        const key = (state.admin.key || (keyInput ? keyInput.value.trim() : '')).trim();
        const errEl = document.getElementById('le-err');
        const submitBtn = document.getElementById('le-submit-btn');
        errEl.classList.add('hidden');
        if (!key) { errEl.textContent = 'Введіть код адміністратора'; errEl.classList.remove('hidden'); return; }
        const autoTr = !!document.getElementById('le-auto-tr')?.checked;
        const payload = {
          id: item ? item.id : undefined,
          category: document.getElementById('le-cat').value,
          source_type: document.getElementById('le-srctype').value,
          title: document.getElementById('le-title').value.trim(),
          subtitle: document.getElementById('le-subtitle').value.trim(),
          years: document.getElementById('le-years').value.trim(),
          url: document.getElementById('le-url').value.trim(),
          description: document.getElementById('le-desc').value.trim(),
          content: document.getElementById('le-content').value.trim(),
          title_en: (document.getElementById('le-title-en')?.value || '').trim(),
          subtitle_en: (document.getElementById('le-subtitle-en')?.value || '').trim(),
          description_en: (document.getElementById('le-desc-en')?.value || '').trim(),
          content_en: (document.getElementById('le-content-en')?.value || '').trim(),
          title_pl: (document.getElementById('le-title-pl')?.value || '').trim(),
          subtitle_pl: (document.getElementById('le-subtitle-pl')?.value || '').trim(),
          description_pl: (document.getElementById('le-desc-pl')?.value || '').trim(),
          content_pl: (document.getElementById('le-content-pl')?.value || '').trim(),
          auto_translate: autoTr,
          is_featured: document.getElementById('le-featured').checked ? 1 : 0,
          is_pinned: document.getElementById('le-pinned').checked ? 1 : 0
        };
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = autoTr && (!payload.title_en || !payload.title_pl) ? 'Збереження та автопереклад...' : 'Збереження...';
        }
        try {
          const saveRes = await apiPost(item ? 'library/update' : 'library', payload, { 'X-Admin-Key': key });
          state.admin.key = key;
          sessionStorage.setItem('kv_admin_key', key);
          if (!item) sessionStorage.removeItem('kv_lib_draft');
          closeModal(true);
          const trInfo = saveRes?.translated;
          const trSuffix = (trInfo && (trInfo.en || trInfo.pl)) ? ` (UA${trInfo.en ? ' + EN' : ''}${trInfo.pl ? ' + PL' : ''})` : '';
          showToast((item ? 'Матеріал оновлено' : 'Матеріал додано до Бібліотеки') + trSuffix);
          await loadLibraryData();
        } catch (err) {
          errEl.textContent = err.message || 'Помилка збереження';
          errEl.classList.remove('hidden');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = item ? 'Зберегти зміни' : 'Опублікувати';
          }
        }
      });
    }

    function bindLibraryEvents() {
      document.getElementById('lib-add-btn')?.addEventListener('click', () => openLibraryEditorModal(null));
      document.getElementById('lib-ai-ocr-btn')?.addEventListener('click', () => openAiOcrModal(''));
      const sInp = document.getElementById('lib-search-input');
      if (sInp) {
        sInp.addEventListener('input', () => {
          state.library.q = sInp.value;
          const pos = sInp.selectionStart;
          document.getElementById('app-root').innerHTML = renderLibraryPage();
          bindLibraryEvents();
          lucide.createIcons();
          const newInp = document.getElementById('lib-search-input');
          if (newInp) { newInp.focus(); newInp.setSelectionRange(pos, pos); }
        });
      }
      document.getElementById('lib-clear-q')?.addEventListener('click', () => {
        state.library.q = '';
        document.getElementById('app-root').innerHTML = renderLibraryPage();
        bindLibraryEvents();
        lucide.createIcons();
      });
      document.querySelectorAll('.lib-cat-btn').forEach(btn => btn.addEventListener('click', () => {
        state.library.cat = btn.dataset.libCat;
        document.getElementById('app-root').innerHTML = renderLibraryPage();
        bindLibraryEvents();
        lucide.createIcons();
      }));
      document.querySelectorAll('.lib-read-btn').forEach(btn => btn.addEventListener('click', () => openLibraryArticleModal(Number(btn.dataset.libRead))));
      document.querySelectorAll('.lib-share-btn').forEach(btn => btn.addEventListener('click', () => {
        const it = (state.library.items || []).find(x => Number(x.id) === Number(btn.dataset.libShare));
        if (it) openShareModal(buildLibraryShareCtx(it));
      }));
      document.querySelectorAll('.lib-edit-btn').forEach(btn => btn.addEventListener('click', () => openLibraryEditorModal(Number(btn.dataset.libEdit))));
      document.querySelectorAll('.lib-del-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.libDel);
        if (!await kvConfirm('Видалити цей матеріал із Бібліотеки?')) return;
        try {
          await apiPost('library/delete', { id }, { 'X-Admin-Key': state.admin.key });
          showToast('Матеріал видалено');
          await loadLibraryData();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      }));
    }
