-- ============================================================================
-- Генеалогічний портал kamiankavoloska.org
-- SQL-схема для Cloudflare D1 (SQLite) з B-Tree індексами та FTS5 пошуком
-- ============================================================================

DROP TABLE IF EXISTS births_fts;
DROP TABLE IF EXISTS marriages_fts;
DROP TABLE IF EXISTS deaths_fts;
DROP TABLE IF EXISTS graves_fts;

DROP TABLE IF EXISTS births;
DROP TABLE IF EXISTS marriages;
DROP TABLE IF EXISTS deaths;
DROP TABLE IF EXISTS graves;

-- 1. НАРОДЖЕННЯ (Записи про народження)
CREATE TABLE births (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  surname TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  year INTEGER,
  village TEXT NOT NULL DEFAULT '',
  house TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  mother_name TEXT NOT NULL DEFAULT '',
  mother_maiden TEXT NOT NULL DEFAULT '',
  ff_name TEXT NOT NULL DEFAULT '',
  fm_name TEXT NOT NULL DEFAULT '',
  fm_maiden TEXT NOT NULL DEFAULT '',
  mf_name TEXT NOT NULL DEFAULT '',
  mm_name TEXT NOT NULL DEFAULT '',
  mm_maiden TEXT NOT NULL DEFAULT '',
  book TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  scan_url TEXT NOT NULL DEFAULT '',
  grave_url TEXT NOT NULL DEFAULT '',
  marriage_ids TEXT NOT NULL DEFAULT '',
  death_ids TEXT NOT NULL DEFAULT '',
  grave_ids TEXT NOT NULL DEFAULT '',
  extra_json TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT ''
);

-- Індекси для миттєвого пошуку, фільтрації та Пошуку сім'ї по народженнях
CREATE INDEX idx_births_surname ON births(surname COLLATE NOCASE);
CREATE INDEX idx_births_name ON births(name COLLATE NOCASE);
CREATE INDEX idx_births_village ON births(village COLLATE NOCASE);
CREATE INDEX idx_births_year ON births(year);
CREATE INDEX idx_births_village_year ON births(village, year);
CREATE INDEX idx_births_house ON births(village, house);
CREATE INDEX idx_births_parents ON births(village, surname, father_name, mother_name);
CREATE INDEX idx_births_mother_name ON births(mother_name COLLATE NOCASE);
CREATE INDEX idx_births_mother_maiden ON births(mother_maiden COLLATE NOCASE);
CREATE INDEX idx_births_father_name ON births(father_name COLLATE NOCASE);
CREATE INDEX idx_births_ff_name ON births(ff_name COLLATE NOCASE);
CREATE INDEX idx_births_fm_maiden ON births(fm_maiden COLLATE NOCASE);
CREATE INDEX idx_births_mf_name ON births(mf_name COLLATE NOCASE);
CREATE INDEX idx_births_mm_maiden ON births(mm_maiden COLLATE NOCASE);
CREATE INDEX idx_births_book ON births(book);
CREATE INDEX idx_births_links ON births(marriage_ids, death_ids, grave_ids);

-- Повнотекстовий індекс FTS5 для народжень
CREATE VIRTUAL TABLE births_fts USING fts5(
  id UNINDEXED,
  search_text,
  tokenize = 'unicode61 remove_diacritics 0'
);

