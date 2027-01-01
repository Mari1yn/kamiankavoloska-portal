// Extracted from index.html (Wave 4 modularization, v25.81.0)
// Full admin dashboard: analytics, users, audit log, error logs, persons, dedup, registry, relations, memories, FB topics.

    function renderAdminAnalyticsHtml() {
      const an = state.admin.analytics;
      const d = an.data;
      if (an.loading && !d) {
        return `<div class="bg-white rounded-2xl border border-borderwarm p-10 text-center text-sm text-muted">Завантаження статистики порталу та Cloudflare Web Analytics...</div>`;
      }
      if (an.error && !d) {
        return `<div class="bg-white rounded-2xl border border-burgundy/30 p-6 text-center text-sm text-burgundy">${esc(an.error)}</div>`;
      }
      if (!d) {
        return `<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">Натисніть «Оновити», щоб завантажити статистику.</div>`;
      }

      const PAGE_LABELS = {
        home: 'Головна', search: 'Розумний пошук', family: 'Пошук сім’ї', person: 'Картка особи',
        event: 'Картка події', library: 'Бібліотека', births: 'Реєстр народжень', marriages: 'Реєстр шлюбів',
        deaths: 'Реєстр смертей', permits: 'Дозволи на шлюб', permit: 'Картка дозволу', graves: 'Цвинтарі', villages: 'Села та статистика',
        house: 'Історія будинку', surname: 'Досьє роду', people: 'Реєстр осіб', cabinet: 'Кабінет дослідника', about: 'Про проєкт', admin: 'Панель адміністратора'
      };
      const sum = d.summary || {};
      const cf = d.cloudflare || {};
      const showSetup = an.showCfSetup || !cf.configured;
      const totalDev = (d.devices || []).reduce((acc, x) => acc + (x.sessions || 0), 0) || 1;
      const onlineList = d.onlineList || [];
      const relTime = (ts) => {
        if (!ts) return 'щойно';
        const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(ts.replace(' ', 'T') + 'Z')) / 1000));
        if (isNaN(diffSec) || diffSec < 45) return 'щойно';
        const mins = Math.floor(diffSec / 60);
        return mins <= 1 ? '1 хв тому' : `${mins} хв тому`;
      };

      return `
        <div class="space-y-5">
          <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <button type="button" id="toggle-online-list-btn" class="text-left bg-white rounded-2xl border p-4 shadow-sm transition-colors ${an.showOnlineList ? 'border-sage ring-2 ring-sage/20 bg-sageLight/25' : 'border-sage/40 hover:border-sage'}">
              <div class="flex items-center justify-between gap-2 text-xs font-semibold text-sage">
                <span class="inline-flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full bg-sage animate-pulse"></span>Зараз на сайті</span>
                <span class="text-[10.5px] font-medium">${an.showOnlineList ? 'Сховати ▲' : 'Хто тут? ▼'}</span>
              </div>
              <p class="font-serif text-3xl font-bold text-ink mt-1.5">${fmtNum(d.onlineNow || 0)}</p>
              <p class="text-[11px] text-muted mt-0.5">активні за 5 хв · натисніть</p>
            </button>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-xs font-semibold text-muted">Сьогодні</p>
              <p class="font-serif text-3xl font-bold text-burgundy mt-1.5">${fmtNum(sum.today?.views || 0)}</p>
              <p class="text-[11px] text-muted mt-0.5">переглядів · ${fmtNum(sum.today?.sessions || 0)} сесій</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-xs font-semibold text-muted">За 7 днів</p>
              <p class="font-serif text-3xl font-bold text-ink mt-1.5">${fmtNum(sum.d7?.views || 0)}</p>
              <p class="text-[11px] text-muted mt-0.5">переглядів · ${fmtNum(sum.d7?.sessions || 0)} сесій</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-xs font-semibold text-muted">За 30 днів</p>
              <p class="font-serif text-3xl font-bold text-ink mt-1.5">${fmtNum(sum.d30?.views || 0)}</p>
              <p class="text-[11px] text-muted mt-0.5">переглядів · ${fmtNum(sum.d30?.sessions || 0)} сесій</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm col-span-2 lg:col-span-1">
              <p class="text-xs font-semibold text-muted">Кабінет дослідника</p>
              <p class="font-serif text-3xl font-bold text-ochre mt-1.5">${fmtNum(d.cabinet?.users || 0)}</p>
              <p class="text-[11px] text-muted mt-0.5">користувачів · ${fmtNum(d.cabinet?.bookmarks || 0)} обраних · ${fmtNum(d.cabinet?.notes || 0)} нотаток</p>
            </div>
          </div>

          ${an.showOnlineList ? `
            <div class="bg-white rounded-2xl border border-sage/45 p-5 shadow-sm space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                    <span class="w-2.5 h-2.5 rounded-full bg-sage animate-pulse"></span>
                    Хто зараз на сайті (${fmtNum(onlineList.length)})
                  </h2>
                  <p class="text-xs text-muted">Авторизовані через Google відображаються з іменем та поштою, інші — як гостьові сесії.</p>
                </div>
                <button type="button" id="refresh-online-list-btn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment/70 text-xs font-semibold text-ink hover:border-sage hover:text-sage">
                  <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Оновити список
                </button>
              </div>
              ${onlineList.length ? `
                <div class="divide-y divide-borderwarm/60">
                  ${onlineList.map(u => `
                    <div class="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div class="flex items-center gap-3 min-w-0">
                        ${u.isAuth && u.userPicture
                          ? `<img src="${esc(u.userPicture)}" alt="" class="w-9 h-9 rounded-full object-cover border border-borderwarm shrink-0" referrerpolicy="no-referrer" />`
                          : `<div class="w-9 h-9 rounded-full ${u.isAuth ? 'bg-sageLight text-sage' : 'bg-ivory text-muted'} border border-borderwarm flex items-center justify-center text-xs font-bold shrink-0">${u.isAuth ? esc((u.userName || 'К')[0].toUpperCase()) : 'Г'}</div>`
                        }
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-sm font-semibold text-ink truncate">${u.isAuth ? esc(u.userName || 'Користувач Google') : `Гість #${esc(u.shortId || '—')}`}</span>
                            ${u.isAuth
                              ? `<span class="px-1.5 py-0.5 rounded-md bg-sageLight text-sage text-[11px] font-semibold">Google</span>`
                              : `<span class="px-1.5 py-0.5 rounded-md bg-ivory text-muted text-[11px] font-semibold">Гість</span>`
                            }
                            ${u.isAuth && u.userEmail ? `<span class="text-xs text-muted truncate">${esc(u.userEmail)}</span>` : ''}
                          </div>
                          <p class="text-xs text-muted mt-0.5 truncate">
                            Зараз дивиться: <strong class="text-ink">${esc(PAGE_LABELS[u.page] || u.page || 'Головна')}</strong>${u.label ? ` · <span class="text-burgundy">${esc(u.label)}</span>` : ''}
                          </p>
                        </div>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-muted shrink-0">
                        ${u.country ? `<span class="px-2 py-0.5 rounded-lg bg-parchment border border-borderwarm/70 font-mono font-semibold text-ink">${esc(u.country)}</span>` : ''}
                        <span class="px-2 py-0.5 rounded-lg bg-parchment border border-borderwarm/70">${u.device === 'mobile' ? '📱 Смартфон' : '💻 Комп’ютер'}</span>
                        <span class="px-2 py-0.5 rounded-lg bg-parchment border border-borderwarm/70">${esc(u.referrer || 'Прямі переходи')}</span>
                        <span class="px-2 py-0.5 rounded-lg bg-ivory text-ink font-medium">${fmtNum(u.views || 1)} перегл.</span>
                        <span class="text-sage font-semibold ml-1">${relTime(u.lastSeen)}</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : '<p class="text-xs text-muted py-3">Зараз активних відвідувачів за останні 5 хвилин немає.</p>'}
            </div>
          ` : ''}

          <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="font-serif text-lg font-bold text-ink">Відвідуваність порталу по днях</h2>
                <p class="text-xs text-muted">Власна статистика D1 (фіксує кожен перехід, навіть із блокувальником реклами)</p>
              </div>
              <div class="flex items-center gap-1.5">
                ${[7, 14, 30].map(n => `<button type="button" data-an-days="${n}" class="an-days-btn px-2.5 py-1 rounded-lg text-xs font-semibold border border-borderwarm ${an.days === n ? 'pill-active' : 'bg-parchment text-ink hover:border-burgundy'}">${n} днів</button>`).join('')}
              </div>
            </div>
            <div class="h-64"><canvas id="admin-analytics-chart"></canvas></div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-3">
              <h3 class="font-serif text-base font-bold text-ink flex items-center gap-2"><i data-lucide="search" class="w-4 h-4 text-burgundy"></i>Що найчастіше шукають (30 днів)</h3>
              ${(d.topSearches || []).length ? `<div class="space-y-1.5">${d.topSearches.map((s, idx) => `
                <div class="flex items-center justify-between text-xs py-1.5 border-b border-borderwarm/50 last:border-0">
                  <span class="font-medium text-ink"><span class="text-muted font-mono mr-2">${idx + 1}.</span>${esc(s.query)}</span>
                  <span class="px-2 py-0.5 rounded-full bg-burgundyLight text-burgundy font-semibold">${fmtNum(s.count)}</span>
                </div>`).join('')}</div>` : '<p class="text-xs text-muted">Ще немає зафіксованих пошукових запитів.</p>'}
            </div>

            <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-3">
              <h3 class="font-serif text-base font-bold text-ink flex items-center gap-2"><i data-lucide="layout-grid" class="w-4 h-4 text-sage"></i>Популярні розділи (30 днів)</h3>
              ${(d.topPages || []).length ? `<div class="space-y-1.5">${d.topPages.map(p => `
                <div class="flex items-center justify-between text-xs py-1.5 border-b border-borderwarm/50 last:border-0">
                  <span class="font-medium text-ink">${esc(PAGE_LABELS[p.page] || p.page)}</span>
                  <span class="text-muted"><strong class="text-ink">${fmtNum(p.views)}</strong> перегл. · ${fmtNum(p.sessions)} сесій</span>
                </div>`).join('')}</div>` : '<p class="text-xs text-muted">Дані збираються...</p>'}
            </div>

            <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-3">
              <h3 class="font-serif text-base font-bold text-ink flex items-center gap-2"><i data-lucide="user-check" class="w-4 h-4 text-ochre"></i>Найпопулярніші картки предків (30 днів)</h3>
              ${(d.topPersons || []).length ? `<div class="space-y-1.5">${d.topPersons.map(p => `
                <div class="flex items-center justify-between text-xs py-1.5 border-b border-borderwarm/50 last:border-0">
                  <a href="${esc(p.hash || `#/person/${encodeURIComponent(p.id)}`)}" class="font-semibold text-burgundy hover:underline text-left truncate">${esc(p.label)}</a>
                  <span class="px-2 py-0.5 rounded-full bg-ochreLight text-ochre font-semibold">${fmtNum(p.count)}</span>
                </div>`).join('')}</div>` : '<p class="text-xs text-muted">Ще немає відкритих карток.</p>'}
            </div>

            <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-4">
              <div>
                <h3 class="font-serif text-base font-bold text-ink flex items-center gap-2 mb-2"><i data-lucide="share-2" class="w-4 h-4 text-sage"></i>Звідки приходять (30 днів)</h3>
                ${(d.sources || []).length ? `<div class="space-y-1.5">${d.sources.map(s => `
                  <div class="flex items-center justify-between text-xs py-1.5 border-b border-borderwarm/50 last:border-0">
                    <span class="font-medium text-ink">${esc(s.source)}</span>
                    <span class="text-muted"><strong class="text-ink">${fmtNum(s.sessions)}</strong> сесій (${fmtNum(s.views)} перегл.)</span>
                  </div>`).join('')}</div>` : '<p class="text-xs text-muted">Дані збираються...</p>'}
              </div>
              <div class="pt-2 border-t border-borderwarm/70">
                <p class="text-xs font-bold uppercase text-muted mb-2">Пристрої (30 днів)</p>
                <div class="flex flex-wrap gap-2">
                  ${(d.devices || []).map(dv => {
                    const pct = Math.round((dv.sessions / totalDev) * 100);
                    return `<span class="px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-ink">${dv.device === 'mobile' ? '📱 Смартфони' : '💻 Комп’ютери'}: ${fmtNum(dv.sessions)} (${pct}%)</span>`;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>

                    ${(() => {
            const aiS = d.aiStats;
            if (!aiS) return '';
            const kindLab = { search: 'ШІ-пошук', bio: 'Біографії', relatives: 'ШІ-детектив', explain_event: 'Пояснення термінів', ocr_scan: 'Розшифровка сканів' };
            const pct = aiS.globalDailyLimit ? Math.min(100, Math.round((aiS.todayTotal / aiS.globalDailyLimit) * 100)) : 0;
            return `
            <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <h2 class="font-serif text-lg font-bold text-ink flex items-center gap-2"><i data-lucide="sparkles" class="w-4 h-4 text-ochre"></i>ШІ-помічник (Gemini API) — лічильник та ліміти</h2>
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${aiS.configured ? 'bg-sageLight text-sage' : 'bg-burgundyLight text-burgundy'}">${aiS.configured ? `Підключено (${esc(aiS.model)})` : 'Ключ GEMINI_API_KEY не задано'}</span>
                  </div>
                  <p class="text-xs text-muted mt-0.5">Повторні перегляди з кешу D1 не витрачають квоту Google AI Studio.</p>
                </div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Запитів сьогодні</p>
                  <p class="font-serif text-2xl font-bold text-burgundy mt-0.5">${fmtNum(aiS.todayTotal)} <span class="text-xs font-sans font-normal text-muted">/ ${fmtNum(aiS.globalDailyLimit)}</span></p>
                  <div class="mt-1.5 h-1.5 rounded-full bg-ivory overflow-hidden"><div class="h-full bg-burgundy rounded-full" style="width:${pct}%"></div></div>
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">За останні 7 днів</p>
                  <p class="font-serif text-2xl font-bold text-ink mt-0.5">${fmtNum(aiS.weekTotal)}</p>
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Усього живих запитів</p>
                  <p class="font-serif text-2xl font-bold text-ink mt-0.5">${fmtNum(aiS.allTimeTotal)}</p>
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Збережено в кеші D1</p>
                  <p class="font-serif text-2xl font-bold text-sage mt-0.5">${fmtNum(aiS.cacheCount)}</p>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="p-3.5 rounded-xl bg-parchment/40 border border-borderwarm/80">
                  <p class="text-xs font-bold uppercase text-muted mb-2">Сьогодні за інструментами</p>
                  ${aiS.byKindToday.length
                    ? aiS.byKindToday.map(k => `<div class="flex justify-between text-xs py-1 border-b border-borderwarm/40"><span>${esc(kindLab[k.kind] || k.kind)}</span><strong class="font-mono">${fmtNum(k.count)}</strong></div>`).join('')
                    : '<p class="text-xs text-muted">Сьогодні ШІ-запитів ще не було.</p>'}
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/40 border border-borderwarm/80">
                  <p class="text-xs font-bold uppercase text-muted mb-2">Активні користувачі сьогодні</p>
                  ${aiS.topUsersToday.length
                    ? aiS.topUsersToday.map(u => `<div class="flex justify-between gap-2 text-xs py-1 border-b border-borderwarm/40"><span class="truncate">${esc(u.name)}${u.email && u.email !== u.name ? ` <span class="text-muted">(${esc(u.email)})</span>` : ''}</span><strong class="font-mono shrink-0">${fmtNum(u.count)} / ${fmtNum(aiS.userDailyLimit)}</strong></div>`).join('')
                    : '<p class="text-xs text-muted">Поки що ніхто не запускав ШІ сьогодні.</p>'}
                </div>
              </div>

              <form id="admin-ai-limits-form" class="p-4 rounded-xl bg-ivory/60 border border-borderwarm flex flex-wrap items-end gap-3">
                <div>
                  <label class="block text-[11px] font-semibold text-muted mb-1">Ліміт на 1 користувача / день</label>
                  <input id="admin-ai-user-limit" type="number" min="1" max="500" value="${aiS.userDailyLimit}" class="w-36 px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-sm font-semibold focus:outline-none focus:border-burgundy" />
                </div>
                <div>
                  <label class="block text-[11px] font-semibold text-muted mb-1">Загальний ліміт порталу / день</label>
                  <input id="admin-ai-global-limit" type="number" min="10" max="5000" value="${aiS.globalDailyLimit}" class="w-40 px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-sm font-semibold focus:outline-none focus:border-burgundy" />
                </div>
                <button type="submit" class="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors">Зберегти ліміти</button>
                <span class="text-[11px] text-muted">Діє одразу без перезапуску сайту</span>
              </form>
            </div>
            `;
          })()}

<div class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-ochreLight text-ochre">CLOUDFLARE</span>
                  <h2 class="font-serif text-lg font-bold text-ink">Cloudflare Web Analytics</h2>
                  ${cf.configured && !cf.error ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sageLight text-sage">Підключено</span>' : ''}
                </div>
                <p class="text-xs text-muted mt-0.5">Незалежна мережева статистика Cloudflare (візити, країни, шляхи, реферери) прямо в адмінці.</p>
              </div>
              <button type="button" id="toggle-cf-setup-btn" class="px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment text-xs font-semibold hover:border-burgundy">
                ${showSetup ? 'Сховати налаштування' : 'Налаштувати підключення'}
              </button>
            </div>

            ${cf.error ? `<div class="p-3 rounded-xl bg-burgundyLight text-burgundy text-xs">${esc(cf.error)}</div>` : ''}

            ${cf.configured && !cf.error && cf.totals ? `
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Візити Cloudflare (${an.days} дн.)</p>
                  <p class="font-serif text-2xl font-bold text-ink mt-0.5">${fmtNum(cf.totals.visits || 0)}</p>
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Перегляди сторінок</p>
                  <p class="font-serif text-2xl font-bold text-burgundy mt-0.5">${fmtNum(cf.totals.pageviews || 0)}</p>
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Країна №1</p>
                  <p class="font-serif text-xl font-bold text-ink mt-1 truncate">${esc(cf.countries?.[0]?.country || '—')}</p>
                </div>
                <div class="p-3.5 rounded-xl bg-parchment/70 border border-borderwarm">
                  <p class="text-[11px] text-muted">Скрипт Beacon</p>
                  <p class="text-xs font-semibold mt-1.5 ${cf.hasBeaconToken ? 'text-sage' : 'text-ochre'}">${cf.hasBeaconToken ? '✓ Автоматично активний' : 'Увімкніть у Cloudflare або вставте токен'}</p>
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                <div>
                  <p class="text-xs font-bold uppercase text-muted mb-2">Топ країн</p>
                  ${(cf.countries || []).slice(0, 6).map(c => `<div class="flex justify-between text-xs py-1 border-b border-borderwarm/40"><span>${esc(c.country)}</span><strong>${fmtNum(c.count)}</strong></div>`).join('') || '<p class="text-xs text-muted">Ще немає даних</p>'}
                </div>
                <div>
                  <p class="text-xs font-bold uppercase text-muted mb-2">Топ переходів</p>
                  ${(cf.topReferrers || []).slice(0, 6).map(r => `<div class="flex justify-between text-xs py-1 border-b border-borderwarm/40"><span class="truncate pr-2">${esc(r.host || 'Прямі')}</span><strong>${fmtNum(r.count)}</strong></div>`).join('') || '<p class="text-xs text-muted">Ще немає даних</p>'}
                </div>
                <div>
                  <p class="text-xs font-bold uppercase text-muted mb-2">Пристрої (Cloudflare)</p>
                  ${(cf.devices || []).map(dv => `<div class="flex justify-between text-xs py-1 border-b border-borderwarm/40"><span>${esc(dv.device)}</span><strong>${fmtNum(dv.count)}</strong></div>`).join('') || '<p class="text-xs text-muted">Ще немає даних</p>'}
                </div>
              </div>
            ` : ''}

            ${showSetup ? `
              <form id="cf-analytics-form" class="p-4 rounded-xl bg-parchment/60 border border-borderwarm space-y-3">
                <p class="text-xs text-ink leading-relaxed">
                  <strong>Як підключити за 1 хвилину:</strong><br>
                  1. У Cloudflare Dashboard відкрий <strong>Analytics &amp; Logs → Web Analytics</strong> (або <strong>Workers &amp; Pages → Metrics → Web Analytics</strong>) і скопіюй <strong>Beacon Token</strong> та <strong>Site Tag</strong>.<br>
                  2. <strong>Account ID</strong> скопіюй із правої панелі Cloudflare (або з URL після <code>dash.cloudflare.com/</code>).<br>
                  3. Створи <strong>API Token</strong> у <em>My Profile → API Tokens → Create Token</em> із правом <strong>Account Analytics: Read</strong> і встав нижче.
                </p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-[11px] font-semibold text-muted mb-1">Beacon Token (для автопідключення скрипту)</label>
                    <input id="cf-beacon-input" type="text" value="${esc(cf.beaconToken || '')}" placeholder="напр. 3a8f...92c1" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-mono" />
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-muted mb-1">Site Tag (необов'язково, якщо 1 сайт)</label>
                    <input id="cf-sitetag-input" type="text" value="${esc(cf.siteTag || '')}" placeholder="напр. 9c1b...44a0" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-mono" />
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-muted mb-1">Cloudflare Account ID</label>
                    <input id="cf-account-input" type="text" value="${esc(cf.accountId || '')}" placeholder="32 символи з URL Cloudflare" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-mono" />
                  </div>
                  <div>
                    <label class="block text-[11px] font-semibold text-muted mb-1">Cloudflare API Token (Analytics:Read) ${cf.apiTokenPreview ? `<span class="text-sage">(${esc(cf.apiTokenPreview)})</span>` : ''}</label>
                    <input id="cf-apitoken-input" type="password" value="" placeholder="${cf.hasApiToken ? 'Залиш порожнім, щоб зберегти поточний' : 'Встав API токен'}" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-mono" />
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button type="submit" class="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">${an.cfSaving ? 'Збереження...' : 'Зберегти й підключити Cloudflare'}</button>
                  ${cf.hasApiToken ? `<button type="button" id="cf-clear-token-btn" class="px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-muted hover:text-burgundy">Скинути токен</button>` : ''}
                </div>
              </form>
            ` : ''}
          </div>
        </div>
      `;
    }

    function initAdminAnalyticsChart() {
      const el = document.getElementById('admin-analytics-chart');
      if (!el || typeof Chart === 'undefined') return;
      const daily = state.admin.analytics?.data?.daily || [];
      destroyChart();
      state.chart = new Chart(el, {
        type: 'bar',
        data: {
          labels: daily.map(d => d.day.slice(5)),
          datasets: [
            { label: 'Перегляди сторінок', data: daily.map(d => d.views), backgroundColor: 'rgba(139, 58, 58, 0.78)', borderRadius: 4 },
            { label: 'Унікальні сесії', data: daily.map(d => d.sessions), backgroundColor: 'rgba(46, 107, 82, 0.78)', borderRadius: 4 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } }, x: { ticks: { font: { size: 10 } } } }
        }
      });
    }

    async function loadAdminAnalytics() {
      const a = state.admin;
      if (!a.key && !isFullAdmin()) return;
      a.analytics.loading = true;
      a.analytics.error = '';
      if (state.route === 'admin' && a.tab === 'analytics') {
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
      }
      try {
        const res = await apiGetAdmin(`admin/analytics?days=${a.analytics.days || 30}`, a.key);
        a.analytics.data = res;
      } catch (err) {
        a.analytics.error = err.message || 'Не вдалося завантажити аналітику';
      } finally {
        a.analytics.loading = false;
        if (state.route === 'admin') {
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
          if (a.tab === 'analytics') initAdminAnalyticsChart();
        }
      }
    }

    function renderAdminUsersHtml() {
      const a = state.admin;
      const owner = isOwnerRole();
      const c = a.userCounts || { all: 0, owner: 0, admin: 0, moderator: 0, user: 0, blocked: 0, vip: 0 };
      const roleLabels = { owner: 'Власник', admin: 'Адміністратор', moderator: 'Модератор', user: 'Користувач' };
      const roleBadges = {
        owner: 'bg-burgundy text-white',
        admin: 'bg-ochreLight text-ochre border border-ochre/30',
        moderator: 'bg-sageLight text-sage border border-sage/30',
        user: 'bg-parchment text-muted border border-borderwarm'
      };
      const invs = a.invites || [];
      const users = a.users || [];

      return `
        <div class="space-y-5">
          <details class="bg-white rounded-2xl border border-borderwarm shadow-sm overflow-hidden">
            <summary class="px-5 py-3.5 cursor-pointer flex flex-wrap items-center justify-between gap-2 bg-parchment/50 hover:bg-parchment transition-colors select-none">
              <span class="inline-flex items-center gap-2 font-serif text-base font-bold text-ink">
                <i data-lucide="megaphone" class="w-4 h-4 text-burgundy"></i>Розсилка новин підписникам порталу
              </span>
              <span class="text-xs font-medium ${state.auth.user?.email_service_configured ? 'text-sage' : 'text-muted'}">
                ${state.auth.user?.email_service_configured ? 'Центр сповіщень + Email (Resend)' : 'Центр сповіщень (додайте RESEND_API_KEY для email)'}
              </span>
            </summary>
            <form id="admin-broadcast-form" class="p-5 border-t border-borderwarm space-y-3">
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div class="md:col-span-2">
                  <label class="block text-[11px] font-semibold text-muted mb-1">Заголовок новини</label>
                  <input id="bc-title" type="text" required maxlength="180" placeholder="Наприклад: Додано нові метрики за 1890–1910 роки" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-xs bg-parchment/30 focus:outline-none focus:border-burgundy focus:bg-white" />
                </div>
                <div>
                  <label class="block text-[11px] font-semibold text-muted mb-1">Посилання (хеш або URL)</label>
                  <input id="bc-link" type="text" maxlength="240" value="#/library" placeholder="#/library" class="w-full px-3 py-2 rounded-xl border border-borderwarm text-xs bg-parchment/30 focus:outline-none focus:border-burgundy focus:bg-white" />
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-muted mb-1">Текст оголошення</label>
                <textarea id="bc-body" rows="3" required maxlength="1500" placeholder="Коротко розкажіть підписникам, що нового з’явилося на порталі..." class="w-full px-3 py-2 rounded-xl border border-borderwarm text-xs bg-parchment/30 focus:outline-none focus:border-burgundy focus:bg-white"></textarea>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[11px] text-muted">Отримають усі користувачі, у яких увімкнено «Новини сайту».</span>
                <button type="submit" id="bc-send-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundyHover transition-colors"><i data-lucide="send" class="w-3.5 h-3.5"></i>Надіслати підписникам</button>
              </div>
            </form>
          </details>

          <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-muted">Усього</p>
              <p class="text-2xl font-serif font-bold text-ink mt-1">${c.all}</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-ochre">Адміністратори</p>
              <p class="text-2xl font-serif font-bold text-ochre mt-1">${c.admin}</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-sage">Модератори</p>
              <p class="text-2xl font-serif font-bold text-sage mt-1">${c.moderator}</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-burgundy">VIP ШІ</p>
              <p class="text-2xl font-serif font-bold text-burgundy mt-1">${c.vip}</p>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm">
              <p class="text-[11px] uppercase tracking-wider font-semibold text-muted">Заблоковані</p>
              <p class="text-2xl font-serif font-bold text-ink/70 mt-1">${c.blocked}</p>
            </div>
          </div>

          <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-3">
            <div>
              <h2 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                <i data-lucide="user-plus" class="w-4 h-4 text-burgundy"></i>
                Призначити роль за email
              </h2>
              <p class="text-xs text-muted mt-0.5">Якщо користувач уже зареєстрований — роль оновиться миттєво. Якщо ще ні — активується автоматично при першому вході через Google.</p>
            </div>
            <form id="admin-user-invite-form" class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input id="admin-invite-email" type="email" required placeholder="email@gmail.com" class="sm:col-span-4 px-3.5 py-2 rounded-xl border border-borderwarm bg-parchment/40 text-xs focus:outline-none focus:border-burgundy focus:bg-white" />
              <select id="admin-invite-role" class="sm:col-span-3 px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink focus:outline-none focus:border-burgundy">
                <option value="moderator">Модератор</option>
                ${owner ? '<option value="admin">Адміністратор</option>' : ''}
              </select>
              <input id="admin-invite-note" type="text" placeholder="Примітка (напр. індексація Бишкова)" class="sm:col-span-3 px-3.5 py-2 rounded-xl border border-borderwarm bg-parchment/40 text-xs focus:outline-none focus:border-burgundy focus:bg-white" />
              <button type="submit" class="sm:col-span-2 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">Призначити</button>
            </form>
            ${invs.length ? `
              <div class="pt-2 border-t border-borderwarm/70 space-y-1.5">
                <p class="text-[11px] font-semibold uppercase tracking-wider text-muted">Очікують першого входу (${invs.length}):</p>
                <div class="flex flex-wrap gap-2">
                  ${invs.map(inv => `
                    <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs">
                      <span class="font-semibold text-ink">${esc(inv.email)}</span>
                      <span class="px-1.5 py-0.5 rounded-md text-[11px] font-bold ${inv.role === 'admin' ? 'bg-ochreLight text-ochre' : 'bg-sageLight text-sage'}">${esc(roleLabels[inv.role] || inv.role)}</span>
                      ${inv.admin_note ? `<span class="text-[11px] text-muted">· ${esc(inv.admin_note)}</span>` : ''}
                      ${(owner || inv.role !== 'admin') ? `<button type="button" class="admin-inv-del-btn text-muted hover:text-burgundy ml-1" data-inv-email="${esc(inv.email)}" title="Скасувати"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>` : ''}
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm space-y-4">
            <div class="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div class="flex flex-wrap gap-1.5">
                ${[
                  ['all', `Усі (${c.all})`],
                  ['admin', `Адміни (${c.admin})`],
                  ['moderator', `Модератори (${c.moderator})`],
                  ['vip', `VIP ШІ (${c.vip})`],
                  ['blocked', `Заблоковані (${c.blocked})`]
                ].map(([k, lbl]) => `
                  <button type="button" data-ufilter="${k}" class="admin-ufilter-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-borderwarm ${a.userFilter === k ? 'pill-active' : 'bg-parchment text-ink hover:border-burgundy'}">${lbl}</button>
                `).join('')}
              </div>
              <div class="relative w-full md:w-72">
                <i data-lucide="search" class="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2"></i>
                <input id="admin-user-search" type="text" value="${esc(a.userSearch || '')}" placeholder="Пошук за ім’ям, email або нотаткою..." class="w-full pl-8 pr-3 py-2 rounded-xl border border-borderwarm bg-parchment/40 text-xs focus:outline-none focus:border-burgundy focus:bg-white" />
              </div>
            </div>

            ${a.usersLoading ? `<p class="text-sm text-muted py-6 text-center">Завантаження списку користувачів...</p>` : (
              !users.length ? `<p class="text-sm text-muted py-6 text-center">Користувачів за цим фільтром не знайдено.</p>` : `
              <div class="space-y-3">
                ${users.map(u => {
                  const canEditRole = !u.is_owner && (owner || u.role !== 'admin');
                  const initials = ((u.name || u.email || 'U').trim().slice(0, 2)).toUpperCase();
                  return `
                    <div class="rounded-2xl border ${u.is_blocked ? 'border-burgundy/40 bg-burgundyLight/25' : 'border-borderwarm bg-parchment/35'} p-4 space-y-3">
                      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div class="flex items-center gap-3 min-w-0">
                          ${u.picture
                            ? `<img src="${esc(u.picture)}" alt="" class="w-10 h-10 rounded-full border border-borderwarm object-cover shrink-0" referrerpolicy="no-referrer" />`
                            : `<div class="w-10 h-10 rounded-full bg-burgundyLight text-burgundy font-serif font-bold text-sm flex items-center justify-center shrink-0">${esc(initials)}</div>`}
                          <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="font-semibold text-sm text-ink truncate">${esc(u.name || 'Без імені')}</span>
                              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${roleBadges[u.role] || roleBadges.user}">${esc(roleLabels[u.role] || u.role)}</span>
                              ${u.ai_vip && u.role === 'user' ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-burgundyLight text-burgundy">VIP ШІ</span>` : ''}
                              ${u.is_blocked ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-burgundy text-white">Заблоковано</span>` : ''}
                            </div>
                            <p class="text-xs text-muted truncate">${esc(u.email)}</p>
                            <p class="text-[11px] text-muted mt-0.5">
                              Вхід: ${esc((u.last_login_at || '').slice(0, 16) || '—')} · Реєстрація: ${esc((u.created_at || '').slice(0, 10) || '—')} · Закладок: <strong>${u.bookmarks_count || 0}</strong> · Нотаток: <strong>${u.notes_count || 0}</strong> · Тікетів: <strong>${u.reports_count || 0}</strong> · ШІ сьогодні: <strong>${u.ai_today || 0}</strong>
                            </p>
                          </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-2 shrink-0">
                          ${canEditRole ? `
                            <select class="admin-user-role-sel px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink focus:outline-none focus:border-burgundy" data-uid="${u.id}">
                              <option value="user" ${u.role === 'user' ? 'selected' : ''}>Користувач</option>
                              <option value="moderator" ${u.role === 'moderator' ? 'selected' : ''}>Модератор</option>
                              ${owner ? `<option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Адміністратор</option>` : ''}
                            </select>
                            <button type="button" class="admin-user-vip-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${u.ai_vip ? 'bg-burgundyLight border-burgundy/40 text-burgundy' : 'bg-white border-borderwarm text-muted hover:border-burgundy'}" data-uid="${u.id}" data-vip="${u.ai_vip ? '1' : '0'}" title="Збільшена ШІ-квота (200/день)">
                              <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>VIP ШІ
                            </button>
                            <button type="button" class="admin-user-blk-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${u.is_blocked ? 'bg-sageLight border-sage/40 text-sage' : 'bg-white border-borderwarm text-muted hover:border-burgundy hover:text-burgundy'}" data-uid="${u.id}" data-blk="${u.is_blocked ? '1' : '0'}">
                              <i data-lucide="${u.is_blocked ? 'check-circle-2' : 'ban'}" class="w-3.5 h-3.5"></i>${u.is_blocked ? 'Розблокувати' : 'Блокувати'}
                            </button>
                          ` : `<span class="text-[11px] text-muted italic px-2">${u.is_owner ? 'Захищений власник' : 'Тільки власник може змінювати адміна'}</span>`}
                        </div>
                      </div>

                      ${canEditRole ? `
                        <div class="flex items-center gap-2 pt-2 border-t border-borderwarm/60">
                          <input type="text" class="admin-user-note-inp flex-1 px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-xs focus:outline-none focus:border-burgundy" data-uid="${u.id}" value="${esc(u.admin_note || '')}" placeholder="Внутрішня примітка адміна (бачить лише адміністрація)..." />
                          <button type="button" class="admin-user-note-save px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy shrink-0" data-uid="${u.id}">Зберегти</button>
                        </div>
                      ` : (u.admin_note ? `<p class="text-xs text-muted pt-1 border-t border-borderwarm/60">Примітка: ${esc(u.admin_note)}</p>` : '')}
                    </div>
                  `;
                }).join('')}
              </div>`
            )}
          </div>
        </div>
      `;
    }

    function renderAdminAuditHtml() {
      const a = state.admin;
      const logs = a.auditLog || [];
      const actLabels = {
        person_merge: 'Злиття дублікатів',
        person_unmerge: 'Роз’єднання осіб',
        person_edit_approve: 'Схвалення правки особи',
        person_edit_reject: 'Відхилення правки особи',
        person_event_approve: 'Схвалення події',
        person_event_reject: 'Відхилення події',
        relation_approve: 'Схвалення зв’язку',
        relation_reject: 'Відхилення зв’язку',
        relation_bulk_approve: 'Пакетне схвалення зв’язків',
        memory_moderate: 'Модерація спогаду',
        report_status: 'Тікет про помилку',
        message_status: 'Звернення «Про проєкт»',
        user_update: 'Зміна користувача',
        user_invite: 'Запрошення за email',
        user_invite_delete: 'Скасування запрошення',
        invite_claimed: 'Активація ролі при вході',
        library_create: 'Нова стаття Бібліотеки',
        library_update: 'Редагування Бібліотеки',
        library_delete: 'Видалення з Бібліотеки',
        record_index_fix: 'Виправлення запису метрики',
        person_unlink_child: 'Відв’язка дитини від особи',
        person_split: 'Розділення картки особи'
      };
      const actBadgeClass = (act) => {
        if (act === 'person_merge') return 'bg-ochreLight text-ochre';
        if (act.includes('approve') || act === 'library_create' || act === 'invite_claimed') return 'bg-sageLight text-sage';
        if (act.includes('reject') || act.includes('delete')) return 'bg-red-50 text-red-700 border border-red-200';
        return 'bg-burgundyLight text-burgundy';
      };
      const roleLabels = { owner: 'Власник', admin: 'Адмін', moderator: 'Модератор' };

      const fmtDayHeading = (ymd) => {
        if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || 'Без дати';
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const yest = new Date(now.getTime() - 86400000);
        const yestStr = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;
        const [yy, mm, dd] = ymd.split('-').map(Number);
        const months = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
        const nice = `${dd} ${months[(mm || 1) - 1] || ''} ${yy}`;
        if (ymd === todayStr) return `Сьогодні · ${nice}`;
        if (ymd === yestStr) return `Вчора · ${nice}`;
        return nice;
      };
      const fmtDayChip = (ymd) => {
        if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
        const [yy, mm, dd] = ymd.split('-');
        return `${dd}.${mm}.${yy}`;
      };
      const fmtLocalTime = (createdAt) => {
        const s = String(createdAt || '').trim();
        if (!s) return '';
        try {
          const iso = s.includes('T') ? s : s.replace(' ', 'T') + 'Z';
          const d = new Date(iso);
          if (!Number.isNaN(d.getTime())) {
            return d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          }
        } catch (_) {}
        return s.slice(11, 19) || s;
      };
      const renderTargetHtml = (target, action) => {
        const t = String(target || '').trim();
        if (!t) return '';
        // For person_merge like "#60109 → #15218", make target person clickable
        const arrowM = t.match(/#(\d+)\s*[→\-]+\s*#(\d+)/);
        if (arrowM && action === 'person_merge') {
          return `<span class="text-muted font-mono">#${esc(arrowM[1])} →</span> <a href="/#person/person/${esc(arrowM[2])}" target="_blank" rel="noopener" class="font-semibold text-burgundy hover:underline font-mono">#${esc(arrowM[2])} ↗</a>`;
        }
        const singlePersonM = t.match(/^person[:#\s]*(\d+)$/i) || ((action.startsWith('person_') || action.startsWith('relation_')) && t.match(/^#?(\d+)$/));
        if (singlePersonM) {
          return `<a href="/#person/person/${esc(singlePersonM[1])}" target="_blank" rel="noopener" class="font-semibold text-burgundy hover:underline font-mono">#${esc(singlePersonM[1])} ↗</a>`;
        }
        return `<span class="font-medium text-ink/90">${esc(t)}</span>`;
      };

      // Group current page logs by day (YYYY-MM-DD)
      const dayGroups = [];
      const dayMap = new Map();
      logs.forEach(l => {
        const dKey = String(l.created_at || '').slice(0, 10) || 'unknown';
        if (!dayMap.has(dKey)) {
          const grp = { day: dKey, items: [] };
          dayMap.set(dKey, grp);
          dayGroups.push(grp);
        }
        dayMap.get(dKey).items.push(l);
      });

      const curPage = Math.max(1, Number(a.auditPage || 1));
      const totalPages = Math.max(1, Number(a.auditTotalPages || 1));
      const totalRows = Number(a.auditTotal || 0);
      const pageLimit = 50;
      const startRow = totalRows ? (curPage - 1) * pageLimit + 1 : 0;
      const endRow = Math.min(curPage * pageLimit, totalRows);
      const pageNums = [];
      if (totalPages <= 7) {
        for (let p = 1; p <= totalPages; p++) pageNums.push(p);
      } else {
        pageNums.push(1);
        if (curPage > 3) pageNums.push('...');
        for (let p = Math.max(2, curPage - 1); p <= Math.min(totalPages - 1, curPage + 1); p++) pageNums.push(p);
        if (curPage < totalPages - 2) pageNums.push('...');
        pageNums.push(totalPages);
      }

      const hasFilters = Boolean(a.auditDay || (a.auditAction && a.auditAction !== 'all') || (a.auditActor && a.auditActor !== 'all') || a.auditHideAutoMerge || (a.auditQuery || '').trim());

      return `
        <div id="admin-audit-top" class="bg-white rounded-2xl border border-borderwarm p-5 sm:p-6 shadow-sm space-y-4">
          <div class="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                <i data-lucide="scroll-text" class="w-4 h-4 text-burgundy"></i>
                Журнал дій адміністрації та модераторів
              </h2>
              <p class="text-xs text-muted mt-0.5">Повна історія змін у базі D1 з поділом по днях · записів у вибірці: <strong>${totalRows.toLocaleString('uk-UA')}</strong>${totalRows ? ` (показано ${startRow}–${endRow})` : ''}.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button id="admin-audit-csv" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sage/30 bg-sageLight text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors">
                <i data-lucide="download" class="w-3.5 h-3.5"></i>Експорт CSV
              </button>
              <button id="admin-audit-refresh" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment text-xs font-semibold hover:border-burgundy">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Оновити
              </button>
            </div>
          </div>

          <!-- Day quick-select strip -->
          <div class="flex flex-wrap items-center gap-1.5 pb-3 border-b border-borderwarm/70">
            <span class="text-[11px] font-semibold uppercase tracking-wide text-muted mr-1">День:</span>
            <button type="button" data-audit-day="" class="admin-audit-day-btn px-2.5 py-1 rounded-xl text-xs font-semibold border ${!a.auditDay ? 'pill-active border-burgundy' : 'bg-white border-borderwarm text-ink hover:border-burgundy'}">
              Усі дні (${Number(a.auditAllDaysTotal || totalRows).toLocaleString('uk-UA')})
            </button>
            ${(a.auditDays || []).slice(0, 10).map(d => `
              <button type="button" data-audit-day="${esc(d.day)}" class="admin-audit-day-btn px-2.5 py-1 rounded-xl text-xs font-semibold border ${a.auditDay === d.day ? 'pill-active border-burgundy' : 'bg-white border-borderwarm text-ink hover:border-burgundy'}" title="${d.auto_merges ? `Автозлиттів: ${d.auto_merges}, інших дій: ${Number(d.cnt) - Number(d.auto_merges)}` : ''}">
                ${esc(fmtDayChip(d.day))} <span class="${a.auditDay === d.day ? 'opacity-85' : 'text-muted'}">(${Number(d.cnt).toLocaleString('uk-UA')})</span>
              </button>
            `).join('')}
            <input id="admin-audit-date-input" type="date" value="${esc(a.auditDay || '')}" title="Обрати будь-яку дату" class="px-2 py-1 rounded-xl border border-borderwarm bg-parchment/40 text-xs text-ink focus:outline-none focus:border-burgundy" />
          </div>

          <!-- Filters bar -->
          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${a.auditHideAutoMerge ? 'border-burgundy bg-burgundyLight/60 text-burgundy' : 'border-borderwarm bg-white text-ink'} text-xs font-semibold cursor-pointer select-none">
              <input id="admin-audit-hide-auto" type="checkbox" class="accent-burgundy" ${a.auditHideAutoMerge ? 'checked' : ''} />
              Сховати масові автозлиття
            </label>
            <select id="admin-audit-action-sel" class="px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-medium text-ink focus:outline-none focus:border-burgundy">
              <option value="all" ${(a.auditAction || 'all') === 'all' ? 'selected' : ''}>Усі типи дій</option>
              ${(a.auditActions || []).map(x => `<option value="${esc(x.action)}" ${a.auditAction === x.action ? 'selected' : ''}>${esc(actLabels[x.action] || x.action)} (${Number(x.cnt).toLocaleString('uk-UA')})</option>`).join('')}
            </select>
            <select id="admin-audit-actor-sel" class="px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-medium text-ink focus:outline-none focus:border-burgundy">
              <option value="all" ${(a.auditActor || 'all') === 'all' ? 'selected' : ''}>Усі виконавці</option>
              ${(a.auditActors || []).map(x => `<option value="${esc(x.actor_email)}" ${a.auditActor === x.actor_email ? 'selected' : ''}>${esc(x.actor_name || x.actor_email)} (${Number(x.cnt).toLocaleString('uk-UA')})</option>`).join('')}
            </select>
            <input id="admin-audit-q" type="text" value="${esc(a.auditQuery || '')}" placeholder="Пошук (прізвище, ID, деталі)..." class="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment/30 text-xs text-ink focus:outline-none focus:border-burgundy" />
            ${hasFilters ? `<button id="admin-audit-reset" type="button" class="px-2.5 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy hover:border-burgundy">Скинути</button>` : ''}
          </div>

          ${(a.auditActors || []).length > 0 && !a.auditLoading ? `
            <div class="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted bg-parchment/40 rounded-xl px-3 py-2 border border-borderwarm/60">
              <span class="font-semibold text-ink/80 mr-1">Активність у вибірці:</span>
              ${(a.auditActors || []).map(ac => `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-borderwarm/80">
                  <strong class="text-ink">${esc(ac.actor_name || ac.actor_email)}</strong>
                  <span class="text-muted">${esc(roleLabels[ac.actor_role] || ac.actor_role || '')}</span>
                  <span class="font-bold text-burgundy">· ${Number(ac.cnt).toLocaleString('uk-UA')}</span>
                </span>
              `).join('')}
            </div>
          ` : ''}

          ${a.auditLoading ? `<p class="text-sm text-muted py-8 text-center">Завантаження журналу...</p>` : (
            !logs.length ? `<div class="rounded-xl border border-dashed border-borderwarm py-8 px-4 text-center space-y-2.5"><p class="text-sm text-muted">${a.auditDay ? `За <strong>${esc(fmtDayChip(a.auditDay))}</strong> подій за обраним фільтром немає.${Number(a.auditAllDaysTotal || 0) > 0 ? ` Але є <strong>${Number(a.auditAllDaysTotal).toLocaleString('uk-UA')}</strong> за іншими днями.` : ''}` : (hasFilters ? 'За обраними фільтрами подій у журналі не знайдено.' : 'Журнал дій поки що порожній.')}</p>${(a.auditDay && Number(a.auditAllDaysTotal || 0) > 0) ? `<button type="button" data-audit-day="" class="admin-audit-day-btn px-3.5 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundyHover">Показати за всі дні (${Number(a.auditAllDaysTotal).toLocaleString('uk-UA')})</button>` : ''}</div>` : `
            <div class="space-y-4">
              ${dayGroups.map(grp => `
                <div class="rounded-xl border border-borderwarm/80 overflow-hidden">
                  <div class="bg-parchment/70 px-4 py-2 border-b border-borderwarm/70 flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-ink flex items-center gap-1.5">
                      <i data-lucide="calendar" class="w-3.5 h-3.5 text-burgundy"></i>
                      ${esc(fmtDayHeading(grp.day))}
                    </span>
                    <span class="text-[11px] font-semibold text-muted">${grp.items.length} на сторінці</span>
                  </div>
                  <div class="divide-y divide-borderwarm/60 bg-white">
                    ${grp.items.map(l => `
                      <div class="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs hover:bg-parchment/25 transition-colors">
                        <div class="space-y-0.5 min-w-0">
                          <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-semibold text-ink">${esc(l.actor_name || l.actor_email || 'Система')}</span>
                            ${l.actor_role ? `<span class="px-1.5 py-0.5 rounded-md bg-parchment border border-borderwarm text-[10.5px] font-semibold text-muted">${esc(roleLabels[l.actor_role] || l.actor_role)}</span>` : ''}
                            <span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${actBadgeClass(l.action || '')}">${esc(actLabels[l.action] || l.action)}</span>
                            ${renderTargetHtml(l.target, l.action || '')}
                          </div>
                          ${l.details ? `<p class="text-muted leading-snug">${esc(l.details)}</p>` : ''}
                        </div>
                        <span class="text-[11px] text-muted font-mono shrink-0" title="${esc(l.created_at || '')}">${esc(fmtLocalTime(l.created_at))}</span>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>

            ${totalPages > 1 ? `
              <div class="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-borderwarm/70">
                <span class="text-xs text-muted">Сторінка <strong>${curPage}</strong> із <strong>${totalPages}</strong> · всього ${totalRows.toLocaleString('uk-UA')}</span>
                <div class="flex flex-wrap items-center gap-1">
                  <button type="button" data-audit-page="${Math.max(1, curPage - 1)}" ${curPage <= 1 ? 'disabled' : ''} class="admin-audit-page-btn px-2.5 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold ${curPage <= 1 ? 'opacity-40 cursor-not-allowed text-muted' : 'bg-white text-ink hover:border-burgundy'}">← Назад</button>
                  ${pageNums.map(p => p === '...'
                    ? `<span class="px-1.5 text-xs text-muted">…</span>`
                    : `<button type="button" data-audit-page="${p}" class="admin-audit-page-btn min-w-[32px] px-2 py-1.5 rounded-xl border text-xs font-semibold ${p === curPage ? 'pill-active border-burgundy' : 'bg-white border-borderwarm text-ink hover:border-burgundy'}">${p}</button>`
                  ).join('')}
                  <button type="button" data-audit-page="${Math.min(totalPages, curPage + 1)}" ${curPage >= totalPages ? 'disabled' : ''} class="admin-audit-page-btn px-2.5 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold ${curPage >= totalPages ? 'opacity-40 cursor-not-allowed text-muted' : 'bg-white text-ink hover:border-burgundy'}">Далі →</button>
                </div>
              </div>
            ` : ''}
          `)}
        </div>
      `;
    }

    function renderDeepAiReportHtml(res, ctxKey, isLoading = false) {
  if (isLoading) {
    return `
      <div class="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 text-xs space-y-1.5">
        <div class="flex items-center gap-2 font-bold text-purple-900"><span class="inline-block w-3.5 h-3.5 border-2 border-purple-300 border-t-purple-700 rounded-full animate-spin"></span>Глибока перевірка ШІ: читаю всі записи та архівні скани…</div>
        <div class="text-[11px] text-purple-800/80">Завантажуються скани з Google Drive, звіряються батьки, приписки на полях і хронологія (8–15 сек.).</div>
      </div>
    `;
  }
  if (!res) return '';
  const v = res.verdict || 'review';
  const vBarCls = v === 'merge' || v === 'approve'
    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
    : (v === 'reject' ? 'bg-red-50 border-red-200 text-red-950' : 'bg-amber-50 border-amber-200 text-amber-950');
  const vEmoji = v === 'merge' || v === 'approve' ? '🟢' : (v === 'reject' ? '🔴' : '🟡');
  const tagClsMap = (tc) => tc === 'tag-dup'
    ? 'bg-amber-100 text-amber-900 border border-amber-300'
    : (tc === 'tag-ged' ? 'bg-burgundyLight text-burgundy border border-burgundy/25' : 'bg-emerald-100 text-emerald-900 border border-emerald-300');
  const impClsMap = (ic) => ic === 'imp-up'
    ? 'bg-emerald-100 text-emerald-900'
    : (ic === 'imp-down' ? 'bg-red-100 text-red-900 border border-red-200' : 'bg-parchment text-muted');
  const scans = Array.isArray(res.scans) ? res.scans : [];
  const findings = Array.isArray(res.findings) ? res.findings : [];
  const pros = Array.isArray(res.pros) ? res.pros : [];
  const cons = Array.isArray(res.cons) ? res.cons : [];
  const scBefore = res.score_before ?? '';
  const scAfter = res.score_after ?? '';
  const afterColor = Number(scAfter) >= 85 ? 'text-emerald-800' : (Number(scAfter) < 40 ? 'text-red-700' : 'text-amber-800');
  return `
    <div class="rounded-xl border ${v === 'reject' ? 'border-red-300' : 'border-purple-200'} bg-white overflow-hidden shadow-xs text-xs">
      <div class="px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${vBarCls}">
        <div class="flex items-start gap-2 min-w-0">
          <span class="text-base leading-none mt-0.5">${vEmoji}</span>
          <div class="min-w-0">
            <div class="font-bold text-[13px]">${esc(res.verdict_title || 'Результат перевірки ШІ')}</div>
            ${res.verdict_sub ? `<div class="text-[11.5px] opacity-90">${esc(res.verdict_sub)}</div>` : ''}
          </div>
        </div>
        ${scAfter !== '' ? `
          <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 border border-black/10 text-[11.5px] font-bold shrink-0">
            <span class="text-muted">До сканів: ${esc(scBefore)}%</span>
            <span class="text-muted">→</span>
            <span class="${afterColor}">Після сканів: ${esc(scAfter)}%</span>
          </div>
        ` : ''}
      </div>
      <div class="p-3.5 space-y-3">
        ${scans.length ? `
          <div class="flex flex-wrap items-center gap-1.5 pb-2 border-b border-dashed border-borderwarm">
            <span class="text-[10.5px] font-bold uppercase tracking-wide text-muted mr-1">Перевірені скани:</span>
            ${scans.map(sn => `
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${sn.status === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}">
                <span>${sn.status === 'ok' ? '✅' : '🔒'}</span>
                <span class="px-1.5 py-0.2 rounded text-[10.5px] font-bold ${tagClsMap(sn.tagCls)}">${esc(sn.tag)}</span>
                <span class="font-normal">${esc(sn.text)}</span>
              </span>
            `).join('')}
          </div>
        ` : ''}
        ${res.has_locked_scans ? `
          <div class="rounded-lg border border-dashed border-amber-400 bg-amber-50/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-amber-950">
            <span><strong>Один зі сканів закритий (FamilySearch або недоступний).</strong> Можете прикріпити скріншот сторінки для доперевірки:</span>
            <label class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-400 font-semibold text-burgundy cursor-pointer hover:bg-burgundy hover:text-white transition-colors">
              <span>📎 Додати скріншот</span>
              <input type="file" accept="image/*" class="sr-only deep-ai-upload-inp" data-deep-ctx="${esc(ctxKey)}" />
            </label>
          </div>
        ` : ''}
        <div class="rounded-lg border ${v === 'reject' ? 'border-red-200 bg-red-50/50' : 'border-purple-200 bg-purple-50/40'} p-2.5 space-y-2">
          <div class="text-[10.5px] font-bold uppercase tracking-wide ${v === 'reject' ? 'text-red-800' : 'text-purple-900'}">🔍 Що нового знайдено на сканах (пропущено при індексації)</div>
          ${findings.length ? findings.map(f => `
            <div class="rounded-lg bg-white border border-borderwarm/70 px-2.5 py-2 flex flex-wrap items-start justify-between gap-2">
              <div class="space-y-1 flex-1 min-w-[200px]">
                ${f.tag ? `<div><span class="inline-block px-1.5 py-0.5 rounded text-[10.5px] font-bold ${tagClsMap(f.tagCls)}">${esc(f.tag)}</span></div>` : ''}
                <div class="text-[12px] text-ink">${esc(f.text || '')}</div>
                ${f.impact ? `<div><span class="inline-block px-1.5 py-0.5 rounded text-[10.5px] font-bold ${impClsMap(f.impactCls)}">${esc(f.impact)}</span></div>` : ''}
              </div>
              <button type="button" data-copy-finding="${esc(`${f.tag ? f.tag + ': ' : ''}${f.text || ''}`)}" class="deep-ai-copy-btn px-2 py-1 rounded-md border border-borderwarm bg-white text-[11px] font-semibold text-muted hover:text-burgundy hover:border-burgundy shrink-0">📋 Скопіювати</button>
            </div>
          `).join('') : '<div class="text-[11.5px] text-muted italic">На сканах підтверджено лише вже проіндексовані дані (нових пропущених полів не виявлено).</div>'}
        </div>
        ${(pros.length || cons.length) ? `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div class="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5">
              <div class="text-[10.5px] font-bold uppercase tracking-wide text-emerald-900 mb-1">✅ Аргументи ЗА</div>
              <ul class="list-disc pl-4 space-y-0.5 text-[11.5px] text-ink">${pros.map(p => `<li>${esc(p)}</li>`).join('') || '<li class="text-muted italic">Немає</li>'}</ul>
            </div>
            <div class="rounded-lg border border-red-200 bg-red-50/40 p-2.5">
              <div class="text-[10.5px] font-bold uppercase tracking-wide text-red-900 mb-1">⚠️ Аргументи ПРОТИ / ризики</div>
              <ul class="list-disc pl-4 space-y-0.5 text-[11.5px] text-ink">${cons.map(c => `<li>${esc(c)}</li>`).join('') || '<li class="text-muted italic">Суттєвих ризиків не виявлено</li>'}</ul>
            </div>
          </div>
        ` : ''}
        ${res.recommended_action ? `
          <div class="rounded-lg border border-borderwarm bg-ivory/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span><strong>📌 Рекомендована дія:</strong> ${esc(res.recommended_action)}</span>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

async function loadAdminErrors(silent = false) {
      const a = state.admin;
      if (!isFullAdmin()) return;
      if (!silent) {
        a.errorLogsLoading = true;
        a.errorLogsError = '';
        if (state.route === 'admin' && a.tab === 'errors') {
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        }
      }
      try {
        const qs = new URLSearchParams({ status: a.errorLogStatus || 'open', source: a.errorLogSource || 'all' });
        const data = await apiGetAdmin(`admin/errors?${qs.toString()}`, a.key);
        a.errorLogs = Array.isArray(data.items) ? data.items : [];
        a.errorLogCounts = data.counts || { all: 0, open: 0, apiOpen: 0, clientOpen: 0, resolved: 0 };
        a.errorLogsError = '';
      } catch (err) {
        a.errorLogsError = err.message || String(err);
      } finally {
        a.errorLogsLoading = false;
        if (state.route === 'admin') {
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        }
      }
    }

    async function apiPostAdminJson(path, bodyObj) {
      const hdrs = { 'Content-Type': 'application/json' };
      const k = (state.admin && state.admin.key) || '';
      if (k) hdrs['X-Admin-Key'] = k;
      const res = await fetch(`/api/${path}`, { method: 'POST', headers: hdrs, body: JSON.stringify(bodyObj || {}) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    }

    function renderAdminErrorsHtml() {
      const a = state.admin;
      const cnt = a.errorLogCounts || { all: 0, open: 0, apiOpen: 0, clientOpen: 0, resolved: 0 };
      const items = a.errorLogs || [];
      const st = a.errorLogStatus || 'open';
      const src = a.errorLogSource || 'all';
      return `
        <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-serif text-lg font-bold text-ink flex items-center gap-2">
                <i data-lucide="bug" class="w-5 h-5 text-burgundy"></i>Лог помилок (Client & API)
              </h2>
              <p class="text-xs text-muted mt-0.5">Автоматичний збір необроблених JS-помилок браузера та HTTP 500 API з групуванням дублікатів.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              ${cnt.open > 0 ? `<button type="button" id="admin-errors-resolve-all" class="px-3 py-1.5 rounded-xl border border-sage/35 bg-sageLight/60 text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors">Позначити всі вирішеними</button>` : ''}
              ${cnt.resolved > 0 ? `<button type="button" id="admin-errors-clear-resolved" class="px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy">Очистити вирішені (${cnt.resolved})</button>` : ''}
              <button type="button" id="admin-errors-refresh" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold hover:border-burgundy"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Оновити</button>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="p-3 rounded-xl bg-parchment/70 border border-borderwarm">
              <div class="text-[11px] text-muted">Відкриті</div>
              <div class="text-xl font-bold ${cnt.open > 0 ? 'text-burgundy' : 'text-sage'}">${cnt.open}</div>
            </div>
            <div class="p-3 rounded-xl bg-parchment/70 border border-borderwarm">
              <div class="text-[11px] text-muted">API 500</div>
              <div class="text-xl font-bold text-ink">${cnt.apiOpen}</div>
            </div>
            <div class="p-3 rounded-xl bg-parchment/70 border border-borderwarm">
              <div class="text-[11px] text-muted">JS клієнт</div>
              <div class="text-xl font-bold text-ink">${cnt.clientOpen}</div>
            </div>
            <div class="p-3 rounded-xl bg-parchment/70 border border-borderwarm">
              <div class="text-[11px] text-muted">Вирішені</div>
              <div class="text-xl font-bold text-muted">${cnt.resolved}</div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="inline-flex rounded-xl border border-borderwarm bg-parchment/50 p-0.5 text-xs font-semibold">
              ${[['open', `Відкриті (${cnt.open})`], ['resolved', `Вирішені (${cnt.resolved})`], ['all', `Усі (${cnt.all})`]].map(([val, lbl]) => `
                <button type="button" data-err-status="${val}" class="admin-err-status-btn px-3 py-1.5 rounded-lg transition-colors ${st === val ? 'bg-burgundy text-white' : 'text-ink hover:bg-white'}">${lbl}</button>
              `).join('')}
            </div>
            <div class="inline-flex rounded-xl border border-borderwarm bg-parchment/50 p-0.5 text-xs font-semibold">
              ${[['all', 'Усі джерела'], ['api', 'API 500'], ['client', 'JS клієнт']].map(([val, lbl]) => `
                <button type="button" data-err-source="${val}" class="admin-err-source-btn px-3 py-1.5 rounded-lg transition-colors ${src === val ? 'bg-ink text-white' : 'text-ink hover:bg-white'}">${lbl}</button>
              `).join('')}
            </div>
          </div>

          ${a.errorLogsError ? `<div class="p-3 rounded-xl bg-burgundyLight text-burgundy text-xs">${esc(a.errorLogsError)}</div>` : ''}
          ${a.errorLogsLoading ? `<div class="py-8 text-center text-sm text-muted">Завантаження логу помилок...</div>` : (
            items.length === 0 ? `
              <div class="py-10 text-center space-y-1.5">
                <div class="inline-flex w-10 h-10 rounded-full bg-sageLight text-sage items-center justify-center"><i data-lucide="check-circle-2" class="w-5 h-5"></i></div>
                <div class="text-sm font-semibold text-ink">Помилок за цим фільтром немає</div>
                <div class="text-xs text-muted">Коли на сайті або в API станеться збій, він з’явиться тут автоматично.</div>
              </div>
            ` : `
              <div class="space-y-2.5">
                ${items.map(it => {
                  const isApi = it.source === 'api';
                  const isRes = Number(it.resolved) === 1;
                  return `
                    <div class="p-3.5 rounded-xl border ${isRes ? 'border-borderwarm bg-parchment/30 opacity-75' : 'border-borderwarm bg-white'} space-y-2">
                      <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="min-w-0 flex-1 space-y-1">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${isApi ? 'bg-burgundy text-white' : 'bg-amber-100 text-amber-900'}">${isApi ? `API ${it.status_code || 500}` : 'JS Client'}</span>
                            <span class="px-2 py-0.5 rounded-md text-[11px] font-bold bg-ivory text-ink border border-borderwarm">×${Number(it.occurrences || 1)}</span>
                            ${it.route ? `<code class="text-[11px] px-1.5 py-0.5 rounded bg-parchment text-ink/80 break-all">${esc(it.method ? `${it.method} ` : '')}${esc(it.route)}</code>` : ''}
                            ${it.lang ? `<span class="text-[10px] uppercase font-semibold text-muted">${esc(it.lang)}</span>` : ''}
                          </div>
                          <div class="text-xs font-semibold text-ink break-words">${esc(it.message)}</div>
                          <div class="text-[11px] text-muted flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>Востаннє: ${esc(it.last_seen_at || '')}</span>
                            ${it.first_seen_at && it.first_seen_at !== it.last_seen_at ? `<span>Вперше: ${esc(it.first_seen_at)}</span>` : ''}
                            ${it.user_email ? `<span>Користувач: ${esc(it.user_email)}</span>` : ''}
                          </div>
                        </div>
                        <button type="button" data-err-toggle-id="${it.id}" data-err-next-res="${isRes ? 0 : 1}" class="admin-err-toggle-btn shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${isRes ? 'border-borderwarm text-muted hover:text-ink' : 'border-sage/40 bg-sageLight/60 text-sage hover:bg-sage hover:text-white'}">
                          ${isRes ? 'Повернути' : 'Вирішено'}
                        </button>
                      </div>
                      ${it.stack ? `
                        <details class="text-[11px]">
                          <summary class="cursor-pointer text-muted hover:text-ink font-medium select-none">Stack trace / деталі</summary>
                          <pre class="mt-1.5 p-2.5 rounded-lg bg-ink text-ivory text-[11px] overflow-x-auto whitespace-pre-wrap break-all">${esc(it.stack)}</pre>
                          ${it.user_agent ? `<div class="mt-1 text-[10px] text-muted break-all">UA: ${esc(it.user_agent)}</div>` : ''}
                        </details>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            `
          )}
        </div>
      `;
    }

function renderAdminPage() {
      const a = state.admin;
      const staffRole = getStaffRole();
      const fullAdmin = isFullAdmin();
      const roleTitles = { owner: 'Власник', admin: 'Адміністратор', moderator: 'Модератор' };

      if (!staffRole || !a.loaded) {
        const loggedUser = state.auth && state.auth.user;
        return `
          <div class="max-w-md mx-auto bg-white rounded-2xl border border-borderwarm p-6 sm:p-8 shadow-sm space-y-5">
            <div class="flex items-center gap-2.5">
              <div class="w-10 h-10 rounded-xl bg-burgundyLight text-burgundy flex items-center justify-center"><i data-lucide="shield" class="w-5 h-5"></i></div>
              <div>
                <h1 class="font-serif text-xl font-bold text-ink">Панель керування</h1>
                <p class="text-xs text-muted">Адміністратори та модератори kamiankavoloska.org</p>
              </div>
            </div>

            ${staffRole && !a.loaded && !a.error ? `
              <p class="text-sm text-muted text-center py-4">Завантаження панелі (${esc(roleTitles[staffRole] || staffRole)})...</p>
            ` : `
              ${loggedUser ? `
                <div class="p-3.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink/85 space-y-1">
                  <p>Ви увійшли як <strong>${esc(loggedUser.name || loggedUser.email)}</strong> (${esc(loggedUser.email)}).</p>
                  <p class="text-muted">Поточний рівень доступу: <strong>Користувач</strong>. Якщо вам потрібні права модератора або адміністратора — зверніться до власника порталу.</p>
                </div>
              ` : `
                <div class="space-y-2.5">
                  <p class="text-xs text-muted leading-relaxed">Якщо вам призначено роль <strong>адміністратора</strong> або <strong>модератора</strong>, увійдіть через свій Google-акаунт — панель відкриється автоматично без пароля.</p>
                  <button id="admin-google-login-btn" type="button" class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-burgundy text-white text-sm font-semibold hover:bg-burgundy/90">
                    <i data-lucide="log-in" class="w-4 h-4"></i>Увійти через Google
                  </button>
                </div>
              `}

              <details class="rounded-xl border border-borderwarm bg-parchment/40 px-3.5 py-2.5 text-xs" ${a.error ? 'open' : ''}>
                <summary class="cursor-pointer font-semibold text-muted hover:text-ink select-none">Резервний вхід за кодом адміністратора</summary>
                <form id="admin-login-form" class="space-y-3 mt-3">
                  <input id="admin-key-input" type="password" value="${esc(a.key || '')}" placeholder="Введіть резервний код доступу" class="w-full px-3.5 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-burgundy" />
                  ${a.error ? `<p class="text-xs text-burgundy">${esc(a.error)}</p>` : ''}
                  <button type="submit" class="w-full px-4 py-2 rounded-xl bg-ink text-white text-xs font-semibold hover:bg-ink/90">Увійти за кодом</button>
                </form>
              </details>
            `}
          </div>
        `;
      }
      if (!fullAdmin && ['analytics', 'users', 'errors'].includes(a.tab)) a.tab = 'reports';

      const typeLab = { birth: 'Народження', marriage: 'Шлюб', death: 'Смерть', grave: "Пам'ятник" };
      const stLabels = { new: 'Нове', in_progress: 'У роботі', fixed: 'Виправлено', rejected: 'Відхилено' };
      const stColors = {
        new: 'bg-burgundyLight text-burgundy',
        in_progress: 'bg-ochreLight text-ochre',
        fixed: 'bg-sageLight text-sage',
        rejected: 'bg-ivory text-muted'
      };

      const personsPendingCnt = Number(a.personEditCounts?.pending || 0) + Number((a.personSourcesPending || []).length) + Number(a.personEventsCounts?.pending || 0);
      const relPendingCnt = Number(a.relCounts?.pending || 0);
      const memPendingCnt = Number(a.memCounts?.pending || 0);
      const repNewCnt = Number(a.counts?.new || 0) + Number(a.counts?.in_progress || 0);
      const msgNewCnt = Number(a.msgCounts?.new || 0);
      const totalPendingCnt = personsPendingCnt + relPendingCnt + memPendingCnt + repNewCnt + msgNewCnt;

      const navBtn = (tabKey, icon, label, { pending = 0, meta = '', dotOnline = null } = {}) => {
        const active = a.tab === tabKey;
        return `
          <button type="button" data-atab="${tabKey}" class="admin-main-tab w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors text-left ${active ? 'bg-burgundy text-white shadow-sm' : 'text-ink hover:bg-parchment/90'}">
            <span class="inline-flex items-center gap-2 min-w-0">
              ${dotOnline !== null
                ? `<span class="w-2.5 h-2.5 rounded-full shrink-0 ${dotOnline ? (active ? 'bg-emerald-300 animate-pulse' : 'bg-sage animate-pulse') : (active ? 'bg-white/40' : 'bg-muted/35')}"></span>`
                : `<i data-lucide="${icon}" class="w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-burgundy/80'}"></i>`}
              <span class="truncate">${label}</span>
            </span>
            ${pending > 0
              ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${active ? 'bg-white text-burgundy' : 'bg-burgundy text-white'}">${pending}</span>`
              : (meta ? `<span class="text-[11px] font-medium shrink-0 ${active ? 'text-white/80' : 'text-muted'}">${meta}</span>` : '')}
          </button>`;
      };

      return `
        <div class="space-y-4">
          <!-- Компактна верхня шапка адмінки -->
          <div class="bg-white rounded-2xl border border-borderwarm px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 flex-wrap">
              <h1 class="font-serif text-xl sm:text-2xl font-bold text-ink flex items-center gap-2"><i data-lucide="shield" class="w-5 h-5 text-burgundy"></i>${fullAdmin ? 'Панель адміністратора' : 'Панель модератора'}</h1>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${staffRole === 'owner' ? 'bg-burgundy text-white' : (staffRole === 'admin' ? 'bg-ochreLight text-ochre' : 'bg-sageLight text-sage')}">${esc(roleTitles[staffRole] || staffRole)}</span>
              ${state.auth?.user?.email ? `<span class="text-xs text-muted hidden sm:inline">${esc(state.auth.user.email)}</span>` : ''}
            </div>
            <div class="flex flex-wrap items-center gap-2">
              ${totalPendingCnt > 0
                ? `<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900"><span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>Очікують перевірки: ${totalPendingCnt}</span>`
                : `<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sageLight/70 border border-sage/25 text-xs font-semibold text-sage"><i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>Усе перевірено</span>`}
              <button id="admin-refresh" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-semibold hover:border-burgundy"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Оновити</button>
              <button id="admin-logout" type="button" class="px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:text-burgundy">Вийти</button>
            </div>
          </div>

          <!-- Основна сітка: структуроване бокове меню + робоча область -->
          <div class="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 items-start">
            <aside class="bg-white rounded-2xl border border-borderwarm p-3 shadow-sm lg:sticky lg:top-20 space-y-3.5">
              <div class="space-y-1">
                <div class="px-2.5 text-[11px] font-bold uppercase tracking-wider text-muted/80">Модерація</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1">
                  ${navBtn('persons', 'user-check', 'Події та правки осіб', { pending: personsPendingCnt })}
                  ${navBtn('relations', 'git-branch', 'Родинні зв’язки', { pending: relPendingCnt })}
                  ${navBtn('memories', 'camera', 'Спогади та фото', { pending: memPendingCnt })}
                  ${navBtn('reports', 'alert-circle', 'Помилки в картках', { pending: repNewCnt })}
                  ${navBtn('messages', 'mail', 'Звернення «Про проєкт»', { pending: msgNewCnt })}
                </div>
              </div>

              <div class="pt-2.5 border-t border-borderwarm/70 space-y-1">
                <div class="px-2.5 text-[11px] font-bold uppercase tracking-wider text-muted/80">База осіб</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1">
                  ${navBtn('dedup', 'git-merge', 'Дедуплікація та злиття', { meta: '14 правил' })}
                  ${navBtn('registry', 'users-round', 'Реєстр осіб', { meta: Number(a.personsTotal || 0) ? Number(a.personsTotal).toLocaleString('uk-UA') : '' })}
                </div>
              </div>

              <div class="pt-2.5 border-t border-borderwarm/70 space-y-1">
                <div class="px-2.5 text-[11px] font-bold uppercase tracking-wider text-muted/80">Контент</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1">
                  ${navBtn('library', 'book-open', 'Бібліотека та новини', { meta: String(state.library.counts.all || 0) })}
                  ${navBtn('fbtopics', 'messages-square', 'Теми Facebook', { meta: String((a.fbTopics || []).length) })}
                </div>
              </div>

              <div class="pt-2.5 border-t border-borderwarm/70 space-y-1">
                <div class="px-2.5 text-[11px] font-bold uppercase tracking-wider text-muted/80">Система</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1">
                  ${fullAdmin ? navBtn('analytics', 'activity', 'Аналітика', { dotOnline: Boolean(a.analytics?.data?.onlineNow), meta: a.analytics?.data ? `${a.analytics.data.onlineNow} онлайн` : '' }) : ''}
                  ${fullAdmin ? navBtn('users', 'users', 'Користувачі та ролі', { meta: a.userCounts?.all ? String(a.userCounts.all) : '' }) : ''}
                  ${navBtn('audit', 'scroll-text', 'Журнал дій', { meta: a.auditAllDaysTotal ? a.auditAllDaysTotal.toLocaleString('uk-UA') : '' })}
                  ${fullAdmin ? navBtn('errors', 'bug', 'Лог помилок', { pending: Number(a.errorLogCounts?.open || 0) }) : ''}
                </div>
              </div>
            </aside>

            <div class="min-w-0 space-y-5">
          ${a.tab === 'errors' && fullAdmin ? renderAdminErrorsHtml() : a.tab === 'users' && fullAdmin ? renderAdminUsersHtml() : (a.tab === 'audit' ? renderAdminAuditHtml() : (a.tab === 'dedup' ? renderAdminDedupHtml() : (a.tab === 'registry' ? renderAdminRegistryHtml() : (a.tab === 'persons' ? renderAdminPersonsHtml() : (a.tab === 'relations' ? renderAdminRelationsHtml() : (a.tab === 'memories' ? renderAdminMemoriesHtml() : (a.tab === 'fbtopics' ? renderAdminFbTopicsHtml() : (a.tab === 'analytics' && fullAdmin ? renderAdminAnalyticsHtml() : (a.tab === 'library' ? (() => {
            const allLib = state.library.items || [];
            const catCur = a.libCat || 'all';
            const sortCur = a.libSort || 'newest';
            let filtered = catCur === 'all' ? [...allLib] : allLib.filter(it => it.category === catCur);
            filtered.sort((x, y) => {
              if (sortCur === 'newest') {
                const dx = String(x.created_at || '');
                const dy = String(y.created_at || '');
                if (dy !== dx) return dy.localeCompare(dx);
                return Number(y.id || 0) - Number(x.id || 0);
              }
              if (sortCur === 'oldest') {
                const dx = String(x.created_at || '');
                const dy = String(y.created_at || '');
                if (dx !== dy) return dx.localeCompare(dy);
                return Number(x.id || 0) - Number(y.id || 0);
              }
              if (sortCur === 'category') {
                const cx = (LIB_CAT_MAP[x.category]?.label || x.category || '');
                const cy = (LIB_CAT_MAP[y.category]?.label || y.category || '');
                const cmp = cx.localeCompare(cy, 'uk');
                return cmp !== 0 ? cmp : Number(y.id || 0) - Number(x.id || 0);
              }
              if (sortCur === 'title') {
                return String(x.title || '').localeCompare(String(y.title || ''), 'uk');
              }
              // pinned (як на сайті)
              const px = x.is_pinned ? 1 : 0;
              const py = y.is_pinned ? 1 : 0;
              return py !== px ? py - px : Number(y.id || 0) - Number(x.id || 0);
            });
            return `
            <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm space-y-3.5">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="font-serif text-lg font-bold text-ink">Керування Бібліотекою та новинами</h2>
                  <p class="text-xs text-muted">Усі матеріали з позначкою «На головній» автоматично з’являються у блоці новин на стартовій сторінці.</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  ${(() => {
                    const missingCnt = allLib.filter(x => !x.has_en || !x.has_pl).length;
                    return `<button type="button" id="admin-lib-translate-all-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sageLight border border-sage/30 text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors" ${missingCnt === 0 ? 'title="Усі матеріали вже перекладено"' : ''}>
                      <i data-lucide="sparkles" class="w-3.5 h-3.5"></i><span>${missingCnt > 0 ? `Доперекласти всі старі (${missingCnt})` : 'Усі статті перекладено (EN + PL)'}</span>
                    </button>`;
                  })()}
                  <button type="button" id="admin-lib-add-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">
                    <i data-lucide="plus" class="w-4 h-4"></i>Додати матеріал / статтю / новину
                  </button>
                </div>
              </div>
              <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-borderwarm/70">
                <div class="flex flex-wrap gap-1.5">
                  ${LIB_CATS.map(c => {
                    const cnt = c.id === 'all' ? allLib.length : allLib.filter(x => x.category === c.id).length;
                    return `<button type="button" data-alib-cat="${c.id}" class="admin-lib-cat-btn px-2.5 py-1 rounded-xl text-xs font-semibold border border-borderwarm ${catCur === c.id ? 'pill-active' : 'bg-parchment/60 text-ink hover:border-burgundy'}">${esc(c.label)} (${cnt})</button>`;
                  }).join('')}
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <label for="admin-lib-sort" class="text-xs font-semibold text-muted">Сортування:</label>
                  <select id="admin-lib-sort" class="px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink focus:outline-none focus:border-burgundy">
                    <option value="newest" ${sortCur === 'newest' ? 'selected' : ''}>Спочатку найновіші</option>
                    <option value="oldest" ${sortCur === 'oldest' ? 'selected' : ''}>Спочатку найстаріші</option>
                    <option value="pinned" ${sortCur === 'pinned' ? 'selected' : ''}>Закріплені зверху (як на сайті)</option>
                    <option value="category" ${sortCur === 'category' ? 'selected' : ''}>За категорією (А–Я)</option>
                    <option value="title" ${sortCur === 'title' ? 'selected' : ''}>За назвою (А–Я)</option>
                  </select>
                </div>
              </div>
            </div>
            <div class="space-y-2.5">
              ${filtered.length ? filtered.map(it => {
                const catInfo = LIB_CAT_MAP[it.category] || { label: it.category };
                return `
                  <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="space-y-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-xs font-mono text-muted">#${it.id}</span>
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${LIB_CAT_BADGE[it.category] || 'bg-ivory text-ink'}">${esc(catInfo.label)}</span>
                        ${it.is_featured ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sageLight text-sage">На головній</span>' : ''}
                        ${it.is_pinned ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ochreLight text-ochre">Закріплено</span>' : ''}
                        <span class="px-1.5 py-0.5 rounded text-[11px] font-bold bg-sageLight text-sage">UA</span>
                        <span class="px-1.5 py-0.5 rounded text-[11px] font-bold ${it.has_en ? 'bg-sageLight text-sage' : 'bg-ivory text-muted'}">EN</span>
                        <span class="px-1.5 py-0.5 rounded text-[11px] font-bold ${it.has_pl ? 'bg-sageLight text-sage' : 'bg-ivory text-muted'}">PL</span>
                        <a href="/library/${it.id}" target="_blank" rel="noopener" class="text-[11px] font-semibold text-burgundy hover:underline" title="SEO-сторінка статті">SEO ↗</a>
                        ${it.years ? `<span class="text-[11px] font-mono text-muted">${esc(it.years)}</span>` : ''}
                        ${it.created_at ? `<span class="text-[11px] text-muted">· ${esc(fmtLibDate(it.created_at))}</span>` : ''}
                      </div>
                      <p class="text-sm font-bold text-ink">${esc(it.title)}</p>
                      ${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener" class="text-xs text-sage hover:underline break-all">${esc(it.url)}</a>` : ''}
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                      <button type="button" data-lib-edit="${it.id}" class="lib-edit-btn px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold hover:border-burgundy hover:text-burgundy">Редагувати</button>
                      <button type="button" data-lib-del="${it.id}" class="lib-del-btn px-3 py-1.5 rounded-xl border border-borderwarm text-xs font-semibold text-muted hover:border-burgundy hover:text-burgundy">Видалити</button>
                    </div>
                  </div>
                `;
              }).join('') : '<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">У цій категорії ще немає матеріалів.</div>'}
            </div>`;
          })() : (a.tab === 'messages' ? `
            <div class="flex flex-wrap gap-1.5">
              ${[['all', `Усі (${a.msgCounts.all})`], ['new', `Нові (${a.msgCounts.new})`], ['replied', `Відповів (${a.msgCounts.replied})`], ['archived', `Архів (${a.msgCounts.archived})`]].map(([st, lab]) => `
                <button type="button" data-amst="${st}" class="admin-mst-tab px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-borderwarm ${a.msgStatus === st ? 'pill-active' : 'bg-white text-ink hover:border-burgundy'}">${lab}</button>
              `).join('')}
            </div>
            <div class="space-y-3">
              ${a.messages.length ? a.messages.map(m => `
                <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm space-y-2.5">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs font-mono font-bold text-muted">#${m.id}</span>
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${m.status === 'new' ? 'bg-burgundyLight text-burgundy' : (m.status === 'replied' ? 'bg-sageLight text-sage' : 'bg-ivory text-muted')}">${m.status === 'new' ? 'Нове' : (m.status === 'replied' ? 'Відповів' : 'Архів')}</span>
                        <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ivory text-ink">${esc(m.topic || 'Звернення')}</span>
                        <span class="text-xs text-muted">${esc(m.created_at || '')}</span>
                      </div>
                      <p class="text-sm font-semibold text-ink mt-1">${esc(m.sender_name || 'Відвідувач')}${m.sender_contact ? ` · <span class="text-burgundy font-normal">${esc(m.sender_contact)}</span>` : ''}</p>
                    </div>
                    <div class="flex items-center gap-2">
                      ${m.sender_contact && m.sender_contact.includes('@') ? `<a href="mailto:${esc(m.sender_contact)}?subject=${encodeURIComponent('Відповідь від kamiankavoloska.org: ' + (m.topic || ''))}" class="px-2.5 py-1 rounded-lg bg-parchment border border-borderwarm text-xs font-semibold text-burgundy hover:border-burgundy">Відповісти email →</a>` : ''}
                      <select data-msg-id="${m.id}" class="msg-status-select px-2.5 py-1 rounded-lg border border-borderwarm bg-white text-xs font-semibold">
                        <option value="new" ${m.status === 'new' ? 'selected' : ''}>Нове</option>
                        <option value="replied" ${m.status === 'replied' ? 'selected' : ''}>Відповів</option>
                        <option value="archived" ${m.status === 'archived' ? 'selected' : ''}>Архів</option>
                      </select>
                    </div>
                  </div>
                  <p class="text-sm text-ink bg-parchment/60 border border-borderwarm/70 rounded-xl p-3 whitespace-pre-wrap">${esc(m.message || '')}</p>
                </div>
              `).join('') : `<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${(a.msgStatus || 'new') === 'new' ? 'Нових звернень, які очікують відповіді, наразі немає.' : 'Звернень у вибраному статусі поки немає.'}</div>`}
            </div>
          ` : `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1.5">
              ${[['all', `Усі (${a.counts.all})`], ['new', `Нові (${a.counts.new})`], ['in_progress', `У роботі (${a.counts.in_progress})`], ['fixed', `Виправлено (${a.counts.fixed})`], ['rejected', `Відхилено (${a.counts.rejected})`]].map(([st, lab]) => `
                <button type="button" data-ast="${st}" class="admin-st-tab px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-borderwarm ${a.status === st ? 'pill-active' : 'bg-white text-ink hover:border-burgundy'}">${lab}</button>
              `).join('')}
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button id="admin-copy-gemini" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>Скопіювати нові для Gemini</button>
              <button id="admin-export-csv" type="button" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sageLight text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors"><i data-lucide="download" class="w-3.5 h-3.5"></i>Завантажити CSV</button>
            </div>
          </div>

          <div class="space-y-3">
            ${a.items.length ? a.items.map(it => {
              const isGoogle = Number(it.user_id || 0) > 0 || Boolean(it.reporter_email);
              const contactVal = it.reporter_contact || '';
              const emailVal = it.reporter_email || (contactVal.includes('@') ? contactVal : '');
              const hasPendingNotify = !it.user_notified_at && (it.status === 'fixed' || it.status === 'rejected' || (it.status === 'in_progress' && String(it.admin_note || '').trim() !== ''));
              return `
              <div class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm space-y-3">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-xs font-mono font-bold text-muted">#${it.id}</span>
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${stColors[it.status] || 'bg-ivory text-muted'}">${stLabels[it.status] || it.status}</span>
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ivory text-ink">${esc(it.category || 'Інше')}</span>
                      <span class="text-xs text-muted">${esc(it.created_at || '')}</span>
                    </div>
                    <p class="font-semibold text-sm text-ink">
                      ${esc(it.person_label || '—')}
                      <span class="text-xs font-normal text-muted">(${typeLab[it.entry_type] || it.entry_type} #${esc(it.entry_id)})</span>
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <button type="button" data-open-rep-type="${esc(it.entry_type)}" data-open-rep-id="${esc(it.entry_id)}" class="open-rep-card-btn px-2.5 py-1 rounded-lg bg-parchment border border-borderwarm text-xs font-semibold text-burgundy hover:border-burgundy">Відкрити картку →</button>
                    <select data-rep-id="${it.id}" class="rep-status-select px-2.5 py-1 rounded-lg border border-borderwarm bg-white text-xs font-semibold">
                      ${['new', 'in_progress', 'fixed', 'rejected'].map(st => `<option value="${st}" ${it.status === st ? 'selected' : ''}>${stLabels[st]}</option>`).join('')}
                    </select>
                  </div>
                </div>

                <!-- Хто повідомив -->
                <div class="flex flex-wrap items-center gap-2 text-xs text-muted bg-ivory/60 border border-borderwarm/60 rounded-xl px-3 py-2">
                  ${isGoogle
                    ? `${it.reporter_picture ? `<img src="${esc(it.reporter_picture)}" alt="" class="w-5 h-5 rounded-full object-cover border border-borderwarm" referrerpolicy="no-referrer" />` : `<span class="w-5 h-5 rounded-full bg-sage text-white text-[11px] font-bold flex items-center justify-center">${esc((it.reporter_name || it.reporter_email || 'G')[0].toUpperCase())}</span>`}
                       <span class="px-1.5 py-0.5 rounded-md bg-sageLight text-sage text-[11px] font-semibold">Google</span>
                       <strong class="text-ink">${esc(it.reporter_name || 'Користувач Google')}</strong>
                       ${emailVal ? `<a href="mailto:${esc(emailVal)}?subject=${encodeURIComponent('Щодо звернення #' + it.id + ' на kamiankavoloska.org')}" class="text-burgundy hover:underline">${esc(emailVal)}</a>` : ''}
                       ${contactVal && contactVal !== emailVal ? `<span>· ${esc(contactVal)}</span>` : ''}`
                    : (it.reporter_name || contactVal
                        ? `<span class="px-1.5 py-0.5 rounded-md bg-ochreLight text-ochre text-[11px] font-semibold">Гість</span>
                           <strong class="text-ink">${esc(it.reporter_name || 'Відвідувач')}</strong>
                           ${contactVal ? (contactVal.includes('@') ? `<a href="mailto:${esc(contactVal)}?subject=${encodeURIComponent('Щодо звернення #' + it.id + ' на kamiankavoloska.org')}" class="text-burgundy hover:underline">${esc(contactVal)}</a>` : `<span>· ${esc(contactVal)}</span>`) : ''}`
                        : `<span class="px-1.5 py-0.5 rounded-md bg-white border border-borderwarm text-muted text-[11px] font-semibold">Анонім</span>
                           <span>Відвідувач без входу</span>`)
                  }
                  ${it.reporter_token ? `<span class="ml-auto text-[10.5px] text-muted/80" title="Користувач отримає спливаюче сповіщення у своєму браузері">🔔 Сповіщення активне</span>` : (!isGoogle ? `<span class="ml-auto text-[10.5px] text-muted/60">Старе звернення (без токена)</span>` : '')}
                </div>

                <p class="text-sm text-ink bg-parchment/60 border border-borderwarm/70 rounded-xl p-3 whitespace-pre-wrap">${esc(it.message || '')}</p>

                <!-- Відповідь адміністратора / закриття тікета -->
                <div class="rounded-xl border border-borderwarm/80 bg-white p-3 space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <label for="rep-note-${it.id}" class="text-xs font-semibold text-ink flex items-center gap-1.5">
                      <i data-lucide="message-square-reply" class="w-3.5 h-3.5 text-burgundy"></i>
                      Відповідь користувачу (коментар до тікета)
                    </label>
                    <div class="flex flex-wrap items-center gap-1.5">
                      ${it.user_notified_at ? `<span class="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-sageLight text-sage">✓ Переглянуто (${esc(it.user_notified_at)})</span>` : ''}
                      ${hasPendingNotify ? `<span class="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-ochreLight text-ochre">⏳ Очікує показу користувачу</span>` : ''}
                    </div>
                  </div>
                  <textarea id="rep-note-${it.id}" data-rep-id="${it.id}" rows="5" placeholder="Опишіть, що виправлено або чому зміни не внесено — користувач побачить цей текст при наступному візиті..." class="rep-note-input w-full min-h-[120px] resize-y px-3 py-2 rounded-xl border border-borderwarm bg-parchment/30 text-xs sm:text-sm focus:outline-none focus:border-burgundy focus:bg-white">${esc(it.admin_note || '')}</textarea>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap gap-1">
                      <button type="button" data-rep-id="${it.id}" data-tpl="Виправлено в базі даних. Дякуємо за уважність і допомогу!" data-tpl-st="fixed" class="rep-tpl-btn px-2 py-1 rounded-lg bg-sageLight/70 text-sage text-[11px] font-semibold hover:bg-sage hover:text-white transition-colors">✓ Виправлено</button>
                      <button type="button" data-rep-id="${it.id}" data-tpl="Перевірили за оригіналом метрики — запис відповідає архівному документу, тому залишили без змін." data-tpl-st="rejected" class="rep-tpl-btn px-2 py-1 rounded-lg bg-ivory text-muted text-[11px] font-semibold hover:bg-ink hover:text-white transition-colors">Не підтверджено</button>
                      <button type="button" data-rep-id="${it.id}" data-tpl="Взяли в роботу, перевіряємо архівні скани. Повідомимо після уточнення." data-tpl-st="in_progress" class="rep-tpl-btn px-2 py-1 rounded-lg bg-ochreLight/70 text-ochre text-[11px] font-semibold hover:bg-ochre hover:text-white transition-colors">У роботі</button>
                    </div>
                    <button type="button" data-rep-id="${it.id}" class="rep-save-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90">
                      <i data-lucide="send" class="w-3.5 h-3.5"></i>Зберегти і сповістити
                    </button>
                  </div>
                </div>
              </div>
              `;
            }).join('') : `<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${(a.status || 'new') === 'new' ? 'Нових повідомлень про помилки, які очікують розгляду, наразі немає.' : 'Повідомлень у вибраному статусі поки немає.'}</div>`}
          </div>
          `))))))))))}
            </div>
          </div>
        </div>
      `;
    }

    function getFbBookmarkletHref() {
      const origin = (window.location.origin && window.location.origin.startsWith('http'))
        ? window.location.origin
        : 'https://kamiankavoloska.org';
      const code = `(function(){
        var ORIGIN='${origin}';
        var seen={};var posts=[];
        function cleanUrl(u){
          try{var p=new URL(u,location.origin);if(p.searchParams.has('comment_id')||p.searchParams.has('reply_comment_id'))return '';var k=new URLSearchParams();['story_fbid','id','fbid','multi_permalinks'].forEach(function(x){if(p.searchParams.has(x))k.set(x,p.searchParams.get(x));});p.search=k.toString()?'?'+k.toString():'';p.hash='';return p.toString().replace(/\\/+$/,'');}catch(e){return '';}
        }
        function grabText(el){
          var msgs=el.querySelectorAll('[data-ad-preview="message"],[data-ad-comet-preview="message"]');
          var out=[];
          if(msgs.length){msgs.forEach(function(m){var t=(m.innerText||'').trim();if(t)out.push(t);});}
          if(!out.length){
            var dirs=el.querySelectorAll('div[dir="auto"]');
            dirs.forEach(function(d){
              if(d.closest('[role="article"]')!==el)return;
              var t=(d.innerText||'').trim();
              if(t.length>=25&&!/^(Подобається|Коментувати|Поділитися|Like|Comment|Share|Відповісти)$/i.test(t))out.push(t);
            });
          }
          return out.join(' ').replace(/\\s+/g,' ').trim().slice(0,700);
        }
        var arts=Array.prototype.slice.call(document.querySelectorAll('[role="article"]'));
        arts.forEach(function(art){
          if(art.parentElement&&art.parentElement.closest('[role="article"]'))return;
          var links=art.querySelectorAll('a[href*="/posts/"],a[href*="/permalink/"],a[href*="story_fbid"],a[href*="pfbid"]');
          var bestUrl='';
          for(var i=0;i<links.length;i++){
            var cu=cleanUrl(links[i].href);
            if(cu&&cu.indexOf('facebook.com')!==-1){bestUrl=cu;break;}
          }
          if(!bestUrl&&/\\/(posts|permalink)\\/|story_fbid|pfbid/.test(location.href))bestUrl=cleanUrl(location.href);
          var txt=grabText(art);
          if(txt.length<30)return;
          var key=bestUrl||txt.slice(0,80);
          if(seen[key])return;
          seen[key]=1;
          posts.push({url:bestUrl||cleanUrl(location.href),text:txt});
        });
        if(!posts.length){
          var sel=(window.getSelection&&window.getSelection().toString()||'').trim();
          if(sel.length>=25)posts.push({url:cleanUrl(location.href),text:sel.slice(0,700)});
        }
        if(!posts.length){
          alert('Не знайдено видимих постів на сторінці. Прокрутіть стрічку групи Facebook трохи вниз або виділіть текст посту і натисніть закладку ще раз.');
          return;
        }
        posts=posts.slice(0,20);
        var jsonStr=JSON.stringify({kv_fb_import:1,posts:posts});
        try{navigator.clipboard&&navigator.clipboard.writeText(jsonStr);}catch(e){}
        function toB64Url(s){
          var bytes=new TextEncoder().encode(s);
          var bin='';
          for(var i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
          return btoa(bin).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
        }
        var encoded=toB64Url(jsonStr);
        while(encoded.length>28000&&posts.length>1){
          posts.pop();
          encoded=toB64Url(JSON.stringify({kv_fb_import:1,posts:posts}));
        }
        var b=document.createElement('div');
        b.style.cssText='position:fixed;top:16px;right:16px;z-index:2147483647;background:#2F5D50;color:#F8F5EE;padding:12px 16px;border-radius:12px;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.35);max-width:340px;';
        b.textContent='Зібрано постів: '+posts.length+'. Відкриваю ШІ-розбір в адмінці...';
        document.body.appendChild(b);
        setTimeout(function(){b.remove();},3500);
        window.open(ORIGIN+'/#/admin/fb-import?d='+encoded,'_blank');
      })();`;
      return 'javascript:' + encodeURIComponent(code.replace(/\n\s+/g, ' '));
    }

    async function runFbTopicsAiAnalyze(payload) {
      const a = state.admin;
      if (!isStaff()) return;
      a.fbImportLastPayload = payload;
      a.fbImportLoading = true;
      a.fbImportProgress = '';
      a.fbImportError = '';
      a.fbImportWaiting = false;
      a.fbImportCandidates = [];
      a.fbImportStats = null;

      const rerender = () => {
        if (state.route === 'admin') {
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        }
      };

      // Розпаковуємо пости (якщо прийшов масив або JSON з буфера) і ріжемо по 5 штук, щоб кожен ШІ-запит летів за 2–5 сек
      let postsList = Array.isArray(payload?.posts) ? payload.posts : null;
      if (!postsList && payload?.rawText) {
        const rt = String(payload.rawText || '').trim();
        if (rt.startsWith('{') || rt.startsWith('[')) {
          try {
            const j = JSON.parse(rt);
            if (Array.isArray(j?.posts)) postsList = j.posts;
            else if (Array.isArray(j)) postsList = j;
          } catch (_) {}
        }
      }

      const batches = [];
      if (postsList && postsList.length > 5) {
        for (let i = 0; i < postsList.length; i += 5) {
          batches.push({ posts: postsList.slice(i, i + 5) });
        }
      } else {
        batches.push(postsList ? { posts: postsList } : payload);
      }

      let totalAnalyzed = 0, totalSkipped = 0, totalIgnored = 0, lastMsg = '';
      const errors = [];
      rerender();

      try {
        for (let bi = 0; bi < batches.length; bi++) {
          a.fbImportProgress = batches.length > 1
            ? `ШІ аналізує пачку ${bi + 1} із ${batches.length}...`
            : 'ШІ аналізує зібрані пости...';
          rerender();
          try {
            const res = await apiPost('admin/fb-topics/analyze', batches[bi], { 'X-Admin-Key': a.key });
            const newCands = (res.candidates || []).map((c, i) => ({ ...c, _checked: true, _cid: Date.now() + bi * 100 + i }));
            a.fbImportCandidates = a.fbImportCandidates.concat(newCands);
            totalAnalyzed += Number(res.analyzedCount || 0);
            totalSkipped += Number(res.skippedDuplicates || 0);
            totalIgnored += Number(res.ignoredCount || 0);
            if (res.message) lastMsg = res.message;
            a.fbImportStats = {
              analyzedCount: totalAnalyzed,
              skippedDuplicates: totalSkipped,
              ignoredCount: totalIgnored,
              message: totalAnalyzed ? '' : lastMsg
            };
          } catch (err) {
            errors.push(err.message || 'Помилка ШІ-аналізу');
          }
        }
        a.fbImportPendingPosts = [];
        if (errors.length && !a.fbImportCandidates.length) {
          a.fbImportError = errors[0];
          showToast(a.fbImportError);
        } else if (errors.length) {
          a.fbImportError = `Частина постів не обробилась (${errors[0]}), але вже знайдено ${a.fbImportCandidates.length} тем нижче.`;
        } else if (a.fbImportCandidates.length) {
          showToast(`ШІ виділив ${a.fbImportCandidates.length} родових тем — перевірте і збережіть`);
        } else {
          showToast(lastMsg || 'Нових родових тем не знайдено');
        }
      } finally {
        a.fbImportLoading = false;
        a.fbImportProgress = '';
        rerender();
      }
    }


    function renderAdminPersonsHtml() {
      const a = state.admin;
      const edits = a.personEdits || [];
      const counts = a.personEditCounts || { all: 0, pending: 0, approved: 0, rejected: 0 };
      const stCur = a.personEditStatus || 'pending';
      const filteredEdits = stCur === 'all' ? edits : edits.filter(x => x.status === stCur);
      const persons = a.personsList || [];

      const fieldLabels = {
        name: "Ім'я", surname: 'Прізвище', maiden_surname: 'Дівоче прізвище', patronymic: 'По батькові',
        gender: 'Стать', village: 'Село', house: 'Буд. №', birth_date: 'Дата нар.', baptism_date: 'Дата хрещ.',
        death_date: 'Дата смерті', birth_year: 'Рік нар.', death_year: 'Рік смерті',
        is_birth_approx: 'Орієнтовно (~)', bio_note: 'Біографічна нотатка'
      };
      const stBadge = {
        pending: 'bg-ochreLight text-ochre',
        approved: 'bg-sageLight text-sage',
        rejected: 'bg-ivory text-muted'
      };
      const stLabel = { pending: 'Очікує', approved: 'Схвалено', rejected: 'Відхилено' };

      return `
        <div class="space-y-5">
          <!-- 1. Черга правок карток осіб -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 space-y-4 shadow-sm">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 class="font-serif text-xl font-bold text-ink flex items-center gap-2"><i data-lucide="file-edit" class="w-5 h-5 text-burgundy"></i>Правки карток осіб на модерації</h2>
                <p class="text-xs text-muted">Пропозиції користувачів щодо редагування полів канонічних осіб.</p>
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${[['pending', `Очікують (${counts.pending})`], ['approved', `Схвалені (${counts.approved})`], ['rejected', `Відхилені (${counts.rejected})`], ['all', `Усі (${counts.all})`]].map(([k, lab]) => `
                  <button type="button" data-pe-st="${k}" class="admin-pe-st-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-borderwarm ${stCur === k ? 'pill-active' : 'bg-parchment text-ink hover:border-burgundy'}">${lab}</button>
                `).join('')}
              </div>
            </div>
            ${!filteredEdits.length ? `
              <div class="rounded-xl border border-dashed border-borderwarm bg-parchment/40 p-6 text-center text-xs text-muted">${stCur === 'pending' ? 'Нових правок карток осіб, які очікують модерації, наразі немає.' : 'Правок карток у вибраному статусі немає.'}</div>
            ` : `
              <div class="space-y-3">
                ${filteredEdits.map(it => {
                  const changes = it.changes || {};
                  const entries = Object.entries(changes);
                  return `
                    <div class="rounded-xl border border-borderwarm p-4 bg-parchment/25 space-y-2.5">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${stBadge[it.status] || 'bg-ivory text-muted'}">${stLabel[it.status] || esc(it.status)}</span>
                          <a href="#/profile/person/${encodeURIComponent(it.person_id)}" class="font-serif font-bold text-sm text-burgundy hover:underline">Особа #${esc(it.person_id)}: ${esc((it.person_name || '') + ' ' + (it.person_surname || ''))}</a>
                          <span class="text-[11px] text-muted">· від ${esc(it.submitted_by_name || 'Користувач')} · ${esc((it.created_at || '').slice(0, 16))}</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-1.5">
                          ${it.status !== 'approved' ? `<button type="button" data-pe-id="${it.id}" data-pe-act="approve" class="admin-pe-act-btn px-3 py-1 rounded-lg bg-sage text-white text-xs font-semibold hover:bg-sage/90">Схвалити</button>` : ''}
                          ${it.status !== 'rejected' ? `<button type="button" data-pe-id="${it.id}" data-pe-act="reject" class="admin-pe-act-btn px-3 py-1 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy">Відхилити</button>` : ''}
                          <button type="button" data-pe-id="${it.id}" data-pe-act="delete" class="admin-pe-act-btn px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100">Видалити</button>
                        </div>
                      </div>
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs bg-white rounded-lg border border-borderwarm/70 p-2.5">
                        ${entries.map(([k, v]) => `<div><span class="font-semibold text-muted">${esc(fieldLabels[k] || k)}:</span> <span class="text-ink font-medium">${esc(String(v ?? '—'))}</span></div>`).join('')}
                      </div>
                      ${it.note ? `<p class="text-xs text-ink/80"><span class="font-semibold text-muted">Коментар:</span> ${esc(it.note)}</p>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </section>

          ${(a.personSourcesPending && a.personSourcesPending.length) ? `
          <section class="bg-white rounded-2xl border border-ochre/40 p-5 space-y-3 shadow-sm">
            <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2"><i data-lucide="link-2" class="w-4 h-4 text-burgundy"></i>Запити на прив’язку записів (${a.personSourcesPending.length})</h3>
            <div class="space-y-2">
              ${a.personSourcesPending.map(ps => `
                <div class="rounded-xl border border-borderwarm bg-parchment/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div class="space-y-0.5 min-w-0">
                    <p class="font-semibold text-ink">
                      <a href="#/profile/person/${esc(ps.person_id)}" class="text-burgundy hover:underline">${esc((ps.person_name || '') + ' ' + (ps.person_surname || ''))} #${esc(ps.person_id)}</a>
                      ← <span class="font-mono">${esc(ps.entry_type)} #${esc(ps.entry_id)}</span>${ps.entry_role && ps.entry_role !== 'subject' ? ` (${esc(ps.entry_role)})` : ''}
                    </p>
                    ${ps.willMergeFromPersonId ? `<p class="text-[11px] font-semibold text-ochre">⚡ При схваленні автоматично об’єднає Особу #${esc(ps.willMergeFromPersonId)} (${esc(ps.willMergeFromLabel || '')}) → #${esc(ps.person_id)}</p>` : ''}
                    <p class="text-[11px] text-muted">Автор: ${esc(ps.user_name || ps.user_email || 'користувач')}</p>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    ${ps.willMergeFromPersonId ? `<button type="button" data-cmp-src="${esc(ps.willMergeFromPersonId)}" data-cmp-tgt="${esc(ps.person_id)}" data-cmp-ps-id="${esc(ps.id)}" class="admin-cmp-persons-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-burgundy/40 bg-white text-burgundy font-semibold hover:bg-burgundyLight transition-colors"><i data-lucide="columns-2" class="w-3.5 h-3.5"></i>Порівняти</button>` : ''}
                    <button type="button" data-ps-id="${esc(ps.id)}" data-ps-act="approve" class="admin-ps-act-btn px-3 py-1.5 rounded-lg bg-sage text-white font-semibold hover:opacity-90">Схвалити${ps.willMergeFromPersonId ? ' і злити' : ''}</button>
                    <button type="button" data-ps-id="${esc(ps.id)}" data-ps-act="reject" class="admin-ps-act-btn px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-muted hover:text-red-700 font-semibold">Відхилити</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>
          ` : ''}

          <!-- 1в. Події життя на модерації (GEDCOM та користувачі) -->
          ${(() => {
            const evC = a.personEventsCounts || { all: 0, pending: 0, approved: 0, rejected: 0 };
            const evSt = a.peEvStatus || 'pending';
            const evTp = a.peEvType || 'all';
            const evTpC = a.peEvTypeCounts || { all: 0, death: 0, marriage: 0, birth: 0 };
            const evTier = a.peEvTier || 'all';
            const evSort = a.peEvSort || 'default';
            const evTierC = a.peEvTierCounts || { all: 0, green: 0, yellow: 0, red: 0, dup_metric: 0 };
            const evList = a.personEvents || [];
            const evPage = Number(a.peEvPage || 1);
            const evTotalPages = Number(a.peEvTotalPages || 1);
            const evTotal = Number(a.peEvTotal || evList.length);
            const selMap = a.peEvSelected || {};
            const selCount = evList.filter(e => selMap[e.id]).length;
            const aiMap = a.peEvAiResults || {};
            const aiCandidates = evList.filter(e => e.triage === 'yellow' || e.triage === 'red');
            const aiUnchecked = aiCandidates.filter(e => !aiMap[e.id]);
            const aiCheckedCnt = aiCandidates.length - aiUnchecked.length;
            const aiCandidatesCount = aiCandidates.length;
            const conflictsCnt = Math.max(0, Number(evTierC.red || 0) - Number(evTierC.dup_metric || 0));
            const evTypeMeta = {
              birth: { label: 'Народження', cls: 'bg-sageLight text-sage' },
              baptism: { label: 'Хрещення', cls: 'bg-sageLight text-sage' },
              marriage: { label: 'Шлюб', cls: 'bg-ochreLight text-ochre' },
              death: { label: 'Смерть', cls: 'bg-burgundyLight text-burgundy' },
              burial: { label: 'Поховання', cls: 'bg-burgundyLight text-burgundy' },
              migration: { label: 'Еміграція', cls: 'bg-parchment text-ink' },
              other: { label: 'Подія', cls: 'bg-ivory text-muted' }
            };
            const stBadgeEv = {
              pending: 'bg-ochreLight text-ochre',
              approved: 'bg-sageLight text-sage',
              rejected: 'bg-ivory text-muted'
            };
            const stLabelEv = { pending: 'Очікує', approved: 'Схвалено', rejected: 'Відхилено' };
            const triageMeta = {
              green: { label: 'Надійна', dot: '🟢', border: 'border-l-emerald-500', badge: 'bg-emerald-50 text-emerald-800 border border-emerald-200', addBox: 'bg-emerald-50/60 border-emerald-200/80', addTitle: 'text-emerald-900' },
              yellow: { label: 'Перевірити', dot: '🟡', border: 'border-l-amber-500', badge: 'bg-amber-50 text-amber-900 border border-amber-200', addBox: 'bg-amber-50/50 border-amber-200/80', addTitle: 'text-amber-900' },
              red: { label: 'Дубль / Конфлікт', dot: '🔴', border: 'border-l-red-500', badge: 'bg-red-50 text-red-800 border border-red-200', addBox: 'bg-red-50/50 border-red-200/80', addTitle: 'text-red-900' }
            };
            return `
            <section class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 space-y-3.5 shadow-sm">
              <div class="flex flex-wrap items-start justify-between gap-2.5">
                <div>
                  <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2"><i data-lucide="calendar-clock" class="w-4 h-4 text-burgundy"></i>Події життя на модерації (${evC.pending} очікують / ${evC.all} всього)</h3>
                  <p class="text-xs text-muted mt-0.5">Світлофор автоматично розділяє події на надійні (після 1938 або уточнення), архівні для перевірки (≤1938) та дублі/конфлікти з наявними метриками.</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${[['pending', `Очікують (${evC.pending})`], ['approved', `Схвалені (${evC.approved})`], ['rejected', `Відхилені (${evC.rejected})`], ['all', `Усі (${evC.all})`]].map(([k, lab]) => `
                    <button type="button" data-peev-st="${k}" class="admin-peev-st-btn px-2.5 py-1 rounded-lg text-xs font-semibold border border-borderwarm ${evSt === k ? 'pill-active' : 'bg-white text-ink hover:border-burgundy'}">${lab}</button>
                  `).join('')}
                </div>
              </div>

              <!-- Фільтри за типом події та рівнем світлофора -->
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-borderwarm/50">
                <div class="flex flex-wrap items-center gap-1.5 text-xs">
                  <span class="text-muted font-medium mr-0.5">Тип:</span>
                  ${[
                    ['all', `Усі (${evTpC.all || 0})`],
                    ['death', `Смерть (${evTpC.death || 0})`],
                    ['marriage', `Шлюб (${evTpC.marriage || 0})`],
                    ...(evTpC.birth ? [['birth', `Народження (${evTpC.birth})`]] : [])
                  ].map(([k, lab]) => `
                    <button type="button" data-peev-tp="${k}" class="admin-peev-tp-btn px-2.5 py-1 rounded-full font-semibold border border-borderwarm ${evTp === k ? 'bg-burgundy text-white border-burgundy' : 'bg-parchment/50 text-ink hover:border-burgundy'}">${lab}</button>
                  `).join('')}
                </div>
                <div class="flex flex-wrap items-center gap-1.5 text-xs">
                  <span class="text-muted font-medium mr-0.5">Світлофор:</span>
                  ${[
                    ['all', `Усі (${evTierC.all || 0})`, 'bg-ink text-white border-ink', 'bg-white text-ink hover:border-ink'],
                    ['green', `🟢 Надійні (${evTierC.green || 0})`, 'bg-emerald-700 text-white border-emerald-700', 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:border-emerald-500'],
                    ['yellow', `🟡 Перевірити (${evTierC.yellow || 0})`, 'bg-amber-600 text-white border-amber-600', 'bg-amber-50 text-amber-900 border-amber-200 hover:border-amber-500'],
                    ['red', `🔴 Дублі/Конфлікти (${evTierC.red || 0})`, 'bg-red-700 text-white border-red-700', 'bg-red-50 text-red-900 border-red-200 hover:border-red-500']
                  ].map(([k, lab, actCls, inactCls]) => `
                    <button type="button" data-peev-tier="${k}" class="admin-peev-tier-btn px-2.5 py-1 rounded-full font-semibold border transition-colors ${evTier === k ? actCls : inactCls}">${lab}</button>
                  `).join('')}
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-xs">
                <span class="text-muted font-medium mr-0.5">Сортування:</span>
                ${[
                  ['default', 'За датою (новіші)'],
                  ['score_desc', 'Ймовірність ↓ (100% → 0%)'],
                  ['score_asc', 'Ймовірність ↑ (0% → 100%)']
                ].map(([k, lab]) => `
                  <button type="button" data-peev-sort="${k}" class="admin-peev-sort-btn px-2.5 py-1 rounded-full font-semibold border border-borderwarm transition-colors ${evSort === k ? 'bg-burgundy text-white border-burgundy' : 'bg-parchment/50 text-ink hover:border-burgundy'}">${lab}</button>
                `).join('')}
              </div>

              <!-- Швидкі пакетні дії модератора -->
              ${evSt === 'pending' && (evTierC.green > 0 || evTierC.dup_metric > 0 || aiCandidatesCount > 0) ? `
                <div class="flex flex-wrap items-center gap-2 rounded-xl border border-burgundy/20 bg-parchment/50 px-3.5 py-2.5 text-xs">
                  <span class="font-semibold text-ink mr-1">Швидка модерація:</span>
                  ${evTierC.green > 0 ? `<button type="button" id="admin-peev-approve-green" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-colors">🟢 Схвалити всі ${evTierC.green} надійних подій</button>` : ''}
                  ${evTierC.dup_metric > 0 ? `<button type="button" id="admin-peev-reject-dups" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 transition-colors">🔴 Відхилити ${evTierC.dup_metric} чистих дублів метрик${conflictsCnt > 0 ? ` (${conflictsCnt} конфліктів лишаться)` : ''}</button>` : ''}
                  ${aiUnchecked.length > 0 ? `<button type="button" id="admin-peev-ai-check" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-burgundy/40 bg-white text-burgundy font-semibold hover:bg-burgundyLight transition-colors disabled:opacity-50" ${a.peEvAiLoading ? 'disabled' : ''}><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>${a.peEvAiLoading ? 'ШІ перевіряє...' : `ШІ-перевірка: ${aiCheckedCnt > 0 ? 'наступні' : 'перші'} ${Math.min(15, aiUnchecked.length)} із ${aiUnchecked.length} на сторінці${aiCheckedCnt > 0 ? ` (перевірено ${aiCheckedCnt})` : ''}`}</button>` : (aiCandidatesCount > 0 ? `<span class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">✓ Усі ${aiCandidatesCount} 🟡/🔴 карток на сторінці перевірено ШІ</span>` : '')}
                  <button type="button" id="admin-export-corrections-btn" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-ink hover:border-burgundy hover:text-burgundy font-semibold transition-colors ml-auto" title="Завантажити CSV з усіма виправленнями індексації для перенесення в Google Sheets">📥 Виправлення для Sheets (CSV)</button>
                </div>
              ` : ''}

              ${evList.length ? `
                <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-borderwarm/80 bg-parchment/30 px-3 py-2 text-xs">
                  <label class="inline-flex items-center gap-2 cursor-pointer font-semibold text-ink">
                    <input type="checkbox" id="admin-peev-check-all" class="accent-burgundy" ${evList.length && selCount === evList.length ? 'checked' : ''} />
                    Обрати всі на сторінці (${selCount}/${evList.length})
                  </label>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" id="admin-peev-batch-approve" class="px-3 py-1.5 rounded-lg bg-sage text-white font-semibold hover:opacity-90 disabled:opacity-40" ${selCount ? '' : 'disabled'}>Схвалити обрані (${selCount})</button>
                    <button type="button" id="admin-peev-batch-reject" class="px-3 py-1.5 rounded-lg border border-borderwarm bg-white text-ink hover:border-red-500 hover:text-red-700 font-semibold disabled:opacity-40" ${selCount ? '' : 'disabled'}>Відхилити обрані (${selCount})</button>
                    ${evC.pending > 0 && evSt === 'pending' && evTier === 'all' ? `<button type="button" id="admin-peev-approve-all-pending" class="px-3 py-1.5 rounded-lg border border-burgundy/35 bg-white text-burgundy font-semibold hover:bg-burgundyLight">${evTp === 'all' ? `Схвалити всі (${evC.pending})` : `Схвалити всі — ${(evTypeMeta[evTp]?.label || evTp)} (${evTpC[evTp] || 0})`}</button>` : ''}
                  </div>
                </div>
                <div class="space-y-3">
                  ${evList.map(ev => {
                    const tm = evTypeMeta[ev.event_type] || evTypeMeta.other;
                    const trM = triageMeta[ev.triage] || triageMeta.yellow;
                    const pName = [ev.person_name, ev.person_surname].filter(Boolean).join(' ').trim() || `Особа #${ev.person_id}`;
                    const isGed = String(ev.source_entry_type || '').toLowerCase() === 'gedcom';
                    const activeHint = (state.admin.manualMetricHints && state.admin.manualMetricHints[ev.id]) || ev.metric_hint || null;
                    const isManualHint = Boolean(state.admin.manualMetricHints && state.admin.manualMetricHints[ev.id]);
                    const existingArr = Array.isArray(ev.diff_existing) ? ev.diff_existing : [];
                    const addsArr = Array.isArray(ev.diff_adds) ? ev.diff_adds : [];
                    const ai = aiMap[ev.id];
                    const aiCls = ai ? (ai.verdict === 'approve' ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : (ai.verdict === 'reject' ? 'bg-red-50 border-red-300 text-red-900' : 'bg-amber-50 border-amber-300 text-amber-900')) : '';
                    const aiLab = ai ? (ai.verdict === 'approve' ? '✅ ШІ радить: Схвалити' : (ai.verdict === 'reject' ? '❌ ШІ радить: Відхилити' : '⚠️ ШІ радить: Перевірити вручну')) : '';
                    return `
                      <article class="rounded-2xl border border-borderwarm border-l-4 ${trM.border} bg-white shadow-sm overflow-hidden text-xs">
                        <!-- ЗОНА 1: Чиста шапка (Хто + 2 бейджі + ШІ/Відхилити) -->
                        <div class="px-4 py-3 bg-parchment/60 border-b border-borderwarm flex flex-wrap items-center justify-between gap-2.5">
                          <div class="flex flex-wrap items-center gap-2 min-w-0">
                            <input type="checkbox" data-peev-chk="${ev.id}" class="admin-peev-chk accent-burgundy shrink-0" ${selMap[ev.id] ? 'checked' : ''} />
                            <a href="#/profile/person/${esc(ev.person_id)}" target="_blank" rel="noopener" class="font-serif text-sm font-bold text-ink hover:text-burgundy inline-flex items-center gap-1">${esc(pName)} <span class="font-mono text-[11px] font-normal text-muted">#${esc(ev.person_id)}</span><i data-lucide="external-link" class="w-3 h-3 text-muted"></i></a>
                            ${ev.person_village ? `<span class="text-[11.5px] text-muted">· ${esc(ev.person_village)}${ev.person_house ? `, буд. №${esc(ev.person_house)}` : ''}</span>` : ''}
                            <span class="px-2 py-0.5 rounded-full font-semibold text-[11px] ${tm.cls}">${tm.label}${ev.event_year ? ` ${esc(ev.event_year)}` : (ev.inferred_marriage_year ? ` ~${esc(ev.inferred_marriage_year)}` : '')}</span>
                            ${(() => {
                              const sc = ev.match_context && ev.match_context.score ? Number(ev.match_context.score) : null;
                              const rsList = Array.isArray(ev.match_context?.reasons) ? ev.match_context.reasons.filter(Boolean) : [];
                              const triLab = ev.triage_code === 'dup_metric' ? 'Дубль метрики'
                                : (ev.triage_code === 'conflict_year' ? 'Конфлікт року'
                                : (ev.triage_code === 'conflict_child' ? 'Конфлікт з дітьми'
                                : (ev.triage_code === 'conflict_marriage' ? 'Смерть раніше шлюбу' : '')));
                              const pillCls = ev.triage === 'red' || (sc !== null && sc < 75)
                                ? 'bg-red-50 text-red-800 border-red-200'
                                : (ev.triage === 'green' || (sc !== null && sc >= 90)
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-900 border-amber-200');
                              const tipText = [
                                ev.triage_reason || '',
                                rsList.length ? 'Збіги: ' + rsList.join(' · ') : ''
                              ].filter(Boolean).join(' | ');
                              return `<span class="px-2.5 py-0.5 rounded-full font-bold text-[11px] border cursor-help ${pillCls}" title="${esc(tipText)}">${triLab ? `${esc(triLab)}${sc !== null ? ' · ' : ''}` : ''}${sc !== null ? `${sc}%` : trM.label}</span>`;
                            })()}
                            ${ev.status !== 'pending' ? `<span class="px-2 py-0.5 rounded-full font-semibold text-[11px] ${stBadgeEv[ev.status] || 'bg-ivory text-muted'}">${stLabelEv[ev.status] || esc(ev.status)}</span>` : ''}
                          </div>
                          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button type="button" data-deep-ev="${ev.id}" data-deep-pid="${ev.person_id}" data-deep-dup="${activeHint && activeHint.hint_person_id ? activeHint.hint_person_id : ''}" class="admin-peev-deep-ai-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-purple-700 to-burgundy text-white font-semibold hover:opacity-90 shadow-xs" ${(state.admin.deepAiLoading && state.admin.deepAiLoading[ev.id]) ? 'disabled' : ''}><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>${(state.admin.deepAiResults && state.admin.deepAiResults[ev.id]) ? 'Оновити ШІ' : 'ШІ-перевірка'}</button>
                            ${ev.status !== 'rejected' ? `<button type="button" data-peev-id="${ev.id}" data-peev-act="reject" class="admin-peev-act-btn px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-muted hover:text-red-700 hover:border-red-300 font-semibold">Відхилити</button>` : ''}
                            <button type="button" data-peev-id="${ev.id}" data-peev-act="delete" class="admin-peev-act-btn p-1.5 rounded-lg border border-borderwarm bg-white text-muted hover:text-red-700" title="Видалити"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                          </div>
                        </div>

                        <!-- ЗОНА 2: Таблиця порівняння «Портал ↔ GEDCOM» зі сканами та «✂️ Відділити» -->
                        <div class="p-3.5 space-y-3">
                        ${ev.match_context ? (() => {
                          const mc = ev.match_context;
                          const normCmp = (s) => String(s || '').toLowerCase().replace(/[’'`"ʼ()]/g, '').replace(/ї/g, 'і').replace(/є/g, 'е').replace(/\s+/g, ' ').trim();
                          const firstTok = (s) => normCmp(s).split(/[\s,]+/)[0] || '';
                          const extractYr = (s) => { const m = String(s || '').match(/(1[7-9]\d{2}|20[0-2]\d)/); return m ? Number(m[1]) : null; };

                          // Birth comparison + direct scan button
                          const pBirthDate = ev.person_birth_date || (ev.person_birth_year ? String(ev.person_birth_year) : '');
                          const pBirthPlace = [ev.person_village, ev.person_house ? `буд. №${ev.person_house}` : ''].filter(Boolean).join(', ');
                          const pBirthStr = [pBirthDate, pBirthPlace].filter(Boolean).join(' · ');
                          const gBirthStr = [mc.gedBirthDate, mc.gedBirthPlace].filter(Boolean).join(' · ');
                          const pBY = ev.person_birth_year ? Number(ev.person_birth_year) : extractYr(pBirthDate);
                          const gBY = extractYr(mc.gedBirthDate);
                          let birthSt = '<span class="text-muted font-semibold text-[11px]">⚪ Контекст</span>';
                          let birthRowCls = '';
                          if (pBirthDate && mc.gedBirthDate && normCmp(pBirthDate) === normCmp(mc.gedBirthDate)) {
                            birthSt = '<span class="text-emerald-700 font-bold text-[11px]">🟢 Точний збіг</span>';
                          } else if (pBY && gBY) {
                            const dy = Math.abs(pBY - gBY);
                            if (dy === 0) birthSt = '<span class="text-emerald-700 font-bold text-[11px]">🟢 Збіг року</span>';
                            else if (dy <= 2) birthSt = `<span class="text-amber-700 font-bold text-[11px]">🟡 ±${dy} р.</span>`;
                            else { birthSt = `<span class="text-red-700 font-bold text-[11px]">🔴 Різниця ${dy} р.</span>`; birthRowCls = 'row-diff'; }
                          }
                          const bScanBtn = ev.portal_birth_scan_url
                            ? ` <a href="${esc(ev.portal_birth_scan_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 ml-1 px-1.5 py-0.5 rounded border border-borderwarm bg-parchment hover:bg-ivory text-[10.5px] font-semibold text-ink no-underline">📄 Скан</a>`
                            : '';

                          // Parents comparison
                          const pParents = ev.portal_parents || '';
                          const gParents = [mc.gedFather, mc.gedMother].filter(Boolean).join(' та ');
                          let parSt = '<span class="text-muted font-semibold text-[11px]">⚪ Контекст GEDCOM</span>';
                          let parRowCls = '';
                          if (pParents && gParents) {
                            const pf = firstTok(ev.portal_father || pParents.split(' та ')[0]);
                            const gf = firstTok(mc.gedFather);
                            const pm = firstTok(ev.portal_mother || (pParents.split(' та ')[1] || ''));
                            const gm = firstTok(mc.gedMother);
                            const fOk = !pf || !gf || pf.slice(0, 3) === gf.slice(0, 3);
                            const mOk = !pm || !gm || pm.slice(0, 3) === gm.slice(0, 3);
                            if (fOk && mOk) parSt = '<span class="text-emerald-700 font-bold text-[11px]">🟢 Збіг</span>';
                            else if (!mOk && fOk) { parSt = '<span class="text-red-700 font-bold text-[11px]">🔴 Інша мати</span>'; parRowCls = 'row-diff'; }
                            else if (!fOk && mOk) { parSt = '<span class="text-red-700 font-bold text-[11px]">🔴 Інший батько</span>'; parRowCls = 'row-diff'; }
                            else { parSt = '<span class="text-red-700 font-bold text-[11px]">🔴 Інші батьки</span>'; parRowCls = 'row-diff'; }
                          } else if (pParents && !gParents) {
                            parSt = '<span class="text-muted font-semibold text-[11px]">⚪ Лише на порталі</span>';
                          }

                          // Spouses / Marriages comparison + direct scan & detach buttons
                          const pMarrItems = Array.isArray(ev.portal_marriages_items) ? ev.portal_marriages_items : [];
                          const pSpouse = ev.portal_marriages_text || '';
                          const gSpouse = mc.gedSpouse || '';
                          let spSt = '<span class="text-muted font-semibold text-[11px]">⚪ Контекст GEDCOM</span>';
                          let spRowCls = '';
                          if (ev.triage_code === 'conflict_marriage') {
                            spSt = '<span class="text-red-700 font-bold text-[11px]">🔴 Конфлікт</span>';
                            spRowCls = 'row-diff';
                          } else if (pSpouse && gSpouse) {
                            const gTok = firstTok(gSpouse);
                            spSt = (gTok && normCmp(pSpouse).includes(gTok.slice(0, 3)))
                              ? '<span class="text-emerald-700 font-bold text-[11px]">🟢 Збіг</span>'
                              : '<span class="text-amber-700 font-bold text-[11px]">🟡 Перевірити</span>';
                          } else if (pSpouse && !gSpouse) {
                            spSt = '<span class="text-muted font-semibold text-[11px]">⚪ Лише на порталі</span>';
                          }
                          const pSpouseHtml = pMarrItems.length
                            ? pMarrItems.map(m => {
                                const mScan = m.scan_url ? `<a href="${esc(m.scan_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-borderwarm bg-parchment hover:bg-ivory text-[10.5px] font-semibold text-ink no-underline">📄 Скан</a>` : '';
                                const mDet = `<button type="button" data-detach-pid="${ev.person_id}" data-detach-type="marriage" data-detach-eid="${esc(m.id)}" data-detach-ev="${ev.id}" data-detach-lbl="${esc('Шлюб ' + (m.date || m.year || '') + (m.spouse ? ' (' + m.spouse + ')' : ''))}" class="admin-detach-src-btn inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-red-200 bg-white hover:bg-red-50 text-[10.5px] font-semibold text-burgundy">✂️ Відділити</button>`;
                                return `<div class="flex flex-wrap items-center gap-1.5">${esc(m.text)}${m.age ? ` <span class="text-muted">(вік ${esc(m.age)})</span>` : ''} ${mScan} ${mDet}</div>`;
                              }).join('')
                            : (pSpouse ? esc(pSpouse) : '');

                          // Graves row (if any) with photo & detach buttons
                          const pGraveItems = Array.isArray(ev.portal_graves_items) ? ev.portal_graves_items : [];
                          const pGraveHtml = pGraveItems.length
                            ? pGraveItems.map(g => {
                                const gPhoto = g.photo_url ? `<a href="${esc(g.photo_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-borderwarm bg-parchment hover:bg-ivory text-[10.5px] font-semibold text-ink no-underline">📷 Фото</a>` : '';
                                const gDet = `<button type="button" data-detach-pid="${ev.person_id}" data-detach-type="grave" data-detach-eid="${esc(g.id)}" data-detach-ev="${ev.id}" data-detach-lbl="${esc('Пам’ятник #' + g.id + ' (' + g.label + ')')}" class="admin-detach-src-btn inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-red-200 bg-white hover:bg-red-50 text-[10.5px] font-semibold text-burgundy">✂️ Відділити</button>`;
                                return `<div class="flex flex-wrap items-center gap-1.5">${esc(g.label)} ${gPhoto} ${gDet}</div>`;
                              }).join('')
                            : '';

                          // Children & Siblings comparison
                          const pChildList = Array.isArray(ev.portal_children_list) ? ev.portal_children_list : [];
                          const pChildStr = pChildList.length ? pChildList.join(', ') : (ev.portal_children_text || '');
                          const gChildList = Array.isArray(mc.gedChildren) ? mc.gedChildren.filter(Boolean) : [];
                          const gChildStr = gChildList.join(', ');
                          let chSt = '<span class="text-muted font-semibold text-[11px]">⚪ Контекст GEDCOM</span>';
                          let chRowCls = '';
                          if (ev.triage_code === 'conflict_child') {
                            chSt = `<span class="text-red-700 font-bold text-[11px]">🔴 Дитина у ${esc(ev.portal_children_max_year || '')}</span>`;
                            chRowCls = 'row-diff';
                          } else if (pChildList.length && gChildList.length) {
                            const pSet = new Set(pChildList.map(x => firstTok(x).slice(0, 3)).filter(Boolean));
                            const shared = gChildList.filter(x => pSet.has(firstTok(x).slice(0, 3))).length;
                            chSt = shared ? `<span class="text-emerald-700 font-bold text-[11px]">🟢 ${shared} спільн.</span>` : '<span class="text-amber-700 font-bold text-[11px]">🟡 Різні імена</span>';
                          } else if (pChildStr && !gChildStr) {
                            chSt = '<span class="text-muted font-semibold text-[11px]">⚪ Лише на порталі</span>';
                          }

                          const pSibList = Array.isArray(ev.portal_siblings_list) ? ev.portal_siblings_list : [];
                          const gSibList = Array.isArray(mc.gedSiblings) ? mc.gedSiblings.filter(Boolean) : [];
                          const pSibStr = pSibList.join(', ');
                          const gSibStr = gSibList.join(', ');
                          let sibSt = '<span class="text-muted font-semibold text-[11px]">⚪ Контекст GEDCOM</span>';
                          if (pSibList.length && gSibList.length) {
                            const pSet = new Set(pSibList.map(x => firstTok(x).slice(0, 3)).filter(Boolean));
                            const shared = gSibList.filter(x => pSet.has(firstTok(x).slice(0, 3))).length;
                            sibSt = shared ? `<span class="text-emerald-700 font-bold text-[11px]">🟢 ${shared} спільн.</span>` : '<span class="text-muted font-semibold text-[11px]">⚪ Контекст</span>';
                          } else if (pSibStr && !gSibStr) {
                            sibSt = '<span class="text-muted font-semibold text-[11px]">⚪ Лише на порталі</span>';
                          }

                          // Proposed event row + death scan/detach if portal already has death metric
                          const evLabelNew = ev.event_type === 'death' ? 'Смерть (нове)' : (ev.event_type === 'marriage' ? 'Шлюб (нове)' : `${tm.label} (нове)`);
                          const pDeathItems = Array.isArray(ev.portal_deaths_items) ? ev.portal_deaths_items : [];
                          const dScanHtml = ev.event_type === 'death' && pDeathItems.length
                            ? pDeathItems.map(d => {
                                const ds = d.scan_url ? `<a href="${esc(d.scan_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-0.5 ml-1 px-1.5 py-0.5 rounded border border-borderwarm bg-parchment hover:bg-ivory text-[10.5px] font-semibold text-ink no-underline">📄 Скан</a>` : '';
                                const dd = `<button type="button" data-detach-pid="${ev.person_id}" data-detach-type="death" data-detach-eid="${esc(d.id)}" data-detach-ev="${ev.id}" data-detach-lbl="${esc('Смерть ' + (d.date || d.year || ''))}" class="admin-detach-src-btn inline-flex items-center gap-0.5 ml-1 px-1.5 py-0.5 rounded border border-red-200 bg-white hover:bg-red-50 text-[10.5px] font-semibold text-burgundy">✂️ Відділити</button>`;
                                return `${ds}${dd}`;
                              }).join('')
                            : '';
                          const pCurEv = ev.event_type === 'death'
                            ? (ev.person_death_date || ev.person_death_year ? `${ev.person_death_date || ev.person_death_year}${ev.has_death_src ? ' (є метрика)' : ''}` : '')
                            : (ev.event_type === 'marriage' ? (ev.portal_marriages_text || '') : '');
                          const evMarrDateDisp = ev.event_date || (ev.event_year ? String(ev.event_year) : (ev.inferred_marriage_year ? String(ev.inferred_marriage_year) : ''));
                          const evMarrSpDisp = ev.event_type === 'marriage' ? (ev.spouse_name || '') : '';
                          const gNewEv = [evMarrDateDisp, ev.place, ev.house ? `буд. №${ev.house}` : '', evMarrSpDisp].filter(Boolean).join(' · ') || addsArr.join('; ');
                          const isRedConflict = ev.triage === 'red';
                          const emptyHtml = '<span class="text-muted/60 italic">немає даних</span>';

                          return `
                            <div class="rounded-lg border border-borderwarm overflow-hidden">
                              <table class="kv-ev-cmp">
                                <thead>
                                  <tr>
                                    <th>Поле</th>
                                    <th>Зараз на порталі (зі сканами)</th>
                                    <th>У файлі GEDCOM</th>
                                    <th style="text-align:right">Статус</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  ${pBirthStr || gBirthStr ? `<tr class="${birthRowCls}">
                                    <td class="col-field">Народження</td>
                                    <td class="col-portal">${pBirthStr ? `${esc(pBirthStr)}${bScanBtn}` : emptyHtml}</td>
                                    <td class="col-ged">${gBirthStr ? esc(gBirthStr) : emptyHtml}</td>
                                    <td class="col-st">${birthSt}</td>
                                  </tr>` : ''}
                                  ${pParents || gParents ? `<tr class="${parRowCls}">
                                    <td class="col-field">Батьки</td>
                                    <td class="col-portal">${pParents ? esc(pParents) : emptyHtml}</td>
                                    <td class="col-ged">${gParents ? esc(gParents) : emptyHtml}</td>
                                    <td class="col-st">${parSt}</td>
                                  </tr>` : ''}
                                  ${pSpouseHtml || gSpouse ? `<tr class="${spRowCls}">
                                    <td class="col-field">Подружжя</td>
                                    <td class="col-portal">${pSpouseHtml || emptyHtml}</td>
                                    <td class="col-ged">${(() => {
                                      if (!gSpouse) return emptyHtml;
                                      const parts = String(gSpouse).split(/;\s*/).filter(Boolean);
                                      if (parts.length <= 1 || ev.status !== 'pending') return esc(gSpouse);
                                      const pMarrItems = Array.isArray(ev.portal_marriages_items) ? ev.portal_marriages_items : [];
                                      const pMarrTxtNorm = normCmp(ev.portal_marriages_text || '');
                                      return parts.map(part => {
                                        const ym = part.match(/(1[7-9]\d{2}|20[0-2]\d)/);
                                        const yrP = ym ? Number(ym[1]) : 0;
                                        const cleanSp = part.replace(/\s*\([^)]*\)\s*$/g, '').trim();
                                        const cleanNorm = normCmp(cleanSp);
                                        const isCurrent = ev.event_type === 'marriage' && (
                                          (yrP && ev.event_year && Math.abs(yrP - Number(ev.event_year)) <= 1)
                                          || (cleanNorm && ev.spouse_name && cleanNorm === normCmp(ev.spouse_name))
                                        );
                                        const alreadyOnPortal = Boolean(
                                          (cleanNorm && pMarrTxtNorm && pMarrTxtNorm.includes(cleanNorm))
                                          || pMarrItems.some(pm => {
                                            const pmSp = normCmp(pm.spouse || '');
                                            const pmYr = Number(pm.year || 0);
                                            if (cleanNorm && pmSp && (pmSp.includes(cleanNorm) || cleanNorm.includes(pmSp))) return true;
                                            if (yrP && pmYr && Math.abs(yrP - pmYr) <= 1 && cleanNorm && pmSp) {
                                              const t1 = cleanNorm.split(' ')[0];
                                              const t2 = pmSp.split(' ')[0];
                                              if (t1 && t2 && t1.slice(0, 3) === t2.slice(0, 3)) return true;
                                            }
                                            return false;
                                          })
                                        );
                                        const qBtn = (!isCurrent && !alreadyOnPortal)
                                          ? ` <button type="button" data-qem-ev="${ev.id}" data-qem-sp="${esc(cleanSp)}" data-qem-yr="${yrP || ''}" class="admin-queue-extra-marr-btn inline-flex items-center px-1.5 py-0.5 rounded border border-burgundy/40 bg-white hover:bg-burgundy hover:text-white text-[10px] font-semibold text-burgundy transition-colors">+ В чергу</button>`
                                          : '';
                                        return `<div class="flex flex-wrap items-center gap-1">${esc(part)}${qBtn}</div>`;
                                      }).join('');
                                    })()}</td>
                                    <td class="col-st">${spSt}</td>
                                  </tr>` : ''}
                                  ${pGraveHtml ? `<tr>
                                    <td class="col-field">Пам’ятник</td>
                                    <td class="col-portal">${pGraveHtml}</td>
                                    <td class="col-ged">${emptyHtml}</td>
                                    <td class="col-st"><span class="text-muted font-semibold text-[11px]">⚪ Портал</span></td>
                                  </tr>` : ''}
                                  ${pChildStr || gChildStr ? `<tr class="${chRowCls}">
                                    <td class="col-field">Діти</td>
                                    <td class="col-portal">${pChildStr ? esc(pChildStr) : emptyHtml}</td>
                                    <td class="col-ged">${gChildStr ? esc(gChildStr) : emptyHtml}</td>
                                    <td class="col-st">${chSt}</td>
                                  </tr>` : ''}
                                  ${pSibStr || gSibStr ? `<tr>
                                    <td class="col-field">Брати / сестри</td>
                                    <td class="col-portal">${pSibStr ? esc(pSibStr) : emptyHtml}</td>
                                    <td class="col-ged">${gSibStr ? esc(gSibStr) : emptyHtml}</td>
                                    <td class="col-st">${sibSt}</td>
                                  </tr>` : ''}
                                  <tr class="${isRedConflict ? 'row-diff' : 'row-add'}">
                                    <td class="col-field">${esc(evLabelNew)}</td>
                                    <td class="col-portal">${pCurEv ? `${esc(pCurEv)}${dScanHtml}` : emptyHtml}</td>
                                    <td class="col-ged">${isRedConflict ? '⚠ ' : '+ '}${esc(gNewEv)}</td>
                                    <td class="col-st">${isRedConflict ? '<span class="text-red-700 font-bold text-[11px]">🔴 Суперечить</span>' : '<span class="text-amber-700 font-bold text-[11px]">🟡 Додасться</span>'}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          `;
                        })() : `
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div class="rounded-lg border border-borderwarm/80 bg-parchment/35 p-2.5 space-y-1">
                            <div class="text-[10.5px] font-bold uppercase tracking-wide text-muted">Зараз на порталі</div>
                            <ul class="space-y-0.5 text-[11.5px] text-ink/90">
                              ${existingArr.map(line => `<li class="flex items-start gap-1.5"><span class="text-muted">•</span><span>${esc(line)}</span></li>`).join('')}
                            </ul>
                          </div>
                          <div class="rounded-lg border ${trM.addBox} p-2.5 space-y-1">
                            <div class="text-[10.5px] font-bold uppercase tracking-wide ${trM.addTitle}">Що додасться після схвалення</div>
                            <ul class="space-y-0.5 text-[11.5px] font-medium text-ink">
                              ${addsArr.map(line => `<li>${esc(line)}</li>`).join('')}
                            </ul>
                          </div>
                        </div>
                        `}

                        ${renderDeepAiReportHtml(state.admin.deepAiResults && state.admin.deepAiResults[ev.id], `ev:${ev.id}`, Boolean(state.admin.deepAiLoading && state.admin.deepAiLoading[ev.id]))}

                        <!-- ЗОНА 3: Єдиний блок «Рішення» (План дій АБО Метрика АБО Схвалити + згорнуте редагування) -->
                        ${(() => {
                          const moreMap = state.admin.peEvMoreOpen || (state.admin.peEvMoreOpen = {});
                          const editMap = state.admin.peEvEditOpen || (state.admin.peEvEditOpen = {});
                          const doneSteps = state.admin.peEvDoneSteps || (state.admin.peEvDoneSteps = {});
                          const aiPlan = state.admin.deepAiResults && state.admin.deepAiResults[ev.id] && Array.isArray(state.admin.deepAiResults[ev.id].action_plan) && state.admin.deepAiResults[ev.id].action_plan.length
                            ? state.admin.deepAiResults[ev.id].action_plan : null;
                          const plan = aiPlan || (Array.isArray(ev.action_plan) && ev.action_plan.length ? ev.action_plan : null);

                          // On-demand manual marriage edit drawer (collapsed by default!)
                          let marrDrawerHtml = '';
                          if (ev.status === 'pending' && ev.event_type === 'marriage' && editMap[ev.id]) {
                            const drafts = state.admin.peEvMarriageDrafts || (state.admin.peEvMarriageDrafts = {});
                            const dr = drafts[ev.id] || {
                              event_date: ev.event_date || (ev.event_year ? String(ev.event_year) : (ev.inferred_marriage_year ? String(ev.inferred_marriage_year) : '')),
                              place: ev.place || '',
                              spouse_name: ev.spouse_name || '',
                              spouse_person_id: ev.spouse_person_id || null,
                              spouse_linked: ev.spouse_linked || null,
                              pickerOpen: false
                            };
                            drafts[ev.id] = dr;
                            const spLk = dr.spouse_linked;
                            const spBadge = dr.spouse_person_id
                              ? `<div class="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                                   <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 font-semibold">✓ Прив’язано: ${esc(spLk ? `${spLk.name || ''} ${spLk.surname || ''}`.trim() : (dr.spouse_name || 'Особа'))} #${esc(dr.spouse_person_id)}</span>
                                   <button type="button" data-sp-pick="${ev.id}" class="admin-sp-pick-toggle px-2 py-0.5 rounded-md bg-white border border-borderwarm text-[10.5px] font-semibold text-ink hover:border-burgundy">Змінити</button>
                                   <button type="button" data-sp-clear="${ev.id}" class="admin-sp-clear-btn px-2 py-0.5 rounded-md bg-white border border-borderwarm text-[10.5px] font-semibold text-muted hover:text-red-700">Залишити текстом</button>
                                 </div>`
                              : `<div class="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                                   <span class="px-2 py-0.5 rounded-full bg-parchment border border-borderwarm text-muted font-medium">Не прив’язано до картки</span>
                                   <button type="button" data-sp-pick="${ev.id}" class="admin-sp-pick-toggle inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-burgundy/40 text-[11px] font-semibold text-burgundy hover:bg-burgundy hover:text-white transition-colors"><i data-lucide="user-search" class="w-3.5 h-3.5"></i>Обрати особу в базі</button>
                                 </div>`;
                            marrDrawerHtml = `
                              <div class="mt-2.5 rounded-xl border border-burgundy/20 bg-parchment/45 px-3 py-2.5 space-y-2 text-[11.5px]" data-marr-panel="${ev.id}">
                                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <label class="block"><span class="text-[10.5px] font-bold uppercase text-muted">Дата / рік шлюбу</span><input type="text" data-md-ev="${ev.id}" data-md-field="event_date" value="${esc(dr.event_date)}" placeholder="16.06.1850 або 1850" class="admin-marr-draft-inp mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2.5 py-1.5 text-xs focus:border-burgundy focus:outline-none"></label>
                                  <label class="block"><span class="text-[10.5px] font-bold uppercase text-muted">Місце</span><input type="text" data-md-ev="${ev.id}" data-md-field="place" value="${esc(dr.place)}" placeholder="Кам'янка Волоська" class="admin-marr-draft-inp mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2.5 py-1.5 text-xs focus:border-burgundy focus:outline-none"></label>
                                  <label class="block"><span class="text-[10.5px] font-bold uppercase text-muted">Подружжя (ПІБ)</span><input type="text" data-md-ev="${ev.id}" data-md-field="spouse_name" value="${esc(dr.spouse_name)}" placeholder="Ім'я Прізвище" class="admin-marr-draft-inp mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2.5 py-1.5 text-xs focus:border-burgundy focus:outline-none"></label>
                                </div>
                                <div class="pt-0.5">${spBadge}</div>
                                ${dr.pickerOpen ? `
                                  <div class="rounded-lg border border-borderwarm bg-white p-2.5 space-y-2" id="admin-sp-picker-${ev.id}">
                                    <div class="flex gap-1.5">
                                      <input type="text" id="admin-sp-q-${ev.id}" value="${esc(dr.spouse_name || '')}" placeholder="Прізвище та ім’я подружжя..." class="flex-1 rounded-lg border border-borderwarm px-2.5 py-1.5 text-xs focus:border-burgundy focus:outline-none">
                                      <button type="button" data-sp-run="${ev.id}" class="admin-sp-search-run px-3 py-1.5 rounded-lg bg-burgundy text-white text-xs font-semibold hover:bg-burgundyHover">Шукати</button>
                                    </div>
                                    <div id="admin-sp-res-${ev.id}" class="space-y-1.5 max-h-52 overflow-y-auto text-xs text-muted">Натисніть «Шукати», щоб побачити кандидатів із бази...</div>
                                  </div>
                                ` : ''}
                              </div>
                            `;
                          }

                          if (plan && ev.status === 'pending') {
                            const remSteps = plan.filter(s => !doneSteps[s.id]);
                            const isMoreOpen = Boolean(moreMap[ev.id]);
                            return `
                              <div class="rounded-xl border border-amber-200 bg-ochreLight/55 p-3 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                  <span class="font-bold text-ink text-xs">Рекомендований план дій</span>
                                  ${remSteps.length > 1 && !plan.some(s => s.type === 'move_event_to_new_person') ? `<button type="button" data-plan-all-ev="${ev.id}" class="admin-plan-all-btn px-3 py-1.5 rounded-lg bg-burgundy text-white font-semibold hover:opacity-90">⚡ Виконати весь план (${remSteps.length})</button>` : ''}
                                </div>
                                <div class="space-y-1.5">
                                  ${plan.map((s, idx) => {
                                    const isDone = Boolean(doneSteps[s.id]);
                                    return `
                                      <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 border ${isDone ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-borderwarm'}">
                                        <span class="${isDone ? 'text-emerald-800 line-through' : 'text-ink font-medium'}">${idx + 1}. ${esc(s.label)}</span>
                                        ${isDone
                                          ? '<span class="text-[11px] font-bold text-emerald-700">✓ Виконано</span>'
                                          : `<button type="button" data-plan-ev="${ev.id}" data-plan-step="${esc(s.id)}" class="admin-plan-step-btn px-3 py-1 rounded-lg bg-sage text-white font-semibold hover:opacity-90">Виконати</button>`}
                                      </div>
                                    `;
                                  }).join('')}
                                </div>
                                <div class="pt-2 border-t border-amber-200/70">
                                  <button type="button" data-more-ev="${ev.id}" class="admin-peev-more-toggle text-[11.5px] font-medium text-muted hover:text-ink">${isMoreOpen ? '▾ Сховати інші варіанти' : '▸ Інші варіанти (порівняти, лише GEDCOM, інша метрика, редагування)'}</button>
                                  ${isMoreOpen ? `
                                    <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                                      ${activeHint?.scan_url ? `<a href="${esc(activeHint.scan_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm font-semibold text-ink hover:bg-ivory no-underline">📄 Скан метрики</a>` : ''}
                                      ${activeHint?.hint_person_id ? `<button type="button" data-cmp-src="${esc(activeHint.hint_person_id)}" data-cmp-tgt="${esc(ev.person_id)}" data-cmp-ev-id="${ev.id}" class="admin-cmp-persons-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-burgundy/40 font-semibold text-burgundy hover:bg-burgundyLight">Порівняти картки</button>` : ''}
                                      <button type="button" data-peev-id="${ev.id}" data-peev-act="approve" class="admin-peev-act-btn px-3 py-1.5 rounded-lg border border-sage bg-white text-sage font-semibold hover:bg-sage hover:text-white transition-colors">✓ Додати лише з GEDCOM</button>
                                      ${(ev.event_type === 'death' || ev.event_type === 'marriage') ? `<button type="button" data-search-ev="${ev.id}" class="admin-peev-search-metric-btn px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm font-semibold text-ink hover:border-burgundy">🔍 Шукати іншу метрику</button>` : ''}
                                      ${ev.event_type === 'marriage' ? `<button type="button" data-edit-ev="${ev.id}" class="admin-peev-edit-toggle px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm font-semibold text-ink hover:border-burgundy">✏️ ${editMap[ev.id] ? 'Сховати поля' : 'Редагувати вручну'}</button>` : ''}
                                    </div>
                                  ` : ''}
                                </div>
                              </div>
                              ${marrDrawerHtml}
                            `;
                          }

                          if (activeHint) {
                            const isMoreOpen = Boolean(moreMap[ev.id]);
                            return `
                              <div class="rounded-xl border border-amber-200 bg-ochreLight/50 p-3 space-y-2.5 text-[11.5px]">
                                ${activeHint.unbridged_warning && activeHint.hint_person_id ? `
                                  <div class="rounded-lg px-2.5 py-1.5 bg-red-50 border border-red-200 text-red-900 text-[11px]">⚠️ <strong>Можливий тезка:</strong> зв’язок між #${esc(activeHint.hint_person_id)} та #${esc(ev.person_id)} не доведений — перевірте скан або «Порівняти».</div>
                                ` : ''}
                                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <div class="space-y-0.5 min-w-0">
                                    <div class="text-[10.5px] font-bold uppercase tracking-wide text-ochre">${isManualHint ? 'Обрана метрика з архіву' : 'Знайдено метрику в архіві'}</div>
                                    <div class="font-semibold text-ink">${esc(activeHint.label)} ${activeHint.hint_person_id ? `<a href="#/profile/person/${esc(activeHint.hint_person_id)}" target="_blank" rel="noopener" class="text-burgundy hover:underline font-normal">· Особа #${esc(activeHint.hint_person_id)} ↗</a>` : ''}</div>
                                  </div>
                                  <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                                    ${activeHint.scan_url ? `<a href="${esc(activeHint.scan_url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm font-semibold text-ink hover:bg-ivory no-underline">📄 Скан</a>` : ''}
                                    ${activeHint.hint_person_id ? `<button type="button" data-cmp-src="${esc(activeHint.hint_person_id)}" data-cmp-tgt="${esc(ev.person_id)}" data-cmp-ev-id="${ev.id}" class="admin-cmp-persons-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-burgundy/40 font-semibold text-burgundy hover:bg-burgundyLight">Порівняти</button>` : ''}
                                    <button type="button" data-lm-ev="${ev.id}" data-lm-pid="${ev.person_id}" data-lm-type="${esc(activeHint.entry_type)}" data-lm-eid="${esc(activeHint.entry_id)}" data-lm-role="${esc(activeHint.entry_role || 'subject')}" data-lm-merge="${activeHint.hint_person_id ? '1' : '0'}" class="admin-peev-link-metric-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-burgundy text-white font-semibold hover:bg-burgundyHover">🔗 Приєднати${activeHint.hint_person_id ? ' і злити' : ''}</button>
                                  </div>
                                </div>
                                <div class="pt-2 border-t border-amber-200/70">
                                  <button type="button" data-more-ev="${ev.id}" class="admin-peev-more-toggle text-[11.5px] font-medium text-muted hover:text-ink">${isMoreOpen ? '▾ Сховати інші варіанти' : '▸ Інші варіанти (додати лише з GEDCOM, інша метрика, редагування)'}</button>
                                  ${isMoreOpen ? `
                                    <div class="mt-2 flex flex-wrap items-center gap-1.5">
                                      ${ev.status !== 'approved' ? `<button type="button" data-peev-id="${ev.id}" data-peev-act="approve" class="admin-peev-act-btn px-3 py-1.5 rounded-lg border border-sage bg-white text-sage font-semibold hover:bg-sage hover:text-white transition-colors">✓ Додати лише з GEDCOM</button>` : ''}
                                      ${ev.status === 'pending' && (ev.event_type === 'death' || ev.event_type === 'marriage') ? `<button type="button" data-search-ev="${ev.id}" class="admin-peev-search-metric-btn px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm font-semibold text-ink hover:border-burgundy">🔍 Шукати іншу метрику</button>` : ''}
                                      ${ev.status === 'pending' && ev.event_type === 'marriage' ? `<button type="button" data-edit-ev="${ev.id}" class="admin-peev-edit-toggle px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm font-semibold text-ink hover:border-burgundy">✏️ ${editMap[ev.id] ? 'Сховати поля' : 'Редагувати вручну'}</button>` : ''}
                                    </div>
                                  ` : ''}
                                </div>
                              </div>
                              ${marrDrawerHtml}
                            `;
                          }

                          if (ev.status === 'pending') {
                            return `
                              <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div class="flex flex-wrap items-center gap-1.5">
                                  ${(ev.event_type === 'death' || ev.event_type === 'marriage') ? `<button type="button" data-search-ev="${ev.id}" class="admin-peev-search-metric-btn px-2.5 py-1.5 rounded-lg bg-parchment border border-borderwarm text-ink font-semibold hover:border-burgundy">🔍 Знайти метрику в архіві</button>` : ''}
                                  ${ev.event_type === 'marriage' ? `<button type="button" data-edit-ev="${ev.id}" class="admin-peev-edit-toggle px-2.5 py-1.5 rounded-lg bg-white border border-borderwarm text-ink font-semibold hover:border-burgundy">✏️ ${editMap[ev.id] ? 'Сховати поля' : 'Редагувати'}</button>` : ''}
                                </div>
                                <button type="button" data-peev-id="${ev.id}" data-peev-act="approve" class="admin-peev-act-btn px-4 py-1.5 rounded-lg bg-sage text-white font-semibold hover:opacity-90">✓ Схвалити</button>
                              </div>
                              ${marrDrawerHtml}
                            `;
                          }
                          return '';
                        })()}

                        ${ai ? `
                          <div class="rounded-lg border px-3 py-2 text-[11.5px] ${aiCls}">
                            <span class="font-bold">${aiLab}:</span> ${esc(ai.reason || '')}
                          </div>
                        ` : ''}

                        <div class="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted pt-1 border-t border-borderwarm/50">
                          <span>#${ev.id} · ${esc(ev.author_name || ev.author_email || 'користувач')} · ${esc(String(ev.created_at || '').slice(0, 16))}</span>
                          ${ev.description && !isGed ? `<span class="truncate max-w-md" title="${esc(ev.description)}">${esc(ev.description)}</span>` : ''}
                        </div>
                        </div>
                      </article>
                    `;
                  }).join('')}
                </div>
                ${evTotalPages > 1 ? `
                  <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-borderwarm/60 text-xs text-muted">
                    <span>Сторінка <strong class="text-ink">${evPage}</strong> з <strong class="text-ink">${evTotalPages}</strong> · всього у фільтрі: <strong class="text-ink">${evTotal}</strong></span>
                    <div class="flex items-center gap-1.5">
                      <button type="button" id="admin-peev-prev" class="px-3 py-1.5 rounded-lg border border-borderwarm bg-white font-semibold text-ink hover:border-burgundy disabled:opacity-40" ${evPage <= 1 ? 'disabled' : ''}>← Попередня</button>
                      <button type="button" id="admin-peev-next" class="px-3 py-1.5 rounded-lg border border-borderwarm bg-white font-semibold text-ink hover:border-burgundy disabled:opacity-40" ${evPage >= evTotalPages ? 'disabled' : ''}>Наступна →</button>
                    </div>
                  </div>
                ` : ''}
              ` : `<div class="rounded-xl border border-dashed border-borderwarm bg-parchment/40 p-6 text-center text-xs text-muted">${(a.peEvStatus || 'pending') === 'pending' ? 'Нових подій життя, які очікують модерації, наразі немає.' : 'Подій життя у вибраному фільтрі немає.'}</div>`}
            </section>
            `;
          })()}
        </div>
      `;
    }

    function renderAdminDedupHtml() {
      const a = state.admin;
      return `
        <div class="space-y-5">
          <!-- 1. Автоматична дедуплікація всіх подій (v25.71: 11 правил + якорі ~1850) -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 space-y-3 shadow-sm">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 class="font-serif text-lg font-bold text-ink">${esc(tr('Автоматична дедуплікація карток', 'Automatic Record Deduplication', 'Automatyczna deduplikacja kart'))}</h3>
                <p class="text-xs text-muted">${esc(tr('Гарантовані правила об’єднання дублів і незв’язаних подій (народження, шлюби, смерті, пам’ятники) через безпечний механізм злиття.', 'High-confidence rules for merging duplicates and unlinked events (births, marriages, deaths, graves) via safe canonical merging.', 'Pewne reguły łączenia duplikatów i niepowiązanych zdarzeń (urodzenia, małżeństwa, zgony, nagrobki) przez bezpieczne scalanie.'))}</p>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 whitespace-nowrap">v25.83 · 14 ${esc(tr('правил · GEDCOM/примітки + точні дати + блок-лист', 'rules · GEDCOM/notes + exact dates + blocklist', 'reguł · GEDCOM/notatki + dokładne daty + blokady'))}</span>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-ink">
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-d1" type="checkbox" ${(a.dedupRules?.d1 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>D1</strong>: ${esc(tr('точні дублі за повною датою смерті + село + буд. №', 'exact duplicates by full death date + village + house #', 'dokładne duplikaty po pełnej dacie zgonu + wsi + nr domu'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-d2" type="checkbox" ${(a.dedupRules?.d2 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>D2</strong>: ${esc(tr('смерті заміжніх жінок за прізвищем чоловіка (село + буд. № чоловіка, вік ±3 р., строго 1-до-1)', 'married women’s deaths under husband’s surname (husband’s village + house #, age ±3y, strict 1-to-1)', 'zgony zamężnych kobiet pod nazwiskiem męża (wieś + nr domu męża, wiek ±3 l., ściśle 1-do-1)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-b1" type="checkbox" ${(a.dedupRules?.b1 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>B1</strong>: ${esc(tr('дитячі смерті (0–15 р.) → народження (село + буд. №, ±1 р.)', 'child deaths (0–15y) → birth (village + house #, ±1y)', 'zgony dzieci (0–15 l.) → urodzenie (wieś + nr domu, ±1 r.)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-m3" type="checkbox" ${(a.dedupRules?.m3 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>M3</strong>: ${esc(tr('шлюб без народження → народження (обидва батьки ±5 р. або буд. № ±2 р.)', 'marriage without birth → birth (both parents ±5y or house # ±2y)', 'małżeństwo bez urodzenia → urodzenie (oboje rodzice ±5 l. lub nr domu ±2 l.)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-b2" type="checkbox" ${(a.dedupRules?.b2 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>B2</strong>: ${esc(tr('дорослі смерті (>15 р.) → народження (село + буд. №, ±2 р.)', 'adult deaths (>15y) → birth (village + house #, ±2y)', 'zgony dorosłych (>15 l.) → urodzenie (wieś + nr domu, ±2 l.)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-m1a" type="checkbox" ${(a.dedupRules?.m1a ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>М1-А</strong>: ${esc(tr('повторні шлюби за збігом обох батьків (±5 р.)', 'remarriages matching both parents (±5y)', 'ponowne małżeństwa zgodne po obojgu rodzicach (±5 l.)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-m1b" type="checkbox" ${(a.dedupRules?.m1b ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>М1-Б</strong>: ${esc(tr('повторні шлюби за селом + буд. № (±3 р., без конфлікту батьків)', 'remarriages by village + house # (±3y, no parent conflict)', 'ponowne małżeństwa po wsi + nr domu (±3 l., bez konfliktu rodziców)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-m2" type="checkbox" ${(a.dedupRules?.m2 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>М2</strong>: ${esc(tr('смерті з приміткою про подружжя → одружена особа', 'deaths with spouse note → married person', 'zgony z adnotacją o małżonku → osoba zamężna/żonata'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-g1" type="checkbox" ${(a.dedupRules?.g1 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>G1</strong>: ${esc(tr('пам’ятник → картка особи (точна дата або обидва роки + по батькові)', 'grave → person (exact date or both years + patronymic)', 'nagrobek → osoba (dokładna data lub oba lata + patronimik)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-g2" type="checkbox" ${(a.dedupRules?.g2 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>G2</strong>: ${esc(tr('дублі пам’ятників (однакові дати на цвинтарі, без конфлікту по батькові)', 'duplicate graves (same dates at cemetery, no patronymic conflict)', 'duplikaty nagrobków (te same daty na cmentarzu)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-cm1" type="checkbox" ${(a.dedupRules?.cm1 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>CM1</strong>: ${esc(tr('акти ДАЛО · РАЦС → картка особи (точна дата нар. або рік ±3 + батько)', 'DALO civil marriage acts → person card (exact birth date or ±3y + father)', 'akty DALO · USC → karta osoby (dokładna data ur. lub ±3 l. + ojciec)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-b0" type="checkbox" ${(a.dedupRules?.b0 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>B0</strong>: ${esc(tr('точні дублі народжень (повна дата + буд. №, без близнюків)', 'exact duplicate births (full date + house #, excluding twins)', 'dokładne duplikaty urodzeń (pełna data + nr domu, bez bliźniąt)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-e1" type="checkbox" ${(a.dedupRules?.e1 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>E1</strong>: ${esc(tr('метрика смерті → картка зі схваленою GEDCOM/ручною подією смерті (1-до-1)', 'death metric → card with approved GEDCOM/manual death event (1-to-1)', 'akt zgonu → karta z zatwierdzonym zdarzeniem zgonu GEDCOM/ręcznym (1-do-1)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-e2" type="checkbox" ${(a.dedupRules?.e2 ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>E2</strong>: ${esc(tr('смерть заміжньої особи → GEDCOM/ручний шлюб або зв’язок spouse_of (1-до-1)', 'married person’s death → GEDCOM/manual marriage or spouse_of link (1-to-1)', 'zgon osoby zamężnej → małżeństwo GEDCOM/ręczne lub relacja spouse_of (1-do-1)'))}</span>
              </label>
              <label class="inline-flex items-start gap-1.5 cursor-pointer">
                <input id="admin-dedup-b1n" type="checkbox" ${(a.dedupRules?.b1n ?? true) ? 'checked' : ''} class="mt-0.5 rounded border-borderwarm text-burgundy">
                <span><strong>B1N</strong>: ${esc(tr('смерть із приміткою про батьків → народження (працює і при зміні буд. №, 1-до-1)', 'death with parent note → birth (works across house # changes, 1-to-1)', 'zgon z adnotacją o rodzicach → urodzenie (działa przy zmianie nr domu, 1-do-1)'))}</span>
              </label>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="admin-dedup-seed-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy" title="${esc(tr('Створити картки осіб для щойно доданих метрик перед дедуплікацією', 'Create person cards for newly added metrics before deduplication', 'Utwórz karty osób dla nowo dodanych metryk przed deduplikacją'))}">
                <i data-lucide="user-plus" class="w-3.5 h-3.5"></i>${esc(tr('Синхронізувати нові картки', 'Sync New Cards', 'Synchronizuj nowe karty'))}
              </button>
              <button type="button" id="admin-dedup-dry-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy">
                <i data-lucide="search-check" class="w-3.5 h-3.5"></i>${esc(tr('Перевірити (Dry-run)', 'Preview (Dry-run)', 'Sprawdź (Dry-run)'))}
              </button>
              <button type="button" id="admin-dedup-apply-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 disabled:opacity-50" ${a.dedupRunning ? 'disabled' : ''}>
                <i data-lucide="git-merge" class="w-3.5 h-3.5"></i>${esc(tr('Запустити злиття', 'Run Deduplication', 'Uruchom scalanie'))}
              </button>
              <button type="button" id="admin-dedup-stop-btn" class="hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-200">
                <i data-lucide="square" class="w-3 h-3"></i>${esc(tr('Зупинити', 'Stop', 'Zatrzymaj'))}
              </button>
              <button type="button" id="admin-dedup-toggle-all" class="px-2.5 py-1.5 rounded-lg border border-borderwarm text-[11px] text-muted hover:text-ink hover:border-burgundy">${esc(tr('Всі / Зняти', 'All / None', 'Wszystkie / Brak'))}</button>
              <span id="admin-dedup-status" class="text-xs text-muted">${esc(a.dedupStatus || '')}</span>
            </div>
            <div id="admin-dedup-progress-wrap" class="hidden rounded-xl border border-burgundy/25 bg-parchment/40 p-3.5 space-y-2 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2 font-semibold text-ink">
                  <span id="admin-dedup-prog-rule" class="px-2 py-0.5 rounded-md bg-burgundy text-white text-[11px] uppercase">…</span>
                  <span id="admin-dedup-prog-label">${esc(tr('Підготовка…', 'Preparing…', 'Przygotowanie…'))}</span>
                </div>
                <div class="flex items-center gap-2 font-mono text-[11px] text-muted">
                  <span id="admin-dedup-prog-pct" class="font-bold text-burgundy text-xs">0%</span>
                  <span id="admin-dedup-prog-eta"></span>
                </div>
              </div>
              <div class="w-full h-2.5 rounded-full bg-borderwarm/60 overflow-hidden">
                <div id="admin-dedup-prog-bar" class="h-full rounded-full bg-burgundy transition-all duration-300" style="width: 0%"></div>
              </div>
              <div id="admin-dedup-prog-log" class="text-[11px] text-muted space-y-0.5 max-h-24 overflow-y-auto font-mono"></div>
            </div>
            <div id="admin-dedup-result">
              ${a.dedupReport ? `
                <div class="rounded-xl border border-borderwarm/80 bg-parchment/30 p-3 space-y-2.5 text-xs">
                  <div class="flex flex-wrap items-center gap-1.5 font-semibold">
                    ${['d1','e1','d2','e2','b1','b1n','m3','b2','m1a','m1b','m2','g1','g2','cm1','b0'].filter(k => Number(a.dedupReport.counts?.[k] || 0) > 0).map(k => `<span class="px-2 py-0.5 rounded-lg bg-white border border-borderwarm uppercase">${esc(k)}: ${Number(a.dedupReport.counts[k])}</span>`).join('')}
                    <span class="px-2 py-0.5 rounded-lg bg-burgundy/10 text-burgundy border border-burgundy/20">${esc(tr('Разом', 'Total', 'Razem'))}: ${Number(a.dedupReport.counts?.total || 0)}</span>
                    ${a.dedupReport.appliedTotal ? `<span class="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">${esc(tr('Об’єднано', 'Merged', 'Scalono'))}: ${Number(a.dedupReport.appliedTotal)}</span>` : ''}
                  </div>
                  ${(a.dedupReport.preview || []).length ? `
                    <div class="max-h-72 overflow-y-auto divide-y divide-borderwarm/50 border border-borderwarm/60 rounded-lg bg-white">
                      ${a.dedupReport.preview.map(it => `
                        <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                          <div class="space-y-0.5">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <span class="px-1.5 py-0.5 rounded text-[11px] font-bold uppercase ${['b0','d1','e1','m1a','g1','g2','cm1'].includes(it.rule) ? 'bg-emerald-50 text-emerald-800' : (['m1b','m3','b1','b1n','b2'].includes(it.rule) ? 'bg-amber-50 text-amber-800' : 'bg-sky-50 text-sky-800')}">${esc(it.rule)}</span>
                              <span class="font-semibold text-ink">${esc(it.label || '')}</span>
                            </div>
                            <p class="text-[11px] text-muted">${esc(it.reason || '')}${it.source_info ? ` · ${esc(it.source_info)}` : ''}</p>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <a href="#/profile/person/${encodeURIComponent(it.source_id)}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded border border-borderwarm text-[11px] hover:border-burgundy">#${esc(it.source_id)}</a>
                            <span class="text-muted">→</span>
                            <a href="#/profile/person/${encodeURIComponent(it.target_id)}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded border border-burgundy/40 text-[11px] font-semibold text-burgundy hover:bg-burgundy/5">#${esc(it.target_id)}</a>
                          </div>
                        </div>
                      `).join('')}
                    </div>
                  ` : `<p class="text-muted italic">${esc(tr('Кандидатів на злиття за обраними правилами не знайдено.', 'No deduplication candidates found for the selected rules.', 'Nie znaleziono kandydatów do scalenia dla wybranych reguł.'))}</p>`}
                </div>
              ` : ''}
            </div>
          </section>

          <!-- 2. Ручне об'єднання дублів осіб -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 space-y-3 shadow-sm">
            <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2"><i data-lucide="git-merge" class="w-4 h-4 text-burgundy"></i>Ручне об’єднання дублів осіб (Merge)</h3>
            <p class="text-xs text-muted">Усі прив’язані метрики, події, правки та зв’язки перейдуть у цільову особу, а стара збережеться як редірект.</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label class="block"><span class="font-semibold text-muted">Дубль (злити #ID)</span><input id="admin-merge-src" type="number" placeholder="Напр. 12" class="mt-1 w-full rounded-xl border border-borderwarm px-3 py-2 text-sm"></label>
              <label class="block"><span class="font-semibold text-muted">Основна (в #ID)</span><input id="admin-merge-tgt" type="number" placeholder="Напр. 5" class="mt-1 w-full rounded-xl border border-borderwarm px-3 py-2 text-sm"></label>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="admin-merge-compare-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-burgundy/45 bg-parchment text-burgundy text-xs font-semibold hover:bg-burgundyLight transition-colors"><i data-lucide="columns-2" class="w-3.5 h-3.5"></i>Порівняти дві картки</button>
              <button type="button" id="admin-merge-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90"><i data-lucide="git-merge" class="w-3.5 h-3.5"></i>Об’єднати дубль в основну</button>
            </div>
          </section>
        </div>
      `;
    }

    function renderAdminRegistryHtml() {
      const a = state.admin;
      const persons = a.personsList || [];
      return `
        <div class="space-y-5">
          <!-- 1. Створити автономну особу -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 space-y-3 shadow-sm">
            <h3 class="font-serif text-lg font-bold text-ink flex items-center gap-2"><i data-lucide="user-plus" class="w-4 h-4 text-sage"></i>Створити особу без метрик</h3>
            <p class="text-xs text-muted">Для предків зі спогадів чи незв’язаних згадок (події та метрики можна прив’язати пізніше).</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <input id="admin-newp-name" type="text" placeholder="Ім’я *" class="rounded-xl border border-borderwarm px-3 py-2 text-sm">
              <input id="admin-newp-surname" type="text" placeholder="Прізвище *" class="rounded-xl border border-borderwarm px-3 py-2 text-sm">
              <input id="admin-newp-village" type="text" placeholder="Село (напр. Помлинів)" class="rounded-xl border border-borderwarm px-3 py-2 text-sm">
              <div class="grid grid-cols-2 gap-1.5">
                <input id="admin-newp-year" type="number" placeholder="Рік нар." class="rounded-xl border border-borderwarm px-2.5 py-2 text-sm">
                <select id="admin-newp-gender" class="rounded-xl border border-borderwarm px-2 py-2 text-sm bg-white"><option value="U">Стать</option><option value="M">Чол.</option><option value="F">Жін.</option></select>
              </div>
            </div>
            <button type="button" id="admin-newp-btn" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sage text-white text-xs font-semibold hover:bg-sage/90"><i data-lucide="plus" class="w-3.5 h-3.5"></i>Створити картку особи</button>
          </section>

          <!-- 2. Реєстр активних канонічних осіб -->
          <section class="bg-white rounded-2xl border border-borderwarm p-5 space-y-3 shadow-sm">
            ${(() => {
              const pTotal = Number(a.personsTotal ?? persons.length);
              const pPage = Math.max(1, Number(a.personsPage || 1));
              const pLimit = Number(a.personsLimit || 100);
              const pTotalPages = Math.max(1, Number(a.personsTotalPages || Math.ceil(pTotal / pLimit)));
              const pFrom = pTotal ? (pPage - 1) * pLimit + 1 : 0;
              const pTo = Math.min(pTotal, (pPage - 1) * pLimit + persons.length);
              return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 class="font-serif text-lg font-bold text-ink">Канонічні особи (${pTotal.toLocaleString('uk-UA')})</h3>
                ${pTotal > 0 ? `<p class="text-[11px] text-muted">Показано ${pFrom.toLocaleString('uk-UA')}–${pTo.toLocaleString('uk-UA')} із ${pTotal.toLocaleString('uk-UA')}${a.personsQuery ? ` за запитом «${esc(a.personsQuery)}»` : ''}</p>` : ''}
              </div>
              <div class="flex items-center gap-2">
                <input id="admin-persons-q" type="text" value="${esc(a.personsQuery || '')}" placeholder="Пошук за ім’ям, прізвищем, селом або #ID..." class="rounded-xl border border-borderwarm px-3 py-1.5 text-xs w-64">
                <button type="button" id="admin-persons-search-btn" class="px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold hover:border-burgundy">Знайти</button>
              </div>
            </div>
            ${!persons.length ? `
              <p class="text-xs text-muted italic">Поки немає створених канонічних осіб. Вони з’являться автоматично після першого редагування картки або створення вручну.</p>
            ` : `
              <div class="divide-y divide-borderwarm/60 border border-borderwarm/70 rounded-xl overflow-hidden">
                ${persons.map(p => `
                  <div class="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-parchment/15 hover:bg-parchment/40">
                    <div class="text-xs space-y-0.5">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-mono font-bold text-burgundy">#${esc(p.id)}</span>
                        <a href="#/profile/person/${encodeURIComponent(p.id)}" class="font-serif font-bold text-sm text-ink hover:text-burgundy hover:underline">${formatWomanNameInlineHtml(p, 'ua')}</a>
                        <span class="px-1.5 py-0.5 rounded bg-ivory text-[11px] text-muted">${esc(p.origin || 'from_record')}</span>
                      </div>
                      <p class="text-muted">${esc(p.birth_date || (p.birth_year ? (p.is_birth_approx ? '~' : '') + p.birth_year : '?'))} — ${esc(p.death_date || p.death_year || '?')}${p.village ? ` · ${esc(p.village)}` : ''} · джерел: ${Number(p.sources_count || 0)}, подій: ${Number(p.events_count || 0)}</p>
                    </div>
                    <a href="#/profile/person/${encodeURIComponent(p.id)}" class="px-2.5 py-1 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-burgundy hover:border-burgundy">Відкрити →</a>
                  </div>
                `).join('')}
              </div>
              ${pTotalPages > 1 ? `
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <button type="button" id="admin-persons-prev-btn" ${pPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-xl border border-borderwarm bg-white font-semibold ${pPage <= 1 ? 'opacity-40 cursor-not-allowed' : 'hover:border-burgundy text-ink'}">← Попередня</button>
                  <span class="text-muted">Сторінка <strong class="text-ink">${pPage}</strong> із <strong class="text-ink">${pTotalPages.toLocaleString('uk-UA')}</strong></span>
                  <button type="button" id="admin-persons-next-btn" ${pPage >= pTotalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-xl border border-borderwarm bg-white font-semibold ${pPage >= pTotalPages ? 'opacity-40 cursor-not-allowed' : 'hover:border-burgundy text-ink'}">Наступна →</button>
                </div>
              ` : ''}
            `}
              `;
            })()}
          </section>
        </div>
      `;
    }

    function renderAdminRelationsHtml() {
      const a = state.admin;
      const curSt = a.relStatus || 'pending';
      const curFlt = a.relWarnFilter || 'all';
      const curCheckCode = a.relCheckCode || 'all';
      const curType = a.relTypeFilter || 'all';
      const curSrc = a.relSourceFilter || 'all';
      const curSort = a.relSort || 'risk_desc';
      const curQ = a.relQuery || '';
      const curLimit = Number(a.relLimit || 50);
      const curView = a.relViewMode || 'cards';
      const list = a.relations || [];
      const cnt = a.relCounts || { all: 0, pending: 0, approved: 0, rejected: 0, red_pending: 0, yellow_pending: 0, green_pending: 0, clean_pending: 0, warning_pending: 0, unaudited_pending: 0 };
      const checkCounts = Array.isArray(a.relCheckCounts) ? a.relCheckCounts : [];
      const relPage = Number(a.relPage || 1);
      const relTotalPages = Number(a.relTotalPages || 1);
      const relTotal = Number(a.relTotal ?? list.length);
      const aiBatchMap = a.relAiBatch || {};
      const aiDeepMap = a.relAiDeep || {};
      const aiDeepLoadingId = Number(a.relAiDeepLoadingId || 0);
      const selSet = new Set((a.relSelectedIds || []).map(Number));
      const expSet = new Set((a.relExpandedIds || []).map(Number));
      const pageIds = list.map(r => Number(r.id));
      const allPageSelected = pageIds.length > 0 && pageIds.every(id => selSet.has(id));
      const selectedCount = selSet.size;

      const canBulkRejectByFilter = curSt === 'pending' && relTotal > 0 && (curFlt === 'red' || curFlt === 'yellow' || curCheckCode !== 'all' || !!curQ);
      const rejectFilterLabel = curCheckCode !== 'all'
        ? `Відхилити всі з цією аномалією (${relTotal})`
        : (curFlt === 'red'
          ? `Відхилити всі критичні (${relTotal})`
          : (curFlt === 'yellow' ? `Відхилити всі «Увага» (${relTotal})` : `Відхилити всі за фільтром (${relTotal})`));

      const relTypeLabels = {
        father_of: 'Батько — Дитина',
        mother_of: 'Мати — Дитина',
        spouse_of: 'Подружжя',
        partner_of: 'Неодружені партнери'
      };
      const stLabels = { pending: 'Очікує', approved: 'Схвалено', rejected: 'Відхилено' };
      const stColors = { pending: 'bg-ochreLight text-ochre', approved: 'bg-sageLight text-sage', rejected: 'bg-ivory text-muted' };
      const tierMeta = (t) => t === 'red'
        ? { label: 'Критичний конфлікт', badge: 'bg-burgundyLight text-burgundy border-burgundy/30', border: 'border-burgundy/40' }
        : (t === 'yellow'
          ? { label: 'Потребує уваги', badge: 'bg-ochreLight text-ochre border-ochre/30', border: 'border-ochre/40' }
          : { label: 'Чистий / Підтверджений', badge: 'bg-sageLight text-sage border-sage/30', border: 'border-borderwarm' });

      const profileHref = (etype, eid, pid) => {
        if (pid) return `#/profile/person/${encodeURIComponent(pid)}`;
        if (etype === 'person') return `#/profile/person/${encodeURIComponent(eid)}`;
        if (etype === 'birth') return `#/person/${encodeURIComponent(eid)}`;
        return `#/profile/${encodeURIComponent(etype || 'birth')}/${encodeURIComponent(eid)}`;
      };

      const renderPersonCol = (r, side) => {
        const isFrom = side === 'from';
        const card = isFrom ? r.from_card : r.to_card;
        const etype = isFrom ? (r.from_entry_type || 'birth') : (r.to_entry_type || 'birth');
        const eid = isFrom ? r.from_entry_id : r.to_entry_id;
        const label = isFrom ? r.from_label : r.to_label;
        const meta = isFrom ? r.from_meta : r.to_meta;
        const roleLbl = isFrom
          ? (r.relation_type === 'father_of' ? 'Батько' : (r.relation_type === 'mother_of' ? 'Мати' : 'Партнер 1'))
          : ((r.relation_type === 'spouse_of' || r.relation_type === 'partner_of') ? 'Партнер 2' : 'Дитина');
        const href = profileHref(etype, eid, card?.person_id);
        const maidenBadge = (card?.maiden && card.maiden !== card.surname)
          ? `<span class="px-1.5 py-0.5 rounded bg-ivory border border-borderwarm text-[10px] font-medium text-muted">дів. ${esc(card.maiden)}</span>`
          : '';
        const deathStr = card?.death_date
          ? `${esc(card.death_date)}${card.death_age !== null && card.death_age !== undefined ? ` (${card.death_age} р.)` : ''}`
          : '—';
        return `
          <div class="rounded-xl bg-parchment/70 border border-borderwarm p-3.5 space-y-2 flex flex-col justify-between">
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-bold uppercase tracking-wider text-muted">${esc(roleLbl)} · ${esc(etype)}:${esc(eid)}</span>
                ${r.status !== 'approved' ? `<button type="button" data-rel-replace-id="${r.id}" data-rel-replace-side="${side}" class="admin-rel-replace-btn inline-flex items-center gap-1 text-[11px] font-semibold text-burgundy hover:underline"><i data-lucide="arrow-left-right" class="w-3 h-3"></i>Замінити</button>` : ''}
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <a href="${href}" target="_blank" rel="noopener" class="font-serif text-base font-bold text-ink hover:text-burgundy inline-flex items-center gap-1">
                  ${esc(card ? `${card.surname} ${card.name}`.trim() : label)} <i data-lucide="external-link" class="w-3 h-3 text-muted"></i>
                </a>
                ${maidenBadge}
              </div>
              ${card ? `
                <div class="text-xs text-ink/90 flex flex-wrap gap-x-3 gap-y-1">
                  <span><strong>Нар.:</strong> ${esc(card.birth_date || '—')}</span>
                  <span class="${card.death_date ? 'text-burgundy font-medium' : 'text-muted'}"><strong>См.:</strong> ${deathStr}</span>
                </div>
                <p class="text-xs text-muted">${esc(card.village || '—')}${card.house ? `, буд. №${esc(card.house)}` : ''}</p>
                ${card.parents ? `<p class="text-[11px] text-muted"><strong class="text-ink/80">Батьки:</strong> ${esc(card.parents)}</p>` : ''}
              ` : `<p class="text-xs text-muted">${esc(meta || eid)}</p>`}
            </div>
            ${card && (card.scans || []).length ? `
              <div class="pt-2 border-t border-borderwarm/70 flex flex-wrap gap-1.5">
                ${card.scans.map(sc => `
                  <a href="${esc(sc.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-borderwarm text-[11px] font-medium text-sage hover:border-sage hover:bg-sageLight/40 transition-colors">
                    <i data-lucide="file-text" class="w-3 h-3"></i>${esc(sc.label || 'Скан')}
                  </a>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;
      };

      const renderDetailedCard = (r, idx) => {
        const isCouple = r.relation_type === 'spouse_of' || r.relation_type === 'partner_of';
        const statusOpts = isCouple
          ? [['married', 'Подружжя (у шлюбі)'], ['divorced', 'Колишнє подружжя (розлучені)'], ['widowed', 'Подружжя (удівство)'], ['unmarried_partners', 'Неодружені (спільні діти)']]
          : [['biological', 'Біологічні батьки'], ['out_of_wedlock', 'Поза шлюбом (неодружені батьки)'], ['adoptive', 'Прийомні батьки']];
        const score = Number(r.audit_score ?? 90);
        const tier = r.audit_tier || ((Array.isArray(r.warnings) && r.warnings.length) ? 'yellow' : 'green');
        const tm = tierMeta(tier);
        const checks = Array.isArray(r.audit?.checks) ? r.audit.checks : [];
        const comparison = Array.isArray(r.audit?.comparison) ? r.audit.comparison : [];
        const aiV = aiBatchMap[String(r.id)] || null;
        const aiD = aiDeepMap[String(r.id)] || null;
        const isChecked = selSet.has(Number(r.id));

        return `
          <article data-rel-card-id="${r.id}" class="bg-white rounded-2xl border ${isChecked ? 'ring-2 ring-burgundy/40 border-burgundy' : tm.border} shadow-sm overflow-hidden transition-all">
            <div class="px-4 sm:px-5 py-3 bg-parchment/50 border-b border-borderwarm flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <label class="inline-flex items-center cursor-pointer pr-1" title="Вибрати (Shift+клік — діапазон)">
                  <input type="checkbox" data-rel-chk-id="${r.id}" data-rel-chk-idx="${idx}" ${isChecked ? 'checked' : ''} class="admin-rel-chk w-4 h-4 rounded border-borderwarm text-burgundy focus:ring-burgundy cursor-pointer" />
                </label>
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${stColors[r.status] || 'bg-ivory text-muted'}">${stLabels[r.status] || r.status}</span>
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-burgundyLight text-burgundy">${esc(relTypeLabels[r.relation_type] || r.relation_type)}</span>
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${tm.badge}">Надійність: ${score}% · ${tm.label}</span>
                <span class="px-2 py-0.5 rounded-full bg-white border border-borderwarm text-[11px] text-muted">${r.source === 'gedcom' ? 'GEDCOM' : 'Дерево'}</span>
                ${r.confirm_count >= 2 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sageLight text-sage">×${r.confirm_count}</span>` : ''}
              </div>
              <div class="flex items-center gap-2">
                ${curView === 'compact' ? `<button type="button" data-rel-expand-id="${r.id}" class="admin-rel-expand-btn px-2 py-0.5 rounded-lg border border-borderwarm bg-white text-[11px] font-semibold text-muted hover:text-ink">Згорнути ▲</button>` : ''}
                <span class="text-[11px] text-muted font-mono">#${r.id} · ${esc(String(r.created_at || '').slice(0, 16))} · ${esc(r.submitted_by_name || 'Дослідник')}</span>
              </div>
            </div>

            <div class="p-4 sm:p-5 space-y-3.5">
              <div class="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3 items-stretch">
                ${renderPersonCol(r, 'from')}
                <div class="flex lg:flex-col items-center justify-center gap-1 py-1">
                  <span class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-ivory border border-borderwarm text-xs font-bold text-ink whitespace-nowrap">
                    <i data-lucide="${isCouple ? 'heart' : 'arrow-right'}" class="w-3.5 h-3.5 text-burgundy"></i>
                    ${esc((REL_STATUS_META[r.relation_status]?.short) || relTypeLabels[r.relation_type] || '')}
                  </span>
                  ${r.event_year ? `<span class="text-[11px] text-muted">${esc(r.event_year)}</span>` : ''}
                </div>
                ${renderPersonCol(r, 'to')}
              </div>

              ${comparison.length ? `
                <div class="rounded-xl border border-borderwarm bg-white overflow-hidden">
                  <div class="px-3.5 py-1.5 bg-ivory/70 border-b border-borderwarm flex items-center justify-between">
                    <span class="text-[11px] font-bold uppercase tracking-wide text-ink">Звірка фактів із метриками</span>
                  </div>
                  <div class="divide-y divide-borderwarm/60">
                    ${comparison.map(row => `
                      <div class="px-3.5 py-1.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3 text-xs items-center">
                        <span class="font-medium text-muted">${esc(row.field)}</span>
                        <span class="text-ink"><span class="text-[10px] uppercase text-muted mr-1">Метрика:</span>${esc(row.metric)}</span>
                        <span class="flex items-center gap-1.5 font-semibold ${row.ok === true ? 'text-sage' : (row.ok === 'warn' ? 'text-ochre' : 'text-burgundy')}">
                          <i data-lucide="${row.ok === true ? 'check-circle-2' : (row.ok === 'warn' ? 'alert-triangle' : 'x-circle')}" class="w-3.5 h-3.5 shrink-0"></i>
                          <span>${esc(row.linked)}</span>
                        </span>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              ${checks.length ? `
                <div class="space-y-1.5">
                  ${checks.map(ch => {
                    const cls = ch.level === 'red'
                      ? 'bg-burgundyLight/70 border-burgundy/30 text-burgundy'
                      : (ch.level === 'yellow' ? 'bg-ochreLight/70 border-ochre/30 text-ochre' : 'bg-sageLight/70 border-sage/30 text-sage');
                    const icon = ch.level === 'red' ? 'alert-octagon' : (ch.level === 'yellow' ? 'alert-triangle' : 'shield-check');
                    return `
                      <div class="rounded-xl border px-3.5 py-2 text-xs flex items-start gap-2 ${cls}">
                        <i data-lucide="${icon}" class="w-4 h-4 shrink-0 mt-0.5"></i>
                        <div><strong>${esc(ch.label)}:</strong> <span class="text-ink/90">${esc(ch.detail)}</span></div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : ''}

              ${aiV ? `
                <div class="rounded-xl border border-burgundy/25 bg-burgundyLight/35 p-3 text-xs space-y-1">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-burgundy inline-flex items-center gap-1.5"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>ШІ-вердикт</span>
                    <span class="px-2 py-0.5 rounded-full font-bold ${aiV.verdict === 'approve' ? 'bg-sage text-white' : 'bg-burgundy text-white'}">${esc(aiV.label || aiV.verdict)}</span>
                  </div>
                  <p class="text-ink leading-relaxed">${esc(aiV.reason || '')}</p>
                </div>
              ` : ''}

              ${aiD ? (() => {
                const vLbl = { approve: 'Схвалити', replace: 'Замінити особу', reject: 'Відхилити', check_scan: 'Перевірити скан' }[aiD.verdict] || aiD.verdict;
                const vCls = aiD.verdict === 'approve' ? 'bg-sage text-white' : (aiD.verdict === 'reject' ? 'bg-burgundy text-white' : 'bg-ochre text-white');
                return `
                <div class="rounded-xl border border-sage/40 bg-sageLight/30 p-3.5 text-xs space-y-2.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-sage inline-flex items-center gap-1.5"><i data-lucide="microscope" class="w-4 h-4"></i>Глибокий ШІ-розбір по архіву та сканах</span>
                    <div class="flex flex-wrap items-center gap-1.5">
                      ${aiD.confidence ? `<span class="px-2 py-0.5 rounded-full bg-white border border-borderwarm font-bold text-ink">Впевненість: ${aiD.confidence}%</span>` : ''}
                      <span class="px-2.5 py-0.5 rounded-full font-bold ${vCls}">${esc(vLbl)}</span>
                    </div>
                  </div>
                  ${(aiD.scans_analyzed || []).length ? `
                    <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span class="text-muted font-semibold">Переглянуто скани:</span>
                      ${aiD.scans_analyzed.map(sc => `<a href="${esc(sc.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-sage/35 text-sage font-medium hover:bg-sageLight/50"><i data-lucide="eye" class="w-3 h-3"></i>${esc(sc.label)}</a>`).join('')}
                    </div>
                  ` : ''}
                  <p class="text-ink leading-relaxed">${esc(aiD.summary || '')}</p>
                  ${(aiD.scan_findings || []).length ? `
                    <div class="rounded-lg bg-white/85 border border-sage/30 p-2.5 space-y-1">
                      <p class="text-[11px] font-bold text-sage">Що видно на сканах метрик:</p>
                      <ul class="list-disc pl-4 space-y-0.5 text-ink/90">${aiD.scan_findings.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
                    </div>
                  ` : ''}
                  ${(aiD.evidence_for || []).length || (aiD.evidence_against || []).length ? `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                      ${(aiD.evidence_for || []).length ? `
                        <div class="rounded-lg bg-white/75 border border-sage/25 p-2.5 space-y-1">
                          <p class="text-[11px] font-bold text-sage">Аргументи ЗА:</p>
                          <ul class="space-y-0.5 text-ink/90">${aiD.evidence_for.map(e => `<li>✓ ${esc(e)}</li>`).join('')}</ul>
                        </div>
                      ` : ''}
                      ${(aiD.evidence_against || []).length ? `
                        <div class="rounded-lg bg-white/75 border border-burgundy/25 p-2.5 space-y-1">
                          <p class="text-[11px] font-bold text-burgundy">Зауваження / ПРОТИ:</p>
                          <ul class="space-y-0.5 text-ink/90">${aiD.evidence_against.map(e => `<li>⚠ ${esc(e)}</li>`).join('')}</ul>
                        </div>
                      ` : ''}
                    </div>
                  ` : ((aiD.evidence || []).length ? `<ul class="list-disc pl-4 space-y-0.5 text-ink/90">${aiD.evidence.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : '')}
                  ${aiD.recommended_action ? `<p class="text-[11.5px] font-semibold text-ink bg-white/70 rounded-lg px-2.5 py-1.5 border border-borderwarm"><strong>Рекомендація:</strong> ${esc(aiD.recommended_action)}</p>` : ''}
                  ${aiD.candidate ? `
                    <div class="rounded-xl bg-white border border-sage/40 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p class="font-bold text-ink">Знайдено кандидата в базі (${aiD.candidate.side === 'to' ? 'права сторона' : 'ліва сторона'}): ${esc(aiD.candidate.surname)} ${esc(aiD.candidate.name)} (#${esc(aiD.candidate.entry_id)})</p>
                        <p class="text-[11px] text-muted">Нар. ${esc(aiD.candidate.birth_date || '—')} · ${esc(aiD.candidate.village || '—')}${aiD.candidate.house ? `, буд. №${esc(aiD.candidate.house)}` : ''} · ${esc(aiD.candidate.reason || '')}</p>
                      </div>
                      <button type="button" data-rel-qswap-id="${r.id}" data-rel-qswap-side="${esc(aiD.candidate.side || 'from')}" data-rel-qswap-type="${esc(aiD.candidate.entry_type)}" data-rel-qswap-eid="${esc(aiD.candidate.entry_id)}" class="admin-rel-qswap-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sage text-white font-semibold hover:opacity-90">
                        <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>Замінити й переперевірити
                      </button>
                    </div>
                  ` : ''}
                </div>
                `;
              })() : ''}

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label class="block text-[10.5px] font-semibold text-muted mb-1">Статус зв’язку</label>
                  <select data-rel-status="${r.id}" class="w-full px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-medium text-ink">
                    ${statusOpts.map(([k, l]) => `<option value="${k}" ${r.relation_status === k ? 'selected' : ''}>${l}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[10.5px] font-semibold text-muted mb-1">Роки / подія</label>
                  <input type="text" data-rel-year="${r.id}" value="${esc(r.event_year || '')}" placeholder="Рік шлюбу / розлучення" class="w-full px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs text-ink" />
                </div>
                <div>
                  <label class="block text-[10.5px] font-semibold text-muted mb-1">Примітка (у картці)</label>
                  <input type="text" data-rel-note="${r.id}" value="${esc(r.note || '')}" placeholder="Коротка примітка..." class="w-full px-2.5 py-1.5 rounded-xl border border-borderwarm bg-white text-xs text-ink" />
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-borderwarm/70">
                <div class="flex flex-wrap items-center gap-1.5">
                  <button type="button" data-rel-deep-id="${r.id}" ${aiDeepLoadingId === r.id ? 'disabled' : ''} class="admin-rel-deep-ai-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-burgundy hover:border-burgundy disabled:opacity-50">
                    <i data-lucide="microscope" class="w-3.5 h-3.5"></i>${aiDeepLoadingId === r.id ? 'Читаю базу й скани...' : 'Глибокий ШІ-аналіз'}
                  </button>
                  ${r.status !== 'approved' ? `
                    <button type="button" data-rel-replace-id="${r.id}" data-rel-replace-side="from" class="admin-rel-replace-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-semibold text-ink hover:border-ochre hover:text-ochre">
                      <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>Замінити особу в базі
                    </button>
                  ` : ''}
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  ${r.status === 'pending' && !isCouple && checks.some(c => c.code === 'village_mismatch') ? `<button type="button" data-rel-sim-id="${r.id}" class="admin-rel-approve-sim-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sageLight border border-sage/40 text-sage text-xs font-semibold hover:bg-sage hover:text-white transition-colors"><i data-lucide="users" class="w-3.5 h-3.5"></i>Схвалити і знайти подібні</button>` : ''}
                  ${r.status !== 'approved' ? `<button type="button" data-rel-act="approve" data-rel-id="${r.id}" class="admin-rel-act-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sage text-white text-xs font-semibold hover:bg-sage/90"><i data-lucide="check" class="w-3.5 h-3.5"></i>Схвалити</button>` : `<button type="button" data-rel-act="update" data-rel-id="${r.id}" class="admin-rel-act-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundyHover"><i data-lucide="save" class="w-3.5 h-3.5"></i>Зберегти</button>`}
                  ${r.status === 'approved' ? `<button type="button" data-rel-act="unpublish" data-rel-id="${r.id}" class="admin-rel-act-btn px-3 py-1.5 rounded-xl bg-ochreLight text-ochre text-xs font-semibold hover:opacity-90">Зняти</button>` : ''}
                  ${r.status === 'rejected' ? `<button type="button" data-rel-act="unpublish" data-rel-id="${r.id}" class="admin-rel-act-btn px-3 py-1.5 rounded-xl bg-ochreLight text-ochre text-xs font-semibold hover:opacity-90">Повернути в очікування</button>` : ''}
                  ${r.status !== 'rejected' ? `<button type="button" data-rel-act="reject" data-rel-id="${r.id}" class="admin-rel-act-btn px-3 py-1.5 rounded-xl bg-ivory text-muted hover:text-burgundy text-xs font-semibold">Відхилити</button>` : ''}
                  <button type="button" data-rel-act="delete" data-rel-id="${r.id}" class="admin-rel-act-btn p-1.5 rounded-xl border border-borderwarm text-muted hover:text-burgundy hover:border-burgundy" title="Видалити"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </div>
              </div>
            </div>
          </article>
        `;
      };

      const renderCompactRow = (r, idx) => {
        if (expSet.has(Number(r.id))) return renderDetailedCard(r, idx);
        const score = Number(r.audit_score ?? 90);
        const tier = r.audit_tier || ((Array.isArray(r.warnings) && r.warnings.length) ? 'yellow' : 'green');
        const tm = tierMeta(tier);
        const checks = (Array.isArray(r.audit?.checks) ? r.audit.checks : []).filter(c => c.level !== 'green');
        const mainCheck = checks[0] || null;
        const isChecked = selSet.has(Number(r.id));
        const fc = r.from_card;
        const tc = r.to_card;
        const fromName = fc ? `${fc.surname} ${fc.name}`.trim() : r.from_label;
        const toName = tc ? `${tc.surname} ${tc.name}`.trim() : r.to_label;
        const fromY = fc?.birth_year || '';
        const toY = tc?.birth_year || '';
        return `
          <div data-rel-card-id="${r.id}" class="bg-white rounded-xl border ${isChecked ? 'ring-2 ring-burgundy/40 border-burgundy bg-burgundyLight/10' : tm.border} px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm hover:border-burgundy/50 transition-all">
            <div class="flex items-center gap-2.5 min-w-0 flex-1">
              <input type="checkbox" data-rel-chk-id="${r.id}" data-rel-chk-idx="${idx}" ${isChecked ? 'checked' : ''} class="admin-rel-chk w-4 h-4 rounded border-borderwarm text-burgundy focus:ring-burgundy cursor-pointer shrink-0" title="Вибрати (Shift+клік — діапазон)" />
              <span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${tm.badge} shrink-0">${score}%</span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-serif font-bold text-ink">${esc(fromName)}</span>${fromY ? `<span class="text-muted">(${fromY})</span>` : ''}
                  <span class="text-burgundy font-semibold text-[11px]">→ ${esc(relTypeLabels[r.relation_type] || r.relation_type)} →</span>
                  <span class="font-serif font-bold text-ink">${esc(toName)}</span>${toY ? `<span class="text-muted">(${toY})</span>` : ''}
                  <span class="text-[10.5px] font-mono text-muted">#${r.id}</span>
                </div>
                ${mainCheck ? `<p class="text-[11px] mt-0.5 truncate ${mainCheck.level === 'red' ? 'text-burgundy' : 'text-ochre'}"><strong>${esc(mainCheck.label)}:</strong> ${esc(mainCheck.detail)}${checks.length > 1 ? ` <span class="text-muted">(+${checks.length - 1})</span>` : ''}</p>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-rel-expand-id="${r.id}" class="admin-rel-expand-btn px-2 py-1 rounded-lg border border-borderwarm bg-parchment text-[11px] font-semibold text-ink hover:border-burgundy">Деталі ▼</button>
              ${r.status !== 'approved' ? `<button type="button" data-rel-act="approve" data-rel-id="${r.id}" class="admin-rel-act-btn p-1.5 rounded-lg bg-sage text-white hover:opacity-90" title="Схвалити"><i data-lucide="check" class="w-3.5 h-3.5"></i></button>` : ''}
              ${r.status === 'rejected' ? `<button type="button" data-rel-act="unpublish" data-rel-id="${r.id}" class="admin-rel-act-btn px-2 py-1 rounded-lg bg-ochreLight text-ochre text-[11px] font-semibold" title="Повернути в очікування">↺</button>` : ''}
              ${r.status !== 'rejected' ? `<button type="button" data-rel-act="reject" data-rel-id="${r.id}" class="admin-rel-act-btn p-1.5 rounded-lg bg-ivory text-muted hover:text-burgundy" title="Відхилити"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>` : ''}
            </div>
          </div>
        `;
      };

      const replaceModalHtml = a.relReplaceTarget ? (() => {
        const rt = a.relReplaceTarget;
        const cands = a.relReplaceResults || [];
        const ctx = a.relReplaceContext || null;
        return `
          <div id="admin-rel-replace-modal" class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
            <div class="bg-white rounded-2xl border border-borderwarm shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
              <div class="px-5 py-3.5 border-b border-borderwarm flex items-center justify-between bg-parchment/80">
                <div>
                  <h3 class="font-serif text-lg font-bold text-ink">Замінити особу у зв’язку #${rt.id}</h3>
                  <p class="text-xs text-muted mt-0.5">Підбір правильної особи в реєстрі народжень (${esc(ctx?.replacingRole || (rt.side === 'from' ? 'ліва сторона' : 'права сторона'))})</p>
                </div>
                <button type="button" id="admin-rel-replace-close" class="p-1.5 rounded-lg text-muted hover:bg-ivory hover:text-ink"><i data-lucide="x" class="w-4 h-4"></i></button>
              </div>

              ${ctx ? `
                <div class="px-4 py-3 bg-parchment/40 border-b border-borderwarm grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div class="rounded-xl bg-white border border-burgundy/30 p-2.5 space-y-0.5">
                    <p class="text-[10px] font-bold uppercase tracking-wider text-burgundy">Кого замінюємо (${esc(ctx.replacingRole)})</p>
                    <p class="font-serif text-sm font-bold text-ink">${esc(ctx.currentName)}</p>
                    <p class="text-[11px] text-muted">${esc(ctx.currentMeta)}</p>
                    ${ctx.currentParents ? `<p class="text-[11px] text-muted">Батьки: ${esc(ctx.currentParents)}</p>` : ''}
                  </div>
                  <div class="rounded-xl bg-white border border-sage/35 p-2.5 space-y-0.5">
                    <p class="text-[10px] font-bold uppercase tracking-wider text-sage">Опорна особа (${esc(ctx.anchorRole)})</p>
                    <p class="font-serif text-sm font-bold text-ink">${esc(ctx.anchorName)}</p>
                    <p class="text-[11px] text-muted">${esc(ctx.anchorMeta)}</p>
                    ${ctx.anchorExpected ? `<p class="text-[11px] text-ink font-medium mt-1 pt-1 border-t border-borderwarm/60">У метриці вказано: <span class="text-sage font-bold">${esc(ctx.anchorExpected)}</span></p>` : ''}
                  </div>
                </div>
              ` : ''}

              <div class="px-4 py-3 border-b border-borderwarm bg-white space-y-2">
                <div class="grid grid-cols-2 sm:grid-cols-12 gap-2">
                  <div class="col-span-2 sm:col-span-4">
                    <label class="block text-[10px] font-semibold uppercase text-muted mb-0.5">Прізвище та ім’я</label>
                    <input id="admin-rel-replace-q" type="text" value="${esc(a.relReplaceQ || '')}" placeholder="Напр. Луцик Марія" class="w-full px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
                  </div>
                  <div class="col-span-1 sm:col-span-2">
                    <label class="block text-[10px] font-semibold uppercase text-muted mb-0.5">Батько (дід)</label>
                    <input id="admin-rel-replace-father" type="text" value="${esc(a.relReplaceFather || '')}" placeholder="Напр. Прокопій" class="w-full px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
                  </div>
                  <div class="col-span-1 sm:col-span-2">
                    <label class="block text-[10px] font-semibold uppercase text-muted mb-0.5">Село</label>
                    <input id="admin-rel-replace-village" type="text" value="${esc(a.relReplaceVillage || '')}" placeholder="Село..." class="w-full px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
                  </div>
                  <div class="col-span-1 sm:col-span-1">
                    <label class="block text-[10px] font-semibold uppercase text-muted mb-0.5">Буд.</label>
                    <input id="admin-rel-replace-house" type="text" value="${esc(a.relReplaceHouse || '')}" placeholder="№" class="w-full px-2 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
                  </div>
                  <div class="col-span-1 sm:col-span-3">
                    <label class="block text-[10px] font-semibold uppercase text-muted mb-0.5">Роки нар. (від — до)</label>
                    <div class="flex items-center gap-1">
                      <input id="admin-rel-replace-ymin" type="number" value="${esc(a.relReplaceYearMin || '')}" placeholder="1860" class="w-1/2 px-2 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
                      <input id="admin-rel-replace-ymax" type="number" value="${esc(a.relReplaceYearMax || '')}" placeholder="1900" class="w-1/2 px-2 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
                    </div>
                  </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label class="inline-flex items-center gap-1.5 text-[11px] text-ink cursor-pointer select-none">
                    <input id="admin-rel-replace-smart" type="checkbox" ${a.relReplaceSmart !== false ? 'checked' : ''} class="rounded border-borderwarm text-burgundy" />
                    <span>М’який підбір <span class="text-muted">(враховує сусідні села й галицькі варіанти імен, ранжує за % збігу)</span></span>
                  </label>
                  <div class="flex items-center gap-1.5">
                    <button type="button" id="admin-rel-replace-reset-btn" class="px-2.5 py-1.5 rounded-xl border border-borderwarm bg-parchment text-xs font-semibold text-muted hover:text-ink">Скинути фільтри</button>
                    <button type="button" id="admin-rel-replace-search-btn" class="px-3.5 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:opacity-90">Знайти</button>
                  </div>
                </div>
              </div>

              <div class="p-4 overflow-y-auto space-y-2.5 flex-1 bg-parchment/20">
                ${a.relReplaceLoading ? '<p class="text-xs text-muted text-center py-8">Шукаю та ранжую кандидатів у реєстрі народжень...</p>' : (cands.length ? `
                  <p class="text-[11px] text-muted">Показано найкращі збіги (${cands.length}${a.relReplaceTotalScanned ? ` із ${a.relReplaceTotalScanned} переглянутих` : ''}), відсортовані за надійністю:</p>
                  ${cands.map(c => {
                    const sc = Number(c.match_score ?? 50);
                    const scCls = sc >= 75 ? 'bg-sageLight text-sage border-sage/35' : (sc >= 45 ? 'bg-ochreLight text-ochre border-ochre/35' : 'bg-burgundyLight text-burgundy border-burgundy/35');
                    return `
                      <div class="rounded-xl border ${c.is_current ? 'border-borderwarm/70 bg-ivory/50 opacity-70' : 'border-borderwarm bg-white hover:border-sage/60'} p-3 flex flex-wrap items-center justify-between gap-3 transition-colors">
                        <div class="space-y-1 min-w-0 flex-1">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${scCls}">${sc}% збіг</span>
                            <a href="#/person/${encodeURIComponent(c.entry_id)}" target="_blank" rel="noopener" class="font-serif text-base font-bold text-ink hover:text-burgundy inline-flex items-center gap-1">
                              ${esc(c.surname)} ${esc(c.name)} <i data-lucide="external-link" class="w-3 h-3 text-muted"></i>
                            </a>
                            <span class="text-[11px] text-muted font-mono">#${esc(c.entry_id)}</span>
                            ${c.is_current ? '<span class="px-1.5 py-0.5 rounded bg-ivory border border-borderwarm text-[10px] font-semibold text-muted">Поточна особа</span>' : ''}
                            ${c.death_date ? `<span class="px-1.5 py-0.5 rounded ${c.death_age !== null && c.death_age < 14 ? 'bg-burgundy text-white' : 'bg-burgundyLight text-burgundy'} text-[10px] font-semibold">См.: ${esc(c.death_date)}${c.death_age !== null ? ` (${c.death_age} р.)` : ''}</span>` : (c.has_death ? '<span class="px-1.5 py-0.5 rounded bg-burgundyLight text-burgundy text-[10px] font-semibold">Є запис смерті</span>' : '')}
                          </div>
                          <p class="text-xs text-ink"><strong>Нар.:</strong> ${esc(c.birth_date || '—')} · ${esc(c.village || '—')}${c.house ? `, буд. №${esc(c.house)}` : ''}${c.book ? ` · <span class="text-muted">кн. ${esc(c.book)}${c.page ? `, с. ${esc(c.page)}` : ''}</span>` : ''}</p>
                          ${c.parents ? `<p class="text-[11px] text-muted"><strong class="text-ink/80">Батьки:</strong> ${esc(c.parents)}</p>` : ''}
                          ${(c.match_reasons || []).length ? `
                            <div class="flex flex-wrap gap-1 pt-0.5">
                              ${c.match_reasons.map(mr => {
                                const mCls = mr.ok === true ? 'bg-sageLight/70 text-sage border-sage/25' : (mr.ok === 'warn' ? 'bg-ochreLight/70 text-ochre border-ochre/25' : 'bg-burgundyLight/70 text-burgundy border-burgundy/25');
                                const mark = mr.ok === true ? '✓' : (mr.ok === 'warn' ? '⚠' : '✕');
                                return `<span class="px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${mCls}">${mark} ${esc(mr.text)}</span>`;
                              }).join('')}
                            </div>
                          ` : ''}
                        </div>
                        <div class="flex flex-col items-end gap-1.5 shrink-0">
                          ${c.is_current ? '' : `<button type="button" data-rel-pick-type="${esc(c.entry_type)}" data-rel-pick-id="${esc(c.entry_id)}" class="admin-rel-pick-cand-btn px-3.5 py-2 rounded-xl bg-sage text-white text-xs font-semibold hover:opacity-90">Обрати й переперевірити</button>`}
                          ${c.scan_url ? `<a href="${esc(c.scan_url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-medium text-sage hover:underline inline-flex items-center gap-1"><i data-lucide="file-text" class="w-3 h-3"></i>Скан народж.</a>` : ''}
                        </div>
                      </div>
                    `;
                  }).join('')}
                ` : '<p class="text-xs text-muted text-center py-8">Кандидатів не знайдено. Спробуйте змінити прізвище, розширити роки або прибрати батька/село та натиснути «Знайти».</p>')}
              </div>
            </div>
          </div>
        `;
      })() : '';

      const similarModalHtml = a.relSimilarModal ? (() => {
        const sm = a.relSimilarModal;
        const simItems = sm.items || [];
        const simSel = new Set((sm.selectedIds || []).map(Number));
        const pCard = sm.parent;
        const cCard = sm.approvedChild;
        const selCnt = simSel.size;
        return `
          <div id="admin-rel-similar-modal" class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
            <div class="bg-white rounded-2xl border border-borderwarm shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
              <div class="px-5 py-3.5 border-b border-borderwarm flex items-center justify-between bg-parchment/80">
                <div>
                  <h3 class="font-serif text-lg font-bold text-ink">Подібні зв’язки: інші діти цього ${sm.relation_type === 'mother_of' ? 'матері' : 'батька'}</h3>
                  <p class="text-xs text-muted mt-0.5">Перевірте адреси, номери будинків та зауваження і схваліть потрібні зв’язки однією кнопкою</p>
                </div>
                <button type="button" id="admin-rel-sim-close" class="p-1.5 rounded-lg text-muted hover:bg-ivory hover:text-ink"><i data-lucide="x" class="w-4 h-4"></i></button>
              </div>

              <div class="px-4 py-3 bg-sageLight/35 border-b border-sage/25 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div class="rounded-xl bg-white border border-borderwarm p-2.5 space-y-0.5">
                  <p class="text-[10px] font-bold uppercase tracking-wider text-muted">${sm.relation_type === 'mother_of' ? 'Мати' : 'Батько'}</p>
                  <p class="font-serif text-sm font-bold text-ink">${esc(pCard ? `${pCard.surname || ''} ${pCard.name || ''}`.trim() : '—')}</p>
                  <p class="text-[11px] text-muted">Нар. ${esc(pCard?.birth_date || '—')} · ${esc(pCard?.village || '—')}${pCard?.house ? `, буд. №${esc(pCard.house)}` : ''}</p>
                </div>
                <div class="rounded-xl bg-white border border-sage/40 p-2.5 space-y-0.5">
                  <p class="text-[10px] font-bold uppercase tracking-wider text-sage">✓ Щойно схвалена дитина</p>
                  <p class="font-serif text-sm font-bold text-ink">${esc(cCard ? `${cCard.surname || ''} ${cCard.name || ''}`.trim() : '—')}</p>
                  <p class="text-[11px] text-muted">Нар. ${esc(cCard?.birth_date || '—')} · ${esc(cCard?.village || '—')}${cCard?.house ? `, буд. №${esc(cCard.house)}` : ''}</p>
                </div>
              </div>

              <div class="px-4 py-2 border-b border-borderwarm bg-white flex items-center justify-between text-xs">
                <span class="text-muted">Знайдено ще <strong>${simItems.length}</strong> очікуючих дітей (попередньо відмічено безпечні збіги в тому ж селі):</span>
                <div class="flex items-center gap-2">
                  <button type="button" id="admin-rel-sim-sel-all" class="text-[11px] font-semibold text-burgundy hover:underline">Вибрати всі</button>
                  <button type="button" id="admin-rel-sim-sel-none" class="text-[11px] font-semibold text-muted hover:text-ink hover:underline">Зняти всі</button>
                </div>
              </div>

              <div class="p-4 overflow-y-auto space-y-2.5 flex-1 bg-parchment/20">
                ${simItems.map(it => {
                  const tc = it.to_card;
                  const isChk = simSel.has(Number(it.id));
                  const tm = tierMeta(it.audit_tier);
                  const nonGreen = (it.checks || []).filter(c => c.level !== 'green');
                  const href = profileHref(it.to_entry_type, it.to_entry_id, tc?.person_id);
                  return `
                    <label class="block rounded-xl border ${isChk ? 'border-sage bg-white ring-1 ring-sage/40' : 'border-borderwarm bg-white/80'} p-3 cursor-pointer hover:border-sage/70 transition-all">
                      <div class="flex items-start gap-3">
                        <input type="checkbox" data-rel-sim-chk="${it.id}" ${isChk ? 'checked' : ''} class="admin-rel-sim-chk mt-1 w-4 h-4 rounded border-borderwarm text-sage focus:ring-sage cursor-pointer shrink-0" />
                        <div class="min-w-0 flex-1 space-y-1">
                          <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <a href="${href}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="font-serif text-base font-bold text-ink hover:text-burgundy inline-flex items-center gap-1">
                                ${esc(tc ? `${tc.surname} ${tc.name}`.trim() : it.to_label)} <i data-lucide="external-link" class="w-3 h-3 text-muted"></i>
                              </a>
                              <span class="px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${tm.badge}">${it.audit_score}%</span>
                              <span class="text-[11px] font-mono text-muted">#${it.id}</span>
                            </div>
                            ${(tc?.scans || []).length ? `<a href="${esc(tc.scans[0].url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-parchment border border-borderwarm text-[11px] font-medium text-sage hover:border-sage"><i data-lucide="file-text" class="w-3 h-3"></i>${esc(tc.scans[0].label || 'Скан')}</a>` : ''}
                          </div>
                          <p class="text-xs text-ink">
                            <strong>Нар.:</strong> ${esc(tc?.birth_date || '—')}
                            ${tc?.death_date ? ` · <span class="text-burgundy font-medium">См.: ${esc(tc.death_date)}${tc.death_age !== null && tc.death_age !== undefined ? ` (${tc.death_age} р.)` : ''}</span>` : ''}
                            · <strong>Адреса:</strong> ${esc(tc?.village || '—')}${tc?.house ? `, буд. №${esc(tc.house)}` : ''}
                          </p>
                          ${tc?.parents ? `<p class="text-[11px] text-muted"><strong class="text-ink/80">Батьки в метриці:</strong> ${esc(tc.parents)}</p>` : ''}
                          ${nonGreen.length ? `
                            <div class="flex flex-wrap gap-1 pt-0.5">
                              ${nonGreen.map(ch => `<span class="px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${ch.level === 'red' ? 'bg-burgundyLight/70 text-burgundy border-burgundy/30' : 'bg-ochreLight/70 text-ochre border-ochre/30'}">${esc(ch.label)}</span>`).join('')}
                            </div>
                          ` : '<span class="inline-block px-2 py-0.5 rounded-md bg-sageLight text-sage text-[10.5px] font-semibold">✓ Без зауважень</span>'}
                        </div>
                      </div>
                    </label>
                  `;
                }).join('')}
              </div>

              <div class="px-5 py-3.5 border-t border-borderwarm bg-white flex flex-wrap items-center justify-between gap-2">
                <button type="button" id="admin-rel-sim-cancel" class="px-3.5 py-2 rounded-xl border border-borderwarm bg-parchment text-xs font-semibold text-muted hover:text-ink">Закрити без схвалення решти</button>
                <button type="button" id="admin-rel-sim-approve-btn" ${selCnt === 0 || sm.submitting ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sage text-white text-xs font-bold hover:opacity-90 disabled:opacity-40">
                  <i data-lucide="check-check" class="w-4 h-4"></i>${sm.submitting ? 'Схвалюю...' : `Схвалити вибрані (${selCnt})`}
                </button>
              </div>
            </div>
          </div>
        `;
      })() : '';

      return `
        <div class="space-y-4">
          <!-- Top Action Bar -->
          <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="font-serif text-lg font-bold text-ink">Аудит та модерація родинних зв’язків</h3>
              <p class="text-xs text-muted">16-точкова перевірка хронології, дівочих прізвищ, дідів/бабів, циклів та ШІ-помічник модератора</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="admin-rel-audit-btn" ${a.relAuditRunning ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-ochre/60 text-ochre text-xs font-semibold hover:bg-ochreLight transition-colors disabled:opacity-50">
                <i data-lucide="shield-alert" class="w-4 h-4"></i>
                <span>${a.relAuditRunning ? 'Перевіряю...' : 'Перевірити на аномалії'}</span>
              </button>
              <button type="button" id="admin-rel-ai-batch-btn" ${a.relAiBatchLoading ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:opacity-90 transition-colors disabled:opacity-50">
                <i data-lucide="sparkles" class="w-4 h-4"></i>
                <span>${a.relAiBatchLoading ? 'ШІ аналізує...' : 'ШІ-аналіз конфліктів'}</span>
              </button>
              ${(cnt.green_pending || 0) > 0 ? `
                <button type="button" id="admin-rel-bulk-approve-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage text-white text-xs font-semibold hover:opacity-90 transition-colors">
                  <i data-lucide="check-check" class="w-4 h-4"></i>Схвалити всі чисті (${cnt.green_pending})
                </button>
              ` : ''}
            </div>
          </div>

          ${a.relAuditBanner ? `
            <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm text-xs text-ink">
              ${a.relAuditBanner}
            </div>
          ` : ''}

          ${a.relUndoBanner ? `
            <div class="bg-ochreLight/70 rounded-2xl border border-ochre/40 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs text-ink">
              <span class="font-medium">${esc(a.relUndoBanner.label)}</span>
              <div class="flex items-center gap-2">
                <button type="button" id="admin-rel-undo-btn" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-ochre/50 text-ochre font-bold hover:bg-ochre hover:text-white transition-colors">
                  <i data-lucide="undo-2" class="w-3.5 h-3.5"></i>Скасувати (повернути в очікування)
                </button>
                <button type="button" id="admin-rel-undo-close" class="text-muted hover:text-ink px-1.5 font-semibold">✕</button>
              </div>
            </div>
          ` : ''}

          <!-- KPI Strip -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="bg-white rounded-2xl border border-burgundy/25 p-3.5 shadow-sm flex items-center justify-between">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-muted">🔴 Критичні</p>
                <p class="font-serif text-2xl font-bold text-burgundy mt-0.5">${cnt.red_pending || 0}</p>
              </div>
              <span class="w-9 h-9 rounded-xl bg-burgundyLight text-burgundy flex items-center justify-center"><i data-lucide="alert-octagon" class="w-4 h-4"></i></span>
            </div>
            <div class="bg-white rounded-2xl border border-ochre/25 p-3.5 shadow-sm flex items-center justify-between">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-muted">🟡 Увага</p>
                <p class="font-serif text-2xl font-bold text-ochre mt-0.5">${cnt.yellow_pending || 0}</p>
              </div>
              <span class="w-9 h-9 rounded-xl bg-ochreLight text-ochre flex items-center justify-center"><i data-lucide="alert-triangle" class="w-4 h-4"></i></span>
            </div>
            <div class="bg-white rounded-2xl border border-sage/25 p-3.5 shadow-sm flex items-center justify-between">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-muted">🟢 Чисті</p>
                <p class="font-serif text-2xl font-bold text-sage mt-0.5">${cnt.green_pending || 0}</p>
              </div>
              <span class="w-9 h-9 rounded-xl bg-sageLight text-sage flex items-center justify-center"><i data-lucide="shield-check" class="w-4 h-4"></i></span>
            </div>
            <div class="bg-white rounded-2xl border border-borderwarm p-3.5 shadow-sm flex items-center justify-between">
              <div>
                <p class="text-[11px] font-semibold uppercase tracking-wide text-muted">Схвалені</p>
                <p class="font-serif text-2xl font-bold text-ink mt-0.5">${cnt.approved || 0}</p>
              </div>
              <span class="w-9 h-9 rounded-xl bg-ivory text-ink flex items-center justify-center"><i data-lucide="check-circle-2" class="w-4 h-4"></i></span>
            </div>
          </div>

          <!-- Filters & Sort -->
          <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                ${[
                  ['all', `Усі (${cnt.all || 0})`],
                  ['pending', `Очікують (${cnt.pending || 0})`],
                  ['approved', `Схвалені (${cnt.approved || 0})`],
                  ['rejected', `Відхилені (${cnt.rejected || 0})`]
                ].map(([k, lbl]) => `
                  <button type="button" data-rel-st="${k}" class="admin-rel-st-btn px-3 py-1.5 rounded-full text-xs font-semibold border border-borderwarm ${curSt === k ? 'pill-active' : 'bg-white text-ink hover:border-burgundy'}">${lbl}</button>
                `).join('')}
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                ${[
                  ['all', 'Усі рівні'],
                  ['red', `🔴 Критичні (${cnt.red_pending || 0})`],
                  ['yellow', `🟡 Увага (${cnt.yellow_pending || 0})`],
                  ['green', `🟢 Чисті (${cnt.green_pending || 0})`]
                ].map(([k, lbl]) => `
                  <button type="button" data-rel-wflt="${k}" class="admin-rel-wflt-btn px-3 py-1.5 rounded-full text-xs font-semibold border ${curFlt === k ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-borderwarm hover:border-burgundy'}">${lbl}</button>
                `).join('')}
              </div>
            </div>

            ${checkCounts.length ? `
              <div class="pt-2.5 border-t border-borderwarm/60 flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-semibold text-muted mr-1">Тип аномалії:</span>
                <button type="button" data-rel-cc="all" class="admin-rel-cc-btn px-2.5 py-1 rounded-full text-[11px] font-semibold border ${curCheckCode === 'all' ? 'bg-ink text-white border-ink' : 'bg-parchment text-ink border-borderwarm hover:border-burgundy'}">Усі аномалії</button>
                ${checkCounts.map(cc => {
                  const isAct = curCheckCode === cc.code;
                  const baseCls = cc.level === 'red'
                    ? (isAct ? 'bg-burgundy text-white border-burgundy' : 'bg-burgundyLight/60 text-burgundy border-burgundy/30 hover:bg-burgundyLight')
                    : (isAct ? 'bg-ochre text-white border-ochre' : 'bg-ochreLight/60 text-ochre border-ochre/30 hover:bg-ochreLight');
                  return `<button type="button" data-rel-cc="${esc(cc.code)}" class="admin-rel-cc-btn px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${baseCls}">${cc.level === 'red' ? '🔴' : '🟡'} ${esc(cc.label)} (${cc.count})</button>`;
                }).join('')}
              </div>
            ` : ''}

            <div class="pt-3 border-t border-borderwarm/70 flex flex-wrap items-center gap-2">
              <div class="relative flex-1 min-w-[180px]">
                <input id="admin-rel-search-input" type="text" value="${esc(curQ)}" placeholder="Пошук за прізвищем, іменем, селом або #ID..." class="w-full px-3 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs text-ink" />
              </div>
              <select id="admin-rel-type-select" class="px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-medium text-ink">
                <option value="all" ${curType === 'all' ? 'selected' : ''}>Усі типи</option>
                <option value="father_of" ${curType === 'father_of' ? 'selected' : ''}>Батько — Дитина</option>
                <option value="mother_of" ${curType === 'mother_of' ? 'selected' : ''}>Мати — Дитина</option>
                <option value="spouse_of" ${curType === 'spouse_of' ? 'selected' : ''}>Подружжя</option>
              </select>
              <select id="admin-rel-source-select" class="px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-medium text-ink">
                <option value="all" ${curSrc === 'all' ? 'selected' : ''}>Усі джерела</option>
                <option value="gedcom" ${curSrc === 'gedcom' ? 'selected' : ''}>Імпорт GEDCOM</option>
                <option value="tree_ui" ${curSrc === 'tree_ui' ? 'selected' : ''}>Користувачі (Дерево)</option>
              </select>
              <select id="admin-rel-sort-select" class="px-2.5 py-1.5 rounded-xl bg-parchment border border-borderwarm text-xs font-medium text-ink">
                <option value="risk_desc" ${curSort === 'risk_desc' ? 'selected' : ''}>🔴 Спочатку критичні (0% → 100%)</option>
                <option value="score_desc" ${curSort === 'score_desc' ? 'selected' : ''}>🟢 Спочатку найнадійніші (100% → 0%)</option>
                <option value="newest" ${curSort === 'newest' ? 'selected' : ''}>Найновіші (#ID ↓)</option>
              </select>
              <button type="button" id="admin-rel-search-btn" class="px-3 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:opacity-90">Фільтрувати</button>
            </div>
          </div>

          <!-- Selection, View Mode, Page Size & Bulk Filter Reject Bar -->
          <div class="bg-white rounded-2xl border border-borderwarm px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex flex-wrap items-center gap-3">
              <label class="inline-flex items-center gap-2 cursor-pointer font-semibold text-ink select-none">
                <input type="checkbox" id="admin-rel-select-all" ${allPageSelected ? 'checked' : ''} ${!list.length ? 'disabled' : ''} class="w-4 h-4 rounded border-borderwarm text-burgundy focus:ring-burgundy cursor-pointer" />
                <span>Вибрати всі на сторінці (${list.length})</span>
              </label>
              <div class="inline-flex rounded-xl border border-borderwarm overflow-hidden bg-parchment/50">
                <button type="button" data-rel-view="cards" class="admin-rel-view-btn px-2.5 py-1 text-[11px] font-semibold ${curView === 'cards' ? 'bg-ink text-white' : 'text-muted hover:text-ink'}">Картки</button>
                <button type="button" data-rel-view="compact" class="admin-rel-view-btn px-2.5 py-1 text-[11px] font-semibold ${curView === 'compact' ? 'bg-ink text-white' : 'text-muted hover:text-ink'}">Компактний список</button>
              </div>
              <select id="admin-rel-limit-select" class="px-2 py-1 rounded-xl bg-parchment border border-borderwarm text-[11px] font-medium text-ink">
                ${[20, 50, 100].map(n => `<option value="${n}" ${curLimit === n ? 'selected' : ''}>${n} на сторінці</option>`).join('')}
              </select>
            </div>
            ${canBulkRejectByFilter ? `
              <button type="button" id="admin-rel-reject-filter-btn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-burgundyLight border border-burgundy/40 text-burgundy text-xs font-bold hover:bg-burgundy hover:text-white transition-colors">
                <i data-lucide="x-circle" class="w-3.5 h-3.5"></i>${esc(rejectFilterLabel)}
              </button>
            ` : ''}
          </div>

          ${selectedCount > 0 ? `
            <div class="sticky top-2 z-30 bg-ink text-white rounded-2xl px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 font-semibold">
                <span class="px-2.5 py-0.5 rounded-full bg-white/15">Вибрано: ${selectedCount}</span>
                <button type="button" id="admin-rel-clear-sel-btn" class="text-white/70 hover:text-white underline text-[11px]">Зняти вибір</button>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                ${curSt !== 'approved' ? `<button type="button" data-rel-bulk-sel="approve_selected" class="admin-rel-bulk-sel-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sage text-white font-semibold hover:opacity-90"><i data-lucide="check" class="w-3.5 h-3.5"></i>Схвалити (${selectedCount})</button>` : ''}
                ${curSt !== 'rejected' ? `<button type="button" data-rel-bulk-sel="reject_selected" class="admin-rel-bulk-sel-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-burgundy text-white font-semibold hover:opacity-90"><i data-lucide="x" class="w-3.5 h-3.5"></i>Відхилити (${selectedCount})</button>` : ''}
                ${curSt !== 'pending' ? `<button type="button" data-rel-bulk-sel="restore_selected" class="admin-rel-bulk-sel-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-ochre text-white font-semibold hover:opacity-90"><i data-lucide="undo-2" class="w-3.5 h-3.5"></i>Повернути в очікування (${selectedCount})</button>` : ''}
                <button type="button" data-rel-bulk-sel="delete_selected" class="admin-rel-bulk-sel-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 text-white/90 hover:bg-burgundy font-semibold" title="Видалити назавжди"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
              </div>
            </div>
          ` : ''}

          ${list.length ? `
            <div class="${curView === 'compact' ? 'space-y-2' : 'space-y-4'}">
              ${list.map((r, idx) => curView === 'compact' ? renderCompactRow(r, idx) : renderDetailedCard(r, idx)).join('')}
            </div>

            ${relTotalPages > 1 ? `
              <div class="flex items-center justify-between bg-white rounded-2xl border border-borderwarm px-4 py-3 text-xs">
                <span class="text-muted">Сторінка <strong>${relPage}</strong> із <strong>${relTotalPages}</strong> (усього за фільтром: ${relTotal})</span>
                <div class="flex items-center gap-2">
                  <button type="button" id="admin-rel-prev-page" ${relPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-xl border border-borderwarm font-semibold text-ink hover:border-burgundy disabled:opacity-40">← Назад</button>
                  <button type="button" id="admin-rel-next-page" ${relPage >= relTotalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-xl border border-borderwarm font-semibold text-ink hover:border-burgundy disabled:opacity-40">Далі →</button>
                </div>
              </div>
            ` : ''}
          ` : `
            <div class="bg-white rounded-2xl border border-borderwarm p-10 text-center text-sm text-muted">
              ${curSt === 'pending' ? 'Родинних зв’язків за вибраними фільтрами на модерації немає.' : 'Родинних зв’язків у вибраному статусі поки немає.'}
            </div>
          `}
        </div>
        ${replaceModalHtml}
        ${similarModalHtml}
      `;
    }

    function renderAdminMemoriesHtml() {
      const a = state.admin;
      const c = a.memCounts || { all: 0, pending: 0, approved: 0, rejected: 0 };
      const st = a.memStatus || 'all';
      const list = a.memories || [];
      const memPage = Number(a.memPage || 1);
      const memTotalPages = Number(a.memTotalPages || 1);
      const memTotal = Number(a.memTotal || list.length);
      const stBadge = {
        pending: 'bg-ochreLight text-ochre',
        approved: 'bg-sageLight text-sage',
        rejected: 'bg-ivory text-muted'
      };
      const stLabel = { pending: 'Очікує модерації', approved: 'Схвалено', rejected: 'Відхилено' };
      return `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-2">
            ${[['all', `Усі (${c.all})`], ['pending', `Очікують (${c.pending})`], ['approved', `Схвалені (${c.approved})`], ['rejected', `Відхилені (${c.rejected})`]].map(([k, lab]) => `
              <button type="button" data-mem-st="${k}" class="admin-mem-st-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-borderwarm ${st === k ? 'pill-active' : 'bg-white text-ink hover:border-burgundy'}">${lab}</button>
            `).join('')}
          </div>
          ${list.length ? `
            <div class="space-y-3">
              ${list.map(m => `
                <article class="bg-white rounded-2xl border border-borderwarm p-4 sm:p-5 shadow-sm space-y-3">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      <span class="px-2.5 py-0.5 rounded-full font-semibold ${stBadge[m.status] || 'bg-ivory text-muted'}">${stLabel[m.status] || esc(m.status)}</span>
                      ${(() => {
                        const targetHref = m.resolved_hash || m.profile_hash || (m.target_type === 'surname'
                          ? `#/surname/${encodeURIComponent(m.surname || m.target_id || '')}`
                          : (m.target_id ? `#/person/${encodeURIComponent(m.target_id)}` : ''));
                        const targetLabel = m.target_type === 'surname'
                          ? `Рід: ${esc(m.surname || m.target_id)}`
                          : `Особа: ${esc(m.person_name || m.surname || m.target_id)}`;
                        return targetHref
                          ? `<a href="${targetHref}" target="_blank" rel="noopener" title="Відкрити профіль у новій вкладці" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-parchment border border-borderwarm font-medium text-burgundy hover:border-burgundy hover:bg-burgundyLight/60 transition-colors">${targetLabel}<i data-lucide="external-link" class="w-3 h-3"></i></a>`
                          : `<span class="px-2.5 py-0.5 rounded-full bg-parchment border border-borderwarm font-medium text-ink">${targetLabel}</span>`;
                      })()}
                      ${m.village ? `<span class="text-muted">${esc(m.village)}${m.house ? `, буд. №${esc(m.house)}` : ''}</span>` : ''}
                    </div>
                    <span class="text-[11px] font-mono text-muted">#${m.id} · ${esc(String(m.created_at || '').slice(0, 16))}</span>
                  </div>
                  <div class="grid grid-cols-1 md:grid-cols-12 gap-4">
                    ${m.photo_data ? `
                      <div class="md:col-span-3">
                        <button type="button" data-admin-mem-id="${m.id}" class="admin-mem-photo-thumb block w-full rounded-xl overflow-hidden border border-borderwarm bg-parchment">
                          <img src="${esc(m.photo_data)}" alt="" class="w-full h-36 object-cover">
                        </button>
                      </div>
                    ` : ''}
                    <div class="${m.photo_data ? 'md:col-span-9' : 'md:col-span-12'} space-y-2.5">
                      <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
                        <span>Автор: <strong class="text-ink">${esc(m.author_name || '')}</strong></span>
                        ${m.author_contact ? `<span>Контакт: <strong class="text-burgundy">${esc(m.author_contact)}</strong></span>` : ''}
                      </div>
                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label class="block text-[11px] font-semibold text-muted mb-0.5">Рік / період</label>
                          <input type="text" data-mem-year="${m.id}" value="${esc(m.photo_year || '')}" class="w-full px-2.5 py-1.5 rounded-lg border border-borderwarm text-xs bg-parchment/40">
                        </div>
                        <div class="sm:col-span-2">
                          <label class="block text-[11px] font-semibold text-muted mb-0.5">Примітка адміна (внутрішня)</label>
                          <input type="text" data-mem-note="${m.id}" value="${esc(m.admin_note || '')}" placeholder="Причина відхилення або нотатка" class="w-full px-2.5 py-1.5 rounded-lg border border-borderwarm text-xs bg-parchment/40">
                        </div>
                      </div>
                      <div>
                        <label class="block text-[11px] font-semibold text-muted mb-0.5">Текст спогаду (можна підредагувати перед схваленням)</label>
                        <textarea data-mem-story="${m.id}" rows="3" class="w-full px-2.5 py-1.5 rounded-lg border border-borderwarm text-xs bg-parchment/40">${esc(m.story || '')}</textarea>
                      </div>
                      <div class="rounded-xl border border-sage/30 bg-sageLight/25 p-3 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <label class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sage">
                            <i data-lucide="heart-handshake" class="w-3.5 h-3.5"></i>Зворотнє повідомлення автору (подяка)
                          </label>
                          <div class="flex flex-wrap items-center gap-1.5">
                            ${m.author_reply ? `<span class="text-[10.5px] font-medium ${m.user_notified_at ? 'text-sage' : 'text-muted'}">${m.user_notified_at ? 'Прочитано на порталі' : 'Збережено для порталу'}</span>` : ''}
                            <button type="button" data-mem-tpl="${m.id}" class="admin-mem-tpl-btn px-2 py-0.5 rounded-lg border border-sage/40 bg-white text-[11px] font-semibold text-sage hover:bg-sage hover:text-white transition-colors">Шаблон подяки</button>
                          </div>
                        </div>
                        <textarea data-mem-reply="${m.id}" rows="2" placeholder="Напишіть подяку автору — вона збережеться як сповіщення на порталі, а також її можна одразу надіслати на email чи скопіювати..." class="w-full px-2.5 py-1.5 rounded-lg border border-borderwarm text-xs bg-white focus:outline-none focus:border-sage">${esc(m.author_reply || '')}</textarea>
                        <div class="flex flex-wrap items-center gap-2">
                          ${(() => {
                            const contact = String(m.author_contact || '').trim();
                            const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
                            const isTg = /^@[a-zA-Z0-9_]{3,}$/.test(contact) || /t\.me\//i.test(contact);
                            return `
                              ${isEmail ? `<button type="button" data-mem-email="${m.id}" class="admin-mem-email-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-[11px] font-semibold text-burgundy hover:border-burgundy transition-colors"><i data-lucide="mail" class="w-3.5 h-3.5"></i>Надіслати на email (${esc(contact)})</button>` : ''}
                              ${isTg ? `<button type="button" data-mem-tg="${m.id}" class="admin-mem-tg-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-[11px] font-semibold text-burgundy hover:border-burgundy transition-colors"><i data-lucide="send" class="w-3.5 h-3.5"></i>Написати в Telegram</button>` : ''}
                              <button type="button" data-mem-copy-reply="${m.id}" class="admin-mem-copy-reply-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-[11px] font-medium text-muted hover:text-ink hover:border-ink/40 transition-colors"><i data-lucide="copy" class="w-3 h-3"></i>Скопіювати з посиланням</button>
                            `;
                          })()}
                        </div>
                      </div>
                      <div class="flex flex-wrap items-center gap-2 pt-1">
                        ${m.status !== 'approved' ? `
                          <button type="button" data-mem-act="approve" data-mem-id="${m.id}" class="admin-mem-mod-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sage text-white text-xs font-semibold hover:bg-sage/90 transition-colors"><i data-lucide="check" class="w-3.5 h-3.5"></i>Схвалити</button>
                        ` : `
                          <span class="inline-flex items-center gap-1 text-xs font-semibold text-sage"><i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>Опубліковано на порталі</span>
                          <button type="button" data-mem-act="approve" data-mem-save="${m.id}" data-mem-id="${m.id}" class="admin-mem-mod-btn hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundyHover transition-colors"><i data-lucide="save" class="w-3.5 h-3.5"></i>Зберегти зміни</button>
                        `}
                        ${m.status !== 'rejected' ? `
                          <button type="button" data-mem-act="reject" data-mem-id="${m.id}" class="admin-mem-mod-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-ochreLight text-ochre text-xs font-semibold hover:bg-ochre hover:text-white transition-colors"><i data-lucide="x" class="w-3.5 h-3.5"></i>${m.status === 'approved' ? 'Зняти з публікації' : 'Відхилити'}</button>
                        ` : ''}
                        ${(() => {
                          const targetHref = m.resolved_hash || m.profile_hash || (m.target_type === 'surname'
                            ? `#/surname/${encodeURIComponent(m.surname || m.target_id || '')}`
                            : (m.target_id ? `#/person/${encodeURIComponent(m.target_id)}` : ''));
                          return targetHref
                            ? `<a href="${targetHref}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-ink text-xs font-semibold hover:border-burgundy hover:text-burgundy transition-colors ml-auto"><i data-lucide="external-link" class="w-3.5 h-3.5"></i>${m.target_type === 'surname' ? 'Відкрити рід' : 'Відкрити профіль'}</a>`
                            : '';
                        })()}
                        <button type="button" data-mem-act="delete" data-mem-id="${m.id}" class="admin-mem-mod-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-borderwarm text-muted text-xs font-semibold hover:text-burgundy hover:border-burgundy ${m.target_id || m.surname ? '' : 'ml-auto'}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i>Видалити</button>
                      </div>
                    </div>
                  </div>
                </article>
              `).join('')}
            </div>
            ${memTotalPages > 1 ? `
              <div class="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-borderwarm px-4 py-3 text-xs text-muted shadow-sm">
                <span>Сторінка <strong class="text-ink">${memPage}</strong> з <strong class="text-ink">${memTotalPages}</strong> · всього у фільтрі: <strong class="text-ink">${memTotal}</strong></span>
                <div class="flex items-center gap-2">
                  <button type="button" id="admin-mem-prev-btn" class="px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment/40 font-semibold text-ink hover:border-burgundy disabled:opacity-40" ${memPage <= 1 ? 'disabled' : ''}>← Попередня</button>
                  <button type="button" id="admin-mem-next-btn" class="px-3 py-1.5 rounded-xl border border-borderwarm bg-parchment/40 font-semibold text-ink hover:border-burgundy disabled:opacity-40" ${memPage >= memTotalPages ? 'disabled' : ''}>Наступна →</button>
                </div>
              </div>
            ` : ''}
          ` : `
            <div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">${(a.memStatus || 'pending') === 'pending' ? 'Нових спогадів та фото, які очікують модерації, наразі немає.' : 'Спогадів у вибраному статусі поки немає.'}</div>
          `}
        </div>
      `;
    }

    function renderAdminFbTopicsHtml() {
      const a = state.admin;
      const items = a.fbTopics || [];
      const editIt = a.fbEditId ? items.find(x => Number(x.id) === Number(a.fbEditId)) : null;
      const bmHref = getFbBookmarkletHref();
      const cands = a.fbImportCandidates || [];
      const checkedCount = cands.filter(c => c._checked).length;

      return `
        <div class="space-y-4">
          <!-- БЛОК 1: АВТОЗБІР ІЗ FACEBOOK (БУКМАРКЛЕТ + ШІ) -->
          <div class="bg-white rounded-2xl border border-ochre/40 p-5 shadow-sm space-y-4">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 class="font-serif text-xl font-bold text-ink flex items-center gap-2"><i data-lucide="sparkles" class="w-5 h-5 text-ochre"></i>Збір тем із Facebook-групи (Букмарклет + ШІ)</h2>
                <p class="text-xs text-muted mt-0.5">Працює прямо у вашому браузері без ризику блокування: скрипт зчитує видимі пости зі сторінки групи, а ШІ сам визначає прізвища, село, заголовок і відсіює дублікати.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <a href="${bmHref}" id="fb-bookmarklet-link" draggable="true" title="Перетягніть цю кнопку на панель закладок браузера" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors cursor-grab active:cursor-grabbing shadow-sm"><i data-lucide="bookmark-plus" class="w-4 h-4"></i>Зібрати пости FB → Кам’янка</a>
                <button type="button" id="fb-copy-bm-btn" class="px-3 py-2 rounded-xl border border-borderwarm bg-parchment/70 text-xs font-semibold text-ink hover:border-burgundy transition-colors">Скопіювати код</button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              <div class="p-3 rounded-xl bg-parchment/60 border border-borderwarm/80">
                <p class="font-semibold text-ink">1. Перетягніть кнопку один раз</p>
                <p class="text-muted mt-0.5">Схопіть бордову кнопку вище і перетягніть на панель закладок Chrome/Edge (Ctrl+Shift+B, якщо панель схована).</p>
              </div>
              <div class="p-3 rounded-xl bg-parchment/60 border border-borderwarm/80">
                <p class="font-semibold text-ink">2. Прокрутіть групу і клікніть</p>
                <p class="text-muted mt-0.5">Відкрийте <a href="https://www.facebook.com/groups/448332028280505" target="_blank" rel="noopener noreferrer" class="text-sage font-semibold hover:underline">групу у Facebook ↗</a>, прокрутіть стрічку (або відкрийте пост) і натисніть закладку.</p>
              </div>
              <div class="p-3 rounded-xl bg-parchment/60 border border-borderwarm/80">
                <p class="font-semibold text-ink">3. Перевірте й опублікуйте</p>
                <p class="text-muted mt-0.5">Пости автоматично прилетять сюди, ШІ розкладе їх по прізвищах — лишиться натиснути «Опублікувати вибрані».</p>
              </div>
            </div>

            ${a.fbImportWaiting ? `
              <div class="p-3.5 rounded-xl bg-ochre/10 border border-ochre/30 text-xs text-ink flex items-center gap-2">
                <i data-lucide="loader-2" class="w-4 h-4 text-ochre animate-spin shrink-0"></i>
                <span>Очікую передачу постів із вкладки Facebook... Якщо дані не з’явилися за 3 секунди — натисніть «Вставити вручну» нижче й вставте з буфера (<kbd class="px-1 py-0.5 rounded bg-white border border-borderwarm">Ctrl+V</kbd>).</span>
              </div>
            ` : ''}

            ${a.fbImportLoading ? `
              <div class="p-4 rounded-xl bg-parchment border border-borderwarm text-xs text-ink flex items-center gap-2.5">
                <i data-lucide="loader-2" class="w-4 h-4 text-burgundy animate-spin shrink-0"></i>
                <span>${esc(a.fbImportProgress || 'ШІ аналізує зібрані пости: виділяє родові обговорення, нормалізує прізвища й села та відсіює дублікати...')}</span>
              </div>
            ` : ''}

            ${a.fbImportError ? `
              <div class="p-3 rounded-xl bg-burgundyLight/60 border border-burgundy/30 text-xs text-burgundy flex flex-wrap items-center justify-between gap-2">
                <span>${esc(a.fbImportError)}</span>
                ${a.fbImportLastPayload ? '<button type="button" id="fb-retry-analyze-btn" class="px-3 py-1.5 rounded-lg bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 shrink-0">Повторити ШІ-розбір</button>' : ''}
              </div>
            ` : ''}

            ${a.fbImportStats && !a.fbImportLoading ? `
              <div class="p-3 rounded-xl bg-sageLight/60 border border-sage/30 text-xs text-ink flex flex-wrap items-center justify-between gap-2">
                <span>
                  ${a.fbImportStats.message
                    ? esc(a.fbImportStats.message)
                    : `Оброблено постів: <strong>${fmtNum(a.fbImportStats.analyzedCount)}</strong> · Родових тем: <strong>${fmtNum(cands.length)}</strong> · Дублікатів пропущено: <strong>${fmtNum(a.fbImportStats.skippedDuplicates)}</strong> · Відсіяно шуму: <strong>${fmtNum(a.fbImportStats.ignoredCount)}</strong>`}
                </span>
                ${cands.length ? '<button type="button" id="fb-clear-cands-btn" class="text-muted hover:text-burgundy underline">Очистити чергу</button>' : ''}
              </div>
            ` : ''}

            ${cands.length ? `
              <div class="space-y-2.5 pt-1">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs font-bold uppercase tracking-wider text-muted">Черга ШІ-кандидатів на публікацію (${fmtNum(checkedCount)} з ${fmtNum(cands.length)})</p>
                  <button type="button" id="fb-bulk-publish-btn" ${checkedCount ? '' : 'disabled'} class="px-4 py-2 rounded-xl bg-sage text-white text-xs font-semibold hover:bg-sage/90 disabled:opacity-40 transition-colors">Опублікувати вибрані (${fmtNum(checkedCount)})</button>
                </div>
                ${cands.map((c, idx) => `
                  <div class="p-3.5 rounded-xl border ${c._checked ? 'border-sage/50 bg-sageLight/20' : 'border-borderwarm bg-parchment/30 opacity-70'} space-y-2">
                    <div class="flex items-start gap-2.5">
                      <input type="checkbox" data-cand-chk="${idx}" class="fb-cand-chk mt-1 w-4 h-4 accent-[#2F5D50]" ${c._checked ? 'checked' : ''} />
                      <div class="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input type="text" data-cand-field="title" data-cand-idx="${idx}" value="${esc(c.title)}" placeholder="Назва теми" class="fb-cand-input px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-ink" />
                        <input type="text" data-cand-field="surnames" data-cand-idx="${idx}" value="${esc(c.surnames)}" placeholder="Прізвища через кому" class="fb-cand-input px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-xs text-ink" />
                        <input type="text" data-cand-field="village" data-cand-idx="${idx}" value="${esc(c.village)}" placeholder="Село (необов’язково)" class="fb-cand-input px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-xs text-ink" />
                        <input type="url" data-cand-field="url" data-cand-idx="${idx}" value="${esc(c.url)}" placeholder="Посилання на пост" class="fb-cand-input px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-xs text-sage" />
                        <input type="text" data-cand-field="description" data-cand-idx="${idx}" value="${esc(c.description)}" placeholder="Короткий опис" class="fb-cand-input md:col-span-2 px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-xs text-muted" />
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="pt-1 border-t border-borderwarm/70">
              <button type="button" id="fb-toggle-manual-paste" class="text-xs font-semibold text-burgundy hover:underline inline-flex items-center gap-1">
                <i data-lucide="clipboard-paste" class="w-3.5 h-3.5"></i>${a.fbShowManualPaste ? 'Сховати ручну ШІ-вставку' : 'Або вставити текст посту / JSON із буфера для ШІ-розбору'}
              </button>
              ${a.fbShowManualPaste ? `
                <form id="admin-fb-ai-paste-form" class="mt-3 p-3.5 rounded-xl bg-parchment/60 border border-borderwarm space-y-2.5">
                  <input id="fb-paste-url" type="url" placeholder="Посилання на пост у Facebook (необов’язково, якщо вставляєте JSON із букмарклета)" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs focus:outline-none focus:border-burgundy" />
                  <textarea id="fb-paste-text" rows="4" required placeholder="Вставте сюди скопійований текст посту з Facebook або натисніть Ctrl+V після букмарклета..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs focus:outline-none focus:border-burgundy"></textarea>
                  <button type="submit" ${a.fbImportLoading ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-ochre text-white text-xs font-semibold hover:bg-ochre/90 disabled:opacity-50 transition-colors">Розібрати через ШІ</button>
                </form>
              ` : ''}
            </div>
          </div>

          <!-- БЛОК 2: РУЧНЕ ДОДАВАННЯ / РЕДАГУВАННЯ ОДНІЄЇ ТЕМИ -->
          <div class="bg-white rounded-2xl border border-borderwarm p-5 shadow-sm space-y-4">
            <div>
              <h2 class="font-serif text-xl font-bold text-ink flex items-center gap-2"><i data-lucide="messages-square" class="w-5 h-5 text-[#1877F2]"></i>${editIt ? 'Редагувати тему з Facebook' : 'Додати тему вручну'}</h2>
              <p class="text-xs text-muted mt-0.5">У Бібліотеці ці записи <strong>не показуються</strong> — вони автоматично з’являються лише в <strong>Картках осіб</strong>, у яких збігається прізвище (та село, якщо вказано).</p>
            </div>
            <form id="admin-fb-topic-form" class="p-4 rounded-xl bg-parchment/60 border border-borderwarm space-y-3">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold uppercase text-muted mb-1">Назва обговорення *</label>
                  <input id="fb-t-title" type="text" required value="${esc(editIt?.title || '')}" placeholder="Напр.: Старе весільне фото роду Солтисів із Липника (~1924)" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-burgundy" />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase text-muted mb-1">Посилання на пост у Facebook *</label>
                  <input id="fb-t-url" type="url" required value="${esc(editIt?.url || '')}" placeholder="https://www.facebook.com/groups/448332028280505/posts/..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-burgundy" />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase text-muted mb-1">Прізвища через кому *</label>
                  <input id="fb-t-surnames" type="text" required value="${esc(editIt?.surnames || '')}" placeholder="Напр.: Солтис, Сулим, Коваль" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-burgundy" />
                </div>
                <div>
                  <label class="block text-[11px] font-bold uppercase text-muted mb-1">Село (необов’язково — порожнє для всіх сіл)</label>
                  <input id="fb-t-village" type="text" value="${esc(editIt?.village || '')}" placeholder="Напр.: Липник" class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-burgundy" />
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase text-muted mb-1">Короткий опис (1–2 речення, необов’язково)</label>
                <input id="fb-t-desc" type="text" value="${esc(editIt?.description || '')}" placeholder="Про що саме це обговорення, які роки або деталі знайдено..." class="w-full px-3 py-2 rounded-xl border border-borderwarm bg-white text-sm focus:outline-none focus:border-burgundy" />
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="submit" class="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold hover:bg-burgundy/90 transition-colors">${editIt ? 'Зберегти зміни' : '+ Додати тему з Facebook'}</button>
                ${editIt ? '<button type="button" id="fb-t-cancel-edit" class="px-3 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-muted hover:text-ink">Скасувати</button>' : ''}
              </div>
            </form>
          </div>

          <!-- БЛОК 3: СПИСОК ЗБЕРЕЖЕНИХ ТЕМ -->
          <div class="space-y-2.5">
            ${items.length ? items.map(it => `
              <div class="bg-white rounded-2xl border border-borderwarm p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="space-y-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span class="font-mono text-muted">#${it.id}</span>
                    <span class="px-2 py-0.5 rounded-full bg-parchment border border-borderwarm font-semibold text-ink">${esc(it.surnames)}</span>
                    ${it.village ? `<span class="px-2 py-0.5 rounded-full bg-sageLight text-sage font-semibold">${esc(it.village)}</span>` : '<span class="text-muted">Усі села</span>'}
                  </div>
                  <p class="font-serif font-bold text-ink text-base">${esc(it.title)}</p>
                  ${it.description ? `<p class="text-xs text-muted">${esc(it.description)}</p>` : ''}
                  <a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" class="text-xs text-sage hover:underline truncate block">${esc(it.url)}</a>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button type="button" data-fb-edit="${it.id}" class="fb-edit-btn px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy">Редагувати</button>
                  <button type="button" data-fb-del="${it.id}" class="fb-del-btn px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-burgundy hover:bg-burgundyLight">Видалити</button>
                </div>
              </div>
            `).join('') : '<div class="bg-white rounded-2xl border border-borderwarm p-8 text-center text-sm text-muted">Поки що не додано жодної теми з Facebook-групи.</div>'}
          </div>
        </div>
      `;
    }

    async function loadAdminUsers() {
      if (!isFullAdmin()) return;
      const a = state.admin;
      a.usersLoading = true;
      if (state.route === 'admin' && a.tab === 'users') {
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      }
      try {
        const qs = `q=${encodeURIComponent(a.userSearch || '')}&role=${encodeURIComponent(a.userFilter || 'all')}`;
        const res = await apiGetAdmin(`admin/users?${qs}`, a.key);
        a.users = res.users || [];
        a.invites = res.invites || [];
        a.userCounts = res.counts || a.userCounts;
      } catch (err) {
        showToast('Помилка завантаження користувачів: ' + err.message);
      } finally {
        a.usersLoading = false;
        if (state.route === 'admin' && a.tab === 'users') {
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents(); lucide.createIcons();
        }
      }
    }

    async function loadAdminAuditLog(scrollTop = false, autoFallbackAllDays = false) {
      if (!isStaff()) return;
      const a = state.admin;
      a.auditLoading = true;
      if (state.route === 'admin' && a.tab === 'audit') {
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      }
      try {
        const qs = new URLSearchParams({
          page: String(a.auditPage || 1),
          limit: '50'
        });
        if (a.auditDay) qs.set('day', a.auditDay);
        if (a.auditAction && a.auditAction !== 'all') qs.set('action', a.auditAction);
        if (a.auditActor && a.auditActor !== 'all') qs.set('actor', a.auditActor);
        if (a.auditHideAutoMerge) qs.set('hideAutoMerge', '1');
        if ((a.auditQuery || '').trim()) qs.set('q', a.auditQuery.trim());
        const res = await apiGetAdmin(`admin/audit-log?${qs.toString()}`, a.key);
        a.auditLog = res.items || [];
        a.auditTotal = Number(res.total || 0);
        a.auditAllDaysTotal = Number(res.allDaysTotal ?? a.auditTotal);
        a.auditPage = Number(res.page || 1);
        a.auditTotalPages = Number(res.totalPages || 1);
        a.auditDays = res.days || [];
        a.auditActors = res.actors || [];
        a.auditActions = res.actions || [];
        if (autoFallbackAllDays && a.auditDay && a.auditTotal === 0 && a.auditAllDaysTotal > 0) {
          const prevDay = a.auditDay;
          a.auditDay = '';
          a.auditPage = 1;
          showToast(`За ${prevDay.split('-').reverse().join('.')} таких подій немає — показано за всі дні (${a.auditAllDaysTotal})`);
          return loadAdminAuditLog(scrollTop, false);
        }
      } catch (err) {
        showToast('Помилка завантаження журналу: ' + err.message);
      } finally {
        a.auditLoading = false;
        if (state.route === 'admin' && a.tab === 'audit') {
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents(); lucide.createIcons();
          if (scrollTop) document.getElementById('admin-audit-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }

    async function loadAdminReports() {
      const a = state.admin;
      if (!isStaff()) return;
      a.error = '';
      try {
        const [res, mRes, fbRes, memRes, relRes, peRes, pListRes, psRes, peEvRes] = await Promise.all([
          apiGetAdmin(`reports?status=${encodeURIComponent(a.status || 'all')}`, a.key),
          apiGetAdmin(`messages?status=${encodeURIComponent(a.msgStatus || 'all')}`, a.key),
          apiGetAdmin('admin/fb-topics', a.key).catch(() => ({ items: [] })),
          apiGetAdmin(`admin/memories?status=${encodeURIComponent(a.memStatus || 'all')}&page=${encodeURIComponent(a.memPage || 1)}&limit=50`, a.key).catch(() => ({ items: [], counts: { all: 0, pending: 0, approved: 0, rejected: 0 }, page: 1, totalPages: 1, total: 0 })),
          apiGetAdmin(`admin/relations?status=${encodeURIComponent(a.relStatus || 'pending')}&tier=${encodeURIComponent(a.relWarnFilter || 'all')}&checkCode=${encodeURIComponent(a.relCheckCode || 'all')}&relType=${encodeURIComponent(a.relTypeFilter || 'all')}&source=${encodeURIComponent(a.relSourceFilter || 'all')}&sort=${encodeURIComponent(a.relSort || 'risk_desc')}&q=${encodeURIComponent(a.relQuery || '')}&page=${encodeURIComponent(a.relPage || 1)}&limit=${encodeURIComponent(a.relLimit || 50)}`, a.key).catch(() => ({ items: [], counts: { all: 0, pending: 0, approved: 0, rejected: 0 }, checkCounts: [], page: 1, totalPages: 1, total: 0 })),
          apiGetAdmin('admin/person-edits', a.key).catch(() => ({ items: [], counts: { all: 0, pending: 0, approved: 0, rejected: 0 } })),
          apiGetAdmin(`admin/persons?q=${encodeURIComponent(a.personsQuery || '')}&page=${encodeURIComponent(a.personsPage || 1)}&limit=100`, a.key).catch(() => ({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 })),
          apiGetAdmin('admin/person-sources?status=pending', a.key).catch(() => ({ items: [] })),
          apiGetAdmin(`admin/person-events?status=${encodeURIComponent(a.peEvStatus || 'pending')}&type=${encodeURIComponent(a.peEvType || 'all')}&tier=${encodeURIComponent(a.peEvTier || 'all')}&sort=${encodeURIComponent(a.peEvSort || 'default')}&page=${encodeURIComponent(a.peEvPage || 1)}&limit=50`, a.key).catch(() => ({ items: [], counts: { all: 0, pending: 0, approved: 0, rejected: 0 }, page: 1, totalPages: 1, total: 0 }))
        ]);
        a.items = res.items || [];
        a.fbTopics = fbRes?.items || [];
        a.memories = memRes?.items || [];
        a.memCounts = memRes?.counts || { all: 0, pending: 0, approved: 0, rejected: 0 };
        a.memPage = Number(memRes?.page || 1);
        a.memTotalPages = Number(memRes?.totalPages || 1);
        a.memTotal = Number(memRes?.total ?? a.memories.length);
        a.relations = relRes?.items || [];
        a.relCounts = relRes?.counts || { all: 0, pending: 0, approved: 0, rejected: 0 };
        a.relCheckCounts = relRes?.checkCounts || [];
        a.relPage = Number(relRes?.page || 1);
        a.relTotalPages = Number(relRes?.totalPages || 1);
        a.relTotal = Number(relRes?.total ?? a.relations.length);
        a.personEdits = peRes?.items || [];
        a.personEditCounts = peRes?.counts || { all: 0, pending: 0, approved: 0, rejected: 0 };
        a.personsList = pListRes?.items || [];
        a.personsTotal = Number(pListRes?.total ?? a.personsList.length);
        a.personsPage = Number(pListRes?.page || 1);
        a.personsLimit = Number(pListRes?.limit || 100);
        a.personsTotalPages = Number(pListRes?.totalPages || 1);
        a.personSourcesPending = psRes?.items || [];
        a.personEvents = peEvRes?.items || [];
        a.personEventsCounts = peEvRes?.counts || { all: 0, pending: 0, approved: 0, rejected: 0 };
        a.peEvTypeCounts = peEvRes?.typeCounts || { all: 0, death: 0, marriage: 0, birth: 0 };
        a.peEvTierCounts = peEvRes?.tierCounts || { all: 0, green: 0, yellow: 0, red: 0, dup_metric: 0 };
        a.peEvPage = Number(peEvRes?.page || 1);
        a.peEvTotalPages = Number(peEvRes?.totalPages || 1);
        a.peEvTotal = Number(peEvRes?.total ?? a.personEvents.length);
        a.peEvSelected = {};
        a.counts = res.counts || { all: 0, new: 0, in_progress: 0, fixed: 0, rejected: 0 };
        a.messages = mRes.items || [];
        a.msgCounts = mRes.counts || { all: 0, new: 0, replied: 0, archived: 0 };
        a.loaded = true;
        const _pendM = Number(a.memCounts?.pending || 0);
        const _pendR = Number(a.counts?.new || 0);
        const _pendC = Number(a.msgCounts?.new || 0);
        const _pendRel = Number(a.relCounts?.pending || 0);
        const _pendPer = Number(a.personEditCounts?.pending || 0) + Number((a.personSourcesPending || []).length) + Number(a.personEventsCounts?.pending || 0);
        if (state.staffPending) {
          state.staffPending.total = _pendM + _pendR + _pendC + _pendRel + _pendPer;
          if (state.staffPending.memories) state.staffPending.memories.count = _pendM;
          if (state.staffPending.reports) state.staffPending.reports.count = _pendR;
          if (state.staffPending.messages) state.staffPending.messages.count = _pendC;
          if (state.staffPending.relations) state.staffPending.relations.count = _pendRel;
        }
        renderAuthHeader();
        if (!state.library.loaded) { try { const lr = await apiGet('library?limit=200'); state.library.items = lr.items || []; state.library.counts = lr.counts || { all: state.library.items.length }; state.library.loaded = true; } catch (_) {} }
        if (isFullAdmin()) { apiGetAdmin('admin/errors?status=open&source=all', a.key).then(d => { if (d && d.counts) { a.errorLogCounts = d.counts; if (a.tab === 'errors') { a.errorLogs = d.items || []; document.getElementById('app-root').innerHTML = renderAdminPage(); bindAdminEvents(); lucide.createIcons(); } } }).catch(() => {}); }
        if (isFullAdmin() && (a.tab === 'analytics' || !a.analytics.data)) { apiGetAdmin(`admin/analytics?days=${a.analytics.days || 30}`, a.key).then(r => { a.analytics.data = r; if (state.route === 'admin') { document.getElementById('app-root').innerHTML = renderAdminPage(); bindAdminEvents(); lucide.createIcons(); if (a.tab === 'analytics') initAdminAnalyticsChart(); } }).catch(() => {}); }
        if (a.key) sessionStorage.setItem('kv_admin_key', a.key);
        if (isFullAdmin() && a.tab === 'users') loadAdminUsers();
        if (isStaff() && a.tab === 'audit') loadAdminAuditLog();
        if (a.fbImportPendingPosts && a.fbImportPendingPosts.length && !a.fbImportLoading) {
          const pending = a.fbImportPendingPosts.slice();
          a.fbImportPendingPosts = [];
          setTimeout(() => runFbTopicsAiAnalyze({ posts: pending }), 50);
        }
      } catch (err) {
        a.loaded = false;
        a.error = err.message || 'Помилка доступу';
        sessionStorage.removeItem('kv_admin_key');
      }
      if (state.route === 'admin') {
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
      }
    }

    function bindAdminEvents() {
      document.getElementById('admin-login-form')?.addEventListener('submit', e => {
        e.preventDefault();
        state.admin.key = document.getElementById('admin-key-input').value.trim();
        loadAdminReports();
      });
      document.getElementById('admin-logout')?.addEventListener('click', () => {
        state.admin.key = ''; state.admin.loaded = false; state.admin.items = [];
        sessionStorage.removeItem('kv_admin_key');
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      });
      document.getElementById('admin-refresh')?.addEventListener('click', () => loadAdminReports());

      const rerenderAdminKeepScroll = () => {
        const sy = window.scrollY;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        window.scrollTo(0, sy);
      };

      const reloadAdminRelationsOnly = async (keepScroll = false) => {
        const a = state.admin;
        const sy = window.scrollY;
        try {
          const relRes = await apiGetAdmin(`admin/relations?status=${encodeURIComponent(a.relStatus || 'pending')}&tier=${encodeURIComponent(a.relWarnFilter || 'all')}&checkCode=${encodeURIComponent(a.relCheckCode || 'all')}&relType=${encodeURIComponent(a.relTypeFilter || 'all')}&source=${encodeURIComponent(a.relSourceFilter || 'all')}&sort=${encodeURIComponent(a.relSort || 'risk_desc')}&q=${encodeURIComponent(a.relQuery || '')}&page=${encodeURIComponent(a.relPage || 1)}&limit=${encodeURIComponent(a.relLimit || 50)}`, a.key);
          a.relations = relRes?.items || [];
          a.relCounts = relRes?.counts || a.relCounts;
          a.relCheckCounts = relRes?.checkCounts || [];
          a.relPage = Number(relRes?.page || 1);
          a.relTotalPages = Number(relRes?.totalPages || 1);
          a.relTotal = Number(relRes?.total ?? a.relations.length);
          const visibleSet = new Set(a.relations.map(r => Number(r.id)));
          a.relSelectedIds = (a.relSelectedIds || []).filter(id => visibleSet.has(Number(id)));
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        if (keepScroll) window.scrollTo(0, sy);
      };

      document.querySelectorAll('.admin-rel-st-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.relStatus = btn.dataset.relSt || 'all';
        state.admin.relCheckCode = 'all';
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      }));
      document.querySelectorAll('.admin-rel-wflt-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.relWarnFilter = btn.dataset.relWflt || 'all';
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      }));
      document.querySelectorAll('.admin-rel-cc-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.relCheckCode = btn.dataset.relCc || 'all';
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      }));
      document.getElementById('admin-rel-type-select')?.addEventListener('change', (e) => {
        state.admin.relTypeFilter = e.target.value || 'all';
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      });
      document.getElementById('admin-rel-source-select')?.addEventListener('change', (e) => {
        state.admin.relSourceFilter = e.target.value || 'all';
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      });
      document.getElementById('admin-rel-sort-select')?.addEventListener('change', (e) => {
        state.admin.relSort = e.target.value || 'risk_desc';
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      });
      document.getElementById('admin-rel-limit-select')?.addEventListener('change', (e) => {
        state.admin.relLimit = Number(e.target.value) || 50;
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      });
      document.querySelectorAll('.admin-rel-view-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.relViewMode = btn.dataset.relView === 'compact' ? 'compact' : 'cards';
        rerenderAdminKeepScroll();
      }));
      document.querySelectorAll('.admin-rel-expand-btn').forEach(btn => btn.addEventListener('click', () => {
        const id = Number(btn.dataset.relExpandId);
        const set = new Set((state.admin.relExpandedIds || []).map(Number));
        if (set.has(id)) set.delete(id); else set.add(id);
        state.admin.relExpandedIds = Array.from(set);
        rerenderAdminKeepScroll();
      }));
      document.getElementById('admin-rel-search-btn')?.addEventListener('click', () => {
        state.admin.relQuery = (document.getElementById('admin-rel-search-input')?.value || '').trim();
        state.admin.relSelectedIds = [];
        state.admin.relPage = 1;
        reloadAdminRelationsOnly();
      });
      document.getElementById('admin-rel-search-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          state.admin.relQuery = (e.target.value || '').trim();
          state.admin.relSelectedIds = [];
          state.admin.relPage = 1;
          reloadAdminRelationsOnly();
        }
      });
      document.getElementById('admin-rel-prev-page')?.addEventListener('click', () => {
        state.admin.relPage = Math.max(1, Number(state.admin.relPage || 1) - 1);
        state.admin.relSelectedIds = [];
        reloadAdminRelationsOnly();
      });
      document.getElementById('admin-rel-next-page')?.addEventListener('click', () => {
        state.admin.relPage = Math.min(Number(state.admin.relTotalPages || 1), Number(state.admin.relPage || 1) + 1);
        state.admin.relSelectedIds = [];
        reloadAdminRelationsOnly();
      });

      // Selection checkboxes (Select All + Shift+click range)
      document.getElementById('admin-rel-select-all')?.addEventListener('change', (e) => {
        const checked = !!e.target.checked;
        state.admin.relSelectedIds = checked ? (state.admin.relations || []).map(r => Number(r.id)) : [];
        rerenderAdminKeepScroll();
      });
      document.querySelectorAll('.admin-rel-chk').forEach(chk => chk.addEventListener('click', (e) => {
        const id = Number(chk.dataset.relChkId);
        const idx = Number(chk.dataset.relChkIdx);
        const set = new Set((state.admin.relSelectedIds || []).map(Number));
        const list = state.admin.relations || [];
        if (e.shiftKey && Number.isInteger(state.admin.relLastCheckedIdx) && state.admin.relLastCheckedIdx >= 0) {
          const lo = Math.min(state.admin.relLastCheckedIdx, idx);
          const hi = Math.max(state.admin.relLastCheckedIdx, idx);
          for (let i = lo; i <= hi; i++) {
            const rid = Number(list[i]?.id);
            if (!rid) continue;
            if (chk.checked) set.add(rid); else set.delete(rid);
          }
        } else {
          if (chk.checked) set.add(id); else set.delete(id);
        }
        state.admin.relLastCheckedIdx = idx;
        state.admin.relSelectedIds = Array.from(set);
        rerenderAdminKeepScroll();
      }));
      document.getElementById('admin-rel-clear-sel-btn')?.addEventListener('click', () => {
        state.admin.relSelectedIds = [];
        rerenderAdminKeepScroll();
      });

      // Bulk actions on selected IDs
      document.querySelectorAll('.admin-rel-bulk-sel-btn').forEach(btn => btn.addEventListener('click', async () => {
        const action = btn.dataset.relBulkSel;
        const ids = (state.admin.relSelectedIds || []).map(Number).filter(Boolean);
        if (!ids.length) return;
        const confirmMsg = {
          approve_selected: `Схвалити вибрані ${ids.length} родинних зв’язків?`,
          reject_selected: `Відхилити вибрані ${ids.length} родинних зв’язків?`,
          restore_selected: `Повернути вибрані ${ids.length} зв’язків у статус «Очікують»?`,
          delete_selected: `Видалити назавжди вибрані ${ids.length} родинних зв’язків? Цю дію не можна скасувати.`
        }[action];
        if (!await kvConfirm(confirmMsg)) return;
        btn.disabled = true;
        try {
          const res = await apiPost('admin/relations/bulk-moderate', { action, ids }, adminHeaders());
          const ch = Number(res.changed || 0);
          state.admin.relSelectedIds = [];
          if (action === 'reject_selected' && ch > 0) {
            state.admin.relUndoBanner = { label: `Масово відхилено ${ch} вибраних зв’язків.`, ids: res.ids || ids };
          } else if (action === 'approve_selected' && ch > 0) {
            state.admin.relUndoBanner = { label: `Масово схвалено ${ch} вибраних зв’язків.`, ids: res.ids || ids };
          }
          showToast(action === 'approve_selected' ? `Схвалено: ${ch}` : (action === 'reject_selected' ? `Відхилено: ${ch}` : (action === 'restore_selected' ? `Повернуто в очікування: ${ch}` : `Видалено: ${ch}`)));
          await reloadAdminRelationsOnly(true);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false;
        }
      }));

      // Bulk reject ALL matching current filter (e.g. all criticals or specific anomaly)
      document.getElementById('admin-rel-reject-filter-btn')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const a = state.admin;
        const total = Number(a.relTotal || 0);
        if (!total) return;
        const scopeDesc = a.relCheckCode && a.relCheckCode !== 'all'
          ? `з аномалією «${(a.relCheckCounts || []).find(x => x.code === a.relCheckCode)?.label || a.relCheckCode}»`
          : (a.relWarnFilter === 'red' ? 'із рівнем «🔴 Критичні»' : (a.relWarnFilter === 'yellow' ? 'із рівнем «🟡 Увага»' : 'за поточним фільтром'));
        if (!await kvConfirm(`Відхилити одразу ВСІ ${total} очікуючих зв’язків ${scopeDesc}?\n\nПісля дії ви зможете скасувати її кнопкою «Скасувати» або відновити будь-який зв’язок у вкладці «Відхилені».`)) return;
        btn.disabled = true;
        try {
          const res = await apiPost('admin/relations/bulk-moderate', {
            action: 'reject_by_filter',
            tier: a.relWarnFilter || 'all',
            checkCode: a.relCheckCode || 'all',
            relType: a.relTypeFilter || 'all',
            source: a.relSourceFilter || 'all',
            q: a.relQuery || ''
          }, adminHeaders());
          const rej = Number(res.rejected || 0);
          a.relSelectedIds = [];
          if (rej > 0 && Array.isArray(res.ids) && res.ids.length) {
            a.relUndoBanner = { label: `Масово відхилено ${rej} зв’язків (${scopeDesc}).`, ids: res.ids };
          }
          showToast(`Масово відхилено зв’язків: ${rej}`);
          await reloadAdminRelationsOnly();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false;
        }
      });

      // Undo mass action banner
      document.getElementById('admin-rel-undo-btn')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const ids = state.admin.relUndoBanner?.ids || [];
        if (!ids.length) return;
        btn.disabled = true;
        try {
          const res = await apiPost('admin/relations/bulk-moderate', { action: 'restore_selected', ids }, adminHeaders());
          state.admin.relUndoBanner = null;
          showToast(`Скасовано! Повернуто в очікування: ${res.changed || 0}`);
          await reloadAdminRelationsOnly();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false;
        }
      });
      document.getElementById('admin-rel-undo-close')?.addEventListener('click', () => {
        state.admin.relUndoBanner = null;
        rerenderAdminKeepScroll();
      });

      document.getElementById('admin-rel-audit-btn')?.addEventListener('click', async () => {
        const a = state.admin;
        if (a.relAuditRunning) return;
        a.relAuditRunning = true;
        let offset = 0;
        let done = false;
        let totalProc = 0;
        let totalT = 0;
        const totSum = { red: 0, yellow: 0, green: 0 };
        try {
          while (!done) {
            a.relAuditBanner = `<div class="space-y-1.5"><div class="flex justify-between font-semibold"><span>Виконую 16-точковий аудит зв’язків...</span><span>${totalT ? Math.min(100, Math.round((totalProc / totalT) * 100)) : 5}%</span></div><div class="w-full h-2 rounded-full bg-ivory overflow-hidden"><div class="h-full bg-ochre" style="width:${totalT ? Math.min(100, Math.round((totalProc / totalT) * 100)) : 5}%"></div></div></div>`;
            document.getElementById('app-root').innerHTML = renderAdminPage(); bindAdminEvents(); lucide.createIcons();
            const res = await apiPost('admin/relations/audit', { offset, limit: 300, status: 'pending' }, adminHeaders());
            totalProc += Number(res.processed || 0);
            totalT = Number(res.totalTargets || totalProc);
            totSum.red += Number(res.summary?.red || 0);
            totSum.yellow += Number(res.summary?.yellow || 0);
            totSum.green += Number(res.summary?.green || 0);
            offset = Number(res.nextOffset || (offset + 300));
            done = !!res.done || Number(res.processed || 0) === 0;
          }
          a.relAuditBanner = `<div class="flex flex-wrap items-center justify-between gap-2"><span><strong>Аудит завершено:</strong> перевірено ${totalProc} зв’язків — 🔴 <strong class="text-burgundy">${totSum.red} критичних</strong>, 🟡 <strong class="text-ochre">${totSum.yellow} із зауваженнями</strong>, 🟢 <strong class="text-sage">${totSum.green} чистих</strong>.</span><button type="button" id="admin-rel-audit-close" class="text-muted hover:text-ink font-semibold">Приховати</button></div>`;
          showToast(`Аудит завершено: ${totSum.red} критичних, ${totSum.yellow} із зауваженнями, ${totSum.green} чистих`);
        } catch (err) {
          a.relAuditBanner = `<span class="text-burgundy font-semibold">Помилка аудиту: ${esc(err.message)}</span>`;
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        } finally {
          a.relAuditRunning = false;
          await reloadAdminRelationsOnly();
        }
      });
      document.getElementById('admin-rel-audit-close')?.addEventListener('click', () => {
        state.admin.relAuditBanner = '';
        rerenderAdminKeepScroll();
      });

      document.getElementById('admin-rel-ai-batch-btn')?.addEventListener('click', async () => {
        const a = state.admin;
        const targets = (a.relations || []).filter(r => r.status === 'pending' && r.audit_tier !== 'green').slice(0, 12);
        if (!targets.length) {
          showToast('На цій сторінці немає конфліктних (🔴/🟡) зв’язків для ШІ-аналізу.');
          return;
        }
        a.relAiBatchLoading = true;
        rerenderAdminKeepScroll();
        try {
          const res = await apiPost('admin/relations/ai-check', { ids: targets.map(t => t.id) }, adminHeaders());
          a.relAiBatch = { ...(a.relAiBatch || {}), ...(res.verdicts || {}) };
          showToast(`ШІ проаналізував ${targets.length} конфліктних зв’язків!`);
        } catch (err) {
          showToast(cabText('Помилка ШІ: ', 'AI error: ', 'Błąd AI: ') + err.message);
        } finally {
          a.relAiBatchLoading = false;
          rerenderAdminKeepScroll();
        }
      });

      document.querySelectorAll('.admin-rel-deep-ai-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.relDeepId);
        state.admin.relAiDeepLoadingId = id;
        rerenderAdminKeepScroll();
        try {
          const res = await apiPost('admin/relations/deep-ai-check', { id }, adminHeaders());
          state.admin.relAiDeep = { ...(state.admin.relAiDeep || {}), [String(id)]: res.analysis };
          showToast(`Глибокий ШІ-аналіз для #${id} готовий`);
        } catch (err) {
          showToast(cabText('Помилка ШІ: ', 'AI error: ', 'Błąd AI: ') + err.message);
        } finally {
          state.admin.relAiDeepLoadingId = 0;
          rerenderAdminKeepScroll();
        }
      }));

      document.querySelectorAll('.admin-rel-qswap-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.relQswapId);
        const side = btn.dataset.relQswapSide === 'to' ? 'to' : 'from';
        const entry_type = btn.dataset.relQswapType || 'birth';
        const entry_id = btn.dataset.relQswapEid || '';
        if (!await kvConfirm(`Замінити особу у зв’язку #${id} (${side === 'to' ? 'права сторона' : 'ліва сторона'}) на #${entry_id} і переперевірити аномалії?`)) return;
        btn.disabled = true;
        try {
          const res = await apiPost('admin/relations/replace-entity', { id, side, entry_type, entry_id }, adminHeaders());
          if (state.admin.relAiDeep) delete state.admin.relAiDeep[String(id)];
          showToast(`Особу замінено на ${res.newLabel} — новий рейтинг: ${res.audit_score}%!`);
          await reloadAdminRelationsOnly(true);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false;
        }
      }));

      const runReplaceSearch = async () => {
        const a = state.admin;
        a.relReplaceLoading = true;
        rerenderAdminKeepScroll();
        try {
          const qs = new URLSearchParams({
            q: a.relReplaceQ || '',
            surname: a.relReplaceTargetSurname || '',
            name: a.relReplaceTargetName || '',
            village: a.relReplaceVillage || '',
            house: a.relReplaceHouse || '',
            father: a.relReplaceFather || '',
            yearMin: a.relReplaceYearMin ? String(a.relReplaceYearMin) : '',
            yearMax: a.relReplaceYearMax ? String(a.relReplaceYearMax) : '',
            childYear: a.relReplaceChildYear ? String(a.relReplaceChildYear) : '',
            role: a.relReplaceRole || '',
            excludeId: a.relReplaceExcludeId ? String(a.relReplaceExcludeId) : '',
            smart: a.relReplaceSmart !== false ? '1' : '0'
          });
          const res = await apiGetAdmin(`admin/relations/search-candidates?${qs.toString()}`, a.key);
          a.relReplaceResults = res?.items || [];
          a.relReplaceTotalScanned = Number(res?.totalScanned || 0);
        } catch (err) {
          showToast(cabText('Помилка пошуку: ', 'Search error: ', 'Błąd wyszukiwania: ') + err.message);
          a.relReplaceResults = [];
          a.relReplaceTotalScanned = 0;
        } finally {
          a.relReplaceLoading = false;
          rerenderAdminKeepScroll();
        }
      };

      document.querySelectorAll('.admin-rel-replace-btn').forEach(btn => btn.addEventListener('click', () => {
        const id = Number(btn.dataset.relReplaceId);
        const side = btn.dataset.relReplaceSide === 'to' ? 'to' : 'from';
        const r = (state.admin.relations || []).find(x => x.id === id);
        const card = side === 'from' ? r?.from_card : r?.to_card;
        const other = side === 'from' ? r?.to_card : r?.from_card;
        const isCouple = r?.relation_type === 'spouse_of' || r?.relation_type === 'partner_of';
        const replacingRole = side === 'from'
          ? (r?.relation_type === 'father_of' ? 'Батько' : (r?.relation_type === 'mother_of' ? 'Мати' : 'Партнер 1'))
          : (isCouple ? 'Партнер 2' : 'Дитина');
        const anchorRole = side === 'from'
          ? (isCouple ? 'Партнер 2' : 'Дитина')
          : (r?.relation_type === 'father_of' ? 'Батько' : (r?.relation_type === 'mother_of' ? 'Мати' : 'Партнер 1'));

        const fmtMeta = (c, fallback) => c
          ? [`Нар. ${c.birth_date || '—'}`, c.death_date ? `См. ${c.death_date}${c.death_age !== null && c.death_age !== undefined ? ` (${c.death_age} р.)` : ''}` : '', `${c.village || '—'}${c.house ? `, буд. №${c.house}` : ''}`].filter(Boolean).join(' · ')
          : (fallback || '—');

        let anchorExpected = '';
        let targetSurname = '';
        let targetName = '';
        let targetGrandfather = '';
        let childYear = 0;

        state.admin.relReplaceTarget = { id, side };
        state.admin.relReplaceRole = r?.relation_type || '';
        state.admin.relReplaceExcludeId = side === 'from' ? (r?.from_entry_id || '') : (r?.to_entry_id || '');
        state.admin.relReplaceSmart = true;
        state.admin.relReplaceFather = '';
        state.admin.relReplaceYearMin = '';
        state.admin.relReplaceYearMax = '';
        state.admin.relReplaceHouse = '';

        if (side === 'from' && (r?.relation_type === 'mother_of' || r?.relation_type === 'father_of') && other) {
          const isMom = r.relation_type === 'mother_of';
          targetSurname = isMom ? (other.mother_maiden || '') : (other.surname || '');
          targetName = isMom ? (other.mother_name || '') : (other.father_name || '');
          targetGrandfather = isMom ? (other.mf_name || '') : (other.ff_name || '');
          childYear = Number(other.birth_year || 0);
          const smartQ = [targetSurname || card?.surname || '', targetName || card?.name || ''].filter(Boolean).join(' ').trim();
          state.admin.relReplaceQ = smartQ;
          state.admin.relReplaceTargetSurname = targetSurname || card?.surname || '';
          state.admin.relReplaceTargetName = targetName || card?.name || '';
          state.admin.relReplaceFather = targetGrandfather;
          state.admin.relReplaceVillage = other.village || card?.village || '';
          if (childYear > 1700) {
            state.admin.relReplaceYearMin = String(childYear - (isMom ? 48 : 65));
            state.admin.relReplaceYearMax = String(childYear - 15);
          }
          const expParts = [];
          if (isMom) {
            if (targetName) expParts.push(`мати ${targetName}`);
            if (targetSurname) expParts.push(`дівоче ${targetSurname}`);
            if (targetGrandfather) expParts.push(`дід ${targetGrandfather}`);
          } else {
            if (targetName) expParts.push(`батько ${targetName}`);
            if (targetSurname) expParts.push(`прізвище ${targetSurname}`);
            if (targetGrandfather) expParts.push(`дід ${targetGrandfather}`);
          }
          anchorExpected = expParts.join(', ');
        } else {
          state.admin.relReplaceQ = [card?.surname || '', card?.name || ''].filter(Boolean).join(' ').trim();
          state.admin.relReplaceTargetSurname = card?.surname || '';
          state.admin.relReplaceTargetName = card?.name || '';
          state.admin.relReplaceVillage = card?.village || '';
          if (isCouple && other?.birth_year) {
            state.admin.relReplaceYearMin = String(Number(other.birth_year) - 25);
            state.admin.relReplaceYearMax = String(Number(other.birth_year) + 25);
          }
        }
        state.admin.relReplaceChildYear = childYear;
        state.admin.relReplaceContext = {
          replacingRole,
          anchorRole,
          currentName: card ? `${card.surname} ${card.name}`.trim() : (side === 'from' ? r?.from_label : r?.to_label) || '—',
          currentMeta: fmtMeta(card, side === 'from' ? r?.from_meta : r?.to_meta),
          currentParents: card?.parents || '',
          anchorName: other ? `${other.surname} ${other.name}`.trim() : (side === 'from' ? r?.to_label : r?.from_label) || '—',
          anchorMeta: fmtMeta(other, side === 'from' ? r?.to_meta : r?.from_meta),
          anchorExpected
        };
        state.admin.relReplaceResults = [];
        runReplaceSearch();
      }));
      document.getElementById('admin-rel-replace-close')?.addEventListener('click', () => {
        state.admin.relReplaceTarget = null;
        rerenderAdminKeepScroll();
      });
      document.getElementById('admin-rel-replace-reset-btn')?.addEventListener('click', () => {
        state.admin.relReplaceFather = '';
        state.admin.relReplaceVillage = '';
        state.admin.relReplaceHouse = '';
        state.admin.relReplaceYearMin = '';
        state.admin.relReplaceYearMax = '';
        state.admin.relReplaceTargetSurname = '';
        state.admin.relReplaceTargetName = '';
        state.admin.relReplaceSmart = false;
        runReplaceSearch();
      });
      const triggerManualReplaceSearch = () => {
        state.admin.relReplaceQ = (document.getElementById('admin-rel-replace-q')?.value || '').trim();
        state.admin.relReplaceFather = (document.getElementById('admin-rel-replace-father')?.value || '').trim();
        state.admin.relReplaceVillage = (document.getElementById('admin-rel-replace-village')?.value || '').trim();
        state.admin.relReplaceHouse = (document.getElementById('admin-rel-replace-house')?.value || '').trim();
        state.admin.relReplaceYearMin = (document.getElementById('admin-rel-replace-ymin')?.value || '').trim();
        state.admin.relReplaceYearMax = (document.getElementById('admin-rel-replace-ymax')?.value || '').trim();
        state.admin.relReplaceSmart = !!document.getElementById('admin-rel-replace-smart')?.checked;
        state.admin.relReplaceTargetSurname = '';
        state.admin.relReplaceTargetName = '';
        runReplaceSearch();
      };
      document.getElementById('admin-rel-replace-search-btn')?.addEventListener('click', triggerManualReplaceSearch);
      ['admin-rel-replace-q', 'admin-rel-replace-father', 'admin-rel-replace-village', 'admin-rel-replace-house', 'admin-rel-replace-ymin', 'admin-rel-replace-ymax'].forEach(fid => {
        document.getElementById(fid)?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') triggerManualReplaceSearch();
        });
      });
      document.querySelectorAll('.admin-rel-pick-cand-btn').forEach(btn => btn.addEventListener('click', async () => {
        const rt = state.admin.relReplaceTarget;
        if (!rt) return;
        const entry_type = btn.dataset.relPickType || 'birth';
        const entry_id = btn.dataset.relPickId || '';
        btn.disabled = true;
        try {
          const res = await apiPost('admin/relations/replace-entity', { id: rt.id, side: rt.side, entry_type, entry_id }, adminHeaders());
          state.admin.relReplaceTarget = null;
          if (state.admin.relAiDeep) delete state.admin.relAiDeep[String(rt.id)];
          showToast(`Особу замінено на ${res.newLabel} — рейтинг надійності: ${res.audit_score}%!`);
          await reloadAdminRelationsOnly(true);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false;
        }
      }));

      document.getElementById('admin-rel-bulk-approve-btn')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const cleanCnt = state.admin.relCounts?.green_pending || state.admin.relCounts?.clean_pending || 0;
        const unaud = state.admin.relCounts?.unaudited_pending || 0;
        const hint = unaud > 0 ? `\n\nУвага: ${unaud} записів ще не проходили 16-точковий аудит. Рекомендується спершу натиснути «Перевірити на аномалії».` : '';
        if (!await kvConfirm(`Схвалити одразу ВСІ ${cleanCnt} чистих зв’язків без конфліктів?${hint}`)) return;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          const res = await apiPost('admin/relations/bulk-moderate', { action: 'approve_all_clean' }, adminHeaders());
          showToast(`Масово схвалено чистих зв’язків: ${res.approved || 0}!`);
          await reloadAdminRelationsOnly();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      });
      document.querySelectorAll('.admin-rel-act-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.relId);
        const action = btn.dataset.relAct;
        if (action === 'delete' && !await kvConfirm('Видалити цей родинний зв’язок назавжди?')) return;
        const relation_status = document.querySelector(`[data-rel-status="${id}"]`)?.value;
        const event_year = document.querySelector(`[data-rel-year="${id}"]`)?.value;
        const note = document.querySelector(`[data-rel-note="${id}"]`)?.value;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          await apiPost('admin/relations/moderate', { id, action, relation_status, event_year, note }, adminHeaders());
          const cascCnt = 0;
          const cascIds = [];
          showToast(action === 'approve' ? 'Зв’язок схвалено й додано до дерева села!' : (action === 'reject' ? 'Зв’язок відхилено' : (action === 'unpublish' ? 'Повернуто в очікування' : (action === 'delete' ? 'Зв’язок видалено' : 'Зміни збережено'))));
          // Smooth local removal without scroll jump when item leaves current status view
          const a = state.admin;
          const idx = (a.relations || []).findIndex(x => Number(x.id) === id);
          const item = idx >= 0 ? a.relations[idx] : null;
          if (item && action !== 'update') {
            const oldSt = item.status;
            const newSt = action === 'approve' ? 'approved' : (action === 'reject' ? 'rejected' : (action === 'unpublish' ? 'pending' : null));
            const c = a.relCounts || {};
            if (oldSt && oldSt in c) c[oldSt] = Math.max(0, Number(c[oldSt] || 0) - 1);
            if (newSt && newSt in c) c[newSt] = Number(c[newSt] || 0) + 1;
            if (!newSt && 'all' in c) c.all = Math.max(0, Number(c.all || 0) - 1);
            if (oldSt === 'pending' && newSt !== 'pending') {
              if (item.audit_tier === 'red') c.red_pending = Math.max(0, Number(c.red_pending || 0) - 1);
              else if (item.audit_tier === 'yellow') c.yellow_pending = Math.max(0, Number(c.yellow_pending || 0) - 1);
              else if (item.audit_tier === 'green') c.green_pending = Math.max(0, Number(c.green_pending || 0) - 1);
            } else if (oldSt !== 'pending' && newSt === 'pending') {
              if (item.audit_tier === 'red') c.red_pending = Number(c.red_pending || 0) + 1;
              else if (item.audit_tier === 'yellow') c.yellow_pending = Number(c.yellow_pending || 0) + 1;
              else if (item.audit_tier === 'green') c.green_pending = Number(c.green_pending || 0) + 1;
            }
            if (cascCnt > 0) {
              c.pending = Math.max(0, Number(c.pending || 0) - cascCnt);
              c.yellow_pending = Math.max(0, Number(c.yellow_pending || 0) - cascCnt);
              c.approved = Number(c.approved || 0) + cascCnt;
            }
            const cascSet = new Set(cascIds);
            a.relSelectedIds = (a.relSelectedIds || []).filter(x => Number(x) !== id && !cascSet.has(Number(x)));
            if (!newSt || (a.relStatus && a.relStatus !== 'all' && a.relStatus !== newSt)) {
              a.relations = (a.relations || []).filter(x => Number(x.id) !== id && !cascSet.has(Number(x.id)));
              a.relTotal = Math.max(0, Number(a.relTotal || 1) - 1 - cascCnt);
              if (a.relations.length === 0 && a.relTotal > 0) {
                await reloadAdminRelationsOnly(true);
              } else {
                rerenderAdminKeepScroll();
              }
            } else {
              item.status = newSt;
              for (const x of (a.relations || [])) {
                if (cascSet.has(Number(x.id))) x.status = 'approved';
              }
              rerenderAdminKeepScroll();
            }
          } else {
            await reloadAdminRelationsOnly(true);
          }
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      }));

      document.querySelectorAll('.admin-rel-approve-sim-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.relSimId);
        const relation_status = document.querySelector(`[data-rel-status="${id}"]`)?.value;
        const event_year = document.querySelector(`[data-rel-year="${id}"]`)?.value;
        const note = document.querySelector(`[data-rel-note="${id}"]`)?.value;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          await apiPost('admin/relations/moderate', { id, action: 'approve', relation_status, event_year, note }, adminHeaders());
          const simRes = await apiGetAdmin(`admin/relations/similar?id=${encodeURIComponent(id)}`, state.admin.key);
          // Remove the just-approved card smoothly
          const a = state.admin;
          const idx = (a.relations || []).findIndex(x => Number(x.id) === id);
          if (idx >= 0) {
            const it = a.relations[idx];
            const c = a.relCounts || {};
            if (it.status === 'pending') {
              c.pending = Math.max(0, Number(c.pending || 0) - 1);
              if (it.audit_tier === 'red') c.red_pending = Math.max(0, Number(c.red_pending || 0) - 1);
              else if (it.audit_tier === 'yellow') c.yellow_pending = Math.max(0, Number(c.yellow_pending || 0) - 1);
              else if (it.audit_tier === 'green') c.green_pending = Math.max(0, Number(c.green_pending || 0) - 1);
              c.approved = Number(c.approved || 0) + 1;
            }
            if (a.relStatus && a.relStatus !== 'all' && a.relStatus !== 'approved') {
              a.relations.splice(idx, 1);
              a.relTotal = Math.max(0, Number(a.relTotal || 1) - 1);
            } else {
              it.status = 'approved';
            }
          }
          const simItems = simRes?.items || [];
          if (!simItems.length) {
            showToast('Зв’язок схвалено! Інших очікуючих дітей цього батька/матері не знайдено.');
            rerenderAdminKeepScroll();
            return;
          }
          a.relSimilarModal = {
            parent: simRes.parent,
            approvedChild: simRes.approvedChild,
            relation_type: simRes.relation_type,
            items: simItems,
            selectedIds: simItems.filter(x => x.preselect).map(x => Number(x.id)),
            submitting: false
          };
          showToast(`Зв’язок схвалено! Знайдено ще ${simItems.length} очікуючих дітей — перевірте у вікні.`);
          rerenderAdminKeepScroll();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      }));

      const closeSimilarModal = () => {
        state.admin.relSimilarModal = null;
        rerenderAdminKeepScroll();
      };
      document.getElementById('admin-rel-sim-close')?.addEventListener('click', closeSimilarModal);
      document.getElementById('admin-rel-sim-cancel')?.addEventListener('click', closeSimilarModal);
      document.getElementById('admin-rel-sim-sel-all')?.addEventListener('click', () => {
        const sm = state.admin.relSimilarModal;
        if (!sm) return;
        sm.selectedIds = (sm.items || []).map(x => Number(x.id));
        rerenderAdminKeepScroll();
      });
      document.getElementById('admin-rel-sim-sel-none')?.addEventListener('click', () => {
        const sm = state.admin.relSimilarModal;
        if (!sm) return;
        sm.selectedIds = [];
        rerenderAdminKeepScroll();
      });
      document.querySelectorAll('.admin-rel-sim-chk').forEach(chk => chk.addEventListener('change', () => {
        const sm = state.admin.relSimilarModal;
        if (!sm) return;
        const id = Number(chk.dataset.relSimChk);
        const set = new Set((sm.selectedIds || []).map(Number));
        if (chk.checked) set.add(id); else set.delete(id);
        sm.selectedIds = Array.from(set);
        rerenderAdminKeepScroll();
      }));
      document.getElementById('admin-rel-sim-approve-btn')?.addEventListener('click', async () => {
        const sm = state.admin.relSimilarModal;
        if (!sm || sm.submitting) return;
        const ids = (sm.selectedIds || []).map(Number).filter(Boolean);
        if (!ids.length) return;
        sm.submitting = true;
        rerenderAdminKeepScroll();
        try {
          const res = await apiPost('admin/relations/bulk-moderate', { action: 'approve_selected', ids }, adminHeaders());
          const ch = Number(res.changed || 0);
          state.admin.relSimilarModal = null;
          if (ch > 0) {
            state.admin.relUndoBanner = { label: `Схвалено ${ch} подібних зв’язків цього батька/матері.`, ids: res.ids || ids };
          }
          showToast(`Схвалено подібних зв’язків: ${ch}!`);
          await reloadAdminRelationsOnly(true);
        } catch (err) {
          sm.submitting = false;
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          rerenderAdminKeepScroll();
        }
      });

      document.querySelectorAll('.admin-pe-st-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.personEditStatus = btn.dataset.peSt || 'all';
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
      }));
      document.querySelectorAll('.admin-pe-act-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.peId);
        const action = btn.dataset.peAct;
        if (action === 'delete' && !await kvConfirm('Видалити цю заявку на правку?')) return;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          await apiPost('admin/person-edits/moderate', { id, action }, adminHeaders());
          showToast(action === 'approve' ? 'Правку схвалено та застосовано!' : (action === 'reject' ? 'Правку відхилено' : 'Заявку видалено'));
          await loadAdminReports();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      }));
      document.querySelectorAll('.admin-ps-act-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.psId);
        const action = btn.dataset.psAct;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          const r = await apiPost('admin/person-sources/moderate', { id, action }, adminHeaders());
          showToast(action === 'approve'
            ? (r.mergedFromPersonId ? `Прив’язку схвалено! Особу #${r.mergedFromPersonId} об’єднано з #${r.intoPersonId}.` : 'Прив’язку запису схвалено!')
            : 'Запит на прив’язку відхилено');
          await loadAdminReports();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      }));
      const openAdminComparePersonsModal = async (srcId, tgtId, psId = 0, evId = 0) => {
        if (!srcId || !tgtId || Number(srcId) === Number(tgtId)) {
          showToast('Вкажіть два різні ID осіб для порівняння');
          return;
        }
        document.getElementById('admin-compare-persons-modal')?.remove();
        let curSrcId = Number(srcId);
        let curTgtId = Number(tgtId);
        let curSrcData = null;
        let curTgtData = null;
        let curCmpDeepAi = (evId && state.admin.deepAiResults && state.admin.deepAiResults[evId]) ? state.admin.deepAiResults[evId] : null;
        let curCmpDeepAiLoading = false;
        let curLastBuildTopVerdict = null;
        let curLastSyncFooterByAi = null;
        const fieldChoice = {}; // fieldKey -> 'src' | 'tgt'

        const gedEv = evId ? (state.admin.personEvents || []).find(x => Number(x.id) === Number(evId)) : null;
        const hasGedCol = Boolean(gedEv && (gedEv.match_context || String(gedEv.source_entry_type || '').toLowerCase() === 'gedcom'));
        const modal = document.createElement('div');
        modal.id = 'admin-compare-persons-modal';
        modal.className = 'fixed inset-0 z-[110] flex items-center justify-center bg-ink/50 backdrop-blur-xs p-2.5 sm:p-5';
        modal.innerHTML = `
          <div class="bg-white rounded-2xl border border-borderwarm shadow-2xl w-full ${hasGedCol ? 'max-w-[96vw] xl:max-w-[1440px]' : 'max-w-6xl'} max-h-[94vh] flex flex-col overflow-hidden">
            <div class="px-5 py-3.5 border-b border-borderwarm bg-parchment/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 id="acmp-title" class="font-serif text-lg font-bold text-ink flex items-center gap-2"><i data-lucide="${hasGedCol ? 'columns-3' : 'columns-2'}" class="w-4.5 h-4.5 text-burgundy"></i>Порівняння осіб #${esc(curSrcId)} та #${esc(curTgtId)}${hasGedCol ? ' + GEDCOM' : ''}</h3>
                <p class="text-[11px] text-muted">${hasGedCol ? 'Зліва — дубль, який буде злито; посередині — основна картка; справа — дані з GEDCOM-файлу для звірки.' : 'Зліва — дубль, який буде злито; справа — основна картка, у яку перейдуть усі джерела й події.'}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="acmp-deep-ai-btn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-700 to-burgundy text-white text-[11.5px] font-semibold hover:opacity-90 shadow-xs transition"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>Глибока перевірка ШІ (зі сканами)</button>
                ${!psId ? `<button type="button" id="acmp-swap-btn" disabled class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-borderwarm bg-white text-[11.5px] font-semibold text-ink hover:border-burgundy hover:text-burgundy opacity-50 transition"><i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>Поміняти місцями</button>` : ''}
                <button type="button" id="acmp-close-btn" class="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
              </div>
            </div>
            <div id="acmp-body" class="p-4 sm:p-5 overflow-y-auto flex-1 text-xs space-y-4">
              <p class="text-center text-muted py-10">Завантажую обидві картки, родичів та хронологію...</p>
            </div>
            <div class="px-5 py-3 border-t border-borderwarm bg-parchment/40 flex flex-wrap items-center justify-between gap-3">
              <div id="acmp-merge-preview" class="text-[11.5px] text-muted"></div>
              <div class="flex flex-wrap items-center gap-2 ml-auto">
                <button type="button" id="acmp-cancel-btn" class="px-3.5 py-2 rounded-xl border border-borderwarm bg-white text-xs font-semibold text-muted hover:text-ink">Закрити</button>
                ${(psId || evId) ? `<button type="button" id="acmp-reject-btn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 hover:border-red-300 transition"><i data-lucide="user-x" class="w-3.5 h-3.5"></i><span>Різні люди — відхилити</span></button>` : ''}
                <button type="button" id="acmp-confirm-merge-btn" disabled class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-semibold opacity-50 hover:bg-burgundy/90 transition"><i data-lucide="git-merge" class="w-3.5 h-3.5"></i><span id="acmp-confirm-label">${psId ? 'Схвалити і злити' : 'Об’єднати #' + esc(curSrcId) + ' → #' + esc(curTgtId)}</span></button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        lucide.createIcons();
        const close = () => modal.remove();
        document.getElementById('acmp-close-btn')?.addEventListener('click', close);
        document.getElementById('acmp-cancel-btn')?.addEventListener('click', close);
        document.getElementById('acmp-reject-btn')?.addEventListener('click', async () => {
          const btn = document.getElementById('acmp-reject-btn');
          if (!btn) return;
          btn.disabled = true;
          btn.classList.add('opacity-50');
          try {
            if (psId) {
              await apiPost('admin/person-sources/moderate', { id: Number(psId), action: 'reject' }, adminHeaders());
              showToast('Заявку на злиття відхилено — картки залишено окремими.');
            } else if (evId) {
              await apiPost('admin/person-events/moderate', { id: Number(evId), action: 'reject' }, adminHeaders());
              showToast('Заявку GEDCOM відхилено — картки залишено окремими.');
            }
            close();
            await loadAdminReports();
          } catch (err) {
            showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
            btn.disabled = false;
            btn.classList.remove('opacity-50');
          }
        });
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

        const normTxt = (v) => String(v || '')
          .toLowerCase()
          .replace(/[’'`"«»().,\-]/g, ' ')
          .replace(/ї/g, 'і').replace(/є/g, 'е').replace(/ґ/g, 'г').replace(/ё/g, 'е').replace(/ы/g, 'и')
          .replace(/\s+/g, ' ')
          .trim();
        const firstToken = (v) => normTxt(v).split(' ')[0] || '';
        const parseYr = (v) => {
          const m = String(v || '').match(/(1[5-9]\d{2}|20[0-2]\d)/);
          return m ? Number(m[1]) : null;
        };
        const namesRoughMatch = (a, b) => {
          const na = normTxt(a), nb = normTxt(b);
          if (!na || !nb) return null;
          if (na === nb) return 'exact';
          if (na.includes(nb) || nb.includes(na)) return 'partial';
          const fa = firstToken(na), fb = firstToken(nb);
          if (fa && fb && (fa === fb || (fa.length >= 4 && fb.length >= 4 && fa.slice(0, 4) === fb.slice(0, 4)))) return 'partial';
          return 'conflict';
        };
        const normHouse = (h) => String(h || '').replace(/[^\dа-яa-z]/gi, '').toLowerCase();

        const extractCard = (profileData) => {
          const cp = profileData?.canonicalPerson || {};
          const p = cp.person || profileData?.person || null;
          if (!p) return null;
          const srcs = cp.sources || profileData?.sources || [];
          const evs = cp.events || profileData?.events || [];
          const birth = profileData?.birth || null;
          const marriages = profileData?.marriages || [];
          const deaths = profileData?.deaths || [];
          const graves = profileData?.graves || [];
          const siblings = profileData?.siblings || [];
          const children = profileData?.children || [];

          const isMarriageBride = (m) => {
            const linked = srcs.find(s => s.entry_type === 'marriage' && String(s.entry_id) === String(m.id));
            if (linked?.entry_role === 'bride') return true;
            if (linked?.entry_role === 'groom') return false;
            if (p.gender === 'F') return true;
            if (p.gender === 'M') return false;
            const pn = normTxt(p.name || birth?.name);
            if (pn && normTxt(m.bride_name) === pn && normTxt(m.groom_name) !== pn) return true;
            if (pn && normTxt(m.groom_name) === pn && normTxt(m.bride_name) !== pn) return false;
            return false;
          };

          // Батьки
          let father = '';
          let mother = '';
          let parentsSource = '';
          if (birth && (birth.father_name || birth.mother_name || birth.mother_maiden)) {
            father = [birth.father_name, birth.surname].filter(Boolean).join(' ').trim();
            mother = [birth.mother_name, birth.mother_maiden ? `(${birth.mother_maiden})` : ''].filter(Boolean).join(' ').trim();
            parentsSource = 'з народж.';
          } else if (marriages.length) {
            const m0 = marriages[0];
            const bride = isMarriageBride(m0);
            const mf = bride ? m0.bride_father : m0.groom_father;
            const mm = bride ? m0.bride_mother : m0.groom_mother;
            if (mf || mm) {
              father = String(mf || '').trim();
              mother = String(mm || '').trim();
              parentsSource = 'зі шлюбу';
            }
          }

          // Діди та баби (з запису про народження)
          const grandparents = {
            paternal: birth ? [birth.ff_name, [birth.fm_name, birth.fm_maiden ? `(${birth.fm_maiden})` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' та ') : '',
            maternal: birth ? [birth.mf_name, [birth.mm_name, birth.mm_maiden ? `(${birth.mm_maiden})` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' та ') : ''
          };

          // Шлюби
          const spouses = marriages.map(m => {
            const bride = isMarriageBride(m);
            const spName = bride
              ? [m.groom_name, m.groom_surname].filter(Boolean).join(' ').trim()
              : [m.bride_name, m.bride_surname].filter(Boolean).join(' ').trim();
            const spRole = bride ? 'чоловік' : 'дружина';
            const spOpenRole = bride ? 'groom' : 'bride';
            const mDate = m.marriage_date || m.date || (m.year ? String(m.year) : '');
            const mYear = m.year ? Number(m.year) : parseYr(mDate);
            const mVil = m.village || (bride ? m.groom_village : m.bride_village) || '';
            const mHou = m.house || (bride ? m.groom_house : m.bride_house) || '';
            const mPlace = [mVil, mHou ? '№' + mHou : ''].filter(Boolean).join(', ');
            return { id: String(m.id || ''), name: spName || '—', roleLabel: spRole, openRole: spOpenRole, date: mDate, year: mYear, village: mVil, house: mHou, place: mPlace, scanUrl: m.scan_url || '' };
          });

          // Діти
          const kids = children.map(c => ({
            id: String(c.id || ''),
            personId: c.personId || (c.entryType === 'person' ? c.id : null),
            name: [c.name, c.surname].filter(Boolean).join(' ').trim() || '—',
            firstName: c.name || '',
            date: c.birth_date || (c.year ? String(c.year) : ''),
            year: c.year ? Number(c.year) : parseYr(c.birth_date),
            village: c.village || '',
            house: c.house || '',
            place: [c.village, c.house ? '№' + c.house : ''].filter(Boolean).join(', '),
            confirmed: Boolean(c.confirmedRelation)
          }));

          // Брати / сестри
          const sibs = siblings.map(s => ({
            id: String(s.id || ''),
            name: [s.name, s.surname].filter(Boolean).join(' ').trim() || '—',
            year: s.year ? Number(s.year) : parseYr(s.birth_date)
          }));

          // Карта скан-посилань і деталей для джерел
          const srcMetaMap = new Map();
          if (birth?.id) srcMetaMap.set(`birth:${birth.id}`, { scanUrl: birth.scan_url || '', village: birth.village || '', house: birth.house || '', year: birth.year || birth.birth_date || '', detail: [birth.birth_date || birth.year, birth.village, birth.house ? '№' + birth.house : ''].filter(Boolean).join(' · ') });
          marriages.forEach(m => srcMetaMap.set(`marriage:${m.id}`, { scanUrl: m.scan_url || '', village: m.village || '', house: m.house || '', year: m.year || m.marriage_date || '', detail: [m.marriage_date || m.year, m.village, m.house ? '№' + m.house : ''].filter(Boolean).join(' · ') }));
          deaths.forEach(d => srcMetaMap.set(`death:${d.id}`, { scanUrl: d.scan_url || '', village: d.village || '', house: d.house || '', year: d.year || d.death_date || '', detail: [d.death_date || d.year, d.age ? `вік ${d.age}` : '', d.village, d.house ? '№' + d.house : ''].filter(Boolean).join(' · ') }));
          graves.forEach(g => {
            const meta = { scanUrl: g.photo_url || g.scan_url || '', detail: [g.cemetery, g.birth_date || g.death_date].filter(Boolean).join(' · ') };
            if (g.id) srcMetaMap.set(`grave:${g.id}`, meta);
            if (g.row_id) srcMetaMap.set(`grave:${g.row_id}`, meta);
          });

          const birthYear = p.birth_year ? Number(p.birth_year) : (birth?.year ? Number(birth.year) : parseYr(p.birth_date));
          const deathYear = p.death_year ? Number(p.death_year) : (deaths[0]?.year ? Number(deaths[0].year) : parseYr(p.death_date));
          const birthText = p.birth_date || (birthYear ? (p.is_birth_approx ? '~' : '') + birthYear : '');
          const deathText = p.death_date || (deathYear ? String(deathYear) : '');

          // Події для міні-таймлайну
          const timeline = [];
          if (birthYear) timeline.push({ year: birthYear, kind: 'birth', label: `Народження: ${birthText || birthYear}` });
          spouses.forEach(sp => { if (sp.year) timeline.push({ year: sp.year, kind: 'marriage', label: `Шлюб (${sp.name}): ${sp.date || sp.year}` }); });
          kids.forEach(k => { if (k.year) timeline.push({ year: k.year, kind: 'child', label: `Дитина ${k.name}: ${k.date || k.year}` }); });
          if (deathYear) timeline.push({ year: deathYear, kind: 'death', label: `Смерть: ${deathText || deathYear}` });

          return {
            p, srcs, evs, birth, marriages, deaths, graves, srcMetaMap,
            birthYear, deathYear, birthText, deathText,
            father, mother, parentsSource, grandparents, spouses, kids, sibs, timeline
          };
        };

        const analyzePair = (L, R) => {
          let score = 50;
          const pros = [];
          const cons = [];
          const flags = [];
          const rowState = {};

          // 1) Ім'я та прізвище (з урахуванням прізвища за чоловіком для жінок, v25.68.0)
          const fnRes = namesRoughMatch(L.p.name, R.p.name);
          const snRes = namesRoughMatch(L.p.surname, R.p.surname);
          const maidenCross = (namesRoughMatch(L.p.surname, R.p.maiden_surname || R.p.maiden_name) === 'exact' || namesRoughMatch(R.p.surname, L.p.maiden_surname || L.p.maiden_name) === 'exact');
          const lSpSurs = (L.spouses || []).map(sp => extractSpouseSurnameClient(sp.name)).filter(Boolean);
          const rSpSurs = (R.spouses || []).map(sp => extractSpouseSurnameClient(sp.name)).filter(Boolean);
          let marriedCrossSur = '';
          if (snRes !== 'exact' && !maidenCross && (isFemalePersonClient(L.p.gender, L.p.name) || isFemalePersonClient(R.p.gender, R.p.name))) {
            const hitR = rSpSurs.find(s => namesRoughMatch(L.p.surname, s) === 'exact');
            const hitL = lSpSurs.find(s => namesRoughMatch(R.p.surname, s) === 'exact');
            marriedCrossSur = hitR || hitL || '';
          }
          const marriedCross = Boolean(marriedCrossSur);
          if (fnRes === 'exact' && (snRes === 'exact' || maidenCross || marriedCross)) {
            score += 14; rowState.fullname = 'match';
            pros.push(marriedCross ? `Збіг прізвища за чоловіком (${marriedCrossSur})` : (maidenCross ? 'Збіг імені та дівочого прізвища' : 'Ім’я та прізвище збігаються'));
          } else if (fnRes === 'conflict' || (snRes === 'conflict' && !maidenCross && !marriedCross)) {
            score -= 22; rowState.fullname = 'conflict';
            cons.push('Відрізняються ім’я або прізвище');
          } else {
            score += 4; rowState.fullname = 'warn';
          }

          // 2) Стать
          const gL = L.p.gender === 'M' || L.p.gender === 'F' ? L.p.gender : '';
          const gR = R.p.gender === 'M' || R.p.gender === 'F' ? R.p.gender : '';
          if (gL && gR) {
            if (gL === gR) { score += 8; rowState.gender = 'match'; }
            else { score -= 45; rowState.gender = 'conflict'; flags.push('Різна стать у картках (Чоловік vs Жінка)'); }
          } else {
            rowState.gender = (gL || gR) ? 'warn' : 'neutral';
          }

          // 3) Народження
          if (L.birthYear && R.birthYear) {
            const diff = Math.abs(L.birthYear - R.birthYear);
            if (diff === 0) { score += 16; rowState.birth = 'match'; pros.push(`Однаковий рік народження (${L.birthYear})`); }
            else if (diff <= 2) { score += 12; rowState.birth = 'match'; pros.push(`Близький рік народження (±${diff} р.)`); }
            else if (diff <= 5) { score += 4; rowState.birth = 'warn'; cons.push(`Різниця років народження ${diff} р.`); }
            else if (diff <= 10) { score -= 10; rowState.birth = 'warn'; cons.push(`Різниця років народження ${diff} р.`); }
            else { score -= 30; rowState.birth = 'conflict'; flags.push(`Велика різниця в роках народження: ${L.birthYear} vs ${R.birthYear} (${diff} р.)`); }
          } else if (L.birthText || R.birthText) {
            rowState.birth = 'warn';
          } else {
            rowState.birth = 'neutral';
          }

          // 4) Смерть
          if (L.deathYear && R.deathYear) {
            const diff = Math.abs(L.deathYear - R.deathYear);
            if (diff <= 1) { score += 14; rowState.death = 'match'; pros.push(`Збіг року смерті (${L.deathYear})`); }
            else if (diff <= 3) { score += 2; rowState.death = 'warn'; cons.push(`Різниця років смерті ${diff} р.`); }
            else { score -= 30; rowState.death = 'conflict'; flags.push(`Конфлікт року смерті: ${L.deathYear} vs ${R.deathYear}`); }
          } else if (L.deathText || R.deathText) {
            rowState.death = 'warn';
          } else {
            rowState.death = 'neutral';
          }

          // 5–6) Село та будинок (з урахуванням реформи нумерації ~1850–1855 рр.)
          const vRes = namesRoughMatch(L.p.village, R.p.village);
          const hL = normHouse(L.p.house), hR = normHouse(R.p.house);
          const yrL = L.birth?.year || L.deaths?.[0]?.year || L.marriages?.[0]?.year || L.birthYear || L.deathYear || 0;
          const yrR = R.birth?.year || R.deaths?.[0]?.year || R.marriages?.[0]?.year || R.birthYear || R.deathYear || 0;
          const hcPair = (vRes === 'conflict') ? evaluateHouseContinuity(L.p.village, L.p.house, yrL, R.p.village, R.p.house, yrR) : null;

          if (hcPair && hcPair.level === 'exact_or_adjacent') {
            score += 10;
            rowState.village = 'match';
            rowState.house = 'match';
            pros.push(hcPair.summaryUa);
          } else if (hcPair && hcPair.level === 'same_hamlet') {
            score += 5;
            rowState.village = 'match';
            rowState.house = 'warn';
            pros.push(hcPair.summaryUa);
          } else if (hcPair && hcPair.level === 'parish_split_no_house') {
            score += 4;
            rowState.village = 'match';
            rowState.house = (hL || hR) ? 'warn' : 'neutral';
            pros.push(hcPair.summaryUa);
          } else {
            if (vRes === 'exact' || vRes === 'partial') { score += 8; rowState.village = 'match'; pros.push(`Одне село (${L.p.village || R.p.village})`); }
            else if (vRes === 'conflict') { score -= 8; rowState.village = 'warn'; cons.push(hcPair?.summaryUa || `Різні села: ${L.p.village} vs ${R.p.village}`); }
            else { rowState.village = (L.p.village || R.p.village) ? 'warn' : 'neutral'; }

            if (hL && hR) {
              if (hL === hR) { score += 10; rowState.house = 'match'; pros.push(`Збіг номера будинку (№${L.p.house})`); }
              else { rowState.house = 'warn'; cons.push(`Різні номери будинків (№${L.p.house} vs №${R.p.house})`); }
            } else {
              rowState.house = (hL || hR) ? 'warn' : 'neutral';
            }
          }

          // 7) Дівоче / альт. прізвище
          const mL = L.p.maiden_surname || L.p.maiden_name || L.p.alt_names || '';
          const mR = R.p.maiden_surname || R.p.maiden_name || R.p.alt_names || '';
          const mRes = namesRoughMatch(mL, mR);
          rowState.maiden = mRes === 'exact' || mRes === 'partial' ? 'match' : (mRes === 'conflict' ? 'conflict' : ((mL || mR) ? 'warn' : 'neutral'));

          // 8) Батьки
          const fRes = namesRoughMatch(L.father, R.father);
          const moRes = namesRoughMatch(L.mother, R.mother);
          if (fRes === 'exact' || fRes === 'partial') { score += 14; pros.push('Збігається батько'); }
          else if (fRes === 'conflict') { score -= 24; flags.push(`Різні батьки: ${L.father} vs ${R.father}`); }
          if (moRes === 'exact' || moRes === 'partial') { score += 14; pros.push('Збігається мати'); }
          else if (moRes === 'conflict') { score -= 24; flags.push(`Різні матері: ${L.mother} vs ${R.mother}`); }
          rowState.parents = (fRes === 'conflict' || moRes === 'conflict')
            ? 'conflict'
            : ((fRes === 'exact' || fRes === 'partial' || moRes === 'exact' || moRes === 'partial') ? 'match' : 'neutral');

          // 9) Діди/баби
          const gpP = namesRoughMatch(L.grandparents.paternal, R.grandparents.paternal);
          const gpM = namesRoughMatch(L.grandparents.maternal, R.grandparents.maternal);
          if (gpP === 'exact' || gpP === 'partial' || gpM === 'exact' || gpM === 'partial') { score += 12; pros.push('Збігаються діди/баби'); }
          if (gpP === 'conflict' || gpM === 'conflict') { score -= 18; flags.push('Суперечність у дідах/бабах'); }

          // 10) Спільні шлюби та діти
          const sharedSpouseIds = new Set();
          const sharedSpouseNames = new Set();
          L.spouses.forEach(ls => {
            const match = R.spouses.find(rs => (ls.id && rs.id && ls.id === rs.id) || (namesRoughMatch(ls.name, rs.name) === 'exact'));
            if (match) {
              if (ls.id) sharedSpouseIds.add(ls.id);
              if (match.id) sharedSpouseIds.add(match.id);
              sharedSpouseNames.add(normTxt(ls.name));
            }
          });
          if (sharedSpouseNames.size) { score += 16; pros.push(`Спільний шлюбний партнер (${sharedSpouseNames.size})`); }

          const sharedKidKeys = new Set();
          L.kids.forEach(lk => {
            const match = R.kids.find(rk =>
              (lk.id && rk.id && lk.id === rk.id) ||
              (lk.personId && rk.personId && String(lk.personId) === String(rk.personId)) ||
              (firstToken(lk.firstName) && firstToken(lk.firstName) === firstToken(rk.firstName) && lk.year && rk.year && Math.abs(lk.year - rk.year) <= 1)
            );
            if (match) {
              if (lk.id) sharedKidKeys.add('id:' + lk.id);
              if (match.id) sharedKidKeys.add('id:' + match.id);
              sharedKidKeys.add('ny:' + firstToken(lk.firstName) + ':' + (lk.year || ''));
            }
          });
          if (sharedKidKeys.size) { score += 14; pros.push('Є спільні діти в обох картках'); }

          // 11) Хронологічні перевірки об'єднаної особи
          const combBirth = (!R.p.is_birth_approx && R.birthYear) ? R.birthYear : ((!L.p.is_birth_approx && L.birthYear) ? L.birthYear : (R.birthYear || L.birthYear));
          const combDeath = R.deathYear || L.deathYear;
          if (combBirth && combDeath && combBirth > combDeath) {
            score -= 35; flags.push(`Народження (${combBirth}) пізніше за смерть (${combDeath})`);
          }
          if (combBirth && combDeath && (combDeath - combBirth) > 108) {
            score -= 20; flags.push(`Нереалістична тривалість життя: ${combDeath - combBirth} років (${combBirth}–${combDeath})`);
          }
          const allSpouses = [...L.spouses, ...R.spouses];
          const seenM = new Set();
          const uniqSpouses = allSpouses.filter(s => { const k = s.id || `${normTxt(s.name)}:${s.year}`; if (seenM.has(k)) return false; seenM.add(k); return true; });
          uniqSpouses.forEach(sp => {
            if (combBirth && sp.year && (sp.year - combBirth < 13 || sp.year - combBirth > 85)) {
              score -= 20; flags.push(`Підозрілий вік при шлюбі (${sp.year - combBirth} р., шлюб ${sp.year})`);
            }
            if (combDeath && sp.year && sp.year > combDeath) {
              score -= 25; flags.push(`Шлюб (${sp.year}) після року смерті (${combDeath})`);
            }
          });
          const allKids = [...L.kids, ...R.kids];
          for (const k of allKids) {
            if (combBirth && k.year && (k.year - combBirth < 13 || k.year - combBirth > 70)) {
              flags.push(`Дитина ${k.name} (${k.year}) при народженні особи у ${combBirth} (вік ${k.year - combBirth} р.)`);
              score -= 15;
              break;
            }
            if (combDeath && k.year && k.year > combDeath + 1) {
              flags.push(`Дитина ${k.name} (${k.year}) народилась після смерті особи (${combDeath})`);
              score -= 25;
              break;
            }
          }

          score = Math.max(5, Math.min(99, Math.round(score)));
          let verdictLevel = 'warn';
          let verdictTitle = 'Потребує уважної перевірки';
          if (flags.length > 0 || score < 45) {
            verdictLevel = 'danger';
            verdictTitle = 'Обережно: виявлено суперечності';
          } else if (score >= 75) {
            verdictLevel = 'good';
            verdictTitle = 'Ймовірно одна й та сама особа';
          }
          return { score, verdictLevel, verdictTitle, pros, cons, flags, rowState, sharedSpouseIds, sharedSpouseNames, sharedKidKeys, uniqSpouses };
        };

        const renderTimeline = (L, R) => {
          const allPts = [...L.timeline, ...R.timeline].filter(pt => pt.year);
          if (!allPts.length) return '';
          const yrs = allPts.map(pt => pt.year);
          const minY = Math.min(...yrs) - 2;
          const maxY = Math.max(...yrs) + 2;
          const span = Math.max(10, maxY - minY);
          const pct = (y) => Math.max(2, Math.min(98, ((y - minY) / span) * 100));
          const dotStyle = {
            birth: 'bg-emerald-600 ring-emerald-200',
            marriage: 'bg-amber-500 ring-amber-200 rotate-45 rounded-[2px]',
            child: 'bg-sky-500 ring-sky-200 w-2 h-2',
            death: 'bg-rose-700 ring-rose-200'
          };
          const renderTrack = (pts, label, trackCls) => `
            <div class="flex items-center gap-2.5">
              <span class="text-[10.5px] font-bold w-24 shrink-0 truncate ${trackCls}">${label}</span>
              <div class="relative flex-1 h-5 flex items-center">
                <div class="w-full h-1 rounded-full bg-borderwarm/70"></div>
                ${pts.map(pt => `
                  <span title="${esc(pt.label)}" style="left:${pct(pt.year).toFixed(1)}%"
                    class="absolute -translate-x-1/2 w-2.5 h-2.5 rounded-full ring-2 cursor-help transition-transform hover:scale-125 ${dotStyle[pt.kind] || 'bg-burgundy ring-burgundy/20'}"></span>
                `).join('')}
              </div>
            </div>
          `;
          return `
            <div class="rounded-2xl border border-borderwarm bg-parchment/35 px-4 py-3 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="text-[11px] font-bold text-ink uppercase tracking-wide flex items-center gap-1.5"><i data-lucide="calendar-range" class="w-3.5 h-3.5 text-burgundy"></i>Шкала життя (${minY + 2} — ${maxY - 2})</p>
                <div class="flex flex-wrap items-center gap-3 text-[10.5px] text-muted">
                  <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-600"></span>Народження</span>
                  <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rotate-45 bg-amber-500"></span>Шлюб</span>
                  <span class="inline-flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>Дитина</span>
                  <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-700"></span>Смерть</span>
                </div>
              </div>
              ${renderTrack(L.timeline, `Дубль #${L.p.id}`, 'text-ochre')}
              ${renderTrack(R.timeline, `Основна #${R.p.id}`, 'text-sage')}
            </div>
          `;
        };

        const updateFooterPreview = (L, R, analysis) => {
          const prevEl = document.getElementById('acmp-merge-preview');
          if (!prevEl || !L || !R) return;
          const uniqSrcs = new Set([...L.srcs, ...R.srcs].map(s => `${s.entry_type}:${s.entry_id}:${s.entry_role || ''}`)).size;
          const uniqKids = new Set([...L.kids, ...R.kids].map(k => k.id || `${normTxt(k.name)}:${k.year || ''}`)).size;
          const uniqEvs = L.evs.length + R.evs.length;
          const overrideCount = Object.values(fieldChoice).filter(v => v === 'src').length;
          prevEl.innerHTML = `
            <span class="font-semibold text-ink">Після злиття в #${esc(curTgtId)}:</span>
            <span>${uniqSrcs} джерел · ${analysis.uniqSpouses.length} шлюбів · ${uniqKids} дітей · ${uniqEvs} подій</span>
            ${overrideCount ? `<span class="ml-1.5 inline-block px-2 py-0.5 rounded-full bg-ochreLight text-ochre font-semibold text-[10.5px]">+${overrideCount} пол. з лівої картки</span>` : ''}
          `;
        };

        const renderComparison = () => {
          const bodyEl = document.getElementById('acmp-body');
          if (!bodyEl) return;
          const titleEl = document.getElementById('acmp-title');
          if (titleEl) titleEl.innerHTML = `<i data-lucide="columns-2" class="w-4.5 h-4.5 text-burgundy"></i>Порівняння осіб #${esc(curSrcId)} та #${esc(curTgtId)}`;
          const lblEl = document.getElementById('acmp-confirm-label');
          if (lblEl) lblEl.textContent = psId ? 'Схвалити і злити' : `Об’єднати #${curSrcId} → #${curTgtId}`;

          const L = extractCard(curSrcData);
          const R = extractCard(curTgtData);
          if (!L || !R) {
            bodyEl.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${!L ? '<div class="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 text-xs">Ліву картку не знайдено або вже видалено.</div>' : '<div class="rounded-2xl border border-borderwarm p-5 text-muted">Ліва картка завантажена.</div>'}
              ${!R ? '<div class="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 text-xs">Праву картку не знайдено або вже видалено.</div>' : '<div class="rounded-2xl border border-borderwarm p-5 text-muted">Права картка завантажена.</div>'}
            </div>`;
            return;
          }

          const analysis = analyzePair(L, R);
          const verdictStyles = {
            good: 'border-sage/40 bg-sageLight/60 text-sage',
            warn: 'border-ochre/40 bg-ochreLight/60 text-ochre',
            danger: 'border-red-300 bg-red-50 text-red-700'
          };
          const scoreRing = {
            good: 'bg-sage text-white',
            warn: 'bg-ochre text-white',
            danger: 'bg-red-600 text-white'
          };

          const buildTopVerdictHtml = (aiRes) => {
            let effLevel = analysis.verdictLevel;
            let effScore = analysis.score;
            let effTitle = analysis.verdictTitle;
            let effSub = 'Автоматична оцінка сумісності за іменами, датами, батьками, будинком і хронологією';
            if (aiRes && aiRes.score_after !== undefined && aiRes.score_after !== '') {
              const av = String(aiRes.verdict || 'review').toLowerCase();
              const as = Number(aiRes.score_after);
              effScore = Number.isFinite(as) ? Math.max(0, Math.min(100, Math.round(as))) : analysis.score;
              if (av === 'reject' || effScore < 40) {
                effLevel = 'danger';
                effTitle = 'Різні особи — не зливати (за перевіркою ШІ зі сканами)';
              } else if ((av === 'merge' || av === 'approve') && effScore >= 75) {
                effLevel = 'good';
                effTitle = 'Підтверджено як одну особу (за перевіркою ШІ зі сканами)';
              } else {
                effLevel = 'warn';
                effTitle = 'Потребує уважної перевірки (за перевіркою ШІ зі сканами)';
              }
              effSub = `Оцінку оновлено після читання сканів (автооцінка до сканів: ${analysis.score}%)`;
            }
            const aiRejectCons = (aiRes && String(aiRes.verdict || '').toLowerCase() === 'reject' && Array.isArray(aiRes.cons) && aiRes.cons.length)
              ? aiRes.cons.slice(0, 3) : [];
            return `
              <div class="rounded-2xl border px-4 py-3 transition-colors ${verdictStyles[effLevel]}">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <span class="inline-flex items-center justify-center min-w-[3.2rem] px-2.5 py-1 rounded-xl font-bold text-sm ${scoreRing[effLevel]}">${effScore}%</span>
                    <div>
                      <p class="font-bold text-[13px] leading-tight">${esc(effTitle)}</p>
                      <p class="text-[11px] opacity-85">${esc(effSub)}</p>
                    </div>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    ${effLevel === 'danger' && aiRejectCons.length
                      ? aiRejectCons.map(t => `<span class="px-2 py-0.5 rounded-full bg-white/90 text-red-700 border border-red-300 text-[10.5px] font-semibold">✕ ${esc(t)}</span>`).join('')
                      : `${analysis.pros.slice(0, 4).map(t => `<span class="px-2 py-0.5 rounded-full bg-white/85 text-sage border border-sage/30 text-[10.5px] font-semibold">✓ ${esc(t)}</span>`).join('')}${analysis.cons.slice(0, 3).map(t => `<span class="px-2 py-0.5 rounded-full bg-white/85 text-ochre border border-ochre/30 text-[10.5px] font-semibold">~ ${esc(t)}</span>`).join('')}`}
                  </div>
                </div>
                ${analysis.flags.length ? `
                  <div class="mt-2.5 pt-2 border-t border-red-200/80 space-y-1">
                    ${analysis.flags.map(f => `<div class="flex items-center gap-1.5 text-[11px] font-semibold text-red-700"><i data-lucide="alert-triangle" class="w-3.5 h-3.5 shrink-0"></i><span>${esc(f)}</span></div>`).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          };
          const syncFooterByAi = (aiRes) => {
            const rejBtn = document.getElementById('acmp-reject-btn');
            const mrgBtn = document.getElementById('acmp-confirm-merge-btn');
            const isRej = Boolean(aiRes && String(aiRes.verdict || '').toLowerCase() === 'reject');
            if (rejBtn) {
              rejBtn.className = isRej
                ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-600 bg-red-600 text-white text-xs font-semibold hover:bg-red-700 shadow-xs transition'
                : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 hover:border-red-300 transition';
            }
            if (mrgBtn && !mrgBtn.disabled) {
              mrgBtn.classList.toggle('opacity-60', isRej);
            }
          };
          const verdictHtml = `<div id="acmp-verdict-banner">${buildTopVerdictHtml(curCmpDeepAi)}</div>`;
          curLastBuildTopVerdict = buildTopVerdictHtml;
          curLastSyncFooterByAi = syncFooterByAi;

          const rowBg = (st) => st === 'match' ? 'bg-sageLight/45' : (st === 'conflict' ? 'bg-red-50/90' : (st === 'warn' ? 'bg-ochreLight/35' : ''));
          const rowBadge = (st) => st === 'match'
            ? '<span class="text-[11px] font-bold text-sage ml-1">✓</span>'
            : (st === 'conflict' ? '<span class="text-[11px] font-bold text-red-600 ml-1">!</span>' : '');

          const renderCol = (C, otherC, side, badgeText, badgeCls, roleLabel) => {
            const p = C.p;
            const genderLab = (g) => g === 'M' ? 'Чоловік' : (g === 'F' ? 'Жінка' : 'Не вказано');
            const fmtMarrTop = (colObj) => {
              if (!colObj.spouses || !colObj.spouses.length) return '—';
              return colObj.spouses.map(sp => [sp.date, sp.name].filter(Boolean).join(' · ')).join('; ');
            };
            const marrTopVal = fmtMarrTop(C);
            const otherMarrTopVal = fmtMarrTop(otherC);
            const gedBirthStrCmp = hasGedCol ? String(gedEv.match_context?.gedBirthDate || '') : '';
            const gedEvDateStrCmp = hasGedCol ? String(gedEv.event_date || gedEv.event_year || '') : '';
            const extractExactDate = (s) => { const m = String(s || '').match(/(\d{2}\.\d{2}\.\d{4})/); return m ? m[1] : ''; };
            const extractYr4 = (s) => { const m = String(s || '').match(/(1[6-9]\d{2}|20[0-2]\d)/); return m ? m[1] : ''; };
            const datesMatchAny = (valStr, cmpA, cmpB) => {
              const d0 = extractExactDate(valStr), y0 = extractYr4(valStr);
              if (!d0 && !y0) return false;
              for (const other of [cmpA, cmpB]) {
                if (!other || other === '—') continue;
                const d1 = extractExactDate(other), y1 = extractYr4(other);
                if (d0 && d1 && d0 === d1) return 'exact';
                if (y0 && y1 && y0 === y1) return 'year';
              }
              return false;
            };
            const fields = [
              { key: 'fullname', lbl: 'Ім’я та прізвище', val: `${p.name || ''} ${p.surname || ''}`.trim(), otherVal: `${otherC.p.name || ''} ${otherC.p.surname || ''}`.trim(), pickable: true },
              { key: 'gender', lbl: 'Стать', val: genderLab(p.gender), otherVal: genderLab(otherC.p.gender), rawVal: p.gender, rawOther: otherC.p.gender, pickable: (p.gender === 'M' || p.gender === 'F') },
              { key: 'birth', lbl: 'Народження', val: C.birthText || '—', otherVal: otherC.birthText || '—', pickable: Boolean(C.birthText), isDate: true, dateHit: datesMatchAny(C.birthText, otherC.birthText, gedBirthStrCmp) },
              { key: 'marriage', lbl: 'Шлюб', val: marrTopVal, otherVal: otherMarrTopVal, pickable: false, isDate: true, dateHit: datesMatchAny(marrTopVal, otherMarrTopVal, gedEv?.event_type === 'marriage' ? gedEvDateStrCmp : '') },
              { key: 'death', lbl: 'Смерть', val: C.deathText || '—', otherVal: otherC.deathText || '—', pickable: Boolean(C.deathText), isDate: true, dateHit: datesMatchAny(C.deathText, otherC.deathText, gedEv?.event_type === 'death' ? gedEvDateStrCmp : '') },
              { key: 'village', lbl: 'Село / присілок', val: p.village || '—', otherVal: otherC.p.village || '—', pickable: Boolean(p.village) },
              { key: 'house', lbl: 'Будинок', val: p.house ? '№' + p.house : '—', subHint: p.village && p.house ? formatHouse1850HintText(p.village, p.house, C.birth?.year || C.deaths?.[0]?.year || C.birthYear || C.deathYear) : '', otherVal: otherC.p.house ? '№' + otherC.p.house : '—', pickable: Boolean(p.house) },
              { key: 'maiden', lbl: 'Дівоче / альт.', val: p.maiden_surname || p.maiden_name || p.alt_names || '', otherVal: otherC.p.maiden_surname || otherC.p.maiden_name || otherC.p.alt_names || '', pickable: Boolean(p.maiden_surname || p.maiden_name) }
            ];

            const rowsHtml = fields.map(f => {
              if (f.key === 'maiden' && !f.val && !f.otherVal) return '';
              if (f.key === 'marriage' && f.val === '—' && f.otherVal === '—' && !(hasGedCol && gedEv?.event_type === 'marriage')) return '';
              const st = analysis.rowState[f.key] || 'neutral';
              const differs = f.val && f.val !== '—' && f.otherVal && f.otherVal !== '—' && normTxt(f.val) !== normTxt(f.otherVal);
              const chosen = fieldChoice[f.key] || 'tgt';
              const showRadio = differs && f.pickable;
              const hiRowCls = f.dateHit === 'exact'
                ? 'bg-emerald-50/90 ring-1 ring-inset ring-emerald-200/80'
                : (f.dateHit === 'year' ? 'bg-amber-50/80' : rowBg(st));
              const valCls = f.dateHit === 'exact'
                ? 'text-[13px] font-extrabold text-emerald-900'
                : (f.dateHit === 'year' ? 'text-[12.5px] font-bold text-amber-950' : (f.isDate && f.val !== '—' ? 'text-[12.5px] font-bold text-ink' : 'font-semibold text-ink'));
              return `
                <div class="flex items-center justify-between gap-2 px-2.5 py-2 border-b border-borderwarm/45 last:border-b-0 ${hiRowCls}">
                  <span class="text-muted shrink-0 text-[11.5px] font-medium">${f.lbl}${rowBadge(st)}${f.dateHit === 'exact' ? ' <span class="inline-block px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[11px] font-bold ml-1">✓ збіг дати</span>' : ''}</span>
                  <div class="flex items-center gap-2 min-w-0 justify-end">
                    <span class="${valCls} text-right">${esc(f.val || '—')}${f.subHint ? `<span class="block text-[11px] font-normal text-muted leading-tight mt-0.5">${esc(f.subHint)}</span>` : ''}</span>
                    ${showRadio ? `
                      <label class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer shrink-0 ${chosen === side ? 'border-burgundy bg-burgundy text-white' : 'border-borderwarm bg-white text-muted hover:border-burgundy'}">
                        <input type="radio" name="acmp-pick-${f.key}" value="${side}" ${chosen === side ? 'checked' : ''} class="sr-only acmp-field-pick" data-field="${f.key}" data-side="${side}" />
                        <span>Лишити</span>
                      </label>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('');

            const parentsCls = analysis.rowState.parents === 'match'
              ? 'border-sage/40 bg-sageLight/35'
              : (analysis.rowState.parents === 'conflict' ? 'border-red-300 bg-red-50/70' : 'border-borderwarm/70 bg-white');
            const parentsHtml = (C.father || C.mother) ? `
              <div class="rounded-xl border px-3 py-2 space-y-1 text-[11px] ${parentsCls}">
                ${C.father ? `<div class="flex justify-between gap-2"><span class="text-muted shrink-0">Батько:</span><span class="font-semibold text-ink text-right">${esc(C.father)}</span></div>` : ''}
                ${C.mother ? `<div class="flex justify-between gap-2"><span class="text-muted shrink-0">Мати:</span><span class="font-semibold text-ink text-right">${esc(C.mother)}</span></div>` : ''}
              </div>
            ` : '<p class="text-[11px] text-muted italic">Батьків у записах не вказано.</p>';

            const gpHtml = (C.grandparents.paternal || C.grandparents.maternal) ? `
              <div class="space-y-1">
                <p class="text-[10.5px] font-semibold text-muted uppercase tracking-wide">Діди та баби</p>
                <div class="bg-white rounded-xl border border-borderwarm/70 px-3 py-1.5 space-y-1 text-[11px]">
                  ${C.grandparents.paternal ? `<div class="flex justify-between gap-2"><span class="text-muted shrink-0">По батьку:</span><span class="font-medium text-ink text-right">${esc(C.grandparents.paternal)}</span></div>` : ''}
                  ${C.grandparents.maternal ? `<div class="flex justify-between gap-2"><span class="text-muted shrink-0">По матері:</span><span class="font-medium text-ink text-right">${esc(C.grandparents.maternal)}</span></div>` : ''}
                </div>
              </div>
            ` : '';

            const spousesHtml = C.spouses.length ? C.spouses.map(sp => {
              const isShared = (sp.id && analysis.sharedSpouseIds.has(sp.id)) || analysis.sharedSpouseNames.has(normTxt(sp.name));
              return `
                <div class="rounded-lg border px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${isShared ? 'border-sage/50 bg-sageLight/40' : 'border-borderwarm/70 bg-white'}">
                  <div class="min-w-0">
                    <span class="font-semibold text-ink">${esc(sp.name)}</span>
                    <span class="text-muted"> (${esc(sp.roleLabel)}${sp.date ? ', ' + esc(sp.date) : ''}${sp.place ? ' · ' + esc(sp.place) : ''})</span>${sp.village && sp.house ? (() => { const h = formatHouse1850HintText(sp.village, sp.house, sp.year); return h ? `<span class="block text-[11px] text-muted mt-0.5">${esc(h)}</span>` : ''; })() : ''}
                    ${isShared ? `<span class="ml-1 inline-block px-1.5 py-0.2 rounded bg-sage text-white text-[11px] font-bold">спільний</span>` : ''}
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    ${sp.scanUrl ? `<a href="${esc(sp.scanUrl)}" target="_blank" rel="noopener" class="text-[11px] font-semibold text-ochre hover:underline">Скан</a>` : ''}
                    ${sp.id ? `<a href="#/profile/marriage/${encodeURIComponent(sp.id)}/${encodeURIComponent(sp.openRole)}" target="_blank" rel="noopener" class="text-[10.5px] font-semibold text-burgundy hover:underline">↗</a>` : ''}
                  </div>
                </div>
              `;
            }).join('') : '<p class="text-[11px] text-muted italic">Шлюбів не знайдено.</p>';

            const kidsHtml = C.kids.length ? `
              <div class="${C.kids.length > 7 ? 'max-h-52 overflow-y-auto pr-1 ' : ''}space-y-1">
                ${C.kids.map(k => {
                  const isShared = (k.id && analysis.sharedKidKeys.has('id:' + k.id)) || analysis.sharedKidKeys.has('ny:' + firstToken(k.firstName) + ':' + (k.year || ''));
                  const href = k.personId
                    ? `#/profile/person/${encodeURIComponent(k.personId)}`
                    : (k.id ? `#/person/${encodeURIComponent(k.id)}` : '');
                  return `
                    <div class="rounded-lg border px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 ${isShared ? 'border-sage/50 bg-sageLight/40' : 'border-borderwarm/70 bg-white'}">
                      <div class="min-w-0">
                        <span class="font-semibold text-ink">${esc(k.name)}</span>
                        ${k.date ? `<span class="text-muted"> (${esc(k.date)})</span>` : ''}
                        ${k.place ? `<span class="text-muted"> · ${esc(k.place)}</span>` : ''}${k.village && k.house ? (() => { const h = formatHouse1850HintText(k.village, k.house, k.year); return h ? `<span class="block text-[11px] text-muted mt-0.5">${esc(h)}</span>` : ''; })() : ''}
                        ${isShared ? `<span class="ml-1 inline-block px-1.5 py-0.2 rounded bg-sage text-white text-[11px] font-bold">спільна</span>` : ''}
                        ${k.confirmed ? `<span class="ml-1 inline-block px-1.5 py-0.2 rounded bg-sageLight text-sage text-[11px] font-semibold">підтв.</span>` : ''}
                      </div>
                      ${href ? `<a href="${href}" target="_blank" rel="noopener" class="text-[10.5px] font-semibold text-burgundy hover:underline shrink-0">↗</a>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            ` : '<p class="text-[11px] text-muted italic">Дітей не знайдено.</p>';

            const sibsHtml = C.sibs.length ? `
              <div class="space-y-1">
                <p class="text-[10.5px] font-semibold text-muted uppercase tracking-wide">Брати та сестри (${C.sibs.length})</p>
                <div class="flex flex-wrap gap-1">
                  ${C.sibs.slice(0, 10).map(s => `<a href="#/person/${encodeURIComponent(s.id)}" target="_blank" rel="noopener" class="px-2 py-0.5 rounded-lg border border-borderwarm/70 bg-white text-[10.5px] text-ink hover:border-burgundy hover:text-burgundy">${esc(s.name)}${s.year ? ` (${s.year})` : ''}</a>`).join('')}
                  ${C.sibs.length > 10 ? `<span class="px-2 py-0.5 text-[10.5px] text-muted">+${C.sibs.length - 10}</span>` : ''}
                </div>
              </div>
            ` : '';

            return `
              <div class="rounded-2xl border border-borderwarm bg-parchment/25 p-4 flex flex-col gap-3">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${badgeCls}">${badgeText}</span>
                    <h4 class="font-serif text-lg font-bold text-ink mt-1">${esc((p.name || '—') + ' ' + (p.surname || ''))} <span class="font-mono text-sm text-burgundy">#${esc(p.id)}</span></h4>
                    <p class="text-[11px] text-muted">${roleLabel}</p>
                  </div>
                  <a href="#/profile/person/${encodeURIComponent(p.id)}" target="_blank" rel="noopener" class="px-2.5 py-1 rounded-lg border border-borderwarm bg-white text-[11px] font-semibold text-burgundy hover:border-burgundy shrink-0">Відкрити ↗</a>
                </div>
                <div class="bg-white rounded-xl border border-borderwarm/70 overflow-hidden">
                  ${rowsHtml}
                </div>
                ${p.bio || p.note || p.bio_note ? `<div class="bg-white rounded-xl border border-borderwarm/70 p-2.5 text-[11.5px] text-ink/90 whitespace-pre-wrap"><span class="font-semibold text-muted block mb-0.5">Нотатка / біографія:</span>${esc(p.bio || p.note || p.bio_note)}</div>` : ''}
                <div class="rounded-xl border border-burgundy/20 bg-ivory/60 p-3 space-y-2.5">
                  <p class="text-[11px] font-bold text-burgundy uppercase tracking-wide flex items-center gap-1.5"><i data-lucide="users" class="w-3.5 h-3.5"></i>Найближчі родичі</p>
                  <div class="space-y-1">
                    <p class="text-[10.5px] font-semibold text-muted uppercase tracking-wide">Батьки ${C.parentsSource ? `<span class="normal-case font-normal">(${esc(C.parentsSource)})</span>` : ''}</p>
                    ${parentsHtml}
                  </div>
                  ${gpHtml}
                  <div class="space-y-1">
                    <p class="text-[10.5px] font-semibold text-muted uppercase tracking-wide">Чоловік / дружина (${C.spouses.length})</p>
                    ${spousesHtml}
                  </div>
                  <div class="space-y-1">
                    <p class="text-[10.5px] font-semibold text-muted uppercase tracking-wide">Діти (${C.kids.length})</p>
                    ${kidsHtml}
                  </div>
                  ${sibsHtml}
                </div>
                <div class="space-y-1.5">
                  <p class="text-[11px] font-bold text-ink uppercase tracking-wide">Прив’язані джерела (${C.srcs.length})</p>
                  ${C.srcs.length ? C.srcs.map(s => {
                    const meta = C.srcMetaMap.get(`${s.entry_type}:${s.entry_id}`) || {};
                    const subText = meta.detail || s.label || s.summary || (s.is_primary ? 'основне' : '');
                    const srcTypeMap = { birth: 'Народження', marriage: 'Шлюб', death: 'Смерть', grave: "Пам'ятник" };
                    const srcRoleMap = { groom: 'наречений', bride: 'наречена', father: 'батько', mother: 'мати' };
                    const typeLbl = srcTypeMap[s.entry_type] || s.entry_type || 'Запис';
                    const roleLbl = (s.entry_role && s.entry_role !== 'subject') ? (srcRoleMap[s.entry_role] || s.entry_role) : '';
                    return `
                      <div class="rounded-xl border border-borderwarm/80 bg-white px-3 py-2 text-[12.5px] flex items-center justify-between gap-2 shadow-2xs">
                        <div class="min-w-0 leading-snug">
                          <span class="font-bold text-burgundy">${esc(typeLbl)}${roleLbl ? ` (${esc(roleLbl)})` : ''}</span>
                          ${subText ? `<span class="font-semibold text-ink ml-1.5">· ${esc(subText)}</span>` : ''}
                          <span class="font-mono text-[10.5px] text-muted ml-1.5">#${esc(s.entry_id)}</span>${meta.village && meta.house ? (() => { const h = formatHouse1850HintText(meta.village, meta.house, meta.year); return h ? `<span class="block text-[10.5px] font-normal text-muted mt-0.5">${esc(h)}</span>` : ''; })() : ''}
                        </div>
                        ${meta.scanUrl ? `<a href="${esc(meta.scanUrl)}" target="_blank" rel="noopener" class="px-2 py-0.5 rounded-md bg-ochreLight text-ochre text-[11px] font-bold hover:underline shrink-0">Скан ↗</a>` : ''}
                      </div>
                    `;
                  }).join('') : '<p class="text-[11px] text-muted italic">Немає прив’язаних метрик.</p>'}
                </div>
                <div class="space-y-1.5">
                  <p class="text-[11px] font-bold text-ink uppercase tracking-wide">Події (${C.evs.length})</p>
                  ${C.evs.length ? C.evs.map(e => {
                    const evTypeMap = { birth: 'Народження', baptism: 'Хрещення', marriage: 'Шлюб', death: 'Смерть', burial: 'Поховання', migration: 'Переїзд', other: 'Подія' };
                    const eLbl = evTypeMap[e.event_type] || e.event_type || 'Подія';
                    return `
                    <div class="rounded-lg border border-borderwarm/70 bg-white px-2.5 py-1.5 text-[11px]">
                      <span class="font-semibold text-ink">${esc(eLbl)}${e.event_year ? ` (${esc(e.event_year)})` : ''}</span>
                      ${e.place || e.description ? `<span class="text-muted"> — ${esc([e.place, e.description].filter(Boolean).join(', '))}</span>` : ''}
                    </div>
                  `; }).join('') : '<p class="text-[11px] text-muted italic">Подій поки немає.</p>'}
                </div>
              </div>
            `;
          };

          const renderGedCompareCol = () => {
            if (!hasGedCol) return '';
            const mc = gedEv.match_context || {};
            const evTypeLab = gedEv.event_type === 'death' ? 'Смерть' : (gedEv.event_type === 'marriage' ? 'Шлюб' : (gedEv.event_type || 'Подія'));
            const evVal = [gedEv.event_date || (gedEv.event_year ? String(gedEv.event_year) : ''), gedEv.place, gedEv.house ? `буд. №${gedEv.house}` : ''].filter(Boolean).join(' · ');
            const gChildren = Array.isArray(mc.gedChildren) ? mc.gedChildren.filter(Boolean) : [];
            const gSiblings = Array.isArray(mc.gedSiblings) ? mc.gedSiblings.filter(Boolean) : [];
            const gReasons = Array.isArray(mc.reasons) ? mc.reasons.filter(Boolean) : [];
            return `
              <div class="rounded-2xl border border-burgundy/30 bg-[#FDF9F8] p-4 space-y-3 flex flex-col">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1.5 mb-1">
                      <span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-burgundyLight text-burgundy border border-burgundy/25">Дані з GEDCOM</span>
                      ${mc.score ? `<span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">Збіг ${esc(mc.score)}%</span>` : ''}
                    </div>
                    <div class="font-serif text-base font-bold text-ink">${esc(mc.gedName || [gedEv.person_name, gedEv.person_surname].filter(Boolean).join(' '))}</div>
                    <div class="text-[11px] text-muted">Із родинного дерева (GEDCOM)</div>
                  </div>
                </div>

                <div class="rounded-xl border border-burgundy/20 bg-white divide-y divide-borderwarm/50 text-[12px]">
                  <div class="px-3 py-2 flex justify-between gap-2 bg-emerald-50/70"><span class="text-emerald-900 font-medium">Народження</span><span class="text-[13px] font-extrabold text-emerald-900 text-right">${esc([mc.gedBirthDate, mc.gedBirthPlace].filter(Boolean).join(' · ') || '—')}</span></div>
                  <div class="px-3 py-2 flex justify-between gap-2 bg-emerald-50/90"><span class="text-emerald-900 font-semibold">${esc(evTypeLab)} (з GEDCOM)</span><span class="text-[13px] font-extrabold text-burgundy text-right">${esc(evVal || '—')}${gedEv.place && gedEv.house ? (() => { const h = formatHouse1850HintText(gedEv.place, gedEv.house, gedEv.event_year || gedEv.event_date); return h ? `<span class="block text-[10.5px] font-normal text-muted mt-0.5">${esc(h)}</span>` : ''; })() : ''}</span></div>
                  ${gedEv.age_at_event !== null && gedEv.age_at_event !== undefined ? `<div class="px-3 py-2 flex justify-between gap-2"><span class="text-muted">Вік на момент події</span><span class="font-semibold text-ink text-right">${esc(gedEv.age_at_event)} р.</span></div>` : ''}
                </div>

                <div class="rounded-xl border border-burgundy/20 bg-white p-3 space-y-2.5 text-[11.5px]">
                  <div class="text-[10.5px] font-bold uppercase tracking-wide text-burgundy flex items-center gap-1.5"><i data-lucide="users" class="w-3.5 h-3.5"></i>Найближчі родичі в GEDCOM</div>
                  <div>
                    <div class="text-[11px] font-bold uppercase text-muted mb-1">Батьки</div>
                    ${mc.gedFather || mc.gedMother ? `
                      <div class="rounded-lg bg-parchment/50 border border-borderwarm/60 px-2.5 py-1.5 space-y-0.5">
                        ${mc.gedFather ? `<div class="flex justify-between gap-2"><span class="text-muted">Батько:</span><span class="font-semibold text-ink text-right">${esc(mc.gedFather)}</span></div>` : ''}
                        ${mc.gedMother ? `<div class="flex justify-between gap-2"><span class="text-muted">Мати:</span><span class="font-semibold text-ink text-right">${esc(mc.gedMother)}</span></div>` : ''}
                      </div>
                    ` : `<p class="italic text-muted">Батьків у GEDCOM не вказано.</p>`}
                  </div>
                  <div>
                    <div class="text-[11px] font-bold uppercase text-muted mb-1">Чоловік / Дружина</div>
                    ${mc.gedSpouse ? `<div class="rounded-lg bg-parchment/50 border border-borderwarm/60 px-2.5 py-1.5 font-semibold text-ink">${esc(mc.gedSpouse)}</div>` : `<p class="italic text-muted">Подружжя не вказано.</p>`}
                  </div>
                  <div>
                    <div class="text-[11px] font-bold uppercase text-muted mb-1">Діти (${gChildren.length})</div>
                    ${gChildren.length ? `<div class="flex flex-wrap gap-1">${gChildren.map(ch => `<span class="px-2 py-0.5 rounded-md bg-parchment border border-borderwarm text-[11px] font-medium text-ink">${esc(ch)}</span>`).join('')}</div>` : `<p class="italic text-muted">Дітей не вказано.</p>`}
                  </div>
                  <div>
                    <div class="text-[11px] font-bold uppercase text-muted mb-1">Брати та сестри (${gSiblings.length})</div>
                    ${gSiblings.length ? `<div class="flex flex-wrap gap-1">${gSiblings.map(sb => `<span class="px-2 py-0.5 rounded-md bg-parchment border border-borderwarm text-[11px] font-medium text-ink">${esc(sb)}</span>`).join('')}</div>` : `<p class="italic text-muted">Братів/сестер не вказано.</p>`}
                  </div>
                </div>

                ${gReasons.length ? `
                  <div class="space-y-1">
                    <div class="text-[11px] font-bold uppercase tracking-wide text-muted">Збіги з основною карткою</div>
                    <div class="flex flex-wrap gap-1">${gReasons.map(rs => `<span class="px-2 py-0.5 rounded-full bg-white border border-sage/30 text-sage text-[10.5px] font-semibold">✓ ${esc(rs)}</span>`).join('')}</div>
                  </div>
                ` : ''}
              </div>
            `;
          };

          bodyEl.innerHTML = `
            ${verdictHtml}
            <div id="acmp-deep-ai-slot">${renderDeepAiReportHtml(curCmpDeepAi, 'cmp', curCmpDeepAiLoading)}</div>
            ${renderTimeline(L, R)}
            <div class="grid grid-cols-1 ${hasGedCol ? 'lg:grid-cols-3' : 'md:grid-cols-2'} gap-4">
              ${renderCol(L, R, 'src', 'Дубль (зливається)', 'bg-ochreLight text-ochre border border-ochre/40', 'Усі записи цієї картки перейдуть в основну')}
              ${renderCol(R, L, 'tgt', 'Основна картка', 'bg-sageLight text-sage border border-sage/40', 'Ця картка залишиться головною')}
              ${renderGedCompareCol()}
            </div>
          `;
          lucide.createIcons();
          updateFooterPreview(L, R, analysis);
          syncFooterByAi(curCmpDeepAi);

          bodyEl.querySelectorAll('.acmp-field-pick').forEach(inp => {
            inp.addEventListener('change', () => {
              fieldChoice[inp.dataset.field] = inp.dataset.side;
              renderComparison();
            });
          });
        };

        try {
          const [srcData, tgtData] = await Promise.all([
            apiGet(`profile?type=person&id=${encodeURIComponent(curSrcId)}`),
            apiGet(`profile?type=person&id=${encodeURIComponent(curTgtId)}`)
          ]);
          curSrcData = srcData;
          curTgtData = tgtData;
          renderComparison();

          const runCmpDeepAi = async (extraB64 = '', extraMime = '') => {
            curCmpDeepAiLoading = true;
            const slot = document.getElementById('acmp-deep-ai-slot');
            if (slot) slot.innerHTML = renderDeepAiReportHtml(null, 'cmp', true);
            const btn = document.getElementById('acmp-deep-ai-btn');
            if (btn) btn.disabled = true;
            try {
              const res = await apiPost('admin/person-events/deep-ai-check', {
                event_id: evId || 0,
                person_id: curTgtId,
                dup_person_id: curSrcId,
                ...(extraB64 ? { extra_image_base64: extraB64, extra_image_mime: extraMime } : {})
              }, adminHeaders());
              curCmpDeepAi = res;
              if (evId) {
                if (!state.admin.deepAiResults) state.admin.deepAiResults = {};
                state.admin.deepAiResults[evId] = res;
              }
            } catch (err) {
              showToast('Помилка ШІ-перевірки: ' + err.message);
            } finally {
              curCmpDeepAiLoading = false;
              if (btn) btn.disabled = false;
              const slot2 = document.getElementById('acmp-deep-ai-slot');
              if (slot2) {
                slot2.innerHTML = renderDeepAiReportHtml(curCmpDeepAi, 'cmp', false);
                const topBanner = document.getElementById('acmp-verdict-banner');
                if (topBanner && curLastBuildTopVerdict) topBanner.innerHTML = curLastBuildTopVerdict(curCmpDeepAi);
                if (curLastSyncFooterByAi) curLastSyncFooterByAi(curCmpDeepAi);
                slot2.querySelectorAll('.deep-ai-copy-btn').forEach(cb => cb.addEventListener('click', () => {
                  navigator.clipboard?.writeText(cb.dataset.copyFinding || '');
                  showToast('Знахідку скопійовано!');
                }));
                slot2.querySelectorAll('.deep-ai-upload-inp').forEach(inp => inp.addEventListener('change', () => {
                  const f = inp.files && inp.files[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const dataUrl = String(reader.result || '');
                    const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
                    runCmpDeepAi(b64, f.type || 'image/jpeg');
                  };
                  reader.readAsDataURL(f);
                }));
              }
            }
          };
          document.getElementById('acmp-deep-ai-btn')?.addEventListener('click', () => runCmpDeepAi());
          if (curCmpDeepAi) {
            const slot0 = document.getElementById('acmp-deep-ai-slot');
            if (slot0) {
              slot0.querySelectorAll('.deep-ai-copy-btn').forEach(cb => cb.addEventListener('click', () => {
                navigator.clipboard?.writeText(cb.dataset.copyFinding || '');
                showToast('Знахідку скопійовано!');
              }));
            }
          }

          const swapBtn = document.getElementById('acmp-swap-btn');
          if (swapBtn && !psId && curSrcData?.canonicalPerson?.person && curTgtData?.canonicalPerson?.person) {
            swapBtn.disabled = false;
            swapBtn.classList.remove('opacity-50');
            swapBtn.addEventListener('click', () => {
              [curSrcId, curTgtId] = [curTgtId, curSrcId];
              [curSrcData, curTgtData] = [curTgtData, curSrcData];
              Object.keys(fieldChoice).forEach(k => delete fieldChoice[k]);
              renderComparison();
            });
          }

          const confirmBtn = document.getElementById('acmp-confirm-merge-btn');
          const srcP = curSrcData?.canonicalPerson?.person || curSrcData?.person;
          const tgtP = curTgtData?.canonicalPerson?.person || curTgtData?.person;
          if (confirmBtn && srcP && tgtP) {
            confirmBtn.disabled = false;
            confirmBtn.classList.remove('opacity-50');
            confirmBtn.addEventListener('click', async () => {
              confirmBtn.disabled = true;
              try {
                const chosenSrcP = curSrcData?.canonicalPerson?.person || curSrcData?.person;
                const overrides = {};
                if (fieldChoice.fullname === 'src' && chosenSrcP) {
                  if (chosenSrcP.name) overrides.name = chosenSrcP.name;
                  if (chosenSrcP.surname) overrides.surname = chosenSrcP.surname;
                }
                if (fieldChoice.gender === 'src' && chosenSrcP?.gender) overrides.gender = chosenSrcP.gender;
                if (fieldChoice.birth === 'src' && chosenSrcP) {
                  if (chosenSrcP.birth_date) overrides.birth_date = chosenSrcP.birth_date;
                  if (chosenSrcP.birth_year) overrides.birth_year = chosenSrcP.birth_year;
                  overrides.is_birth_approx = chosenSrcP.is_birth_approx ? 1 : 0;
                }
                if (fieldChoice.death === 'src' && chosenSrcP) {
                  if (chosenSrcP.death_date) overrides.death_date = chosenSrcP.death_date;
                  if (chosenSrcP.death_year) overrides.death_year = chosenSrcP.death_year;
                }
                if (fieldChoice.village === 'src' && chosenSrcP?.village) overrides.village = chosenSrcP.village;
                if (fieldChoice.house === 'src' && chosenSrcP?.house) overrides.house = chosenSrcP.house;
                if (fieldChoice.maiden === 'src' && (chosenSrcP?.maiden_surname || chosenSrcP?.maiden_name)) {
                  overrides.maiden_surname = chosenSrcP.maiden_surname || chosenSrcP.maiden_name;
                }

                let finalTgtId = curTgtId;
                if (psId) {
                  const r = await apiPost('admin/person-sources/moderate', { id: Number(psId), action: 'approve' }, adminHeaders());
                  if (r.intoPersonId) finalTgtId = Number(r.intoPersonId);
                  if (Object.keys(overrides).length && finalTgtId) {
                    await apiPost(`persons/${encodeURIComponent(finalTgtId)}/edit`, overrides, adminHeaders()).catch(() => {});
                  }
                  showToast(r.mergedFromPersonId ? `Прив’язку схвалено! Особу #${r.mergedFromPersonId} об’єднано з #${r.intoPersonId}.` : 'Прив’язку запису схвалено!');
                } else {
                  await apiPost('admin/persons/merge', { source_person_id: Number(curSrcId), target_person_id: Number(curTgtId) }, adminHeaders());
                  if (Object.keys(overrides).length && finalTgtId) {
                    await apiPost(`persons/${encodeURIComponent(finalTgtId)}/edit`, overrides, adminHeaders()).catch(() => {});
                  }
                  if (evId) {
                    await apiPost('admin/person-events/moderate', { id: Number(evId), action: 'reject' }, adminHeaders()).catch(() => {});
                  }
                  showToast(evId ? `Особу #${curSrcId} об’єднано в #${curTgtId}, GEDCOM-подію #${evId} закрито!` : `Особу #${curSrcId} об’єднано в #${curTgtId}!`);
                }
                close();
                await loadAdminReports();
              } catch (err) {
                showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
                confirmBtn.disabled = false;
              }
            });
          }
        } catch (err) {
          const bodyEl = document.getElementById('acmp-body');
          if (bodyEl) bodyEl.innerHTML = `<p class="text-center text-red-700 py-8">Не вдалося завантажити картки: ${esc(err.message)}</p>`;
        }
      };
      document.querySelectorAll('.admin-cmp-persons-btn').forEach(btn => btn.addEventListener('click', () => {
        openAdminComparePersonsModal(Number(btn.dataset.cmpSrc || 0), Number(btn.dataset.cmpTgt || 0), Number(btn.dataset.cmpPsId || 0), Number(btn.dataset.cmpEvId || 0));
      }));
      document.getElementById('admin-merge-compare-btn')?.addEventListener('click', () => {
        const src = Number(document.getElementById('admin-merge-src')?.value || 0);
        const tgt = Number(document.getElementById('admin-merge-tgt')?.value || 0);
        openAdminComparePersonsModal(src, tgt, 0);
      });
      document.getElementById('admin-merge-btn')?.addEventListener('click', async () => {
        const src = Number(document.getElementById('admin-merge-src')?.value || 0);
        const tgt = Number(document.getElementById('admin-merge-tgt')?.value || 0);
        if (!src || !tgt || src === tgt) { showToast('Вкажіть два різні ID осіб для об’єднання'); return; }
        if (!await kvConfirm(`Об’єднати особу #${src} в особу #${tgt}? Усі джерела, події та зв’язки перейдуть у #${tgt}.`)) return;
        try {
          await apiPost('admin/persons/merge', { source_person_id: src, target_person_id: tgt }, adminHeaders());
          showToast(`Особу #${src} об’єднано в #${tgt}!`);
          await loadAdminReports();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      });
      document.getElementById('admin-newp-btn')?.addEventListener('click', async () => {
        const name = (document.getElementById('admin-newp-name')?.value || '').trim();
        const surname = (document.getElementById('admin-newp-surname')?.value || '').trim();
        if (!name && !surname) { showToast('Вкажіть ім’я або прізвище'); return; }
        try {
          const res = await apiPost('persons/ensure', {
            name, surname,
            village: (document.getElementById('admin-newp-village')?.value || '').trim(),
            birth_year: document.getElementById('admin-newp-year')?.value || '',
            gender: document.getElementById('admin-newp-gender')?.value || 'U',
            origin: 'manual'
          }, adminHeaders());
          showToast(`Створено особу #${res?.person?.id || ''}!`);
          await loadAdminReports();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      });
      const refreshAdminPersonsOnly = async (nextPage) => {
        const a = state.admin;
        a.personsPage = Math.max(1, nextPage);
        try {
          const res = await apiGetAdmin(`admin/persons?q=${encodeURIComponent(a.personsQuery || '')}&page=${encodeURIComponent(a.personsPage)}&limit=100`, a.key);
          a.personsList = res?.items || [];
          a.personsTotal = Number(res?.total ?? a.personsList.length);
          a.personsPage = Number(res?.page || a.personsPage);
          a.personsLimit = Number(res?.limit || 100);
          a.personsTotalPages = Number(res?.totalPages || 1);
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      };
      document.getElementById('admin-persons-search-btn')?.addEventListener('click', () => {
        state.admin.personsQuery = (document.getElementById('admin-persons-q')?.value || '').trim();
        refreshAdminPersonsOnly(1);
      });
      document.getElementById('admin-persons-q')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          state.admin.personsQuery = (e.target.value || '').trim();
          refreshAdminPersonsOnly(1);
        }
      });
      document.getElementById('admin-persons-prev-btn')?.addEventListener('click', () => {
        refreshAdminPersonsOnly((state.admin.personsPage || 1) - 1);
      });
      document.getElementById('admin-persons-next-btn')?.addEventListener('click', () => {
        refreshAdminPersonsOnly((state.admin.personsPage || 1) + 1);
      });

      const DEDUP_RULE_KEYS = ['d1', 'e1', 'd2', 'e2', 'b1', 'b1n', 'm3', 'b2', 'm1a', 'm1b', 'm2', 'g1', 'g2', 'cm1', 'b0'];
      const readDedupRules = () => {
        const obj = {};
        const arr = [];
        for (const k of DEDUP_RULE_KEYS) {
          const v = !!document.getElementById('admin-dedup-' + k)?.checked;
          obj[k] = v;
          if (v) arr.push(k);
        }
        state.admin.dedupRules = obj;
        return arr;
      };
      document.getElementById('admin-dedup-toggle-all')?.addEventListener('click', () => {
        const cur = readDedupRules();
        const nextVal = cur.length < DEDUP_RULE_KEYS.length;
        for (const k of DEDUP_RULE_KEYS) {
          const el = document.getElementById('admin-dedup-' + k);
          if (el) el.checked = nextVal;
        }
        readDedupRules();
      });
      document.getElementById('admin-dedup-seed-btn')?.addEventListener('click', async () => {
        const stEl = document.getElementById('admin-dedup-status');
        const btn = document.getElementById('admin-dedup-seed-btn');
        if (btn) btn.disabled = true;
        let totalCreated = 0;
        try {
          for (let round = 1; round <= 30; round++) {
            if (stEl) stEl.textContent = `${tr('Створюю картки для нових метрик… Пакет', 'Creating cards for new metrics… Batch', 'Tworzę karty dla nowych metryk… Pakiet')} #${round} (${totalCreated})…`;
            const res = await apiPost('admin/persons/seed', { limit: 250 }, adminHeaders());
            totalCreated += Number(res?.created || 0);
            if (!Number(res?.remaining?.total || 0) || Number(res?.created || 0) === 0) break;
          }
          state.admin.dedupStatus = `${tr('Створено нових карток', 'New cards created', 'Utworzono nowych kart')}: ${totalCreated}`;
          if (stEl) stEl.textContent = state.admin.dedupStatus;
          showToast(state.admin.dedupStatus);
        } catch (err) {
          if (stEl) stEl.textContent = '';
          showToast(tr('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        } finally {
          if (btn) btn.disabled = false;
        }
      });
      document.getElementById('admin-dedup-dry-btn')?.addEventListener('click', async () => {
        const rules = readDedupRules();
        if (!rules.length) { showToast(tr('Оберіть хоча б одне правило', 'Select at least one rule', 'Wybierz co najmniej jedną regułę')); return; }
        const stEl = document.getElementById('admin-dedup-status');
        const progWrap = document.getElementById('admin-dedup-progress-wrap');
        const progBar = document.getElementById('admin-dedup-prog-bar');
        const progPct = document.getElementById('admin-dedup-prog-pct');
        const progRule = document.getElementById('admin-dedup-prog-rule');
        const progLabel = document.getElementById('admin-dedup-prog-label');
        if (progWrap) progWrap.classList.remove('hidden');
        try {
          const aggCounts = { total: 0 };
          const aggPreview = [];
          for (let i = 0; i < rules.length; i++) {
            const r = rules[i];
            const pct = Math.round(((i) / rules.length) * 100);
            if (progRule) progRule.textContent = r.toUpperCase();
            if (progBar) progBar.style.width = `${Math.max(5, pct)}%`;
            if (progPct) progPct.textContent = `${pct}%`;
            if (progLabel) progLabel.textContent = `${tr('Перевіряю правило', 'Scanning rule', 'Sprawdzam regułę')} ${r.toUpperCase()} (${i + 1}/${rules.length})…`;
            if (stEl) stEl.textContent = `${r.toUpperCase()} (${i + 1}/${rules.length})…`;
            const res = await apiPost('admin/dedup/marriage-death', { mode: 'dry_run', rules: [r] }, adminHeaders());
            const c = Number(res?.counts?.[r] || res?.counts?.total || 0);
            aggCounts[r] = c;
            aggCounts.total += c;
            if (Array.isArray(res?.preview)) aggPreview.push(...res.preview.slice(0, 15));
          }
          state.admin.dedupReport = { ok: true, mode: 'dry_run', counts: aggCounts, preview: aggPreview.slice(0, 80) };
          state.admin.dedupStatus = `${tr('Знайдено', 'Found', 'Znaleziono')}: ${aggCounts.total}`;
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        } catch (err) {
          if (stEl) stEl.textContent = '';
          showToast(tr('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      });
      document.getElementById('admin-dedup-stop-btn')?.addEventListener('click', () => {
        state.admin.dedupStopRequested = true;
        const stEl = document.getElementById('admin-dedup-status');
        if (stEl) stEl.textContent = tr('Зупиняю після поточного пакета…', 'Stopping after current batch…', 'Zatrzymuję po bieżącym pakiecie…');
      });
      document.getElementById('admin-dedup-apply-btn')?.addEventListener('click', async () => {
        const selected = readDedupRules();
        if (!selected.length) { showToast(tr('Оберіть хоча б одне правило', 'Select at least one rule', 'Wybierz co najmniej jedną regułę')); return; }
        // Оптимальний порядок виконання: спочатку точні дублі й М1-А/М1-Б, потім прив'язки й М2
        const EXEC_ORDER = ['b0', 'd1', 'e1', 'm1a', 'm1b', 'm3', 'b1', 'b1n', 'b2', 'm2', 'e2', 'd2', 'g2', 'g1', 'cm1'];
        const orderedRules = EXEC_ORDER.filter(r => selected.includes(r));
        if (!await kvConfirm(tr(
          'Запустити автоматичне пакетне злиття за обраними правилами (' + orderedRules.join(', ').toUpperCase() + ')? Усі джерела та зв’язки будуть безпечно перенесені.',
          'Run automatic batched deduplication for selected rules (' + orderedRules.join(', ').toUpperCase() + ')? All sources and links will be safely preserved.',
          'Uruchomić automatyczne scalanie pakietowe dla wybranych reguł (' + orderedRules.join(', ').toUpperCase() + ')? Wszystkie źródła i powiązania zostaną bezpiecznie zachowane.'
        ))) return;

        state.admin.dedupRunning = true;
        state.admin.dedupStopRequested = false;
        const btn = document.getElementById('admin-dedup-apply-btn');
        const dryBtn = document.getElementById('admin-dedup-dry-btn');
        const stopBtn = document.getElementById('admin-dedup-stop-btn');
        const stEl = document.getElementById('admin-dedup-status');
        const progWrap = document.getElementById('admin-dedup-progress-wrap');
        const progBar = document.getElementById('admin-dedup-prog-bar');
        const progPct = document.getElementById('admin-dedup-prog-pct');
        const progEta = document.getElementById('admin-dedup-prog-eta');
        const progRule = document.getElementById('admin-dedup-prog-rule');
        const progLabel = document.getElementById('admin-dedup-prog-label');
        const progLog = document.getElementById('admin-dedup-prog-log');

        if (btn) btn.disabled = true;
        if (dryBtn) dryBtn.disabled = true;
        if (stopBtn) stopBtn.classList.remove('hidden');
        if (progWrap) progWrap.classList.remove('hidden');
        if (progLog) progLog.innerHTML = '';

        const fmtEta = (sec) => {
          if (!Number.isFinite(sec) || sec <= 0) return '';
          if (sec < 60) return `~${Math.ceil(sec)} ${tr('с', 's', 's')}`;
          const m = Math.floor(sec / 60);
          const s = Math.ceil(sec % 60);
          return `~${m} ${tr('хв', 'min', 'min')} ${s} ${tr('с', 's', 's')}`;
        };

        const updateProgress = (done, planned, ruleCode, batchNum, startTs, recentItems) => {
          const totalEst = Math.max(planned, done, 1);
          const pct = Math.min(100, Math.round((done / totalEst) * 100));
          if (progBar) progBar.style.width = `${pct}%`;
          if (progPct) progPct.textContent = `${pct}%`;
          if (progRule) progRule.textContent = ruleCode ? ruleCode.toUpperCase() : '…';
          if (progLabel) progLabel.textContent = `${tr('Об’єднано', 'Merged', 'Scalono')}: ${done} / ${planned} · ${tr('Пакет', 'Batch', 'Pakiet')} #${batchNum}`;
          const elapsed = (Date.now() - startTs) / 1000;
          if (done > 0 && planned > done && elapsed > 1) {
            const remSec = ((planned - done) / done) * elapsed;
            if (progEta) progEta.textContent = `${tr('залишилось', 'ETA', 'pozostało')} ${fmtEta(remSec)}`;
          } else if (progEta) {
            progEta.textContent = '';
          }
          if (progLog && recentItems && recentItems.length) {
            const lines = recentItems.slice(-5).map(it =>
              `<div class="truncate">✓ [${esc(String(it.rule || '').toUpperCase())}] ${esc(it.label || ('#' + it.source_id + ' → #' + it.target_id))}</div>`
            ).join('');
            progLog.innerHTML = lines;
          }
        };

        let totalApplied = 0;
        let totalErrors = 0;
        let totalPlanned = Number(state.admin.dedupReport?.counts?.total || 0);
        let batchNum = 0;
        let lastRes = null;
        const recentLog = [];
        const startedAt = Date.now();

        try {
          // Якщо Dry-run ще не робили — швидко оцінюємо по 1 правилу за раз для точного прогрес-бару
          if (!totalPlanned) {
            const aggCounts = { total: 0 };
            for (let i = 0; i < orderedRules.length; i++) {
              if (state.admin.dedupStopRequested) break;
              const r = orderedRules[i];
              if (progRule) progRule.textContent = 'SCAN ' + r.toUpperCase();
              if (progLabel) progLabel.textContent = `${tr('Оцінюю обсяг', 'Scanning', 'Szacuję zakres')}: ${r.toUpperCase()} (${i + 1}/${orderedRules.length})…`;
              if (progBar) progBar.style.width = `${Math.max(2, Math.round(((i + 1) / orderedRules.length) * 8))}%`;
              const scanRes = await apiPost('admin/dedup/marriage-death', { mode: 'dry_run', rules: [r] }, adminHeaders());
              const c = Number(scanRes?.counts?.[r] || scanRes?.counts?.total || 0);
              aggCounts[r] = c;
              aggCounts.total += c;
            }
            totalPlanned = aggCounts.total;
            state.admin.dedupReport = { ok: true, mode: 'dry_run', counts: aggCounts, preview: [] };
          }
          if (!totalPlanned) {
            if (progBar) progBar.style.width = '100%';
            if (progPct) progPct.textContent = '100%';
            if (progLabel) progLabel.textContent = tr('Немає кандидатів для злиття.', 'No candidates to merge.', 'Brak kandydatów do scalenia.');
          } else {
            // Виконуємо по одному правилу за раз — кожен пакет працює в 5-10 разів швидше на D1
            for (const rule of orderedRules) {
              if (state.admin.dedupStopRequested) break;
              let ruleRounds = 0;
              while (ruleRounds < 200) {
                if (state.admin.dedupStopRequested) break;
                ruleRounds++;
                batchNum++;
                updateProgress(totalApplied, totalPlanned, rule, batchNum, startedAt, recentLog);
                if (stEl) stEl.textContent = `${rule.toUpperCase()} · ${tr('Пакет', 'Batch', 'Pakiet')} #${batchNum}…`;
                const res = await apiPost('admin/dedup/marriage-death', { mode: 'apply', rules: [rule], limit: 25 }, adminHeaders());
                lastRes = res;
                const batchApplied = Number(res?.applied || 0);
                const batchErrors = (res?.errors || []).length;
                totalApplied += batchApplied;
                totalErrors += batchErrors;
                if (Array.isArray(res?.appliedItems)) {
                  for (const it of res.appliedItems) recentLog.push(it);
                }
                if (totalApplied + Number(res?.remaining || 0) > totalPlanned) {
                  totalPlanned = totalApplied + Number(res?.remaining || 0);
                }
                updateProgress(totalApplied, totalPlanned, rule, batchNum, startedAt, recentLog);
                if (!res?.remaining || batchApplied === 0) break;
              }
            }
          }
          if (!state.admin.dedupStopRequested && progBar && progPct) {
            progBar.style.width = '100%';
            progPct.textContent = '100%';
            if (progEta) progEta.textContent = '';
          }
          state.admin.dedupRunning = false;
          if (stopBtn) stopBtn.classList.add('hidden');
          if (btn) btn.disabled = false;
          if (dryBtn) dryBtn.disabled = false;
          state.admin.dedupReport = { ...(lastRes || {}), appliedTotal: totalApplied, preview: [] };
          state.admin.dedupStatus = (state.admin.dedupStopRequested
            ? `${tr('Зупинено. Об’єднано', 'Stopped. Merged', 'Zatrzymano. Scalono')}: ${totalApplied}`
            : `${tr('Готово! Об’єднано', 'Done! Merged', 'Gotowe! Scalono')}: ${totalApplied}`)
            + (totalErrors ? ` (${tr('помилок', 'errors', 'błędów')}: ${totalErrors})` : '');
          showToast(state.admin.dedupStatus);
          await loadAdminReports();
        } catch (err) {
          state.admin.dedupRunning = false;
          if (stopBtn) stopBtn.classList.add('hidden');
          if (btn) btn.disabled = false;
          if (dryBtn) dryBtn.disabled = false;
          showToast(tr('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      });

      const refreshAdminMemoriesOnly = async (nextPage) => {
        const a = state.admin;
        a.memPage = Math.max(1, nextPage);
        try {
          const res = await apiGetAdmin(`admin/memories?status=${encodeURIComponent(a.memStatus || 'all')}&page=${encodeURIComponent(a.memPage)}&limit=50`, a.key);
          a.memories = res?.items || [];
          a.memCounts = res?.counts || a.memCounts;
          a.memPage = Number(res?.page || a.memPage);
          a.memTotalPages = Number(res?.totalPages || 1);
          a.memTotal = Number(res?.total ?? a.memories.length);
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      };
      document.querySelectorAll('.admin-mem-st-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.memStatus = btn.dataset.memSt || 'all';
        refreshAdminMemoriesOnly(1);
      }));
      document.getElementById('admin-mem-prev-btn')?.addEventListener('click', () => {
        refreshAdminMemoriesOnly((state.admin.memPage || 1) - 1);
      });
      document.getElementById('admin-mem-next-btn')?.addEventListener('click', () => {
        refreshAdminMemoriesOnly((state.admin.memPage || 1) + 1);
      });

      const refreshAdminPersonEventsOnly = async (nextPage) => {
        const a = state.admin;
        a.peEvPage = Math.max(1, nextPage);
        try {
          const res = await apiGetAdmin(`admin/person-events?status=${encodeURIComponent(a.peEvStatus || 'pending')}&type=${encodeURIComponent(a.peEvType || 'all')}&tier=${encodeURIComponent(a.peEvTier || 'all')}&sort=${encodeURIComponent(a.peEvSort || 'default')}&page=${encodeURIComponent(a.peEvPage)}&limit=50`, a.key);
          a.personEvents = res?.items || [];
          a.personEventsCounts = res?.counts || a.personEventsCounts;
          a.peEvTypeCounts = res?.typeCounts || a.peEvTypeCounts;
          a.peEvTierCounts = res?.tierCounts || a.peEvTierCounts;
          a.peEvPage = Number(res?.page || a.peEvPage);
          a.peEvTotalPages = Number(res?.totalPages || 1);
          a.peEvTotal = Number(res?.total ?? a.personEvents.length);
          a.peEvSelected = {};
          const _pendM = Number(a.memCounts?.pending || 0);
          const _pendR = Number(a.counts?.new || 0);
          const _pendC = Number(a.msgCounts?.new || 0);
          const _pendRel = Number(a.relCounts?.pending || 0);
          const _pendPer = Number(a.personEditCounts?.pending || 0) + Number((a.personSourcesPending || []).length) + Number(a.personEventsCounts?.pending || 0);
          if (state.staffPending) state.staffPending.total = _pendM + _pendR + _pendC + _pendRel + _pendPer;
          renderAuthHeader();
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      };
      document.querySelectorAll('.admin-peev-st-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.peEvStatus = btn.dataset.peevSt || 'pending';
        refreshAdminPersonEventsOnly(1);
      }));
      document.querySelectorAll('.admin-peev-tp-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.peEvType = btn.dataset.peevTp || 'all';
        refreshAdminPersonEventsOnly(1);
      }));
      document.querySelectorAll('.admin-peev-tier-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.peEvTier = btn.dataset.peevTier || 'all';
        refreshAdminPersonEventsOnly(1);
      }));
      document.querySelectorAll('.admin-peev-sort-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.peEvSort = btn.dataset.peevSort || 'default';
        refreshAdminPersonEventsOnly(1);
      }));
      document.getElementById('admin-peev-approve-green')?.addEventListener('click', async () => {
        const cnt = state.admin.peEvTierCounts?.green || 0;
        const curTp = state.admin.peEvType || 'all';
        if (!cnt) return;
        if (!await kvConfirm(`Схвалити всі 🟢 надійні події (${cnt})? Вони одразу з’являться у Хронології відповідних осіб.`)) return;
        try {
          const res = await apiPost('admin/person-events/moderate', { action: 'approve', all_pending: true, tier: 'green', ...(curTp !== 'all' ? { event_type: curTp } : {}) }, adminHeaders());
          showToast(`Схвалено надійних подій: ${res?.affected || cnt}!`);
          await refreshAdminPersonEventsOnly(1);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      });
      document.getElementById('admin-peev-reject-dups')?.addEventListener('click', async () => {
        const cnt = state.admin.peEvTierCounts?.dup_metric || 0;
        const curTp = state.admin.peEvType || 'all';
        if (!cnt) return;
        if (!await kvConfirm(`Відхилити всі 🔴 дублікати (${cnt}), де в особи вже є офіційна метрика смерті?`)) return;
        try {
          const res = await apiPost('admin/person-events/moderate', { action: 'reject', all_pending: true, tier: 'dup_metric', ...(curTp !== 'all' ? { event_type: curTp } : {}) }, adminHeaders());
          showToast(`Відхилено дублікатів із метриками: ${res?.affected || cnt}`);
          await refreshAdminPersonEventsOnly(1);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      });
      const openAdminMetricSearchModal = (ev) => {
        if (!ev) return;
        document.getElementById('admin-metric-search-modal')?.remove();
        const isMarr = ev.event_type === 'marriage';
        const mc = ev.match_context || {};
        const pName = [ev.person_name, ev.person_surname].filter(Boolean).join(' ').trim() || `Особа #${ev.person_id}`;
        const pBirth = [ev.person_birth_date || (ev.person_birth_year ? String(ev.person_birth_year) : ''), ev.person_village, ev.person_house ? `буд. №${ev.person_house}` : ''].filter(Boolean).join(' · ');
        const amsIsFem = isFemalePersonClient(ev.person_gender, ev.person_name);
        const amsMarriedSurs = [];
        if (amsIsFem) {
          const addMs = (s) => {
            const t = String(s || '').trim();
            if (t.length >= 2 && !amsMarriedSurs.some(x => x.toLowerCase() === t.toLowerCase())) amsMarriedSurs.push(t);
          };
          if (Array.isArray(ev.married_surnames)) ev.married_surnames.forEach(addMs);
          if (ev.portal_marriages_text) {
            String(ev.portal_marriages_text).split(';').forEach(seg => { const hs = extractSpouseSurnameClient(seg); if (hs) addMs(hs); });
          }
          if (mc.gedSpouse) {
            String(mc.gedSpouse).split(/[,;]+/).forEach(seg => { const hs = extractSpouseSurnameClient(seg); if (hs) addMs(hs); });
          }
        }
        const amsAltSurs = String(ev.person_alt_surnames || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean);
        const defSurnamesList = [...amsMarriedSurs, ev.person_surname, ev.person_maiden_surname, ...amsAltSurs]
          .map(x => String(x || '').trim()).filter(Boolean)
          .filter((v, i, a) => a.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);
        const defSurnamesStr = defSurnamesList.join(', ');
        const amsMarriedOnly = amsMarriedSurs.filter(s => s.toLowerCase() !== String(ev.person_surname || '').trim().toLowerCase());
        const gedEvStr = [ev.event_date || (ev.event_year ? String(ev.event_year) : ''), ev.place, ev.house ? `буд. №${ev.house}` : ''].filter(Boolean).join(' · ');
        const defY = ev.event_year ? Number(ev.event_year) : (ev.inferred_marriage_year ? Number(ev.inferred_marriage_year) : 0);
        const defTol = defY ? '2' : 'all';
        const targetSpouseStr = isMarr ? String(ev.spouse_name || '').trim() : String(mc.gedSpouse || '').trim();
        const spPartsDef = isMarr && targetSpouseStr ? targetSpouseStr.split(/\s+/).filter(Boolean) : [];
        const defSpName = spPartsDef.length >= 1 ? spPartsDef[0] : '';
        const defSpSurname = spPartsDef.length >= 2 ? spPartsDef.slice(1).join(' ') : '';
        const mainRoleLbl = isMarr ? (amsIsFem ? 'Наречена' : 'Наречений') : '';
        const spRoleLbl = isMarr ? (amsIsFem ? 'Наречений (подружжя)' : 'Наречена (подружжя)') : '';
        const rawVills = isMarr ? state.vocab?.filters?.marriages : state.vocab?.filters?.deaths;
        const vills = Array.isArray(rawVills) ? rawVills.filter(Boolean) : [];
        const villageOpts = vills.length ? vills : ["Кам'янка Волоська", "Голе", "Старе Село", "Липник", "Боброїди", "Бишків", "Буди", "Пирятин", "Помлинів", "Криве", "Крушина", "Милява", "Мощана", "Березина", "Пільце"];

        const modal = document.createElement('div');
        modal.id = 'admin-metric-search-modal';
        modal.className = 'fixed inset-0 z-[110] flex items-center justify-center bg-ink/55 backdrop-blur-xs p-2.5 sm:p-4';
        modal.innerHTML = `
          <div class="bg-white rounded-2xl border border-borderwarm shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div class="px-4 py-3 bg-parchment border-b border-borderwarm flex items-center justify-between gap-2">
              <h3 class="font-serif text-base font-bold text-ink flex items-center gap-2"><i data-lucide="search" class="w-4 h-4 text-burgundy"></i>${isMarr ? 'Пошук метрики шлюбу в архіві' : 'Пошук метрики смерті в архіві'}</h3>
              <button type="button" aria-label="Закрити" id="ams-close" class="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-ivory"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
            <div class="px-4 py-2.5 bg-[#FDF8F8] border-b border-burgundy/15 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11.5px]">
              <div class="rounded-lg bg-white border border-burgundy/15 px-3 py-2">
                <div class="text-[11px] font-bold uppercase tracking-wide text-burgundy">Кого шукаємо (портал)</div>
                <div class="text-ink"><strong>${esc(pName)}</strong> <span class="text-muted font-mono">#${esc(ev.person_id)}</span>${pBirth ? ` · нар. ${esc(pBirth)}` : ''}${renderHouse1850Hint(ev.person_village, ev.person_house, ev.person_birth_year)}</div>
                ${ev.portal_parents ? `<div class="text-[11px] text-muted">Батьки: ${esc(ev.portal_parents)}</div>` : ''}
              </div>
              <div class="rounded-lg bg-white border border-burgundy/15 px-3 py-2">
                <div class="text-[11px] font-bold uppercase tracking-wide text-burgundy">Що вказано у GEDCOM</div>
                <div class="text-ink"><strong>${isMarr ? 'Шлюб' : 'Смерть'}:</strong> ${esc(gedEvStr || '—')}</div>
                <div class="text-[11px] text-muted">${ev.age_at_event !== null && ev.age_at_event !== undefined ? `Вік на момент події: ${esc(ev.age_at_event)} р.` : ''}${targetSpouseStr ? `${ev.age_at_event !== null && ev.age_at_event !== undefined ? ' · ' : ''}Подружжя: <strong>${esc(targetSpouseStr)}</strong>` : ''}</div>
              </div>
            </div>
            <div class="px-4 py-2.5 bg-parchment/60 border-b border-borderwarm space-y-2 text-xs">
              <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
                <label class="block sm:col-span-2"><span class="text-[11px] font-bold uppercase text-muted">${mainRoleLbl ? `${mainRoleLbl}: прізвище` : 'Прізвище (можна через кому)'}${amsMarriedOnly.length ? ` <span class="text-burgundy normal-case font-semibold">· + за чоловіком: ${esc(amsMarriedOnly.join(', '))}</span>` : ''}</span><input id="ams-surname" type="text" value="${esc(defSurnamesStr)}" class="mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2.5 py-1.5 text-xs" /></label>
                <label class="block sm:col-span-1"><span class="text-[11px] font-bold uppercase text-muted">${mainRoleLbl ? `${mainRoleLbl}: ім’я` : 'Ім’я (через кому)'}</span><input id="ams-name" type="text" value="${esc(ev.person_name || '')}" placeholder="Будь-яке" class="mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2.5 py-1.5 text-xs" /></label>
                <label class="block"><span class="text-[11px] font-bold uppercase text-muted">Рік</span><input id="ams-year" type="number" value="${defY || ''}" placeholder="Будь-який" class="mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2.5 py-1.5 text-xs" /></label>
                <label class="block"><span class="text-[11px] font-bold uppercase text-muted">Точність</span>
                  <select id="ams-tol" class="mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-2 py-1.5 text-xs">
                    <option value="0" ${defTol === '0' ? 'selected' : ''}>Точно (±0)</option>
                    <option value="1" ${defTol === '1' ? 'selected' : ''}>±1 р.</option>
                    <option value="2" ${defTol === '2' ? 'selected' : ''}>±2 р.</option>
                    <option value="5" ${defTol === '5' ? 'selected' : ''}>±5 р.</option>
                    <option value="10" ${defTol === '10' ? 'selected' : ''}>±10 р.</option>
                    <option value="all" ${defTol === 'all' ? 'selected' : ''}>Усі роки</option>
                  </select>
                </label>
                <div class="grid grid-cols-3 gap-1.5">
                  <label class="block col-span-2"><span class="text-[11px] font-bold uppercase text-muted">Село</span>
                    <select id="ams-village" class="mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-1.5 py-1.5 text-xs">
                      <option value="">Усі села</option>
                      ${villageOpts.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="block col-span-1"><span class="text-[11px] font-bold uppercase text-muted">Буд.</span><input id="ams-house" type="text" value="" placeholder="№" class="mt-0.5 w-full rounded-lg border border-borderwarm bg-white px-1.5 py-1.5 text-xs" /></label>
                </div>
              </div>
              ${isMarr ? `
              <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end pt-1 border-t border-borderwarm/60">
                <label class="block sm:col-span-2"><span class="text-[11px] font-bold uppercase text-burgundy">${spRoleLbl}: прізвище</span><input id="ams-sp-surname" type="text" value="${esc(defSpSurname)}" placeholder="Будь-яке (через кому)" class="mt-0.5 w-full rounded-lg border border-burgundy/30 bg-white px-2.5 py-1.5 text-xs" /></label>
                <label class="block sm:col-span-2"><span class="text-[11px] font-bold uppercase text-burgundy">${spRoleLbl}: ім’я</span><input id="ams-sp-name" type="text" value="${esc(defSpName)}" placeholder="Будь-яке (через кому)" class="mt-0.5 w-full rounded-lg border border-burgundy/30 bg-white px-2.5 py-1.5 text-xs" /></label>
                <div class="col-span-2 flex items-center justify-end gap-1.5 pb-0.5">
                  <button type="button" id="ams-clear-spouse" class="px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-muted hover:text-burgundy hover:border-burgundy font-semibold text-[11px] transition-colors" title="Очистити фільтр подружжя, щоб побачити всі шлюби цієї особи">✕ Без фільтра подружжя</button>
                </div>
              </div>` : ''}
              <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div class="flex flex-wrap items-center gap-3">
                  <label class="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11.5px] font-medium text-ink">
                    <input id="ams-exact-year" type="checkbox" class="accent-burgundy rounded" ${defY ? '' : 'disabled'} />
                    <span>Точний рік${defY ? ` (${defY})` : ''}</span>
                  </label>
                  ${(() => {
                    const targetV = String(ev.place || ev.person_village || '').trim();
                    const targetH = String(ev.house || ev.person_house || '').trim();
                    if (!targetV && !targetH) return '';
                    const lbl = [targetV, targetH ? `№${targetH}` : ''].filter(Boolean).join(', ');
                    const eq1850 = estimateHouse1850Equivalent(targetV, targetH, ev.person_birth_year || defY);
                    const eqBtn = eq1850 ? `
                      <button type="button" id="ams-eq-house-btn" data-eq-v="${esc(eq1850.targetVillage)}" data-eq-h="${esc(eq1850.estHouse)}" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-ochre/40 bg-ochreLight/70 text-ochre hover:bg-ochre hover:text-white text-[11px] font-semibold transition-colors" title="Підставити орієнтовний будинок за реформою ~1850 р. у фільтр пошуку">
                        <span>${eq1850.direction === 'to_post1850' ? 'після 1850 р.' : 'до 1850 р.'} орієнтовно: ${esc(eq1850.targetVillage)}, №${esc(eq1850.exact || eq1850.low === eq1850.high ? eq1850.estHouse : eq1850.low + '–' + eq1850.high)}</span>
                      </button>
                    ` : '';
                    return `
                      <label class="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11.5px] font-medium text-ink">
                        <input id="ams-exact-house" type="checkbox" class="accent-burgundy rounded" data-v="${esc(targetV)}" data-h="${esc(targetH)}" />
                        <span>Точний будинок (${esc(lbl)})</span>
                      </label>
                      ${eqBtn}
                    `;
                  })()}
                </div>
                <div class="flex items-center gap-1.5">
                  <button type="button" id="ams-widen" class="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-burgundy/40 bg-white text-burgundy hover:bg-burgundy hover:text-white font-semibold text-xs transition-colors" title="Додати подібні прізвища й імена через кому та розширити діапазон років"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>Ширше</button>
                  <button type="button" id="ams-reset" class="px-2.5 py-1 rounded-lg border border-borderwarm bg-white text-muted hover:text-ink font-semibold text-xs">Скинути</button>
                </div>
              </div>
              <div id="ams-house-1850-live" class="hidden flex flex-wrap items-center gap-2 text-[11px] text-muted pt-0.5"></div>
            </div>
            <div class="p-4 overflow-y-auto flex-1 space-y-2 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span id="ams-count">Шукаю в архіві…</span>
                <span>Підказка: <strong>«Ширше»</strong> підставить подібні прізвища й імена через кому та розширить роки</span>
              </div>
              <div id="ams-results" class="space-y-2"></div>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        lucide.createIcons();

        const closeModal = () => modal.remove();
        modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
        document.getElementById('ams-close')?.addEventListener('click', closeModal);

        let searchTimer = null;
        let lastItems = [];
        let lastExpanded = { surnames: [], names: [] };
        let widenStage = 0;
        const doSearch = async () => {
          const yrVal = parseInt(String(document.getElementById('ams-year')?.value || '').trim(), 10) || 0;
          const tolVal = String(document.getElementById('ams-tol')?.value || '2');
          let yFrom = '';
          let yTo = '';
          if (yrVal > 1500 && tolVal !== 'all') {
            const tol = parseInt(tolVal, 10) || 0;
            yFrom = String(yrVal - tol);
            yTo = String(yrVal + tol);
          }
          const qs = new URLSearchParams({
            type: isMarr ? 'marriage' : 'death',
            surname: (document.getElementById('ams-surname')?.value || '').trim(),
            name: (document.getElementById('ams-name')?.value || '').trim(),
            ...(isMarr ? {
              spouse_surname: (document.getElementById('ams-sp-surname')?.value || '').trim(),
              spouse_name: (document.getElementById('ams-sp-name')?.value || '').trim()
            } : {}),
            year_from: yFrom,
            year_to: yTo,
            village: (document.getElementById('ams-village')?.value || '').trim(),
            house: (document.getElementById('ams-house')?.value || '').trim(),
            person_id: String(ev.person_id || ''),
            ...(ev.person_birth_year ? { birth_year: String(ev.person_birth_year) } : {})
          });
          const cntEl = document.getElementById('ams-count');
          const resEl = document.getElementById('ams-results');
          if (cntEl) cntEl.textContent = 'Шукаю в архіві…';
          try {
            const data = await apiGetAdmin(`admin/person-events/search-metrics?${qs.toString()}`, state.admin.key);
            lastItems = data?.items || [];
            if (data?.expanded) lastExpanded = data.expanded;
            if (cntEl) cntEl.textContent = `Знайдено записів в архіві: ${lastItems.length}`;
            if (!lastItems.length) {
              if (resEl) resEl.innerHTML = `<div class="py-8 text-center text-muted">За цими фільтрами нічого не знайдено. Спробуйте натиснути <strong>«Ширше»</strong> або змінити роки / прізвище.</div>`;
              return;
            }
            if (resEl) {
              resEl.innerHTML = lastItems.map((r, idx) => `
                <div class="rounded-xl border ${r.already_linked ? 'border-emerald-200 bg-parchment/50 opacity-70' : 'border-borderwarm hover:border-burgundy/60 bg-white'} p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div class="space-y-0.5 min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink">
                      <span>${esc(r.title)}</span>
                      <span class="text-burgundy">· ${esc(r.date || r.year || '—')}</span>
                      ${r.age ? `<span class="px-1.5 py-0.5 rounded bg-parchment text-[10.5px] font-semibold text-ink">${esc(r.age)}</span>` : ''}
                      ${r.has_scan ? `<span class="px-1.5 py-0.5 rounded bg-ivory text-burgundy text-[11px] font-bold">📄 Є скан</span>` : ''}
                      ${r.already_linked
                        ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">✓ Вже в цій картці</span>`
                        : (r.hint_person_id
                          ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">Особа #${esc(r.hint_person_id)}</span>`
                          : `<span class="px-1.5 py-0.5 rounded bg-parchment text-muted text-[11px] font-semibold">Без картки особи</span>`)}
                    </div>
                    <div class="text-[11px] text-muted">${esc([r.village, r.house ? `буд. №${r.house}` : '', r.note].filter(Boolean).join(' · '))}</div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                    <a href="${esc(r.hash)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-muted hover:text-burgundy hover:border-burgundy font-semibold">Картка ↗</a>
                    ${r.already_linked ? '' : `<button type="button" data-pick-idx="${idx}" class="ams-pick-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-burgundy text-white font-semibold hover:bg-burgundyHover"><i data-lucide="check" class="w-3.5 h-3.5"></i>Обрати цю метрику</button>`}
                  </div>
                </div>
              `).join('');
              lucide.createIcons();
              resEl.querySelectorAll('.ams-pick-btn').forEach(pBtn => pBtn.addEventListener('click', () => {
                const picked = lastItems[Number(pBtn.dataset.pickIdx)];
                if (!picked) return;
                if (!state.admin.manualMetricHints) state.admin.manualMetricHints = {};
                state.admin.manualMetricHints[ev.id] = picked;
                closeModal();
                document.getElementById('app-root').innerHTML = renderAdminPage();
                bindAdminEvents();
                lucide.createIcons();
                showToast('Метрику обрано! Тепер оберіть «Варіант 1» або «Варіант 2» на картці.');
              }));
            }
          } catch (err) {
            if (cntEl) cntEl.textContent = 'Помилка пошуку: ' + err.message;
          }
        };

        const scheduleSearch = () => {
          clearTimeout(searchTimer);
          searchTimer = setTimeout(doSearch, 250);
        };
        ['ams-surname', 'ams-name', 'ams-sp-surname', 'ams-sp-name', 'ams-year', 'ams-house'].forEach(id => {
          document.getElementById(id)?.addEventListener('input', scheduleSearch);
        });
        document.getElementById('ams-clear-spouse')?.addEventListener('click', () => {
          const spS = document.getElementById('ams-sp-surname'); if (spS) spS.value = '';
          const spN = document.getElementById('ams-sp-name'); if (spN) spN.value = '';
          doSearch();
        });
        document.getElementById('ams-village')?.addEventListener('change', doSearch);
        document.getElementById('ams-tol')?.addEventListener('change', () => {
          const ey = document.getElementById('ams-exact-year');
          const tol = document.getElementById('ams-tol')?.value;
          if (ey) ey.checked = (tol === '0');
          doSearch();
        });
        document.getElementById('ams-exact-year')?.addEventListener('change', (e) => {
          const tolEl = document.getElementById('ams-tol');
          if (tolEl) tolEl.value = e.target.checked ? '0' : '2';
          doSearch();
        });
        document.getElementById('ams-exact-house')?.addEventListener('change', (e) => {
          const vEl = document.getElementById('ams-village');
          const hEl = document.getElementById('ams-house');
          if (e.target.checked) {
            const tv = e.target.dataset.v || '';
            const th = e.target.dataset.h || '';
            if (vEl && tv) {
              const opt = Array.from(vEl.options).find(o => o.value.toLowerCase() === tv.toLowerCase());
              if (opt) vEl.value = opt.value;
              else {
                const newOpt = document.createElement('option');
                newOpt.value = tv; newOpt.textContent = tv;
                vEl.appendChild(newOpt);
                vEl.value = tv;
              }
            }
            if (hEl && th) hEl.value = th;
          } else {
            if (vEl) vEl.value = '';
            if (hEl) hEl.value = '';
          }
          doSearch();
        });
        document.getElementById('ams-widen')?.addEventListener('click', () => {
          widenStage++;
          const sEl = document.getElementById('ams-surname');
          const nEl = document.getElementById('ams-name');
          const tolEl = document.getElementById('ams-tol');
          const eyEl = document.getElementById('ams-exact-year');
          const ehEl = document.getElementById('ams-exact-house');
          const vEl = document.getElementById('ams-village');
          const hEl = document.getElementById('ams-house');
          if (eyEl) eyEl.checked = false;
          if (tolEl) {
            const cur = tolEl.value;
            if (cur === '0' || cur === '1') tolEl.value = '2';
            else if (cur === '2') tolEl.value = '5';
            else if (cur === '5') tolEl.value = '10';
            else tolEl.value = 'all';
          }
          if (sEl && lastExpanded.surnames && lastExpanded.surnames.length > 1) {
            const curParts = sEl.value.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
            const merged = [...new Set([...curParts, ...lastExpanded.surnames])];
            sEl.value = merged.join(', ');
          }
          if (nEl && lastExpanded.names && lastExpanded.names.length > 1) {
            const curParts = nEl.value.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
            const merged = [...new Set([...curParts, ...lastExpanded.names])];
            nEl.value = merged.join(', ');
          } else if (widenStage >= 2 && nEl) {
            nEl.value = '';
          }
          const spSEl = document.getElementById('ams-sp-surname');
          const spNEl = document.getElementById('ams-sp-name');
          if (widenStage === 1) {
            if (spSEl && lastExpanded.spouse_surnames && lastExpanded.spouse_surnames.length > 1) {
              const curParts = spSEl.value.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
              spSEl.value = [...new Set([...curParts, ...lastExpanded.spouse_surnames])].join(', ');
            }
            if (spNEl && lastExpanded.spouse_names && lastExpanded.spouse_names.length > 1) {
              const curParts = spNEl.value.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
              spNEl.value = [...new Set([...curParts, ...lastExpanded.spouse_names])].join(', ');
            }
          } else if (widenStage === 2) {
            if (spSEl) spSEl.value = '';
          } else if (widenStage >= 3) {
            if (spSEl) spSEl.value = '';
            if (spNEl) spNEl.value = '';
          }
          if (widenStage >= 2) {
            if (ehEl) ehEl.checked = false;
            if (vEl) vEl.value = '';
            if (hEl) hEl.value = '';
          }
          doSearch();
        });
        document.getElementById('ams-reset')?.addEventListener('click', () => {
          widenStage = 0;
          const sEl = document.getElementById('ams-surname'); if (sEl) sEl.value = defSurnamesStr;
          const nEl = document.getElementById('ams-name'); if (nEl) nEl.value = ev.person_name || '';
          const spSEl = document.getElementById('ams-sp-surname'); if (spSEl) spSEl.value = defSpSurname;
          const spNEl = document.getElementById('ams-sp-name'); if (spNEl) spNEl.value = defSpName;
          const yEl = document.getElementById('ams-year'); if (yEl) yEl.value = defY || '';
          const tolEl = document.getElementById('ams-tol'); if (tolEl) tolEl.value = defTol;
          const eyEl = document.getElementById('ams-exact-year'); if (eyEl) eyEl.checked = false;
          const ehEl = document.getElementById('ams-exact-house'); if (ehEl) ehEl.checked = false;
          const vEl = document.getElementById('ams-village'); if (vEl) vEl.value = '';
          const hEl = document.getElementById('ams-house'); if (hEl) hEl.value = '';
          doSearch();
        });
        const applyAmsVillageHouse = (vStr, hStr) => {
          const vEl = document.getElementById('ams-village');
          const hEl = document.getElementById('ams-house');
          const ehEl = document.getElementById('ams-exact-house');
          if (ehEl) ehEl.checked = false;
          if (vEl && vStr) {
            const opt = Array.from(vEl.options).find(o => o.value.toLowerCase() === vStr.toLowerCase());
            if (opt) vEl.value = opt.value;
            else {
              const newOpt = document.createElement('option');
              newOpt.value = vStr; newOpt.textContent = vStr;
              vEl.appendChild(newOpt);
              vEl.value = vStr;
            }
          }
          if (hEl) hEl.value = String(hStr || '');
          updateAmsHouse1850Live();
          doSearch();
        };
        const updateAmsHouse1850Live = () => {
          const box = document.getElementById('ams-house-1850-live');
          if (!box) return;
          const vCur = String(document.getElementById('ams-village')?.value || '').trim();
          const hCur = String(document.getElementById('ams-house')?.value || '').trim();
          const yCur = parseInt(String(document.getElementById('ams-year')?.value || '').trim(), 10) || 0;
          const eq = (vCur && hCur) ? estimateHouse1850Equivalent(vCur, hCur, 0) : null;
          if (!eq) { box.classList.add('hidden'); box.innerHTML = ''; return; }
          const rangeStr = (eq.exact || eq.low === eq.high) ? `№${eq.estHouse}` : `№${eq.low}–${eq.high}`;
          const dirLbl = eq.direction === 'to_post1850' ? 'Після 1850 р. орієнтовно' : 'До 1850 р. орієнтовно';
          box.classList.remove('hidden');
          box.innerHTML = `<span>Спадковість номерів (~1850): <strong>${dirLbl} ${esc(eq.targetVillage)}, буд. ${esc(rangeStr)}</strong></span><button type="button" id="ams-apply-live-eq" class="px-2 py-0.5 rounded-md border border-burgundy/40 bg-white text-burgundy hover:bg-burgundy hover:text-white font-semibold text-[10.5px] transition-colors">Шукати там →</button>`;
          document.getElementById('ams-apply-live-eq')?.addEventListener('click', () => applyAmsVillageHouse(eq.targetVillage, eq.estHouse));
        };
        document.getElementById('ams-eq-house-btn')?.addEventListener('click', (e) => {
          const b = e.currentTarget;
          applyAmsVillageHouse(b.dataset.eqV || '', b.dataset.eqH || '');
        });
        document.getElementById('ams-village')?.addEventListener('change', updateAmsHouse1850Live);
        document.getElementById('ams-house')?.addEventListener('input', updateAmsHouse1850Live);

        doSearch();
      };

      document.querySelectorAll('.admin-peev-search-metric-btn').forEach(btn => btn.addEventListener('click', () => {
        const evId = Number(btn.dataset.searchEv || 0);
        const ev = (state.admin.personEvents || []).find(x => Number(x.id) === evId);
        if (ev) openAdminMetricSearchModal(ev);
      }));

      const triggerCardDeepAi = async (evId, pid, dupPid, extraB64 = '', extraMime = '') => {
        if (!state.admin.deepAiLoading) state.admin.deepAiLoading = {};
        if (!state.admin.deepAiResults) state.admin.deepAiResults = {};
        state.admin.deepAiLoading[evId] = true;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        try {
          const res = await apiPost('admin/person-events/deep-ai-check', {
            event_id: evId,
            person_id: pid,
            dup_person_id: dupPid || 0,
            ...(extraB64 ? { extra_image_base64: extraB64, extra_image_mime: extraMime } : {})
          }, adminHeaders());
          state.admin.deepAiResults[evId] = res;
        } catch (err) {
          showToast('Помилка ШІ-перевірки: ' + err.message);
        } finally {
          state.admin.deepAiLoading[evId] = false;
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        }
      };
      document.querySelectorAll('.admin-peev-deep-ai-btn').forEach(btn => btn.addEventListener('click', () => {
        const evId = Number(btn.dataset.deepEv || 0);
        const pid = Number(btn.dataset.deepPid || 0);
        const dupPid = Number(btn.dataset.deepDup || 0);
        if (evId && pid) triggerCardDeepAi(evId, pid, dupPid);
      }));
      document.querySelectorAll('.deep-ai-copy-btn').forEach(cb => cb.addEventListener('click', () => {
        navigator.clipboard?.writeText(cb.dataset.copyFinding || '');
        showToast('Знахідку скопійовано!');
      }));
      document.querySelectorAll('.deep-ai-upload-inp').forEach(inp => inp.addEventListener('change', () => {
        const ctx = String(inp.dataset.deepCtx || '');
        if (!ctx.startsWith('ev:')) return;
        const evId = Number(ctx.slice(3));
        const ev = (state.admin.personEvents || []).find(x => Number(x.id) === evId);
        const f = inp.files && inp.files[0];
        if (!ev || !f) return;
        const activeHint = (state.admin.manualMetricHints && state.admin.manualMetricHints[ev.id]) || ev.metric_hint || null;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          triggerCardDeepAi(ev.id, ev.person_id, activeHint?.hint_person_id || 0, b64, f.type || 'image/jpeg');
        };
        reader.readAsDataURL(f);
      }));

      document.querySelectorAll('.admin-peev-link-metric-btn').forEach(btn => btn.addEventListener('click', async () => {
        const eventId = Number(btn.dataset.lmEv);
        const personId = Number(btn.dataset.lmPid);
        const entryType = btn.dataset.lmType;
        const entryId = btn.dataset.lmEid;
        const entryRole = btn.dataset.lmRole || 'subject';
        const willMerge = btn.dataset.lmMerge === '1';
        const evObj = (state.admin.personEvents || []).find(x => Number(x.id) === eventId);
        const hintObj = (state.admin.manualMetricHints && state.admin.manualMetricHints[eventId]) || evObj?.metric_hint || null;
        const typeUk = entryType === 'marriage' ? 'архівний шлюб' : (entryType === 'death' ? 'архівну смерть' : (entryType === 'birth' ? 'архівне народження' : 'архівну метрику'));
        const metricDesc = hintObj?.label ? `${typeUk} «${hintObj.label}»` : `${typeUk} #${entryId}`;
        const pFull = evObj ? [evObj.person_name, evObj.person_surname].filter(Boolean).join(' ').trim() : '';
        const pMeta = evObj ? [
          evObj.person_birth_date || (evObj.person_birth_year ? String(evObj.person_birth_year) : '') ? `нар. ${evObj.person_birth_date || evObj.person_birth_year}` : '',
          evObj.person_village || '',
          evObj.person_house ? `буд. №${evObj.person_house}` : ''
        ].filter(Boolean).join(', ') : '';
        const personDesc = pFull ? `${pFull}${pMeta ? ` (${pMeta})` : ''}` : `Особи #${personId}`;
        const msg = willMerge
          ? `Приєднати ${metricDesc} до картки ${personDesc}, об’єднати картку-дубль і закрити цю GEDCOM-подію?`
          : `Приєднати ${metricDesc} до картки ${personDesc} і закрити цю GEDCOM-подію?`;
        if (!await kvConfirm(msg)) return;
        btn.disabled = true;
        try {
          const res = await apiPost('admin/person-events/link-metric', { event_id: eventId, person_id: personId, entry_type: entryType, entry_id: entryId, entry_role: entryRole }, adminHeaders());
          showToast(res?.mergedFromPersonId ? `${metricDesc} приєднано до ${pFull || `Особи #${personId}`} і дубль об’єднано!` : `${metricDesc} приєднано до ${pFull || `Особи #${personId}`}!`);
          await refreshAdminPersonEventsOnly(state.admin.peEvPage || 1);
        } catch (err) {
          btn.disabled = false;
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      }));
      // v25.75.0: Toggle «Інші варіанти», «Редагувати», «✂️ Відділити подію», та «План дій»
      document.querySelectorAll('.admin-queue-extra-marr-btn').forEach(btn => btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const res = await apiPost('admin/person-events/queue-extra-marriage', {
            source_event_id: Number(btn.dataset.qemEv),
            spouse_name: btn.dataset.qemSp || '',
            event_year: btn.dataset.qemYr ? Number(btn.dataset.qemYr) : null
          }, adminHeaders());
          showToast(res.alreadyExists ? 'Цей шлюб уже є в черзі модерації' : 'Додатковий шлюб додано в чергу модерації!');
          await refreshAdminPersonEventsOnly(state.admin.peEvPage || 1);
        } catch (err) {
          btn.disabled = false;
          showToast('Помилка: ' + err.message);
        }
      }));
      document.querySelectorAll('.admin-peev-more-toggle').forEach(btn => btn.addEventListener('click', () => {
        const id = Number(btn.dataset.moreEv);
        if (!state.admin.peEvMoreOpen) state.admin.peEvMoreOpen = {};
        state.admin.peEvMoreOpen[id] = !state.admin.peEvMoreOpen[id];
        rerenderAdminSp();
      }));
      document.querySelectorAll('.admin-peev-edit-toggle').forEach(btn => btn.addEventListener('click', () => {
        const id = Number(btn.dataset.editEv);
        if (!state.admin.peEvEditOpen) state.admin.peEvEditOpen = {};
        state.admin.peEvEditOpen[id] = !state.admin.peEvEditOpen[id];
        rerenderAdminSp();
      }));
      const openDetachSourceModal = (pid, entryType, entryId, label, siblingsList, onDone) => {
        document.getElementById('kv-detach-modal')?.remove();
        const sibs = Array.isArray(siblingsList) ? siblingsList : [];
        const modal = document.createElement('div');
        modal.id = 'kv-detach-modal';
        modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4';
        modal.innerHTML = `
          <div class="bg-white rounded-2xl border border-borderwarm shadow-xl max-w-lg w-full overflow-hidden text-xs">
            <div class="px-5 py-3.5 bg-parchment border-b border-borderwarm flex items-center justify-between">
              <div>
                <h3 class="font-serif font-bold text-base text-ink">✂️ Відділити подію від особи #${esc(pid)}</h3>
                <p class="text-[11.5px] text-muted mt-0.5">${esc(label || `${entryType} #${entryId}`)}</p>
              </div>
              <button type="button" id="kv-det-close" class="w-8 h-8 rounded-lg hover:bg-ivory text-muted hover:text-ink">✕</button>
            </div>
            <div class="p-5 space-y-3">
              <label class="block rounded-xl border-2 border-burgundy bg-burgundyLight/30 p-3.5 cursor-pointer" id="kv-det-opt1">
                <div class="flex items-start gap-2.5">
                  <input type="radio" name="kvDetMode" value="new_person" checked class="mt-0.5 accent-burgundy" />
                  <div class="flex-1">
                    <div class="font-bold text-ink text-[13px]">1. Виділити в нову окрему особу <span class="text-[11px] font-medium text-burgundy">(рекомендовано)</span></div>
                    <p class="text-muted mt-1">Створить нову картку особи на основі цього запису, перенесе подію туди і заблокує повторне автозлиття з #${esc(pid)}.</p>
                  </div>
                </div>
              </label>
              <label class="block rounded-xl border border-borderwarm bg-white hover:bg-parchment/50 p-3.5 cursor-pointer" id="kv-det-opt2">
                <div class="flex items-start gap-2.5">
                  <input type="radio" name="kvDetMode" value="move_existing" class="mt-0.5 accent-burgundy" />
                  <div class="flex-1 space-y-2">
                    <div class="font-bold text-ink text-[13px]">2. Перенести на іншу існуючу особу</div>
                    <div id="kv-det-move-box" class="hidden space-y-2 pt-1">
                      ${sibs.length ? `<div class="space-y-1">${sibs.map((s, i) => `
                        <label class="flex items-center gap-2 p-2 rounded-lg border border-borderwarm bg-parchment/60 cursor-pointer">
                          <input type="radio" name="kvDetSib" value="${esc(s.id)}" ${i === 0 ? 'checked' : ''} class="accent-burgundy" />
                          <span>${esc(s.label)} <span class="text-muted">#${esc(s.id)}</span></span>
                        </label>
                      `).join('')}</div>` : ''}
                      <div>
                        <label class="block text-[11px] text-muted mb-1">${sibs.length ? 'Або введіть ID іншої особи вручну:' : 'Введіть ID цільової особи:'}</label>
                        <input type="number" id="kv-det-custom-pid" placeholder="Наприклад: 15521" class="w-full rounded-lg border border-borderwarm px-2.5 py-1.5 text-xs focus:border-burgundy focus:outline-none" />
                      </div>
                    </div>
                  </div>
                </div>
              </label>
              ${entryType === 'grave' ? `
                <div class="pt-1 border-t border-borderwarm">
                  <button type="button" id="kv-det-unlink-grave" class="text-[11.5px] text-muted hover:text-burgundy underline underline-offset-2">Лише прибрати зв’язок пам’ятника без створення нової картки особи</button>
                </div>
              ` : ''}
            </div>
            <div class="px-5 py-3 bg-parchment border-t border-borderwarm flex items-center justify-end gap-2">
              <button type="button" id="kv-det-cancel" class="px-3.5 py-2 rounded-lg border border-borderwarm bg-white hover:bg-ivory font-semibold text-ink">Скасувати</button>
              <button type="button" id="kv-det-confirm" class="px-4 py-2 rounded-lg bg-burgundy text-white font-semibold hover:opacity-90">Виконати розділення</button>
            </div>
          </div>
        `;
        document.body.appendChild(modal);
        const closeM = () => modal.remove();
        modal.querySelector('#kv-det-close')?.addEventListener('click', closeM);
        modal.querySelector('#kv-det-cancel')?.addEventListener('click', closeM);
        modal.querySelectorAll('input[name="kvDetMode"]').forEach(r => r.addEventListener('change', () => {
          const isMove = r.value === 'move_existing' && r.checked;
          modal.querySelector('#kv-det-move-box')?.classList.toggle('hidden', !isMove);
        }));
        const runDetach = async (mode, targetPid) => {
          const btnC = modal.querySelector('#kv-det-confirm');
          if (btnC) btnC.disabled = true;
          try {
            const res = await apiPost(`persons/${pid}/detach-source`, { entry_type: entryType, entry_id: entryId, mode, target_person_id: targetPid || undefined }, adminHeaders());
            closeM();
            if (mode === 'new_person') showToast(`Подію виділено у нову особу #${res.newPersonId} (${res.newPersonName || ''})`);
            else if (mode === 'move_existing') showToast(`Подію перенесено на особу #${res.movedToId}`);
            else showToast('Зв’язок пам’ятника прибрано');
            if (typeof onDone === 'function') await onDone(res);
          } catch (err) {
            if (btnC) btnC.disabled = false;
            showToast('Помилка: ' + err.message);
          }
        };
        modal.querySelector('#kv-det-confirm')?.addEventListener('click', () => {
          const mode = modal.querySelector('input[name="kvDetMode"]:checked')?.value || 'new_person';
          if (mode === 'move_existing') {
            const customId = parseInt(String(modal.querySelector('#kv-det-custom-pid')?.value || ''), 10) || 0;
            const sibId = parseInt(String(modal.querySelector('input[name="kvDetSib"]:checked')?.value || ''), 10) || 0;
            const tgt = customId || sibId;
            if (!tgt) { showToast('Оберіть родича або введіть ID цільової особи'); return; }
            runDetach('move_existing', tgt);
          } else {
            runDetach('new_person', 0);
          }
        });
        modal.querySelector('#kv-det-unlink-grave')?.addEventListener('click', () => runDetach('unlink_only', 0));
      };
      document.querySelectorAll('.admin-detach-src-btn').forEach(btn => btn.addEventListener('click', () => {
        const pid = Number(btn.dataset.detachPid);
        const evId = Number(btn.dataset.detachEv);
        const evObj = (state.admin.personEvents || []).find(x => Number(x.id) === evId);
        openDetachSourceModal(pid, btn.dataset.detachType, btn.dataset.detachEid, btn.dataset.detachLbl, evObj?.portal_siblings_items || [], async () => {
          await refreshAdminPersonEventsOnly(state.admin.peEvPage || 1);
        });
      }));
      const execPlanStep = async (evObj, step) => {
        if (!state.admin.peEvDoneSteps) state.admin.peEvDoneSteps = {};
        if (state.admin.peEvDoneSteps[step.id]) return;
        if (step.type === 'detach_to_new') {
          const res = await apiPost(`persons/${step.person_id}/detach-source`, { entry_type: step.entry_type, entry_id: step.entry_id, mode: 'new_person' }, adminHeaders());
          state.admin.peEvDoneSteps[step.id] = true;
          showToast(`Відділено у нову особу #${res.newPersonId}!`);
        } else if (step.type === 'move_event_to_new_person') {
          const res = await apiPost('admin/person-events/move-to-new-person', { event_id: step.event_id || evObj.id }, adminHeaders());
          state.admin.peEvDoneSteps[step.id] = true;
          showToast(`Створено особу #${res.newPersonId} (${res.newPersonName || ''}) і перенесено подію!`);
        } else if (step.type === 'approve_event') {
          await apiPost('admin/person-events/moderate', { id: step.event_id || evObj.id, action: 'approve' }, adminHeaders());
          state.admin.peEvDoneSteps[step.id] = true;
          showToast('Подію схвалено!');
        } else if (step.type === 'fix_record_fields') {
          await apiPost('admin/records/fix-fields', {
            table_name: step.table_name,
            record_id: step.record_id,
            updates: step.updates || {},
            reason: step.reason || '',
            source_event_id: step.source_event_id || evObj?.id || null
          }, adminHeaders());
          state.admin.peEvDoneSteps[step.id] = true;
          showToast(`Індексацію #${step.record_id} виправлено і збережено для Google Sheets!`);
        } else if (step.type === 'link_metric') {
          const res = await apiPost('admin/person-events/link-metric', {
            event_id: step.event_id || evObj.id,
            person_id: step.person_id || evObj.person_id,
            entry_type: step.entry_type,
            entry_id: step.entry_id,
            entry_role: step.entry_role || 'subject'
          }, adminHeaders());
          state.admin.peEvDoneSteps[step.id] = true;
          showToast(res?.mergedFromPersonId ? `Метрику приєднано і злито Особу #${res.mergedFromPersonId} → #${res.intoPersonId}!` : `Метрику #${step.entry_id} приєднано!`);
        } else if (step.type === 'reject_event') {
          await apiPost('admin/person-events/moderate', { id: step.event_id || evObj.id, action: 'reject' }, adminHeaders());
          state.admin.peEvDoneSteps[step.id] = true;
          showToast('Заявку відхилено');
        }
      };
      document.getElementById('admin-export-corrections-btn')?.addEventListener('click', async () => {
        try {
          const hdrs = adminHeaders();
          const resp = await fetch('/api/admin/record-corrections?format=csv', { headers: hdrs });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const blob = await resp.blob();
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `kamianka_index_corrections_${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast('CSV із виправленнями індексації завантажено!');
        } catch (err) {
          showToast('Помилка експорту: ' + err.message, true);
        }
      });
      document.querySelectorAll('.admin-plan-step-btn').forEach(btn => btn.addEventListener('click', async () => {
        const evId = Number(btn.dataset.planEv);
        const stepId = btn.dataset.planStep;
        const evObj = (state.admin.personEvents || []).find(x => Number(x.id) === evId);
        const curPlan = (state.admin.deepAiResults?.[evId]?.action_plan?.length ? state.admin.deepAiResults[evId].action_plan : evObj?.action_plan) || [];
        const step = curPlan.find(s => s.id === stepId);
        if (!step) return;
        btn.disabled = true;
        try {
          await execPlanStep(evObj, step);
          await refreshAdminPersonEventsOnly(state.admin.peEvPage || 1);
        } catch (err) {
          btn.disabled = false;
          showToast('Помилка: ' + err.message);
        }
      }));
      document.querySelectorAll('.admin-plan-all-btn').forEach(btn => btn.addEventListener('click', async () => {
        const evId = Number(btn.dataset.planAllEv);
        const evObj = (state.admin.personEvents || []).find(x => Number(x.id) === evId);
        const curPlan = (state.admin.deepAiResults?.[evId]?.action_plan?.length ? state.admin.deepAiResults[evId].action_plan : evObj?.action_plan) || [];
        if (!curPlan.length) return;
        btn.disabled = true;
        try {
          for (const step of curPlan) {
            await execPlanStep(evObj, step);
          }
          await refreshAdminPersonEventsOnly(state.admin.peEvPage || 1);
        } catch (err) {
          btn.disabled = false;
          showToast('Помилка: ' + err.message);
        }
      }));
            document.getElementById('admin-peev-ai-check')?.addEventListener('click', async () => {
        const a = state.admin;
        const aiDone = a.peEvAiResults || {};
        const ids = (a.personEvents || []).filter(e => (e.triage === 'yellow' || e.triage === 'red') && !aiDone[e.id]).slice(0, 15).map(e => Number(e.id));
        if (!ids.length) return showToast('На сторінці немає 🟡 або 🔴 подій для перевірки');
        a.peEvAiLoading = true;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        try {
          const res = await apiPost('admin/person-events/ai-check', { ids }, adminHeaders());
          if (!a.peEvAiResults) a.peEvAiResults = {};
          for (const item of (res?.results || [])) {
            if (item && item.id) a.peEvAiResults[item.id] = { verdict: item.verdict || 'review', reason: item.reason || '' };
          }
          showToast(`ШІ перевірив подій: ${(res?.results || []).length}`);
        } catch (err) {
          showToast(cabText('Помилка ШІ: ', 'AI Error: ', 'Błąd AI: ') + err.message);
        } finally {
          a.peEvAiLoading = false;
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
        }
      });
      document.getElementById('admin-peev-prev')?.addEventListener('click', () => {
        refreshAdminPersonEventsOnly((state.admin.peEvPage || 1) - 1);
      });
      document.getElementById('admin-peev-next')?.addEventListener('click', () => {
        refreshAdminPersonEventsOnly((state.admin.peEvPage || 1) + 1);
      });
      const updatePeevSelUi = () => {
        const list = state.admin.personEvents || [];
        const sel = state.admin.peEvSelected || {};
        const cnt = list.filter(e => sel[e.id]).length;
        const bA = document.getElementById('admin-peev-batch-approve');
        const bR = document.getElementById('admin-peev-batch-reject');
        const cAll = document.getElementById('admin-peev-check-all');
        if (bA) { bA.disabled = !cnt; bA.textContent = `Схвалити обрані (${cnt})`; }
        if (bR) { bR.disabled = !cnt; bR.textContent = `Відхилити обрані (${cnt})`; }
        if (cAll) { cAll.checked = list.length > 0 && cnt === list.length; }
      };
      document.querySelectorAll('.admin-peev-chk').forEach(chk => chk.addEventListener('change', () => {
        const id = Number(chk.dataset.peevChk);
        if (!state.admin.peEvSelected) state.admin.peEvSelected = {};
        if (chk.checked) state.admin.peEvSelected[id] = true;
        else delete state.admin.peEvSelected[id];
        updatePeevSelUi();
      }));
      document.getElementById('admin-peev-check-all')?.addEventListener('change', (e) => {
        const on = !!e.target.checked;
        state.admin.peEvSelected = {};
        if (on) (state.admin.personEvents || []).forEach(ev => { state.admin.peEvSelected[ev.id] = true; });
        document.querySelectorAll('.admin-peev-chk').forEach(chk => { chk.checked = on; });
        updatePeevSelUi();
      });
      document.querySelectorAll('.admin-marr-draft-inp').forEach(inp => inp.addEventListener('input', () => {
        const evId = Number(inp.dataset.mdEv);
        const fld = inp.dataset.mdField;
        const drafts = state.admin.peEvMarriageDrafts || (state.admin.peEvMarriageDrafts = {});
        if (!drafts[evId]) drafts[evId] = {};
        drafts[evId][fld] = inp.value;
      }));
      const rerenderAdminSp = () => {
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        if (window.lucide) lucide.createIcons();
      };
      const runAdminSpouseSearch = async (evId) => {
        const resBox = document.getElementById(`admin-sp-res-${evId}`);
        const qInp = document.getElementById(`admin-sp-q-${evId}`);
        const ev = (state.admin.personEvents || []).find(x => Number(x.id) === Number(evId));
        const dr = (state.admin.peEvMarriageDrafts || {})[evId] || {};
        const q = String(qInp?.value || dr.spouse_name || '').trim();
        if (!resBox) return;
        if (q.length < 2) { resBox.innerHTML = '<div class="text-muted py-1">Введіть щонайменше 2 символи.</div>'; return; }
        resBox.innerHTML = '<div class="text-muted py-1">Пошук у базі осіб...</div>';
        try {
          const yrM = String(dr.event_date || ev?.event_date || ev?.event_year || ev?.inferred_marriage_year || '').match(/(1[6-9]\d{2}|20[0-2]\d)/);
          const params = new URLSearchParams({ q, exclude_id: String(ev?.person_id || '') });
          if (yrM) params.set('year', yrM[1]);
          const data = await apiGet(`persons/search-spouse?${params.toString()}`, adminHeaders());
          const list = data?.items || [];
          if (!list.length) {
            resBox.innerHTML = '<div class="text-muted py-1">Кандидатів не знайдено. Ви можете залишити подружжя текстом (без прив’язки).</div>';
            return;
          }
          resBox.innerHTML = list.map(c => {
            const full = `${c.name || ''} ${c.surname || ''}`.trim();
            const par = [c.father_name, c.mother_name ? `${c.mother_name}${c.mother_maiden ? ` (${c.mother_maiden})` : ''}` : ''].filter(Boolean).join(' та ');
            return `
              <div class="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border border-borderwarm/80 bg-parchment/30">
                <div class="min-w-0">
                  <div class="font-bold text-ink">${esc(full)} <span class="text-muted font-normal">#${esc(c.id)}</span>${c.age_at_event !== null ? ` <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold">вік на шлюб: ${esc(c.age_at_event)} р.</span>` : ''}</div>
                  <div class="text-[11px] text-muted">${c.birth_date || c.birth_year ? `нар. ${esc(c.birth_date || c.birth_year)}` : 'нар. невідомо'}${c.village ? ` · ${esc(c.village)}` : ''}${c.house ? `, буд. №${esc(c.house)}` : ''}${par ? ` · батьки: ${esc(par)}` : ''}</div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <a href="#/profile/person/${esc(c.id)}" target="_blank" rel="noopener" class="px-2 py-1 rounded-md bg-white border border-borderwarm text-[11px] font-semibold text-burgundy hover:border-burgundy">↗</a>
                  <button type="button" data-sp-choose-ev="${evId}" data-sp-choose-id="${c.id}" data-sp-choose-json="${esc(JSON.stringify({ id: c.id, name: c.name, surname: c.surname, birth_date: c.birth_date, birth_year: c.birth_year, village: c.village, house: c.house }))}" class="admin-sp-choose-btn px-2.5 py-1 rounded-md bg-burgundy text-white text-[11px] font-semibold hover:bg-burgundyHover">Обрати</button>
                </div>
              </div>
            `;
          }).join('');
          resBox.querySelectorAll('.admin-sp-choose-btn').forEach(b => b.addEventListener('click', () => {
            const targetEv = Number(b.dataset.spChooseEv);
            const chosenId = Number(b.dataset.spChooseId);
            let chosenObj = null;
            try { chosenObj = JSON.parse(b.dataset.spChooseJson || 'null'); } catch (_) {}
            const drafts = state.admin.peEvMarriageDrafts || (state.admin.peEvMarriageDrafts = {});
            const d = drafts[targetEv] || {};
            d.spouse_person_id = chosenId;
            d.spouse_linked = chosenObj;
            if (chosenObj) d.spouse_name = `${chosenObj.name || ''} ${chosenObj.surname || ''}`.trim();
            d.pickerOpen = false;
            drafts[targetEv] = d;
            rerenderAdminSp();
          }));
        } catch (err) {
          resBox.innerHTML = `<div class="text-red-700 py-1">Помилка пошуку: ${esc(err.message)}</div>`;
        }
      };
      document.querySelectorAll('.admin-sp-pick-toggle').forEach(btn => btn.addEventListener('click', () => {
        const evId = Number(btn.dataset.spPick);
        const drafts = state.admin.peEvMarriageDrafts || (state.admin.peEvMarriageDrafts = {});
        if (!drafts[evId]) drafts[evId] = {};
        drafts[evId].pickerOpen = !drafts[evId].pickerOpen;
        rerenderAdminSp();
        if (drafts[evId].pickerOpen) runAdminSpouseSearch(evId);
      }));
      document.querySelectorAll('.admin-sp-search-run').forEach(btn => btn.addEventListener('click', () => {
        runAdminSpouseSearch(Number(btn.dataset.spRun));
      }));
      document.querySelectorAll('.admin-sp-clear-btn').forEach(btn => btn.addEventListener('click', () => {
        const evId = Number(btn.dataset.spClear);
        const drafts = state.admin.peEvMarriageDrafts || (state.admin.peEvMarriageDrafts = {});
        if (!drafts[evId]) drafts[evId] = {};
        drafts[evId].spouse_person_id = null;
        drafts[evId].spouse_linked = null;
        drafts[evId].pickerOpen = false;
        rerenderAdminSp();
      }));
      document.querySelectorAll('.admin-peev-act-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.peevId);
        const action = btn.dataset.peevAct;
        if (action === 'delete' && !await kvConfirm('Видалити цю подію з бази?')) return;
        btn.disabled = true;
        try {
          const payload = { id, action };
          const dr = (state.admin.peEvMarriageDrafts || {})[id];
          if (action === 'approve' && dr) {
            if (dr.event_date !== undefined) payload.event_date = dr.event_date;
            if (dr.place !== undefined) payload.place = dr.place;
            if (dr.spouse_name !== undefined) payload.spouse_name = dr.spouse_name;
            if (dr.spouse_person_id !== undefined) payload.spouse_person_id = dr.spouse_person_id;
          }
          await apiPost('admin/person-events/moderate', payload, adminHeaders());
          if (state.admin.peEvMarriageDrafts) delete state.admin.peEvMarriageDrafts[id];
          showToast(action === 'approve' ? 'Подію схвалено!' : (action === 'reject' ? 'Подію відхилено' : 'Подію видалено'));
          await refreshAdminPersonEventsOnly(state.admin.peEvPage || 1);
        } catch (err) {
          btn.disabled = false;
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      }));
      const runPeevBatch = async (action, allPending = false) => {
        const ids = allPending ? [] : Object.keys(state.admin.peEvSelected || {}).map(Number).filter(Boolean);
        if (!allPending && !ids.length) return;
        const curTp = state.admin.peEvType || 'all';
        const curTpCnt = curTp === 'all' ? (state.admin.personEventsCounts?.pending || 0) : (state.admin.peEvTypeCounts?.[curTp] || 0);
        const tpLabelMap = { death: 'Смерть', marriage: 'Шлюб', birth: 'Народження' };
        const msg = allPending
          ? (curTp === 'all'
              ? `Схвалити ВСІ очікувані події життя (${curTpCnt})? Вони одразу з’являться у Хронології відповідних осіб.`
              : `Схвалити всі очікувані події типу «${tpLabelMap[curTp] || curTp}» (${curTpCnt})? Вони одразу з’являться у Хронології відповідних осіб.`)
          : (action === 'approve' ? `Схвалити обрані події (${ids.length})?` : `Відхилити обрані події (${ids.length})?`);
        if (!await kvConfirm(msg)) return;
        try {
          const payload = allPending ? { action, all_pending: true, ...(curTp !== 'all' ? { event_type: curTp } : {}) } : { action, ids };
          const res = await apiPost('admin/person-events/moderate', payload, adminHeaders());
          showToast(`Готово! Оновлено подій: ${res?.affected || ids.length}`);
          await refreshAdminPersonEventsOnly(allPending ? 1 : (state.admin.peEvPage || 1));
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      };
      document.getElementById('admin-peev-batch-approve')?.addEventListener('click', () => runPeevBatch('approve', false));
      document.getElementById('admin-peev-batch-reject')?.addEventListener('click', () => runPeevBatch('reject', false));
      document.getElementById('admin-peev-approve-all-pending')?.addEventListener('click', () => runPeevBatch('approve', true));
      document.querySelectorAll('.admin-mem-photo-thumb').forEach(btn => btn.addEventListener('click', () => {
        const it = (state.admin.memories || []).find(x => Number(x.id) === Number(btn.dataset.adminMemId));
        if (it) openMemoryPhotoLightbox(it);
      }));
      const buildMemReplyText = (m, includeLink = true) => {
        const raw = (document.querySelector(`[data-mem-reply="${m.id}"]`)?.value || '').trim();
        const defText = `Добрий день${m.author_name ? ', ' + m.author_name : ''}! Щиро дякую, що поділилися родинним спогадом${m.photo_data ? ' та фотографією' : ''} для порталу Кам’янка Волоська. Публікацію схвалено — вона вже з’явилася на сайті!`;
        const text = raw || defText;
        if (!includeLink) return text;
        const pathHash = m.resolved_hash || m.profile_hash || (m.target_type === 'surname'
          ? `#/surname/${encodeURIComponent(m.surname || m.target_id || '')}`
          : (m.target_id ? `#/person/${encodeURIComponent(m.target_id)}` : ''));
        const fullUrl = pathHash ? `${window.location.origin}/${pathHash}` : window.location.origin;
        return `${text}\n\nПереглянути на порталі: ${fullUrl}\n\nЗ повагою, Павло Солтис (kamiankavoloska.org)`;
      };
      document.querySelectorAll('[data-mem-year], [data-mem-note], [data-mem-story], [data-mem-reply]').forEach(el => el.addEventListener('input', () => {
        const id = el.dataset.memYear || el.dataset.memNote || el.dataset.memStory || el.dataset.memReply;
        const saveBtn = document.querySelector(`[data-mem-save="${id}"]`);
        if (saveBtn) saveBtn.classList.remove('hidden');
      }));
      document.querySelectorAll('.admin-mem-tpl-btn').forEach(btn => btn.addEventListener('click', () => {
        const id = Number(btn.dataset.memTpl);
        const m = (state.admin.memories || []).find(x => Number(x.id) === id);
        const ta = document.querySelector(`[data-mem-reply="${id}"]`);
        if (!m || !ta) return;
        ta.value = `Добрий день${m.author_name ? ', ' + m.author_name : ''}! Щиро дякую, що поділилися родинним спогадом${m.photo_data ? ' та фотографією' : ''} для порталу Кам’янка Волоська. Публікацію схвалено — вона вже з’явилася на сайті!`;
        ta.focus();
        const saveBtn = document.querySelector(`[data-mem-save="${id}"]`);
        if (saveBtn) saveBtn.classList.remove('hidden');
      }));
      document.querySelectorAll('.admin-mem-email-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.memEmail);
        const m = (state.admin.memories || []).find(x => Number(x.id) === id);
        if (!m) return;
        const replyTa = document.querySelector(`[data-mem-reply="${id}"]`);
        const replyVal = buildMemReplyText(m, false);
        if (replyTa && !replyTa.value.trim()) replyTa.value = replyVal;
        try {
          await apiPost('admin/memories/moderate', { id, action: 'reply', author_reply: replyVal }, adminHeaders());
        } catch (_) {}
        const targetTitle = m.target_type === 'surname' ? (m.surname || '') : (m.person_name || m.surname || '');
        const subj = `Дякуємо за спогад на kamiankavoloska.org${targetTitle ? ' — ' + targetTitle : ''}`;
        const body = buildMemReplyText(m, true);
        window.location.href = `mailto:${encodeURIComponent(m.author_contact.trim())}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
        showToast('Подяку збережено, відкриваю поштовий клієнт');
      }));
      document.querySelectorAll('.admin-mem-tg-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.memTg);
        const m = (state.admin.memories || []).find(x => Number(x.id) === id);
        if (!m) return;
        const replyVal = buildMemReplyText(m, false);
        const fullMsg = buildMemReplyText(m, true);
        try { await navigator.clipboard.writeText(fullMsg); } catch (_) {}
        try { await apiPost('admin/memories/moderate', { id, action: 'reply', author_reply: replyVal }, adminHeaders()); } catch (_) {}
        const c = String(m.author_contact || '').trim();
        const tgUrl = c.startsWith('http') ? c : `https://t.me/${c.replace(/^@/, '').replace(/^t\.me\//i, '')}`;
        window.open(tgUrl, '_blank', 'noopener');
        showToast('Текст подяки скопійовано — вставте його в Telegram');
      }));
      document.querySelectorAll('.admin-mem-copy-reply-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.memCopyReply);
        const m = (state.admin.memories || []).find(x => Number(x.id) === id);
        if (!m) return;
        const fullMsg = buildMemReplyText(m, true);
        try {
          await navigator.clipboard.writeText(fullMsg);
          showToast('Текст подяки з посиланням скопійовано');
        } catch (_) {
          showToast('Не вдалося скопіювати автоматично');
        }
      }));
      document.querySelectorAll('.admin-mem-mod-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.memId);
        const action = btn.dataset.memAct;
        const isSaveEdit = Boolean(btn.dataset.memSave);
        if (action === 'delete' && !await kvConfirm('Видалити цей спогад назавжди?')) return;
        const story = document.querySelector(`[data-mem-story="${id}"]`)?.value;
        const photo_year = document.querySelector(`[data-mem-year="${id}"]`)?.value;
        const admin_note = document.querySelector(`[data-mem-note="${id}"]`)?.value;
        const author_reply = document.querySelector(`[data-mem-reply="${id}"]`)?.value;
        btn.disabled = true;
        btn.classList.add('opacity-60');
        try {
          await apiPost('admin/memories/moderate', { id, action, story, photo_year, admin_note, author_reply }, adminHeaders());
          showToast(isSaveEdit ? 'Зміни та подяку збережено' : (action === 'approve' ? 'Спогад схвалено і опубліковано' : (action === 'reject' ? 'Спогад знято з публікації' : 'Спогад видалено')));
          await loadAdminReports();
        } catch (err) {
          btn.disabled = false;
          btn.classList.remove('opacity-60');
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      }));
      document.getElementById('admin-lib-add-btn')?.addEventListener('click', () => openLibraryEditorModal(null));
      document.getElementById('admin-lib-translate-all-btn')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const lbl = btn.querySelector('span') || btn;
        if (!isStaff()) { showToast('Спочатку увійдіть в адмін-панель'); return; }
        btn.disabled = true;
        let totalDone = 0;
        let lastErr = '';
        try {
          for (let step = 0; step < 60; step++) {
            lbl.textContent = `Переклад EN + PL... (готово: ${totalDone})`;
            const res = await apiPost('library/translate-missing', { batchSize: 2 }, { 'X-Admin-Key': state.admin.key });
            totalDone += Number(res.translatedCount || 0);
            if (Array.isArray(res.errors) && res.errors.length) lastErr = res.errors[0];
            if (!res.remaining || res.remaining <= 0 || Number(res.translatedCount || 0) === 0) break;
          }
          await loadLibraryData();
          if (totalDone > 0) showToast(`Перекладено матеріалів: ${totalDone} (EN + PL)`);
          else if (lastErr) showToast('Помилка перекладу: ' + lastErr);
          else showToast('Усі матеріали вже мають переклади EN та PL');
        } catch (err) {
          showToast('Помилка: ' + (err?.message || err));
        } finally {
          btn.disabled = false;
        }
      });
      document.querySelectorAll('.admin-lib-cat-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.libCat = btn.dataset.alibCat || 'all';
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
      }));
      document.getElementById('admin-lib-sort')?.addEventListener('change', e => {
        state.admin.libSort = e.target.value || 'newest';
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
      });
      document.querySelectorAll('.lib-edit-btn').forEach(btn => btn.addEventListener('click', () => openLibraryEditorModal(Number(btn.dataset.libEdit))));
      document.querySelectorAll('.lib-del-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.libDel);
        if (!await kvConfirm('Видалити цей матеріал із Бібліотеки?')) return;
        try {
          await apiPost('library/delete', { id }, { 'X-Admin-Key': state.admin.key });
          showToast('Матеріал видалено');
          await loadLibraryData();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      }));
      document.querySelectorAll('.admin-st-tab').forEach(btn => btn.addEventListener('click', () => {
        state.admin.status = btn.dataset.ast;
        loadAdminReports();
      }));
      document.querySelectorAll('.admin-main-tab').forEach(btn => btn.addEventListener('click', () => {
        const nextTab = btn.dataset.atab;
        state.admin.tab = nextTab;
        let needReload = false;
        if (nextTab === 'persons') {
          state.admin.personEditStatus = 'pending';
          if ((state.admin.peEvStatus || 'pending') !== 'pending') {
            state.admin.peEvStatus = 'pending';
            state.admin.peEvPage = 1;
            needReload = true;
          }
        } else if (nextTab === 'relations') {
          state.admin.relStatus = 'pending';
        } else if (nextTab === 'memories') {
          if ((state.admin.memStatus || 'pending') !== 'pending') {
            state.admin.memStatus = 'pending';
            state.admin.memPage = 1;
            needReload = true;
          }
        } else if (nextTab === 'reports') {
          if ((state.admin.status || 'new') !== 'new') {
            state.admin.status = 'new';
            needReload = true;
          }
        } else if (nextTab === 'messages') {
          if ((state.admin.msgStatus || 'new') !== 'new') {
            state.admin.msgStatus = 'new';
            needReload = true;
          }
        }
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        if (needReload) {
          loadAdminReports();
        } else if (nextTab === 'analytics') {
          if (state.admin.analytics.data) initAdminAnalyticsChart();
          else loadAdminAnalytics();
        } else if (nextTab === 'users') {
          loadAdminUsers();
        } else if (nextTab === 'audit') {
          loadAdminAuditLog();
        } else if (nextTab === 'errors') {
          loadAdminErrors();
        }
      }));
      document.getElementById('admin-google-login-btn')?.addEventListener('click', () => openAuthModal());
      document.getElementById('admin-audit-refresh')?.addEventListener('click', () => loadAdminAuditLog());
      document.getElementById('admin-errors-refresh')?.addEventListener('click', () => loadAdminErrors());
      document.querySelectorAll('.admin-err-status-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.errorLogStatus = btn.dataset.errStatus || 'open';
        loadAdminErrors();
      }));
      document.querySelectorAll('.admin-err-source-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.errorLogSource = btn.dataset.errSource || 'all';
        loadAdminErrors();
      }));
      document.querySelectorAll('.admin-err-toggle-btn').forEach(btn => btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.errToggleId);
        const nextRes = Number(btn.dataset.errNextRes) === 1 ? 1 : 0;
        if (!id) return;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          await apiPostAdminJson(`admin/errors/${id}/resolve`, { resolved: nextRes });
          showToast(nextRes ? 'Помилку позначено вирішеною' : 'Помилку повернуто у відкриті');
          await loadAdminErrors(true);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      }));
      document.getElementById('admin-errors-resolve-all')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        if (!await kvConfirm('Позначити всі відкриті помилки в лозі як вирішені?')) return;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          await apiPostAdminJson('admin/errors/bulk', { action: 'resolve_all' });
          showToast('Усі відкриті помилки позначено вирішеними');
          await loadAdminErrors(true);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      });
      document.getElementById('admin-errors-clear-resolved')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        if (!await kvConfirm('Видалити всі вирішені записи з логу помилок?')) return;
        btn.disabled = true; btn.classList.add('opacity-60');
        try {
          await apiPostAdminJson('admin/errors/bulk', { action: 'clear_resolved' });
          showToast('Вирішені помилки очищено');
          await loadAdminErrors(true);
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
          btn.disabled = false; btn.classList.remove('opacity-60');
        }
      });
      document.querySelectorAll('.admin-audit-day-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.auditDay = btn.dataset.auditDay || '';
        state.admin.auditPage = 1;
        loadAdminAuditLog();
      }));
      document.getElementById('admin-audit-date-input')?.addEventListener('change', e => {
        state.admin.auditDay = e.target.value || '';
        state.admin.auditPage = 1;
        loadAdminAuditLog();
      });
      document.getElementById('admin-audit-hide-auto')?.addEventListener('change', e => {
        state.admin.auditHideAutoMerge = Boolean(e.target.checked);
        state.admin.auditPage = 1;
        loadAdminAuditLog(false, true);
      });
      document.getElementById('admin-audit-action-sel')?.addEventListener('change', e => {
        state.admin.auditAction = e.target.value || 'all';
        state.admin.auditPage = 1;
        loadAdminAuditLog(false, true);
      });
      document.getElementById('admin-audit-actor-sel')?.addEventListener('change', e => {
        state.admin.auditActor = e.target.value || 'all';
        state.admin.auditPage = 1;
        loadAdminAuditLog(false, true);
      });
      let _auditSearchTm = null;
      document.getElementById('admin-audit-q')?.addEventListener('input', e => {
        state.admin.auditQuery = e.target.value;
        state.admin.auditPage = 1;
        clearTimeout(_auditSearchTm);
        _auditSearchTm = setTimeout(() => {
          const pos = document.getElementById('admin-audit-q')?.selectionStart;
          loadAdminAuditLog().then(() => {
            const inp = document.getElementById('admin-audit-q');
            if (inp && typeof pos === 'number') { inp.focus(); inp.setSelectionRange(pos, pos); }
          });
        }, 320);
      });
      document.getElementById('admin-audit-reset')?.addEventListener('click', () => {
        state.admin.auditDay = '';
        state.admin.auditAction = 'all';
        state.admin.auditActor = 'all';
        state.admin.auditHideAutoMerge = false;
        state.admin.auditQuery = '';
        state.admin.auditPage = 1;
        loadAdminAuditLog();
      });
      document.querySelectorAll('.admin-audit-page-btn').forEach(btn => btn.addEventListener('click', () => {
        const nextP = Number(btn.dataset.auditPage) || 1;
        if (nextP === state.admin.auditPage) return;
        state.admin.auditPage = nextP;
        loadAdminAuditLog(true);
      }));
      document.getElementById('admin-audit-csv')?.addEventListener('click', async () => {
        const a = state.admin;
        try {
          const qs = new URLSearchParams({ export: '1' });
          if (a.auditDay) qs.set('day', a.auditDay);
          if (a.auditAction && a.auditAction !== 'all') qs.set('action', a.auditAction);
          if (a.auditActor && a.auditActor !== 'all') qs.set('actor', a.auditActor);
          if (a.auditHideAutoMerge) qs.set('hideAutoMerge', '1');
          if ((a.auditQuery || '').trim()) qs.set('q', a.auditQuery.trim());
          const res = await apiGetAdmin(`admin/audit-log?${qs.toString()}`, a.key);
          const rows = res.items || [];
          const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const csv = [
            ['ID', 'Дата (UTC)', 'Виконавець', 'Email', 'Роль', 'Дія', 'Об’єкт', 'Деталі'].map(escCsv).join(','),
            ...rows.map(r => [r.id, r.created_at, r.actor_name, r.actor_email, r.actor_role, r.action, r.target, r.details].map(escCsv).join(','))
          ].join('\n');
          const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = `kamianka_audit_${a.auditDay || 'all'}.csv`;
          link.click();
          showToast(`Експортовано ${rows.length} записів у CSV`);
        } catch (err) {
          showToast('Помилка експорту: ' + err.message);
        }
      });
      document.querySelectorAll('.admin-ufilter-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.userFilter = btn.dataset.ufilter || 'all';
        loadAdminUsers();
      }));
      let _uSearchTm = null;
      document.getElementById('admin-user-search')?.addEventListener('input', e => {
        state.admin.userSearch = e.target.value;
        clearTimeout(_uSearchTm);
        _uSearchTm = setTimeout(() => loadAdminUsers(), 280);
      });
      document.getElementById('admin-user-invite-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const email = (document.getElementById('admin-invite-email')?.value || '').trim();
        const role = (document.getElementById('admin-invite-role')?.value || 'moderator').trim();
        const admin_note = (document.getElementById('admin-invite-note')?.value || '').trim();
        try {
          const res = await apiPost('admin/users/invite', { email, role, admin_note }, adminHeaders());
          showToast(res.appliedImmediately ? `Роль для ${email} оновлено одразу!` : `Запрошення для ${email} збережено`);
          loadAdminUsers();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      });
      document.getElementById('admin-broadcast-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const title = (document.getElementById('bc-title')?.value || '').trim();
        const message = (document.getElementById('bc-body')?.value || '').trim();
        const link_hash = (document.getElementById('bc-link')?.value || '#/library').trim();
        if (!title || !message) return;
        if (!await kvConfirm(`Надіслати оголошення «${title}» усім підписникам новин сайту?`)) return;
        const btn = document.getElementById('bc-send-btn');
        if (btn) { btn.disabled = true; btn.classList.add('opacity-60'); }
        try {
          const res = await apiPost('admin/broadcast', { title, message, link_hash }, adminHeaders());
          showToast(`Надіслано! Сповіщень на сайті: ${res.notified || 0}${res.resendConfigured ? `, листів email: ${res.emailsSent || 0}` : ''}`);
          document.getElementById('bc-title').value = '';
          document.getElementById('bc-body').value = '';
        } catch (err) {
          showToast('Помилка розсилки: ' + err.message);
        } finally {
          if (btn) { btn.disabled = false; btn.classList.remove('opacity-60'); }
        }
      });
      document.querySelectorAll('.admin-inv-del-btn').forEach(btn => btn.addEventListener('click', async () => {
        const email = btn.dataset.invEmail || '';
        if (!email) return;
        try {
          await apiPost('admin/users/invite-delete', { email }, adminHeaders());
          showToast('Запрошення скасовано');
          loadAdminUsers();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      }));
      document.querySelectorAll('.admin-user-role-sel').forEach(sel => sel.addEventListener('change', async () => {
        const user_id = Number(sel.dataset.uid);
        try {
          await apiPost('admin/users/update', { user_id, role: sel.value }, adminHeaders());
          showToast('Роль користувача оновлено');
          loadAdminUsers();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); loadAdminUsers(); }
      }));
      document.querySelectorAll('.admin-user-vip-btn').forEach(btn => btn.addEventListener('click', async () => {
        const user_id = Number(btn.dataset.uid);
        const cur = btn.dataset.vip === '1';
        try {
          await apiPost('admin/users/update', { user_id, ai_vip: !cur }, adminHeaders());
          showToast(!cur ? 'Увімкнено VIP ШІ-квоту' : 'Вимкнено VIP ШІ-квоту');
          loadAdminUsers();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      }));
      document.querySelectorAll('.admin-user-blk-btn').forEach(btn => btn.addEventListener('click', async () => {
        const user_id = Number(btn.dataset.uid);
        const cur = btn.dataset.blk === '1';
        try {
          await apiPost('admin/users/update', { user_id, is_blocked: !cur }, adminHeaders());
          showToast(!cur ? 'Користувача заблоковано' : 'Користувача розблоковано');
          loadAdminUsers();
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      }));
      document.querySelectorAll('.admin-user-note-save').forEach(btn => btn.addEventListener('click', async () => {
        const user_id = Number(btn.dataset.uid);
        const inp = document.querySelector(`.admin-user-note-inp[data-uid="${user_id}"]`);
        const admin_note = inp ? inp.value.trim() : '';
        try {
          await apiPost('admin/users/update', { user_id, admin_note }, adminHeaders());
          showToast('Примітку збережено');
        } catch (err) { showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message); }
      }));
      document.getElementById('toggle-online-list-btn')?.addEventListener('click', () => {
        state.admin.analytics.showOnlineList = !state.admin.analytics.showOnlineList;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        initAdminAnalyticsChart();
      });
      document.getElementById('refresh-online-list-btn')?.addEventListener('click', () => {
        loadAdminAnalytics();
      });
      document.querySelectorAll('.an-days-btn').forEach(btn => btn.addEventListener('click', () => {
        state.admin.analytics.days = Number(btn.dataset.anDays) || 30;
        loadAdminAnalytics();
      }));
      document.getElementById('toggle-cf-setup-btn')?.addEventListener('click', () => {
        state.admin.analytics.showCfSetup = !state.admin.analytics.showCfSetup;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents();
        lucide.createIcons();
        initAdminAnalyticsChart();
      });
      document.getElementById('fb-bookmarklet-link')?.addEventListener('click', e => {
        e.preventDefault();
        showToast('Не натискайте тут — перетягніть цю кнопку на панель закладок браузера!');
      });
      document.getElementById('fb-copy-bm-btn')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(getFbBookmarkletHref());
          showToast('Код закладки скопійовано — створіть закладку і вставте його в поле URL');
        } catch (_) {
          showToast('Не вдалося скопіювати автоматично — перетягніть кнопку мишкою на панель закладок');
        }
      });
      document.getElementById('fb-toggle-manual-paste')?.addEventListener('click', () => {
        state.admin.fbShowManualPaste = !state.admin.fbShowManualPaste;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      });
      document.getElementById('admin-fb-ai-paste-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const rawText = document.getElementById('fb-paste-text')?.value.trim() || '';
        const url = document.getElementById('fb-paste-url')?.value.trim() || '';
        if (!rawText) return;
        await runFbTopicsAiAnalyze({ rawText, url });
      });
      document.getElementById('fb-retry-analyze-btn')?.addEventListener('click', () => {
        if (state.admin.fbImportLastPayload) runFbTopicsAiAnalyze(state.admin.fbImportLastPayload);
      });
      document.getElementById('fb-clear-cands-btn')?.addEventListener('click', () => {
        state.admin.fbImportCandidates = [];
        state.admin.fbImportStats = null;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      });
      document.querySelectorAll('.fb-cand-chk').forEach(chk => chk.addEventListener('change', () => {
        const i = Number(chk.dataset.candChk);
        if (state.admin.fbImportCandidates[i]) {
          state.admin.fbImportCandidates[i]._checked = chk.checked;
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents(); lucide.createIcons();
        }
      }));
      document.querySelectorAll('.fb-cand-input').forEach(inp => inp.addEventListener('input', () => {
        const i = Number(inp.dataset.candIdx);
        const f = inp.dataset.candField;
        if (state.admin.fbImportCandidates[i] && f) {
          state.admin.fbImportCandidates[i][f] = inp.value;
        }
      }));
      document.getElementById('fb-bulk-publish-btn')?.addEventListener('click', async () => {
        const selected = (state.admin.fbImportCandidates || []).filter(c => c._checked);
        if (!selected.length) return;
        try {
          const res = await apiPost('admin/fb-topics/bulk-save', { items: selected }, { 'X-Admin-Key': state.admin.key });
          state.admin.fbTopics = res.items || [];
          state.admin.fbImportCandidates = [];
          state.admin.fbImportStats = null;
          showToast(`Опубліковано тем у базу: ${res.addedCount || selected.length}`);
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents(); lucide.createIcons();
        } catch (err) { showToast(err.message || 'Помилка пакетного збереження'); }
      });
      document.getElementById('admin-fb-topic-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const payload = {
          id: state.admin.fbEditId || 0,
          title: document.getElementById('fb-t-title')?.value.trim() || '',
          url: document.getElementById('fb-t-url')?.value.trim() || '',
          surnames: document.getElementById('fb-t-surnames')?.value.trim() || '',
          village: document.getElementById('fb-t-village')?.value.trim() || '',
          description: document.getElementById('fb-t-desc')?.value.trim() || ''
        };
        try {
          const res = await apiPost('admin/fb-topics/save', payload, { 'X-Admin-Key': state.admin.key });
          state.admin.fbTopics = res.items || [];
          state.admin.fbEditId = 0;
          showToast('Тему з Facebook збережено');
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents(); lucide.createIcons();
        } catch (err) { showToast(err.message || 'Помилка збереження'); }
      });
      document.getElementById('fb-t-cancel-edit')?.addEventListener('click', () => {
        state.admin.fbEditId = 0;
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      });
      document.querySelectorAll('.fb-edit-btn').forEach(b => b.addEventListener('click', () => {
        state.admin.fbEditId = Number(b.dataset.fbEdit || 0);
        document.getElementById('app-root').innerHTML = renderAdminPage();
        bindAdminEvents(); lucide.createIcons();
      }));
      document.querySelectorAll('.fb-del-btn').forEach(b => b.addEventListener('click', async () => {
        const id = Number(b.dataset.fbDel || 0);
        if (!id || !await kvConfirm('Видалити цю тему Facebook?')) return;
        try {
          const res = await apiPost('admin/fb-topics/delete', { id }, { 'X-Admin-Key': state.admin.key });
          state.admin.fbTopics = res.items || [];
          if (state.admin.fbEditId === id) state.admin.fbEditId = 0;
          showToast('Тему видалено');
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents(); lucide.createIcons();
        } catch (err) { showToast(err.message || 'Помилка видалення'); }
      }));
      document.getElementById('admin-ai-limits-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const userDailyLimit = parseInt(document.getElementById('admin-ai-user-limit')?.value || '15', 10);
        const globalDailyLimit = parseInt(document.getElementById('admin-ai-global-limit')?.value || '200', 10);
        try {
          const res = await apiPost('admin/ai-limits', { userDailyLimit, globalDailyLimit }, { 'X-Admin-Key': state.admin.key });
          if (state.admin.analytics.data && res.aiStats) state.admin.analytics.data.aiStats = res.aiStats;
          showToast(`Ліміти ШІ збережено (${userDailyLimit}/користувач, ${globalDailyLimit}/портал)`);
          document.getElementById('app-root').innerHTML = renderAdminPage();
          bindAdminEvents();
          lucide.createIcons();
          initAdminAnalyticsChart();
        } catch (err) {
          showToast(err.message || 'Не вдалося зберегти ліміти');
        }
      });
      document.getElementById('cf-analytics-form')?.addEventListener('submit', async e => {
        e.preventDefault();
        const an = state.admin.analytics;
        an.cfSaving = true;
        try {
          const res = await apiPost('admin/cloudflare-config', {
            beaconToken: document.getElementById('cf-beacon-input').value.trim(),
            siteTag: document.getElementById('cf-sitetag-input').value.trim(),
            accountId: document.getElementById('cf-account-input').value.trim(),
            apiToken: document.getElementById('cf-apitoken-input').value.trim()
          }, { 'X-Admin-Key': state.admin.key });
          if (an.data) an.data.cloudflare = res.cloudflare;
          an.showCfSetup = false;
          showToast('Налаштування Cloudflare Web Analytics збережено!');
          await loadAdminAnalytics();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        } finally {
          an.cfSaving = false;
        }
      });
      document.getElementById('cf-clear-token-btn')?.addEventListener('click', async () => {
        if (!await kvConfirm('Скинути збережений Cloudflare API токен?')) return;
        try {
          await apiPost('admin/cloudflare-config', {
            beaconToken: document.getElementById('cf-beacon-input')?.value.trim() || '',
            siteTag: document.getElementById('cf-sitetag-input')?.value.trim() || '',
            accountId: document.getElementById('cf-account-input')?.value.trim() || '',
            clearApiToken: true
          }, { 'X-Admin-Key': state.admin.key });
          showToast('Токен скинуто');
          await loadAdminAnalytics();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      });
      document.querySelectorAll('.admin-mst-tab').forEach(btn => btn.addEventListener('click', () => {
        state.admin.msgStatus = btn.dataset.amst;
        loadAdminReports();
      }));
      document.querySelectorAll('.msg-status-select').forEach(sel => sel.addEventListener('change', async () => {
        try {
          await apiPost('messages/status', { id: Number(sel.dataset.msgId), status: sel.value }, { 'X-Admin-Key': state.admin.key });
          showToast('Статус звернення оновлено');
          loadAdminReports();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      }));
      document.querySelectorAll('.open-rep-card-btn').forEach(btn => btn.addEventListener('click', () => {
        navigate('person', { type: btn.dataset.openRepType || 'birth', id: btn.dataset.openRepId });
      }));
      async function saveAdminReportUpdate(repId, overrideStatus) {
        const sel = document.querySelector(`.rep-status-select[data-rep-id="${repId}"]`);
        const noteEl = document.getElementById(`rep-note-${repId}`);
        const status = overrideStatus || (sel ? sel.value : 'new');
        const admin_note = noteEl ? noteEl.value.trim() : '';
        try {
          const res = await apiPost('reports/status', { id: Number(repId), status, admin_note }, { 'X-Admin-Key': state.admin.key });
          showToast(res.notifiedReset ? 'Збережено! Користувач побачить сповіщення при візиті.' : 'Звернення оновлено');
          loadAdminReports();
        } catch (err) {
          showToast(cabText('Помилка: ', 'Error: ', 'Błąd: ') + err.message);
        }
      }
      document.querySelectorAll('.rep-status-select').forEach(sel => sel.addEventListener('change', () => {
        saveAdminReportUpdate(sel.dataset.repId, sel.value);
      }));
      document.querySelectorAll('.rep-save-btn').forEach(btn => btn.addEventListener('click', () => {
        saveAdminReportUpdate(btn.dataset.repId);
      }));
      document.querySelectorAll('.rep-tpl-btn').forEach(btn => btn.addEventListener('click', () => {
        const repId = btn.dataset.repId;
        const noteEl = document.getElementById(`rep-note-${repId}`);
        const sel = document.querySelector(`.rep-status-select[data-rep-id="${repId}"]`);
        if (noteEl) { noteEl.value = btn.dataset.tpl || ''; noteEl.focus(); }
        if (sel && btn.dataset.tplSt) sel.value = btn.dataset.tplSt;
      }));
      document.getElementById('admin-copy-gemini')?.addEventListener('click', () => {
        const list = state.admin.items.filter(x => x.status === 'new' || state.admin.status !== 'all');
        const target = list.length ? list : state.admin.items;
        if (!target.length) return showToast('Немає повідомлень для копіювання');
        const typeLab = { birth: 'Записи про народження', marriage: 'Записи про шлюб', death: 'Записи про смерть', grave: "Фото пам'ятників" };
        const lines = [
          'Перевір, будь ласка, ці повідомлення про помилки з kamiankavoloska.org у відповідних Google Таблицях і підготуй виправлення:',
          ''
        ];
        target.forEach(it => {
          lines.push(`- [Звіт #${it.id} | ${it.status}] Таблиця: ${typeLab[it.entry_type] || it.entry_type}, ID запису: ${it.entry_id} (${it.person_label})`);
          lines.push(`  Категорія: ${it.category} | Коментар користувача: "${it.message}"`);
        });
        copyText(lines.join('\n'), `Скопійовано ${target.length} повідомлень — просто встав у чат із Gemini!`);
      });
      document.getElementById('admin-export-csv')?.addEventListener('click', () => {
        const rows = state.admin.items;
        if (!rows.length) return showToast('Немає даних для експорту');
        const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const header = ['id', 'created_at', 'status', 'entry_type', 'entry_id', 'person_label', 'category', 'message', 'reporter_name', 'reporter_email', 'reporter_contact', 'admin_note', 'resolved_at', 'user_notified_at', 'page_url'];
        const csv = '\uFEFF' + [header.join(','), ...rows.map(r => header.map(k => escCsv(r[k])).join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `kamianka_error_reports_${new Date().toISOString().slice(0,10)}.csv`;
        a.click();
      });
    }
