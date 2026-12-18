import initSqlJs from 'sql.js';
import { onRequest } from '../functions/api/[[path]].js';

const SQL = await initSqlJs();

// Minimal Cloudflare D1 adapter over sql.js
function createD1Adapter(sqlDb) {
  function execStmt(sql, params) {
    const stmt = sqlDb.prepare(sql);
    try {
      if (params && params.length) stmt.bind(params);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  }
  function runStmt(sql, params) {
    const stmt = sqlDb.prepare(sql);
    try {
      if (params && params.length) stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }
    const changes = sqlDb.getRowsModified();
    const lid = execStmt('SELECT last_insert_rowid() AS id', [])[0]?.id || 0;
    return { success: true, meta: { changes, last_row_id: lid } };
  }
  function makePrepared(sql, bound = []) {
    return {
      _sql: sql,
      _bound: bound,
      bind(...args) { return makePrepared(sql, args.map(v => v === undefined ? null : v)); },
      async first(col) {
        const rows = execStmt(sql, bound);
        if (!rows.length) return null;
        return col ? rows[0][col] : rows[0];
      },
      async all() {
        const rows = execStmt(sql, bound);
        return { results: rows, success: true };
      },
      async run() {
        return runStmt(sql, bound);
      }
    };
  }
  return {
    prepare(sql) { return makePrepared(sql, []); },
    async batch(stmts) {
      const out = [];
      for (const s of stmts) {
        const up = s._sql.trim().toUpperCase();
        if (up.startsWith('SELECT')) out.push(await s.all());
        else out.push(await s.run());
      }
      return out;
    },
    _raw: sqlDb
  };
}

// Helper to call Worker API directly
async function callApi(env, method, path, body = null, adminToken = 'test-admin-token') {
  const url = `https://kamiankavoloska.org/api/${path.replace(/^\//, '')}`;
  const headers = { 'Content-Type': 'application/json' };
  if (adminToken) headers['X-Admin-Key'] = 'sim-key';
  const req = new Request(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const resp = await onRequest({ request: req, env, params: { path: path.split('?')[0].split('/') } });
  const text = await resp.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) { json = { raw: text }; }
  return { status: resp.status, json };
}

// Seed a fresh synthetic 4-generation parish database
function createFreshDb() {
  const raw = new SQL.Database();
  raw.run(`
    CREATE TABLE portal_stats (key TEXT PRIMARY KEY, value_json TEXT);
    CREATE TABLE births (
      id TEXT PRIMARY KEY, name TEXT, surname TEXT, birth_date TEXT, year INTEGER,
      village TEXT, house TEXT, father_name TEXT, mother_name TEXT, mother_maiden TEXT,
      ff_name TEXT, fm_name TEXT, fm_maiden TEXT, mf_name TEXT, mm_name TEXT, mm_maiden TEXT,
      status TEXT, note TEXT, book TEXT, page TEXT, scan_url TEXT,
      marriage_ids TEXT, death_ids TEXT, grave_ids TEXT
    );
    CREATE TABLE marriages (
      id TEXT PRIMARY KEY, marriage_date TEXT, year INTEGER,
      groom_name TEXT, groom_surname TEXT, groom_age TEXT, groom_village TEXT, groom_house TEXT,
      groom_father_name TEXT, groom_mother_name TEXT, groom_mother_maiden TEXT, groom_birth_id TEXT,
      bride_name TEXT, bride_surname TEXT, bride_age TEXT, bride_village TEXT, bride_house TEXT,
      bride_father_name TEXT, bride_mother_name TEXT, bride_mother_maiden TEXT, bride_birth_id TEXT,
      witnesses TEXT, note TEXT, book TEXT, page TEXT, scan_url TEXT
    );
    CREATE TABLE deaths (
      id TEXT PRIMARY KEY, name TEXT, surname TEXT, death_date TEXT, year INTEGER,
      age TEXT, village TEXT, house TEXT, note TEXT, book TEXT, page TEXT, scan_url TEXT,
      birth_ids TEXT, marriage_ids TEXT, grave_ids TEXT
    );
    CREATE TABLE graves (
      row_id TEXT PRIMARY KEY, id TEXT, name TEXT, surname TEXT, patronymic TEXT,
      birth_date TEXT, death_date TEXT, cemetery TEXT, photo_file TEXT, photo_url TEXT, note TEXT,
      birth_ids TEXT, death_ids TEXT
    );
    CREATE TABLE persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT '', surname TEXT NOT NULL DEFAULT '', maiden_surname TEXT NOT NULL DEFAULT '',
      patronymic TEXT NOT NULL DEFAULT '', gender TEXT NOT NULL DEFAULT 'U',
      village TEXT NOT NULL DEFAULT '', house TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '', baptism_date TEXT NOT NULL DEFAULT '', death_date TEXT NOT NULL DEFAULT '',
      birth_year INTEGER, death_year INTEGER,
      is_birth_approx INTEGER NOT NULL DEFAULT 0, is_death_approx INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active', merged_into_id INTEGER,
      created_by_user_id INTEGER NOT NULL DEFAULT 0, updated_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE person_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL, entry_type TEXT NOT NULL, entry_id TEXT NOT NULL,
      entry_role TEXT NOT NULL DEFAULT 'subject', is_primary INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved', source TEXT NOT NULL DEFAULT 'auto',
      created_by_user_id INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(person_id, entry_type, entry_id, entry_role)
    );
    CREATE TABLE person_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL, event_type TEXT NOT NULL, event_date TEXT NOT NULL DEFAULT '',
      event_year INTEGER, is_approx INTEGER NOT NULL DEFAULT 0, place TEXT NOT NULL DEFAULT '',
      house TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
      source_entry_type TEXT NOT NULL DEFAULT '', source_entry_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved', created_by_user_id INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE person_edit_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, person_id INTEGER NOT NULL, field_name TEXT,
      old_value TEXT, new_value TEXT, status TEXT DEFAULT 'pending', created_by_user_id INTEGER DEFAULT 0
    );
    CREATE TABLE person_relations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_entry_type TEXT NOT NULL DEFAULT 'birth', from_entry_id TEXT NOT NULL,
      from_label TEXT NOT NULL DEFAULT '', from_meta TEXT NOT NULL DEFAULT '',
      to_entry_type TEXT NOT NULL DEFAULT 'birth', to_entry_id TEXT NOT NULL,
      to_label TEXT NOT NULL DEFAULT '', to_meta TEXT NOT NULL DEFAULT '',
      relation_type TEXT NOT NULL DEFAULT 'father_of', relation_status TEXT NOT NULL DEFAULT 'biological',
      event_year TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved', confirm_count INTEGER NOT NULL DEFAULT 1,
      confirmed_by_users TEXT NOT NULL DEFAULT '', warnings_json TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'gedcom', submitted_by_user_id INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE family_memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT, target_type TEXT, target_id TEXT,
      title TEXT, body TEXT, status TEXT DEFAULT 'approved', created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, actor_email TEXT, action TEXT, target TEXT, details TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT, google_sub TEXT UNIQUE, email TEXT, name TEXT,
      picture TEXT, role TEXT DEFAULT 'admin', is_blocked INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')), last_login_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE user_sessions (
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE user_bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, entry_type TEXT, entry_id TEXT,
      person_label TEXT, meta_text TEXT, tag TEXT, tree_status TEXT, created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(user_id, entry_type, entry_id)
    );
    CREATE TABLE user_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, entry_type TEXT, entry_id TEXT,
      person_label TEXT, field_key TEXT, note_text TEXT, updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Admin user & session
  raw.run(`INSERT INTO users (id, google_sub, email, name, role) VALUES (1, 'sub1', 'admin@test.org', 'Admin', 'admin')`);
  raw.run(`INSERT INTO user_sessions (token, user_id, expires_at) VALUES ('test-admin-token', 1, '2099-01-01T00:00:00Z')`);

  // Seed 4-generation synthetic family:
  // Gen 1: Григорій Сулим (p1, b101) + Євдокія Загірна (p2, b102)
  // Gen 2: Дмитро Сулим (p3, b201, m301 with Параскевія Йонич p4 b202)
  //        Standalone Death of Дмитро (p5, d401)
  //        Standalone Grave of Дмитро (p6, g501)
  //        Unlinked 2nd Marriage card for Дмитро (p7, m302 with Марта Нурко p8 b203)
  // Gen 3: Михайло Сулим (p9, b204, child of Дмитро+Параскевія)
  //        Ганна Сулим copy 1 (p10, b205, child of Дмитро+Параскевія)
  //        Ганна Сулим copy 2 (p11, b206, duplicate birth of Ганна!)
  //        Іван Сулим (p12, b207, child of Дмитро+Марта)
  // Gen 4: Федір Сулим (p13, b208, child of Михайло+Катерина Петрик p14 b209)
  const births = [
    ['101','Григорій','Сулим','01.05.1765',1765,"Кам'янка Волоська",'181','Іван','Марія','Скаб','','','','','',''],
    ['102','Євдокія','Загірна','10.03.1768',1768,"Кам'янка Волоська",'120','Петро','Ганна','Джус','','','','','',''],
    ['201','Дмитро','Сулим','08.11.1793',1793,"Кам'янка Волоська",'181','Григорій','Євдокія','Загірна','Іван','Марія','Скаб','Петро','Ганна','Джус'],
    ['202','Параскевія','Йонич','12.04.1808',1808,"Кам'янка Волоська",'193','Іван','Марія','Патишка','','','','','',''],
    ['203','Марта','Нурко','05.06.1820',1820,'Голе','44','Василь','Анна','Близнак','','','','','',''],
    ['204','Михайло','Сулим','08.10.1841',1841,"Кам'янка Волоська",'193','Дмитро','Параскевія','Йонич','Григорій','Євдокія','Загірна','Іван','Марія','Патишка'],
    ['205','Ганна','Сулим','20.12.1844',1844,"Кам'янка Волоська",'193','Дмитро','Параскевія','Йонич','','','','','',''],
    ['206','Ганна','Сулим','20.12.1844',1844,"Кам'янка Волоська",'193','Дмитро','Параскевія','Йонич','','','','','',''],
    ['207','Іван','Сулим','21.04.1852',1852,'Голе','44','Дмитро','Марта','Нурко','','','','','',''],
    ['208','Федір','Сулим','02.08.1879',1879,'Липник','12','Михайло','Катерина','Петрик','','','','','',''],
    ['209','Катерина','Петрик','29.09.1853',1853,'Липник','12','Андрій','Параскевія','Оліярник','','','','','',''],
  ];
  for (const b of births) {
    raw.run(`INSERT INTO births (id,name,surname,birth_date,year,village,house,father_name,mother_name,mother_maiden,ff_name,fm_name,fm_maiden,mf_name,mm_name,mm_maiden) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, b);
  }
  raw.run(`INSERT INTO marriages (id,marriage_date,year,groom_name,groom_surname,groom_age,groom_village,groom_house,groom_birth_id,bride_name,bride_surname,bride_age,bride_village,bride_house,bride_birth_id) VALUES
    ('301','07.06.1840',1840,'Дмитро','Сулим','40',"Кам'янка Волоська",'193','201','Параскевія','Йонич','32',"Кам'янка Волоська",'193','202'),
    ('302','15.05.1851',1851,'Дмитро','Сулим','51','Голе','44','','Марта','Нурко','31','Голе','44','203')`);
  raw.run(`INSERT INTO deaths (id,name,surname,death_date,year,age,village,house) VALUES ('401','Дмитро','Сулим','14.04.1865',1865,'72 р.',"Кам'янка Волоська",'193')`);
  raw.run(`INSERT INTO graves (row_id,id,name,surname,patronymic,birth_date,death_date,cemetery) VALUES ('501','501','Дмитро','Сулим','Григорович','1793','1865',"Кам'янка Волоська")`);

  const persons = [
    [1,'Григорій','Сулим','','','M',"Кам'янка Волоська",'181','01.05.1765','',1765,null],
    [2,'Євдокія','Загірна','Загірна','','F',"Кам'янка Волоська",'120','10.03.1768','',1768,null],
    [3,'Дмитро','Сулим','','','M',"Кам'янка Волоська",'181','08.11.1793','',1793,null],
    [4,'Параскевія','Йонич','Йонич','','F',"Кам'янка Волоська",'193','12.04.1808','',1808,null],
    [5,'Дмитро','Сулим','','','M',"Кам'янка Волоська",'193','','14.04.1865',null,1865],
    [6,'Дмитро','Сулим','','Григорович','M',"Кам'янка Волоська",'','1793','1865',1793,1865],
    [7,'Дмитро','Сулим','','','M','Голе','44','','',null,null],
    [8,'Марта','Нурко','Нурко','','F','Голе','44','05.06.1820','',1820,null],
    [9,'Михайло','Сулим','','','M',"Кам'янка Волоська",'193','08.10.1841','',1841,null],
    [10,'Ганна','Сулим','','','F',"Кам'янка Волоська",'193','20.12.1844','',1844,null],
    [11,'Ганна','Сулим','','','F',"Кам'янка Волоська",'193','20.12.1844','',1844,null],
    [12,'Іван','Сулим','','','M','Голе','44','21.04.1852','',1852,null],
    [13,'Федір','Сулим','','','M','Липник','12','02.08.1879','',1879,null],
    [14,'Катерина','Петрик','Петрик','','F','Липник','12','29.09.1853','',1853,null],
  ];
  for (const p of persons) {
    raw.run(`INSERT INTO persons (id,name,surname,maiden_surname,patronymic,gender,village,house,birth_date,death_date,birth_year,death_year) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, p);
  }
  const sources = [
    [1,'birth','101','subject',1],
    [2,'birth','102','subject',1],
    [3,'birth','201','subject',1],
    [3,'marriage','301','groom',0],
    [4,'birth','202','subject',1],
    [4,'marriage','301','bride',0],
    [5,'death','401','subject',1],
    [6,'grave','501','subject',1],
    [7,'marriage','302','groom',1],
    [8,'birth','203','subject',1],
    [8,'marriage','302','bride',0],
    [9,'birth','204','subject',1],
    [10,'birth','205','subject',1],
    [11,'birth','206','subject',1],
    [12,'birth','207','subject',1],
    [13,'birth','208','subject',1],
    [14,'birth','209','subject',1],
  ];
  for (const s of sources) {
    raw.run(`INSERT INTO person_sources (person_id,entry_type,entry_id,entry_role,is_primary,status) VALUES (?,?,?,?,?,'approved')`, s);
  }
  // Seed some explicit person_relations + memories + bookmarks
  raw.run(`INSERT INTO person_relations (from_entry_type,from_entry_id,to_entry_type,to_entry_id,relation_type,status) VALUES
    ('person','3','person','9','father_of','approved'),
    ('person','5','person','9','father_of','approved'),
    ('person','3','person','4','spouse_of','approved'),
    ('person','7','person','12','father_of','approved'),
    ('person','9','person','13','father_of','approved')`);
  raw.run(`INSERT INTO family_memories (target_type,target_id,title,body) VALUES ('person','5','Спогад про Дмитра','Був ковалем')`);
  raw.run(`INSERT INTO user_bookmarks (user_id,entry_type,entry_id,person_label) VALUES (1,'person','5','Дмитро Сулим')`);

  const db = createD1Adapter(raw);
  return { raw, db, env: { DB: db, ADMIN_KEY: 'sim-key' } };
}

// Invariant checker on the entire DB + API /tree & /profile for all active persons
async function checkInvariants(ctx, label) {
  const { raw, env } = ctx;
  const issues = [];

  const q = (sql) => {
    const stmt = raw.prepare(sql);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  };

  // 1. Self-loops in person_relations
  const selfRels = q(`SELECT * FROM person_relations WHERE from_entry_type='person' AND to_entry_type='person' AND from_entry_id = to_entry_id`);
  if (selfRels.length) issues.push(`SELF_LOOP_IN_PERSON_RELATIONS: ${selfRels.length} rows (${JSON.stringify(selfRels.map(r => r.relation_type + ':' + r.from_entry_id))})`);

  // 2. Duplicate person_relations rows
  const dupRels = q(`SELECT from_entry_type, from_entry_id, to_entry_type, to_entry_id, relation_type, COUNT(*) AS c FROM person_relations GROUP BY 1,2,3,4,5 HAVING c > 1`);
  if (dupRels.length) issues.push(`DUPLICATE_PERSON_RELATIONS: ${dupRels.length} groups (${JSON.stringify(dupRels)})`);

  // 3. Orphaned person_sources pointing to merged persons
  const orphSrc = q(`SELECT ps.* FROM person_sources ps JOIN persons p ON p.id = ps.person_id WHERE p.status = 'merged'`);
  if (orphSrc.length) issues.push(`ORPHAN_SOURCES_ON_MERGED_PERSON: ${orphSrc.length}`);

  // 4. Orphaned user_bookmarks pointing to merged persons
  const orphBm = q(`SELECT ub.* FROM user_bookmarks ub JOIN persons p ON CAST(p.id AS TEXT) = ub.entry_id WHERE ub.entry_type = 'person' AND p.status = 'merged'`);
  if (orphBm.length) issues.push(`ORPHAN_BOOKMARKS_ON_MERGED_PERSON: ${orphBm.length}`);

  // 5. Multiple is_primary=1 sources of same type on one person
  const multiPrim = q(`SELECT person_id, entry_type, COUNT(*) AS c FROM person_sources WHERE is_primary = 1 AND status = 'approved' GROUP BY person_id, entry_type HAVING c > 1`);
  if (multiPrim.length) issues.push(`MULTIPLE_PRIMARY_SOURCES: ${JSON.stringify(multiPrim)}`);

  // 6. Cycles in persons.merged_into_id
  const allP = q(`SELECT id, status, merged_into_id FROM persons`);
  const pMap = new Map(allP.map(p => [p.id, p]));
  for (const p of allP) {
    let cur = p.id, hops = 0;
    const seen = new Set();
    while (cur && pMap.get(cur)?.status === 'merged') {
      if (seen.has(cur) || hops > 10) { issues.push(`MERGED_CHAIN_CYCLE at #${p.id}`); break; }
      seen.add(cur);
      cur = pMap.get(cur).merged_into_id;
      hops++;
    }
  }

  // 7. Call real /api/tree and /api/profile for all active persons
  const active = allP.filter(p => p.status !== 'merged');
  for (const p of active) {
    const rTree = await callApi(env, 'GET', `tree?type=person&id=${p.id}`);
    if (rTree.status !== 200) { issues.push(`TREE_HTTP_${rTree.status} on #${p.id}: ${JSON.stringify(rTree.json).slice(0,160)}`); continue; }
    const root = rTree.json?.root || {};
    const rPid = String(root.personId || p.id);
    const spList = root.spouses || [];
    const descList = rTree.json?.descendants || [];
    for (const sp of spList) {
      if (String(sp.personId || '') === rPid) issues.push(`TREE_SELF_SPOUSE on #${p.id}`);
    }
    for (const d of descList) {
      if (String(d.personId || '') === rPid) issues.push(`TREE_SELF_DESCENDANT on #${p.id}`);
    }
    const anc = rTree.json?.ancestors || {};
    if (String(anc.father?.personId || '') === rPid) issues.push(`TREE_SELF_FATHER on #${p.id}`);
    if (String(anc.mother?.personId || '') === rPid) issues.push(`TREE_SELF_MOTHER on #${p.id}`);
  }

  return { label, activeCount: active.length, issues };
}