-- 2. ШЛЮБИ (Записи про шлюб)
CREATE TABLE marriages (
  id TEXT PRIMARY KEY,
  marriage_date TEXT NOT NULL DEFAULT '',
  year INTEGER,
  groom_name TEXT NOT NULL DEFAULT '',
  groom_surname TEXT NOT NULL DEFAULT '',
  groom_age TEXT NOT NULL DEFAULT '',
  groom_village TEXT NOT NULL DEFAULT '',
  groom_house TEXT NOT NULL DEFAULT '',
  bride_name TEXT NOT NULL DEFAULT '',
  bride_surname TEXT NOT NULL DEFAULT '',
  bride_age TEXT NOT NULL DEFAULT '',
  bride_village TEXT NOT NULL DEFAULT '',
  bride_house TEXT NOT NULL DEFAULT '',
  groom_father_name TEXT NOT NULL DEFAULT '',
  groom_mother_name TEXT NOT NULL DEFAULT '',
  groom_mother_maiden TEXT NOT NULL DEFAULT '',
  bride_father_name TEXT NOT NULL DEFAULT '',
  bride_mother_name TEXT NOT NULL DEFAULT '',
  bride_mother_maiden TEXT NOT NULL DEFAULT '',
  witnesses TEXT NOT NULL DEFAULT '',
  book TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  scan_url TEXT NOT NULL DEFAULT '',
  groom_birth_id TEXT NOT NULL DEFAULT '',
  bride_birth_id TEXT NOT NULL DEFAULT '',
  groom_death_id TEXT NOT NULL DEFAULT '',
  bride_death_id TEXT NOT NULL DEFAULT '',
  groom_grave_id TEXT NOT NULL DEFAULT '',
  bride_grave_id TEXT NOT NULL DEFAULT '',
  extra_json TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_marriages_groom_surname ON marriages(groom_surname COLLATE NOCASE);
CREATE INDEX idx_marriages_bride_surname ON marriages(bride_surname COLLATE NOCASE);
CREATE INDEX idx_marriages_groom_name ON marriages(groom_name COLLATE NOCASE);
CREATE INDEX idx_marriages_bride_name ON marriages(bride_name COLLATE NOCASE);
CREATE INDEX idx_marriages_groom_village ON marriages(groom_village COLLATE NOCASE);
CREATE INDEX idx_marriages_bride_village ON marriages(bride_village COLLATE NOCASE);
CREATE INDEX idx_marriages_year ON marriages(year);
CREATE INDEX idx_marriages_groom_birth ON marriages(groom_birth_id);
CREATE INDEX idx_marriages_bride_birth ON marriages(bride_birth_id);
CREATE INDEX idx_marriages_book ON marriages(book);

CREATE VIRTUAL TABLE marriages_fts USING fts5(
  id UNINDEXED,
  search_text,
  tokenize = 'unicode61 remove_diacritics 0'
);

-- 3. СМЕРТІ (Записи про смерть)
CREATE TABLE deaths (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  surname TEXT NOT NULL DEFAULT '',
  death_date TEXT NOT NULL DEFAULT '',
  year INTEGER,
  village TEXT NOT NULL DEFAULT '',
  house TEXT NOT NULL DEFAULT '',
  age TEXT NOT NULL DEFAULT '',
  book TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  scan_url TEXT NOT NULL DEFAULT '',
  birth_ids TEXT NOT NULL DEFAULT '',
  marriage_ids TEXT NOT NULL DEFAULT '',
  grave_ids TEXT NOT NULL DEFAULT '',
  extra_json TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_deaths_surname ON deaths(surname COLLATE NOCASE);
CREATE INDEX idx_deaths_name ON deaths(name COLLATE NOCASE);
CREATE INDEX idx_deaths_village ON deaths(village COLLATE NOCASE);
CREATE INDEX idx_deaths_year ON deaths(year);
CREATE INDEX idx_deaths_village_year ON deaths(village, year);
CREATE INDEX idx_deaths_birth_ids ON deaths(birth_ids);
CREATE INDEX idx_deaths_book ON deaths(book);

CREATE VIRTUAL TABLE deaths_fts USING fts5(
  id UNINDEXED,
  search_text,
  tokenize = 'unicode61 remove_diacritics 0'
);

-- 4. ФОТО ПАМ'ЯТНИКІВ (Цвинтарі)
CREATE TABLE graves (
  row_id INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL DEFAULT '',
  photo_file TEXT NOT NULL DEFAULT '',
  surname TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  patronymic TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  death_date TEXT NOT NULL DEFAULT '',
  cemetery TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  birth_ids TEXT NOT NULL DEFAULT '',
  death_ids TEXT NOT NULL DEFAULT '',
  marriage_ids TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_graves_id ON graves(id);
CREATE INDEX idx_graves_surname ON graves(surname COLLATE NOCASE);
CREATE INDEX idx_graves_name ON graves(name COLLATE NOCASE);
CREATE INDEX idx_graves_patronymic ON graves(patronymic COLLATE NOCASE);
CREATE INDEX idx_graves_cemetery ON graves(cemetery COLLATE NOCASE);
CREATE INDEX idx_graves_birth_ids ON graves(birth_ids);

CREATE VIRTUAL TABLE graves_fts USING fts5(
  row_id UNINDEXED,
  search_text,
  tokenize = 'unicode61 remove_diacritics 0'
);

-- 5. КЕШОВАНА СТАТИСТИКА ТА СЛОВНИК ПОРТАЛУ
CREATE TABLE IF NOT EXISTS portal_stats (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);

-- 6. ПОВІДОМЛЕННЯ КОРИСТУВАЧІВ ПРО ПОМИЛКИ (НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS error_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'new',
  entry_type TEXT NOT NULL DEFAULT 'birth',
  entry_id TEXT NOT NULL DEFAULT '',
  person_label TEXT NOT NULL DEFAULT '',
  page_url TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  reporter_name TEXT NOT NULL DEFAULT '',
  reporter_contact TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL DEFAULT 0,
  reporter_email TEXT NOT NULL DEFAULT '',
  reporter_picture TEXT NOT NULL DEFAULT '',
  reporter_token TEXT NOT NULL DEFAULT '',
  resolved_at TEXT NOT NULL DEFAULT '',
  user_notified_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_error_reports_status ON error_reports(status, created_at);
CREATE INDEX IF NOT EXISTS idx_error_reports_user ON error_reports(user_id, id);
CREATE INDEX IF NOT EXISTS idx_error_reports_token ON error_reports(reporter_token, id);

-- 7. ЗВЕРНЕННЯ КОРИСТУВАЧІВ ІЗ ФОРМИ ЗВОРОТНОГО ЗВ'ЯЗКУ (НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'new',
  topic TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  sender_name TEXT NOT NULL DEFAULT '',
  sender_contact TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON contact_messages(status, created_at);

-- 8. КАБІНЕТ ДОСЛІДНИКА (КОРИСТУВАЧІ, ОБРАНІ КАРТКИ, ПРИВАТНІ НОТАТКИ — НЕ ВИДАЛЯЮТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  picture TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  is_blocked INTEGER NOT NULL DEFAULT 0,
  ai_vip INTEGER NOT NULL DEFAULT 0,
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_role_invites (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'moderator',
  admin_note TEXT NOT NULL DEFAULT '',
  invited_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_name TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON admin_audit_log(created_at DESC);

CREATE TABLE IF NOT EXISTS user_bookmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'birth',
  entry_id TEXT NOT NULL,
  person_label TEXT NOT NULL DEFAULT '',
  meta_text TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  tree_status TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, entry_type, entry_id)
);
CREATE INDEX IF NOT EXISTS idx_user_bookmarks_uid ON user_bookmarks(user_id, created_at);

CREATE TABLE IF NOT EXISTS user_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'birth',
  entry_id TEXT NOT NULL,
  person_label TEXT NOT NULL DEFAULT '',
  field_key TEXT NOT NULL DEFAULT 'general',
  note_text TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_user_notes_uid_card ON user_notes(user_id, entry_type, entry_id);

-- ==================== БІБЛІОТЕКА ДЖЕРЕЛ, СТАТЕЙ ТА НОВИН (ПОСТІЙНА ТАБЛИЦЯ) ====================
CREATE TABLE IF NOT EXISTS library_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL DEFAULT 'links',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  years TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'drive',
  is_featured INTEGER NOT NULL DEFAULT 1,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lib_cat ON library_items(category, is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lib_feat ON library_items(is_featured, created_at DESC);

-- ==================== АНАЛІТИКА ВІДВІДУВАНЬ ТА НАЛАШТУВАННЯ (ПОСТІЙНІ ТАБЛИЦІ) ====================
CREATE TABLE IF NOT EXISTS portal_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS analytics_sessions (
  session_id TEXT PRIMARY KEY,
  first_seen TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  device TEXT NOT NULL DEFAULT 'desktop',
  referrer TEXT NOT NULL DEFAULT 'Прямі переходи',
  views INTEGER NOT NULL DEFAULT 1,
  user_id INTEGER NOT NULL DEFAULT 0,
  user_name TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL DEFAULT '',
  user_picture TEXT NOT NULL DEFAULT '',
  last_page TEXT NOT NULL DEFAULT '',
  last_label TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_asess_last ON analytics_sessions(last_seen);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  day TEXT NOT NULL DEFAULT (date('now')),
  session_id TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL DEFAULT 'pageview',
  page TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  target_label TEXT NOT NULL DEFAULT '',
  query_text TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT 'Прямі переходи',
  device TEXT NOT NULL DEFAULT 'desktop'
);
CREATE INDEX IF NOT EXISTS idx_aev_day_type ON analytics_events(day, event_type);
CREATE INDEX IF NOT EXISTS idx_aev_type_created ON analytics_events(event_type, created_at);

-- 11. ШІ-ПОМІЧНИК (КЕШ ВІДПОВІДЕЙ ТА ДЕННІ ЛІМІТИ — НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS ai_cache (
  cache_key TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_cache_kind ON ai_cache(kind, created_at);

CREATE TABLE IF NOT EXISTS ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL DEFAULT (date('now')),
  user_id INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_day_user ON ai_usage(day, user_id);

-- 12. ТЕМИ РОДІВ У FACEBOOK-ГРУПІ (НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS fb_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  surnames TEXT NOT NULL DEFAULT '',
  village TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fb_topics_created ON fb_topics(created_at);

-- 15. ПІДТВЕРДЖЕНІ АБО ВІДХИЛЕНІ ЗВ'ЯЗКИ БУДИНКІВ (до ~1850 <-> після ~1850)
CREATE TABLE IF NOT EXISTS house_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  old_village TEXT NOT NULL,
  old_house TEXT NOT NULL,
  new_village TEXT NOT NULL,
  new_house TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_house_links_pair ON house_links(old_village, old_house, new_village, new_house);
CREATE INDEX IF NOT EXISTS idx_house_links_old ON house_links(old_village, old_house);
CREATE INDEX IF NOT EXISTS idx_house_links_new ON house_links(new_village, new_house);

-- 16. ПРИМІТКИ ПРО ЗБЕРЕЖЕНІСТЬ МЕТРИК (Село × Десятиліття × Тип)
CREATE TABLE IF NOT EXISTS coverage_notes (
  village TEXT NOT NULL,
  decade INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'all',
  status TEXT NOT NULL DEFAULT 'auto',
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (village, decade, kind)
);

-- 17. ПОСТІЙНИЙ КЕШ ПЕРЕКЛАДІВ ПРИМІТОК (births, marriages, deaths, graves — НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS notes_translations (
  text_hash TEXT PRIMARY KEY,
  src_text TEXT NOT NULL DEFAULT '',
  text_en TEXT NOT NULL DEFAULT '',
  text_pl TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 13. ПІДТВЕРДЖЕНІ РОДИННІ ЗВ'ЯЗКИ (ГРАФ ДЕРЕВА СЕЛА — НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS person_relations (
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
);
CREATE INDEX IF NOT EXISTS idx_person_rel_from ON person_relations(from_entry_type, from_entry_id, status);
CREATE INDEX IF NOT EXISTS idx_person_rel_to ON person_relations(to_entry_type, to_entry_id, status);
CREATE INDEX IF NOT EXISTS idx_person_rel_status ON person_relations(status, id DESC);

-- DALO CIVIL REGISTRY: MARRIAGE ACTS (Варіант А: ДАЛО Р-3321-21-3)
CREATE TABLE IF NOT EXISTS civil_marriages (
  id TEXT PRIMARY KEY,
  archive_ref TEXT NOT NULL DEFAULT 'ДАЛО Р-3321-21-3',
  ark INTEGER NOT NULL DEFAULT 0,
  pdf_pages TEXT NOT NULL DEFAULT '',
  act_no TEXT NOT NULL DEFAULT '',
  marriage_date TEXT NOT NULL DEFAULT '',
  year INTEGER,
  village TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT 'Магерівський',
  oblast TEXT NOT NULL DEFAULT 'Львівська',
  groom_surname_before TEXT NOT NULL DEFAULT '',
  groom_surname_after TEXT NOT NULL DEFAULT '',
  groom_name TEXT NOT NULL DEFAULT '',
  groom_father TEXT NOT NULL DEFAULT '',
  groom_nationality TEXT NOT NULL DEFAULT '',
  groom_age INTEGER,
  groom_birth_date TEXT NOT NULL DEFAULT '',
  groom_marital_status TEXT NOT NULL DEFAULT '',
  groom_children_count TEXT NOT NULL DEFAULT '',
  groom_marriage_order TEXT NOT NULL DEFAULT '',
  groom_means TEXT NOT NULL DEFAULT '',
  groom_occupation TEXT NOT NULL DEFAULT '',
  groom_workplace TEXT NOT NULL DEFAULT '',
  groom_address TEXT NOT NULL DEFAULT '',
  bride_surname_before TEXT NOT NULL DEFAULT '',
  bride_surname_after TEXT NOT NULL DEFAULT '',
  bride_name TEXT NOT NULL DEFAULT '',
  bride_father TEXT NOT NULL DEFAULT '',
  bride_nationality TEXT NOT NULL DEFAULT '',
  bride_age INTEGER,
  bride_birth_date TEXT NOT NULL DEFAULT '',
  bride_marital_status TEXT NOT NULL DEFAULT '',
  bride_children_count TEXT NOT NULL DEFAULT '',
  bride_marriage_order TEXT NOT NULL DEFAULT '',
  bride_means TEXT NOT NULL DEFAULT '',
  bride_occupation TEXT NOT NULL DEFAULT '',
  bride_workplace TEXT NOT NULL DEFAULT '',
  bride_address TEXT NOT NULL DEFAULT '',
  presented_docs TEXT NOT NULL DEFAULT '',
  special_notes TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  groom_birth_id TEXT NOT NULL DEFAULT '',
  bride_birth_id TEXT NOT NULL DEFAULT '',
  groom_death_id TEXT NOT NULL DEFAULT '',
  bride_death_id TEXT NOT NULL DEFAULT '',
  groom_grave_id TEXT NOT NULL DEFAULT '',
  bride_grave_id TEXT NOT NULL DEFAULT '',
  groom_person_id INTEGER,
  bride_person_id INTEGER,
  scan_url TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE VIRTUAL TABLE IF NOT EXISTS civil_marriages_fts USING fts5(
  id UNINDEXED,
  search_text,
  tokenize='unicode61'
);
CREATE INDEX IF NOT EXISTS idx_cm_year ON civil_marriages(year);
CREATE INDEX IF NOT EXISTS idx_cm_village ON civil_marriages(village);
CREATE INDEX IF NOT EXISTS idx_cm_groom_person ON civil_marriages(groom_person_id);
CREATE INDEX IF NOT EXISTS idx_cm_bride_person ON civil_marriages(bride_person_id);

-- DALO CIVIL REGISTRY: DEATH ACTS (Варіант А: ДАЛО Р-3321-21-26, 1941)
CREATE TABLE IF NOT EXISTS civil_deaths (
  id TEXT PRIMARY KEY,
  archive_ref TEXT NOT NULL DEFAULT 'ДАЛО Р-3321-21-26',
  ark TEXT NOT NULL DEFAULT '',
  pdf_pages TEXT NOT NULL DEFAULT '',
  act_no TEXT NOT NULL DEFAULT '',
  reg_date TEXT NOT NULL DEFAULT '',
  death_date TEXT NOT NULL DEFAULT '',
  year INTEGER,
  village TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT 'Магерівський',
  oblast TEXT NOT NULL DEFAULT 'Львівська',
  surname TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  sex TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT '',
  age_text TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  birth_year INTEGER,
  means_of_support TEXT NOT NULL DEFAULT '',
  occupation TEXT NOT NULL DEFAULT '',
  workplace TEXT NOT NULL DEFAULT '',
  residence TEXT NOT NULL DEFAULT '',
  years_in_loc TEXT NOT NULL DEFAULT '',
  cause_of_death TEXT NOT NULL DEFAULT '',
  med_docs TEXT NOT NULL DEFAULT '',
  special_marks TEXT NOT NULL DEFAULT '',
  declarant TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  birth_id TEXT NOT NULL DEFAULT '',
  marriage_id TEXT NOT NULL DEFAULT '',
  grave_id TEXT NOT NULL DEFAULT '',
  person_id INTEGER,
  scan_url TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE VIRTUAL TABLE IF NOT EXISTS civil_deaths_fts USING fts5(
  id UNINDEXED,
  search_text,
  tokenize='unicode61'
);
CREATE INDEX IF NOT EXISTS idx_cd_year ON civil_deaths(year);
CREATE INDEX IF NOT EXISTS idx_cd_village ON civil_deaths(village);
CREATE INDEX IF NOT EXISTS idx_cd_surname ON civil_deaths(surname);
CREATE INDEX IF NOT EXISTS idx_cd_person ON civil_deaths(person_id);

-- 18. ДОЗВОЛИ НА ОДРУЖЕННЯ (ЛМУМ, шифр Рл 709, 1806–1844 — НЕ ВИДАЛЯЄТЬСЯ ПРИ СИНХРОНІЗАЦІЇ!)
CREATE TABLE IF NOT EXISTS marriage_permits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT UNIQUE NOT NULL,
  verso_file TEXT NOT NULL DEFAULT '',
  doc_type TEXT NOT NULL DEFAULT 'marriage_permit',
  doc_date TEXT NOT NULL DEFAULT '',
  year INTEGER,
  language TEXT NOT NULL DEFAULT '',
  groom_name TEXT NOT NULL DEFAULT '',
  groom_surname TEXT NOT NULL DEFAULT '',
  groom_father TEXT NOT NULL DEFAULT '',
  groom_status TEXT NOT NULL DEFAULT '',
  groom_village TEXT NOT NULL DEFAULT '',
  groom_house TEXT NOT NULL DEFAULT '',
  bride_name TEXT NOT NULL DEFAULT '',
  bride_surname TEXT NOT NULL DEFAULT '',
  bride_father TEXT NOT NULL DEFAULT '',
  bride_status TEXT NOT NULL DEFAULT '',
  bride_village TEXT NOT NULL DEFAULT '',
  bride_house TEXT NOT NULL DEFAULT '',
  extra_persons TEXT NOT NULL DEFAULT '',
  issuer TEXT NOT NULL DEFAULT '',
  d1_marriage_id TEXT NOT NULL DEFAULT '',
  d1_match_note TEXT NOT NULL DEFAULT '',
  confidence TEXT NOT NULL DEFAULT '',
  original_text TEXT NOT NULL DEFAULT '',
  translation_uk TEXT NOT NULL DEFAULT '',
  scan_url TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  diff_json TEXT NOT NULL DEFAULT '[]',
  groom_person_id INTEGER,
  bride_person_id INTEGER
);
CREATE VIRTUAL TABLE IF NOT EXISTS marriage_permits_fts USING fts5(
  file_name UNINDEXED,
  search_text,
  tokenize = 'unicode61 remove_diacritics 0'
);
CREATE INDEX IF NOT EXISTS idx_mp_marriage_id ON marriage_permits(d1_marriage_id);
CREATE INDEX IF NOT EXISTS idx_mp_year ON marriage_permits(year);
