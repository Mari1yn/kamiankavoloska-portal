// Extracted from index.html (Wave 3 modularization, v25.80.0)
// Visual 3-up / 3-down family tree renderer, zoom/fullscreen canvas sync, and tree edit modal.

    // ==================== ВІЗУАЛЬНЕ РОДИННЕ ДЕРЕВО (3↑ + 3↓) ====================
    function renderTreePersonNameHtml(rawName, rawSurname, opts = {}) {
      const { isRoot = false, isFemale = false, maidenSurname = '' } = opts || {};
      const ftL = state.lang || 'ua';
      const trS = (x) => (x && ftL !== 'ua' && typeof translitCyr === 'function') ? translitCyr(x, ftL, 'surname') : (x || '');
      const trN = (x) => (x && ftL !== 'ua' && typeof translitCyr === 'function') ? translitCyr(x, ftL, 'name') : (x || '');
      const toFem = (x) => (typeof toFemaleSurname === 'function' ? toFemaleSurname(x) : x);

      const nam = String(rawName || '—').trim();
      const maidenRaw = String(maidenSurname || '').trim();
      const baseSur = maidenRaw || String(rawSurname || '').trim();
      const dispSur = (isFemale && baseSur) ? toFem(baseSur) : baseSur;

      const mainTxt = `${trN(nam)} ${trS(dispSur)}`.trim();
      const nameCls = isRoot ? 'ft-name text-sm mt-1 truncate' : 'ft-name truncate';
      return `<p class="${nameCls}" title="${esc(mainTxt)}">${esc(mainTxt)}</p>`;
    }

    function renderAncestorNodeCard(node, level, childBirthId = '', relType = '', partnerSurname = '') {
      if (!node) return '';
      const sm = level >= 3 ? 'ft-node-sm' : '';
      const hasCard = !!(node.personId || node.birthId || node.marriageId);
      const cls = hasCard ? 'ft-node-linked' : 'ft-node-unlinked';
      const estPrefix = state.lang === 'en' ? 'ca. ~' : state.lang === 'pl' ? 'ok. ~' : 'ор. ~';
      const yrText = node.birthDate || (node.year ? String(node.year) : (node.estBirthYear ? `${estPrefix}${node.estBirthYear}` : ''));
      const findLabel = node.candidatesCount > 0 ? `Знайти (${node.candidatesCount})` : 'Знайти';
      const dataAttrs = `data-find-sur="${esc(node.surname || '')}" data-find-name="${esc(node.name || '')}" data-find-year="${esc(node.estBirthYear || '')}"`;

      const navAttrs = node.personId
        ? `data-tree-nav-person="${esc(node.personId)}" data-tree-nav-type="person" data-tree-dir="up"`
        : (node.birthId
          ? `data-tree-nav-person="${esc(node.birthId)}" data-tree-nav-type="birth" data-tree-dir="up"`
          : (node.marriageId ? `data-tree-nav-marriage="${esc(node.marriageId)}" data-role="${esc(node.marriageRole || 'bride')}" data-tree-dir="up"` : ''));
      const memTitle = tUi('Додати фото або спогад');
      const memTargetId = node.personId || node.birthId || node.marriageId || '';
      const dispId = node.personId || node.birthId || '';
      const editBtn = hasCard && memTargetId
        ? `<button type="button" class="ft-add-mem-btn ft-btn ft-btn-icon" data-mem-id="${esc(memTargetId)}" data-mem-name="${esc((node.name || '') + ' ' + (node.surname || ''))}" data-mem-surname="${esc(node.surname || '')}" data-mem-village="${esc(node.village || '')}" title="${esc(memTitle)}"><i data-lucide="camera" class="w-3 h-3"></i></button>`
        : '';
      return `
        <div class="ft-node ${cls} ${sm} ${hasCard ? 'ft-node-clickable ft-tree-nav-card' : ''}" ${navAttrs} ${hasCard ? 'title="Натисніть, щоб перейти вгору до дерева цієї особи"' : ''}>
          <div>
            <div class="flex items-center justify-between gap-1">
              <span class="ft-role">${esc(node.label || '')}</span>
              <span class="flex items-center gap-1 shrink-0">
                ${node.inferredSourceLabel ? `<span class="px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${node.confirmedRelation ? (node.relationStatus === 'out_of_wedlock' ? 'bg-ochreLight text-ochre' : 'bg-sageLight text-sage') : 'bg-ochreLight text-ochre'}" title="${node.patronymicRaw ? `По батькові на пам'ятнику: ${esc(node.patronymicRaw)}` : (node.confirmedRelation ? 'Підтверджений зв’язок (Дерево села)' : 'Джерело даних про батьків')}">${esc(node.inferredSourceLabel)}</span>` : ''}
                ${dispId ? `<span class="text-[10.5px] font-mono font-semibold text-sage">#${esc(dispId)}</span>` : ''}
              </span>
            </div>
            ${renderTreePersonNameHtml(node.name, node.surname, {
              isFemale: relType === 'mother_of',
              husbandSurname: relType === 'mother_of' ? partnerSurname : '',
              maidenSurname: node.maiden_surname || '',
              marriedSurnames: node.married_surnames || '',
              compact: true
            })}
            ${yrText ? `<p class="ft-meta">${esc(yrText)}${node.deathDate ? ` — ${esc(node.deathDate)}` : ''}${node.village ? ` · ${esc((state.lang && state.lang !== 'ua') ? translitCyr(node.village, state.lang, 'village') : node.village)}` : ''}</p>` : ''}
          </div>
          <div class="ft-actions ${hasCard ? 'justify-end' : 'justify-between'}">
            ${hasCard
              ? `<button type="button" ${dataAttrs} class="ft-find-person-btn ft-btn ft-btn-icon" title="${esc(tUi('Шукати всі записи цієї особи'))}"><i data-lucide="search" class="w-3 h-3"></i></button>${editBtn}<button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="${dispId ? 'person' : 'tree'}" data-err-id="${esc(dispId || childBirthId || '')}" data-err-label="${esc(`${node.label || 'Предок'}: ${(node.name || '')} ${(node.surname || '')}`.trim())}" data-err-cat="Не той батько / мати" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button>`
              : `<button type="button" ${dataAttrs} class="ft-find-person-btn ft-btn ft-btn-find"><i data-lucide="search" class="w-3 h-3"></i>${findLabel}</button><button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="tree" data-err-id="${esc(childBirthId || '')}" data-err-label="${esc(`${node.label || 'Предок'}: ${(node.name || '')} ${(node.surname || '')}`.trim())}" data-err-cat="Не той батько / мати" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button>`
            }
          </div>
        </div>
      `;
    }

    function renderAncestorSubtree(node, level, maxDepth = 2, childBirthId = '', relType = '', partnerSurname = '') {
      if (!node || level > maxDepth) return '';
      const hasParents = level < maxDepth && !!(node.father || node.mother);
      const nextChildId = node.birthId ? String(node.birthId) : '';
      const mkUpCol = (parentNode, rType, pSur = '') => {
        if (!parentNode) return '';
        const ep = parentNode.edgeProvenance || null;
        const eCls = ep && ep.level ? `ft-edge-${ep.level}` : '';
        const badge = ep ? renderEdgeBadge(ep, 'ft-edge-badge-up', {
          relType: rType,
          childId: nextChildId,
          currentId: parentNode.birthId || '',
          label: `${parentNode.name || ''} ${parentNode.surname || ''}`.trim(),
          role: parentNode.label || '',
          query: `${parentNode.surname || ''} ${parentNode.name || ''}`.trim(),
          subject: `${parentNode.label || 'Предок'}: ${(parentNode.name || '') + ' ' + (parentNode.surname || '')} → ${(node.name || '') + ' ' + (node.surname || '')}`.trim()
        }) : '';
        return `<div class="ft-up-col ${eCls}">${renderAncestorSubtree(parentNode, level + 1, maxDepth, nextChildId, rType, pSur)}${badge}</div>`;
      };
      return `
        <div class="ft-up-branch">
          ${hasParents ? `
            <div class="ft-up-parents">
              ${mkUpCol(node.father, 'father_of', '')}
              ${mkUpCol(node.mother, 'mother_of', node.father?.surname || '')}
            </div>
          ` : ''}
          ${renderAncestorNodeCard(node, level, childBirthId, relType, partnerSurname)}
        </div>
      `;
    }

    function renderDescendantSubtree(node, level, maxDepth = 2) {
      if (!node || level > maxDepth) return '';
      const sm = level >= 2 ? 'ft-node-sm' : '';
      const roleLab = level === 1 ? 'Дитина' : (level === 2 ? 'Онук / Онука' : 'Правнук / Правнучка');
      const hasKids = level < maxDepth && node.children && node.children.length > 0;
      const sp = (level <= 2 && node.spouseObj && (node.spouseObj.name || node.spouseObj.surname)) ? node.spouseObj : null;

      const descNavAttr = node.personId
        ? `data-tree-nav-person="${esc(node.personId)}" data-tree-nav-type="person"`
        : (node.entryType === 'marriage'
          ? `data-tree-nav-marriage="${esc(node.id)}" data-role="${esc(node.entryRole || 'groom')}"`
          : `data-tree-nav-person="${esc(node.id)}" data-tree-nav-type="${esc(node.entryType || 'birth')}"`);
      const descDispId = node.personId || node.id;
      const descMemTitle = tUi('Додати фото або спогад');
      const descSearchTitle = tUi('Шукати всі записи цієї особи');
      const extraSpSuffix = state.lang === 'en' ? 'm.' : (state.lang === 'pl' ? 'śl.' : 'шл.');
      const mainCard = `
        <div class="ft-node ft-node-linked ft-node-clickable ft-tree-nav-card ${sm}" data-blood="1" ${descNavAttr} data-tree-dir="down" title="Натисніть, щоб перейти вниз до дерева цієї особи">
          <div>
            <div class="flex items-center justify-between gap-1">
              <span class="ft-role">${roleLab}</span>
              <span class="inline-flex items-center gap-1 shrink-0">
                ${node.confirmedRelation ? `<span class="px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${node.relationStatus === 'out_of_wedlock' ? 'bg-ochreLight text-ochre' : 'bg-sageLight text-sage'}">${node.relationStatus === 'out_of_wedlock' ? (state.lang === 'en' ? 'out of wedlock' : (state.lang === 'pl' ? 'poza małżeństwem' : 'поза шлюбом')) : (node.relationStatus === 'adoptive' ? (state.lang === 'en' ? 'adoptive' : (state.lang === 'pl' ? 'adopcyjni' : 'прийомні')) : (state.lang === 'en' ? 'verified' : (state.lang === 'pl' ? 'potwierdz.' : 'підтвердж.')))}</span>` : ''}
                ${Number(node.extraSpousesCount || 0) > 0 ? `<span class="px-1.5 py-0.5 rounded bg-ochreLight text-ochre text-[10.5px] font-bold" title="${esc(tUi('Відкрийте картку, щоб переглянути всі шлюби'))}">+${Number(node.extraSpousesCount)} ${extraSpSuffix}</span>` : ''}
                <span class="text-[10.5px] font-mono font-semibold text-sage">#${esc(descDispId)}</span>
              </span>
            </div>
            ${renderTreePersonNameHtml(node.name, node.surname, {
              isFemale: Boolean(node.isFemale || (sp && sp.role === 'groom')),
              husbandSurname: (sp && sp.role === 'groom' && sp.surname) ? sp.surname : '',
              maidenSurname: node.maiden_surname || '',
              marriedSurnames: node.married_surnames || '',
              compact: true
            })}
            <p class="ft-meta">${esc(node.birthDate || node.year || '?')}${node.village ? ` · ${esc((state.lang && state.lang !== 'ua') ? translitCyr(node.village, state.lang, 'village') : node.village)}` : ''}</p>
          </div>
          <div class="ft-actions justify-end">
            <button type="button" data-find-sur="${esc(node.surname || '')}" data-find-name="${esc(node.name || '')}" data-find-year="${esc(node.year || '')}" class="ft-find-person-btn ft-btn ft-btn-icon" title="${esc(descSearchTitle)}"><i data-lucide="search" class="w-3 h-3"></i></button>
            <button type="button" class="ft-add-mem-btn ft-btn ft-btn-icon" data-mem-id="${esc(descDispId)}" data-mem-name="${esc((node.name || '') + ' ' + (node.surname || ''))}" data-mem-surname="${esc(node.surname || '')}" data-mem-village="${esc(node.village || '')}" title="${esc(descMemTitle)}"><i data-lucide="camera" class="w-3 h-3"></i></button>
            <button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="person" data-err-id="${esc(descDispId)}" data-err-label="${esc(`${roleLab}: ${(node.name || '')} ${(node.surname || '')}`.trim())}" data-err-cat="Не та дитина" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button>
          </div>
        </div>
      `;

      const renderInlawCard = (spItem) => {
        const spRoleTxt = spItem.role === 'bride' ? (state.lang === 'en' ? 'Wife' : (state.lang === 'pl' ? 'Żona' : 'Дружина')) : (state.lang === 'en' ? 'Husband' : (state.lang === 'pl' ? 'Mąż' : 'Чоловік'));
        const spNav = spItem.personId
          ? `data-tree-nav-person="${esc(spItem.personId)}" data-tree-nav-type="person" data-tree-dir="down"`
          : (spItem.birthId
            ? `data-tree-nav-person="${esc(spItem.birthId)}" data-tree-nav-type="birth" data-tree-dir="down"`
            : (spItem.marriageId ? `data-tree-nav-marriage="${esc(spItem.marriageId)}" data-role="${esc(spItem.role || 'bride')}" data-tree-dir="down"` : ''));
        const spDispId = spItem.personId || spItem.birthId || '';
        const spMemId = spItem.personId || spItem.birthId || spItem.marriageId || '';
        const inlawEstPref = state.lang === 'en' ? 'est. ~' : (state.lang === 'pl' ? 'ok. ~' : 'ор. ~');
        const inlawDateTxt = spItem.birthDate || (spItem.marriageYear ? (state.lang === 'pl' ? 'śl. ' : (state.lang === 'en' ? 'm. ' : 'шл. ')) + spItem.marriageYear : (spItem.estBirthYear ? `${inlawEstPref}${spItem.estBirthYear}` : ''));
        const inlawFindTxt = state.lang === 'en' ? 'Find' : (state.lang === 'pl' ? 'Szukaj' : 'Знайти');
        return `
          <div class="ft-node ft-node-inlaw ${spNav ? 'ft-node-clickable ft-tree-nav-card' : 'ft-node-inlaw-unlinked'} ${sm}" ${spNav} ${spNav ? 'title="Натисніть, щоб перейти до картки подружжя"' : ''}>
            <div>
              <div class="flex items-center justify-between gap-1">
                <span class="ft-role text-ochre">${spRoleTxt}</span>
                ${spDispId ? `<span class="text-[10.5px] font-mono font-semibold text-ochre">#${esc(spDispId)}</span>` : ''}
              </div>
              ${renderTreePersonNameHtml(spItem.name, spItem.surname, {
                isFemale: spItem.role === 'bride',
                husbandSurname: spItem.role === 'bride' ? (node.surname || '') : '',
                maidenSurname: spItem.maiden_surname || '',
                marriedSurnames: spItem.married_surnames || '',
                compact: true
              })}
              <p class="ft-meta">${esc([inlawDateTxt, spItem.village ? ((state.lang && state.lang !== 'ua') ? translitCyr(spItem.village, state.lang, 'village') : spItem.village) : ''].filter(Boolean).join(' · '))}</p>
            </div>
            ${spNav
              ? `<div class="ft-actions justify-end"><button type="button" data-find-sur="${esc(spItem.surname || '')}" data-find-name="${esc(spItem.name || '')}" data-find-year="${esc(spItem.year || (spItem.marriageYear ? spItem.marriageYear - 23 : (node.year || '')))}" class="ft-find-person-btn ft-btn ft-btn-icon" title="${esc(descSearchTitle)}"><i data-lucide="search" class="w-3 h-3"></i></button>${spMemId ? `<button type="button" class="ft-add-mem-btn ft-btn ft-btn-icon" data-mem-id="${esc(spMemId)}" data-mem-name="${esc((spItem.name || '') + ' ' + (spItem.surname || ''))}" data-mem-surname="${esc(spItem.surname || '')}" data-mem-village="${esc(spItem.village || '')}" title="${esc(descMemTitle)}"><i data-lucide="camera" class="w-3 h-3"></i></button>` : ''}<button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="${spDispId ? 'person' : 'tree'}" data-err-id="${esc(spDispId || descDispId)}" data-err-label="${esc(`${spRoleTxt}: ${(spItem.name || '')} ${(spItem.surname || '')}`.trim())}" data-err-cat="Не той чоловік / дружина" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button></div>`
              : `<div class="ft-actions justify-between"><button type="button" data-find-sur="${esc(spItem.surname || '')}" data-find-name="${esc(spItem.name || '')}" data-find-year="${esc(spItem.estBirthYear || node.year || '')}" class="ft-find-person-btn ft-btn ft-btn-find"><i data-lucide="search" class="w-3 h-3"></i>${esc(inlawFindTxt)}${spItem.candidatesCount ? ` (${spItem.candidatesCount})` : ''}</button><button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="tree" data-err-id="${esc(descDispId)}" data-err-label="${esc(`${spRoleTxt}: ${(spItem.name || '')} ${(spItem.surname || '')}`.trim())}" data-err-cat="Не той чоловік / дружина" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button></div>`}
          </div>
        `;
      };

      const renderKidsList = (kidsArr) => kidsArr.map(ch => {
        const ep = ch.edgeProvenance || null;
        const eCls = ep && ep.level ? `ft-edge-${ep.level}` : '';
        const badge = ep ? renderEdgeBadge(ep, 'ft-edge-badge-down', {
          relType: node.isFemale ? 'mother_of' : 'father_of',
          childId: String(ch.id || ''),
          currentId: String(node.id || ''),
          label: `${ch.name || ''} ${ch.surname || ''}`.trim(),
          role: 'Дитина',
          query: `${ch.surname || ''} ${ch.name || ''}`.trim(),
          subject: `${(node.name || '') + ' ' + (node.surname || '')} → ${(ch.name || '') + ' ' + (ch.surname || '')}`.trim()
        }) : '';
        return `<div class="ft-down-col ${eCls}">${badge}${renderDescendantSubtree(ch, level + 1, maxDepth)}</div>`;
      }).join('');

      // v25.39.0: Єдине правило для ВСІХ рівнів нащадків (gen1, gen2, gen3+) із 2+ шлюбами:
      // чоловіки завжди ліворуч, дружини завжди праворуч; активний шлюб ближче, діти — строго з центру мосту активної пари.
      const multiSp = (Array.isArray(node.spouses) && node.spouses.length >= 2)
        ? node.spouses.filter(s => s && (s.name || s.surname)).slice(0, 3)
        : [];
      if (multiSp.length >= 2) {
        const kidsByKey = new Map(multiSp.map(s => [s.spouseKey, []]));
        const unassignedKids = [];
        if (hasKids) {
          for (const ch of node.children) {
            if (ch.spouseKey && kidsByKey.has(ch.spouseKey)) {
              kidsByKey.get(ch.spouseKey).push(ch);
            } else {
              unassignedKids.push(ch);
            }
          }
        }
        const spInfo = (s) => {
          const isDashed = s.relationStatus === 'marriage_not_found' || s.relationStatus === 'divorced' || s.relationStatus === 'unmarried_partners';
          const pillText = s.marriageYear ? `♡ ${s.marriageYear}` : (isDashed ? '?' : '♡');
          return { isDashed, pillText };
        };
        const nodeKey = `L${level}:${node.personId || node.id || ''}`;
        // Default active marriage: prefer confirmed marriage (non-dashed), then earliest/most children
        let defaultIdx = multiSp.findIndex(s => !spInfo(s).isDashed);
        if (defaultIdx < 0) defaultIdx = 0;
        const savedIdx = (state.treeDescSpouseIdx && Object.prototype.hasOwnProperty.call(state.treeDescSpouseIdx, nodeKey))
          ? Number(state.treeDescSpouseIdx[nodeKey])
          : defaultIdx;
        const activeSpIdx = (savedIdx >= 0 && savedIdx < multiSp.length) ? savedIdx : defaultIdx;
        const actSp = multiSp[activeSpIdx];
        const actInfo = spInfo(actSp);
        const childIsWife = Boolean(node.isFemale || multiSp.some(s => s.role === 'groom'));
        const actKids = [...(kidsByKey.get(actSp.spouseKey) || []), ...unassignedKids];
        const actBridge = `<div class="ft-mini-bridge ${actInfo.isDashed ? 'is-dashed' : ''}"><span class="ft-mini-pill">${esc(actInfo.pillText)}</span></div>`;
        const actCoupleHtml = childIsWife
          ? `<div class="ft-mini-couple">${renderInlawCard(actSp)}${actBridge}${mainCard}</div>`
          : `<div class="ft-mini-couple">${mainCard}${actBridge}${renderInlawCard(actSp)}</div>`;
        const activePairHtml = `
          <div class="ft-desc-active-pair">
            ${actCoupleHtml}
            ${actKids.length > 0 ? `
              <div class="ft-mini-stem-from-couple ${actInfo.isDashed ? 'is-dashed' : ''}"></div>
              <div class="ft-down-children">${renderKidsList(actKids)}</div>
            ` : ''}
          </div>
        `;
        const switchTitle = state.lang === 'en'
          ? 'Click to switch active marriage'
          : (state.lang === 'pl' ? 'Kliknij, aby przełączyć aktywne małżeństwo' : 'Натисніть, щоб перемкнути активний шлюб');
        const renderInactiveSpCard = (s, idx) => {
          const info = spInfo(s);
          const uKids = kidsByKey.get(s.spouseKey) || [];
          const spRoleLab = s.role === 'groom'
            ? (state.lang === 'en' ? 'Husband' : (state.lang === 'pl' ? 'Mąż' : 'Чоловік'))
            : (state.lang === 'en' ? 'Wife' : (state.lang === 'pl' ? 'Żona' : 'Дружина'));
          const spDispId = s.personId || s.birthId || '';
          const spMemId = s.personId || s.birthId || s.marriageId || '';
          const inlawEstPref = state.lang === 'en' ? 'est. ~' : (state.lang === 'pl' ? 'ok. ~' : 'ор. ~');
          const inlawDateTxt = s.birthDate || (s.marriageYear ? (state.lang === 'pl' ? 'śl. ' : (state.lang === 'en' ? 'm. ' : 'шл. ')) + s.marriageYear : (s.estBirthYear ? `${inlawEstPref}${s.estBirthYear}` : ''));
          const dispName = (state.lang && state.lang !== 'ua') ? translitCyr(`${s.name || ''} ${s.surname || ''}`.trim(), state.lang) : `${s.name || ''} ${s.surname || ''}`.trim();
          const dispVil = s.village ? ((state.lang && state.lang !== 'ua') ? translitCyr(s.village, state.lang, 'village') : s.village) : '';
          const metaStr = [inlawDateTxt, dispVil].filter(Boolean).join(' · ');
          const hasLink = Boolean(s.personId || s.birthId || s.marriageId);
          return `
            <div class="ft-desc-inactive-union">
              <div class="ft-node ft-node-inlaw ft-desc-inactive-card ${sm}" data-desc-sp-switch="${esc(nodeKey)}" data-desc-sp-idx="${idx}" title="${esc(switchTitle)}">
                <div class="flex items-center justify-between gap-1">
                  <span class="ft-role text-ochre">${esc(spRoleLab)}</span>
                  ${spDispId ? `<span class="text-[11px] font-mono font-semibold text-ochre">#${esc(spDispId)}</span>` : ''}
                </div>
                <p class="ft-name">${esc(dispName || '—')}</p>
                <p class="ft-meta">${esc(metaStr)}</p>
                <div class="ft-actions">
                  <span class="ft-desc-switch-pill">${esc(info.pillText)} ⇄</span>
                  <span class="ft-actions-btns">
                    <button type="button" data-find-sur="${esc(s.surname || '')}" data-find-name="${esc(s.name || '')}" data-find-year="${esc(s.year || (s.marriageYear ? s.marriageYear - 23 : (node.year || '')))}" class="ft-find-person-btn ft-btn ft-btn-icon" title="${esc(descSearchTitle)}"><i data-lucide="search" class="w-3 h-3"></i></button>${hasLink && spMemId ? `<button type="button" class="ft-add-mem-btn ft-btn ft-btn-icon" data-mem-id="${esc(spMemId)}" data-mem-name="${esc((s.name || '') + ' ' + (s.surname || ''))}" data-mem-surname="${esc(s.surname || '')}" data-mem-village="${esc(s.village || '')}" title="${esc(descMemTitle)}"><i data-lucide="camera" class="w-3 h-3"></i></button>` : ''}<button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="${spDispId ? 'person' : 'tree'}" data-err-id="${esc(spDispId || descDispId)}" data-err-label="${esc(`${spRoleLab}: ${(s.name || '')} ${(s.surname || '')}`.trim())}" data-err-cat="Не той чоловік / дружина" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button>
                  </span>
                </div>
              </div>
              ${uKids.length > 0 ? `
                <div class="ft-down-stem ${info.isDashed ? 'is-dashed' : ''}"></div>
                <div class="ft-down-children">${renderKidsList(uKids)}</div>
              ` : ''}
            </div>
          `;
        };
        const inactiveEntries = multiSp
          .map((s, idx) => idx === activeSpIdx ? null : renderInactiveSpCard(s, idx))
          .filter(Boolean);
        const inactiveBridges = inactiveEntries.map(() => '<div class="ft-desc-inact-bridge"></div>').join('');
        return `
          <div class="ft-down-wrap">
            <div class="ft-desc-multi-wrap">
              ${inactiveBridges}
              ${childIsWife ? inactiveEntries.join('') + activePairHtml : activePairHtml + inactiveEntries.join('')}
            </div>
          </div>
        `;
      }

      let topBlock = mainCard;
      let dropStem = hasKids ? `<div class="ft-down-stem"></div>` : '';

      if (sp) {
        const spCard = renderInlawCard(sp);
        const isDashed = sp.relationStatus === 'marriage_not_found' || sp.relationStatus === 'divorced' || sp.relationStatus === 'unmarried_partners';
        const pillText = sp.marriageYear ? `♡ ${sp.marriageYear}` : (isDashed ? '?' : '♡');
        const bridge = `<div class="ft-mini-bridge ${isDashed ? 'is-dashed' : ''}"><span class="ft-mini-pill">${esc(pillText)}</span></div>`;
        const childIsWife = node.isFemale || sp.role === 'groom';
        topBlock = childIsWife
          ? `<div class="ft-mini-couple">${spCard}${bridge}${mainCard}</div>`
          : `<div class="ft-mini-couple">${mainCard}${bridge}${spCard}</div>`;
        dropStem = hasKids ? `<div class="ft-mini-stem-from-couple ${isDashed ? 'is-dashed' : ''}"></div>` : '';
      }

      return `
        <div class="ft-down-wrap">
          ${topBlock}
          ${hasKids ? `
            ${dropStem}
            <div class="ft-down-children">
              ${renderKidsList(node.children)}
            </div>
          ` : ''}
        </div>
      `;
    }

    function closeTreeDynamicModal(id) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }

    function translateEdgeText(text, lang) {
      let s = String(text || '');
      if (!s || lang === 'ua') return s;
      const direct = (typeof tUi === 'function') ? tUi(s) : s;
      if (direct !== s) return direct;
      if (lang === 'pl') {
        s = s
          .replace(/^Батьківство підтверджено дослідником та схвалено модератором\./i, 'Ojcostwo/macierzyństwo potwierdzone przez badacza i zatwierdzone przez moderatora.')
          .replace(/^Зв['’]язок підтверджено дослідником та схвалено модератором\./i, 'Powiązanie potwierdzone przez badacza i zatwierdzone przez moderatora.')
          .replace(/^Подружній зв['’]язок підтверджено модератором/i, 'Związek małżeński potwierdzony przez moderatora')
          .replace(/^Прямий запис у книзі шлюбів/i, 'Bezpośredni wpis w księdze ślubów')
          .replace(/^Окремого запису про шлюб у базі немає — партнера визначено за записами народжень спільних дітей із перевіркою дідів\./i, 'Brak osobnego wpisu o ślubie w bazie — partnera ustalono na podstawie aktów urodzenia wspólnych dzieci z weryfikacją dziadków.')
          .replace(/^Подружній зв['’]язок визначено алгоритмічно за збігом імен та дат\./i, 'Związek małżeński ustalony algorytmicznie na podstawie zgodności imion i dat.')
          .replace(/^Збіг (\d+) б\./i, 'Zgodność $1 pkt.')
          .replace(/^Алгоритмічний збіг (\d+) б\./i, 'Algorytmiczna zgodność $1 pkt.')
          .replace(/ім['’]я батька/gi, 'imię ojca')
          .replace(/дівоче прізв\. матері/gi, 'panieńskie nazw. matki')
          .replace(/ім['’]я матері/gi, 'imię matki')
          .replace(/село/gi, 'wieś')
          .replace(/вік батьківства/gi, 'wiek rodzicielstwa')
          .replace(/Імена батьків і дідів узгоджуються з метрикою\./gi, 'Imiona rodziców i dziadków zgadzają się z metryką.')
          .replace(/Рекомендується звірити номер будинку на скані\./gi, 'Zaleca się sprawdzenie numeru domu na skanie.')
          .replace(/Ім['’]я взято з акта народження дитини, але окрему картку народження в базі не прив['’]язано\./gi, 'Imię pobrano z aktu urodzenia dziecka, ale osobna karta urodzenia nie jest powiązana.')
          .replace(/Ім['’]я взято із запису про шлюб, але окрему картку народження в базі не прив['’]язано\./gi, 'Imię pobrano z aktu ślubu, ale osobna karta urodzenia nie jest powiązana.')
          .replace(/У записі народження дитини збігаються імена обох батьків та дівоче прізвище матері\./gi, 'W akcie urodzenia dziecka zgadzają się imiona obojga rodziców i panieńskie nazwisko matki.')
          .replace(/У записі народження дитини збігаються обидва батьки з підтвердженої шлюбної пари\./gi, 'W akcie urodzenia dziecka zgadzają się oboje rodzice z potwierdzonego małżeństwa.')
          .replace(/Дитину підтягнуто за збігом імен батьків і дідів у таблиці народжень — варто звірити номер будинку на скані\./gi, 'Dziecko dopasowano według zgodności imion rodziców i dziadków — warto sprawdzić numer domu na skanie.')
          .replace(/^Батько:/i, 'Ojciec:')
          .replace(/^Мати:/i, 'Matka:')
          .replace(/^Подружжя:/i, 'Małżeństwo:')
          .replace(/^Дитина:/i, 'Dziecko:')
          .replace(/^Дід \(по батьку\):/i, 'Dziadek (ze str. ojca):')
          .replace(/^Баба \(по батьку\):/i, 'Babka (ze str. ojca):')
          .replace(/^Дід \(по матері\):/i, 'Dziadek (ze str. matki):')
          .replace(/^Баба \(по матері\):/i, 'Babka (ze str. matki):')
          .replace(/^Прадід:/i, 'Pradziadek:')
          .replace(/^Прабаба:/i, 'Prababka:')
          .replace(/^Автоматично підтверджено: збіг (?:обох )?батьків та діда\/баби \(([^)]+)\) у метриці народження\./i, (_, nms) => `Potwierdzone automatycznie: zgodność rodziców oraz dziadków (${(typeof translitCyr === 'function' ? translitCyr(nms.replace(/\s+і\s+/g, ' i '), 'pl') : nms)}) w akcie urodzenia.`)
          .replace(/^Автоматично підтверджено: шлюб(?: (\d+) р\.)?, збіг обох батьків і буд\. №([^.]+)\./i, (_, yr, hs) => `Potwierdzone automatycznie: ślub${yr ? ' ' + yr + ' r.' : ''}, zgodność obojga rodziców i dom nr ${hs}.`)
          .replace(/^Автоматично підтверджено: шлюб (\d+) р\., збіг обох батьків і відсутність пар-тезок у базі \(±25 р\.\)\./i, 'Potwierdzone automatycznie: ślub $1 r., zgodność obojga rodziców i brak par imienników w bazie (±25 lat).')
          .replace(/^Автоматично підтверджено: спільний буд\. №(\S+) та повний збіг обох батьків із підтвердженою дитиною цієї пари\./i, 'Potwierdzone automatycznie: wspólny dom nr $1 i pełna zgodność obojga rodziców z potwierdzonym dzieckiem tej pary.')
          .replace(/^Автоматичне підтвердження заблоковано:\s*(.+)\./i, (_, reason) => {
            let r = reason
              .replace(/вік матері (\d+) р\./gi, 'wiek matki $1 l.')
              .replace(/вік батька (\d+) р\./gi, 'wiek ojca $1 l.')
              .replace(/мати померла \((\d+)\) до народження \((\d+)\)/gi, 'matka zmarła ($1) przed urodzeniem ($2)')
              .replace(/батько помер \((\d+)\) до народження \((\d+)\)/gi, 'ojciec zmarł ($1) przed urodzeniem ($2)')
              .replace(/розбіжність дідів \(([^)]+)\)/gi, (_, x) => `rozbieżność dziadków (${typeof translitCyr === 'function' ? translitCyr(x, 'pl') : x})`)
              .replace(/розбіжність дівочого прізвища баби \(([^)]+)\)/gi, (_, x) => `rozbieżność panieńskiego nazwiska babki (${typeof translitCyr === 'function' ? translitCyr(x, 'pl') : x})`);
            return `Automatyczne potwierdzenie zablokowane: ${r}.`;
          })
          .replace(/^Дитину підтягнуто алгоритмічно — варто перевірити запис\./i, 'Dziecko dopasowane algorytmicznie — warto sprawdzić wpis.')
          .replace(/^У метриці не вказано дівоче прізвище матері — варто перевірити скан\./i, 'W metryce brak panieńskiego nazwiska matki — warto sprawdzić skan.')
          .replace(/^У базі є можливі тезки або інший номер будинку — варто звірити запис\./i, 'W bazie są możliwi imiennicy lub inny numer domu — warto zweryfikować wpis.')
          .replace(/^Окремого запису про шлюб і збігу дідів не знайдено — ймовірний автозбіг за іменами батьків\./i, 'Nie znaleziono osobnego aktu ślubu ani zgodności dziadków — prawdopodobne dopasowanie po imionach rodziców.')
          .replace(/^Автозбіг за батьками у таблиці народжень — варто звірити номер будинку на скані\./i, 'Automatyczne dopasowanie po rodzicach w księdze urodzeń — warto sprawdzić numer domu na skanie.')
          .replace(/Батько \(([^)]+)\):/g, (_, nm) => `Ojciec (${typeof translitCyr === 'function' ? translitCyr(nm, 'pl') : nm}):`)
          .replace(/Мати \(([^)]+)\):/g, (_, nm) => `Matka (${typeof translitCyr === 'function' ? translitCyr(nm, 'pl') : nm}):`)
          .replace(/підтверджено по 3 поколіннях/g, 'potwierdzone w 3 pokoleniach')
          .replace(/з метрики шлюбу\/народження/g, 'z metryki ślubu/urodzenia')
          .replace(/алгоритмічний збіг/g, 'dopasowanie algorytmiczne')
          .replace(/без картки в базі/g, 'brak karty w bazie');
      } else if (lang === 'en') {
        s = s
          .replace(/^Батьківство підтверджено дослідником та схвалено модератором\./i, 'Parentage confirmed by a researcher and approved by a moderator.')
          .replace(/^Зв['’]язок підтверджено дослідником та схвалено модератором\./i, 'Connection confirmed by a researcher and approved by a moderator.')
          .replace(/^Подружній зв['’]язок підтверджено модератором/i, 'Marriage connection confirmed by a moderator')
          .replace(/^Прямий запис у книзі шлюбів/i, 'Direct entry in the marriage register')
          .replace(/^Окремого запису про шлюб у базі немає — партнера визначено за записами народжень спільних дітей із перевіркою дідів\./i, 'No separate marriage record found in the database — partner inferred from birth records of shared children with grandparent verification.')
          .replace(/^Подружній зв['’]язок визначено алгоритмічно за збігом імен та дат\./i, 'Marriage inferred algorithmically by matching names and dates.')
          .replace(/^Збіг (\d+) б\./i, 'Match score $1 pts.')
          .replace(/^Алгоритмічний збіг (\d+) б\./i, 'Algorithmic match $1 pts.')
          .replace(/ім['’]я батька/gi, "father's name")
          .replace(/дівоче прізв\. матері/gi, "mother's maiden name")
          .replace(/ім['’]я матері/gi, "mother's name")
          .replace(/село/gi, 'village')
          .replace(/вік батьківства/gi, 'parental age gap')
          .replace(/Імена батьків і дідів узгоджуються з метрикою\./gi, 'Names of parents and grandparents match the register.')
          .replace(/Рекомендується звірити номер будинку на скані\./gi, 'Please verify the house number on the original scan.')
          .replace(/Ім['’]я взято з акта народження дитини, але окрему картку народження в базі не прив['’]язано\./gi, 'Name taken from the child’s birth record, without a linked birth record of their own.')
          .replace(/Ім['’]я взято із запису про шлюб, але окрему картку народження в базі не прив['’]язано\./gi, 'Name taken from the marriage record, without a linked birth record of their own.')
          .replace(/У записі народження дитини збігаються імена обох батьків та дівоче прізвище матері\./gi, "The child's birth record matches both parents' names and the mother's maiden surname.")
          .replace(/У записі народження дитини збігаються обидва батьки з підтвердженої шлюбної пари\./gi, "The child's birth record matches both parents from the confirmed couple.")
          .replace(/Дитину підтягнуто за збігом імен батьків і дідів у таблиці народжень — варто звірити номер будинку на скані\./gi, 'Child matched by parents and grandparents in the birth table — please verify the house number on the scan.')
          .replace(/^Батько:/i, 'Father:')
          .replace(/^Мати:/i, 'Mother:')
          .replace(/^Подружжя:/i, 'Couple:')
          .replace(/^Дитина:/i, 'Child:')
          .replace(/^Дід \(по батьку\):/i, 'Paternal grandfather:')
          .replace(/^Баба \(по батьку\):/i, 'Paternal grandmother:')
          .replace(/^Дід \(по матері\):/i, 'Maternal grandfather:')
          .replace(/^Баба \(по матері\):/i, 'Maternal grandmother:')
          .replace(/^Прадід:/i, 'Great-grandfather:')
          .replace(/^Прабаба:/i, 'Great-grandmother:')
          .replace(/^Автоматично підтверджено: збіг (?:обох )?батьків та діда\/баби \(([^)]+)\) у метриці народження\./i, (_, nms) => `Auto-verified: parents and grandparents (${(typeof translitCyr === 'function' ? translitCyr(nms.replace(/\s+і\s+/g, ' and '), 'en') : nms)}) match the birth register.`)
          .replace(/^Автоматично підтверджено: шлюб(?: (\d+) р\.)?, збіг обох батьків і буд\. №([^.]+)\./i, (_, yr, hs) => `Auto-verified: marriage${yr ? ' (' + yr + ')' : ''}, both parents and house #${hs} match.`)
          .replace(/^Автоматично підтверджено: шлюб (\d+) р\., збіг обох батьків і відсутність пар-тезок у базі \(±25 р\.\)\./i, 'Auto-verified: $1 marriage, both parents match, and no homonym couples in the database (±25 yrs).')
          .replace(/^Автоматично підтверджено: спільний буд\. №(\S+) та повний збіг обох батьків із підтвердженою дитиною цієї пари\./i, 'Auto-verified: shared house #$1 and full match of both parents with a verified child of this couple.')
          .replace(/^Автоматичне підтвердження заблоковано:\s*(.+)\./i, (_, reason) => {
            let r = reason
              .replace(/вік матері (\d+) р\./gi, "mother's age $1 yrs")
              .replace(/вік батька (\d+) р\./gi, "father's age $1 yrs")
              .replace(/мати померла \((\d+)\) до народження \((\d+)\)/gi, 'mother died ($1) before birth ($2)')
              .replace(/батько помер \((\d+)\) до народження \((\d+)\)/gi, 'father died ($1) before birth ($2)')
              .replace(/розбіжність дідів \(([^)]+)\)/gi, (_, x) => `grandparent mismatch (${typeof translitCyr === 'function' ? translitCyr(x, 'en') : x})`)
              .replace(/розбіжність дівочого прізвища баби \(([^)]+)\)/gi, (_, x) => `grandmother maiden surname mismatch (${typeof translitCyr === 'function' ? translitCyr(x, 'en') : x})`);
            return `Auto-verification blocked: ${r}.`;
          })
          .replace(/^Дитину підтягнуто алгоритмічно — варто перевірити запис\./i, 'Child matched algorithmically — please verify the record.')
          .replace(/^У метриці не вказано дівоче прізвище матері — варто перевірити скан\./i, "Mother's maiden surname is missing in the birth record — please check the scan.")
          .replace(/^У базі є можливі тезки або інший номер будинку — варто звірити запис\./i, 'Possible homonym couples or different house number in the database — please verify the record.')
          .replace(/^Окремого запису про шлюб і збігу дідів не знайдено — ймовірний автозбіг за іменами батьків\./i, 'No separate marriage record or grandparent match found — probable match by parent names.')
          .replace(/^Автозбіг за батьками у таблиці народжень — варто звірити номер будинку на скані\./i, 'Algorithmic match by parents in the birth register — please verify the house number on the scan.')
          .replace(/Батько \(([^)]+)\):/g, (_, nm) => `Father (${typeof translitCyr === 'function' ? translitCyr(nm, 'en') : nm}):`)
          .replace(/Мати \(([^)]+)\):/g, (_, nm) => `Mother (${typeof translitCyr === 'function' ? translitCyr(nm, 'en') : nm}):`)
          .replace(/підтверджено по 3 поколіннях/g, 'verified across 3 generations')
          .replace(/з метрики шлюбу\/народження/g, 'from marriage/birth record')
          .replace(/алгоритмічний збіг/g, 'algorithmic match')
          .replace(/без картки в базі/g, 'no card in database');
      }
      if (/[А-Яа-яІіЇїЄєҐґ]/.test(s) && typeof translitCyr === 'function') s = translitCyr(s, lang);
      return s;
    }

    function openEdgeInfoModal(prov, editCtx) {
      closeTreeDynamicModal('ft-edge-info-modal');
      const lang = state.lang || 'ua';
      const lvl = prov.level || 'auto';
      const labelTr = translateEdgeText(prov.label || 'Зв’язок', lang);
      const subjTr = prov.subject ? translateEdgeText(prov.subject, lang) : '';
      const detailTr = translateEdgeText(prov.detail || '', lang);
      const div = document.createElement('div');
      div.id = 'ft-edge-info-modal';
      div.className = 'ft-modal-bg';
      div.innerHTML = `
        <div class="ft-modal-box" style="max-width:460px;">
          <div class="flex items-center justify-between px-4 py-3 border-b border-borderwarm bg-white rounded-t-2xl">
            <div class="flex items-center gap-2 min-w-0">
              <span class="ft-ep-${esc(lvl)} inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0">${esc(prov.code || 'i')}</span>
              <h3 class="font-serif text-sm font-bold text-ink truncate">${esc(labelTr)}</h3>
            </div>
            <button type="button" aria-label="Закрити" id="ft-eim-close" class="w-8 h-8 rounded-lg border border-borderwarm bg-white text-muted hover:text-ink text-lg leading-none">&times;</button>
          </div>
          <div class="p-4 space-y-2 text-xs leading-relaxed">
            ${subjTr ? `<div class="font-semibold text-ink">${esc(subjTr)}</div>` : ''}
            <div class="text-muted">${esc(detailTr)}</div>
          </div>
          <div class="flex items-center justify-end gap-2 px-4 py-3 border-t border-borderwarm bg-parchment/60 rounded-b-2xl">
            <button type="button" id="ft-eim-ok" class="px-3 py-1.5 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-ink">${esc(tUi('Закрити'))}</button>
            <button type="button" id="ft-eim-report" class="px-3.5 py-1.5 rounded-lg bg-burgundy text-white text-xs font-semibold inline-flex items-center gap-1.5"><i data-lucide="flag" class="w-3.5 h-3.5"></i>${esc(tUi('Повідомити про помилку'))}</button>
          </div>
        </div>
      `;
      document.body.appendChild(div);
      if (typeof lucide !== 'undefined') lucide.createIcons();
      div.addEventListener('click', e => { if (e.target === div) closeTreeDynamicModal('ft-edge-info-modal'); });
      document.getElementById('ft-eim-close')?.addEventListener('click', () => closeTreeDynamicModal('ft-edge-info-modal'));
      document.getElementById('ft-eim-ok')?.addEventListener('click', () => closeTreeDynamicModal('ft-edge-info-modal'));
      document.getElementById('ft-eim-report')?.addEventListener('click', () => {
        closeTreeDynamicModal('ft-edge-info-modal');
        if (typeof openReportModal === 'function') {
          openReportModal({
            entryType: 'tree',
            entryId: String(state.treeData?.root?.personId || state.treeData?.root?.id || ''),
            personLabel: prov.subject || labelTr || 'Зв’язок у дереві',
            defaultCategory: "Помилковий зв'язок у дереві",
            pageUrl: window.location.href
          });
        }
      });
    }

    function openTreeHowModal() {
      closeTreeDynamicModal('ft-how-modal');
      const _hl = state.lang || 'ua';
      const H = _hl === 'en' ? {
        title: 'How the Family Tree is Built on the Portal',
        close: 'Close',
        intro: 'The tree is generated automatically from indexed parish registers of Kamianka Voloska and its hamlets, combining <strong>three levels of certainty</strong>:',
        l1t: '1. Direct facts from a single record',
        l1p: 'Names of parents, grandparents, and grandmothers’ maiden surnames come directly from the person’s birth record, while spouses come from marriage records.',
        l2t: '2. Verified links (moderated)',
        l2p: 'Researcher refinements approved by a moderator have the highest priority and override automatic estimates.',
        l3t: '3. Algorithmic matching (needs verification)',
        l3p: 'To link an ancestor or spouse to their own birth card, the algorithm scores candidates within a 14–58 year age window:',
        s1: 'Father’s name', s2: 'Mother’s surname', s3: 'Mother’s name', s4: 'Village / hamlet', s5: 'Typical age', s6: 'Match threshold',
        l3p2: 'If confidence is low or two namesakes exist, the system does not guess and shows a dashed card with a “Find” button. A dashed line between spouses means no marriage record exists yet and the partner was inferred from shared children.',
        warn: '<strong>What to watch for:</strong> full namesakes in the same village, remarriages of widowers/widows, and missing archive years. For final verification, open the <em>“Timeline & Full Records”</em> tab and compare the original scan and house number.',
        foot: 'Spotted an inaccuracy? Click the flag icon on any card to report an error.',
        ok: 'Got it'
      } : (_hl === 'pl' ? {
        title: 'Jak budowane jest drzewo rodzinne na portalu',
        close: 'Zamknij',
        intro: 'Drzewo powstaje automatycznie na podstawie zindeksowanych ksiąg metrykalnych Kamionki Wołoskiej i przysiółków, łącząc <strong>trzy poziomy pewności</strong>:',
        l1t: '1. Bezpośrednie fakty z jednego aktu',
        l1p: 'Imiona rodziców, dziadków oraz nazwiska panieńskie babć pochodzą wprost z aktu urodzenia danej osoby, a para małżeńska — z aktu ślubu.',
        l2t: '2. Potwierdzone powiązania (moderacja)',
        l2p: 'Uzupełnienia badaczy zatwierdzone przez moderatora mają najwyższy priorytet i zastępują automatyczne dopasowania.',
        l3t: '3. Dopasowanie algorytmiczne (wymaga weryfikacji)',
        l3p: 'Aby powiązać przodka lub małżonka z jego kartą urodzenia, algorytm ocenia kandydatów w przedziale wieku 14–58 lat:',
        s1: 'Imię ojca', s2: 'Nazwisko matki', s3: 'Imię matki', s4: 'Wieś / przysiółek', s5: 'Typowy wiek', s6: 'Próg zgodności',
        l3p2: 'Gdy brakuje pewności lub istnieje dwóch imienników, system nie zgaduje, lecz pokazuje przerywaną kartę z przyciskiem „Znajdź”. Przerywana linia między małżonkami oznacza brak aktu ślubu w bazie (partner wywnioskowany ze wspólnych dzieci).',
        warn: '<strong>Na co zwracać uwagę:</strong> pełnych imienników w tej samej wsi, powtórne śluby wdowców/wdów oraz brakujące roczniki w archiwum. Dla ostatecznej pewności otwórz zakładkę <em>„Chronologia i pełne dokumenty”</em> i porównaj skan metryki oraz numer domu.',
        foot: 'Zauważyłeś błąd? Kliknij ikonę flagi na karcie, aby zgłosić poprawkę.',
        ok: 'Rozumiem'
      } : {
        title: 'Як будується родинне дерево на порталі',
        close: 'Закрити',
        intro: 'Дерево формується автоматично з проіндексованих метричних книг Кам’янки Волоської та присілків і поєднує <strong>три рівні достовірності</strong>:',
        l1t: '1. Прямі факти з одного запису',
        l1p: 'Імена батьків, дідів та дівочі прізвища бабів беруться безпосередньо з акта народження поточної особи, а шлюбна пара — з акта шлюбу.',
        l2t: '2. Підтверджені зв’язки (модерація)',
        l2p: 'Уточнення дослідників, що пройшли перевірку модератора, мають найвищий пріоритет і замінюють автоматичні припущення.',
        l3t: '3. Алгоритмічне зіставлення (потрібна перевірка)',
        l3p: 'Щоб прив’язати предка чи партнера до його власної картки народження, алгоритм оцінює кандидатів у віковому вікні 14–58 років за балами:',
        s1: 'Ім’я батька', s2: 'Прізв. матері', s3: 'Ім’я матері', s4: 'Село / присілок', s5: 'Типовий вік', s6: 'Поріг збігу',
        l3p2: 'Якщо впевненості бракує або є два схожі тезки, система не вгадує, а залишає пунктирну картку з кнопкою «Знайти». Пунктирна лінія між подружжям означає, що запису про шлюб у базі немає і партнера виведено за спільними дітьми.',
        warn: '<strong>На що звертати увагу:</strong> повні тезки в одному селі, повторні шлюби вдівців та пропущені роки в архіві. Для остаточної перевірки відкривайте вкладку <em>«Хронологія та повні документи»</em> та звіряйте скан метрики й номер будинку.',
        foot: 'Помітили неточність? Натисніть кнопку з прапорцем на картці, щоб повідомити про помилку.',
        ok: 'Зрозуміло'
      });
      const div = document.createElement('div');
      div.id = 'ft-how-modal';
      div.className = 'ft-modal-bg';
      div.innerHTML = `
        <div class="ft-modal-box">
          <div class="flex items-center justify-between px-5 py-3.5 border-b border-borderwarm sticky top-0 bg-white z-10">
            <h3 class="font-serif text-base font-bold text-ink">${H.title}</h3>
            <button type="button" aria-label="${H.close}" id="ft-how-close" class="w-8 h-8 rounded-lg border border-borderwarm bg-white text-muted hover:text-ink hover:bg-parchment text-lg leading-none">&times;</button>
          </div>
          <div class="p-5 space-y-3 text-sm text-ink">
            <p class="text-muted text-[13px] leading-relaxed">${H.intro}</p>
            <div class="rounded-xl border border-borderwarm bg-parchment/50 p-3 space-y-1">
              <div class="text-xs font-bold text-sage">${H.l1t}</div>
              <p class="text-xs text-muted leading-relaxed">${H.l1p}</p>
            </div>
            <div class="rounded-xl border border-borderwarm bg-parchment/50 p-3 space-y-1">
              <div class="text-xs font-bold text-sage">${H.l2t}</div>
              <p class="text-xs text-muted leading-relaxed">${H.l2p}</p>
            </div>
            <div class="rounded-xl border border-borderwarm bg-parchment/50 p-3 space-y-2">
              <div class="text-xs font-bold text-ochre">${H.l3t}</div>
              <p class="text-xs text-muted leading-relaxed">${H.l3p}</p>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11.5px]">
                <div class="bg-white border border-borderwarm rounded-lg px-2.5 py-1.5 flex justify-between"><span>${H.s1}</span><strong class="text-sage">+50</strong></div>
                <div class="bg-white border border-borderwarm rounded-lg px-2.5 py-1.5 flex justify-between"><span>${H.s2}</span><strong class="text-sage">+45</strong></div>
                <div class="bg-white border border-borderwarm rounded-lg px-2.5 py-1.5 flex justify-between"><span>${H.s3}</span><strong class="text-sage">+25</strong></div>
                <div class="bg-white border border-borderwarm rounded-lg px-2.5 py-1.5 flex justify-between"><span>${H.s4}</span><strong class="text-sage">+12</strong></div>
                <div class="bg-white border border-borderwarm rounded-lg px-2.5 py-1.5 flex justify-between"><span>${H.s5}</span><strong class="text-sage">+10</strong></div>
                <div class="bg-white border border-borderwarm rounded-lg px-2.5 py-1.5 flex justify-between"><span>${H.s6}</span><strong class="text-burgundy">&ge; 70</strong></div>
              </div>
              <p class="text-xs text-muted leading-relaxed">${H.l3p2}</p>
            </div>
            <div class="rounded-xl border border-[#ECC6CA] bg-[#FDF3F3] p-3 text-xs text-burgundy leading-relaxed">${H.warn}</div>
          </div>
          <div class="flex items-center justify-between gap-2 px-5 py-3 border-t border-borderwarm bg-parchment/60 rounded-b-2xl">
            <span class="text-[11.5px] text-muted">${H.foot}</span>
            <button type="button" id="ft-how-ok" class="px-4 py-1.5 rounded-lg bg-burgundy text-white text-xs font-semibold hover:opacity-90">${H.ok}</button>
          </div>
        </div>
      `;
      document.body.appendChild(div);
      div.addEventListener('click', e => { if (e.target === div) closeTreeDynamicModal('ft-how-modal'); });
      document.getElementById('ft-how-close')?.addEventListener('click', () => closeTreeDynamicModal('ft-how-modal'));
      document.getElementById('ft-how-ok')?.addEventListener('click', () => closeTreeDynamicModal('ft-how-modal'));
      if ((state.lang || 'ua') !== 'ua' && typeof applyStaticI18n === 'function') applyStaticI18n(div);
    }

    function openTreeEditModal(ctx) {
      closeTreeDynamicModal('ft-edit-modal');
      const isSpouse = ctx.relType === 'spouse_of' || ctx.relType === 'partner_of';
      const hasBothIds = !!(ctx.childId && ctx.currentId);
      let activeTab = hasBothIds ? 'confirm' : 'replace';
      let selectedCand = null;
      let searchTimer = null;
      const isLoggedIn = !!(state.auth && state.auth.user);

      const div = document.createElement('div');
      div.id = 'ft-edit-modal';
      div.className = 'ft-modal-bg';
      div.innerHTML = `
        <div class="ft-modal-box">
          <div class="flex items-center justify-between px-5 py-3.5 border-b border-borderwarm sticky top-0 bg-white z-10">
            <h3 class="font-serif text-base font-bold text-ink">Уточнити зв’язок у дереві</h3>
            <button type="button" aria-label="Закрити" id="ft-edit-close" class="w-8 h-8 rounded-lg border border-borderwarm bg-white text-muted hover:text-ink hover:bg-parchment text-lg leading-none">&times;</button>
          </div>
          <div class="p-5 space-y-3.5 text-sm">
            <div class="rounded-xl border border-borderwarm bg-parchment/60 px-3.5 py-2.5 text-xs">
              <div class="text-muted">${esc(tUi(ctx.role || 'Елемент дерева'))}</div>
              <div class="font-bold text-ink text-sm mt-0.5">${esc((state.lang || 'ua') !== 'ua' && typeof translitCyr === 'function' ? translitCyr(ctx.label || '', state.lang) : (ctx.label || tUi('Без прив’язки')))}${(ctx.role === 'Дитина' ? ctx.childId : ctx.currentId) ? ` <span class="font-mono text-sage text-xs">#${esc(ctx.role === 'Дитина' ? ctx.childId : ctx.currentId)}</span>` : ''}</div>
            </div>
            ${ctx.epDetail ? `
              <div class="rounded-xl border border-borderwarm bg-white px-3.5 py-2.5 text-xs flex items-start gap-2.5">
                <span class="ft-ep-${esc(ctx.epLevel || 'auto')} inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold shrink-0 mt-0.5">${esc(ctx.epCode || 'i')}</span>
                <div class="min-w-0 space-y-0.5">
                  <div class="font-bold text-ink">${esc(translateEdgeText(ctx.epLabel || 'Джерело зв’язку', state.lang || 'ua'))}</div>
                  <div class="text-muted leading-relaxed">${esc(translateEdgeText(ctx.epDetail, state.lang || 'ua'))}</div>
                </div>
              </div>
            ` : ''}

            <div class="grid grid-cols-3 gap-2">
              <button type="button" data-ft-tab="confirm" class="ft-edit-tab px-2.5 py-2 rounded-xl border text-xs font-semibold text-center ${activeTab === 'confirm' ? 'border-burgundy bg-[#FDF3F3] text-burgundy' : 'border-borderwarm bg-parchment/40 text-ink'} ${!hasBothIds ? 'opacity-50' : ''}" ${!hasBothIds ? 'disabled title="Спочатку оберіть картку в базі"' : ''}>
                Підтвердити
                <span class="block text-[10.5px] font-normal text-muted mt-0.5">Зв’язок вірний</span>
              </button>
              <button type="button" data-ft-tab="replace" class="ft-edit-tab px-2.5 py-2 rounded-xl border text-xs font-semibold text-center ${activeTab === 'replace' ? 'border-burgundy bg-[#FDF3F3] text-burgundy' : 'border-borderwarm bg-parchment/40 text-ink'}">
                Замінити картку
                <span class="block text-[10.5px] font-normal text-muted mt-0.5">Інший тезка</span>
              </button>
              <button type="button" data-ft-tab="report" class="ft-edit-tab px-2.5 py-2 rounded-xl border text-xs font-semibold text-center ${activeTab === 'report' ? 'border-burgundy bg-[#FDF3F3] text-burgundy' : 'border-borderwarm bg-parchment/40 text-ink'}">
                Помилка
                <span class="block text-[10.5px] font-normal text-muted mt-0.5">Відв’язати</span>
              </button>
            </div>

            <div id="ft-pane-confirm" class="${activeTab === 'confirm' ? '' : 'hidden'} space-y-2.5">
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Статус зв’язку</label>
                <select id="ft-edit-status" class="w-full rounded-lg border border-borderwarm px-3 py-2 text-xs bg-white">
                  ${isSpouse ? `
                    <option value="married">Офіційний шлюб (підтверджено)</option>
                    <option value="unmarried_partners">Спільні діти (шлюб не знайдено)</option>
                    <option value="widowed">Овдовіння / повторний шлюб</option>
                    <option value="divorced">Розлучені</option>
                  ` : `
                    <option value="biological">Біологічні батьки (підтверджено)</option>
                    <option value="out_of_wedlock">Поза шлюбом</option>
                    <option value="adoptive">Прийомні / опікуни</option>
                  `}
                </select>
              </div>
              ${isSpouse ? `
                <div>
                  <label class="block text-xs font-semibold text-muted mb-1">Рік шлюбу (необов’язково)</label>
                  <input id="ft-edit-year" type="text" value="${esc(ctx.eventYear || '')}" placeholder="Наприклад: 1872" class="w-full rounded-lg border border-borderwarm px-3 py-2 text-xs bg-white" />
                </div>
              ` : ''}
            </div>

            <div id="ft-pane-replace" class="${activeTab === 'replace' ? '' : 'hidden'} space-y-2">
              <div>
                <label class="block text-xs font-semibold text-muted mb-1">Пошук правильної картки в базі народжень (прізвище, ім’я або #ID)</label>
                <input id="ft-edit-search" type="text" value="${esc((state.lang || 'ua') !== 'ua' && typeof translitCyr === 'function' && ctx.query ? translitCyr(ctx.query, state.lang) : (ctx.query || ''))}" placeholder="Наприклад: Місінський Петро або #24830" class="w-full rounded-lg border border-borderwarm px-3 py-2 text-xs bg-white" />
              </div>
              <div id="ft-edit-candidates" class="space-y-1.5 max-h-48 overflow-y-auto pr-1 text-xs text-muted">Пошук кандидатів...</div>
            </div>

            <div class="space-y-2">
              <div>
                <label class="block text-xs font-semibold text-muted mb-1" id="ft-edit-note-label">${activeTab === 'report' ? 'Опишіть помилку (обов’язково)' : 'Коментар або джерело / скан (необов’язково)'}</label>
                <textarea id="ft-edit-note" rows="2" placeholder="Наприклад: збігається номер будинку №230 та ім’я діда в метриці" class="w-full rounded-lg border border-borderwarm px-3 py-2 text-xs bg-white"></textarea>
              </div>
              ${!isLoggedIn ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input id="ft-edit-guest-name" type="text" placeholder="Ваше ім’я (необов’язково)" class="w-full rounded-lg border border-borderwarm px-3 py-1.5 text-xs bg-white" />
                  <input id="ft-edit-guest-email" type="email" placeholder="Email для зворотного зв’язку" class="w-full rounded-lg border border-borderwarm px-3 py-1.5 text-xs bg-white" />
                </div>
              ` : ''}
            </div>

            <div id="ft-edit-msg" class="hidden rounded-lg px-3 py-2 text-xs font-semibold"></div>
          </div>
          <div class="flex items-center justify-between gap-2 px-5 py-3 border-t border-borderwarm bg-parchment/60 rounded-b-2xl">
            <span class="text-[11px] text-muted">Після перевірки модератором дерево оновиться для всіх.</span>
            <div class="flex items-center gap-2">
              <button type="button" id="ft-edit-cancel" class="px-3 py-1.5 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-ink hover:bg-parchment">Скасувати</button>
              <button type="button" id="ft-edit-submit" class="px-4 py-1.5 rounded-lg bg-burgundy text-white text-xs font-semibold hover:opacity-90">Надіслати</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(div);
      if ((state.lang || 'ua') !== 'ua' && typeof applyStaticI18n === 'function') applyStaticI18n(div);

      const showMsg = (txt, isErr = false) => {
        const m = document.getElementById('ft-edit-msg');
        if (!m) return;
        m.textContent = txt;
        m.className = `rounded-lg px-3 py-2 text-xs font-semibold ${isErr ? 'bg-[#FDF3F3] text-burgundy border border-[#ECC6CA]' : 'bg-sageLight text-sage border border-[#C7E2D4]'}`;
      };

      const loadCandidates = async (q) => {
        const box = document.getElementById('ft-edit-candidates');
        if (!box) return;
        const clean = String(q || '').trim();
        if (!clean) { box.innerHTML = '<div class="py-2 text-muted">Введіть прізвище, ім’я або ID картки.</div>'; return; }
        box.innerHTML = '<div class="py-2 text-muted">Шукаємо в базі народжень...</div>';
        try {
          const data = await apiGet(`person/relations/candidates?q=${encodeURIComponent(clean)}&role=${encodeURIComponent(ctx.relType || '')}`);
          const items = data.items || [];
          if (!items.length) {
            box.innerHTML = '<div class="py-2 text-muted">Нічого не знайдено. Спробуйте лише прізвище або #ID.</div>';
            return;
          }
          const _cL = state.lang || 'ua';
          const _tF = _cL === 'pl' ? 'o' : (_cL === 'en' ? 'f' : 'б');
          const _tM = _cL === 'pl' ? 'm' : (_cL === 'en' ? 'm' : 'м');
          const _tH = _cL === 'pl' ? 'dom nr ' : (_cL === 'en' ? 'house #' : 'буд. №');
          const _tr = (v, kind) => (_cL !== 'ua' && typeof translitCyr === 'function' && v) ? translitCyr(v, _cL, kind) : (v || '');
          box.innerHTML = items.map(c => {
            const isSel = selectedCand && String(selectedCand.id) === String(c.id);
            const fName = _tr(c.father_name, 'name');
            const mName = [_tr(c.mother_name, 'name'), _tr(c.mother_maiden, 'surname')].filter(Boolean).join(' ');
            const parents = [fName ? `${_tF}: ${fName}` : '', mName ? `${_tM}: ${mName}` : ''].filter(Boolean).join(', ');
            const meta = [c.birth_date || c.year || '?', _tr(c.village, 'village'), c.house ? `${_tH}${c.house}` : '', parents].filter(Boolean).join(' · ');
            const dispName = [_tr(c.name, 'name'), _tr(c.surname, 'surname')].filter(Boolean).join(' ');
            return `
              <div class="ft-cand-item ${isSel ? 'is-selected' : ''}" data-cand-id="${esc(c.id)}" data-cand-label="${esc((c.name || '') + ' ' + (c.surname || ''))}">
                <div class="min-w-0">
                  <div class="font-bold text-ink truncate">${esc(dispName)} <span class="font-mono text-sage text-[11px]">#${esc(c.id)}</span></div>
                  <div class="text-[11px] text-muted truncate">${esc(meta)}</div>
                </div>
                <span class="text-[11px] font-semibold shrink-0 ${isSel ? 'text-sage' : 'text-muted'}">${isSel ? esc(tUi('Обрано ✓')) : esc(tUi('Обрати'))}</span>
              </div>
            `;
          }).join('');
          box.querySelectorAll('.ft-cand-item').forEach(el => el.addEventListener('click', () => {
            selectedCand = { id: el.dataset.candId, label: el.dataset.candLabel };
            box.querySelectorAll('.ft-cand-item').forEach(x => {
              const sel = x.dataset.candId === selectedCand.id;
              x.classList.toggle('is-selected', sel);
              const sp = x.querySelector('span:last-child');
              if (sp) { sp.textContent = sel ? 'Обрано ✓' : 'Обрати'; sp.className = `text-[11px] font-semibold shrink-0 ${sel ? 'text-sage' : 'text-muted'}`; }
            });
          }));
        } catch (err) {
          box.innerHTML = '<div class="py-2 text-burgundy">Не вдалося завантажити кандидатів.</div>';
        }
      };

      const switchTab = (tab) => {
        activeTab = tab;
        div.querySelectorAll('.ft-edit-tab').forEach(b => {
          const on = b.dataset.ftTab === tab;
          b.className = `ft-edit-tab px-2.5 py-2 rounded-xl border text-xs font-semibold text-center ${on ? 'border-burgundy bg-[#FDF3F3] text-burgundy' : 'border-borderwarm bg-parchment/40 text-ink'} ${b.disabled ? 'opacity-50' : ''}`;
        });
        document.getElementById('ft-pane-confirm')?.classList.toggle('hidden', tab !== 'confirm');
        document.getElementById('ft-pane-replace')?.classList.toggle('hidden', tab !== 'replace');
        const nl = document.getElementById('ft-edit-note-label');
        if (nl) nl.textContent = tab === 'report' ? 'Опишіть помилку (обов’язково)' : 'Коментар або джерело / скан (необов’язково)';
        if (tab === 'replace') { const inpVal = document.getElementById('ft-edit-search')?.value || ''; const dispInit = ((state.lang || 'ua') !== 'ua' && typeof translitCyr === 'function' && ctx.query) ? translitCyr(ctx.query, state.lang) : (ctx.query || ''); loadCandidates(inpVal === dispInit ? (ctx.query || '') : inpVal); }
      };

      div.querySelectorAll('.ft-edit-tab').forEach(b => b.addEventListener('click', () => { if (!b.disabled) switchTab(b.dataset.ftTab); }));
      document.getElementById('ft-edit-search')?.addEventListener('input', e => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadCandidates(e.target.value), 260);
      });
      if (activeTab === 'replace') loadCandidates(ctx.query || '');

      div.addEventListener('click', e => { if (e.target === div) closeTreeDynamicModal('ft-edit-modal'); });
      document.getElementById('ft-edit-close')?.addEventListener('click', () => closeTreeDynamicModal('ft-edit-modal'));
      document.getElementById('ft-edit-cancel')?.addEventListener('click', () => closeTreeDynamicModal('ft-edit-modal'));

      document.getElementById('ft-edit-submit')?.addEventListener('click', async () => {
        const btn = document.getElementById('ft-edit-submit');
        const note = (document.getElementById('ft-edit-note')?.value || '').trim();
        const guestName = (document.getElementById('ft-edit-guest-name')?.value || '').trim();
        const guestEmail = (document.getElementById('ft-edit-guest-email')?.value || '').trim();

        if (activeTab === 'report') {
          if (note.length < 3) { showMsg('Опишіть, будь ласка, що саме не так (мінімум 3 символи).', true); return; }
          btn.disabled = true; btn.textContent = 'Надсилаємо...';
          try {
            const resp = await fetch('/api/report-error', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                entryType: 'birth',
                entryId: ctx.childId || ctx.currentId || '',
                personName: ctx.label || '',
                message: `[Родинне дерево · ${ctx.role || ctx.relType}] ${ctx.label || ''} (${ctx.currentId ? '#' + ctx.currentId : 'без ID'}): ${note}`,
                contact: [guestName, guestEmail].filter(Boolean).join(' · ')
              })
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok || data.error) throw new Error(data.error || 'Помилка відправки');
            showMsg('Повідомлення про помилку надіслано модератору. Дякуємо!');
            setTimeout(() => closeTreeDynamicModal('ft-edit-modal'), 1400);
          } catch (err) {
            showMsg(err.message || 'Не вдалося надіслати повідомлення.', true);
            btn.disabled = false; btn.textContent = 'Надіслати';
          }
          return;
        }

        const targetId = activeTab === 'replace' ? (selectedCand?.id || '') : ctx.currentId;
        if (!ctx.childId || !targetId) {
          showMsg('Оберіть картку зі списку кандидатів, щоб надіслати уточнення.', true);
          return;
        }
        const relStatus = document.getElementById('ft-edit-status')?.value || (isSpouse ? 'married' : 'biological');
        const eventYear = (document.getElementById('ft-edit-year')?.value || '').trim();
        const fullNote = activeTab === 'replace'
          ? `Заміна картки (${ctx.currentId ? '#' + ctx.currentId : 'без прив’язки'} → #${targetId})${note ? ': ' + note : ''}`
          : note;

        btn.disabled = true; btn.textContent = 'Надсилаємо...';
        try {
          const resp = await fetch('/api/person/relations/suggest', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from_entry_type: isSpouse ? (ctx.childType || 'birth') : (activeTab === 'replace' ? 'birth' : (ctx.currentType || 'birth')),
              from_entry_id: isSpouse ? ctx.childId : targetId,
              from_role: isSpouse ? '' : (ctx.currentRole || ''),
              to_entry_type: isSpouse ? (activeTab === 'replace' ? 'birth' : (ctx.currentType || 'birth')) : (ctx.childType || 'birth'),
              to_entry_id: isSpouse ? targetId : ctx.childId,
              to_role: isSpouse ? (ctx.currentRole || '') : '',
              relation_type: ctx.relType,
              relation_status: relStatus,
              event_year: eventYear,
              note: fullNote,
              submitter_name: guestName,
              submitter_email: guestEmail
            })
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || data.error) throw new Error(data.error || 'Помилка збереження');
          showMsg(data.duplicate
            ? 'Ваш голос підтвердження додано до існуючого запису!'
            : 'Уточнення надіслано на модерацію! Після схвалення дерево оновиться.');
          setTimeout(() => closeTreeDynamicModal('ft-edit-modal'), 1500);
        } catch (err) {
          showMsg(err.message || 'Не вдалося надіслати уточнення.', true);
          btn.disabled = false; btn.textContent = 'Надіслати';
        }
      });
    }

    function renderFamilyTreeBlock() {
      if (state.treeLoading) {
        return `
          <div class="rounded-2xl border border-borderwarm bg-parchment/50 p-8 text-center space-y-2">
            <div class="inline-flex items-center gap-2 text-sm font-semibold text-burgundy">
              <i data-lucide="git-fork" class="w-4 h-4 animate-pulse"></i>
              <span>Будуємо родинне дерево (до 3 поколінь вверх і 3 вниз)…</span>
            </div>
            <p class="text-xs text-muted">Звіряємо батьків, дідів, прадідів, дітей та онуків у базі D1</p>
          </div>
        `;
      }
      if (state.treeError) {
        return `<div class="rounded-2xl border border-burgundy/30 bg-burgundyLight/30 p-4 text-xs text-burgundy">Не вдалося побудувати дерево: ${esc(state.treeError)}</div>`;
      }
      const tree = state.treeData;
      if (!tree) return '';

      const hasAncestors = !!(tree.ancestors && (tree.ancestors.father || tree.ancestors.mother));
      const hasDescendants = !!(tree.descendants && tree.descendants.length);
      const r = tree.root || {};
      const rootType = String(r.type || r.entryType || 'birth');
      const rootId = String(r.id || '');
      const rootBid = String(r.birthId || ((rootType === 'birth') ? rootId : '') || '');
      const spouses = r.spouses || [];
      let defaultSpIdx = spouses.findIndex(s => s && s.relationStatus !== 'marriage_not_found' && s.relationStatus !== 'unmarried_partners');
      if (defaultSpIdx < 0) defaultSpIdx = 0;
      const rawSpIdx = (state.treeSpouseIdx === null || state.treeSpouseIdx === undefined) ? defaultSpIdx : Number(state.treeSpouseIdx);
      const activeIdx = Math.min(Math.max(0, rawSpIdx || 0), Math.max(0, spouses.length - 1));
      const activeSpouse = spouses.length ? spouses[activeIdx] : null;
      const showDual = Boolean(activeSpouse);
      const kidsBySpouse = spouses.map((_, idx) =>
        (tree.descendants || []).filter(d => d.spouseIdx !== undefined && d.spouseIdx !== null && Number(d.spouseIdx) === idx)
      );
      const unmatchedDesc = (tree.descendants || []).filter(d => d.spouseIdx === undefined || d.spouseIdx === null);
      if (spouses.length > 0 && unmatchedDesc.length) {
        kidsBySpouse[activeIdx] = [...kidsBySpouse[activeIdx], ...unmatchedDesc];
      }
      const ownExtraSpouses = (showDual && spouses.length > 1)
        ? spouses.map((sp, idx) => ({ sp, idx, kids: kidsBySpouse[idx] || [], fromActiveSpouse: false })).filter(x => x.idx !== activeIdx)
        : [];
      const partnerOtherList = (!ownExtraSpouses.length && showDual && Array.isArray(activeSpouse?.otherMarriages) && activeSpouse.otherMarriages.length)
        ? activeSpouse.otherMarriages
        : [];
      const partnerOtherIdx = (partnerOtherList.length && state.treePartnerOtherIdx >= 0 && state.treePartnerOtherIdx < partnerOtherList.length)
        ? state.treePartnerOtherIdx
        : -1;
      const swappedOm = partnerOtherIdx >= 0 ? partnerOtherList[partnerOtherIdx] : null;
      const visibleDesc = swappedOm
        ? (swappedOm.children || [])
        : (showDual ? (kidsBySpouse[activeIdx] || []) : (tree.descendants || []));
      const partnerExtraSpouses = partnerOtherList.length
        ? (swappedOm
            ? [
                { isRoot: true, sp: activeSpouse, idx: -1, kids: kidsBySpouse[activeIdx] || [], fromActiveSpouse: false },
                ...partnerOtherList.map((om, j) => ({ sp: om, idx: 100 + j, kids: om.children || [], fromActiveSpouse: true })).filter((_, j) => j !== partnerOtherIdx)
              ]
            : partnerOtherList.map((om, j) => ({ sp: om, idx: 100 + j, kids: om.children || [], fromActiveSpouse: true })))
        : [];
      const extraSpouses = ownExtraSpouses.length ? ownExtraSpouses : partnerExtraSpouses;
      const spHasAncestors = Boolean(showDual && activeSpouse?.ancestors && (activeSpouse.ancestors.father || activeSpouse.ancestors.mother));
      const swappedHasAncestors = Boolean(swappedOm?.ancestors && (swappedOm.ancestors.father || swappedOm.ancestors.mother));

      const formatSpouseBadge = (sp) => {
        const st = sp.relationStatus || 'married';
        const yr = sp.eventYear || (sp.marriageYear ? String(sp.marriageYear) : '');
        if (st === 'marriage_not_found') return { icon: 'help-circle', text: 'Шлюб не знайдено', dashed: true, ochre: true };
        if (st === 'divorced') return { icon: 'heart-off', text: yr ? `Розлучені · ${yr}` : 'Розлучені', dashed: true, ochre: true };
        if (st === 'unmarried_partners' || sp.relationType === 'partner_of') return { icon: 'users', text: yr ? `Неодружені · ${yr}` : 'Неодружені', dashed: true, ochre: true };
        const _el = state.lang === 'en' ? 'en' : (state.lang === 'pl' ? 'pl' : 'ua');
        const _widT = _el === 'en' ? 'Widowed' : (_el === 'pl' ? 'Wdowieństwo' : 'Удівство');
        const _marT = _el === 'en' ? 'Marriage' : (_el === 'pl' ? 'Ślub' : 'Шлюб');
        const _manT = _el === 'en' ? 'manual' : (_el === 'pl' ? 'ręcznie' : 'вручну');
        if (st === 'manual_marriage' || sp.isManualMarriage) {
          return { icon: 'heart', text: yr ? `${_marT} ${yr} · ${_manT}` : `${_marT} · ${_manT}`, dashed: true, ochre: true };
        }
        if (st === 'widowed') return { icon: 'heart', text: yr ? `${_widT} · ${yr}` : _widT, dashed: false, ochre: false };
        return { icon: 'heart', text: yr ? `${_marT} ${yr}` : _marT, dashed: false, ochre: false };
      };

      const rootIsWife = Boolean(activeSpouse && activeSpouse.role === 'groom');
      // Уніфіковане правило: дружини завжди праворуч від чоловіка, чоловіки завжди ліворуч від дружини (незалежно від поточної картки)
      const firstExtraRole = extraSpouses.length
        ? (extraSpouses[0].isRoot ? (rootIsWife ? 'bride' : 'groom') : (extraSpouses[0].sp?.role || ''))
        : '';
      const extraOnLeft = firstExtraRole ? (firstExtraRole === 'groom') : rootIsWife;

      const rootDispId = r.personId || r.id || '';
      const rootMemId = r.personId || rootBid || r.id || '';
      const renderRootCard = (cardId = '', opts = {}) => {
        const isRootInactive = Boolean(opts && opts.isInactive);
        const rootAncPillTxt = state.lang === 'en' ? '↑ Ancestors' : (state.lang === 'pl' ? '↑ Przodkowie' : '↑ Предки');
        const rootAncPillTitle = state.lang === 'en' ? 'Return to active pair and show ancestors' : (state.lang === 'pl' ? 'Wróć do aktywnej pary i pokaż przodków' : 'Повернути як активну пару та показати предків');
        return `
        <div ${cardId ? `id="${cardId}"` : ''} class="ft-node ft-node-root ${state.treeAnimDir ? 'ft-focus-pulse' : ''} ${isRootInactive ? 'ft-spouse-pick-card ft-node-clickable' : ''}" ${isRootInactive ? `data-ft-spouse-idx="-1" title="${esc(rootAncPillTitle)}"` : ''}>
          <div>
            <div class="flex items-center justify-between gap-1">
              <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-burgundy text-white text-[11px] font-bold uppercase tracking-wider">Ви тут</span>
              ${rootDispId ? `<span class="text-[11px] font-mono font-bold text-burgundy">#${esc(rootDispId)}</span>` : ''}
            </div>
            ${(() => {
              const _cpR = state.personData?.canonicalPerson?.person || state.personData?.canonicalPerson || {};
              return renderTreePersonNameHtml(r.name || _cpR.name || '—', r.surname || _cpR.surname || '', {
                isRoot: true,
                isFemale: rootIsWife,
                husbandSurname: (rootIsWife && activeSpouse?.surname) ? activeSpouse.surname : '',
                maidenSurname: r.maiden_surname || _cpR.maiden_surname || '',
                marriedSurnames: r.married_surnames || _cpR.married_surnames || '',
                compact: false
              });
            })()}
            ${(() => {
              const rEstPrefix = state.lang === 'en' ? 'ca. ~' : state.lang === 'pl' ? 'ok. ~' : 'ор. ~';
              const rEstText = r.estBirthYear ? `${rEstPrefix}${r.estBirthYear}` : '';
              const rBirthDisplay = r.birthDate || rEstText || '?';
              const rEstTip = (!r.birthDate && r.estBirthYear)
                ? (r.estBirthSource === 'death'
                    ? (state.lang === 'en' ? 'Calculated from age at death' : state.lang === 'pl' ? 'Obliczono na podstawie wieku w akcie zgonu' : 'Обчислено за віком у записі про смерть')
                    : (state.lang === 'en' ? 'Calculated from age at marriage' : state.lang === 'pl' ? 'Obliczono na podstawie wieku w akcie ślubu' : 'Обчислено за віком у записі про шлюб'))
                : '';
              return `<p class="ft-meta truncate"${rEstTip ? ` title="${esc(rEstTip)}"` : ''}>${esc(rBirthDisplay)}${r.deathDate ? ` — ${esc(r.deathDate)}` : ''}${r.village ? ` · ${esc((state.lang && state.lang !== 'ua') ? translitCyr(r.village, state.lang, 'village') : r.village)}` : ''}</p>`;
            })()}
          </div>
          <div class="ft-actions justify-between">
            ${isRootInactive
              ? `<button type="button" data-ft-spouse-idx="-1" class="ft-spouse-pick-btn ft-extra-anc-pill shrink-0" title="${esc(rootAncPillTitle)}">${esc(rootAncPillTxt)}</button>`
              : `<span class="text-[10.5px] font-semibold text-burgundy/80 truncate min-w-0">${rootIsWife ? 'Дружина · поточна' : (activeSpouse ? 'Чоловік · поточна' : 'Поточна картка')}</span>`}
            <span class="inline-flex items-center gap-1 shrink-0">
              <button type="button" class="ft-add-mem-btn ft-btn ft-btn-icon" data-mem-id="${esc(rootMemId)}" data-mem-name="${esc((r.name || '') + ' ' + (r.surname || ''))}" data-mem-surname="${esc(r.surname || '')}" data-mem-village="${esc(r.village || '')}" title="${esc(tUi('Додати фото або спогад'))}"><i data-lucide="camera" class="w-3 h-3"></i></button>
              <button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="person" data-err-id="${esc(rootMemId)}" data-err-label="${esc(`${(r.name || '')} ${(r.surname || '')}`.trim())}" data-err-cat="Помилковий зв'язок у дереві" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button>
            </span>
          </div>
        </div>
      `;
      };

      const renderSpouseCard = (sp, cardId = '', opts = {}) => {
        const isInactive = Boolean(opts && opts.isInactive);
        const spIdxVal = (opts && opts.spouseIdx !== undefined) ? opts.spouseIdx : null;
        const roleTxt = sp.relationStatus === 'unmarried_partners' || sp.relationType === 'partner_of'
          ? (sp.role === 'bride' ? 'Партнерка' : 'Партнер')
          : (sp.relationStatus === 'divorced' ? (sp.role === 'bride' ? 'Колишня дружина' : 'Колишній чоловік') : (sp.role === 'bride' ? 'Дружина' : (sp.role === 'groom' ? 'Чоловік' : 'Подружжя')));
        const clickAttrs = sp.personId
          ? `data-tree-nav-person="${esc(sp.personId)}" data-tree-nav-type="person" data-tree-dir="side"`
          : (sp.birthId
            ? `data-tree-nav-person="${esc(sp.birthId)}" data-tree-nav-type="birth" data-tree-dir="side"`
            : (sp.marriageId ? `data-tree-nav-marriage="${esc(sp.marriageId)}" data-role="${esc(sp.role || 'bride')}" data-tree-dir="side"` : ''));
        const spDispId = sp.personId || sp.birthId || '';
        const spMemId = sp.personId || sp.birthId || sp.marriageId || '';
        const hasSpCard = Boolean(sp.personId || sp.birthId || sp.marriageId);
        const estPref = state.lang === 'en' ? 'est. ~' : (state.lang === 'pl' ? 'ok. ~' : 'ор. ~');
        const spDateDisp = sp.birthDate || sp.marriageDate || sp.marriageYear || (sp.estBirthYear ? `${estPref}${sp.estBirthYear}` : '?');
        const spFindYear = sp.year || sp.estBirthYear || (sp.marriageYear ? sp.marriageYear - 23 : '');
        const findBtnTxt = state.lang === 'en' ? 'Find' : (state.lang === 'pl' ? 'Szukaj' : 'Знайти');
        const ancPillTxt = state.lang === 'en' ? '↑ Ancestors' : (state.lang === 'pl' ? '↑ Przodkowie' : '↑ Предки');
        const ancPillTitle = state.lang === 'en' ? 'Make active pair and show ancestors' : (state.lang === 'pl' ? 'Ustaw jako aktywną parę i pokaż przodków' : 'Зробити активною парою та показати предків');
        const canCardPickSpouse = (!hasSpCard && isInactive && spIdxVal !== null);
        return `
          <div ${cardId ? `id="${cardId}"` : ''} class="ft-node ft-node-spouse ${!hasSpCard ? 'ft-node-spouse-unlinked' : (isInactive ? 'ft-node-spouse-inactive' : '')} ${clickAttrs ? 'ft-node-clickable ft-tree-nav-card' : (canCardPickSpouse ? 'ft-node-clickable ft-spouse-pick-card' : '')}" ${clickAttrs || (canCardPickSpouse ? `data-ft-spouse-idx="${spIdxVal}"` : '')} ${clickAttrs ? 'title="Натисніть, щоб перенести фокус на цю особу"' : (canCardPickSpouse ? `title="${esc(ancPillTitle)}"` : '')}>
            <div>
              <div class="flex items-center justify-between gap-1">
                <span class="ft-role text-ochre">${esc(roleTxt)}</span>
                <span class="inline-flex items-center gap-1">
                  ${sp.isManualMarriage ? `<span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300/70" title="${esc(state.lang === 'en' ? 'Added from a manual marriage' : (state.lang === 'pl' ? 'Dodano ze ślubu ręcznego' : 'Особа додана з ручного шлюбу'))}">${esc(state.lang === 'en' ? (!hasSpCard ? 'manual marriage' : 'manual') : (state.lang === 'pl' ? (!hasSpCard ? 'ślub ręczny' : 'ręcznie') : (!hasSpCard ? 'з ручного шлюбу' : 'ручний шлюб')))}</span>` : ''}
                  ${sp.confirmedRelation ? `<span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-sageLight text-sage">підтвердж.</span>` : ''}
                  ${spDispId ? `<span class="text-[11px] font-mono font-semibold text-ochre">#${esc(spDispId)}</span>` : ''}
                </span>
              </div>
              ${renderTreePersonNameHtml(sp.name, sp.surname, {
                isRoot: false,
                isFemale: sp.role === 'bride',
                husbandSurname: sp.role === 'bride' ? (opts?.partnerSurname || r.surname || '') : '',
                maidenSurname: sp.maiden_surname || '',
                marriedSurnames: sp.married_surnames || '',
                compact: false
              }).replace('class="ft-name truncate"', 'class="ft-name text-sm mt-1 truncate"')}
              <p class="ft-meta truncate">${esc(spDateDisp)}${sp.deathDate ? ` — ${esc(sp.deathDate)}` : ''}${sp.village ? ` · ${esc((state.lang && state.lang !== 'ua') ? translitCyr(sp.village, state.lang, 'village') : sp.village)}` : ''}</p>
            </div>
            <div class="ft-actions ${(!hasSpCard || (isInactive && spIdxVal !== null)) ? 'justify-between' : 'justify-end'}">
              ${isInactive && spIdxVal !== null ? `<button type="button" data-ft-spouse-idx="${spIdxVal}" class="ft-spouse-pick-btn ft-extra-anc-pill" title="${esc(ancPillTitle)}">${esc(ancPillTxt)}</button>` : ''}
              ${!hasSpCard
                ? `<button type="button" data-find-sur="${esc(sp.surname || '')}" data-find-name="${esc(sp.name || '')}" data-find-year="${esc(spFindYear)}" class="ft-find-person-btn ft-btn ft-btn-find" title="Шукати всі записи"><i data-lucide="search" class="w-3 h-3"></i>${esc(findBtnTxt)}${sp.candidatesCount ? ` (${sp.candidatesCount})` : ''}</button>`
                : ''}
              <span class="inline-flex items-center gap-1">
                ${hasSpCard ? `<button type="button" data-find-sur="${esc(sp.surname || '')}" data-find-name="${esc(sp.name || '')}" data-find-year="${esc(spFindYear)}" class="ft-find-person-btn ft-btn ft-btn-icon" title="Шукати всі записи"><i data-lucide="search" class="w-3 h-3"></i></button>` : ''}
                ${spMemId ? `<button type="button" class="ft-add-mem-btn ft-btn ft-btn-icon" data-mem-id="${esc(spMemId)}" data-mem-name="${esc((sp.name || '') + ' ' + (sp.surname || ''))}" data-mem-surname="${esc(sp.surname || '')}" data-mem-village="${esc(sp.village || '')}" title="${esc(tUi('Додати фото або спогад'))}"><i data-lucide="camera" class="w-3 h-3"></i></button>` : ''}
                <button type="button" class="ft-report-err-btn ft-btn ft-btn-icon" data-err-type="${spDispId ? 'person' : 'tree'}" data-err-id="${esc(spDispId || rootMemId)}" data-err-label="${esc(`${roleTxt}: ${(sp.name || '')} ${(sp.surname || '')}`.trim())}" data-err-cat="Не той чоловік / дружина" title="${esc(tUi('Повідомити про помилку'))}"><i data-lucide="flag" class="w-3 h-3"></i></button>
              </span>
            </div>
          </div>
        `;
      };

      const activeUnionSp = swappedOm || activeSpouse;
      const spBadge = activeUnionSp ? formatSpouseBadge(activeUnionSp) : null;
      const renderDownChildCol = (ch) => {
        const ep = ch.edgeProvenance || null;
        const eCls = ep && ep.level ? `ft-edge-${ep.level}` : '';
        const badge = ep ? renderEdgeBadge(ep, 'ft-edge-badge-down', {
          relType: rootIsWife ? 'mother_of' : 'father_of',
          childId: String(ch.id || ''),
          childType: ch.entryType || 'birth',
          currentId: String(rootId || ''),
          currentType: rootType,
          currentRole: rootIsWife ? 'bride' : 'groom',
          label: `${ch.name || ''} ${ch.surname || ''}`.trim(),
          role: 'Дитина',
          query: `${ch.surname || ''} ${ch.name || ''}`.trim(),
          subject: `Дитина: ${r.name || ''} ${r.surname || ''} → ${ch.name || ''} ${ch.surname || ''}`
        }) : '';
        return `<div class="ft-down-col ${eCls}">${badge}${renderDescendantSubtree(ch, 1, state.treeDepthDown || 2)}</div>`;
      };
      const extraUnionsHtml = extraSpouses.map(({ sp, idx, kids, isRoot, fromActiveSpouse }) => {
        const eb = formatSpouseBadge(sp);
        return `
          <div class="ft-union-extra" data-extra-idx="${idx}">
            <div class="ft-extra-top-spacer" data-extra-spacer="${idx}"></div>
            <div class="ft-extra-card-wrap">
              ${isRoot ? renderRootCard(`ft-extra-card-${idx}`, { isInactive: true, spouseIdx: -1 }) : renderSpouseCard(sp, `ft-extra-card-${idx}`, { isInactive: true, spouseIdx: idx, partnerSurname: (sp.role === 'bride' ? (fromActiveSpouse ? (activeSpouse?.surname || '') : (r.surname || '')) : '') })}
            </div>
            ${kids.length > 0 ? `
              <div class="ft-extra-descendants">
                <div class="ft-down-stem ${eb.dashed ? 'is-dashed' : ''}"></div>
                <div class="ft-down-children">
                  ${kids.map(renderDownChildCol).join('')}
                </div>
              </div>
            ` : ''}
          </div>`;
      }).join('');
      const extraBridgesHtml = extraSpouses.map(({ sp, idx, fromActiveSpouse, isRoot }) => {
        const eb = formatSpouseBadge(sp);
        const ep = sp.edgeProvenance || null;
        const verCls = ep && ep.level === 'verified' ? 'is-verified' : '';
        const spLabel = isRoot ? `${r.name || ''} ${r.surname || ''}`.trim() : `${sp.name || ''} ${sp.surname || ''}`.trim();
        const ownerLbl = (fromActiveSpouse && activeSpouse)
          ? `${activeSpouse.name || ''} ${activeSpouse.surname || ''}`.trim()
          : `${r.name || ''} ${r.surname || ''}`.trim();
        const epAttrs = ep ? `data-ep-level="${esc(ep.level || '')}" data-ep-code="${esc(ep.code || '')}" data-ep-label="${esc(ep.label || '')}" data-ep-detail="${esc(ep.detail || '')}" data-ep-subject="Подружжя: ${esc(ownerLbl)} ↔ ${esc(spLabel)}"` : '';
        return `
          <div class="ft-extra-bridge ${eb.dashed ? 'is-dashed' : ''} ${verCls}" data-extra-bridge="${idx}">
            <span class="ft-bridge-dot ft-bridge-dot-l"></span>
            <button type="button" class="ft-spouse-pill ft-spouse-pill-editable ft-edge-prov-trigger inline-flex items-center gap-1 ${eb.ochre ? 'ft-spouse-pill-ochre' : ''}" ${epAttrs} title="${esc(ep ? `${translateEdgeText(ep.label, state.lang || 'ua')}: ${translateEdgeText(ep.detail, state.lang || 'ua')}` : eb.text)}">
              <i data-lucide="${eb.icon}" class="w-3 h-3"></i>
              ${esc(eb.text)}
            </button>
            <span class="ft-bridge-dot ft-bridge-dot-r"></span>
          </div>`;
      }).join('');

      return `
        <div id="ft-wrapper" class="space-y-3 ${state.treeFullscreen ? 'ft-wrap-fullscreen' : ''} ${state.treeEditMode ? 'ft-edit-mode' : ''}">
          <div class="ft-header-row flex flex-wrap items-center justify-between gap-2">
            <div class="ft-fs-title-block flex flex-wrap items-center gap-2">
              <h3 class="font-serif text-base sm:text-lg font-bold text-ink flex items-center gap-2">
                <i data-lucide="git-fork" class="w-4 h-4 text-burgundy"></i>
                Родинне дерево
              </h3>
              <span class="ft-fs-hide-compact px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ivory border border-borderwarm text-muted">
                ↑ ${tree.depthUp || 0} пок. предків · ↓ ${tree.depthDown || 0} пок. нащадків
              </span>
            </div>
            <div class="ft-controls-row flex flex-wrap items-center gap-1.5">

              <div class="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-lg border border-borderwarm bg-white">
                <button type="button" id="ft-zoom-out" class="w-7 h-7 sm:w-6 sm:h-6 inline-flex items-center justify-center rounded-md text-xs font-bold text-ink hover:bg-parchment hover:text-burgundy" title="Зменшити (Ctrl + колесо миші)">−</button>
                <input id="ft-zoom-range" type="range" min="35" max="200" step="5" value="${Math.round((state.treeZoom || 1) * 100)}" class="ft-depth-range ft-zoom-slider-el" title="Масштаб дерева" />
                <button type="button" id="ft-zoom-label" class="text-[11px] font-mono font-semibold text-ink w-10 h-7 sm:h-6 inline-flex items-center justify-center rounded-md hover:bg-parchment hover:text-burgundy" title="Скинути масштаб на 100%">${Math.round((state.treeZoom || 1) * 100)}%</button>
                <button type="button" id="ft-zoom-in" class="w-7 h-7 sm:w-6 sm:h-6 inline-flex items-center justify-center rounded-md text-xs font-bold text-ink hover:bg-parchment hover:text-burgundy" title="Збільшити (Ctrl + колесо миші)">+</button>
              </div>
              <button type="button" id="ft-zoom-fit" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-muted hover:text-ink hover:border-burgundy" title="Вмістити все дерево в екран">
                <i data-lucide="scan" class="w-3.5 h-3.5"></i>
                <span class="hidden sm:inline">Вмістити</span>
              </button>
              <button type="button" id="ft-zoom-reset" class="px-2 py-1 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-muted hover:text-ink hover:border-burgundy" title="Скинути масштаб на 100%">100%</button>
              <button type="button" id="ft-fs-settings-btn" class="ft-fs-settings-btn h-[34px] px-2.5 items-center gap-1.5 rounded-[10px] border text-xs font-semibold transition-colors ${state.treeFsSettingsOpen ? 'border-burgundy bg-burgundyLight text-burgundy' : 'border-borderwarm bg-white text-ink hover:border-burgundy'}" title="${state.lang === 'en' ? 'Tree settings' : (state.lang === 'pl' ? 'Ustawienia drzewa' : 'Налаштування дерева')}">
                <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-burgundy"></i>
                <span class="font-mono text-[11px]">↑${state.treeDepthUp || 2} ↓${state.treeDepthDown || 2}</span>
                ${spouses.length > 1 ? '<span class="w-1.5 h-1.5 rounded-full bg-ochre shrink-0"></span>' : ''}
              </button>
              <button type="button" id="ft-fullscreen-btn" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${state.treeFullscreen ? 'border-burgundy bg-burgundy text-white hover:opacity-90' : 'border-borderwarm bg-parchment text-ink hover:border-burgundy hover:text-burgundy'}" title="${state.treeFullscreen ? 'Згорнути (Esc)' : 'Розгорнути на весь екран'}">
                <i data-lucide="${state.treeFullscreen ? 'minimize-2' : 'maximize-2'}" class="w-3.5 h-3.5"></i>
                <span class="ft-fs-btn-label ${state.treeFullscreen ? 'inline' : 'hidden sm:inline'}">${state.treeFullscreen ? 'Згорнути' : 'На весь екран'}</span>
              </button>
            </div>
          </div>

          <div class="ft-disclaimer">
            <div class="flex items-start gap-2 flex-1 min-w-[240px]">
              <i data-lucide="info" class="w-4 h-4 text-ochre shrink-0 mt-0.5"></i>
              <span><strong>Автоматична реконструкція за метричними книгами</strong> — зв’язки формуються за високим порогом збігу (імена, прізвища, вік, батьки та село), але не є 100% гарантованою істиною через можливих тезок. Завжди звіряйтеся зі сканами метрик.</span>
            </div>
            <button type="button" id="ft-how-btn" class="ft-disclaimer-btn">
              <i data-lucide="help-circle" class="w-3.5 h-3.5"></i>
              Як будується дерево?
            </button>
          </div>
          ${state.treeEditMode ? `
            <div class="ft-edit-strip">
              <span><strong>Режим уточнення:</strong> натисніть на олівець біля будь-якої картки або на бейдж шлюбу, щоб підтвердити зв’язок, замінити тезку на іншу картку чи повідомити про помилку. Усі правки проходять модерацію.</span>
              <button type="button" id="ft-edit-mode-done" class="px-2.5 py-1 rounded-lg bg-white border border-borderwarm text-xs font-semibold text-ink hover:border-burgundy">Готово</button>
            </div>
          ` : ''}


          <div class="ft-depth-bar flex flex-wrap items-center justify-between gap-2 rounded-xl bg-parchment/70 border border-borderwarm/80 px-3 py-2">
            <div class="flex flex-wrap items-center gap-3 text-xs">
              <label class="inline-flex items-center gap-2 font-semibold text-ink">
                <span class="text-muted">Предки ↑:</span>
                <input id="ft-depth-up" type="range" min="1" max="3" step="1" value="${state.treeDepthUp || 2}" class="ft-depth-range" />
                <span id="ft-depth-up-val" class="inline-flex items-center justify-center w-5 h-5 rounded-md bg-white border border-borderwarm font-mono text-[11px] font-bold text-burgundy">${state.treeDepthUp || 2}</span>
              </label>
              <label class="inline-flex items-center gap-2 font-semibold text-ink">
                <span class="text-muted">Нащадки ↓:</span>
                <input id="ft-depth-down" type="range" min="1" max="3" step="1" value="${state.treeDepthDown || 2}" class="ft-depth-range" />
                <span id="ft-depth-down-val" class="inline-flex items-center justify-center w-5 h-5 rounded-md bg-white border border-borderwarm font-mono text-[11px] font-bold text-burgundy">${state.treeDepthDown || 2}</span>
              </label>
            </div>
            <div class="ft-fs-hide-mobile flex flex-wrap items-center gap-2.5 text-[11px] text-muted">
              <span class="inline-flex items-center gap-1"><span class="ft-ep-verified inline-flex items-center justify-center w-4 h-4 rounded-full text-[11px] font-bold">✓</span>Підтверджено</span>
              <span class="inline-flex items-center gap-1"><span class="ft-ep-metric inline-flex items-center justify-center w-4 h-4 rounded-full text-[11px] font-bold">М</span>З метрики</span>
              <span class="inline-flex items-center gap-1"><span class="ft-ep-auto inline-flex items-center justify-center w-4 h-4 rounded-full text-[11px] font-bold">~</span>Автозбіг</span>
              <span class="inline-flex items-center gap-1"><span class="ft-ep-inferred inline-flex items-center justify-center w-4 h-4 rounded-full text-[11px] font-bold">?</span>За дітьми / без картки</span>
            </div>
          </div>

          <div class="ft-fs-hide-mobile flex flex-wrap items-center gap-3 text-[11px] text-muted">
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-2.5 rounded-sm bg-[#FDF4F4] border-2 border-burgundy inline-block"></span>Поточна картка («Ви тут»)</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-2.5 rounded-sm bg-[#FBF8F1] border border-[#C59F59] inline-block"></span>Подружжя / партнер</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-2.5 rounded-sm bg-white border border-borderwarm border-t-2 border-t-sage inline-block"></span>Є картка в базі</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-2.5 rounded-sm bg-parchment border border-dashed border-[#CBBFA9] inline-block"></span>Без прив’язки — «Знайти»</span>
          </div>

          ${spouses.length > 1 ? (() => {
            const _lg = state.lang === 'en' ? 'en' : (state.lang === 'pl' ? 'pl' : 'ua');
            const _barLbl = _lg === 'en' ? `Marriages (${spouses.length}):` : (_lg === 'pl' ? `Małżeństwa (${spouses.length}):` : `Шлюби (${spouses.length}):`);
            const _kidU = _lg === 'en' ? 'ch.' : (_lg === 'pl' ? 'dz.' : 'дит.');
            const _pills = spouses.map((sp, idx) => {
              const isAct = idx === activeIdx && partnerOtherIdx < 0;
              const nm = `${sp.name || ''} ${sp.surname || ''}`.trim() || '—';
              const dispNm = _lg !== 'ua' ? translitCyr(nm) : nm;
              const isD = sp.relationStatus === 'marriage_not_found' || sp.relationStatus === 'unmarried_partners' || sp.relationStatus === 'divorced' || sp.relationStatus === 'manual_marriage' || sp.isManualMarriage;
              const yrTag = sp.marriageYear ? `♡ ${sp.marriageYear}` : (isD ? '?' : '♡');
              const kCnt = (kidsBySpouse[idx] || []).length;
              return `<button type="button" data-ft-spouse-idx="${idx}" class="ft-spouse-pick-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${isAct ? 'bg-burgundy text-white border-burgundy shadow-sm' : 'bg-white text-ink border-borderwarm hover:border-burgundy hover:text-burgundy'}">
                <span>${esc(dispNm)}</span>
                <span class="text-[10.5px] ${isAct ? 'text-white/85' : 'text-ochre'}">${esc(yrTag)}${kCnt ? ` · ${kCnt} ${esc(_kidU)}` : ''}</span>
              </button>`;
            }).join('');
            return `<div class="ft-spouses-bar flex flex-wrap items-center gap-2 px-3 py-2 mb-2 rounded-xl bg-ivory border border-borderwarm text-xs">
              <span class="font-semibold text-muted">${esc(_barLbl)}</span>
              ${_pills}
            </div>`;
          })() : ''}

          ${state.treeFullscreen && state.treeFsSettingsOpen ? (() => {
            const _lg = state.lang === 'en' ? 'en' : (state.lang === 'pl' ? 'pl' : 'ua');
            const _t = _lg === 'en'
              ? { title: 'Tree settings', anc: 'Ancestors ↑', desc: 'Descendants ↓', mar: `Active marriage (${spouses.length}):`, kid: 'ch.', lVer: 'Verified', lMet: 'Metric', lAut: 'Auto', lInf: 'Inferred' }
              : (_lg === 'pl'
                ? { title: 'Ustawienia drzewa', anc: 'Przodkowie ↑', desc: 'Potomkowie ↓', mar: `Aktywne małżeństwo (${spouses.length}):`, kid: 'dz.', lVer: 'Potwierdz.', lMet: 'Z metryki', lAut: 'Auto', lInf: 'Wg dzieci' }
                : { title: 'Налаштування дерева', anc: 'Предки ↑', desc: 'Нащадки ↓', mar: `Активний шлюб (${spouses.length}):`, kid: 'діт.', lVer: 'Підтвердж.', lMet: 'З метрики', lAut: 'Автозбіг', lInf: 'Без картки' });
            const curUp = state.treeDepthUp || 2;
            const curDn = state.treeDepthDown || 2;
            const spSec = spouses.length > 1 ? `
              <div class="pt-2.5 border-t border-borderwarm/70">
                <div class="text-[11px] font-semibold text-muted mb-1.5">${esc(_t.mar)}</div>
                <div class="flex flex-wrap gap-1.5">
                  ${spouses.map((sp, idx) => {
                    const isAct = idx === activeIdx && partnerOtherIdx < 0;
                    const nm = `${sp.name || ''} ${sp.surname || ''}`.trim() || '—';
                    const dispNm = _lg !== 'ua' ? translitCyr(nm) : nm;
                    const isD = sp.relationStatus === 'marriage_not_found' || sp.relationStatus === 'unmarried_partners' || sp.relationStatus === 'divorced' || sp.relationStatus === 'manual_marriage' || sp.isManualMarriage;
                    const yrTag = sp.marriageYear ? `♡ ${sp.marriageYear}` : (isD ? '?' : '♡');
                    const kCnt = (kidsBySpouse[idx] || []).length;
                    return `<button type="button" data-ft-spouse-idx="${idx}" class="ft-spouse-pick-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${isAct ? 'bg-burgundy text-white border-burgundy shadow-sm' : 'bg-parchment border-borderwarm text-ink hover:border-burgundy'}">
                      <span>${esc(dispNm)}</span>
                      <span class="text-[10.5px] ${isAct ? 'text-white/85' : 'text-ochre'}">${esc(yrTag)}${kCnt ? ` · ${kCnt} ${esc(_t.kid)}` : ''}</span>
                    </button>`;
                  }).join('')}
                </div>
              </div>` : '';
            return `
              <div id="ft-fs-settings-backdrop" class="fixed inset-0 top-[50px] z-[95] bg-ink/20 backdrop-blur-[1px]"></div>
              <div id="ft-fs-settings-popover" class="ft-fs-popover-card fixed left-2 right-2 sm:left-auto sm:right-3 sm:w-80 top-[52px] z-[100] rounded-2xl bg-white border border-borderwarm shadow-xl p-3 space-y-3">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold text-ink flex items-center gap-1.5">
                    <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-burgundy"></i>
                    ${esc(_t.title)}
                  </span>
                  <button type="button" id="ft-fs-settings-close" class="w-7 h-7 inline-flex items-center justify-center rounded-lg text-muted hover:bg-ivory hover:text-ink">
                    <i data-lucide="x" class="w-4 h-4"></i>
                  </button>
                </div>
                <div class="grid grid-cols-2 gap-2.5">
                  <div class="bg-parchment rounded-xl p-2 border border-borderwarm/70">
                    <div class="text-[11px] font-semibold text-muted mb-1.5">${esc(_t.anc)}</div>
                    <div class="grid grid-cols-3 gap-1">
                      ${[1, 2, 3].map(n => `<button type="button" data-ft-depth-up="${n}" class="py-1.5 rounded-lg text-xs font-bold border transition-colors ${curUp === n ? 'bg-burgundy text-white border-burgundy' : 'bg-white border-borderwarm text-ink hover:border-burgundy'}">${n}</button>`).join('')}
                    </div>
                  </div>
                  <div class="bg-parchment rounded-xl p-2 border border-borderwarm/70">
                    <div class="text-[11px] font-semibold text-muted mb-1.5">${esc(_t.desc)}</div>
                    <div class="grid grid-cols-3 gap-1">
                      ${[1, 2, 3].map(n => `<button type="button" data-ft-depth-down="${n}" class="py-1.5 rounded-lg text-xs font-bold border transition-colors ${curDn === n ? 'bg-burgundy text-white border-burgundy' : 'bg-white border-borderwarm text-ink hover:border-burgundy'}">${n}</button>`).join('')}
                    </div>
                  </div>
                </div>
                ${spSec}
                <div class="pt-2 border-t border-borderwarm/70 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-muted">
                  <span class="inline-flex items-center gap-1"><span class="ft-ep-verified inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold">✓</span>${esc(_t.lVer)}</span>
                  <span class="inline-flex items-center gap-1"><span class="ft-ep-metric inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold">М</span>${esc(_t.lMet)}</span>
                  <span class="inline-flex items-center gap-1"><span class="ft-ep-auto inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold">~</span>${esc(_t.lAut)}</span>
                  <span class="inline-flex items-center gap-1"><span class="ft-ep-inferred inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold">?</span>${esc(_t.lInf)}</span>
                </div>
              </div>`;
          })() : ''}

          <div id="ft-viewport" class="ft-viewport">
            <div id="ft-sizer" class="ft-sizer">
              <div id="ft-canvas" class="ft-canvas" style="transform: scale(${state.treeZoom || 1});">
                <div id="ft-canvas-inner" class="ft-canvas-inner ${state.treeAnimDir === 'up' ? 'ft-anim-up' : (state.treeAnimDir === 'down' ? 'ft-anim-down' : (state.treeAnimDir === 'side' ? 'ft-anim-side' : ''))}">
              ${extraSpouses.length ? `<div id="ft-multi-unions" class="ft-multi-unions" data-root-is-wife="${extraOnLeft ? '1' : '0'}">${extraOnLeft ? extraUnionsHtml : ''}<div id="ft-union-active" class="ft-union-active">` : ''}
              ${showDual ? (() => {
                const maxUp = state.treeDepthUp || 2;
                const leftHasAnc = swappedOm ? (rootIsWife ? spHasAncestors : swappedHasAncestors) : (rootIsWife ? spHasAncestors : hasAncestors);
                const leftAnc = swappedOm ? (rootIsWife ? activeSpouse.ancestors : swappedOm.ancestors) : (rootIsWife ? activeSpouse.ancestors : tree.ancestors);
                const leftOwnerId = swappedOm ? (rootIsWife ? String(activeSpouse.birthId || '') : String(swappedOm.birthId || '')) : (rootIsWife ? String(activeSpouse.birthId || '') : String(rootId || ''));
                const leftOwnerType = swappedOm ? 'birth' : (rootIsWife ? 'birth' : rootType);
                const leftCard = swappedOm ? (rootIsWife ? renderSpouseCard(activeSpouse, 'ft-left-card') : renderSpouseCard(swappedOm, 'ft-left-card')) : (rootIsWife ? renderSpouseCard(activeSpouse, 'ft-left-card') : renderRootCard('ft-left-card'));
                const rightHasAnc = swappedOm ? (rootIsWife ? swappedHasAncestors : spHasAncestors) : (rootIsWife ? hasAncestors : spHasAncestors);
                const rightAnc = swappedOm ? (rootIsWife ? swappedOm.ancestors : activeSpouse.ancestors) : (rootIsWife ? tree.ancestors : activeSpouse.ancestors);
                const rightOwnerId = swappedOm ? (rootIsWife ? String(swappedOm.birthId || '') : String(activeSpouse.birthId || '')) : (rootIsWife ? String(rootId || '') : String(activeSpouse.birthId || ''));
                const rightOwnerType = swappedOm ? 'birth' : (rootIsWife ? rootType : 'birth');
                const rightCard = swappedOm ? (rootIsWife ? renderSpouseCard(swappedOm, 'ft-right-card', { partnerSurname: activeSpouse?.surname || '' }) : renderSpouseCard(activeSpouse, 'ft-right-card', { partnerSurname: swappedOm?.surname || '' })) : (rootIsWife ? renderRootCard('ft-right-card') : renderSpouseCard(activeSpouse, 'ft-right-card', { partnerSurname: r.surname || '' }));
                const spTargetType = activeSpouse.birthId ? 'birth' : (activeSpouse.marriageId ? 'marriage' : 'birth');
                const spTargetId = activeSpouse.birthId || activeSpouse.marriageId || '';
                const bridgeEditAttrs = rootId ? `data-edit-rel-type="spouse_of" data-edit-child-id="${esc(rootId)}" data-edit-child-type="${esc(rootType)}" data-edit-current-id="${esc(spTargetId)}" data-edit-current-type="${esc(spTargetType)}" data-edit-current-role="${esc(activeSpouse.role || '')}" data-edit-label="${esc((activeSpouse.name || '') + ' ' + (activeSpouse.surname || ''))}" data-edit-role="Шлюб / партнерство" data-edit-query="${esc((activeSpouse.surname || '') + ' ' + (activeSpouse.name || ''))}" data-edit-year="${esc(activeSpouse.marriageYear || '')}"` : '';
                const mkRootUpCol = (parentNode, ownerId, ownerType, ownerLabel, rType, pSur = '') => {
                  if (!parentNode) return '';
                  const ep = parentNode.edgeProvenance || null;
                  const eCls = ep && ep.level ? `ft-edge-${ep.level}` : '';
                  const badge = ep ? renderEdgeBadge(ep, 'ft-edge-badge-up', {
                    relType: rType,
                    childId: ownerId,
                    childType: ownerType,
                    currentId: parentNode.birthId || '',
                    currentType: 'birth',
                    label: `${parentNode.name || ''} ${parentNode.surname || ''}`.trim(),
                    role: parentNode.label || '',
                    query: `${parentNode.surname || ''} ${parentNode.name || ''}`.trim(),
                    subject: `${parentNode.label || 'Батьки'}: ${(parentNode.name || '') + ' ' + (parentNode.surname || '')} → ${ownerLabel}`.trim()
                  }) : '';
                  return `<div class="ft-up-col ${eCls}">${renderAncestorSubtree(parentNode, 1, maxUp, ownerId, rType, pSur)}${badge}</div>`;
                };
                const leftOwnerLabel = swappedOm
                  ? (rootIsWife ? `${activeSpouse.name || ''} ${activeSpouse.surname || ''}`.trim() : `${swappedOm.name || ''} ${swappedOm.surname || ''}`.trim())
                  : (rootIsWife ? `${activeSpouse.name || ''} ${activeSpouse.surname || ''}`.trim() : `${r.name || ''} ${r.surname || ''}`.trim());
                const rightOwnerLabel = swappedOm
                  ? (rootIsWife ? `${swappedOm.name || ''} ${swappedOm.surname || ''}`.trim() : `${activeSpouse.name || ''} ${activeSpouse.surname || ''}`.trim())
                  : (rootIsWife ? `${r.name || ''} ${r.surname || ''}`.trim() : `${activeSpouse.name || ''} ${activeSpouse.surname || ''}`.trim());
                const spEp = activeUnionSp?.edgeProvenance || null;
                const bridgeVerCls = spEp && spEp.level === 'verified' ? 'is-verified' : '';
                const spEpAttrs = spEp ? `data-ep-level="${esc(spEp.level || '')}" data-ep-code="${esc(spEp.code || '')}" data-ep-label="${esc(spEp.label || '')}" data-ep-detail="${esc(spEp.detail || '')}" data-ep-subject="Подружжя: ${esc(leftOwnerLabel)} ↔ ${esc(rightOwnerLabel)}"` : '';
                return `
                <div id="ft-couple-trees" class="ft-couple-trees">
                  <div class="ft-partner-col">
                    ${leftHasAnc ? `
                      <div class="ft-up-parents">
                        ${mkRootUpCol(leftAnc.father, leftOwnerId, leftOwnerType, leftOwnerLabel, 'father_of')}
                        ${mkRootUpCol(leftAnc.mother, leftOwnerId, leftOwnerType, leftOwnerLabel, 'mother_of', leftAnc.father?.surname || '')}
                      </div>
                    ` : ''}
                    ${leftCard}
                  </div>

                  <div id="ft-couple-bridge" class="ft-couple-bridge ${spBadge.dashed ? 'is-dashed' : ''} ${bridgeVerCls}">
                    <span class="ft-bridge-dot ft-bridge-dot-l"></span>
                    <button type="button" class="ft-spouse-pill ft-spouse-pill-editable ft-edge-prov-trigger inline-flex items-center gap-1 ${spBadge.ochre ? 'ft-spouse-pill-ochre' : ''}" ${bridgeEditAttrs} ${spEpAttrs} title="${esc(spEp ? `${translateEdgeText(spEp.label, state.lang || 'ua')}: ${translateEdgeText(spEp.detail, state.lang || 'ua')}` : tUi('Натисніть, щоб підтвердити або уточнити шлюб'))}">
                      <i data-lucide="${spBadge.icon}" class="w-3 h-3"></i>
                      ${esc(spBadge.text)}
                    </button>
                    <span class="ft-bridge-dot ft-bridge-dot-r"></span>
                  </div>

                  <div class="ft-partner-col">
                    ${rightHasAnc ? `
                      <div class="ft-up-parents">
                        ${mkRootUpCol(rightAnc.father, rightOwnerId, rightOwnerType, rightOwnerLabel, 'father_of')}
                        ${mkRootUpCol(rightAnc.mother, rightOwnerId, rightOwnerType, rightOwnerLabel, 'mother_of', rightAnc.father?.surname || '')}
                      </div>
                    ` : ''}
                    ${rightCard}
                  </div>
                </div>`;
              })() : `
                ${hasAncestors ? `
                  <div class="ft-up-parents">
                    ${tree.ancestors.father ? `<div class="ft-up-col ${tree.ancestors.father.edgeProvenance ? 'ft-edge-' + tree.ancestors.father.edgeProvenance.level : ''}">${renderAncestorSubtree(tree.ancestors.father, 1, state.treeDepthUp || 2, String(rootBid || ''), 'father_of')}${renderEdgeBadge(tree.ancestors.father.edgeProvenance, 'ft-edge-badge-up', { relType: 'father_of', childId: String(rootBid || ''), currentId: tree.ancestors.father.birthId || '', label: `${tree.ancestors.father.name || ''} ${tree.ancestors.father.surname || ''}`.trim(), role: 'Батько', query: `${tree.ancestors.father.surname || ''} ${tree.ancestors.father.name || ''}`.trim(), subject: `Батько: ${tree.ancestors.father.name || ''} ${tree.ancestors.father.surname || ''} → ${r.name || ''} ${r.surname || ''}` })}</div>` : ''}
                    ${tree.ancestors.mother ? `<div class="ft-up-col ${tree.ancestors.mother.edgeProvenance ? 'ft-edge-' + tree.ancestors.mother.edgeProvenance.level : ''}">${renderAncestorSubtree(tree.ancestors.mother, 1, state.treeDepthUp || 2, String(rootBid || ''), 'mother_of', tree.ancestors.father?.surname || '')}${renderEdgeBadge(tree.ancestors.mother.edgeProvenance, 'ft-edge-badge-up', { relType: 'mother_of', childId: String(rootBid || ''), currentId: tree.ancestors.mother.birthId || '', label: `${tree.ancestors.mother.name || ''} ${tree.ancestors.mother.surname || ''}`.trim(), role: 'Мати', query: `${tree.ancestors.mother.surname || ''} ${tree.ancestors.mother.name || ''}`.trim(), subject: `Мати: ${tree.ancestors.mother.name || ''} ${tree.ancestors.mother.surname || ''} → ${r.name || ''} ${r.surname || ''}` })}</div>` : ''}
                  </div>
                ` : ''}
                <div class="ft-center-row">
                  ${renderRootCard()}
                  ${spouses.map(sp => {
                    const sb = formatSpouseBadge(sp);
                    return `
                      <div class="ft-spouse-link"><span class="ft-spouse-pill inline-flex items-center gap-1 ${sb.ochre ? 'ft-spouse-pill-ochre' : ''}"><i data-lucide="${sb.icon}" class="w-3 h-3"></i>${esc(sb.text)}</span></div>
                      ${renderSpouseCard(sp)}
                    `;
                  }).join('')}
                </div>
              `}

              ${visibleDesc.length > 0 ? (() => {
                const unionDashed = showDual && activeUnionSp ? !!formatSpouseBadge(activeUnionSp).dashed : false;
                return `
                <div id="ft-descendants-anchor" class="ft-descendants-anchor">
                  <div id="ft-down-stem" class="ft-down-stem ${unionDashed ? 'is-dashed' : ''}"></div>
                  <div class="ft-down-children">
                    ${visibleDesc.map(ch => {
                  const ep = ch.edgeProvenance || null;
                  const eCls = ep && ep.level ? `ft-edge-${ep.level}` : '';
                  const badge = ep ? renderEdgeBadge(ep, 'ft-edge-badge-down', {
                    relType: rootIsWife ? 'mother_of' : 'father_of',
                    childId: String(ch.id || ''),
                    childType: ch.entryType || 'birth',
                    currentId: String(rootId || ''),
                    currentType: rootType,
                    currentRole: rootIsWife ? 'bride' : 'groom',
                    label: `${ch.name || ''} ${ch.surname || ''}`.trim(),
                    role: 'Дитина',
                    query: `${ch.surname || ''} ${ch.name || ''}`.trim(),
                    subject: `Дитина: ${r.name || ''} ${r.surname || ''} → ${ch.name || ''} ${ch.surname || ''}`
                  }) : '';
                  return `<div class="ft-down-col ${eCls}">${badge}${renderDescendantSubtree(ch, 1, state.treeDepthDown || 2)}</div>`;
                }).join('')}
                  </div>
                </div>`;
              })() : ''}
              ${extraSpouses.length ? `</div>${!extraOnLeft ? extraUnionsHtml : ''}${extraBridgesHtml}</div>` : ''}

              ${(!hasAncestors && !spHasAncestors && !hasDescendants && !spouses.length) ? `
                <p class="text-xs text-muted mt-4">Для цієї особи поки немає прив'язаних батьків або нащадків — скористайтеся пошуком, щоб знайти пов'язані записи.</p>
              ` : ''}
                </div>
              </div>
            </div>
          </div>
          <div id="ft-edge-inspector" class="ft-edge-inspector">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <span id="ft-ei-badge" class="ft-ep-metric inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold shrink-0">i</span>
              <div class="min-w-0">
                <div id="ft-ei-title" class="font-semibold text-ink text-xs truncate">Достовірність зв’язків на лініях дерева</div>
                <div id="ft-ei-detail" class="text-[11.5px] text-muted">Наведіть на будь-яку мітку на лінії (✓, М, ~, ?), щоб побачити джерело зв’язку, або натисніть, щоб переглянути деталі чи повідомити про помилку.</div>
              </div>
            </div>
            <button type="button" id="ft-ei-report-btn" class="hidden px-2.5 py-1 rounded-lg bg-burgundy text-white text-[11.5px] font-semibold hover:opacity-90 shrink-0">Повідомити про помилку</button>
          </div>
          ${(() => {
            const allEx = Array.isArray(tree.excludedCandidates) ? tree.excludedCandidates : [];
            const activeSpKey = `spouse:${activeIdx}`;
            const scopedEx = allEx.filter(c => c.ownerKey === 'root' || c.ownerKey === activeSpKey);
            if (!scopedEx.length) return '';
            const lg = state.lang === 'en' ? 'en' : (state.lang === 'pl' ? 'pl' : 'ua');
            const tr = (val, kind = 'any') => (lg !== 'ua' && typeof translitCyr === 'function' && val) ? translitCyr(val, lg, kind) : (val || '');
            const exT = {
              ua: {
                title: 'Не потрапили в дерево',
                subPrefix: 'Потенційні родичі для',
                subAnd: 'та',
                subSuffix: ', відсіяні автоматичними перевірками',
                expand: 'Розгорнути',
                collapse: 'Згорнути',
                all: 'Усі',
                allReasons: 'Усі причини',
                colRole: 'Роль',
                colOwner: 'Стосується',
                colPerson: 'Особа',
                colReason: 'Чому не в дереві',
                colActions: 'Дії',
                forOwner: 'для',
                recsShort: 'зап.',
                open: 'Відкрити',
                find: 'Знайти',
                confirm: 'Це родич',
                empty: 'За вибраним фільтром кандидатів немає.',
                footer: 'Якщо в метриці була описка, натисніть «Це родич» — після схвалення модератором зв’язок завжди відображатиметься в дереві як підтверджений.',
                roles: { child: 'Дитина', spouse: 'Шлюб', father: 'Батько', mother: 'Мати' },
                reasons: { death_conflict: 'Конфлікт смерті', marriage_conflict: 'Шлюб', ambiguous_namesake: 'Тезки', gp_mismatch: 'Дід/баба', age_conflict: 'Вік' }
              },
              pl: {
                title: 'Poza drzewem',
                subPrefix: 'Potencjalni krewni dla',
                subAnd: 'i',
                subSuffix: ', odrzuceni przez automatyczne reguły',
                expand: 'Rozwiń',
                collapse: 'Zwiń',
                all: 'Wszystkie',
                allReasons: 'Wszystkie powody',
                colRole: 'Rola',
                colOwner: 'Dotyczy',
                colPerson: 'Osoba',
                colReason: 'Dlaczego poza drzewem',
                colActions: 'Akcje',
                forOwner: 'dla',
                recsShort: 'wpis.',
                open: 'Otwórz',
                find: 'Szukaj',
                confirm: 'To krewny',
                empty: 'Brak kandydatów dla wybranego filtra.',
                footer: 'Jeśli w metryce była omyłka, kliknij «To krewny» — po zatwierdzeniu przez moderatora powiązanie będzie zawsze widoczne w drzewie jako potwierdzone.',
                roles: { child: 'Dziecko', spouse: 'Ślub', father: 'Ojciec', mother: 'Matka' },
                reasons: { death_conflict: 'Konflikt zgonu', marriage_conflict: 'Ślub', ambiguous_namesake: 'Imiennicy', gp_mismatch: 'Dziadkowie', age_conflict: 'Wiek' }
              },
              en: {
                title: 'Excluded from tree',
                subPrefix: 'Potential relatives for',
                subAnd: 'and',
                subSuffix: ', filtered out by automatic checks',
                expand: 'Expand',
                collapse: 'Collapse',
                all: 'All',
                allReasons: 'All reasons',
                colRole: 'Role',
                colOwner: 'Applies to',
                colPerson: 'Person',
                colReason: 'Why excluded',
                colActions: 'Actions',
                forOwner: 'for',
                recsShort: 'rec.',
                open: 'Open',
                find: 'Find',
                confirm: 'Confirm relative',
                empty: 'No candidates match the selected filter.',
                footer: 'If the register had a clerical error, click "Confirm relative" — once approved by a moderator, the link will always appear in the tree as verified.',
                roles: { child: 'Child', spouse: 'Marriage', father: 'Father', mother: 'Mother' },
                reasons: { death_conflict: 'Death conflict', marriage_conflict: 'Marriage', ambiguous_namesake: 'Namesakes', gp_mismatch: 'Grandparents', age_conflict: 'Age' }
              }
            }[lg];
            const trReasonBadge = (c) => {
              if (lg === 'ua') return c.reasonBadge || '';
              if (c.reasonCode === 'ambiguous_namesake' && c.candidatesCount) {
                return lg === 'pl' ? `${c.candidatesCount} imienników` : `${c.candidatesCount} namesakes`;
              }
              return exT.reasons[c.reasonCode] || c.reasonBadge || '';
            };
            const trReasonDetail = (c) => {
              const s = String(c.reasonDetail || '');
              if (lg === 'ua' || !s) return s;
              if (lg === 'pl') {
                return s
                  .replace(/^Знайдено (\d+) тезки у віковому вікні — неможливо обрати автоматично\./i, 'Znaleziono $1 imienników w przedziale wiekowym — nie można wybrać automatycznie.')
                  .replace(/^Народження ([^\s]+) після смерті матері \(([^)]+)\)\./i, 'Urodzenie $1 po śmierci matki ($2).')
                  .replace(/^Народження ([^\s]+) після смерті батька \(([^)]+)\)\./i, 'Urodzenie $1 po śmierci ojca ($2).')
                  .replace(/^Народження ([^\s]+) пізніше ніж через 300 днів після смерті батька \(([^)]+)\)\./i, 'Urodzenie $1 ponad 300 dni po śmierci ojca ($2).')
                  .replace(/^Батько дитини \(([^)]+)\) має дітей з цією матір[’']ю після смерті ([^(]+) \(([^)]+)\) — союз належить тезці\./i, (_, fn, rn, dd) => `Ojciec dziecka (${tr(fn.trim())}) ma dzieci z tą matką po śmierci ${tr(rn.trim())} (${dd}) — związek należy do imienniczki.`)
                  .replace(/^У метриці дитини вказані інші дід\/баба(?: по матері)? \(([^)]+)\) — імовірно дитина тезки\./i, (_, inner) => {
                    const parts = inner.split(' замість ');
                    const a = tr(parts[0].replace(/\s+і\s+/g, ' i '));
                    const b = parts[1] ? tr(parts[1].replace(/\s+і\s+/g, ' i ')) : '';
                    return `W akcie urodzenia wskazano innych dziadków (${a}${b ? ` zamiast ${b}` : ''}) — prawdopodobnie dziecko imiennika.`;
                  });
              }
              return s
                .replace(/^Знайдено (\d+) тезки у віковому вікні — неможливо обрати автоматично\./i, 'Found $1 namesakes in the expected age range — cannot select automatically.')
                .replace(/^Народження ([^\s]+) після смерті матері \(([^)]+)\)\./i, 'Birth $1 occurred after the mother’s death ($2).')
                .replace(/^Народження ([^\s]+) після смерті батька \(([^)]+)\)\./i, 'Birth $1 occurred after the father’s death ($2).')
                .replace(/^Народження ([^\s]+) пізніше ніж через 300 днів після смерті батька \(([^)]+)\)\./i, 'Birth $1 occurred more than 300 days after the father’s death ($2).')
                .replace(/^Батько дитини \(([^)]+)\) має дітей з цією матір[’']ю після смерті ([^(]+) \(([^)]+)\) — союз належить тезці\./i, (_, fn, rn, dd) => `The child’s father (${tr(fn.trim())}) has children with this mother after ${tr(rn.trim())}’s death (${dd}) — this union belongs to a namesake.`)
                .replace(/^У метриці дитини вказані інші дід\/баба(?: по матері)? \(([^)]+)\) — імовірно дитина тезки\./i, (_, inner) => {
                  const parts = inner.split(' замість ');
                  const a = tr(parts[0].replace(/\s+і\s+/g, ' and '));
                  const b = parts[1] ? tr(parts[1].replace(/\s+і\s+/g, ' and ')) : '';
                  return `Child’s record lists different grandparents (${a}${b ? ` instead of ${b}` : ''}) — likely a namesake’s child.`;
                });
            };
            const trBirthDate = (bd) => {
              const s = String(bd || '?');
              if (lg === 'ua') return s;
              return s.replace(/^ор\.\s*~/i, lg === 'pl' ? 'ok. ~' : 'ca. ~');
            };
            const ownerF = state.treeExcludedOwner || 'all';
            const reasonF = state.treeExcludedReason || 'all';
            const visEx = scopedEx.filter(c => {
              if (ownerF !== 'all' && c.ownerKey !== ownerF) return false;
              if (reasonF !== 'all' && c.reasonCode !== reasonF) return false;
              return true;
            });
            const rootCnt = scopedEx.filter(c => c.ownerKey === 'root').length;
            const spCnt = scopedEx.filter(c => c.ownerKey === activeSpKey).length;
            const rootNm = tr(`${r.name || ''} ${r.surname || ''}`.trim());
            const spNm = activeSpouse ? tr(`${activeSpouse.name || ''} ${activeSpouse.surname || ''}`.trim()) : '';
            const roleStyle = (rk) => rk === 'child'
              ? 'bg-sageLight text-sage border-sage/25'
              : (rk === 'spouse' ? 'bg-ochreLight text-ochre border-ochre/25' : 'bg-burgundyLight text-burgundy border-burgundy/25');
            const reasonStyle = (rc) => rc === 'death_conflict'
              ? 'bg-red-50 text-red-700 border-red-200'
              : (rc === 'marriage_conflict' ? 'bg-amber-50 text-amber-800 border-amber-200' : (rc === 'ambiguous_namesake' ? 'bg-ochreLight text-ochre border-ochre/30' : 'bg-slate-100 text-slate-700 border-slate-200'));
            const reasonCounts = {};
            for (const c of scopedEx) reasonCounts[c.reasonCode] = (reasonCounts[c.reasonCode] || 0) + 1;
            const presentReasons = Object.keys(exT.reasons).filter(k => reasonCounts[k]);
            const isOpen = !!state.treeExcludedOpen;
            const mkConfirmAttrs = (c) => {
              const isCh = c.role === 'child';
              const childId = isCh ? (c.id || '') : (c.ownerBirthId || rootBid || rootId || '');
              const currentId = isCh ? (c.ownerBirthId || rootBid || rootId || '') : (c.id || '');
              const qStr = `${c.surname || ''} ${c.name || ''}`.trim();
              return `data-ex-rel-type="${esc(c.relType || 'father_of')}" data-ex-child-id="${esc(childId)}" data-ex-current-id="${esc(currentId)}" data-ex-label="${esc(`${c.name || ''} ${c.surname || ''}`.trim())}" data-ex-role="${esc(exT.roles[c.role] || c.roleLabel || '')}" data-ex-query="${esc(qStr)}" data-ex-reason="${esc(trReasonDetail(c))}" data-ex-reason-badge="${esc(trReasonBadge(c))}"`;
            };
            const mkOpenAttrs = (c) => {
              if (c.entryType === 'search') {
                return `data-find-sur="${esc(c.surname || '')}" data-find-name="${esc(c.name || '')}" data-find-year="${esc(c.year || '')}"`;
              }
              if (c.personId) return `data-ex-open-type="person" data-ex-open-id="${esc(c.personId)}"`;
              if (c.id) return `data-ex-open-type="${esc(c.entryType || 'birth')}" data-ex-open-id="${esc(c.id)}"`;
              return `data-find-sur="${esc(c.surname || '')}" data-find-name="${esc(c.name || '')}" data-find-year="${esc(c.year || '')}"`;
            };
            return `
            <div id="ft-excluded-block" class="rounded-2xl border border-borderwarm bg-parchment/80 overflow-hidden">
              <button type="button" id="ft-excluded-toggle" aria-expanded="${isOpen ? 'true' : 'false'}" class="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-ivory/80 transition-colors">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="w-7 h-7 rounded-lg bg-ochreLight border border-ochre/25 text-ochre flex items-center justify-center shrink-0">
                    <i data-lucide="filter-x" class="w-3.5 h-3.5"></i>
                  </span>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="text-sm font-semibold text-ink">${esc(exT.title)}</span>
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-ochreLight text-ochre border border-ochre/25">${scopedEx.length}</span>
                    </div>
                    <p class="text-xs text-muted truncate">${esc(exT.subPrefix)} <span class="font-medium text-ink">${esc(rootNm)}</span>${spNm && spCnt ? ` ${esc(exT.subAnd)} <span class="font-medium text-ink">${esc(spNm)}</span>` : ''}${esc(exT.subSuffix)}</p>
                  </div>
                </div>
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-burgundy shrink-0">
                  <span class="hidden sm:inline">${esc(isOpen ? exT.collapse : exT.expand)}</span>
                  <i data-lucide="chevron-down" class="w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}"></i>
                </span>
              </button>
              ${isOpen ? `
              <div class="border-t border-borderwarm bg-white">
                <div class="px-4 py-2.5 bg-parchment/60 border-b border-borderwarm flex flex-wrap items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" data-ex-owner="all" class="ft-ex-owner-btn px-2.5 py-1 rounded-lg text-xs font-semibold border ${ownerF === 'all' ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${esc(exT.all)} (${scopedEx.length})</button>
                    ${rootCnt ? `<button type="button" data-ex-owner="root" class="ft-ex-owner-btn px-2.5 py-1 rounded-lg text-xs font-semibold border ${ownerF === 'root' ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${esc(rootNm)} (${rootCnt})</button>` : ''}
                    ${spCnt && spNm ? `<button type="button" data-ex-owner="${esc(activeSpKey)}" class="ft-ex-owner-btn px-2.5 py-1 rounded-lg text-xs font-semibold border ${ownerF === activeSpKey ? 'bg-burgundy text-white border-burgundy' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${esc(spNm)} (${spCnt})</button>` : ''}
                  </div>
                  ${presentReasons.length > 1 ? `
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" data-ex-reason="all" class="ft-ex-reason-btn px-2 py-1 rounded-lg text-[11px] font-medium border ${reasonF === 'all' ? 'bg-ink text-white border-ink' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${esc(exT.allReasons)}</button>
                    ${presentReasons.map(rk => `<button type="button" data-ex-reason="${rk}" class="ft-ex-reason-btn px-2 py-1 rounded-lg text-[11px] font-medium border ${reasonF === rk ? 'bg-ink text-white border-ink' : 'bg-white text-muted border-borderwarm hover:text-ink'}">${esc(exT.reasons[rk])}</button>`).join('')}
                  </div>` : ''}
                </div>
                ${visEx.length ? `
                <div class="hidden md:block overflow-x-auto">
                  <table class="w-full text-left border-collapse">
                    <thead>
                      <tr class="border-b border-borderwarm bg-ivory/40 text-[11px] uppercase tracking-wider text-muted font-semibold">
                        <th class="py-2.5 px-4 w-24">${esc(exT.colRole)}</th>
                        <th class="py-2.5 px-3 w-40">${esc(exT.colOwner)}</th>
                        <th class="py-2.5 px-3 w-52">${esc(exT.colPerson)}</th>
                        <th class="py-2.5 px-3">${esc(exT.colReason)}</th>
                        <th class="py-2.5 px-4 text-right w-44">${esc(exT.colActions)}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-borderwarm/70 text-sm">
                      ${visEx.map(c => {
                        const dispId = c.personId ? `#${c.personId}` : (c.id ? `#${c.id}` : (c.candidatesCount ? `${c.candidatesCount} ${exT.recsShort}` : ''));
                        const isSearch = c.entryType === 'search';
                        const cName = tr(`${c.name || ''} ${c.surname || ''}`.trim());
                        const cOwner = tr(c.ownerName || '');
                        const cVill = tr(c.village || '', 'village');
                        const cRole = exT.roles[c.role] || c.roleLabel || '';
                        return `
                        <tr class="hover:bg-parchment/60 transition-colors">
                          <td class="py-3 px-4 align-top"><span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${roleStyle(c.role)}">${esc(cRole)}</span></td>
                          <td class="py-3 px-3 align-top">
                            <div class="text-xs font-semibold text-ink">${esc(cOwner)}</div>
                            ${c.ownerPersonId ? `<div class="text-[11px] font-mono text-muted">#${esc(c.ownerPersonId)}</div>` : ''}
                          </td>
                          <td class="py-3 px-3 align-top">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <span class="font-semibold text-ink">${esc(cName)}</span>
                              ${dispId ? `<span class="text-[11px] font-mono text-muted">${esc(dispId)}</span>` : ''}
                            </div>
                            <div class="text-xs text-muted mt-0.5">${esc(trBirthDate(c.birthDate))}${cVill ? ` · ${esc(cVill)}` : ''}</div>
                          </td>
                          <td class="py-3 px-3 align-top">
                            <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${reasonStyle(c.reasonCode)} mb-1">${esc(trReasonBadge(c))}</span>
                            <p class="text-xs text-muted leading-snug">${esc(trReasonDetail(c))}</p>
                          </td>
                          <td class="py-3 px-4 align-top text-right">
                            <div class="inline-flex items-center justify-end gap-1.5">
                              <button type="button" class="${isSearch ? 'ft-find-person-btn' : 'ft-ex-open-btn'} px-2.5 py-1.5 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy hover:text-burgundy inline-flex items-center gap-1" ${mkOpenAttrs(c)}>
                                <i data-lucide="${isSearch ? 'search' : 'external-link'}" class="w-3 h-3"></i>
                                ${esc(isSearch ? exT.find : exT.open)}
                              </button>
                              <button type="button" class="ft-ex-confirm-btn px-2.5 py-1.5 rounded-lg bg-sage text-white text-xs font-semibold hover:opacity-95 inline-flex items-center gap-1" ${mkConfirmAttrs(c)}>
                                <i data-lucide="user-check" class="w-3 h-3"></i>
                                ${esc(exT.confirm)}
                              </button>
                            </div>
                          </td>
                        </tr>`;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
                <div class="md:hidden divide-y divide-borderwarm/70">
                  ${visEx.map(c => {
                    const dispId = c.personId ? `#${c.personId}` : (c.id ? `#${c.id}` : (c.candidatesCount ? `${c.candidatesCount} ${exT.recsShort}` : ''));
                    const isSearch = c.entryType === 'search';
                    const cName = tr(`${c.name || ''} ${c.surname || ''}`.trim());
                    const cOwner = tr(c.ownerName || '');
                    const cVill = tr(c.village || '', 'village');
                    const cRole = exT.roles[c.role] || c.roleLabel || '';
                    return `
                    <div class="p-3.5 space-y-2">
                      <div class="flex items-start justify-between gap-2">
                        <div>
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${roleStyle(c.role)}">${esc(cRole)}</span>
                            <span class="text-[11px] text-muted">${esc(exT.forOwner)} <strong class="text-ink">${esc(cOwner)}</strong></span>
                          </div>
                          <p class="font-semibold text-sm text-ink mt-1">${esc(cName)} ${dispId ? `<span class="text-xs font-mono font-normal text-muted">${esc(dispId)}</span>` : ''}</p>
                          <p class="text-xs text-muted">${esc(trBirthDate(c.birthDate))}${cVill ? ` · ${esc(cVill)}` : ''}</p>
                        </div>
                        <span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${reasonStyle(c.reasonCode)}">${esc(trReasonBadge(c))}</span>
                      </div>
                      <p class="text-xs text-muted leading-snug">${esc(trReasonDetail(c))}</p>
                      <div class="flex items-center gap-2 pt-1">
                        <button type="button" class="${isSearch ? 'ft-find-person-btn' : 'ft-ex-open-btn'} flex-1 py-1.5 rounded-lg border border-borderwarm bg-white text-xs font-semibold text-ink hover:border-burgundy inline-flex items-center justify-center gap-1" ${mkOpenAttrs(c)}>
                          <i data-lucide="${isSearch ? 'search' : 'external-link'}" class="w-3 h-3"></i> ${esc(isSearch ? exT.find : exT.open)}
                        </button>
                        <button type="button" class="ft-ex-confirm-btn flex-1 py-1.5 rounded-lg bg-sage text-white text-xs font-semibold inline-flex items-center justify-center gap-1" ${mkConfirmAttrs(c)}>
                          <i data-lucide="user-check" class="w-3 h-3"></i> ${esc(exT.confirm)}
                        </button>
                      </div>
                    </div>`;
                  }).join('')}
                </div>` : `<div class="p-5 text-center text-xs text-muted">${esc(exT.empty)}</div>`}
                <div class="px-4 py-2.5 bg-parchment/60 border-t border-borderwarm text-[11px] text-muted flex items-center gap-1.5">
                  <i data-lucide="info" class="w-3.5 h-3.5 text-ochre shrink-0"></i>
                  <span>${esc(exT.footer)}</span>
                </div>
              </div>` : ''}
            </div>`;
          })()}
        </div>
      `;
    }

    function syncTreeCanvasSize(centerAfter = false) {
      const vp = document.getElementById('ft-viewport');
      const sz = document.getElementById('ft-sizer');
      const cv = document.getElementById('ft-canvas');
      if (!vp || !sz || !cv) return;
      const z = state.treeZoom || 1;
      const da = document.getElementById('ft-descendants-anchor');
      const stem = document.getElementById('ft-down-stem');
      cv.style.paddingLeft = '';
      cv.style.paddingRight = '';
      if (da) da.style.transform = '';
      if (stem) { stem.style.marginTop = ''; stem.style.height = ''; }
      cv.style.transform = `scale(${z})`;

      document.querySelectorAll('#ft-canvas .ft-multi-child-wrap').forEach(mcw => {
        const wR = mcw.getBoundingClientRect();
        mcw.querySelectorAll(':scope > .ft-mc-bridge').forEach(br => {
          const fromEl = mcw.querySelector(`:scope > [data-mc-slot="${br.dataset.mcFrom}"] > .ft-node`);
          const toEl = mcw.querySelector(`:scope > [data-mc-slot="${br.dataset.mcTo}"] > .ft-node`);
          if (!fromEl || !toEl) return;
          const fR = fromEl.getBoundingClientRect();
          const tR = toEl.getBoundingClientRect();
          const x1 = (fR.right - wR.left) / z;
          const x2 = (tR.left - wR.left) / z;
          const yMid = ((fR.top + fR.height / 2) - wR.top) / z;
          if (x2 > x1) {
            br.style.left = `${x1.toFixed(1)}px`;
            br.style.top = `${yMid.toFixed(1)}px`;
            br.style.width = `${(x2 - x1).toFixed(1)}px`;
            br.style.opacity = '1';
          }
        });
      });

      document.querySelectorAll('#ft-canvas .ft-desc-multi-wrap').forEach(mw => {
        const wR = mw.getBoundingClientRect();
        const cols = Array.from(mw.children).filter(c => c.classList.contains('ft-desc-inactive-union') || c.classList.contains('ft-desc-active-pair'));
        const bridges = Array.from(mw.querySelectorAll(':scope > .ft-desc-inact-bridge'));
        bridges.forEach((br, bi) => {
          const cLeft = cols[bi];
          const cRight = cols[bi + 1];
          if (!cLeft || !cRight) return;
          const leftCard = cLeft.classList.contains('ft-desc-active-pair')
            ? cLeft.querySelector(':scope > .ft-mini-couple > .ft-node:last-of-type')
            : cLeft.querySelector(':scope > .ft-node');
          const rightCard = cRight.classList.contains('ft-desc-active-pair')
            ? cRight.querySelector(':scope > .ft-mini-couple > .ft-node:first-of-type')
            : cRight.querySelector(':scope > .ft-node');
          if (!leftCard || !rightCard) return;
          const lR = leftCard.getBoundingClientRect();
          const rR = rightCard.getBoundingClientRect();
          const x1 = (lR.right - wR.left) / z;
          const x2 = (rR.left - wR.left) / z;
          const yMid = ((lR.top + lR.height / 2) - wR.top) / z;
          if (x2 > x1) {
            br.style.left = `${x1.toFixed(1)}px`;
            br.style.top = `${yMid.toFixed(1)}px`;
            br.style.width = `${(x2 - x1).toFixed(1)}px`;
            br.style.opacity = '1';
          }
        });
      });

      document.querySelectorAll('#ft-canvas .ft-down-col').forEach(col => {
        const blood = col.querySelector(':scope > .ft-down-wrap > .ft-mini-couple > [data-blood="1"], :scope > .ft-down-wrap > .ft-desc-multi-wrap > .ft-desc-active-pair > .ft-mini-couple > [data-blood="1"], :scope > .ft-down-wrap > .ft-multi-child-wrap > .ft-mc-center > [data-blood="1"]');
        if (blood) {
          const colR = col.getBoundingClientRect();
          const bR = blood.getBoundingClientRect();
          const relCenterPx = ((bR.left + bR.width / 2) - colR.left) / z;
          col.style.setProperty('--drop-x', `${relCenterPx.toFixed(1)}px`);
          const colW = colR.width / z;
          const halfW = colW / 2;
          if (Math.abs(relCenterPx - halfW) > 2) {
            const barL = Math.max(0, Math.min(halfW, relCenterPx) - 1);
            const barR = Math.max(0, (colW - Math.max(halfW, relCenterPx)) - 1);
            col.style.setProperty('--only-l', `${barL.toFixed(1)}px`);
            col.style.setProperty('--only-r', `${barR.toFixed(1)}px`);
            col.classList.add('ft-only-offset');
          } else {
            col.classList.remove('ft-only-offset');
          }
        } else {
          col.style.setProperty('--drop-x', '50%');
          col.classList.remove('ft-only-offset');
        }
      });

      const ct = document.getElementById('ft-couple-trees');
      const lc = document.getElementById('ft-left-card');
      const rc = document.getElementById('ft-right-card');
      const br = document.getElementById('ft-couple-bridge');
      let focusXInCanvas = null;

      if (ct && lc && rc && br) {
        const cvR = cv.getBoundingClientRect();
        const ctR = ct.getBoundingClientRect();
        const lR = lc.getBoundingClientRect();
        const rR = rc.getBoundingClientRect();
        const x1 = (lR.right - ctR.left) / z;
        const x2 = (rR.left - ctR.left) / z;
        const yMid = ((lR.top + lR.height / 2) - ctR.top) / z;
        if (x2 > x1) {
          br.style.left = `${x1}px`;
          br.style.top = `${yMid}px`;
          br.style.width = `${x2 - x1}px`;
          br.style.opacity = '1';
        }
        const bridgeMidClientX = (lR.right + rR.left) / 2;
        focusXInCanvas = (bridgeMidClientX - cvR.left) / z;

        if (da && stem) {
          const pill = br.querySelector('.ft-spouse-pill') || br;
          const pillR = pill.getBoundingClientRect();
          const daR = da.getBoundingClientRect();
          const daCenterClientX = daR.left + daR.width / 2;
          const shiftX = (bridgeMidClientX - daCenterClientX) / z;

          // Ensure shifted descendants do not clip past left/right edges of canvas
          const newLeftInCv = (daR.left - cvR.left) / z + shiftX;
          const newRightInCv = (daR.right - cvR.left) / z + shiftX;
          const cvNatW = cv.offsetWidth || 300;
          let padL = 0;
          if (newLeftInCv < 0) {
            padL = Math.ceil(-newLeftInCv + 16);
            cv.style.paddingLeft = `${padL}px`;
          }
          if (newRightInCv > cvNatW) {
            cv.style.paddingRight = `${Math.ceil(newRightInCv - cvNatW + 16)}px`;
          }
          if (padL > 0) focusXInCanvas += padL;

          da.style.transform = `translateX(${shiftX.toFixed(1)}px)`;

          // Connect vertical stem straight up to the bottom edge of the marriage pill
          const gapAboveBottom = Math.max(0, (ctR.bottom - pillR.bottom) / z);
          stem.style.marginTop = `-${gapAboveBottom.toFixed(1)}px`;
          stem.style.height = `${(gapAboveBottom + 24).toFixed(1)}px`;
        }

        // Multi-marriage alignment (v25.25): align inactive spouse cards vertically to active couple & draw horizontal marriage bridges
        const multiEl = document.getElementById('ft-multi-unions');
        const activeUnionEl = document.getElementById('ft-union-active');
        if (multiEl && activeUnionEl) {
          activeUnionEl.style.marginLeft = '';
          activeUnionEl.style.marginRight = '';
          const rootIsWifeMulti = multiEl.dataset.rootIsWife === '1';
          // Prevent shifted active descendants from colliding with extra spouse columns
          if (da) {
            const daShiftedR = da.getBoundingClientRect();
            const auR = activeUnionEl.getBoundingClientRect();
            if (!rootIsWifeMulti && daShiftedR.right > auR.right) {
              activeUnionEl.style.marginRight = `${Math.ceil((daShiftedR.right - auR.right) / z + 16)}px`;
            } else if (rootIsWifeMulti && daShiftedR.left < auR.left) {
              activeUnionEl.style.marginLeft = `${Math.ceil((auR.left - daShiftedR.left) / z + 16)}px`;
            }
          }
          const multiR = multiEl.getBoundingClientRect();
          const lR2 = lc.getBoundingClientRect();
          const rR2 = rc.getBoundingClientRect();
          const cardTopInMulti = Math.max(0, (lR2.top - multiR.top) / z);
          multiEl.querySelectorAll('.ft-extra-top-spacer').forEach(sp => {
            sp.style.height = `${cardTopInMulti.toFixed(1)}px`;
          });
          const yMidMulti = cardTopInMulti + (lR2.height / z) / 2;
          const extraEls = Array.from(multiEl.querySelectorAll('.ft-union-extra'));
          if (!rootIsWifeMulti) {
            let prevRight = (rR2.right - multiR.left) / z;
            for (const ex of extraEls) {
              const exIdx = ex.dataset.extraIdx;
              const exCard = document.getElementById(`ft-extra-card-${exIdx}`);
              const exBridge = multiEl.querySelector(`.ft-extra-bridge[data-extra-bridge="${exIdx}"]`);
              if (exCard && exBridge) {
                const exR = exCard.getBoundingClientRect();
                const exLeft = (exR.left - multiR.left) / z;
                if (exLeft > prevRight) {
                  exBridge.style.left = `${prevRight.toFixed(1)}px`;
                  exBridge.style.top = `${yMidMulti.toFixed(1)}px`;
                  exBridge.style.width = `${(exLeft - prevRight).toFixed(1)}px`;
                  exBridge.style.opacity = '1';
                }
                prevRight = (exR.right - multiR.left) / z;
              }
            }
          } else {
            let nextLeft = (lR2.left - multiR.left) / z;
            for (let i = extraEls.length - 1; i >= 0; i--) {
              const ex = extraEls[i];
              const exIdx = ex.dataset.extraIdx;
              const exCard = document.getElementById(`ft-extra-card-${exIdx}`);
              const exBridge = multiEl.querySelector(`.ft-extra-bridge[data-extra-bridge="${exIdx}"]`);
              if (exCard && exBridge) {
                const exR = exCard.getBoundingClientRect();
                const exRight = (exR.right - multiR.left) / z;
                if (nextLeft > exRight) {
                  exBridge.style.left = `${exRight.toFixed(1)}px`;
                  exBridge.style.top = `${yMidMulti.toFixed(1)}px`;
                  exBridge.style.width = `${(nextLeft - exRight).toFixed(1)}px`;
                  exBridge.style.opacity = '1';
                }
                nextLeft = (exR.left - multiR.left) / z;
              }
            }
          }
        }
      }

      const natW = Math.max(cv.offsetWidth, cv.scrollWidth) || 300;
      const natH = Math.max(cv.offsetHeight, cv.scrollHeight) || 200;
      sz.style.width = `${Math.ceil(natW * z)}px`;
      sz.style.height = `${Math.ceil(natH * z)}px`;

      if (centerAfter) {
        if (vp.scrollWidth > vp.clientWidth) {
          if (focusXInCanvas !== null) {
            const targetScrollL = Math.round(focusXInCanvas * z - vp.clientWidth / 2);
            vp.scrollLeft = Math.max(0, Math.min(vp.scrollWidth - vp.clientWidth, targetScrollL));
          } else {
            vp.scrollLeft = Math.round((vp.scrollWidth - vp.clientWidth) / 2);
          }
        }
      }
    }

    async function ensureTreeData() {
      const pt = state.profileTarget;
      if (!pt || !pt.id) return;
      const key = `${pt.type || 'birth'}:${pt.id}:${pt.role || ''}`;
      if (state.treeKey === key && state.treeData) return;
      state.treeKey = key;
      state.treeData = null;
      state.treeError = '';
      state.treeLoading = true;
      if (!state.treeZoom) state.treeZoom = 1;
      state.treeSpouseIdx = null;
      state.treePartnerOtherIdx = -1;
      state.treeDescSpouseIdx = {};
      state.treeExcludedOpen = false;
      state.treeExcludedOwner = 'all';
      state.treeExcludedReason = 'all';
      const mount = document.getElementById('family-tree-mount');
      if (mount) { mount.innerHTML = renderFamilyTreeBlock(); lucide.createIcons(); }
      try {
        const qs = new URLSearchParams({ type: pt.type || 'birth', id: pt.id, role: pt.role || '' });
        state.treeData = await apiGet(`tree?${qs.toString()}`);
      } catch (e) {
        state.treeError = e.message || String(e);
      } finally {
        state.treeLoading = false;
        if (state.route === 'person' && state.personTab === 'family') {
          document.getElementById('app-root').innerHTML = renderPersonPage();
          bindPersonEvents();
          lucide.createIcons();
          syncTreeCanvasSize(true);
        }
      }
    }

    async function switchTreePersonInPlace({ type = 'birth', id, role = '', dir = 'side', label = '' }) {
      if (!id || state._treeSwitching) return;
      state._treeSwitching = true;
      const vp = document.getElementById('ft-viewport');
      const inner = document.getElementById('ft-canvas-inner');
      let toast = null;
      if (inner) {
        inner.classList.remove('ft-anim-up', 'ft-anim-down', 'ft-anim-side');
        inner.classList.add(dir === 'up' ? 'ft-exit-up' : (dir === 'down' ? 'ft-exit-down' : 'ft-exit-side'));
      }
      if (vp) {
        toast = document.createElement('div');
        toast.className = 'ft-tree-toast';
        toast.innerHTML = `<span class="inline-block w-2 h-2 rounded-full bg-white animate-pulse"></span><span>${esc(label ? 'Переходимо: ' + label : 'Оновлюємо дерево…')}</span>`;
        vp.prepend(toast);
      }
      const savedScrollY = window.scrollY;
      try {
        const qs = new URLSearchParams({ type: type || 'birth', id: String(id), role: role || '' });
        const [newProfile, newTree] = await Promise.all([
          apiGet(`profile?${qs.toString()}`),
          apiGet(`tree?${qs.toString()}`)
        ]);
        state.route = 'person';
        state.personTab = 'family';
        state.profileTarget = { type: type || 'birth', id: String(id), role: role || '' };
        state.personData = newProfile;
        state.treeData = newTree;
        state.treeKey = `${type || 'birth'}:${id}:${role || ''}`;
        state.treeError = '';
        state.treeLoading = false;
        state.treeSpouseIdx = null;
        state.treePartnerOtherIdx = -1;
      state.treeDescSpouseIdx = {};
        state.treeExcludedOpen = false;
        state.treeExcludedOwner = 'all';
        state.treeExcludedReason = 'all';
        if (!state.treeZoom) state.treeZoom = 1;
        state.treeAnimDir = dir || 'side';
        const newHash = type === 'birth'
          ? `#/person/${encodeURIComponent(id)}`
          : `#/profile/${type}/${encodeURIComponent(id)}${role ? '/' + role : ''}`;
        try { history.pushState(null, '', newHash); } catch (_) {
          state._skipNextHash = true;
          window.location.hash = newHash;
        }
        try { await loadCardCabinet(); } catch (_) {}
        const root = document.getElementById('app-root');
        if (root) {
          root.innerHTML = renderPersonPage();
          bindPersonEvents();
          lucide.createIcons();
          requestAnimationFrame(() => {
            syncTreeCanvasSize(true);
            if (!state.treeFullscreen) window.scrollTo(0, savedScrollY);
          });
        }
      } catch (e) {
        if (toast) toast.remove();
        if (inner) inner.classList.remove('ft-exit-up', 'ft-exit-down', 'ft-exit-side');
        console.error('switchTreePersonInPlace error:', e);
      } finally {
        state._treeSwitching = false;
      }
    }
