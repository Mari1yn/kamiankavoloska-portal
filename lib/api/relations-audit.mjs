// Relation Moderation 16-Point Anomaly Audit & Entity Enrichment Engine
// Evaluates person_relations against live D1 births, marriages, deaths, and canonical persons.

import { splitIds } from './search-phonetics.mjs';
import { normalizeSurnameStem, parseAgeNumSimple } from './persons.mjs';
import { evaluateHouseContinuity } from './house-1850.mjs';

const CANON_NAME_MAP = new Map([
  ['анна', 'ганна'], ['гана', 'ганна'], ['аня', 'ганна'],
  ['ксенія', 'оксана'], ['ксеня', 'оксана'],
  ['теодор', 'федір'], ['федько', 'федір'], ['федор', 'федір'],
  ['стефан', 'степан'],
  ['теодозія', 'феодосія'], ['федосія', 'феодосія'], ['федося', 'феодосія'],
  ['параскева', 'параскевія'], ['параска', 'параскевія'], ['паранька', 'параскевія'],
  ['євфимія', 'єфимія'], ['юхимія', 'єфимія'],
  ['єва', 'євдокія'], ['євка', 'євдокія'], ['ева', 'євдокія'], ['євва', 'євдокія'], ['явдоха', 'євдокія'],
  ['гнат', 'ігнатій'], ['ігнат', 'ігнатій'],
  ['гавриїл', 'гаврило'], ['гаврил', 'гаврило'],
  ['костянтин', 'констянтин'],
  ['матей', 'матвій'], ['матфей', 'матвій'],
  ['йосиф', 'йосип'], ['осип', 'йосип'], ['юзеф', 'йосип'],
  ['козьма', 'кузьма'],
  ['максиміліан', 'максим'], ['максиміан', 'максим'],
  ['леонтій', 'олексій'], ['олекса', 'олексій'],
  ['настасія', 'анастасія'], ['настя', 'анастасія'], ['настася', 'анастасія'],
  ['дарина', 'дарія'], ['одарка', 'дарія'], ['дарка', 'дарія'],
  ['марфа', 'марта'],
  ['пелагія', 'пелагея'], ['палагна', 'пелагея'],
  ['маріана', 'марія'], ['маріанна', 'марія'], ['марійка', 'марія'],
  ['каттерина', 'катерина'], ['кася', 'катерина'],
  ['георгій', 'юрій'], ['єгор', 'юрій'],
  ['василій', 'василь'], ['миколай', 'микола'], ['ніколай', 'микола'],
  ['димитрій', 'дмитро'], ['дмитрій', 'дмитро'],
  ['іоанн', 'іван'], ['іоан', 'іван'], ['ян', 'іван'],
  ['симеон', 'семен'], ['сімеон', 'семен'],
  ['михаїл', 'михайло'], ['міхал', 'михайло'],
  ['григорій', 'григорій'], ['гриць', 'григорій'],
  ['агафія', 'агафія'], ['гафія', 'агафія']
]);

function normGivenName(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[’'`]/g, '').split(/[\s,(\/]+/)[0] || '';
  if (!s) return '';
  return CANON_NAME_MAP.get(s) || s;
}

function sameGivenName(a, b) {
  const na = normGivenName(a);
  const nb = normGivenName(b);
  if (!na || !nb) return null; // cannot compare
  if (na === nb) return true;
  // Also allow raw alternatives like "Ганна або Агафія"
  const partsA = String(a || '').toLowerCase().split(/\s+або\s+|[,\/]+/).map(normGivenName).filter(Boolean);
  const partsB = String(b || '').toLowerCase().split(/\s+або\s+|[,\/]+/).map(normGivenName).filter(Boolean);
  for (const x of partsA) {
    for (const y of partsB) {
      if (x === y) return true;
    }
  }
  return false;
}

function surnameStemsList(raw) {
  const out = new Set();
  for (const part of String(raw || '').split(/[,;\/()]+|\s+або\s+|\s+vulgo\s+/i)) {
    const cleaned = part.replace(/^(дів\.|née|z d\.)\s*/i, '').trim();
    if (!cleaned || cleaned === '-' || cleaned === '—') continue;
    const stem = normalizeSurnameStem(cleaned);
    if (stem && stem.length >= 2) out.add(stem);
  }
  return out;
}

function sameSurnameAny(rawA, rawB) {
  const sA = surnameStemsList(rawA);
  const sB = surnameStemsList(rawB);
  if (!sA.size || !sB.size) return null;
  for (const a of sA) {
    if (sB.has(a)) return true;
    for (const b of sB) {
      if (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 5)) || b.startsWith(a.slice(0, 5)))) {
        if (Math.abs(a.length - b.length) <= 2) return true;
      }
    }
  }
  return false;
}

function parseDateToDays(dateStr) {
  const s = String(dateStr || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) {
    const d = parseInt(m[1], 10), mo = parseInt(m[2], 10), y = parseInt(m[3], 10);
    if (y >= 1600 && y <= 2030 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return Math.floor(Date.UTC(y, mo - 1, d) / 86400000);
    }
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    if (y >= 1600 && y <= 2030 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return Math.floor(Date.UTC(y, mo - 1, d) / 86400000);
    }
  }
  return null;
}

function parseYearNum(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 1600 && val <= 2030) return Math.trunc(val);
  const m = String(val || '').match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/);
  return m ? parseInt(m[1], 10) : null;
}

function inferGenderFromName(name, surname) {
  const n = normGivenName(name);
  if (!n) return 'U';
  const maleExceptions = new Set(['микола', 'лука', 'ілля', 'хома', 'кузьма', 'сава', 'никита', 'микита', 'олекса', 'козьма']);
  if (maleExceptions.has(n)) return 'M';
  if (/[ая]$/.test(n)) return 'F';
  const s = String(surname || '').trim().toLowerCase();
  if (/(ська|цька|зька|ова|ева|єва|іна)$/.test(s)) return 'F';
  if (/(ський|цький|зький)$/.test(s)) return 'M';
  return 'M';
}

