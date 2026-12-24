// Extracted from index.html (Wave 4 modularization, v25.81.0)
// Person/Event AI assistant tabs and AI scan OCR transcription modal.

    // ==================== ШІ-ПОМІЧНИК (ФРОНТЕНД) ====================
    function getCurrentPersonAiKey() {
      const pt = state.profileTarget || {};
      return `${pt.type || 'birth'}:${pt.id || ''}:${pt.role || ''}`;
    }

    function syncPersonAiKey() {
      const k = getCurrentPersonAiKey();
      if (state.ai.cardKey !== k) {
        state.ai.cardKey = k;
        state.ai.bio = null; state.ai.bioCached = false; state.ai.bioLoading = false; state.ai.bioError = '';
        state.ai.relatives = null; state.ai.relCached = false; state.ai.relLoading = false; state.ai.relError = '';
      }
    }

    async function refreshAiStatus() {
      try {
        state.ai.status = await apiGet('ai/status');
      } catch {}
    }

    function buildPersonExternalPrompt() {
      const p = state.personData || {};
      const b = p.birth || null;
      const d = p.display || {};
      const lines = [
        `Ти — досвідчений генеалог-архівіст по Галичині (село Кам'янка Волоська та присілки, 1784–1938).`,
        `Проаналізуй цю картку предка з порталу kamiankavoloska.org, напиши короткий документальний біографічний нарис та підкажи, які ще архівні записи й гілки роду варто пошукати далі.`,
        ``,
        `Особа: ${d.name || ''} ${d.surname || ''} ${d.patronymic || ''}`.trim(),
        `Село / будинок: ${d.village || '—'}${d.house ? `, буд. №${d.house}` : ''}`,
        `Роки життя: ${d.birthDate || '?'} — ${d.deathDate || '?'}`
      ];
      if (b) {
        lines.push(`Народження (#${b.id}): дата ${b.birth_date || b.year || '—'}, кн. ${b.book || '—'}, стор. ${b.page || '—'}`);
        if (b.father_name || b.mother_name) lines.push(`Батьки: ${b.father_name || '?'} та ${b.mother_name || '?'} (дівоче: ${b.mother_maiden || '?'})`);
        if (b.ff_name || b.fm_name || b.mf_name || b.mm_name) {
          lines.push(`Діди/баби: по батькові — ${b.ff_name || '?'} і ${b.fm_name || '?'} (${b.fm_maiden || '?'}); по матері — ${b.mf_name || '?'} і ${b.mm_name || '?'} (${b.mm_maiden || '?'})`);
        }
        if (b.status) lines.push(`Статус/примітка: ${b.status}`);
        if (b.note) lines.push(`Примітка метрики: ${b.note}`);
        if (b.scan_url) lines.push(`Скан народження: ${b.scan_url}`);
      }
      if ((p.marriages || []).length) {
        lines.push(``, `Шлюби:`);
        p.marriages.forEach(m => {
          lines.push(`- #${m.id} (${m.marriage_date || m.year || '—'}): ${m.groom_name} ${m.groom_surname} (${m.groom_village || '—'}, вік ${m.groom_age || '?'}) + ${m.bride_name} ${m.bride_surname} (${m.bride_village || '—'}, вік ${m.bride_age || '?'}), кн. ${m.book || '—'}, стор. ${m.page || '—'}${m.scan_url ? `, скан: ${m.scan_url}` : ''}`);
        });
      }
      if ((p.deaths || []).length) {
        lines.push(``, `Смерті:`);
        p.deaths.forEach(x => lines.push(`- #${x.id} (${x.death_date || x.year || '—'}): ${x.village || '—'}, буд. ${x.house || '—'}, вік ${x.age || '?'}, кн. ${x.book || '—'}, стор. ${x.page || '—'}${x.note ? `, примітка: ${x.note}` : ''}${x.scan_url ? `, скан: ${x.scan_url}` : ''}`));
      }
      if ((p.graves || []).length) {
        lines.push(``, `Пам'ятники на цвинтарі:`);
        p.graves.forEach(g => lines.push(`- ${g.cemetery || '—'}: ${g.birth_date || '?'} — ${g.death_date || '?'}${g.note ? ` (${g.note})` : ''}${g.photo_url ? `, фото: ${g.photo_url}` : ''}`));
      }
      if ((p.manualEvents || []).length) {
        lines.push(``, `Додаткові події (GEDCOM / ручні):`);
        p.manualEvents.forEach(ev => lines.push(`- ${ev.event_type || 'подія'} (${ev.event_date || ev.event_year || '—'}): ${ev.place || '—'}${ev.house ? `, буд. ${ev.house}` : ''}${ev.description ? ` — ${ev.description}` : ''}`));
      }
      if ((p.siblings || []).length) lines.push(``, `Брати і сестри: ${p.siblings.map(s => `${s.name} ${s.surname} (${s.birth_date || s.year || '?'})`).join('; ')}`);
      if ((p.children || []).length) lines.push(`Діти: ${p.children.map(c => `${c.name} ${c.surname} (${c.birth_date || c.year || '?'})`).join('; ')}`);
      lines.push(``, `Посилання на картку: ${window.location.href}`);
      return lines.join('\n');
    }

    function buildEventExternalPrompt() {
      const d = state.eventData;
      if (!d || !d.record) return '';
      const r = { ...d.record };
      delete r.search_text;
      let extra = {};
      try { extra = r.extra_json ? JSON.parse(r.extra_json) : {}; } catch {}
      delete r.extra_json;
      return [
        `Ти — палеограф і генеалог по галицьких метричних книгах (Кам'янка Волоська, 1784–1938).`,
        `Поясни простими словами українською всі латинські, польські та архівні терміни, скорочення і генеалогічний контекст цього запису (${d.type} #${r.id}):`,
        ``,
        JSON.stringify(r, null, 2),
        Object.keys(extra).length ? `\nДодаткові колонки метрики:\n${JSON.stringify(extra, null, 2)}` : '',
        `\nПосилання: ${window.location.href}`
      ].filter(Boolean).join('\n');
    }

    function renderPersonAiTab() {
      syncPersonAiKey();
      const ai = state.ai;
      const st = ai.status;
      const isAuth = !!state.auth.user;
      const quotaBadge = st && st.authenticated
        ? `<span class="px-2.5 py-1 rounded-full bg-ivory border border-borderwarm text-[11px] font-semibold text-ink">${state.lang === 'pl' ? 'Pozostało dziś:' : (state.lang === 'en' ? 'Remaining today:' : 'Сьогодні залишилось:')} <strong class="text-burgundy">${st.remaining}/${st.limit}</strong> ${state.lang === 'pl' ? 'zapytań' : (state.lang === 'en' ? 'requests' : 'запитів')}</span>`
        : (!isAuth ? `<button type="button" class="ai-open-login-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-burgundyLight text-burgundy text-xs font-semibold hover:bg-burgundy hover:text-white transition-colors">Увійти через Google для ШІ</button>` : '');

      const confBadge = c => c === 'high'
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sageLight text-sage">Висока ймовірність</span>'
        : (c === 'low'
          ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-ivory text-muted">Низька ймовірність</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-ochreLight text-ochre">Середня ймовірність</span>');

      return `
        <div class="space-y-5">
          <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-serif text-xl font-bold text-ink flex items-center gap-2">
                <i data-lucide="sparkles" class="w-4 h-4 text-ochre"></i>ШІ-помічник дослідника
              </h2>
              <p class="text-xs text-muted mt-0.5">Працює виключно на реальних записах бази kamiankavoloska.org. Готові відповіді кешуються — повторний перегляд не витрачає ліміт.</p>
            </div>
            <div class="flex items-center gap-2">${quotaBadge}</div>
          </div>

          <!-- 1. Біографічний нарис предка -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                  <i data-lucide="feather" class="w-4 h-4 text-burgundy"></i>Біографічний нарис предка
                </h3>
                <p class="text-xs text-muted">Зв’язна документальна історія українською без вигадок — готово для сімейного альбому чи MyHeritage.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                ${ai.bio ? `<button type="button" id="ai-bio-copy-btn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-ink hover:border-sage hover:text-sage"><i data-lucide="copy" class="w-3.5 h-3.5"></i>Скопіювати</button>` : ''}
                ${ai.bio ? `<button type="button" id="ai-bio-regen-btn" ${ai.bioLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy disabled:opacity-50"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Оновити</button>` : ''}
                <button type="button" id="ai-bio-gen-btn" ${ai.bioLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors disabled:opacity-50">
                  <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>${ai.bioLoading ? 'Пишу нарис...' : (ai.bio ? 'Перечитати з кешу' : 'Згенерувати нарис')}
                </button>
              </div>
            </div>
            ${ai.bioError ? `<div class="text-xs text-burgundy bg-burgundyLight/60 border border-burgundy/20 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"><span>${esc(ai.bioError)}</span>${!isAuth ? '<button type="button" class="ai-open-login-btn underline font-semibold">Увійти через Google</button>' : ''}</div>` : ''}
            ${ai.bio ? `
              <div class="rounded-xl bg-parchment/60 border border-borderwarm p-4 sm:p-5 space-y-2.5">
                <div class="text-sm text-ink leading-relaxed whitespace-pre-line">${esc(ai.bio)}</div>
                <div class="pt-2 border-t border-borderwarm/70 flex items-center justify-between text-[11px] text-muted">
                  <span>${ai.bioCached ? 'Завантажено з кешу бази (0 запитів витрачено)' : 'Згенеровано на основі записів kamiankavoloska.org'}</span>
                  <span>Перевіряйте дати за сканами першоджерел</span>
                </div>
              </div>
            ` : `<p class="text-xs text-muted italic">Натисніть «Згенерувати нарис», щоб ШІ склав коротку біографію на основі всіх прив’язаних метрик цієї картки.</p>`}
          </section>

          <!-- 2. ШІ-детектив родинних зв'язків -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                  <i data-lucide="search-check" class="w-4 h-4 text-sage"></i>ШІ-детектив родинних зв’язків
                </h3>
                <p class="text-xs text-muted">Перевіряє до 25 реальних неприв’язаних записів у базі (той самий будинок, село, прізвище ±30 років) і шукає ймовірних родичів.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                ${ai.relatives ? `<button type="button" id="ai-rel-regen-btn" ${ai.relLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-sage disabled:opacity-50"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Перевірити заново</button>` : ''}
                <button type="button" id="ai-rel-gen-btn" ${ai.relLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage text-white text-xs font-semibold hover:bg-sage/90 transition-colors disabled:opacity-50">
                  <i data-lucide="git-branch" class="w-3.5 h-3.5"></i>${ai.relLoading ? 'Шукаю зв’язки...' : 'Знайти можливих родичів'}
                </button>
              </div>
            </div>
            ${ai.relError ? `<div class="text-xs text-burgundy bg-burgundyLight/60 border border-burgundy/20 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"><span>${esc(ai.relError)}</span>${!isAuth ? '<button type="button" class="ai-open-login-btn underline font-semibold">Увійти через Google</button>' : ''}</div>` : ''}
            ${ai.relatives ? `
              <div class="space-y-3">
                ${ai.relatives.summary ? `<p class="text-sm text-ink bg-parchment/60 border border-borderwarm rounded-xl px-4 py-3">${esc(ai.relatives.summary)}</p>` : ''}
                ${(ai.relatives.hypotheses || []).length ? `
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${ai.relatives.hypotheses.map(h => `
                      <div class="rounded-xl border border-borderwarm bg-parchment/40 p-3.5 flex flex-col justify-between gap-2.5">
                        <div class="space-y-1.5">
                          <div class="flex flex-wrap items-center justify-between gap-1.5">
                            <span class="text-xs font-bold text-burgundy">${esc(h.relation)}</span>
                            ${confBadge(h.confidence)}
                          </div>
                          <p class="font-serif text-base font-bold text-ink">${esc(h.name)}</p>
                          <p class="text-[11px] text-muted">${esc(h.date || '—')} · ${esc((h.village && state.lang !== 'ua') ? translitCyr(h.village, state.lang, 'village') : (h.village || '—'))}${h.house ? `, ${state.lang === 'pl' ? 'dom nr ' : (state.lang === 'en' ? 'house #' : 'буд. №')}${esc(h.house)}` : ''} · #${esc(h.id)}</p>
                          <p class="text-xs text-ink/90 leading-relaxed">${esc(h.explanation)}</p>
                        </div>
                        <div class="flex flex-wrap gap-2 pt-1">
                          ${h.type === 'birth' ? `<button type="button" data-open-person="${esc(h.id)}" class="open-person-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy">Картка особи →</button>` : ''}
                          <button type="button" data-ev-type="${esc(h.type)}" data-ev-id="${esc(h.id)}" class="open-event-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-xs font-semibold text-sage hover:border-sage">Картка події →</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : '<p class="text-xs text-muted">Серед неприв’язаних записів бази явних кандидатів у родичі не виявлено.</p>'}
                ${(ai.relatives.next_steps || []).length ? `
                  <div class="rounded-xl bg-ivory/70 border border-borderwarm p-3.5">
                    <p class="text-xs font-bold uppercase tracking-wide text-muted mb-1.5">Що варто перевірити далі</p>
                    <ul class="list-disc pl-4 space-y-1 text-xs text-ink">
                      ${ai.relatives.next_steps.map(s => `<li>${esc(s)}</li>`).join('')}
                    </ul>
                  </div>
                ` : ''}
                <p class="text-[11px] text-muted">${ai.relCached ? (state.lang === 'pl' ? 'Wczytano z pamięci bazy (0 wykorzystanych zapytań) · ' : (state.lang === 'en' ? 'Loaded from database cache (0 requests used) · ' : 'Завантажено з кешу бази (0 запитів витрачено) · ')) : ''}${state.lang === 'pl' ? 'Sprawdzonych rekordów kandydatów:' : (state.lang === 'en' ? 'Real candidate records checked:' : 'Перевірено реальних записів-кандидатів:')} ${fmtNum(ai.relatives.candidatesChecked || 0)}</p>
              </div>
            ` : `<p class="text-xs text-muted italic">Натисніть «Знайти можливих родичів», щоб ШІ проаналізував сусідні записи по будинку, прізвищу та роках.</p>`}
          </section>

          <!-- 3. Запитати у свого ШІ (без лімітів, працює навіть без входу) -->
          <section class="bg-parchment/70 rounded-2xl border border-borderwarm p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1">
              <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                <i data-lucide="clipboard-copy" class="w-4 h-4 text-ochre"></i>Запитати у свого ШІ (без лімітів)
              </h3>
              <p class="text-xs text-muted">Копіює всі дані цієї картки, батьків, шлюби, номери книг і посилання на скани у готовий промпт — вставте у свій Gemini, ChatGPT або Claude. Працює навіть без входу через Google.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <button type="button" id="ai-copy-ext-prompt-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i>Скопіювати промпт
              </button>
              <a href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ivory border border-borderwarm text-xs font-semibold text-burgundy hover:bg-burgundyLight transition-colors">
                Відкрити Gemini <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
              </a>
            </div>
          </section>
        </div>
      `;
    }

    async function runPersonAiBio(force = false) {
      syncPersonAiKey();
      const pt = state.profileTarget || {};
      if (!state.auth.user) {
        state.ai.bioError = 'Увійдіть через Google, щоб згенерувати біографічний нарис (або скористайтеся кнопкою «Скопіювати промпт» нижче).';
        document.getElementById('app-root').innerHTML = renderPersonPage(); bindPersonEvents(); lucide.createIcons();
        return;
      }
      state.ai.bioLoading = true; state.ai.bioError = '';
      document.getElementById('app-root').innerHTML = renderPersonPage(); bindPersonEvents(); lucide.createIcons();
      try {
        const res = await apiPost('ai/bio', { entryType: pt.type || 'birth', entryId: pt.id, role: pt.role || '', force, lang: state.lang || 'ua' });
        state.ai.bio = res.text || '';
        state.ai.bioCached = !!res.cached;
        if (res.quota) state.ai.status = res.quota;
      } catch (err) {
        state.ai.bioError = err.message || 'Не вдалося згенерувати біографічний нарис.';
      } finally {
        state.ai.bioLoading = false;
        document.getElementById('app-root').innerHTML = renderPersonPage(); bindPersonEvents(); lucide.createIcons();
      }
    }

    async function runPersonAiRelatives(force = false) {
      syncPersonAiKey();
      const pt = state.profileTarget || {};
      if (!state.auth.user) {
        state.ai.relError = 'Увійдіть через Google, щоб запустити ШІ-детектива (або скористайтеся кнопкою «Скопіювати промпт» нижче).';
        document.getElementById('app-root').innerHTML = renderPersonPage(); bindPersonEvents(); lucide.createIcons();
        return;
      }
      state.ai.relLoading = true; state.ai.relError = '';
      document.getElementById('app-root').innerHTML = renderPersonPage(); bindPersonEvents(); lucide.createIcons();
      try {
        const res = await apiPost('ai/relatives', { entryType: pt.type || 'birth', entryId: pt.id, role: pt.role || '', force, lang: state.lang || 'ua' });
        state.ai.relatives = res.data || null;
        state.ai.relCached = !!res.cached;
        if (res.quota) state.ai.status = res.quota;
      } catch (err) {
        state.ai.relError = err.message || 'Не вдалося виконати аналіз родинних зв’язків.';
      } finally {
        state.ai.relLoading = false;
        document.getElementById('app-root').innerHTML = renderPersonPage(); bindPersonEvents(); lucide.createIcons();
      }
    }

    function bindPersonAiEvents() {
      if (!state.ai.status) {
        refreshAiStatus().then(() => {
          if (state.route === 'person' && state.personTab === 'ai') {
            document.getElementById('app-root').innerHTML = renderPersonPage();
            bindPersonEvents();
            lucide.createIcons();
          }
        });
      }
      document.getElementById('ai-bio-gen-btn')?.addEventListener('click', () => runPersonAiBio(false));
      document.getElementById('ai-bio-regen-btn')?.addEventListener('click', () => runPersonAiBio(true));
      document.getElementById('ai-bio-copy-btn')?.addEventListener('click', () => copyText(state.ai.bio || '', 'Біографічний нарис скопійовано'));
      document.getElementById('ai-rel-gen-btn')?.addEventListener('click', () => runPersonAiRelatives(false));
      document.getElementById('ai-rel-regen-btn')?.addEventListener('click', () => runPersonAiRelatives(true));
      document.getElementById('ai-copy-ext-prompt-btn')?.addEventListener('click', () => copyText(buildPersonExternalPrompt(), 'Промпт для Gemini / ChatGPT скопійовано'));
      document.querySelectorAll('.ai-open-login-btn').forEach(b => b.addEventListener('click', openAuthModal));
    }

    function renderEventAiTab() {
      const d = state.eventData;
      if (!d || !d.record) return '';
      const r = d.record;
      const ai = state.ai;
      const st = ai.status;
      const isAuth = !!state.auth.user;
      const scanUrl = String(r.scan_url || '').trim();
      const isDrive = /drive\.google\.com/i.test(scanUrl);
      const isFS = /familysearch\.org/i.test(scanUrl);
      const _el = state.lang || 'ua';
      const typeLoc = _el === 'pl'
        ? (d.type === 'marriage' ? 'Ślub' : (d.type === 'death' ? 'Zgon' : 'Urodzenie'))
        : (_el === 'en'
          ? (d.type === 'marriage' ? 'Marriage' : (d.type === 'death' ? 'Death' : 'Birth'))
          : (d.type === 'marriage' ? 'Шлюб' : (d.type === 'death' ? 'Смерть' : 'Народження')));
      const vRaw = r.village || r.groom_village || '';
      const vLoc = (_el !== 'ua' && vRaw) ? translitCyr(vRaw, _el, 'village') : vRaw;
      const bkLoc = _el === 'pl' ? 'ks.' : (_el === 'en' ? 'book' : 'кн.');
      const pgLoc = _el === 'pl' ? 'str.' : (_el === 'en' ? 'p.' : 'стор.');
      const autoHint = `${typeLoc}, ${r.birth_date || r.marriage_date || r.death_date || r.year || ''}, ${vLoc}, ${bkLoc} ${r.book || '—'}, ${pgLoc} ${r.page || '—'}`.replace(/\s+/g, ' ').trim();

      const quotaBadge = st && st.authenticated
        ? `<span class="px-2.5 py-1 rounded-full bg-ivory border border-borderwarm text-[11px] font-semibold text-ink">${state.lang === 'pl' ? 'Pozostało dziś:' : (state.lang === 'en' ? 'Remaining today:' : 'Сьогодні залишилось:')} <strong class="text-burgundy">${st.remaining}/${st.limit}</strong> ${state.lang === 'pl' ? 'zapytań' : (state.lang === 'en' ? 'requests' : 'запитів')}</span>`
        : (!isAuth ? `<button type="button" class="ai-open-login-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-burgundyLight text-burgundy text-xs font-semibold hover:bg-burgundy hover:text-white transition-colors">Увійти через Google для ШІ</button>` : '');

      const ex = ai.eventExplain;
      const ocr = ai.eventOcr;

      return `
        <div class="space-y-5">
          <!-- Шапка вкладки (ідентична до Картки особи) -->
          <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-serif text-xl font-bold text-ink flex items-center gap-2">
                <i data-lucide="sparkles" class="w-4 h-4 text-ochre"></i>ШІ-помічник події
              </h2>
              <p class="text-xs text-muted mt-0.5">Розшифровка скану метрики та пояснення латинських і польських термінів. Готові відповіді кешуються — повторний перегляд не витрачає ліміт.</p>
            </div>
            <div class="flex items-center gap-2">${quotaBadge}</div>
          </div>

          <!-- 1. Розшифровка скану метрики -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                  <i data-lucide="scan-text" class="w-4 h-4 text-sage"></i>Розшифровка скану метрики
                </h3>
                <p class="text-xs text-muted">${isDrive ? 'Скан доступний на Google Диску — ШІ сам знайде потрібний рядок, виріже його та перекладе українською.' : 'Розшифровка рукописного рядка метрики (латина, польська, стара українська) із перекладом.'}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                ${isDrive ? `
                  ${ocr ? `<button type="button" id="ev-inline-ocr-regen" ${ai.eventOcrLoading ? 'disabled' : ''} class="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy disabled:opacity-50 w-full sm:w-auto"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Повторити</button>` : ''}
                  <button type="button" id="ev-inline-ocr-run" ${ai.eventOcrLoading ? 'disabled' : ''} class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-sage text-white text-xs font-semibold hover:bg-sage/90 transition-colors disabled:opacity-50 w-full sm:w-auto">
                    <i data-lucide="wand-2" class="w-3.5 h-3.5 shrink-0"></i>${ai.eventOcrLoading ? 'Шукаю та читаю скан...' : 'Знайти й розшифрувати зі скану'}
                  </button>
                ` : `
                  <button type="button" id="ev-open-manual-ocr" class="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors w-full sm:w-auto">
                    <i data-lucide="scan-text" class="w-3.5 h-3.5 shrink-0"></i>Вставити фрагмент скану (Ctrl+V)
                  </button>
                `}
              </div>
            </div>

            ${isFS ? `
              <div class="rounded-xl border border-ochre/35 bg-ochreLight/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1">
                  <p class="text-xs font-bold text-ink flex items-center gap-1.5">
                    <i data-lucide="info" class="w-4 h-4 text-ochre shrink-0"></i>Скан цієї події зберігається на FamilySearch
                  </p>
                  <p class="text-xs text-muted leading-relaxed">
                    FamilySearch вимагає входу у ваш акаунт, тому ШІ не може відкрити сторінку автоматично. Відкрийте скан поруч, скопіюйте потрібний рядок (<kbd class="px-1.5 py-0.5 rounded bg-white border border-borderwarm font-mono text-[11px]">Win+Shift+S</kbd>) і натисніть кнопку вище, щоб вставити його через <kbd class="px-1.5 py-0.5 rounded bg-white border border-borderwarm font-mono text-[11px]">Ctrl+V</kbd>.
                  </p>
                </div>
                <a href="${esc(scanUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-ochre/50 text-xs font-semibold text-burgundy hover:bg-burgundy hover:text-white transition-colors shrink-0">
                  Відкрити на FamilySearch <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                </a>
              </div>
            ` : (!isDrive && scanUrl ? `
              <div class="rounded-xl border border-borderwarm bg-parchment/50 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>Відкрийте скан, зробіть скріншот рядка та вставте його в інструмент розшифровки через Ctrl+V.</span>
                <a href="${esc(scanUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-burgundy font-semibold hover:underline">Відкрити скан <i data-lucide="external-link" class="w-3.5 h-3.5"></i></a>
              </div>
            ` : '')}

            ${ai.eventOcrLoading ? '<div class="text-xs text-ochre bg-ochreLight/60 border border-ochre/30 rounded-xl px-3.5 py-2.5">Завантажую скан із Google Диску, знаходжу потрібний рядок та розшифровую... Зазвичай це займає 5–10 секунд.</div>' : ''}
            ${ai.eventOcrError ? `<div class="text-xs text-burgundy bg-burgundyLight/60 border border-burgundy/20 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"><span>${esc(ai.eventOcrError)}</span>${!isAuth ? '<button type="button" class="ai-open-login-btn underline font-semibold">Увійти через Google</button>' : ''}</div>` : ''}

            <div id="ev-inline-crop-box" class="hidden space-y-2"></div>

            ${ocr ? `
              <div class="rounded-2xl border border-borderwarm bg-parchment/50 p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="px-2.5 py-0.5 rounded-full bg-ivory border border-borderwarm text-xs font-semibold text-burgundy">Мова: ${esc(ocr.language || '—')}</span>
                  <button type="button" id="ev-inline-ocr-copy" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-sage hover:text-sage"><i data-lucide="copy" class="w-3.5 h-3.5"></i>Скопіювати результат</button>
                </div>
                ${ocr.transcription ? `<div><p class="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Розшифровка оригіналу</p><div class="rounded-xl bg-white border border-borderwarm p-3 text-xs font-mono text-ink whitespace-pre-wrap leading-relaxed">${esc(ocr.transcription)}</div></div>` : ''}
                ${ocr.translation ? `<div><p class="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Переклад українською</p><div class="rounded-xl bg-white border border-borderwarm p-3 text-sm text-ink whitespace-pre-wrap leading-relaxed">${esc(ocr.translation)}</div></div>` : ''}
                ${(ocr.extracted_fields || []).length ? `
                  <div>
                    <p class="text-[11px] font-bold uppercase tracking-wide text-muted mb-1.5">Виділені дані</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      ${ocr.extracted_fields.map(f => `<div class="rounded-lg bg-white border border-borderwarm px-3 py-1.5 text-xs"><span class="text-muted">${esc(f.label)}:</span> <strong class="text-ink">${esc(f.value)}</strong></div>`).join('')}
                    </div>
                  </div>
                ` : ''}
                ${(ocr.uncertain_words || []).length ? `<p class="text-xs text-ochre"><strong>Потребує перевірки оком:</strong> ${esc(ocr.uncertain_words.join(', '))}</p>` : ''}
                ${ocr.notes ? `<p class="text-xs text-muted">${esc(ocr.notes)}</p>` : ''}
                ${ai.eventOcrCached ? '<p class="text-[11px] text-muted">Завантажено з кешу бази (0 запитів витрачено)</p>' : ''}
              </div>
            ` : (isDrive ? `<div class="pt-3 border-t border-borderwarm/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left"><span class="text-xs text-muted">Потрібно розшифрувати інший фрагмент?</span><button type="button" id="ev-open-manual-ocr" class="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment/70 hover:border-burgundy text-xs font-semibold text-burgundy transition-colors w-full sm:w-auto"><i data-lucide="upload" class="w-3.5 h-3.5 shrink-0"></i><span>Завантажити або вставити скріншот</span></button></div>` : `<p class="text-xs text-muted">Підказка події підставиться автоматично: <em>${esc(autoHint)}</em></p>`)}
          </section>

          <!-- 2. Пояснення архівних термінів -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                  <i data-lucide="book-open-text" class="w-4 h-4 text-burgundy"></i>Пояснення архівних термінів
                </h3>
                <p class="text-xs text-muted">Простими словами пояснює латинські й польські скорочення, соціальні стани, причини смерті та примітки цього запису.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                ${ex ? `<button type="button" id="ev-ai-explain-refresh" ${ai.eventLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy disabled:opacity-50"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Оновити</button>` : ''}
                <button type="button" id="ev-ai-explain-btn" ${ai.eventLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors disabled:opacity-50">
                  <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>${ai.eventLoading ? 'Аналізую...' : (ex ? 'Перечитати з кешу' : 'Пояснити терміни')}
                </button>
              </div>
            </div>
            ${ai.eventError ? `<div class="text-xs text-burgundy bg-burgundyLight/60 border border-burgundy/20 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"><span>${esc(ai.eventError)}</span>${!isAuth ? '<button type="button" class="ai-open-login-btn underline font-semibold">Увійти через Google</button>' : ''}</div>` : ''}
            ${ex ? `
              <div class="space-y-3">
                ${ex.summary ? `<p class="text-sm text-ink leading-relaxed bg-parchment/60 border border-borderwarm rounded-xl p-3.5">${esc(ex.summary)}</p>` : ''}
                ${(ex.terms || []).length ? `
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${ex.terms.map(t => `
                      <div class="rounded-xl border border-borderwarm bg-white p-3 space-y-1">
                        <p class="text-xs font-bold text-burgundy">${esc(t.original)}</p>
                        <p class="text-xs font-semibold text-ink">${esc(t.meaning)}</p>
                        ${t.context ? `<p class="text-[11px] text-muted">${esc(t.context)}</p>` : ''}
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
                ${ex.historical_note ? `<p class="text-xs text-muted"><strong class="text-ink">Історичний контекст:</strong> ${esc(ex.historical_note)}</p>` : ''}
                ${ex.research_tip ? `<p class="text-xs text-sage bg-sageLight/60 border border-sage/20 rounded-xl px-3.5 py-2"><strong>Порада досліднику:</strong> ${esc(ex.research_tip)}</p>` : ''}
                ${ai.eventCached ? '<p class="text-[11px] text-muted">Завантажено з кешу бази (0 запитів витрачено)</p>' : ''}
              </div>
            ` : '<p class="text-xs text-muted italic">Натисніть «Пояснити терміни», щоб отримати зрозумілий розбір усіх архівних позначок цієї події.</p>'}
          </section>

          <!-- 3. Запитати у свого ШІ (без лімітів) — ідентичний до Картки особи -->
          <section class="bg-parchment/70 rounded-2xl border border-borderwarm p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1">
              <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                <i data-lucide="clipboard-copy" class="w-4 h-4 text-ochre"></i>Запитати у свого ШІ (без лімітів)
              </h3>
              <p class="text-xs text-muted">Копіює всі колонки цієї події, примітки та посилання на скан у готовий промпт — вставте у свій Gemini, ChatGPT або Claude. Працює навіть без входу через Google.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
              <button type="button" id="ev-ai-copy-prompt" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy transition-colors">
                <i data-lucide="copy" class="w-3.5 h-3.5"></i>Скопіювати промпт
              </button>
              <a href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ivory border border-borderwarm text-xs font-semibold text-burgundy hover:bg-burgundyLight transition-colors">
                Відкрити Gemini <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
              </a>
            </div>
          </section>
        </div>
      `;
    }

    async function runInlineEventAutoOcr(force = false) {
      const d = state.eventData;
      if (!d || !d.record) return;
      if (!state.auth.user) {
        state.ai.eventOcrError = 'Увійдіть через Google, щоб автоматично розшифрувати скан.';
        document.getElementById('app-root').innerHTML = renderEventPage(); bindEventPageEvents(); lucide.createIcons();
        return;
      }
      state.ai.eventOcrLoading = true; state.ai.eventOcrError = '';
      document.getElementById('app-root').innerHTML = renderEventPage(); bindEventPageEvents(); lucide.createIcons();
      try {
        const res = await apiPost('ai/ocr-event', { type: d.type, id: String(d.record.id), force, lang: state.lang || 'ua' });
        state.ai.eventOcr = res.data || null;
        state.ai.eventOcrFileId = res.fileId || '';
        state.ai.eventOcrCached = !!res.cached;
        if (res.quota) state.ai.status = res.quota;
      } catch (err) {
        state.ai.eventOcrError = err.message || 'Не вдалося автоматично розшифрувати скан.';
      } finally {
        state.ai.eventOcrLoading = false;
        document.getElementById('app-root').innerHTML = renderEventPage(); bindEventPageEvents(); lucide.createIcons();
      }
    }

    function bindEventAiTabEvents() {
      if (!state.ai.status) {
        refreshAiStatus().then(() => {
          if (state.route === 'event' && state.eventTab === 'ai') {
            document.getElementById('app-root').innerHTML = renderEventPage();
            bindEventPageEvents();
            lucide.createIcons();
          }
        });
      }
      document.getElementById('ev-ai-explain-btn')?.addEventListener('click', () => runEventAiExplain(false));
      document.getElementById('ev-ai-explain-refresh')?.addEventListener('click', () => runEventAiExplain(true));
      document.getElementById('ev-inline-ocr-run')?.addEventListener('click', () => runInlineEventAutoOcr(false));
      document.getElementById('ev-inline-ocr-regen')?.addEventListener('click', () => runInlineEventAutoOcr(true));
      document.getElementById('ev-ai-copy-prompt')?.addEventListener('click', () => copyText(buildEventExternalPrompt(), 'Промпт для Gemini / ChatGPT скопійовано'));
      document.getElementById('ev-open-manual-ocr')?.addEventListener('click', () => {
        const d = state.eventData;
        const r = d?.record || {};
        const typeUk = d?.type === 'marriage' ? 'Шлюб' : (d?.type === 'death' ? 'Смерть' : 'Народження');
        const hint = `${typeUk}, ${r.birth_date || r.marriage_date || r.death_date || r.year || ''}, ${r.village || r.groom_village || ''}, кн. ${r.book || '—'}, стор. ${r.page || '—'}`.replace(/\s+/g, ' ').trim();
        openAiOcrModal(hint, null);
      });
      document.getElementById('ev-inline-ocr-copy')?.addEventListener('click', () => {
        const r = state.ai.eventOcr;
        if (!r) return;
        const txt = [
          `Мова оригіналу: ${r.language || '—'}`,
          `\nРозшифровка оригіналу:\n${r.transcription || '—'}`,
          `\nПереклад українською:\n${r.translation || '—'}`,
          (r.extracted_fields || []).length ? `\nКлючові поля:\n${r.extracted_fields.map(f => `- ${f.label}: ${f.value}`).join('\n')}` : '',
          (r.uncertain_words || []).length ? `\nСумнівні слова: ${r.uncertain_words.join(', ')}` : '',
          r.notes ? `\nПримітки: ${r.notes}` : ''
        ].filter(Boolean).join('\n');
        copyText(txt, 'Розшифровку скопійовано');
      });
      document.querySelectorAll('.ai-open-login-btn').forEach(b => b.addEventListener('click', openAuthModal));

      // Якщо вже є результат авто-OCR з fileId — малюємо вирізку прямо у вкладці
      if (state.ai.eventOcr && state.ai.eventOcrFileId) {
        renderAiOcrCropCanvas(state.ai.eventOcrFileId, state.ai.eventOcr.box_2d || null, false, 'ev-inline-crop-box');
      }
    }

    async function runEventAiExplain(force = false) {
      const d = state.eventData;
      if (!d || !d.record) return;
      state.ai.eventKey = `${d.type}:${d.record.id}`;
      if (!state.auth.user) {
        state.ai.eventError = 'Увійдіть через Google, щоб пояснити терміни через ШІ (або скористайтеся кнопкою «Промпт для свого ШІ»).';
        document.getElementById('app-root').innerHTML = renderEventPage(); bindEventPageEvents(); lucide.createIcons();
        return;
      }
      state.ai.eventLoading = true; state.ai.eventError = '';
      document.getElementById('app-root').innerHTML = renderEventPage(); bindEventPageEvents(); lucide.createIcons();
      try {
        const res = await apiPost('ai/explain-event', { type: d.type, id: String(d.record.id), force, lang: state.lang || 'ua' });
        state.ai.eventExplain = res.data || null;
        state.ai.eventCached = !!res.cached;
        if (res.quota) state.ai.status = res.quota;
      } catch (err) {
        state.ai.eventError = err.message || 'Не вдалося пояснити терміни.';
      } finally {
        state.ai.eventLoading = false;
        document.getElementById('app-root').innerHTML = renderEventPage(); bindEventPageEvents(); lucide.createIcons();
      }
    }

    // ==================== МОДАЛКА ШІ-РОЗШИФРОВКИ СКАНІВ ====================
    let _aiOcrBound = false;
    function resizeImageFileToJpeg(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Не вдалося прочитати зображення'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Пошкоджене або непідтримуване зображення'));
          img.onload = () => {
            const maxDim = 1600;
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
              const ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
            resolve({ dataUrl, base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    async function setAiOcrImageFile(file) {
      if (!file || !file.type || !file.type.startsWith('image/')) return;
      try {
        const res = await resizeImageFileToJpeg(file);
        state.ai.ocr.dataUrl = res.dataUrl;
        state.ai.ocr.base64 = res.base64;
        state.ai.ocr.mimeType = res.mimeType;
        state.ai.ocr.error = '';
        const prev = document.getElementById('ai-ocr-preview');
        const wrap = document.getElementById('ai-ocr-preview-wrap');
        const empty = document.getElementById('ai-ocr-empty');
        if (prev) prev.src = res.dataUrl;
        if (wrap) wrap.classList.remove('hidden');
        if (empty) empty.classList.add('hidden');
        renderAiOcrStatusAndResult();
      } catch (err) {
        state.ai.ocr.error = err.message || 'Помилка обробки зображення';
        renderAiOcrStatusAndResult();
      }
    }

    function renderAiOcrStatusAndResult() {
      const o = state.ai.ocr;
      const stEl = document.getElementById('ai-ocr-status');
      const resEl = document.getElementById('ai-ocr-result');
      const qEl = document.getElementById('ai-ocr-quota-lbl');
      const btn = document.getElementById('ai-ocr-run-btn');
      if (btn) btn.disabled = !!o.loading;
      if (qEl) {
        const st = state.ai.status;
        qEl.innerHTML = st && st.authenticated
          ? `${state.lang === 'pl' ? 'Pozostało zapytań dzisiaj:' : (state.lang === 'en' ? 'Requests remaining today:' : 'Залишилось запитів сьогодні:')} <strong class="text-burgundy">${st.remaining}/${st.limit}</strong>`
          : (!state.auth.user ? '<button type="button" class="ai-open-login-btn underline text-burgundy font-semibold">Увійти через Google</button>' : '');
        qEl.querySelectorAll('.ai-open-login-btn').forEach(b => b.addEventListener('click', () => { closeAiOcrModal(); openAuthModal(); }));
      }
      if (stEl) {
        if (o.loading) {
          stEl.innerHTML = '<div class="text-xs text-ochre bg-ochreLight/60 border border-ochre/30 rounded-xl px-3.5 py-2.5">Читаю рукопис і перекладаю... Зазвичай це займає 4–8 секунд.</div>';
        } else if (o.error) {
          stEl.innerHTML = `<div class="text-xs text-burgundy bg-burgundyLight/60 border border-burgundy/20 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"><span>${esc(o.error)}</span>${!state.auth.user ? '<button type="button" class="ai-open-login-btn underline font-semibold">Увійти через Google</button>' : ''}</div>`;
          stEl.querySelectorAll('.ai-open-login-btn').forEach(b => b.addEventListener('click', () => { closeAiOcrModal(); openAuthModal(); }));
        } else {
          stEl.innerHTML = '';
        }
      }
      if (resEl) {
        if (!o.result) { resEl.innerHTML = ''; return; }
        const r = o.result;
        const fullCopyText = [
          `Мова оригіналу: ${r.language || '—'}`,
          `\nРозшифровка оригіналу:\n${r.transcription || '—'}`,
          `\nПереклад українською:\n${r.translation || '—'}`,
          (r.extracted_fields || []).length ? `\nКлючові поля:\n${r.extracted_fields.map(f => `- ${f.label}: ${f.value}`).join('\n')}` : '',
          (r.uncertain_words || []).length ? `\nСумнівні слова: ${r.uncertain_words.join(', ')}` : '',
          r.notes ? `\nПримітки: ${r.notes}` : ''
        ].filter(Boolean).join('\n');
        resEl.innerHTML = `
          <div class="rounded-2xl border border-borderwarm bg-parchment/50 p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded-full bg-ivory border border-borderwarm text-xs font-semibold text-burgundy">Мова: ${esc(r.language || '—')}</span>
              <button type="button" id="ai-ocr-copy-btn" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-sage hover:text-sage"><i data-lucide="copy" class="w-3.5 h-3.5"></i>Скопіювати результат</button>
            </div>
            ${r.transcription ? `<div><p class="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Розшифровка оригіналу</p><div class="rounded-xl bg-white border border-borderwarm p-3 text-xs font-mono text-ink whitespace-pre-wrap leading-relaxed">${esc(r.transcription)}</div></div>` : ''}
            ${r.translation ? `<div><p class="text-[11px] font-bold uppercase tracking-wide text-muted mb-1">Переклад українською</p><div class="rounded-xl bg-white border border-borderwarm p-3 text-sm text-ink whitespace-pre-wrap leading-relaxed">${esc(r.translation)}</div></div>` : ''}
            ${(r.extracted_fields || []).length ? `
              <div>
                <p class="text-[11px] font-bold uppercase tracking-wide text-muted mb-1.5">Виділені дані</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  ${r.extracted_fields.map(f => `<div class="rounded-lg bg-white border border-borderwarm px-3 py-1.5 text-xs"><span class="text-muted">${esc(f.label)}:</span> <strong class="text-ink">${esc(f.value)}</strong></div>`).join('')}
                </div>
              </div>
            ` : ''}
            ${(r.uncertain_words || []).length ? `<p class="text-xs text-ochre"><strong>Потребує перевірки оком:</strong> ${esc(r.uncertain_words.join(', '))}</p>` : ''}
            ${r.notes ? `<p class="text-xs text-muted">${esc(r.notes)}</p>` : ''}
          </div>
        `;
        document.getElementById('ai-ocr-copy-btn')?.addEventListener('click', () => copyText(fullCopyText, 'Розшифровку скопійовано'));
        lucide.createIcons();
      }
    }

    function closeAiOcrModal() {
      const m = document.getElementById('ai-ocr-modal');
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    }

    function renderAiOcrCropCanvas(fileId, box2d, showFullPage = false, targetElId = 'ai-ocr-crop-box') {
      const boxEl = document.getElementById(targetElId);
      if (!boxEl || !fileId) return;
      boxEl.classList.remove('hidden');
      boxEl.innerHTML = '<p class="text-xs text-muted">Завантажую та вирізаю знайдений фрагмент скану...</p>';
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const iw = img.naturalWidth, ih = img.naturalHeight;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        let label = '';
        if (box2d && box2d.length === 4 && !showFullPage) {
          const [ymin, xmin, ymax, xmax] = box2d;
          const padY = Math.round(ih * 0.025);
          const padX = Math.round(iw * 0.02);
          const sy = Math.max(0, Math.round((ymin / 1000) * ih) - padY);
          const sx = Math.max(0, Math.round((xmin / 1000) * iw) - padX);
          const ey = Math.min(ih, Math.round((ymax / 1000) * ih) + padY);
          const ex = Math.min(iw, Math.round((xmax / 1000) * iw) + padX);
          const cw = Math.max(40, ex - sx);
          const ch = Math.max(30, ey - sy);
          canvas.width = cw; canvas.height = ch;
          ctx.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
          label = 'Автоматично вирізаний рядок запису зі скану';
        } else {
          const maxW = 1200;
          const scale = iw > maxW ? (maxW / iw) : 1;
          canvas.width = Math.round(iw * scale);
          canvas.height = Math.round(ih * scale);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          if (box2d && box2d.length === 4) {
            const [ymin, xmin, ymax, xmax] = box2d;
            ctx.strokeStyle = '#8A2B36';
            ctx.lineWidth = Math.max(3, Math.round(canvas.width / 260));
            ctx.strokeRect(
              (xmin / 1000) * canvas.width,
              (ymin / 1000) * canvas.height,
              ((xmax - xmin) / 1000) * canvas.width,
              ((ymax - ymin) / 1000) * canvas.height
            );
          }
          label = box2d ? 'Повна сторінка скану (знайдений запис обведено рамкою)' : 'Повна сторінка скану';
        }
        const dataUrl = canvas.toDataURL('image/png');
        boxEl.innerHTML = `
          <div class="rounded-xl bg-white border border-borderwarm p-2.5 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span class="font-semibold text-sage">${esc(label)}</span>
              <div class="flex flex-wrap items-center gap-2">
                ${box2d ? `<button type="button" id="ai-ocr-toggle-full" class="underline text-burgundy font-semibold">${showFullPage ? 'Показати вирізку' : 'Показати всю сторінку'}</button>` : ''}
                <a href="${dataUrl}" download="kamianka_scan_crop.png" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-parchment border border-borderwarm text-ink font-semibold hover:border-burgundy"><i data-lucide="download" class="w-3 h-3"></i>Зберегти PNG</a>
              </div>
            </div>
            <img src="${dataUrl}" alt="${esc(label)}" class="w-full max-h-80 object-contain rounded-lg border border-borderwarm/70 bg-parchment/30" />
          </div>
        `;
        boxEl.querySelector('#ai-ocr-toggle-full')?.addEventListener('click', () => renderAiOcrCropCanvas(fileId, box2d, !showFullPage, targetElId));
        lucide.createIcons();
      };
      img.onerror = () => {
        boxEl.innerHTML = '<p class="text-xs text-muted">Розшифровку виконано, але попередній перегляд вирізки не завантажився. Відкрийте оригінал скану за посиланням у картці.</p>';
      };
      img.src = `/api/ai/scan-image?id=${encodeURIComponent(fileId)}`;
    }

    async function runAutoEventScanOcr(force = false) {
      const o = state.ai.ocr;
      const evCtx = o.eventCtx;
      if (!evCtx) return;
      if (!state.auth.user) {
        o.error = 'Увійдіть через Google, щоб автоматично розшифрувати скан.';
        renderAiOcrStatusAndResult();
        return;
      }
      o.loading = true; o.error = ''; o.result = null;
      const autoBtn = document.getElementById('ai-ocr-auto-run-btn');
      const regenBtn = document.getElementById('ai-ocr-auto-regen-btn');
      if (autoBtn) autoBtn.disabled = true;
      renderAiOcrStatusAndResult();
      const stEl = document.getElementById('ai-ocr-status');
      if (stEl) stEl.innerHTML = '<div class="text-xs text-ochre bg-ochreLight/60 border border-ochre/30 rounded-xl px-3.5 py-2.5">Завантажую скан із Google Диску, шукаю потрібний запис на сторінці та розшифровую... Зазвичай це займає 5–10 секунд.</div>';
      try {
        const res = await apiPost('ai/ocr-event', { type: evCtx.type, id: evCtx.id, force, lang: state.lang || 'ua' });
        o.result = res.data || null;
        if (res.quota) state.ai.status = res.quota;
        if (regenBtn) regenBtn.classList.remove('hidden');
        if (res.fileId && res.data) {
          renderAiOcrCropCanvas(res.fileId, res.data.box_2d || null, false);
        }
        if (res.cached) showToast('Завантажено з кешу бази (0 запитів витрачено)');
      } catch (err) {
        o.error = err.message || 'Не вдалося автоматично розшифрувати скан.';
      } finally {
        o.loading = false;
        if (autoBtn) autoBtn.disabled = false;
        renderAiOcrStatusAndResult();
      }
    }

    function openAiOcrModal(prefillHint = '', eventCtx = null) {
      const m = document.getElementById('ai-ocr-modal');
      if (!m) return;
      if (!_aiOcrBound) {
        _aiOcrBound = true;
        document.getElementById('ai-ocr-close-btn')?.addEventListener('click', closeAiOcrModal);
        document.getElementById('ai-ocr-done-btn')?.addEventListener('click', closeAiOcrModal);
        const dz = document.getElementById('ai-ocr-dropzone');
        const fi = document.getElementById('ai-ocr-file');
        dz?.addEventListener('click', () => fi?.click());
        fi?.addEventListener('change', e => { if (e.target.files?.[0]) setAiOcrImageFile(e.target.files[0]); });
        dz?.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('border-burgundy'); });
        dz?.addEventListener('dragleave', () => dz.classList.remove('border-burgundy'));
        dz?.addEventListener('drop', e => {
          e.preventDefault(); dz.classList.remove('border-burgundy');
          if (e.dataTransfer?.files?.[0]) setAiOcrImageFile(e.dataTransfer.files[0]);
        });
        window.addEventListener('paste', e => {
          const modal = document.getElementById('ai-ocr-modal');
          if (!modal || modal.classList.contains('hidden')) return;
          const items = e.clipboardData?.items || [];
          for (const it of items) {
            if (it.type && it.type.startsWith('image/')) {
              const f = it.getAsFile();
              if (f) { setAiOcrImageFile(f); break; }
            }
          }
        });
        document.getElementById('ai-ocr-run-btn')?.addEventListener('click', async () => {
          const o = state.ai.ocr;
          if (!state.auth.user) {
            o.error = (state.lang === 'en' ? 'Sign in with Google to transcribe scans with AI.' : (state.lang === 'pl' ? 'Zaloguj się przez Google, aby odczytywać skany przez AI.' : 'Увійдіть через Google, щоб розшифровувати скани через ШІ.'));
            renderAiOcrStatusAndResult();
            return;
          }
          if (!o.base64) {
            o.error = (state.lang === 'en' ? 'Please add an image of the register snippet first (file or Ctrl+V).' : (state.lang === 'pl' ? 'Najpierw dodaj obraz fragmentu metryki (plik lub Ctrl+V).' : 'Спочатку додайте зображення фрагмента метрики (файл або Ctrl+V).'));
            renderAiOcrStatusAndResult();
            return;
          }
          o.loading = true; o.error = ''; o.result = null;
          o.hint = (document.getElementById('ai-ocr-hint')?.value || '').trim();
          renderAiOcrStatusAndResult();
          try {
            const res = await apiPost('ai/ocr-scan', { imageBase64: o.base64, mimeType: o.mimeType, hint: o.hint, lang: state.lang || 'ua' });
            o.result = res.data || null;
            if (res.quota) state.ai.status = res.quota;
          } catch (err) {
            o.error = err.message || (state.lang === 'en' ? 'Failed to transcribe the image.' : (state.lang === 'pl' ? 'Nie udało się odczytać obrazu.' : 'Не вдалося розшифрувати зображення.'));
          } finally {
            o.loading = false;
            renderAiOcrStatusAndResult();
          }
        });
      }
      state.ai.ocr.eventCtx = eventCtx || null;
      state.ai.ocr.error = '';
      state.ai.ocr.result = null;
      const autoWrap = document.getElementById('ai-ocr-auto-wrap');
      const manDiv = document.getElementById('ai-ocr-manual-divider');
      const cropBox = document.getElementById('ai-ocr-crop-box');
      const regenBtn = document.getElementById('ai-ocr-auto-regen-btn');
      if (cropBox) { cropBox.innerHTML = ''; cropBox.classList.add('hidden'); }
      if (regenBtn) regenBtn.classList.add('hidden');
      if (eventCtx) {
        autoWrap?.classList.remove('hidden');
        manDiv?.classList.remove('hidden');
      } else {
        autoWrap?.classList.add('hidden');
        manDiv?.classList.add('hidden');
      }
      const autoBtn = document.getElementById('ai-ocr-auto-run-btn');
      if (autoBtn && !autoBtn.dataset.bound) {
        autoBtn.dataset.bound = '1';
        autoBtn.addEventListener('click', () => runAutoEventScanOcr(false));
      }
      if (regenBtn && !regenBtn.dataset.bound) {
        regenBtn.dataset.bound = '1';
        regenBtn.addEventListener('click', () => runAutoEventScanOcr(true));
      }
      const hintInp = document.getElementById('ai-ocr-hint');
      if (hintInp && prefillHint) hintInp.value = prefillHint;
      m.classList.remove('hidden'); m.classList.add('flex');
      refreshAiStatus().then(renderAiOcrStatusAndResult);
      renderAiOcrStatusAndResult();
      lucide.createIcons();
    }