const results = [];

// Scenario 1: Merge Death (#5) into Birth (#3)
{
  const ctx = createFreshDb();
  const r = await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 5, target_person_id: 3 });
  const inv = await checkInvariants(ctx, 'S1: Merge Death(#5) -> Birth(#3)');
  const p3 = await callApi(ctx.env, 'GET', 'profile?type=person&id=3');
  const p5 = await callApi(ctx.env, 'GET', 'profile?type=person&id=5');
  inv.notes = `merge=${r.status}, p3.deaths=${(p3.json?.deaths||[]).length}, p5_redirects_to=${p5.json?.canonicalPerson?.person?.id}`;
  results.push(inv);
}

// Scenario 2: Merge Grave (#6) + Death (#5) + 2nd Marriage (#7) into Birth (#3) (4-source person!)
{
  const ctx = createFreshDb();
  await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 5, target_person_id: 3 });
  await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 6, target_person_id: 3 });
  await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 7, target_person_id: 3 });
  const inv = await checkInvariants(ctx, 'S2: Merge Death(#5)+Grave(#6)+2ndMarriage(#7) -> Birth(#3)');
  const t3 = await callApi(ctx.env, 'GET', 'tree?type=person&id=3');
  inv.notes = `spouses=${(t3.json?.root?.spouses||[]).length}, descendants=${(t3.json?.descendants||[]).length}`;
  results.push(inv);
}