function normVillage(v) {
  return String(v || '').trim().toLowerCase().replace(/[’'`]/g, '');
}

async function queryChunked(db, sqlPrefix, ids, sqlSuffix = '') {
  const out = [];
  const uniq = [...new Set(ids.map(x => String(x || '').trim()).filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 80) {
    const chunk = uniq.slice(i, i + 80);
    const ph = chunk.map(() => '?').join(',');
    const res = await db.prepare(`${sqlPrefix} (${ph}) ${sqlSuffix}`).bind(...chunk).all().catch(() => ({ results: [] }));
    if (res?.results?.length) out.push(...res.results);
  }
  return out;
}

/**
 * Batch-loads rich entity records for all endpoints referenced in relRows.
 * Returns Map<`${entry_type}:${entry_id}`, EntityCard>.
 */
async function loadEntitiesForRelations(db, relRows) {
  const birthIds = [];
  const marriageIds = [];
  const deathIds = [];
  const personIds = [];
  const graveIds = [];

  for (const r of (relRows || [])) {
    for (const [et, eid] of [[r.from_entry_type, r.from_entry_id], [r.to_entry_type, r.to_entry_id]]) {
      const t = String(et || 'birth').trim().toLowerCase();
      const id = String(eid || '').trim();
      if (!id) continue;
      if (t === 'birth') birthIds.push(id);
      else if (t === 'marriage') marriageIds.push(id);
      else if (t === 'death') deathIds.push(id);
      else if (t === 'person') personIds.push(id);
      else if (t === 'grave') graveIds.push(id);
    }
  }

  const [bRows, mRows, dRows, pRows, gRows, psByBirth] = await Promise.all([
    queryChunked(db, 'SELECT * FROM births WHERE id IN', birthIds),
    queryChunked(db, 'SELECT * FROM marriages WHERE id IN', marriageIds),
    queryChunked(db, 'SELECT * FROM deaths WHERE id IN', deathIds),
    queryChunked(db, 'SELECT * FROM persons WHERE id IN', personIds),
    queryChunked(db, 'SELECT * FROM graves WHERE id IN', graveIds),
    birthIds.length ? queryChunked(db, "SELECT person_id, entry_id FROM person_sources WHERE entry_type = 'birth' AND status = 'approved' AND entry_id IN", birthIds) : Promise.resolve([])
  ]);

  const birthMap = new Map(bRows.map(b => [String(b.id), b]));
  const marriageMap = new Map(mRows.map(m => [String(m.id), m]));
  const deathMap = new Map(dRows.map(d => [String(d.id), d]));
  const graveMap = new Map(gRows.map(g => [String(g.id), g]));

  // Map birth -> person_id and fetch those canonical persons too (gives death_year, gender, maiden/married/alt surnames, merged_into_id)
  const birthToPid = new Map();
  const extraPids = [];
  for (const ps of psByBirth) {
    if (ps.entry_id && ps.person_id) {
      birthToPid.set(String(ps.entry_id), Number(ps.person_id));
      extraPids.push(String(ps.person_id));
    }
  }

  // For direct person:* rows, also fetch their approved person_sources
  const psByPerson = personIds.length
    ? await queryChunked(db, "SELECT person_id, entry_type, entry_id, entry_role FROM person_sources WHERE status = 'approved' AND person_id IN", personIds)
    : [];
  const personSourcesMap = new Map();
  const extraBirthIds = [];
  const extraDeathIds = [];
  const extraMarriageIds = [];
  for (const ps of psByPerson) {
    const pid = String(ps.person_id);
    if (!personSourcesMap.has(pid)) personSourcesMap.set(pid, []);
    personSourcesMap.get(pid).push(ps);
    if (ps.entry_type === 'birth' && !birthMap.has(String(ps.entry_id))) extraBirthIds.push(String(ps.entry_id));
    if (ps.entry_type === 'death' && !deathMap.has(String(ps.entry_id))) extraDeathIds.push(String(ps.entry_id));
    if (ps.entry_type === 'marriage' && !marriageMap.has(String(ps.entry_id))) extraMarriageIds.push(String(ps.entry_id));
  }

  // Also collect linked death_ids & marriage_ids from births
  for (const b of bRows) {
    for (const did of splitIds(b.death_ids)) {
      if (!deathMap.has(did)) extraDeathIds.push(did);
    }
    for (const mid of splitIds(b.marriage_ids)) {
      if (!marriageMap.has(mid)) extraMarriageIds.push(mid);
    }
  }

  const [extraPersons, extraBirths, extraDeaths, extraMarriages] = await Promise.all([
    queryChunked(db, 'SELECT * FROM persons WHERE id IN', extraPids),
    queryChunked(db, 'SELECT * FROM births WHERE id IN', extraBirthIds),
    queryChunked(db, 'SELECT * FROM deaths WHERE id IN', extraDeathIds),
    queryChunked(db, 'SELECT * FROM marriages WHERE id IN', extraMarriageIds)
  ]);

  const personMap = new Map([...pRows, ...extraPersons].map(p => [String(p.id), p]));
  for (const b of extraBirths) birthMap.set(String(b.id), b);
  for (const d of extraDeaths) deathMap.set(String(d.id), d);
  for (const m of extraMarriages) marriageMap.set(String(m.id), m);

  const entityMap = new Map();

  const buildFromBirth = (b, cp) => {
    const dIds = splitIds(b.death_ids);
    const mIds = splitIds(b.marriage_ids);
    const linkedDeath = dIds.map(id => deathMap.get(id)).find(Boolean) || null;
    const scans = [];
    if (b.scan_url) scans.push({ type: 'birth', label: `Народження ${b.book || ''}${b.page ? `, с. ${b.page}` : ''}`.trim(), url: b.scan_url, book: b.book || '', page: b.page || '' });
    if (linkedDeath && linkedDeath.scan_url) scans.push({ type: 'death', label: `Смерть ${linkedDeath.book || ''}${linkedDeath.page ? `, с. ${linkedDeath.page}` : ''}`.trim(), url: linkedDeath.scan_url, book: linkedDeath.book || '', page: linkedDeath.page || '' });
    for (const mid of mIds.slice(0, 2)) {
      const m = marriageMap.get(mid);
      if (m && m.scan_url) scans.push({ type: 'marriage', label: `Шлюб ${m.year || ''} (${m.book || ''}${m.page ? `, с. ${m.page}` : ''})`.trim(), url: m.scan_url, book: m.book || '', page: m.page || '' });
    }
    const birthYear = parseYearNum(b.year) || parseYearNum(b.birth_date) || parseYearNum(cp?.birth_year);
    const deathYear = parseYearNum(linkedDeath?.year) || parseYearNum(linkedDeath?.death_date) || parseYearNum(cp?.death_year) || parseYearNum(cp?.death_date);
    const deathDate = linkedDeath?.death_date || cp?.death_date || (deathYear ? String(deathYear) : '');
    const deathAge = linkedDeath?.age ? parseAgeNumSimple(linkedDeath.age) : (birthYear && deathYear ? Math.max(0, deathYear - birthYear) : null);
    const gender = (cp?.gender && cp.gender !== 'U') ? cp.gender : inferGenderFromName(b.name, b.surname);
    return {
      key: `birth:${b.id}`,
      type: 'birth',
      id: String(b.id),
      person_id: cp ? Number(cp.id) : null,
      status: cp?.status || 'active',
      merged_into_id: cp?.merged_into_id || null,
      name: b.name || cp?.name || '',
      surname: b.surname || cp?.surname || '',
      maiden: cp?.maiden_surname || b.surname || '',
      married: cp?.married_surnames || '',
      alt_surnames: cp?.alt_surnames || '',
      gender,
      birth_date: b.birth_date || cp?.birth_date || (birthYear ? String(birthYear) : ''),
      birth_year: birthYear,
      death_date: deathDate,
      death_year: deathYear,
      death_age: deathAge,
      village: b.village || cp?.village || '',
      house: b.house || cp?.house || '',
      father_name: b.father_name || '',
      mother_name: b.mother_name || '',
      mother_maiden: b.mother_maiden || '',
      ff_name: b.ff_name || '',
      fm_name: b.fm_name || '',
      fm_maiden: b.fm_maiden || '',
      mf_name: b.mf_name || '',
      mm_name: b.mm_name || '',
      mm_maiden: b.mm_maiden || '',
      illegitimate: /позашлюб|незаконн|illegit/i.test(`${b.status || ''} ${b.note || ''}`),
      marriage_ids: mIds,
      death_ids: dIds,
      scans
    };
  };

  for (const [bid, b] of birthMap.entries()) {
    const pid = birthToPid.get(bid);
    const cp = pid ? personMap.get(String(pid)) : null;
    entityMap.set(`birth:${bid}`, buildFromBirth(b, cp));
  }

  for (const [pid, cp] of personMap.entries()) {
    const srcs = personSourcesMap.get(pid) || [];
    const bSrc = srcs.find(s => s.entry_type === 'birth');
    const b = bSrc ? birthMap.get(String(bSrc.entry_id)) : null;
    if (b) {
      const card = buildFromBirth(b, cp);
      card.key = `person:${pid}`;
      card.type = 'person';
      card.id = String(pid);
      card.person_id = Number(pid);
      entityMap.set(`person:${pid}`, card);
    } else {
      const dSrc = srcs.find(s => s.entry_type === 'death');
      const d = dSrc ? deathMap.get(String(dSrc.entry_id)) : null;
      const mIds = srcs.filter(s => s.entry_type === 'marriage').map(s => String(s.entry_id));
      const scans = [];
      if (d && d.scan_url) scans.push({ type: 'death', label: `Смерть ${d.book || ''}${d.page ? `, с. ${d.page}` : ''}`.trim(), url: d.scan_url, book: d.book || '', page: d.page || '' });
      for (const mid of mIds.slice(0, 2)) {
        const m = marriageMap.get(mid);
        if (m && m.scan_url) scans.push({ type: 'marriage', label: `Шлюб ${m.year || ''} (${m.book || ''}${m.page ? `, с. ${m.page}` : ''})`.trim(), url: m.scan_url, book: m.book || '', page: m.page || '' });
      }
      const birthYear = parseYearNum(cp.birth_year) || parseYearNum(cp.birth_date);
      const deathYear = parseYearNum(d?.year) || parseYearNum(cp.death_year) || parseYearNum(cp.death_date);
      entityMap.set(`person:${pid}`, {
        key: `person:${pid}`,
        type: 'person',
        id: String(pid),
        person_id: Number(pid),
        status: cp.status || 'active',
        merged_into_id: cp.merged_into_id || null,
        name: cp.name || '',
        surname: cp.surname || '',
        maiden: cp.maiden_surname || '',
        married: cp.married_surnames || '',
        alt_surnames: cp.alt_surnames || '',
        gender: (cp.gender && cp.gender !== 'U') ? cp.gender : inferGenderFromName(cp.name, cp.surname),
        birth_date: cp.birth_date || (birthYear ? String(birthYear) : ''),
        birth_year: birthYear,
        death_date: d?.death_date || cp.death_date || (deathYear ? String(deathYear) : ''),
        death_year: deathYear,
        death_age: d?.age ? parseAgeNumSimple(d.age) : (birthYear && deathYear ? Math.max(0, deathYear - birthYear) : null),
        village: cp.village || d?.village || '',
        house: cp.house || d?.house || '',
        father_name: '', mother_name: '', mother_maiden: '',
        ff_name: '', fm_name: '', fm_maiden: '', mf_name: '', mm_name: '', mm_maiden: '',
        illegitimate: false,
        marriage_ids: mIds,
        death_ids: d ? [String(d.id)] : [],
        scans
      });
    }
  }

  for (const [mid, m] of marriageMap.entries()) {
    const mYear = parseYearNum(m.year) || parseYearNum(m.marriage_date);
    entityMap.set(`marriage:${mid}`, {
      key: `marriage:${mid}`,
      type: 'marriage',
      id: String(mid),
      status: 'active',
      merged_into_id: null,
      name: `${m.groom_name || ''} / ${m.bride_name || ''}`.trim(),
      surname: m.groom_surname || m.bride_surname || '',
      maiden: m.bride_surname || '',
      married: '',
      alt_surnames: '',
      gender: 'U',
      birth_date: '',
      birth_year: null,
      death_date: '',
      death_year: null,
      death_age: null,
      village: m.groom_village || m.bride_village || '',
      house: m.groom_house || m.bride_house || '',
      father_name: '', mother_name: '', mother_maiden: '',
      ff_name: '', fm_name: '', fm_maiden: '', mf_name: '', mm_name: '', mm_maiden: '',
      illegitimate: false,
      marriage_ids: [String(mid)],
      death_ids: [],
      marriage_year: mYear,
      marriage_row: m,
      scans: m.scan_url ? [{ type: 'marriage', label: `Шлюб ${mYear || ''} (${m.book || ''}${m.page ? `, с. ${m.page}` : ''})`.trim(), url: m.scan_url, book: m.book || '', page: m.page || '' }] : []
    });
  }

  for (const [did, d] of deathMap.entries()) {
    const dYear = parseYearNum(d.year) || parseYearNum(d.death_date);
    const ageNum = parseAgeNumSimple(d.age);
    entityMap.set(`death:${did}`, {
      key: `death:${did}`,
      type: 'death',
      id: String(did),
      status: 'active',
      merged_into_id: null,
      name: d.name || '',
      surname: d.surname || '',
      maiden: '',
      married: '',
      alt_surnames: '',
      gender: inferGenderFromName(d.name, d.surname),
      birth_date: '',
      birth_year: (dYear && ageNum !== null) ? dYear - ageNum : null,
      death_date: d.death_date || (dYear ? String(dYear) : ''),
      death_year: dYear,
      death_age: ageNum,
      village: d.village || '',
      house: d.house || '',
      father_name: '', mother_name: '', mother_maiden: '',
      ff_name: '', fm_name: '', fm_maiden: '', mf_name: '', mm_name: '', mm_maiden: '',
      illegitimate: false,
      marriage_ids: splitIds(d.marriage_ids),
      death_ids: [String(did)],
      scans: d.scan_url ? [{ type: 'death', label: `Смерть ${d.book || ''}${d.page ? `, с. ${d.page}` : ''}`.trim(), url: d.scan_url, book: d.book || '', page: d.page || '' }] : []
    });
  }

  return { entityMap, marriageMap };
}

/**
 * Builds lightweight graph context across active (pending + approved) relations
 * for structural checks: duplicate parents, cycles, sibling birth spacing, mirror spouse_of, dual roles.
 */
function buildRelationsGraphContext(allActiveRels, entityMap) {
  const parentsByChild = new Map();     // `${toKey}|${relType}` -> [rel]
  const childrenByMother = new Map();   // fromKey -> [{ rel, childKey }]
  const spousesByPerson = new Map();    // key -> [{ rel, otherKey }]
  const parentEdgeSet = new Set();      // `${fromKey}->${toKey}`
  const spousePairSet = new Map();      // `${minKey}|${maxKey}` -> [relId]
  const adjParentToChild = new Map();   // fromKey -> Set<toKey>

  for (const r of (allActiveRels || [])) {
    if (r.status === 'rejected') continue;
    const fk = `${r.from_entry_type || 'birth'}:${r.from_entry_id}`;
    const tk = `${r.to_entry_type || 'birth'}:${r.to_entry_id}`;
    if (r.relation_type === 'father_of' || r.relation_type === 'mother_of') {
      const pk = `${tk}|${r.relation_type}`;
      if (!parentsByChild.has(pk)) parentsByChild.set(pk, []);
      parentsByChild.get(pk).push(r);
      parentEdgeSet.add(`${fk}->${tk}`);
      if (!adjParentToChild.has(fk)) adjParentToChild.set(fk, new Set());
      adjParentToChild.get(fk).add(tk);
      if (r.relation_type === 'mother_of') {
        if (!childrenByMother.has(fk)) childrenByMother.set(fk, []);
        childrenByMother.get(fk).push({ rel: r, childKey: tk });
      }
    } else if (r.relation_type === 'spouse_of' || r.relation_type === 'partner_of') {
      if (!spousesByPerson.has(fk)) spousesByPerson.set(fk, []);
      spousesByPerson.get(fk).push({ rel: r, otherKey: tk });
      if (!spousesByPerson.has(tk)) spousesByPerson.set(tk, []);
      spousesByPerson.get(tk).push({ rel: r, otherKey: fk });
      const pairKey = fk < tk ? `${fk}|${tk}` : `${tk}|${fk}`;
      if (!spousePairSet.has(pairKey)) spousePairSet.set(pairKey, []);
      spousePairSet.get(pairKey).push(r.id);
    }
  }

  return { parentsByChild, childrenByMother, spousesByPerson, parentEdgeSet, spousePairSet, adjParentToChild, entityMap };
}

function hasCycleFrom(adj, start, target, maxDepth = 4) {
  // Checks if there is a path from `target` back to `start` within maxDepth steps
  const visited = new Set();
  const queue = [{ node: target, depth: 0 }];
  while (queue.length) {
    const { node, depth } = queue.shift();
    if (depth >= maxDepth) continue;
    const nexts = adj.get(node);
    if (!nexts) continue;
    for (const nxt of nexts) {
      if (nxt === start) return true;
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push({ node: nxt, depth: depth + 1 });
      }
    }
  }
  return false;
}

/**
 * Evaluates a single relation row with all 16 genealogical & structural checks.
 */
function evaluateRelationRow(rel, entityMap, marriageMap, graphCtx) {
  const fk = `${rel.from_entry_type || 'birth'}:${rel.from_entry_id}`;
  const tk = `${rel.to_entry_type || 'birth'}:${rel.to_entry_id}`;
  const from = entityMap.get(fk) || null;
  const to = entityMap.get(tk) || null;
  const rt = String(rel.relation_type || 'father_of');
  const isParentChild = rt === 'father_of' || rt === 'mother_of';
  const isSpouse = rt === 'spouse_of' || rt === 'partner_of';

  const checks = [];
  const comparison = [];
  let score = 95;

  const addCheck = (level, code, label, detail, penalty = 0) => {
    checks.push({ level, code, label, detail });
    score += penalty;
  };

  // 14. Self-link
  if (fk === tk) {
    addCheck('red', 'self_link', 'Зв’язок сам із собою', 'Обидві сторони вказують на одну й ту саму картку.', -90);
  }

  // 16. Merged / missing entity
  if (from && from.status === 'merged') {
    addCheck('yellow', 'merged_from', 'Застаріла злита картка (зліва)', `Картка злита з особою #${from.merged_into_id || '?'}. Рекомендується замінити на актуальну.`, -20);
  }
  if (to && to.status === 'merged') {
    addCheck('yellow', 'merged_to', 'Застаріла злита картка (справа)', `Картка злита з особою #${to.merged_into_id || '?'}. Рекомендується замінити на актуальну.`, -20);
  }

  if (isParentChild && from && to) {
    const pBirthY = from.birth_year;
    const pDeathY = from.death_year;
    const cBirthY = to.birth_year;
    const pDeathDays = parseDateToDays(from.death_date);
    const cBirthDays = parseDateToDays(to.birth_date);

    // 1. Parent death before child's birth
    if (pDeathDays !== null && cBirthDays !== null) {
      const diffDays = cBirthDays - pDeathDays;
      if (rt === 'mother_of' && diffDays > 2) {
        addCheck('red', 'mother_dead_before_birth', 'Смерть матері до народження дитини', `${from.name} ${from.surname} померла ${from.death_date} — до народження дитини (${to.birth_date}).`, -70);
        comparison.push({ field: 'Статус життя матері', metric: `Народження ${to.birth_date}`, linked: `Померла ${from.death_date}`, ok: false });
      } else if (rt === 'father_of' && diffDays > 305) {
        addCheck('red', 'father_dead_before_birth', 'Смерть батька > 10 міс. до народження', `${from.name} ${from.surname} помер ${from.death_date} — більш ніж за 10 місяців до народження дитини (${to.birth_date}).`, -65);
        comparison.push({ field: 'Статус життя батька', metric: `Народження ${to.birth_date}`, linked: `Помер ${from.death_date}`, ok: false });
      } else if (rt === 'father_of' && diffDays > 0 && diffDays <= 305) {
        addCheck('yellow', 'posthumous_child', 'Можлива посмертна дитина', `Батько помер ${from.death_date} (за ${Math.round(diffDays / 30)} міс. до народження дитини ${to.birth_date}).`, -10);
      }
    } else if (pDeathY && cBirthY) {
      if (rt === 'mother_of' && pDeathY < cBirthY) {
        addCheck('red', 'mother_dead_before_birth', 'Смерть матері до народження дитини', `Рік смерті матері (${pDeathY}) передує року народження дитини (${cBirthY}).`, -70);
        comparison.push({ field: 'Статус життя матері', metric: `Нар. ${cBirthY} р.`, linked: `Померла у ${pDeathY} р.`, ok: false });
      } else if (rt === 'father_of' && pDeathY < cBirthY - 1) {
        addCheck('red', 'father_dead_before_birth', 'Смерть батька до народження дитини', `Рік смерті батька (${pDeathY}) більш ніж на рік передує народженню дитини (${cBirthY}).`, -65);
        comparison.push({ field: 'Статус життя батька', metric: `Нар. ${cBirthY} р.`, linked: `Помер у ${pDeathY} р.`, ok: false });
      }
    }

    // 2. Childhood death of parent
    if (from.death_age !== null && from.death_age < 14) {
      addCheck('red', 'parent_childhood_death', `Дитяча смерть ${rt === 'father_of' ? 'батька' : 'матері'} (вік ${from.death_age} р.)`, `${from.name} ${from.surname} помер(ла) дитиною у віці ${from.death_age} р. — ймовірно, це старший брат/сестра-тезка.`, -70);
    }

    // 3. Parent age at child's birth
    if (pBirthY && cBirthY) {
      const age = cBirthY - pBirthY;
      if (rt === 'mother_of') {
        if (age < 14 || age > 52) {
          addCheck('red', 'mother_age_impossible', `Аномальний вік матері (${age} р.)`, `На момент народження дитини (${cBirthY}) матері було б ${age} р. (норма 14–52 р.).`, -55);
          comparison.push({ field: 'Вік матері при народженні', metric: 'Норма 16–46 р.', linked: `${age} р.`, ok: false });
        } else if (age < 16 || age > 46) {
          addCheck('yellow', 'mother_age_edge', `Граничний вік матері (${age} р.)`, `На момент народження дитини матері було ${age} р. — варто перевірити скан.`, -15);
          comparison.push({ field: 'Вік матері при народженні', metric: 'Норма 16–46 р.', linked: `${age} р.`, ok: 'warn' });
        } else {
          comparison.push({ field: 'Вік матері при народженні', metric: '—', linked: `${age} р.`, ok: true });
        }
      } else {
        if (age < 15 || age > 75) {
          addCheck('red', 'father_age_impossible', `Аномальний вік батька (${age} р.)`, `На момент народження дитини (${cBirthY}) батькові було б ${age} р. (норма 15–75 р.).`, -55);
          comparison.push({ field: 'Вік батька при народженні', metric: 'Норма 17–65 р.', linked: `${age} р.`, ok: false });
        } else if (age < 17 || age > 65) {
          addCheck('yellow', 'father_age_edge', `Граничний вік батька (${age} р.)`, `На момент народження дитини батькові було ${age} р. — варто перевірити.`, -15);
          comparison.push({ field: 'Вік батька при народженні', metric: 'Норма 17–65 р.', linked: `${age} р.`, ok: 'warn' });
        } else {
          comparison.push({ field: 'Вік батька при народженні', metric: '—', linked: `${age} р.`, ok: true });
        }
      }
    }

    // 6. Parent given name vs child's birth metric
    if (rt === 'father_of' && to.father_name) {
      const eq = sameGivenName(from.name, to.father_name);
      if (eq === false) {
        addCheck('red', 'father_name_mismatch', `Конфлікт імені батька в метриці`, `У метриці дитини батько: «${to.father_name}», а прив’язується: «${from.name}».`, -50);
        comparison.push({ field: 'Ім’я батька', metric: to.father_name, linked: from.name, ok: false });
      } else if (eq === true) {
        comparison.push({ field: 'Ім’я батька', metric: to.father_name, linked: from.name, ok: true });
      }
    }
    if (rt === 'mother_of' && to.mother_name) {
      const eq = sameGivenName(from.name, to.mother_name);
      if (eq === false) {
        addCheck('red', 'mother_name_mismatch', `Конфлікт імені матері в метриці`, `У метриці дитини мати: «${to.mother_name}», а прив’язується: «${from.name}».`, -50);
        comparison.push({ field: 'Ім’я матері', metric: to.mother_name, linked: from.name, ok: false });
      } else if (eq === true) {
        comparison.push({ field: 'Ім’я матері', metric: to.mother_name, linked: from.name, ok: true });
      }
    }

    // 7. Mother's maiden surname vs metric mother_maiden
    if (rt === 'mother_of' && to.mother_maiden) {
      const motherSurnames = [from.maiden, from.surname, from.alt_surnames].filter(Boolean).join(', ');
      const eq = sameSurnameAny(to.mother_maiden, motherSurnames);
      if (eq === false) {
        addCheck('red', 'mother_maiden_mismatch', 'Конфлікт дівочого прізвища матері', `У метриці дитини дівоче матері: «${to.mother_maiden}», а у прив’язаної матері: «${from.maiden || from.surname}».`, -55);
        comparison.push({ field: 'Дівоче прізвище матері', metric: to.mother_maiden, linked: from.maiden || from.surname, ok: false });
      } else if (eq === true) {
        score += 3;
        comparison.push({ field: 'Дівоче прізвище матері', metric: to.mother_maiden, linked: from.maiden || from.surname, ok: true });
      }
    }

    // 8. Father's surname vs child's surname
    if (rt === 'father_of' && from.surname && to.surname && !to.illegitimate) {
      const fatherSurnames = [from.surname, from.alt_surnames].filter(Boolean).join(', ');
      const childSurnames = [to.surname, to.maiden, to.alt_surnames].filter(Boolean).join(', ');
      const eq = sameSurnameAny(fatherSurnames, childSurnames);
      if (eq === false) {
        addCheck('red', 'father_surname_mismatch', 'Незбіг прізвища батька та дитини', `Батько має прізвище «${from.surname}», а дитина — «${to.surname}» (без позначки позашлюбності).`, -45);
        comparison.push({ field: 'Прізвище батька', metric: to.surname, linked: from.surname, ok: false });
      } else if (eq === true) {
        comparison.push({ field: 'Прізвище батька', metric: to.surname, linked: from.surname, ok: true });
      }
    }

    // 9. Grandparents verification (ff/fm/mf/mm vs parent's own father/mother)
    if (rt === 'father_of' && to.ff_name && from.father_name) {
      const eqFF = sameGivenName(to.ff_name, from.father_name);
      if (eqFF === true) {
        addCheck('green', 'grandparents_confirmed', 'Підтверджено дідом по батькові', `Дід дитини («${to.ff_name}») точно збігається з батьком прив’язаного батька.`, +5);
        comparison.push({ field: 'Дід по батькові', metric: to.ff_name, linked: from.father_name, ok: true });
      } else if (eqFF === false) {
        addCheck('red', 'grandparents_conflict', 'Конфлікт діда по батькові', `У метриці дитини дід: «${to.ff_name}», а в метриці прив’язаного батька його батько: «${from.father_name}».`, -55);
        comparison.push({ field: 'Дід по батькові', metric: to.ff_name, linked: from.father_name, ok: false });
      }
    }
    if (rt === 'mother_of' && to.mf_name && from.father_name) {
      const eqMF = sameGivenName(to.mf_name, from.father_name);
      if (eqMF === true) {
        addCheck('green', 'grandparents_confirmed', 'Підтверджено дідом по матері', `Дід дитини по матері («${to.mf_name}») точно збігається з батьком прив’язаної матері.`, +5);
        comparison.push({ field: 'Дід по матері', metric: to.mf_name, linked: from.father_name, ok: true });
      } else if (eqMF === false) {
        addCheck('red', 'grandparents_conflict', 'Конфлікт діда по матері', `У метриці дитини дід по матері: «${to.mf_name}», а в метриці прив’язаної матері її батько: «${from.father_name}».`, -55);
        comparison.push({ field: 'Дід по матері', metric: to.mf_name, linked: from.father_name, ok: false });
      }
    }

    // 11. Geographic comparison (with ~1850 house renumbering continuity)
    if (from.village && to.village) {
      const sameV = normVillage(from.village) === normVillage(to.village);
      const sameH = sameV && from.house && to.house && String(from.house).trim() === String(to.house).trim();
      if (!sameV) {
        const hc = evaluateHouseContinuity(from.village, from.house, from.birth_year, to.village, to.house, to.birth_year);
        if (hc && hc.match) {
          if (hc.level === 'exact_or_adjacent') {
            addCheck('green', 'house_continuity_1850', 'Спадковість адреси (~1850)', hc.summaryUa, +5);
          } else if (hc.level === 'same_hamlet') {
            addCheck('green', 'house_continuity_1850', 'Той самий присілок (~1850)', hc.summaryUa, +3);
          }
          comparison.push({
            field: 'Село / будинок',
            metric: `${to.village}${to.house ? `, №${to.house}` : ''}`,
            linked: `${from.village}${from.house ? `, №${from.house}` : ''} (≈ ${hc.hamlet || to.village}${hc.expectedHamletHouse ? ` №${hc.expectedHamletHouse}` : ''})`,
            ok: true
          });
        } else if (hc && !hc.match) {
          if (rt === 'father_of') {
            addCheck('yellow', 'village_mismatch', hc.level === 'same_hamlet_far' ? 'Інша частина того ж присілка (~1850)' : 'Різні присілки за картою ~1850', hc.summaryUa, hc.level === 'same_hamlet_far' ? -6 : -14);
          }
          comparison.push({
            field: 'Село / будинок',
            metric: `${to.village}${to.house ? `, №${to.house}` : ''}`,
            linked: `${from.village}${from.house ? `, №${from.house}` : ''}${hc.expectedHamlet ? ` (≈ ${hc.expectedHamlet} №${hc.expectedHamletHouse})` : ''}`,
            ok: 'warn'
          });
        } else {
          // Different village for mother is common (bride moved on marriage), only warn softly for father
          if (rt === 'father_of') {
            addCheck('yellow', 'village_mismatch', 'Різні села у батька та дитини', `Батько: ${from.village}${from.house ? ` №${from.house}` : ''}, дитина: ${to.village}${to.house ? ` №${to.house}` : ''}.`, -12);
          }
          comparison.push({ field: 'Село / будинок', metric: `${to.village}${to.house ? `, №${to.house}` : ''}`, linked: `${from.village}${from.house ? `, №${from.house}` : ''}`, ok: 'warn' });
        }
      } else {
        comparison.push({ field: 'Село / будинок', metric: `${to.village}${to.house ? `, №${to.house}` : ''}`, linked: `${from.village}${from.house ? `, №${from.house}` : ''}`, ok: sameH ? true : 'warn' });
      }
    }

    // 13. Gender vs role
    if (rt === 'father_of' && from.gender === 'F') {
      addCheck('red', 'gender_mismatch', 'Невідповідність статі ролі «Батько»', `Особа ${from.name} ${from.surname} має стать «Ж» (F), але прив’язується як батько.`, -60);
    } else if (rt === 'mother_of' && from.gender === 'M') {
      addCheck('red', 'gender_mismatch', 'Невідповідність статі ролі «Мати»', `Особа ${from.name} ${from.surname} має стать «Ч» (M), але прив’язується як мати.`, -60);
    }

    // 12. Duplicate parent (approved or another pending)
    if (graphCtx) {
      const sameRoleList = graphCtx.parentsByChild.get(`${tk}|${rt}`) || [];
      const others = sameRoleList.filter(x => x.id !== rel.id && `${x.from_entry_type || 'birth'}:${x.from_entry_id}` !== fk);
      if (others.length) {
        const hasApp = others.some(x => x.status === 'approved');
        addCheck(
          'red',
          'duplicate_parent',
          hasApp ? `У дитини вже є інший схвалений ${rt === 'father_of' ? 'батько' : 'мати'}` : `Дубль ${rt === 'father_of' ? 'батька' : 'матері'} в черзі`,
          `Конфліктує із записом #${others[0].id}: ${others[0].from_label} (${others[0].status === 'approved' ? 'схвалено' : 'очікує'}).`,
          -50
        );
      }

      // 14. Multi-hop cycle check (2–4 generations)
      if (hasCycleFrom(graphCtx.adjParentToChild, fk, tk, 4)) {
        addCheck('red', 'tree_cycle', 'Цикл у родинному дереві', 'Виявлено замкнене коло поколінь: нащадок одночасно є предком.', -80);
      }

      // 15. Dual role: parent-child AND spouse
      const pairKey = fk < tk ? `${fk}|${tk}` : `${tk}|${fk}`;
      if (graphCtx.spousePairSet.has(pairKey)) {
        addCheck('red', 'dual_role_incest', 'Суперечливі ролі: батько/мати і подружжя', 'Ці ж дві особи одночасно вказані як подружжя.', -80);
      }

      // 4. Impossible sibling birth interval (1–7 months) for same mother
      if (rt === 'mother_of' && cBirthDays !== null) {
        const motherKids = graphCtx.childrenByMother.get(fk) || [];
        for (const mk of motherKids) {
          if (mk.childKey === tk) continue;
          const sib = entityMap.get(mk.childKey);
          if (!sib || !sib.birth_date) continue;
          const sibDays = parseDateToDays(sib.birth_date);
          if (sibDays === null) continue;
          const gapDays = Math.abs(cBirthDays - sibDays);
          if (gapDays >= 30 && gapDays <= 210) {
            addCheck('red', 'sibling_interval_impossible', `Неможливий інтервал між дітьми (${Math.round(gapDays / 30)} міс.)`, `Інша дитина цієї ж матері (${sib.name} ${sib.surname}, нар. ${sib.birth_date}) народилася з різницею ${gapDays} днів — ймовірно, дві різні матері-тезки.`, -60);
            break;
          }
        }
      }
    }
  } else if (isSpouse && from && to) {
    const fBirthY = from.birth_year;
    const tBirthY = to.birth_year;
    const fDeathY = from.death_year;
    const tDeathY = to.death_year;
    const evY = parseYearNum(rel.event_year);

    // 5a. Spouse childhood death
    if (from.death_age !== null && from.death_age < 14) {
      addCheck('red', 'spouse_childhood_death', `Дитяча смерть партнера (${from.death_age} р.)`, `${from.name} ${from.surname} помер(ла) у віці ${from.death_age} р.`, -70);
    }
    if (to.death_age !== null && to.death_age < 14) {
      addCheck('red', 'spouse_childhood_death', `Дитяча смерть партнера (${to.death_age} р.)`, `${to.name} ${to.surname} помер(ла) у віці ${to.death_age} р.`, -70);
    }

    // 5b. Spouse died before other spouse was born or before marriage year
    if (fDeathY && tBirthY && fDeathY < tBirthY) {
      addCheck('red', 'spouse_dead_before_birth', 'Один із подружжя помер до народження іншого', `${from.name} ${from.surname} помер(ла) у ${fDeathY} р., а ${to.name} ${to.surname} народився(лась) у ${tBirthY} р.`, -80);
    }
    if (tDeathY && fBirthY && tDeathY < fBirthY) {
      addCheck('red', 'spouse_dead_before_birth', 'Один із подружжя помер до народження іншого', `${to.name} ${to.surname} помер(ла) у ${tDeathY} р., а ${from.name} ${from.surname} народився(лась) у ${fBirthY} р.`, -80);
    }
    if (evY && fDeathY && fDeathY < evY) {
      addCheck('red', 'spouse_dead_before_marriage', 'Смерть до року шлюбу', `${from.name} ${from.surname} помер(ла) у ${fDeathY} р. — до шлюбу (${evY} р.).`, -70);
    }
    if (evY && tDeathY && tDeathY < evY) {
      addCheck('red', 'spouse_dead_before_marriage', 'Смерть до року шлюбу', `${to.name} ${to.surname} помер(ла) у ${tDeathY} р. — до шлюбу (${evY} р.).`, -70);
    }

    // 5c. Age gap between spouses
    if (fBirthY && tBirthY) {
      const gap = Math.abs(fBirthY - tBirthY);
      if (gap > 45) {
        addCheck('red', 'spouse_age_gap_extreme', `Надмірна різниця віку подружжя (${gap} р.)`, `${fBirthY} та ${tBirthY} р.н. — часто це плутанина між батьком і сином-тезкою.`, -55);
        comparison.push({ field: 'Різниця віку подружжя', metric: 'Норма ≤ 30 р.', linked: `${gap} р.`, ok: false });
      } else if (gap > 30) {
        addCheck('yellow', 'spouse_age_gap_large', `Велика різниця віку подружжя (${gap} р.)`, `${fBirthY} та ${tBirthY} р.н. — варто перевірити шлюбну метрику.`, -18);
        comparison.push({ field: 'Різниця віку подружжя', metric: 'Норма ≤ 30 р.', linked: `${gap} р.`, ok: 'warn' });
      } else {
        comparison.push({ field: 'Різниця віку подружжя', metric: '—', linked: `${gap} р. (норма)`, ok: true });
      }
    }

    // 5d. Underage marriage
    if (evY && fBirthY && evY - fBirthY < (from.gender === 'F' ? 14 : 16)) {
      addCheck('red', 'underage_marriage', `Замалий вік при шлюбі (${evY - fBirthY} р.)`, `${from.name} ${from.surname} (${fBirthY} р.н.) у ${evY} р. мав(ла) б ${evY - fBirthY} р.`, -55);
    }
    if (evY && tBirthY && evY - tBirthY < (to.gender === 'F' ? 14 : 16)) {
      addCheck('red', 'underage_marriage', `Замалий вік при шлюбі (${evY - tBirthY} р.)`, `${to.name} ${to.surname} (${tBirthY} р.н.) у ${evY} р. мав(ла) б ${evY - tBirthY} р.`, -55);
    }

    // 10. Shared marriage record in marriages table
    const sharedMids = (from.marriage_ids || []).filter(id => (to.marriage_ids || []).includes(id));
    if (sharedMids.length) {
      const m = marriageMap.get(sharedMids[0]);
      addCheck('green', 'marriage_record_confirmed', `Підтверджено метрикою шлюбу #${sharedMids[0]}`, m ? `Шлюб ${m.marriage_date || m.year || ''} (кн. ${m.book || '—'}, стор. ${m.page || '—'}).` : 'Обидві особи прив’язані до одного шлюбного запису.', +5);
      comparison.push({ field: 'Метрика шлюбу', metric: m ? `${m.book || '—'}, с. ${m.page || '—'}` : `#${sharedMids[0]}`, linked: `Підтверджено (#${sharedMids[0]})`, ok: true });
    }

    // 13. Same-gender spouse check
    if (from.gender !== 'U' && to.gender !== 'U' && from.gender === to.gender) {
      addCheck('red', 'same_gender_spouse', 'Однакова стать у подружжя', `Обидві особи мають стать «${from.gender === 'M' ? 'Ч' : 'Ж'}» — ймовірна помилка статі або невірна картка.`, -55);
    }

    // 15. Dual role: parent-child AND spouse
    if (graphCtx && (graphCtx.parentEdgeSet.has(`${fk}->${tk}`) || graphCtx.parentEdgeSet.has(`${tk}->${fk}`))) {
      addCheck('red', 'dual_role_incest', 'Суперечливі ролі: батько/мати і подружжя', 'Ці ж дві особи одночасно пов’язані як батько/мати та дитина.', -80);
    }

    // 16. Mirror duplicate spouse_of
    if (graphCtx) {
      const pairKey = fk < tk ? `${fk}|${tk}` : `${tk}|${fk}`;
      const pairIds = graphCtx.spousePairSet.get(pairKey) || [];
      if (pairIds.length > 1) {
        addCheck('yellow', 'mirror_spouse_dup', 'Дзеркальний дубль подружжя', `Існує ще один запис подружжя між цією парою (#${pairIds.find(x => x !== rel.id)}).`, -15);
      }
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const hasRed = checks.some(c => c.level === 'red');
  const hasYellow = checks.some(c => c.level === 'yellow');
  const tier = (hasRed || score < 50) ? 'red' : ((hasYellow || score < 90) ? 'yellow' : 'green');

  if (!checks.length) {
    checks.push({ level: 'green', code: 'clean', label: 'Аномалій не виявлено', detail: 'Хронологія, імена, прізвища та структура дерева не мають суперечностей.' });
  }

  const warnings = checks.filter(c => c.level === 'red' || c.level === 'yellow').map(c => `${c.label}: ${c.detail}`);
  return { score, tier, checks, comparison, warnings };
}

/**
 * Audits a batch of relations and persists audit_score, audit_tier, audit_json, warnings_json.
 */
async function auditRelationsBatch(db, opts = {}) {
  const statusFilter = opts.status || 'pending';
  const offset = Math.max(0, parseInt(opts.offset || '0', 10) || 0);
  const limit = Math.min(400, Math.max(1, parseInt(opts.limit || '300', 10) || 300));

  const allActiveRes = await db.prepare("SELECT id, from_entry_type, from_entry_id, from_label, to_entry_type, to_entry_id, to_label, relation_type, relation_status, event_year, status FROM person_relations WHERE status != 'rejected' ORDER BY id ASC").all();
  const allActive = allActiveRes.results || [];
  const targets = statusFilter === 'all' ? allActive : allActive.filter(r => r.status === statusFilter);
  const batch = targets.slice(offset, offset + limit);

  if (!batch.length) {
    return { processed: 0, totalTargets: targets.length, nextOffset: offset, done: true, summary: { red: 0, yellow: 0, green: 0 } };
  }

  // Also include sibling children of mothers in this batch for the 1–7 month interval check
  const motherKeysInBatch = new Set(batch.filter(r => r.relation_type === 'mother_of').map(r => `${r.from_entry_type || 'birth'}:${r.from_entry_id}`));
  const rowsForLoad = [...batch];
  for (const r of allActive) {
    if (r.relation_type === 'mother_of' && motherKeysInBatch.has(`${r.from_entry_type || 'birth'}:${r.from_entry_id}`)) {
      rowsForLoad.push(r);
    }
  }

  const { entityMap, marriageMap } = await loadEntitiesForRelations(db, rowsForLoad);
  const graphCtx = buildRelationsGraphContext(allActive, entityMap);

  const summary = { red: 0, yellow: 0, green: 0 };
  const stmts = [];
  for (const rel of batch) {
    const ev = evaluateRelationRow(rel, entityMap, marriageMap, graphCtx);
    summary[ev.tier] = (summary[ev.tier] || 0) + 1;
    const auditPayload = JSON.stringify({ checks: ev.checks, comparison: ev.comparison, audited_at: new Date().toISOString() });
    stmts.push(
      db.prepare('UPDATE person_relations SET audit_score = ?, audit_tier = ?, audit_json = ?, warnings_json = ? WHERE id = ?')
        .bind(ev.score, ev.tier, auditPayload, JSON.stringify(ev.warnings), rel.id)
    );
  }
  for (let i = 0; i < stmts.length; i += 80) {
    await db.batch(stmts.slice(i, i + 80));
  }

  const nextOffset = offset + batch.length;
  return {
    processed: batch.length,
    totalTargets: targets.length,
    nextOffset,
    done: nextOffset >= targets.length,
    summary
  };
}

export {
  loadEntitiesForRelations,
  buildRelationsGraphContext,
  evaluateRelationRow,
  auditRelationsBatch
};
