// =========================================================================
// DALO Civil Registry: Death Acts (ДАЛО Р-3321-21-26, 1941)
// Variant A: Separate table civil_deaths + FTS5 + linked canonical persons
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

export async function handleCivilDeathsList(db, url, helpers = {}) {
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
  const sexRaw = (url.searchParams.get('sex') || '').trim().toLowerCase();
  const nationality = (url.searchParams.get('nationality') || '').trim().toLowerCase();
  const causeRaw = (url.searchParams.get('cause') || '').trim();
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
  let fromSql = 'FROM civil_deaths cd';

  if (q) {
    if (/^cd-\d+$/i.test(q)) {
      conds.push('UPPER(cd.id) = UPPER(?)');
      binds.push(q);
    } else {
      const cleanQ = q.replace(/["'*()]/g, ' ').trim();
      const toks = cleanQ.split(/\s+/).filter(Boolean).slice(0, 6);
      if (toks.length) {
        fromSql = 'FROM civil_deaths_fts f JOIN civil_deaths cd ON cd.id = f.id';
        conds.push('civil_deaths_fts MATCH ?');
        binds.push(toks.map(t => `"${t}"*`).join(' AND '));
      }
    }
  }

  if (surExp.values.length) {
    conds.push(buildInClause('cd.surname', surExp.values, binds));
  }

  if (nameExp.values.length) {
    conds.push(buildInClause('cd.first_name', nameExp.values, binds));
  }

  if (villagesRaw.length) {
    conds.push(buildInClause('cd.village', villagesRaw, binds));
  }

  if (fatherExp.values.length) {
    conds.push(buildInClause('cd.father_name', fatherExp.values, binds));
  }

  if (sexRaw === 'm' || sexRaw === 'ч' || sexRaw === 'male') {
    conds.push(`UPPER(cd.sex) IN ('Ч', 'M', 'ЧОЛОВІЧА')`);
  } else if (sexRaw === 'f' || sexRaw === 'ж' || sexRaw === 'female') {
    conds.push(`UPPER(cd.sex) IN ('Ж', 'F', 'ЖІНОЧА')`);
  }

  if (nationality) {
    const natMap = {
      ukrainian: ['Українець', 'Українка'],
      polish: ['Поляк', 'Полька'],
      jewish: ['Єврей', 'Єврейка'],
      russian: ['Росіянин', 'Росіянка'],
    };
    const vals = natMap[nationality] || [nationality];
    conds.push(buildInClause('cd.nationality', vals, binds));
  }

  if (causeRaw) {
    conds.push('LOWER(cd.cause_of_death) LIKE LOWER(?)');
    binds.push(`%${causeRaw}%`);
  }

  if (year && /^\d{4}$/.test(year)) {
    conds.push('cd.year = ?');
    binds.push(Number(year));
  }

  if (!Number.isNaN(birthYearFrom) || !Number.isNaN(birthYearTo)) {
    const yLo = !Number.isNaN(birthYearFrom) ? birthYearFrom : 1830;
    const yHi = !Number.isNaN(birthYearTo) ? birthYearTo : 1945;
    conds.push('(cd.birth_year BETWEEN ? AND ?)');
    binds.push(yLo, yHi);
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [rowsRes, cntRes, vilRes, facetRowsRes] = await Promise.all([
    db.prepare(`SELECT cd.* ${fromSql} ${whereSql} ORDER BY CAST(cd.ark AS INTEGER) ASC, cd.ark ASC, cd.id ASC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all().catch(() => ({ results: [] })),
    db.prepare(`SELECT COUNT(*) AS c ${fromSql} ${whereSql}`).bind(...binds).first().catch(() => ({ c: 0 })),
    db.prepare(`SELECT village, COUNT(*) AS c FROM civil_deaths WHERE village != '' GROUP BY village ORDER BY c DESC, village ASC`).all().catch(() => ({ results: [] })),
    db.prepare(`SELECT surname, first_name, father_name, cause_of_death FROM civil_deaths`).all().catch(() => ({ results: [] }))
  ]);

  const surCounts = new Map();
  const nameCounts = new Map();
  const fatherCounts = new Map();
  const causeCounts = new Map();
  const bump = (map, val) => {
    const s = String(val || '').trim();
    if (!s || s === '—' || s === '?' || s === '-') return;
    map.set(s, (map.get(s) || 0) + 1);
  };
  for (const r of (facetRowsRes.results || [])) {
    bump(surCounts, r.surname);
    bump(nameCounts, r.first_name);
    bump(fatherCounts, r.father_name);
    bump(causeCounts, r.cause_of_death);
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
      causes: toSortedPairs(causeCounts).slice(0, 40),
      villages: vilList.map(v => [v.village, Number(v.c || 0)])
    },
    expanded: {
      surnames: (surExp.matched || []).slice(0, 12),
      names: (nameExp.matched || []).slice(0, 12),
    }
  };
}

export async function handleCivilDeathDetail(db, rawKey) {
  const key = decodeURIComponent(String(rawKey || '')).trim();
  if (!key) return null;
  let row = await db.prepare('SELECT * FROM civil_deaths WHERE UPPER(id) = UPPER(?) LIMIT 1').bind(key).first().catch(() => null);
  if (!row) {
    row = await db.prepare('SELECT * FROM civil_deaths WHERE ark = ? LIMIT 1').bind(key).first().catch(() => null);
  }
  if (!row) return null;
  const record = { ...row };
  delete record.search_text;
  const person = record.person_id
    ? await db.prepare('SELECT id, name, surname, maiden_surname, birth_year, death_year, village FROM persons WHERE id = ?').bind(record.person_id).first().catch(() => null)
    : null;
  return { record, person: person || null };
}
