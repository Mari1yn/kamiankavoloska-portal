// Extracted from functions/api/[[path]].js (Wave 4 modularization, v25.81.0)
// Canonical persons schema, married surnames computation, person merging, and relations table.

import { buildInClause } from './search-phonetics.mjs';
import { expandSurnameGenderForms, extractSpouseSurnameFromText, isFemalePerson } from './house-1850.mjs';
import { logAudit } from './auth-cabinet.mjs';

let _relationsSchemaReady = false;
async function ensureRelationsTable(db) {
  if (_relationsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS person_relations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_entry_type TEXT NOT NULL DEFAULT 'birth',
      from_entry_id TEXT NOT NULL,
      from_label TEXT NOT NULL DEFAULT '',
      from_meta TEXT NOT NULL DEFAULT '',
      to_entry_type TEXT NOT NULL DEFAULT 'birth',
      to_entry_id TEXT NOT NULL,
      to_label TEXT NOT NULL DEFAULT '',
      to_meta TEXT NOT NULL DEFAULT '',
      relation_type TEXT NOT NULL DEFAULT 'father_of',
      relation_status TEXT NOT NULL DEFAULT 'biological',
      event_year TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      confirm_count INTEGER NOT NULL DEFAULT 1,
      confirmed_by_users TEXT NOT NULL DEFAULT '',
      warnings_json TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'gedcom',
      submitted_by_user_id INTEGER NOT NULL DEFAULT 0,
      submitted_by_name TEXT NOT NULL DEFAULT '',
      submitted_by_email TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_rel_from ON person_relations(from_entry_type, from_entry_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_rel_to ON person_relations(to_entry_type, to_entry_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_rel_status ON person_relations(status, id DESC)`)
  ]);
  for (const colSql of [
    "ALTER TABLE person_relations ADD COLUMN audit_score INTEGER DEFAULT NULL",
    "ALTER TABLE person_relations ADD COLUMN audit_tier TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE person_relations ADD COLUMN audit_json TEXT NOT NULL DEFAULT ''"
  ]) {
    await db.prepare(colSql).run().catch(() => {});
  }
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_person_rel_tier ON person_relations(status, audit_tier, audit_score)").run().catch(() => {});
  _relationsSchemaReady = true;
}

// ============================================================
// Крок 2A: Канонічні особи (persons), джерела (person_sources),
// події життя (person_events) і чернеткові правки (person_edit_suggestions)
// ============================================================
let _personsSchemaReady = false;
async function ensurePersonsSchema(db) {
  if (_personsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT '',
      surname TEXT NOT NULL DEFAULT '',
      maiden_surname TEXT NOT NULL DEFAULT '',
      married_surnames TEXT NOT NULL DEFAULT '',
      alt_surnames TEXT NOT NULL DEFAULT '',
      patronymic TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'U',
      village TEXT NOT NULL DEFAULT '',
      house TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      baptism_date TEXT NOT NULL DEFAULT '',
      death_date TEXT NOT NULL DEFAULT '',
      birth_year INTEGER,
      death_year INTEGER,
      is_birth_approx INTEGER NOT NULL DEFAULT 0,
      bio_note TEXT NOT NULL DEFAULT '',
      origin TEXT NOT NULL DEFAULT 'from_record',
      status TEXT NOT NULL DEFAULT 'active',
      merged_into_id INTEGER,
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      updated_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      entry_role TEXT NOT NULL DEFAULT 'subject',
      is_primary INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved',
      source TEXT NOT NULL DEFAULT 'auto',
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(person_id, entry_type, entry_id, entry_role)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      event_date TEXT NOT NULL DEFAULT '',
      event_year INTEGER,
      is_approx INTEGER NOT NULL DEFAULT 0,
      place TEXT NOT NULL DEFAULT '',
      house TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      source_entry_type TEXT NOT NULL DEFAULT '',
      source_entry_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved',
      meta_json TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_edit_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      field_changes_json TEXT NOT NULL DEFAULT '{}',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      submitted_by_user_id INTEGER NOT NULL DEFAULT 0,
      submitted_by_name TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT NOT NULL DEFAULT '',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_sources_person ON person_sources(person_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_sources_entry ON person_sources(entry_type, entry_id, status)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_events_person ON person_events(person_id, event_year, id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_person_edits_status ON person_edit_suggestions(status, id DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_persons_status ON persons(status, merged_into_id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS person_source_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(person_id, entry_type, entry_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS record_corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name TEXT NOT NULL,
      record_id TEXT NOT NULL,
      book TEXT NOT NULL DEFAULT '',
      page TEXT NOT NULL DEFAULT '',
      field_name TEXT NOT NULL,
      old_value TEXT NOT NULL DEFAULT '',
      new_value TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      source_event_id INTEGER,
      applied_by_user_id INTEGER NOT NULL DEFAULT 0,
      exported_to_sheets INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`)
  ]);
  await db.prepare("ALTER TABLE persons ADD COLUMN married_surnames TEXT NOT NULL DEFAULT ''").run().catch(() => {});
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_persons_married_surnames ON persons(married_surnames)').run().catch(() => {});
  await db.prepare("ALTER TABLE persons ADD COLUMN alt_surnames TEXT NOT NULL DEFAULT ''").run().catch(() => {});
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_persons_alt_surnames ON persons(alt_surnames)').run().catch(() => {});
  _personsSchemaReady = true;
}

async function resolveActivePersonId(db, rawPersonId) {
  let pid = parseInt(String(rawPersonId || ''), 10) || 0;
  if (!pid) return null;
  await ensurePersonsSchema(db);
  for (let hop = 0; hop < 5; hop++) {
    const row = await db.prepare('SELECT id, status, merged_into_id FROM persons WHERE id = ?').bind(pid).first();
    if (!row) return null;
    if (row.status === 'merged' && row.merged_into_id) {
      pid = Number(row.merged_into_id);
      continue;
    }
    return Number(row.id);
  }
  return pid;
}


