// Marriage Permits (ЛМУМ, шифр Рл 709, 1806–1844) API module

function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (_) {
    return fallback;
  }
}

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

export function hydratePermitRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    file_name: row.file_name || '',
    verso_file: row.verso_file || '',
    doc_type: row.doc_type || 'marriage_permit',
    doc_date: row.doc_date || '',
    year: row.year || null,
    language: row.language || '',
    groom_name: row.groom_name || '',
    groom_surname: row.groom_surname || '',
    groom_father: row.groom_father || '',
    groom_status: row.groom_status || '',
    groom_village: row.groom_village || '',
    groom_house: row.groom_house || '',
    bride_name: row.bride_name || '',
    bride_surname: row.bride_surname || '',
    bride_father: row.bride_father || '',
    bride_status: row.bride_status || '',
    bride_village: row.bride_village || '',
    bride_house: row.bride_house || '',
    extra_persons: row.extra_persons || '',
    issuer: row.issuer || '',
    d1_marriage_id: row.d1_marriage_id || '',
    d1_match_note: row.d1_match_note || '',
    confidence: row.confidence || '',
    original_text: row.original_text || '',
    translation_uk: row.translation_uk || '',
    scan_url: row.scan_url || '',
    tags: parseJsonSafe(row.tags_json, []),
    diffs: parseJsonSafe(row.diff_json, []),
    groom_person_id: row.groom_person_id || null,
    bride_person_id: row.bride_person_id || null,
  };
}

export async function fetchPermitsForMarriage(db, marriageId) {
  const mid = String(marriageId || '').trim();
  if (!mid) return [];
  try {
    const res = await db.prepare(
      `SELECT * FROM marriage_permits WHERE d1_marriage_id = ? ORDER BY doc_date ASC, file_name ASC`
    ).bind(mid).all();
    return (res.results || []).map(hydratePermitRow);
  } catch (_) {
    return [];
  }
}

function buildSafeFtsMatch(rawQ) {
  const tokens = String(rawQ || '')
    .replace(/["'*():^~]/g, ' ')
    .trim()
    .split(/\s+/)
    .map(t => t.replace(/[^\p{L}\p{N}_.-]/gu, ''))
    .filter(t => t.length >= 2);
  if (!tokens.length) return '';
  return tokens.map(t => `"${t}"*`).join(' AND ');
}

function addCount(map, val) {
  const s = String(val || '').trim();
  if (!s || s === '—' || s === '?' || s === '-') return;
  map.set(s, (map.get(s) || 0) + 1);
}

function mapToSortedPairs(map) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'uk'));
}