// Scenario 3: Duplicate birth record merge (Ганна #11 -> Ганна #10)
{
  const ctx = createFreshDb();
  await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 11, target_person_id: 10 });
  const inv = await checkInvariants(ctx, 'S3: Duplicate Birth(#11) -> Birth(#10)');
  const t3 = await callApi(ctx.env, 'GET', 'tree?type=person&id=3');
  inv.notes = `father(#3) descendants=${(t3.json?.descendants||[]).map(d => d.name + '#' + d.personId).join(', ')}`;
  results.push(inv);
}

// Scenario 4: Chained multi-hop merge (#5 -> #6, then #6 -> #3, then #7 -> #5 [already merged!])
{
  const ctx = createFreshDb();
  await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 5, target_person_id: 6 });
  await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 6, target_person_id: 3 });
  const r3 = await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 7, target_person_id: 5 });
  const inv = await checkInvariants(ctx, 'S4: Chained 3-hop merge (#5->#6->#3, then #7->#5)');
  const p5 = await callApi(ctx.env, 'GET', 'profile?type=person&id=5');
  inv.notes = `hop3_status=${r3.status}, #5_resolves_to=#${p5.json?.canonicalPerson?.person?.id}`;
  results.push(inv);
}

// Scenario 5: Adversarial — accidentally merge Husband (#3) into Wife (#4)
{
  const ctx = createFreshDb();
  const r = await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 3, target_person_id: 4 });
  const inv = await checkInvariants(ctx, 'S5: Adversarial — Merge Husband(#3) -> Wife(#4)');
  inv.notes = `merge_status=${r.status}, err=${r.json?.error || 'none'}`;
  results.push(inv);
}