function normalizeSurnameStem(raw) {
  let s = String(raw || '').toLowerCase().replace(/[^а-яіїєґa-z]/g, '');
  const sufs = ['ський', 'ська', 'цький', 'цька', 'зький', 'зька', 'ова', 'ева', 'єва', 'іна', 'їна', 'иха', 'ович', 'евич', 'ич', 'ій', 'ий', 'а', 'я'];
  for (const suf of sufs) {
    if (s.length > suf.length + 2 && s.endsWith(suf)) {
      s = s.slice(0, -suf.length);
      break;
    }
  }
  return s;
}

function isSameSurnameVariant(a, b) {
  const ac = String(a || '').trim().toLowerCase();
  const bc = String(b || '').trim().toLowerCase();
  if (!ac || !bc) return false;
  if (ac === bc) return true;
  const sa = normalizeSurnameStem(ac);
  const sb = normalizeSurnameStem(bc);
  if (sa && sb && (sa === sb || (sa.length >= 4 && sb.length >= 4 && (sa.startsWith(sb) || sb.startsWith(sa))))) {
    return true;
  }
  return false;
}

function parseMarriedSurnamesList(raw) {
  return String(raw || '')
    .split(/[,;]+/)
    .map(x => x.trim())
    .filter(x => x.length >= 2);
}

function mergeMarriedSurnamesStrings(baseStr, extraList, maidenSurname = '') {
  const out = [];
  const maiden = String(maidenSurname || '').trim();
  const pushOne = (cand) => {
    const c = String(cand || '').trim();
    if (!c || c.length < 2) return;
    if (maiden && isSameSurnameVariant(c, maiden)) return;
    if (!out.some(x => isSameSurnameVariant(x, c))) out.push(c);
  };
  for (const x of parseMarriedSurnamesList(baseStr)) pushOne(x);
  for (const x of (extraList || [])) pushOne(x);
  return out.join(', ');
}

function mergeAltSurnamesStrings(baseStr, extraList, excludeList = []) {
  const out = [];
  const excl = (excludeList || []).map(x => String(x || '').trim()).filter(x => x.length >= 2);
  const pushOne = (cand) => {
    const c = String(cand || '').trim();
    if (!c || c.length < 2) return;
    if (excl.some(e => isSameSurnameVariant(c, e))) return;
    if (!out.some(x => isSameSurnameVariant(x, c))) out.push(c);
  };
  for (const x of parseMarriedSurnamesList(baseStr)) pushOne(x);
  for (const x of (extraList || [])) pushOne(x);
  return out.join(', ');
}