export async function getPermitsFacets(db) {
  const [summaryRow, dtRes, allMetaRes] = await Promise.all([
    db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN COALESCE(d1_marriage_id, '') != '' THEN 1 ELSE 0 END) AS linked,
        SUM(CASE WHEN COALESCE(d1_marriage_id, '') = '' THEN 1 ELSE 0 END) AS unlinked
      FROM marriage_permits
    `).first(),
    db.prepare(`
      SELECT doc_type, COUNT(*) AS c
      FROM marriage_permits
      GROUP BY doc_type
    `).all(),
    db.prepare(`
      SELECT groom_surname, bride_surname, groom_name, bride_name, groom_village, bride_village, tags_json
      FROM marriage_permits
    `).all(),
  ]);

  const doc_types = {};
  for (const r of (dtRes.results || [])) {
    if (r.doc_type) doc_types[r.doc_type] = Number(r.c || 0);
  }

  const tags = {
    widow_widower: 0,
    alias_surname: 0,
    adds_parents: 0,
    guardianship: 0,
    military: 0,
    external_parish: 0,
    prymak: 0,
  };
  const surnameMap = new Map();
  const nameMap = new Map();
  const villageMap = new Map();

  for (const r of (allMetaRes.results || [])) {
    addCount(surnameMap, r.groom_surname);
    addCount(surnameMap, r.bride_surname);
    addCount(nameMap, r.groom_name);
    addCount(nameMap, r.bride_name);
    addCount(villageMap, r.groom_village);
    addCount(villageMap, r.bride_village);
    if (r.tags_json && r.tags_json !== '[]') {
      const arr = parseJsonSafe(r.tags_json, []);
      if (Array.isArray(arr)) {
        for (const t of arr) {
          tags[t] = (tags[t] || 0) + 1;
        }
      }
    }
  }

  return {
    total: Number(summaryRow?.total || 0),
    linked: Number(summaryRow?.linked || 0),
    unlinked: Number(summaryRow?.unlinked || 0),
    doc_types,
    tags,
    surnames: mapToSortedPairs(surnameMap),
    names: mapToSortedPairs(nameMap),
    villages: mapToSortedPairs(villageMap),
  };
}

export async function handlePermitsList(db, url, helpers = {}) {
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
  const tag = (url.searchParams.get('tag') || '').trim();
  const docType = (url.searchParams.get('doc_type') || '').trim();
  const unlinked = url.searchParams.get('unlinked') === '1';
  const yearFrom = parseInt(url.searchParams.get('year_from') || '', 10);
  const yearTo = parseInt(url.searchParams.get('year_to') || '', 10);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(5, parseInt(url.searchParams.get('pageSize') || '25', 10) || 25));
  const offset = (page - 1) * pageSize;

  const conds = [];
  const binds = [];
  const expanded = { surnames: [], names: [] };

  // Multi-tag surnames with exact / variants / fuzzy expansion
  if (surnamesRaw.length) {
    let surVals = surnamesRaw;
    if (expandTerms && vocab) {
      const exp = expandTerms(surnamesRaw, 'surname', mode, vocab, 28);
      if (exp && exp.values && exp.values.length) {
        surVals = exp.values;
        expanded.surnames = exp.added || [];
      }
    }
    const perCol = [];
    const exactIn = [
      buildInClause('p.groom_surname', surVals, binds),
      buildInClause('p.bride_surname', surVals, binds),
    ];
    perCol.push(...exactIn);
    // Also match substring in surname/extra_persons/translation for compound or alias surnames
    for (const raw of surnamesRaw.slice(0, 5)) {
      const lk = `%${raw}%`;
      perCol.push('(p.groom_surname LIKE ? OR p.bride_surname LIKE ? OR p.extra_persons LIKE ?)');
      binds.push(lk, lk, lk);
    }
    conds.push(`(${perCol.join(' OR ')})`);
  }

  // Multi-tag given names with exact / variants / fuzzy expansion
  if (namesRaw.length) {
    let nameVals = namesRaw;
    if (expandTerms && vocab) {
      const exp = expandTerms(namesRaw, 'name', mode, vocab, 28);
      if (exp && exp.values && exp.values.length) {
        nameVals = exp.values;
        expanded.names = exp.added || [];
      }
    }
    const parts = [
      buildInClause('p.groom_name', nameVals, binds),
      buildInClause('p.bride_name', nameVals, binds),
    ];
    for (const raw of namesRaw.slice(0, 5)) {
      const lk = `%${raw}%`;
      parts.push('(p.groom_name LIKE ? OR p.bride_name LIKE ?)');
      binds.push(lk, lk);
    }
    conds.push(`(${parts.join(' OR ')})`);
  }

  // Multi-tag villages
  if (villagesRaw.length) {
    const vParts = [];
    for (const v of villagesRaw.slice(0, 12)) {
      const lk = `%${v}%`;
      vParts.push('(p.groom_village = ? OR p.bride_village = ? OR p.groom_village LIKE ? OR p.bride_village LIKE ?)');
      binds.push(v, v, lk, lk);
    }
    conds.push(`(${vParts.join(' OR ')})`);
  }

  // Father's name
  if (fatherRaw) {
    let fVals = [fatherRaw];
    if (expandTerms && vocab) {
      const exp = expandTerms([fatherRaw], 'name', mode, vocab, 16);
      if (exp && exp.values && exp.values.length) fVals = exp.values;
    }
    const fParts = [];
    for (const fv of fVals.slice(0, 12)) {
      const lk = `%${fv}%`;
      fParts.push('(p.groom_father LIKE ? OR p.bride_father LIKE ?)');
      binds.push(lk, lk);
    }
    conds.push(`(${fParts.join(' OR ')})`);
  }

  if (docType && docType !== 'all') {
    conds.push('p.doc_type = ?');
    binds.push(docType);
  }
  if (unlinked) {
    conds.push("COALESCE(p.d1_marriage_id, '') = ''");
  }
  if (tag && tag !== 'all') {
    conds.push('p.tags_json LIKE ?');
    binds.push(`%"${tag}"%`);
  }
  if (!Number.isNaN(yearFrom)) {
    conds.push('p.year >= ?');
    binds.push(yearFrom);
  }
  if (!Number.isNaN(yearTo)) {
    conds.push('p.year <= ?');
    binds.push(yearTo);
  }

  let useFts = false;
  let ftsExpr = '';
  if (q) {
    ftsExpr = buildSafeFtsMatch(q);
    if (ftsExpr) {
      useFts = true;
    } else {
      const likeVal = `%${q}%`;
      conds.push('(p.file_name LIKE ? OR p.groom_surname LIKE ? OR p.bride_surname LIKE ? OR p.translation_uk LIKE ? OR p.original_text LIKE ?)');
      binds.push(likeVal, likeVal, likeVal, likeVal, likeVal);
    }
  }

  const runQuery = async (withFts) => {
    const qConds = [...conds];
    const qBinds = [...binds];
    let fromSql = 'FROM marriage_permits p';
    if (withFts && ftsExpr) {
      fromSql = 'FROM marriage_permits_fts f JOIN marriage_permits p ON p.file_name = f.file_name';
      qConds.unshift('marriage_permits_fts MATCH ?');
      qBinds.unshift(ftsExpr);
    } else if (q && !withFts) {
      const likeVal = `%${q}%`;
      qConds.push(`(
        p.file_name LIKE ? OR p.groom_name LIKE ? OR p.groom_surname LIKE ? OR p.groom_father LIKE ?
        OR p.groom_status LIKE ? OR p.bride_name LIKE ? OR p.bride_surname LIKE ? OR p.bride_father LIKE ?
        OR p.extra_persons LIKE ? OR p.issuer LIKE ? OR p.translation_uk LIKE ? OR p.original_text LIKE ?
        OR p.d1_match_note LIKE ?
      )`);
      for (let i = 0; i < 13; i++) qBinds.push(likeVal);
    }
    const whereSql = qConds.length ? `WHERE ${qConds.join(' AND ')}` : '';
    const countRow = await db.prepare(`SELECT COUNT(*) AS c ${fromSql} ${whereSql}`).bind(...qBinds).first();
    const total = Number(countRow?.c || 0);
    const rowsRes = await db.prepare(
      `SELECT p.* ${fromSql} ${whereSql} ORDER BY COALESCE(p.year, 9999) ASC, p.doc_date ASC, p.file_name ASC LIMIT ? OFFSET ?`
    ).bind(...qBinds, pageSize, offset).all();
    return { total, items: (rowsRes.results || []).map(hydratePermitRow) };
  };

  let result;
  if (useFts) {
    try {
      result = await runQuery(true);
      if (result.total === 0) {
        result = await runQuery(false);
      }
    } catch (_) {
      result = await runQuery(false);
    }
  } else {
    result = await runQuery(false);
  }

  const facets = await getPermitsFacets(db);
  return {
    total: result.total,
    page,
    pageSize,
    items: result.items,
    facets,
    expanded,
  };
}

export async function handlePermitDetail(db, rawKey) {
  const key = decodeURIComponent(String(rawKey || '')).trim();
  if (!key) return null;

  let row = null;
  if (/^\d+$/.test(key)) {
    row = await db.prepare('SELECT * FROM marriage_permits WHERE id = ?').bind(Number(key)).first();
  }
  if (!row) {
    const upper = key.toUpperCase().endsWith('.JPG') ? key.toUpperCase() : `${key.toUpperCase()}.JPG`;
    row = await db.prepare('SELECT * FROM marriage_permits WHERE UPPER(file_name) = ? OR UPPER(file_name) = ? LIMIT 1')
      .bind(key.toUpperCase(), upper).first();
  }
  if (!row) return null;

  const permit = hydratePermitRow(row);
  let marriage = null;
  if (permit.d1_marriage_id) {
    marriage = await db.prepare(
      'SELECT id, marriage_date, year, groom_name, groom_surname, groom_house, bride_name, bride_surname, bride_house, book, page FROM marriages WHERE id = ?'
    ).bind(permit.d1_marriage_id).first().catch(() => null);
  }
  return { permit, marriage };
}
