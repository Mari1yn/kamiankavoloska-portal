// =========================================================================
// DALO Civil Registry: Marriage Acts (ДАЛО Р-3321-21-3, 1940)
// Variant A: Separate table civil_marriages + FTS5 + linked canonical persons
// =========================================================================

function fallbackSplitCsv(raw) {
  return String(raw || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

function fallbackInClause(col, vals, binds) {
  const ph = vals.map(() => '?').join(',');
  binds.push(...vals);
  return `${col} IN (${ph})`;
}

export async function handleCivilMarriagesList(db, url, helpers = {}) {
  const vocab = helpers.vocab || null;
  const expandTerms = helpers.expandTerms || null;
  const buildInClause = helpers.buildInClause || fallbackInClause;
  const splitCsv = helpers.splitCsv || fallbackSplitCsv;

  const q = (url.searchParams.get('q') || '').trim();
  const modeRaw = (url.searchParams.get('mode') || 'variants').toLowerCase();
  const mode = ['exact', 'variants', 'fuzzy'].includes(modeRaw) ? modeRaw : 'variants';
  const surnamesRaw = splitCsv(url.searchParams.get('surnames'));
  const namesRaw = splitCsv(url.searchParams.get('names'));
  const villagesRaw = splitCsv(url.searchParams.get('villages') || url.searchParams.get('village'));
  const fatherRaw = (url.searchParams.get('father') || '').trim();
  const nationality = (url.searchParams.get('nationality') || '').trim().toLowerCase();
  const marital = (url.searchParams.get('marital') || '').trim().toLowerCase();
  const year = (url.searchParams.get('year') || '').trim();
  const birthYearFrom = parseInt(url.searchParams.get('birthYearFrom') || '', 10);
  const birthYearTo = parseInt(url.searchParams.get('birthYearTo') || '', 10);

  const pageSizeParam = Number(url.searchParams.get('pageSize') || url.searchParams.get('limit') || 50);
  const limit = Math.min(200, Math.max(1, pageSizeParam || 50));
  const pageParam = parseInt(url.searchParams.get('page') || '', 10);
  const offset = !Number.isNaN(pageParam) && pageParam >= 1
    ? (pageParam - 1) * limit
    : Math.max(0, Number(url.searchParams.get('offset') || 0));

  const surExp = (surnamesRaw.length && expandTerms && vocab)
    ? expandTerms(surnamesRaw, 'surname', mode, vocab, 24)
    : { values: surnamesRaw, matched: surnamesRaw };
  const nameExp = (namesRaw.length && expandTerms && vocab)
    ? expandTerms(namesRaw, 'name', mode, vocab, 24)
    : { values: namesRaw, matched: namesRaw };
  const fatherExp = (fatherRaw && expandTerms && vocab)
    ? expandTerms([fatherRaw], 'name', mode, vocab, 16)
    : { values: fatherRaw ? [fatherRaw] : [], matched: fatherRaw ? [fatherRaw] : [] };

  const conds = [];
  const binds = [];
  let fromSql = 'FROM civil_marriages cm';

  if (q) {
    if (/^cm-\d+$/i.test(q)) {
      conds.push('UPPER(cm.id) = UPPER(?)');
      binds.push(q);
    } else {
      const cleanQ = q.replace(/["'*()]/g, ' ').trim();
      const toks = cleanQ.split(/\s+/).filter(Boolean).slice(0, 6);
      if (toks.length) {
        fromSql = 'FROM civil_marriages_fts f JOIN civil_marriages cm ON cm.id = f.id';
        conds.push('civil_marriages_fts MATCH ?');
        binds.push(toks.map(t => `"${t}"*`).join(' AND '));
      }
    }
  }

  if (surExp.values.length) {
    const c1 = buildInClause('cm.groom_surname_before', surExp.values, binds);
    const c2 = buildInClause('cm.groom_surname_after', surExp.values, binds);
    const c3 = buildInClause('cm.bride_surname_before', surExp.values, binds);
    const c4 = buildInClause('cm.bride_surname_after', surExp.values, binds);
    conds.push(`(${c1} OR ${c2} OR ${c3} OR ${c4})`);
  }

  if (nameExp.values.length) {
    const c1 = buildInClause('cm.groom_name', nameExp.values, binds);
    const c2 = buildInClause('cm.bride_name', nameExp.values, binds);
    conds.push(`(${c1} OR ${c2})`);
  }

  if (villagesRaw.length) {
    conds.push(buildInClause('cm.village', villagesRaw, binds));
  }

  if (fatherExp.values.length) {
    const c1 = buildInClause('cm.groom_father', fatherExp.values, binds);
    const c2 = buildInClause('cm.bride_father', fatherExp.values, binds);
    conds.push(`(${c1} OR ${c2})`);
  }

  if (nationality) {
    const natMap = {
      ukrainian: ['Українець', 'Українка'],
      polish: ['Поляк', 'Полька'],
      jewish: ['Єврей', 'Єврейка'],
      russian: ['Росіянин', 'Росіянка'],
    };
    const vals = natMap[nationality] || [nationality];
    const c1 = buildInClause('cm.groom_nationality', vals, binds);
    const c2 = buildInClause('cm.bride_nationality', vals, binds);
    conds.push(`(${c1} OR ${c2})`);
  }

  if (marital === 'single') {
    conds.push(`(cm.groom_marital_status = 'У шлюбі не перебуває' OR cm.bride_marital_status = 'У шлюбі не перебуває')`);
  } else if (marital === 'widowed') {
    conds.push(`(cm.groom_marital_status IN ('Удовець', 'Вдівець', 'Удівець') OR cm.bride_marital_status IN ('Удова', 'Вдова'))`);
  } else if (marital === 'divorced') {
    conds.push(`(cm.groom_marital_status IN ('Розведений', 'Розлучений') OR cm.bride_marital_status IN ('Розведена', 'Розлучена'))`);
  }

  if (year && /^\d{4}$/.test(year)) {
    conds.push('cm.year = ?');
    binds.push(Number(year));
  }

  if (!Number.isNaN(birthYearFrom) || !Number.isNaN(birthYearTo)) {
    const yLo = !Number.isNaN(birthYearFrom) ? birthYearFrom : 1850;
    const yHi = !Number.isNaN(birthYearTo) ? birthYearTo : 1930;
    const gExpr = `(CASE WHEN length(cm.groom_birth_date) >= 4 AND CAST(substr(cm.groom_birth_date, -4) AS INTEGER) > 1800 THEN CAST(substr(cm.groom_birth_date, -4) AS INTEGER) WHEN CAST(cm.groom_age AS INTEGER) > 0 THEN cm.year - CAST(cm.groom_age AS INTEGER) ELSE NULL END)`;
    const bExpr = `(CASE WHEN length(cm.bride_birth_date) >= 4 AND CAST(substr(cm.bride_birth_date, -4) AS INTEGER) > 1800 THEN CAST(substr(cm.bride_birth_date, -4) AS INTEGER) WHEN CAST(cm.bride_age AS INTEGER) > 0 THEN cm.year - CAST(cm.bride_age AS INTEGER) ELSE NULL END)`;
    conds.push(`((${gExpr} BETWEEN ? AND ?) OR (${bExpr} BETWEEN ? AND ?))`);
    binds.push(yLo, yHi, yLo, yHi);
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [rowsRes, cntRes, vilRes, facetRowsRes] = await Promise.all([
    db.prepare(`SELECT cm.* ${fromSql} ${whereSql} ORDER BY cm.ark ASC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all().catch(() => ({ results: [] })),
    db.prepare(`SELECT COUNT(*) AS c ${fromSql} ${whereSql}`).bind(...binds).first().catch(() => ({ c: 0 })),
    db.prepare(`SELECT village, COUNT(*) AS c FROM civil_marriages WHERE village != '' GROUP BY village ORDER BY c DESC, village ASC`).all().catch(() => ({ results: [] })),
    db.prepare(`SELECT groom_surname_before, bride_surname_before, bride_surname_after, groom_name, bride_name, groom_father, bride_father FROM civil_marriages`).all().catch(() => ({ results: [] }))
  ]);

  // Build autocomplete facets with counts (only 180 rows, runs in <1ms)
  const surCounts = new Map();
  const nameCounts = new Map();
  const fatherCounts = new Map();
  const bump = (map, val) => {
    const s = String(val || '').trim();
    if (!s || s === '—' || s === '?') return;
    map.set(s, (map.get(s) || 0) + 1);
  };
  for (const r of (facetRowsRes.results || [])) {
    bump(surCounts, r.groom_surname_before);
    bump(surCounts, r.bride_surname_before);
    if (r.bride_surname_after && r.bride_surname_after !== r.bride_surname_before && r.bride_surname_after !== r.groom_surname_before) {
      bump(surCounts, r.bride_surname_after);
    }
    bump(nameCounts, r.groom_name);
    bump(nameCounts, r.bride_name);
    bump(fatherCounts, r.groom_father);
    bump(fatherCounts, r.bride_father);
  }
  const toSortedPairs = (m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'uk'));
  const vilList = vilRes.results || [];

  const items = (rowsRes.results || []).map(r => {
    const copy = { ...r };
    delete copy.search_text;
    return copy;
  });

  return {
    items,
    total: Number(cntRes?.c || 0),
    limit,
    offset,
    villages: vilList,
    facets: {
      surnames: toSortedPairs(surCounts),
      names: toSortedPairs(nameCounts),
      fathers: toSortedPairs(fatherCounts),
      villages: vilList.map(v => [v.village, Number(v.c || 0)])
    },
    expanded: {
      surnames: (surExp.matched || []).slice(0, 12),
      names: (nameExp.matched || []).slice(0, 12),
    }
  };
}

export async function handleCivilMarriageDetail(db, rawKey) {
  const key = decodeURIComponent(String(rawKey || '')).trim();
  if (!key) return null;
  let row = await db.prepare('SELECT * FROM civil_marriages WHERE UPPER(id) = UPPER(?) LIMIT 1').bind(key).first().catch(() => null);
  if (!row && /^\d+$/.test(key)) {
    row = await db.prepare('SELECT * FROM civil_marriages WHERE ark = ? LIMIT 1').bind(Number(key)).first().catch(() => null);
  }
  if (!row) return null;
  const record = { ...row };
  delete record.search_text;
  const [gPerson, bPerson] = await Promise.all([
    record.groom_person_id
      ? db.prepare('SELECT id, name, surname, maiden_surname, birth_year, village FROM persons WHERE id = ?').bind(record.groom_person_id).first().catch(() => null)
      : Promise.resolve(null),
    record.bride_person_id
      ? db.prepare('SELECT id, name, surname, maiden_surname, birth_year, village FROM persons WHERE id = ?').bind(record.bride_person_id).first().catch(() => null)
      : Promise.resolve(null)
  ]);
  return { record, groomPerson: gPerson || null, bridePerson: bPerson || null };
}