function parseAgeNumSimple(val) {
  if (val == null) return null;
  const s = String(val).trim().toLowerCase();
  if (!s) return null;
  if (/(міс|тиж|дн|год|m\.|d\.|t\.)/i.test(s)) return 0;
  const m = s.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

function buildMarriedMatchClause(col, vals, binds) {
  const base = [...new Set((vals || []).flatMap(v => expandSurnameGenderForms(v)).map(v => String(v || '').trim().toLowerCase()).filter(v => v.length >= 2))];
  if (!base.length) return null;
  const variants = [];
  for (const v of base.slice(0, 16)) {
    const cap = v.charAt(0).toUpperCase() + v.slice(1);
    variants.push(cap);
    if (cap !== v) variants.push(v);
  }
  const uniq = [...new Set(variants)];
  const parts = [];
  for (const v of uniq) {
    parts.push(`INSTR(LOWER(',' || REPLACE(COALESCE(${col}, ''), ' ', '') || ','), LOWER(?)) > 0`);
    binds.push(`,${v},`);
  }
  return parts.length ? `(${parts.join(' OR ')})` : null;
}

function buildMarriedPersonMatchSql(marriedCol, nameCol, surVals, nameVals, binds, quickPair = null) {
  if (quickPair) {
    const [p1Sur, p1Name, p2Sur, p2Name] = quickPair;
    const branches = [];
    if (p1Sur.length && p1Name.length) {
      const cSur = buildMarriedMatchClause(marriedCol, p1Sur, binds);
      const cNam = buildInClause(nameCol, p1Name, binds);
      if (cSur && cNam) branches.push(`(${cSur} AND ${cNam})`);
    }
    if (p2Sur.length && p2Name.length) {
      const cSur = buildMarriedMatchClause(marriedCol, p2Sur, binds);
      const cNam = buildInClause(nameCol, p2Name, binds);
      if (cSur && cNam) branches.push(`(${cSur} AND ${cNam})`);
    }
    if (!branches.length) return null;
    return branches.length === 1 ? branches[0] : `(${branches.join(' OR ')})`;
  }
  const parts = [];
  if (surVals && surVals.length) {
    const cSur = buildMarriedMatchClause(marriedCol, surVals, binds);
    if (cSur) parts.push(cSur);
  }
  if (nameVals && nameVals.length) parts.push(buildInClause(nameCol, nameVals, binds));
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `(${parts.join(' AND ')})`;
}

async function recomputePersonMarriedSurnames(db, rawPid) {
  const pid = await resolveActivePersonId(db, rawPid);
  if (!pid) return;
  const p = await db.prepare('SELECT * FROM persons WHERE id = ?').bind(pid).first();
  if (!p || !isFemalePerson(p.gender, p.name)) return;

  const [marrRes, birthRes, deathRes, graveRes, evRes] = await Promise.all([
    db.prepare(`
      SELECT m.groom_surname, m.bride_surname, m.year
      FROM person_sources ps
      JOIN marriages m ON m.id = ps.entry_id
      WHERE ps.person_id = ? AND ps.entry_type = 'marriage' AND ps.entry_role = 'bride' AND ps.status = 'approved'
      ORDER BY COALESCE(m.year, 9999) ASC, m.id ASC
    `).bind(pid).all().catch(() => ({ results: [] })),
    db.prepare(`
      SELECT b.surname
      FROM person_sources ps
      JOIN births b ON b.id = ps.entry_id
      WHERE ps.person_id = ? AND ps.entry_type = 'birth' AND ps.status = 'approved'
      LIMIT 1
    `).bind(pid).first().catch(() => null),
    db.prepare(`
      SELECT d.surname, d.age, d.year
      FROM person_sources ps
      JOIN deaths d ON d.id = ps.entry_id
      WHERE ps.person_id = ? AND ps.entry_type = 'death' AND ps.status = 'approved'
    `).bind(pid).all().catch(() => ({ results: [] })),
    db.prepare(`
      SELECT g.surname
      FROM person_sources ps
      JOIN graves g ON g.id = ps.entry_id
      WHERE ps.person_id = ? AND ps.entry_type = 'grave' AND ps.status = 'approved'
    `).bind(pid).all().catch(() => ({ results: [] })),
    db.prepare(`
      SELECT pe.title, pe.meta_json, pe.event_year
      FROM person_events pe
      WHERE pe.person_id = ? AND pe.event_type = 'marriage' AND pe.status = 'approved'
      ORDER BY COALESCE(pe.event_year, 9999) ASC, pe.id ASC
    `).bind(pid).all().catch(() => ({ results: [] }))
  ]);

  const marrRows = marrRes.results || [];
  let maiden = String(birthRes?.surname || p.maiden_surname || '').trim();
  if (!maiden && marrRows.length && marrRows[0].bride_surname) {
    maiden = String(marrRows[0].bride_surname).trim();
  }
  const baseMaiden = maiden || String(p.surname || '').trim();

  const extra = [];
  for (const m of marrRows) {
    if (m.groom_surname) extra.push(String(m.groom_surname).trim());
  }
  for (const ev of (evRes.results || [])) {
    let spText = '';
    try {
      const meta = ev.meta_json ? JSON.parse(ev.meta_json) : {};
      spText = meta.spouse_surname || meta.spouse_name || ev.title || '';
    } catch (_) {
      spText = ev.title || '';
    }
    const spSur = extractSpouseSurnameFromText(spText);
    if (spSur) extra.push(spSur);
  }

  const hasMarriage = marrRows.length > 0 || (evRes.results || []).length > 0 || extra.length > 0;
  for (const d of (deathRes.results || [])) {
    if (!d.surname) continue;
    let age = parseAgeNumSimple(d.age);
    if (age === null && d.year && p.birth_year) age = Number(d.year) - Number(p.birth_year);
    if ((age !== null && age >= 14) || (age === null && hasMarriage)) {
      extra.push(String(d.surname).trim());
    }
  }
  for (const g of (graveRes.results || [])) {
    if (!g.surname) continue;
    const age = (p.death_year && p.birth_year) ? (Number(p.death_year) - Number(p.birth_year)) : null;
    if (age === null || age >= 14 || hasMarriage) {
      extra.push(String(g.surname).trim());
    }
  }

  let nextSurname = String(p.surname || '').trim();
  let nextMaiden = String(p.maiden_surname || '').trim();
  if (maiden) {
    if (!nextMaiden) nextMaiden = maiden;
    if (nextSurname && !isSameSurnameVariant(nextSurname, maiden)) {
      const age = (p.death_year && p.birth_year) ? (Number(p.death_year) - Number(p.birth_year)) : null;
      if (age === null || age >= 14 || hasMarriage) extra.push(nextSurname);
      nextSurname = maiden;
    } else if (!nextSurname) {
      nextSurname = maiden;
    }
  }

  const nextMarried = mergeMarriedSurnamesStrings(p.married_surnames, extra, baseMaiden);
  if (nextMarried !== String(p.married_surnames || '') || nextSurname !== String(p.surname || '') || nextMaiden !== String(p.maiden_surname || '')) {
    await db.prepare('UPDATE persons SET surname = ?, maiden_surname = ?, married_surnames = ? WHERE id = ?')
      .bind(nextSurname, nextMaiden, nextMarried, pid).run();
  }
}


async function dedupePersonEventsAfterChange(db, rawPid) {
  const pid = Number(rawPid || 0);
  if (!pid) return { rejectedIds: [] };
  const rejectedIds = [];

  const [evsRes, srcRes] = await Promise.all([
    db.prepare(`
      SELECT id, event_type, event_date, event_year, place, house, description, source_entry_type, status
      FROM person_events
      WHERE person_id = ? AND status IN ('approved', 'pending')
      ORDER BY id ASC
    `).bind(pid).all(),
    db.prepare(`
      SELECT ps.entry_type, d.year AS d_year, m.year AS m_year
      FROM person_sources ps
      LEFT JOIN deaths d ON ps.entry_type = 'death' AND d.id = ps.entry_id
      LEFT JOIN marriages m ON ps.entry_type = 'marriage' AND m.id = ps.entry_id
      WHERE ps.person_id = ? AND ps.status = 'approved' AND ps.entry_type IN ('death', 'marriage')
    `).bind(pid).all()
  ]);

  const evs = evsRes.results || [];
  if (!evs.length) return { rejectedIds };
  const srcs = srcRes.results || [];
  const hasDeathMetric = srcs.some(s => s.entry_type === 'death');
  const marrMetricYears = new Set(srcs.filter(s => s.entry_type === 'marriage' && s.m_year).map(s => Number(s.m_year)));

  const toReject = new Set();

  // Rule 1: Official death metric supersedes any death person_event on the same person
  if (hasDeathMetric) {
    for (const ev of evs) {
      if (ev.event_type === 'death') toReject.add(Number(ev.id));
    }
  }

  // Rule 2: Official marriage metric with year Y supersedes marriage person_event with same year Y
  if (marrMetricYears.size) {
    for (const ev of evs) {
      if (ev.event_type === 'marriage' && ev.event_year && marrMetricYears.has(Number(ev.event_year))) {
        toReject.add(Number(ev.id));
      }
    }
  }

  // Rule 3: Among remaining approved death/marriage events with same (event_type, event_year),
  // keep the single most complete/precise record and reject duplicates.
  const scoreEv = (ev) => {
    const dt = String(ev.event_date || '').trim();
    let s = 0;
    if (/^\d{2}\.\d{2}\.\d{4}$/.test(dt)) s += 100;
    else if (/^\d{4}$/.test(dt)) s += 40;
    else if (dt) s += 20;
    if (String(ev.place || '').trim()) s += 15;
    if (String(ev.house || '').trim()) s += 10;
    if (ev.source_entry_type === 'gedcom') s += 5;
    return s;
  };
  const groups = new Map();
  for (const ev of evs) {
    if (toReject.has(Number(ev.id))) continue;
    if (ev.status !== 'approved') continue;
    if (!['death', 'marriage'].includes(ev.event_type) || !ev.event_year) continue;
    const key = `${ev.event_type}:${Number(ev.event_year)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ev);
  }
  for (const grp of groups.values()) {
    if (grp.length < 2) continue;
    grp.sort((a, b) => {
      const sd = scoreEv(b) - scoreEv(a);
      return sd !== 0 ? sd : (Number(b.id) - Number(a.id));
    });
    for (let i = 1; i < grp.length; i++) toReject.add(Number(grp[i].id));
  }

  if (toReject.size) {
    const ids = [...toReject];
    const ph = ids.map(() => '?').join(',');
    await db.prepare(`UPDATE person_events SET status = 'rejected' WHERE id IN (${ph})`).bind(...ids).run();
    rejectedIds.push(...ids);
  }
  return { rejectedIds };
}

async function mergePersonsSafe(db, rawSrcPid, rawTgtPid, actor) {
  await ensurePersonsSchema(db);
  await ensureRelationsTable(db);
  const srcPid = await resolveActivePersonId(db, rawSrcPid);
  const tgtPid = await resolveActivePersonId(db, rawTgtPid);
  if (!srcPid || !tgtPid || srcPid === tgtPid) return { merged: false, srcPid, tgtPid };

  const [srcRow, tgtRow] = await Promise.all([
    db.prepare('SELECT * FROM persons WHERE id = ?').bind(srcPid).first(),
    db.prepare('SELECT * FROM persons WHERE id = ?').bind(tgtPid).first()
  ]);
  if (!srcRow || !tgtRow) return { merged: false, srcPid, tgtPid };

  const enrichSets = [];
  const enrichBinds = [];
  const copyIfEmpty = ['surname', 'birth_date', 'birth_year', 'baptism_date', 'death_date', 'death_year', 'village', 'house', 'maiden_surname', 'married_surnames', 'alt_surnames', 'patronymic'];
  for (const col of copyIfEmpty) {
    if ((!tgtRow[col] || String(tgtRow[col]).trim() === '') && srcRow[col] && String(srcRow[col]).trim() !== '') {
      enrichSets.push(`${col} = ?`);
      enrichBinds.push(srcRow[col]);
    }
  }
  if ((!tgtRow.gender || tgtRow.gender === 'U') && (srcRow.gender === 'M' || srcRow.gender === 'F')) {
    enrichSets.push('gender = ?');
    enrichBinds.push(srcRow.gender);
  }
  enrichSets.push('updated_by_user_id = ?', "updated_at = datetime('now')");
  enrichBinds.push(actor?.id || 0, tgtPid);

  const srcStr = String(srcPid);
  const tgtStr = String(tgtPid);

  await db.batch([
    // Якщо цільова особа вже має is_primary=1 такого ж entry_type, знімаємо is_primary на перенесених записах
    db.prepare(`UPDATE person_sources SET is_primary = 0
                WHERE person_id = ? AND is_primary = 1
                  AND entry_type IN (SELECT entry_type FROM person_sources WHERE person_id = ? AND is_primary = 1 AND status = 'approved')`).bind(srcPid, tgtPid),
    db.prepare('UPDATE OR IGNORE person_sources SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare('DELETE FROM person_sources WHERE person_id = ?').bind(srcPid),
    db.prepare('UPDATE person_events SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare('UPDATE person_edit_suggestions SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare('UPDATE OR IGNORE person_source_blocks SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid),
    db.prepare('DELETE FROM person_source_blocks WHERE person_id = ?').bind(srcPid),
    db.prepare("UPDATE OR IGNORE person_relations SET from_entry_id = ? WHERE from_entry_type = 'person' AND from_entry_id = ?").bind(tgtStr, srcStr),
    db.prepare("DELETE FROM person_relations WHERE from_entry_type = 'person' AND from_entry_id = ?").bind(srcStr),
    db.prepare("UPDATE OR IGNORE person_relations SET to_entry_id = ? WHERE to_entry_type = 'person' AND to_entry_id = ?").bind(tgtStr, srcStr),
    db.prepare("DELETE FROM person_relations WHERE to_entry_type = 'person' AND to_entry_id = ?").bind(srcStr),
    // Прибираємо можливі самопосилання (self-loops) та дублікати зв'язків після злиття
    db.prepare("DELETE FROM person_relations WHERE from_entry_type = 'person' AND to_entry_type = 'person' AND from_entry_id = to_entry_id"),
    db.prepare(`DELETE FROM person_relations
                WHERE ((from_entry_type = 'person' AND from_entry_id = ?) OR (to_entry_type = 'person' AND to_entry_id = ?))
                  AND id NOT IN (
                    SELECT MIN(id) FROM person_relations
                    GROUP BY from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type
                  )`).bind(tgtStr, tgtStr),
    db.prepare("UPDATE persons SET status = 'merged', merged_into_id = ?, updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?").bind(tgtPid, actor?.id || 0, srcPid),
    db.prepare(`UPDATE persons SET ${enrichSets.join(', ')} WHERE id = ?`).bind(...enrichBinds)
  ]);
  await Promise.all([
    db.prepare('UPDATE marriage_permits SET groom_person_id = ? WHERE groom_person_id = ?').bind(tgtPid, srcPid).run().catch(() => {}),
    db.prepare('UPDATE marriage_permits SET bride_person_id = ? WHERE bride_person_id = ?').bind(tgtPid, srcPid).run().catch(() => {}),
    db.prepare('UPDATE civil_marriages SET groom_person_id = ? WHERE groom_person_id = ?').bind(tgtPid, srcPid).run().catch(() => {}),
    db.prepare('UPDATE civil_marriages SET bride_person_id = ? WHERE bride_person_id = ?').bind(tgtPid, srcPid).run().catch(() => {}),
    db.prepare('UPDATE civil_deaths SET person_id = ? WHERE person_id = ?').bind(tgtPid, srcPid).run().catch(() => {})
  ]);
  const isFemMerged = isFemalePerson(tgtRow.gender || srcRow.gender, tgtRow.name || srcRow.name);
  const sSur = String(srcRow.surname || '').trim();
  const tSur = String(tgtRow.surname || '').trim();
  const sMaiden = String(srcRow.maiden_surname || '').trim();
  const tMaiden = String(tgtRow.maiden_surname || srcRow.maiden_surname || '').trim();
  const ageEst = (tgtRow.death_year || srcRow.death_year) && (tgtRow.birth_year || srcRow.birth_year)
    ? Number(tgtRow.death_year || srcRow.death_year) - Number(tgtRow.birth_year || srcRow.birth_year)
    : null;
  let finalMarriedStr = String(tgtRow.married_surnames || '');
  if (isFemMerged) {
    const mergedExtra = parseMarriedSurnamesList(srcRow.married_surnames);
    if (sSur && tSur && !isSameSurnameVariant(sSur, tSur) && (ageEst === null || ageEst >= 14)) {
      if (tMaiden && isSameSurnameVariant(tMaiden, tSur)) mergedExtra.push(sSur);
      else if (tMaiden && isSameSurnameVariant(tMaiden, sSur)) mergedExtra.push(tSur);
      else mergedExtra.push(sSur);
    }
    if (mergedExtra.length) {
      const combined = mergeMarriedSurnamesStrings(tgtRow.married_surnames, mergedExtra, tMaiden || tSur);
      if (combined !== finalMarriedStr) {
        finalMarriedStr = combined;
        await db.prepare('UPDATE persons SET married_surnames = ? WHERE id = ?').bind(combined, tgtPid).run().catch(() => {});
      }
    }
    await recomputePersonMarriedSurnames(db, tgtPid).catch(() => {});
  }
  // Merge alternative surnames / vulgo for both men and women
  const altExtras = parseMarriedSurnamesList(srcRow.alt_surnames);
  if (!isFemMerged) {
    if (sSur && tSur && !isSameSurnameVariant(sSur, tSur)) altExtras.push(sSur);
  } else {
    if (sSur && tSur && !isSameSurnameVariant(sSur, tSur) && ageEst !== null && ageEst < 14) altExtras.push(sSur);
    if (sMaiden && tgtRow.maiden_surname && !isSameSurnameVariant(sMaiden, tgtRow.maiden_surname)) altExtras.push(sMaiden);
  }
  const combinedAlt = mergeAltSurnamesStrings(
    tgtRow.alt_surnames,
    altExtras,
    [tSur || sSur, tMaiden, ...parseMarriedSurnamesList(finalMarriedStr)]
  );
  if (combinedAlt !== String(tgtRow.alt_surnames || '')) {
    await db.prepare('UPDATE persons SET alt_surnames = ? WHERE id = ?').bind(combinedAlt, tgtPid).run().catch(() => {});
  }

  try {
    await db.prepare("UPDATE family_memories SET target_id = ? WHERE target_type = 'person' AND target_id = ?").bind(tgtStr, srcStr).run();
  } catch (_) {}
  try {
    await db.batch([
      db.prepare("UPDATE OR IGNORE user_bookmarks SET entry_id = ? WHERE entry_type = 'person' AND entry_id = ?").bind(tgtStr, srcStr),
      db.prepare("DELETE FROM user_bookmarks WHERE entry_type = 'person' AND entry_id = ?").bind(srcStr),
      db.prepare("UPDATE user_notes SET entry_id = ? WHERE entry_type = 'person' AND entry_id = ?").bind(tgtStr, srcStr)
    ]);
  } catch (_) {}

  try {
    await logAudit(db, actor || { email: 'system' }, 'person_merge', `#${srcPid} → #${tgtPid}`, `Автоматичне об’єднання особи #${srcPid} (${srcRow.name || ''} ${srcRow.surname || ''}) у #${tgtPid}`);
  } catch (_) {}

  await dedupePersonEventsAfterChange(db, tgtPid).catch(() => {});
  return { merged: true, srcPid, tgtPid };
}

async function resolveCanonicalPersonId(db, entryType, entryId, entryRole = '') {
  const et = String(entryType || '').trim().toLowerCase();
  const eid = String(entryId || '').trim();
  if (!et || !eid) return null;
  if (et === 'person') return resolveActivePersonId(db, eid);
  await ensurePersonsSchema(db);
  const role = String(entryRole || '').trim().toLowerCase();
  let row = null;
  if (role && et === 'marriage') {
    row = await db.prepare(`
      SELECT person_id FROM person_sources
      WHERE entry_type = ? AND entry_id = ? AND entry_role = ? AND status = 'approved'
      ORDER BY is_primary DESC, id ASC LIMIT 1
    `).bind(et, eid, role).first();
  }
  if (!row) {
    row = await db.prepare(`
      SELECT person_id FROM person_sources
      WHERE entry_type = ? AND entry_id = ? AND status = 'approved'
      ORDER BY is_primary DESC, id ASC LIMIT 1
    `).bind(et, eid).first();
  }
  return row?.person_id ? resolveActivePersonId(db, row.person_id) : null;
}

async function loadCanonicalPersonBundle(db, rawPersonId) {
  const pid = await resolveActivePersonId(db, rawPersonId);
  if (!pid) return null;
  const [person, srcRes, evRes, revMarrRes] = await Promise.all([
    db.prepare('SELECT * FROM persons WHERE id = ?').bind(pid).first(),
    db.prepare('SELECT * FROM person_sources WHERE person_id = ? AND status = ? ORDER BY is_primary DESC, id ASC').bind(pid, 'approved').all(),
    db.prepare(`
      SELECT pe.*,
             COALESCE(NULLIF(TRIM(u.name), ''), '') AS author_name,
             mp.scan_url AS permit_scan_url,
             mp.groom_person_id AS permit_groom_person_id,
             mp.bride_person_id AS permit_bride_person_id,
             mp.groom_name AS permit_groom_name,
             mp.groom_surname AS permit_groom_surname,
             mp.groom_status AS permit_groom_status,
             mp.groom_village AS permit_groom_village,
             mp.groom_house AS permit_groom_house,
             mp.bride_name AS permit_bride_name,
             mp.bride_surname AS permit_bride_surname,
             mp.bride_status AS permit_bride_status,
             mp.bride_village AS permit_bride_village,
             mp.bride_house AS permit_bride_house,
             mp.issuer AS permit_issuer,
             cm.scan_url AS cm_scan_url,
             cm.archive_ref AS cm_archive_ref,
             cm.act_no AS cm_act_no,
             cm.ark AS cm_ark,
             cm.groom_person_id AS cm_groom_person_id,
             cm.bride_person_id AS cm_bride_person_id,
             cm.groom_name AS cm_groom_name,
             cm.groom_surname_before AS cm_groom_surname_before,
             cm.groom_surname_after AS cm_groom_surname_after,
             cm.groom_father AS cm_groom_father,
             cm.groom_age AS cm_groom_age,
             cm.groom_occupation AS cm_groom_occupation,
             cm.bride_name AS cm_bride_name,
             cm.bride_surname_before AS cm_bride_surname_before,
             cm.bride_surname_after AS cm_bride_surname_after,
             cm.bride_father AS cm_bride_father,
             cm.bride_age AS cm_bride_age,
             cm.bride_occupation AS cm_bride_occupation,
             cm.village AS cm_village,
             cd.scan_url AS cd_scan_url,
             cd.archive_ref AS cd_archive_ref,
             cd.act_no AS cd_act_no,
             cd.ark AS cd_ark,
             cd.village AS cd_village,
             cd.age_text AS cd_age_text,
             cd.cause_of_death AS cd_cause_of_death,
             cd.residence AS cd_residence,
             cd.father_name AS cd_father_name,
             cd.declarant AS cd_declarant
      FROM person_events pe
      LEFT JOIN users u ON u.id = pe.created_by_user_id
      LEFT JOIN marriage_permits mp ON pe.event_type = 'marriage_permit' AND mp.file_name = pe.source_entry_id
      LEFT JOIN civil_marriages cm ON pe.event_type = 'civil_marriage' AND cm.id = pe.source_entry_id
      LEFT JOIN civil_deaths cd ON pe.event_type = 'civil_death' AND cd.id = pe.source_entry_id
      WHERE pe.person_id = ? AND pe.status = ?
      ORDER BY COALESCE(pe.event_year, 9999) ASC, pe.id ASC
    `).bind(pid, 'approved').all(),
    db.prepare(`
      SELECT pe.*, COALESCE(NULLIF(TRIM(u.name), ''), '') AS author_name,
             p.name AS orig_name, p.surname AS orig_surname, p.maiden_surname AS orig_maiden_surname,
             p.birth_year AS orig_birth_year, p.village AS orig_village, p.house AS orig_house
      FROM person_events pe
      LEFT JOIN users u ON u.id = pe.created_by_user_id
      JOIN persons p ON p.id = pe.person_id
      WHERE pe.event_type = 'marriage'
        AND pe.status = 'approved'
        AND pe.person_id != ?
        AND pe.meta_json LIKE '%"spouse_person_id"%'
        AND CAST(json_extract(pe.meta_json, '$.spouse_person_id') AS INTEGER) = ?
      ORDER BY COALESCE(pe.event_year, 9999) ASC, pe.id ASC
    `).bind(pid, pid).all().catch(() => ({ results: [] }))
  ]);
  if (!person) return null;

  const events = (evRes.results || []).map(ev => ({ ...ev }));
  // Enrich forward manual marriages that reference spouse_person_id
  const fwdSpouseIds = new Set();
  for (const ev of events) {
    if (ev.event_type === 'marriage' && ev.meta_json) {
      try {
        const m = JSON.parse(ev.meta_json);
        const spId = Number(m?.spouse_person_id || 0);
        if (spId > 0) fwdSpouseIds.add(spId);
      } catch (_) {}
    }
  }
  const spMap = new Map();
  if (fwdSpouseIds.size) {
    const arr = [...fwdSpouseIds];
    const ph = arr.map(() => '?').join(',');
    const spRows = await db.prepare(`SELECT id, name, surname, maiden_surname, birth_year, village, house, merged_into_id FROM persons WHERE id IN (${ph})`).bind(...arr).all().catch(() => ({ results: [] }));
    for (const sr of (spRows.results || [])) {
      spMap.set(Number(sr.id), {
        id: Number(sr.merged_into_id || sr.id),
        name: sr.name || '',
        surname: sr.surname || '',
        maiden_surname: sr.maiden_surname || '',
        birth_year: sr.birth_year || null,
        village: sr.village || '',
        house: sr.house || ''
      });
    }
  }
  for (const ev of events) {
    if (ev.event_type === 'marriage' && ev.meta_json) {
      try {
        const m = JSON.parse(ev.meta_json);
        const spId = Number(m?.spouse_person_id || 0);
        if (spId > 0 && spMap.has(spId)) {
          ev.spouse_person = spMap.get(spId);
        }
      } catch (_) {}
    }
  }
  // Append reverse-linked manual marriages (from spouse's card) without duplicates
  const existingEvIds = new Set(events.map(e => Number(e.id)));
  for (const rv of (revMarrRes.results || [])) {
    if (existingEvIds.has(Number(rv.id))) continue;
    const spObj = {
      id: Number(rv.person_id),
      name: rv.orig_name || '',
      surname: rv.orig_surname || '',
      maiden_surname: rv.orig_maiden_surname || '',
      birth_year: rv.orig_birth_year || null,
      village: rv.orig_village || '',
      house: rv.orig_house || ''
    };
    const origFull = `${spObj.name} ${spObj.surname}`.trim();
    events.push({
      id: rv.id,
      person_id: pid,
      origin_person_id: Number(rv.person_id),
      event_type: 'marriage',
      event_date: rv.event_date,
      event_year: rv.event_year,
      is_approx: rv.is_approx,
      place: rv.place,
      house: rv.house,
      description: rv.description,
      source_entry_type: rv.source_entry_type,
      source_entry_id: rv.source_entry_id,
      status: rv.status,
      created_by_user_id: rv.created_by_user_id,
      created_at: rv.created_at,
      meta_json: rv.meta_json,
      author_name: rv.author_name || '',
      is_reverse_marriage: true,
      spouse_name_resolved: origFull,
      spouse_person: spObj
    });
  }
  events.sort((a, b) => (Number(a.event_year || 9999) - Number(b.event_year || 9999)) || (Number(a.id) - Number(b.id)));
  return {
    person,
    sources: srcRes.results || [],
    events
  };
}

async function seedMissingMetricPersons(db, actor, { limit = 250 } = {}) {
  await ensurePersonsSchema(db);
  const cap = Math.min(Math.max(parseInt(limit, 10) || 250, 10), 400);
  let created = 0;
  const byType = { birth: 0, death: 0, marriage: 0, grave: 0 };
  const actorId = Number(actor?.id || 0);

  const countMissing = async () => {
    const [bC, dC, gC, mgC, mbC] = await Promise.all([
      db.prepare(`SELECT COUNT(*) AS c FROM births b WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='birth' AND ps.entry_id=b.id AND ps.status='approved')`).first().then(r => Number(r?.c || 0)).catch(() => 0),
      db.prepare(`SELECT COUNT(*) AS c FROM deaths d WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='death' AND ps.entry_id=d.id AND ps.status='approved')`).first().then(r => Number(r?.c || 0)).catch(() => 0),
      db.prepare(`SELECT COUNT(*) AS c FROM graves g WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='grave' AND ps.entry_id=g.id AND ps.status='approved')`).first().then(r => Number(r?.c || 0)).catch(() => 0),
      db.prepare(`SELECT COUNT(*) AS c FROM marriages m WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='marriage' AND ps.entry_id=m.id AND ps.entry_role='groom' AND ps.status='approved')`).first().then(r => Number(r?.c || 0)).catch(() => 0),
      db.prepare(`SELECT COUNT(*) AS c FROM marriages m WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='marriage' AND ps.entry_id=m.id AND ps.entry_role='bride' AND ps.status='approved')`).first().then(r => Number(r?.c || 0)).catch(() => 0),
    ]);
    return { birth: bC, death: dC, grave: gC, marriage: mgC + mbC, total: bC + dC + gC + mgC + mbC };
  };

  const insertOne = async (pData, entryType, entryId, entryRole = 'subject') => {
    const ins = await db.prepare(`
      INSERT INTO persons (
        name, surname, maiden_surname, patronymic, gender, village, house,
        birth_date, death_date, birth_year, death_year, is_birth_approx,
        origin, status, created_by_user_id, updated_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'from_record', 'active', ?, ?)
    `).bind(
      pData.name || '', pData.surname || '', pData.maiden_surname || '', pData.patronymic || '',
      pData.gender || 'U', pData.village || '', pData.house || '',
      pData.birth_date || '', pData.death_date || '',
      pData.birth_year ?? null, pData.death_year ?? null, pData.is_birth_approx ? 1 : 0,
      actorId, actorId
    ).run();
    const newPid = Number(ins.meta?.last_row_id || 0);
    if (!newPid) return false;
    await db.prepare(`
      INSERT OR IGNORE INTO person_sources (person_id, entry_type, entry_id, entry_role, is_primary, status, source, created_by_user_id)
      VALUES (?, ?, ?, ?, 1, 'approved', 'auto', ?)
    `).bind(newPid, entryType, String(entryId), entryRole, actorId).run();
    return true;
  };

  // 1. Missing deaths
  if (created < cap) {
    const rows = await db.prepare(`
      SELECT d.id, d.name, d.surname, d.death_date, d.year, d.village, d.house, d.age
      FROM deaths d
      WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='death' AND ps.entry_id=d.id AND ps.status='approved')
      ORDER BY d.id ASC LIMIT ?
    `).bind(cap - created).all().then(r => r.results || []);
    for (const r of rows) {
      const dy = r.year ? Number(r.year) : null;
      const ageNum = parseAgeNumSimple(r.age);
      const by = (dy && ageNum !== null && ageNum >= 0 && ageNum <= 115) ? (dy - ageNum) : null;
      const g = isFemalePerson('', r.name) ? 'F' : (String(r.name || '').trim() ? 'M' : 'U');
      const ok = await insertOne({
        name: String(r.name || '').trim(),
        surname: String(r.surname || '').trim(),
        gender: g,
        village: String(r.village || '').trim(),
        house: String(r.house || '').trim(),
        death_date: String(r.death_date || (dy ? String(dy) : '')).trim(),
        death_year: dy,
        birth_year: by,
        is_birth_approx: by !== null ? 1 : 0,
      }, 'death', r.id, 'subject');
      if (ok) { created++; byType.death++; }
    }
  }

  // 2. Missing births
  if (created < cap) {
    const rows = await db.prepare(`
      SELECT b.id, b.name, b.surname, b.birth_date, b.year, b.village, b.house
      FROM births b
      WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='birth' AND ps.entry_id=b.id AND ps.status='approved')
      ORDER BY b.id ASC LIMIT ?
    `).bind(cap - created).all().then(r => r.results || []);
    for (const r of rows) {
      const by = r.year ? Number(r.year) : null;
      const g = isFemalePerson('', r.name) ? 'F' : (String(r.name || '').trim() ? 'M' : 'U');
      const ok = await insertOne({
        name: String(r.name || '').trim(),
        surname: String(r.surname || '').trim(),
        maiden_surname: g === 'F' ? String(r.surname || '').trim() : '',
        gender: g,
        village: String(r.village || '').trim(),
        house: String(r.house || '').trim(),
        birth_date: String(r.birth_date || (by ? String(by) : '')).trim(),
        birth_year: by,
        is_birth_approx: 0,
      }, 'birth', r.id, 'subject');
      if (ok) { created++; byType.birth++; }
    }
  }

  // 3. Missing graves
  if (created < cap) {
    const rows = await db.prepare(`
      SELECT g.id, g.name, g.surname, g.patronymic, g.birth_date, g.death_date, g.cemetery
      FROM graves g
      WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='grave' AND ps.entry_id=g.id AND ps.status='approved')
      ORDER BY g.id ASC LIMIT ?
    `).bind(cap - created).all().then(r => r.results || []);
    for (const r of rows) {
      const bm = String(r.birth_date || '').match(/(\d{4})/);
      const dm = String(r.death_date || '').match(/(\d{4})/);
      const g = isFemalePerson('', r.name) ? 'F' : (String(r.name || '').trim() ? 'M' : 'U');
      const ok = await insertOne({
        name: String(r.name || '').trim(),
        surname: String(r.surname || '').trim(),
        patronymic: String(r.patronymic || '').trim(),
        gender: g,
        village: String(r.cemetery || '').trim(),
        birth_date: String(r.birth_date || '').trim(),
        death_date: String(r.death_date || '').trim(),
        birth_year: bm ? Number(bm[1]) : null,
        death_year: dm ? Number(dm[1]) : null,
        is_birth_approx: 0,
      }, 'grave', r.id, 'subject');
      if (ok) { created++; byType.grave++; }
    }
  }

  // 4. Missing marriages (groom & bride)
  for (const role of ['groom', 'bride']) {
    if (created >= cap) break;
    const rows = await db.prepare(`
      SELECT m.id, m.year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
             m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house
      FROM marriages m
      WHERE NOT EXISTS (SELECT 1 FROM person_sources ps WHERE ps.entry_type='marriage' AND ps.entry_id=m.id AND ps.entry_role=? AND ps.status='approved')
      ORDER BY m.id ASC LIMIT ?
    `).bind(role, cap - created).all().then(r => r.results || []);
    for (const r of rows) {
      const isBride = role === 'bride';
      const yr = r.year ? Number(r.year) : null;
      const ageNum = parseAgeNumSimple(isBride ? r.bride_age : r.groom_age);
      const by = (yr && ageNum !== null && ageNum >= 14 && ageNum <= 90) ? (yr - ageNum) : null;
      const sur = String((isBride ? r.bride_surname : r.groom_surname) || '').trim();
      const ok = await insertOne({
        name: String((isBride ? r.bride_name : r.groom_name) || '').trim(),
        surname: sur,
        maiden_surname: isBride ? sur : '',
        gender: isBride ? 'F' : 'M',
        village: String((isBride ? r.bride_village : r.groom_village) || '').trim(),
        house: String((isBride ? r.bride_house : r.groom_house) || '').trim(),
        birth_year: by,
        is_birth_approx: by !== null ? 1 : 0,
      }, 'marriage', r.id, role);
      if (ok) { created++; byType.marriage++; }
    }
  }

  const remaining = await countMissing();
  return { created, byType, remaining };
}

export {
  ensureRelationsTable,
  ensurePersonsSchema,
  resolveActivePersonId,
  normalizeSurnameStem,
  isSameSurnameVariant,
  parseMarriedSurnamesList,
  mergeMarriedSurnamesStrings,
  mergeAltSurnamesStrings,
  dedupePersonEventsAfterChange,
  parseAgeNumSimple,
  buildMarriedMatchClause,
  buildMarriedPersonMatchSql,
  recomputePersonMarriedSurnames,
  mergePersonsSafe,
  resolveCanonicalPersonId,
  loadCanonicalPersonBundle,
  seedMissingMetricPersons
};