// Scenario 6: Adversarial — accidentally merge Father (#3) into Son (#9)
{
  const ctx = createFreshDb();
  const r = await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 3, target_person_id: 9 });
  const inv = await checkInvariants(ctx, 'S6: Adversarial — Merge Father(#3) -> Son(#9)');
  inv.notes = `merge_status=${r.status}, err=${r.json?.error || 'none'}`;
  results.push(inv);
}

// Scenario 7: Reverse direction — merge Rich card (#3) into Sparse grave-only card (#6)
{
  const ctx = createFreshDb();
  const r = await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: 3, target_person_id: 6 });
  const inv = await checkInvariants(ctx, 'S7: Reverse — Rich Birth(#3) -> Sparse Grave(#6)');
  const t6 = await callApi(ctx.env, 'GET', 'tree?type=person&id=6');
  inv.notes = `merge_status=${r.status}, #6 spouses=${(t6.json?.root?.spouses||[]).length}, descendants=${(t6.json?.descendants||[]).length}`;
  results.push(inv);
}

// Scenario 8: Chaos Fuzzing — 20 random valid & invalid merges
{
  const ctx = createFreshDb();
  let seed = 42;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let step = 0; step < 12; step++) {
    const a = 1 + Math.floor(rand() * 14);
    const b = 1 + Math.floor(rand() * 14);
    if (a !== b) await callApi(ctx.env, 'POST', 'admin/persons/merge', { source_person_id: a, target_person_id: b });
  }
  const inv = await checkInvariants(ctx, 'S8: Chaos Fuzz (12 random merges across 14-person 4-gen tree)');
  results.push(inv);
}

console.log(JSON.stringify(results, null, 2));
