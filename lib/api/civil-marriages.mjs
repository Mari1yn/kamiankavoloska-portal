// =========================================================================
// DALO Civil Registry: Marriage Acts (ДАЛО Р-3321-21-3, 1940)
// Variant A: Separate table civil_marriages + FTS5 + linked canonical persons
// =========================================================================

export async function handleCivilMarriagesList(db, url) {
  const q = (url.searchParams.get('q') || '').trim();
  const village = (url.searchParams.get('village') || '').trim();
  const year = (url.searchParams.get('year') || '').trim();
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 50)));
  const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));

  const conds = [];
  const binds = [];
  let fromSql = 'FROM civil_marriages cm';
  if (q) {
    const cleanQ = q.replace(/["'*()]/g, ' ').trim();
    const toks = cleanQ.split(/\s+/).filter(Boolean).slice(0, 6);
    if (toks.length) {
      fromSql = 'FROM civil_marriages_fts f JOIN civil_marriages cm ON cm.id = f.id';
      conds.push('civil_marriages_fts MATCH ?');
      binds.push(toks.map(t => `"${t}"*`).join(' AND '));
    }
  }
  if (village) {
    conds.push('cm.village = ?');
    binds.push(village);
  }
  if (year && /^\d{4}$/.test(year)) {
    conds.push('cm.year = ?');
    binds.push(Number(year));
  }
  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [rowsRes, cntRes, vilRes] = await Promise.all([
    db.prepare(`SELECT cm.* ${fromSql} ${whereSql} ORDER BY cm.ark ASC LIMIT ? OFFSET ?`).bind(...binds, limit, offset).all().catch(() => ({ results: [] })),
    db.prepare(`SELECT COUNT(*) AS c ${fromSql} ${whereSql}`).bind(...binds).first().catch(() => ({ c: 0 })),
    db.prepare(`SELECT village, COUNT(*) AS c FROM civil_marriages WHERE village != '' GROUP BY village ORDER BY c DESC, village ASC`).all().catch(() => ({ results: [] }))
  ]);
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
    villages: vilRes.results || []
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
