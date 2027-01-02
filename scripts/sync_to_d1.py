#!/usr/bin/env python3
"""
Скрипт автосинхронізації 4 Google Таблиць -> Cloudflare D1 (SQLite + FTS5).
Використання:
  python3 scripts/sync_to_d1.py --local-test     # перевірка на локальних файлах + SQLite тест
  python3 scripts/sync_to_d1.py --execute-d1     # завантаження з Google Sheets та заливка в Cloudflare D1
"""
import json
import os
import re
import sqlite3
import subprocess
import time
import sys
import urllib.request
from collections import Counter
from datetime import date
import openpyxl

SHEETS = {
    "births": {
        "id": "1iw_67ssGLU-JHh8_QafdqEPZaEP0Bw4-jfADNiSLsSI",
        "tab": "Записи про народження",
        "local": "/tmp/births.xlsx",
    },
    "marriages": {
        "id": "1sXAojUlwt0zcpybVzwx6M4LJXjrqzQtF6krY0VJzxoE",
        "tab": "Записи_про_шлюб",
        "local": "/tmp/marriages.xlsx",
    },
    "deaths": {
        "id": "1LJQnPZpPMYvhkuknNv17BEA5NSV40uU9vXGPGaIqUgM",
        "tab": "Записи_про_смерть",
        "local": "/tmp/deaths.xlsx",
    },
    "graves": {
        "id": "1b0JiouuUBrI60TLpIHay_uv3DGeZRep-mCfTNe15MMw",
        "tab": "Аркуш1",
        "local": "/tmp/graves.xlsx",
    },
}

EXTRA_SHEETS = {
    "permits": {
        "id": "1wDMcwUPF1VDVcCY_SBIvMxfzlYDTfOmk7a_shjO6QS0",
        "tab": "Індекс дозволів",
        "local": "/tmp/marriage_permits.xlsx",
        "label": "Дозволи на одруження 1806–1843",
    },
    "dalo": {
        "id": "1XCU8_KnGr7qC8S_ewes_MNEqkkBz_WxiOUs9O79YsSI",
        "tab": "Акти про шлюб (Р-3321-21-3)",
        "local": "/tmp/dalo_civil_marriages.xlsx",
        "label": "ДАЛО — Акти про шлюб",
    },
    "dalo_deaths": {
        "id": "1F1ySld_VD1WzhYg3PCLTBe1v6NVCkcuAww9DCqu08no",
        "tab": "Акти про смерть (Р-3321-21-26)",
        "local": "/tmp/dalo_civil_deaths.xlsx",
        "label": "ДАЛО — Акти про смерть",
    },
}

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SQL_OUT_DIR = "/tmp/d1_sql_batches"
DB_NAME = os.environ.get("D1_DATABASE_NAME", "kamianka-db")


def download_sheet(sheet_id: str, dest: str):
    url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=xlsx"
    req = urllib.request.Request(url, headers={"User-Agent": "KamiankaD1Sync/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    if data[:2] != b"PK":
        raise RuntimeError(
            f"Не вдалося завантажити таблицю {sheet_id}. Перевірте доступ: 'Усі, хто має посилання -> Може переглядати'."
        )
    with open(dest, "wb") as f:
        f.write(data)
    print(f"Downloaded {dest} ({len(data)/1024/1024:.2f} MB)")


def clean(v) -> str:
    if v is None:
        return ""
    s = str(v).strip()
    if s.endswith(".0") and s[:-2].lstrip("-").isdigit():
        s = s[:-2]
    if s.endswith(" 00:00:00"):
        parts = s[:10].split("-")
        if len(parts) == 3:
            return f"{parts[2]}.{parts[1]}.{parts[0]}"
    return s


def extract_year(s):
    if not s:
        return None
    m = re.search(r"(1[789]\d{2}|20[012]\d)", str(s))
    return int(m.group(1)) if m else None

_EXCEL_EPOCH = date(1899, 12, 30)
_SERIAL_MIN = date(1904, 12, 4)   # 1800
_SERIAL_MAX = date(1905, 7, 18)   # 2026


def _parse_excel_serial_year(val: str):
    if not val:
        return None
    m = re.match(r"^\s*(\d{1,2})\.(\d{1,2})\.(190[45])\s*$", str(val))
    if not m:
        return None
    dd, mm, yy = int(m.group(1)), int(m.group(2)), int(m.group(3))
    try:
        d = date(yy, mm, dd)
    except ValueError:
        return None
    if _SERIAL_MIN <= d <= _SERIAL_MAX:
        return (d - _EXCEL_EPOCH).days
    return None


def fix_excel_serial_grave_dates(bd: str, dd: str, cem: str = "", linked_birth_yr: int = 0):
    """Безпечно декодує серійні дати Excel/Google Sheets (04.12.1904..18.07.1905 -> 4-значний рік),
    не чіпаючи справжні народження 1904-1905 рр."""
    b_ser = _parse_excel_serial_year(bd)
    d_ser = _parse_excel_serial_year(dd)
    if not b_ser and not d_ser:
        return bd, dd
    by_raw = extract_year(bd) or 0
    dy_raw = extract_year(dd) or 0
    fix_b, fix_d = None, None
    if b_ser and d_ser and 0 <= (d_ser - b_ser) <= 115:
        fix_b, fix_d = str(b_ser), str(d_ser)
    else:
        if d_ser and (
            not (bd or "").strip()
            or by_raw > 1905
            or (cem == "Старе Село" and d_ser >= 1910 and 0 <= (d_ser - by_raw) <= 115)
        ):
            fix_d = str(d_ser)
        if b_ser and (
            (linked_birth_yr and abs(linked_birth_yr - b_ser) <= 2 and abs(linked_birth_yr - 1905) >= 3)
            or (not dy_raw and cem == "Старе Село")
            or (dy_raw > 0 and (dy_raw - 1905) > 105 and 0 <= (dy_raw - b_ser) <= 105)
        ):
            fix_b = str(b_ser)
    return (fix_b or bd), (fix_d or dd)


def sql_val(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, int):
        return str(v)
    s = str(v).replace("'", "''").replace("\x00", "")
    return "'" + s + "'"


def read_sheet(path: str, tab_name: str):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb[tab_name] if tab_name in wb.sheetnames else wb[wb.sheetnames[0]]
    rows = ws.iter_rows(values_only=True)
    header = [clean(h) for h in next(rows)]
    idx = {h: i for i, h in enumerate(header) if h}
    return wb, rows, idx


def pack_extra(d: dict) -> str:
    cleaned = {k: v for k, v in d.items() if v}
    return json.dumps(cleaned, ensure_ascii=False, separators=(",", ":")) if cleaned else ""


def get_col(row, idx, *names) -> str:
    for name in names:
        i = idx.get(name)
        if i is not None and i < len(row):
            val = clean(row[i])
            if val:
                return val
    return ""


def write_batches(prefix: str, insert_head: str, value_tuples: list, chunk_size: int = 400, max_stmt_bytes: int = 60000, max_rows_per_stmt: int = 25):
    """Розбиває INSERT-и так, щоб жоден SQL-запит не перевищував 60 КБ (ліміт Cloudflare D1 — 100 КБ)."""
    files = []
    head_bytes = len((insert_head + "\nVALUES\n").encode("utf-8"))
    for i in range(0, len(value_tuples), chunk_size):
        chunk = value_tuples[i:i + chunk_size]
        fpath = os.path.join(SQL_OUT_DIR, f"{prefix}_{i // chunk_size:04d}.sql")
        with open(fpath, "w", encoding="utf-8") as f:
            sub = []
            cur_bytes = head_bytes
            for tup in chunk:
                t_bytes = len(tup.encode("utf-8")) + 2
                if sub and (len(sub) >= max_rows_per_stmt or cur_bytes + t_bytes > max_stmt_bytes):
                    f.write(insert_head + "\nVALUES\n")
                    f.write(",\n".join(sub) + ";\n")
                    sub = []
                    cur_bytes = head_bytes
                sub.append(tup)
                cur_bytes += t_bytes
            if sub:
                f.write(insert_head + "\nVALUES\n")
                f.write(",\n".join(sub) + ";\n")
        files.append(fpath)
    return files


def run_d1_file(sql_file: str, retries: int = 3):
    cmd = ["npx", "wrangler", "d1", "execute", DB_NAME, "--remote", "--yes", "--file", sql_file]
    last_err = ""
    for attempt in range(1, retries + 1):
        res = subprocess.run(cmd, cwd=ROOT_DIR, capture_output=True, text=True)
        if res.returncode == 0:
            return
        last_err = f"Wrangler D1 error on {sql_file} (attempt {attempt}/{retries}):\n{res.stderr}\n{res.stdout}"
        print(last_err, flush=True)
        if attempt < retries:
            time.sleep(3 * attempt)
    raise RuntimeError(last_err)



def download_sheet_optional(cfg: dict, strict: bool = False) -> bool:
    try:
        download_sheet(cfg["id"], cfg["local"])
        return True
    except Exception as exc:
        msg = (
            f"⚠️ Не вдалося завантажити '{cfg['label']}' ({cfg['id']}): {exc}\n"
            f"   Перевірте доступ у Google Таблиці: 'Усі, хто має посилання -> Може переглядати'."
        )
        if strict:
            raise RuntimeError(msg) from exc
        print(msg, flush=True)
        return False


def to_int_or_none(val: str):
    s = clean(val)
    if not s:
        return None
    m = re.match(r"^-?\d+$", s)
    return int(s) if m else None


def write_ensure_extra_schema_sql() -> str:
    fpath = os.path.join(SQL_OUT_DIR, "00_ensure_extra_schema.sql")
    sql = """CREATE TABLE IF NOT EXISTS marriage_permits (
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
"""
    with open(fpath, "w", encoding="utf-8") as f:
        f.write(sql)
    return fpath


def write_stmt_batches(prefix: str, statements: list, max_file_bytes: int = 55000, max_stmts_per_file: int = 40) -> list:
    files = []
    cur = []
    cur_bytes = 0
    idx = 0
    for stmt in statements:
        s_bytes = len(stmt.encode("utf-8")) + 2
        if cur and (len(cur) >= max_stmts_per_file or cur_bytes + s_bytes > max_file_bytes):
            fpath = os.path.join(SQL_OUT_DIR, f"{prefix}_{idx:04d}.sql")
            with open(fpath, "w", encoding="utf-8") as f:
                f.write("\n".join(cur) + "\n")
            files.append(fpath)
            idx += 1
            cur = []
            cur_bytes = 0
        cur.append(stmt)
        cur_bytes += s_bytes
    if cur:
        fpath = os.path.join(SQL_OUT_DIR, f"{prefix}_{idx:04d}.sql")
        with open(fpath, "w", encoding="utf-8") as f:
            f.write("\n".join(cur) + "\n")
        files.append(fpath)
    return files


def build_permits_batches(xlsx_path: str, tab_name: str) -> tuple:
    """Non-destructive UPSERT для marriage_permits (зберігає tags_json, diff_json, groom_person_id, bride_person_id) + перебудова FTS5."""
    wb, rows, idx = read_sheet(xlsx_path, tab_name)
    stmts = []
    count = 0
    cols = [
        "file_name", "verso_file", "doc_type", "doc_date", "year", "language",
        "groom_name", "groom_surname", "groom_father", "groom_status", "groom_village", "groom_house",
        "bride_name", "bride_surname", "bride_father", "bride_status", "bride_village", "bride_house",
        "extra_persons", "issuer", "d1_marriage_id", "d1_match_note", "confidence",
        "original_text", "translation_uk", "scan_url",
    ]
    for row in rows:
        fn = get_col(row, idx, "file_name")
        if not fn:
            continue
        vals = {
            "file_name": fn,
            "verso_file": get_col(row, idx, "verso_file"),
            "doc_type": get_col(row, idx, "doc_type") or "marriage_permit",
            "doc_date": get_col(row, idx, "doc_date"),
            "year": to_int_or_none(get_col(row, idx, "year")) or extract_year(get_col(row, idx, "doc_date")),
            "language": get_col(row, idx, "language"),
            "groom_name": get_col(row, idx, "groom_name"),
            "groom_surname": get_col(row, idx, "groom_surname"),
            "groom_father": get_col(row, idx, "groom_father"),
            "groom_status": get_col(row, idx, "groom_status"),
            "groom_village": get_col(row, idx, "groom_village"),
            "groom_house": get_col(row, idx, "groom_house"),
            "bride_name": get_col(row, idx, "bride_name"),
            "bride_surname": get_col(row, idx, "bride_surname"),
            "bride_father": get_col(row, idx, "bride_father"),
            "bride_status": get_col(row, idx, "bride_status"),
            "bride_village": get_col(row, idx, "bride_village"),
            "bride_house": get_col(row, idx, "bride_house"),
            "extra_persons": get_col(row, idx, "extra_persons"),
            "issuer": get_col(row, idx, "issuer"),
            "d1_marriage_id": get_col(row, idx, "d1_marriage_id"),
            "d1_match_note": get_col(row, idx, "d1_match_note"),
            "confidence": get_col(row, idx, "confidence"),
            "original_text": get_col(row, idx, "original_text"),
            "translation_uk": get_col(row, idx, "translation_uk"),
            "scan_url": get_col(row, idx, "scan_url"),
        }
        set_clause = ", ".join(f"{c} = {sql_val(vals[c])}" for c in cols[1:])
        upd = f"UPDATE marriage_permits SET {set_clause} WHERE UPPER(file_name) = UPPER({sql_val(fn)});"
        ins_cols = ", ".join(cols)
        ins_vals = ", ".join(sql_val(vals[c]) for c in cols)
        ins = (
            f"INSERT INTO marriage_permits ({ins_cols}) "
            f"SELECT {ins_vals} WHERE NOT EXISTS (SELECT 1 FROM marriage_permits WHERE UPPER(file_name) = UPPER({sql_val(fn)}));"
        )
        stmts.append(upd)
        stmts.append(ins)
        count += 1
    wb.close()

    files = write_stmt_batches("05_permits", stmts)
    fts_path = os.path.join(SQL_OUT_DIR, "05_permits_fts.sql")
    with open(fts_path, "w", encoding="utf-8") as f:
        f.write("DELETE FROM marriage_permits_fts;\n")
        f.write(
            "INSERT INTO marriage_permits_fts (file_name, search_text) "
            "SELECT file_name, LOWER(TRIM("
            "COALESCE(file_name,'') || ' ' || COALESCE(doc_date,'') || ' ' || "
            "COALESCE(groom_name,'') || ' ' || COALESCE(groom_surname,'') || ' ' || COALESCE(groom_father,'') || ' ' || "
            "COALESCE(groom_status,'') || ' ' || COALESCE(groom_village,'') || ' ' || COALESCE(groom_house,'') || ' ' || "
            "COALESCE(bride_name,'') || ' ' || COALESCE(bride_surname,'') || ' ' || COALESCE(bride_father,'') || ' ' || "
            "COALESCE(bride_status,'') || ' ' || COALESCE(bride_village,'') || ' ' || COALESCE(bride_house,'') || ' ' || "
            "COALESCE(extra_persons,'') || ' ' || COALESCE(issuer,'') || ' ' || COALESCE(d1_match_note,'') || ' ' || "
            "COALESCE(original_text,'') || ' ' || COALESCE(translation_uk,'')"
            ")) FROM marriage_permits;\n"
        )
    files.append(fts_path)
    return files, count


def build_dalo_marriages_batches(xlsx_path: str) -> tuple:
    """UPSERT для civil_marriages (усі аркуші книги ДАЛО з колонкою ID) + перебудова FTS5."""
    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    stmts = []
    count = 0
    cols = [
        "id", "archive_ref", "ark", "act_no", "marriage_date", "year", "village", "district", "oblast",
        "groom_surname_before", "groom_surname_after", "groom_name", "groom_father", "groom_nationality",
        "groom_age", "groom_birth_date", "groom_marital_status", "groom_children_count", "groom_marriage_order",
        "groom_means", "groom_occupation", "groom_workplace", "groom_address",
        "bride_surname_before", "bride_surname_after", "bride_name", "bride_father", "bride_nationality",
        "bride_age", "bride_birth_date", "bride_marital_status", "bride_children_count", "bride_marriage_order",
        "bride_means", "bride_occupation", "bride_workplace", "bride_address",
        "presented_docs", "special_notes", "note",
        "groom_birth_id", "bride_birth_id", "groom_death_id", "bride_death_id",
        "groom_grave_id", "bride_grave_id", "groom_person_id", "bride_person_id",
        "scan_url", "search_text",
    ]
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows = ws.iter_rows(values_only=True)
        try:
            header = [clean(h) for h in next(rows)]
        except StopIteration:
            continue
        idx = {h: i for i, h in enumerate(header) if h}
        if "ID" not in idx:
            continue
        for row in rows:
            cid = get_col(row, idx, "ID")
            if not cid:
                continue
            archive_ref = get_col(row, idx, "Справа ДАЛО") or "ДАЛО Р-3321-21-3"
            ark = to_int_or_none(get_col(row, idx, "Аркуш")) or 0
            act_no = get_col(row, idx, "№ акту")
            m_date = get_col(row, idx, "Дата шлюбу")
            yr = to_int_or_none(get_col(row, idx, "Рік")) or extract_year(m_date)
            village = get_col(row, idx, "Село / Сільрада")
            district = get_col(row, idx, "Район") or "Магерівський"
            oblast = get_col(row, idx, "Область") or "Львівська"
            gs_bef = get_col(row, idx, "Прізвище нареченого (до шлюбу)")
            gs_aft = get_col(row, idx, "Прізвище нареченого (після шлюбу)")
            gn = get_col(row, idx, "Ім'я нареченого")
            gf = get_col(row, idx, "Батько нареченого")
            gnat = get_col(row, idx, "Національність нареченого")
            gage = to_int_or_none(get_col(row, idx, "Вік нареченого"))
            gbdt = get_col(row, idx, "Дата нар. нареченого")
            gms = get_col(row, idx, "Сімейний стан нареченого")
            gch = get_col(row, idx, "Дітей у нареченого")
            gmo = get_col(row, idx, "Шлюб за ліком (нар.)")
            gmn = get_col(row, idx, "Засоби існування (нар.)")
            gocc = get_col(row, idx, "Заняття (нар.)")
            gwp = get_col(row, idx, "Місце роботи (нар.)")
            gadr = get_col(row, idx, "Адреса нареченого")
            bs_bef = get_col(row, idx, "Прізвище нареченої (до шлюбу)")
            bs_aft = get_col(row, idx, "Прізвище нареченої (після шлюбу)")
            bn = get_col(row, idx, "Ім'я нареченої")
            bf = get_col(row, idx, "Батько нареченої")
            bnat = get_col(row, idx, "Національність нареченої")
            bage = to_int_or_none(get_col(row, idx, "Вік нареченої"))
            bbdt = get_col(row, idx, "Дата нар. нареченої")
            bms = get_col(row, idx, "Сімейний стан нареченої")
            bch = get_col(row, idx, "Дітей у нареченої")
            bmo = get_col(row, idx, "Шлюб за ліком (н-ї)")
            bmn = get_col(row, idx, "Засоби існування (н-ї)")
            bocc = get_col(row, idx, "Заняття (н-ї)")
            bwp = get_col(row, idx, "Місце роботи (н-ї)")
            badr = get_col(row, idx, "Адреса нареченої")
            pdocs = get_col(row, idx, "Пред'явлені документи")
            snotes = get_col(row, idx, "Особливі відмітки")
            note = get_col(row, idx, "Примітка")
            g_bid = get_col(row, idx, "ID нар. (наречений)")
            b_bid = get_col(row, idx, "ID нар. (наречена)")
            g_did = get_col(row, idx, "ID смерті (нар.)")
            b_did = get_col(row, idx, "ID смерті (н-ї)")
            g_gid = get_col(row, idx, "ID пам'ятника (нар.)")
            b_gid = get_col(row, idx, "ID пам'ятника (н-ї)")
            g_pid = to_int_or_none(get_col(row, idx, "ID особи (нар.)"))
            b_pid = to_int_or_none(get_col(row, idx, "ID особи (н-ї)"))
            scan_url = get_col(row, idx, "Посилання на скан")
            stxt = " ".join(
                x for x in [
                    cid, archive_ref, act_no, m_date, village,
                    gs_bef, gs_aft, gn, gf, gadr,
                    bs_bef, bs_aft, bn, bf, badr,
                    pdocs, snotes, note,
                ] if x
            ).lower()
            vals = [
                cid, archive_ref, ark, act_no, m_date, yr, village, district, oblast,
                gs_bef, gs_aft, gn, gf, gnat, gage, gbdt, gms, gch, gmo, gmn, gocc, gwp, gadr,
                bs_bef, bs_aft, bn, bf, bnat, bage, bbdt, bms, bch, bmo, bmn, bocc, bwp, badr,
                pdocs, snotes, note,
                g_bid, b_bid, g_did, b_did, g_gid, b_gid, g_pid, b_pid,
                scan_url, stxt,
            ]
            upd_parts = []
            for c in cols[1:]:
                if c in ("groom_person_id", "bride_person_id"):
                    upd_parts.append(f"{c} = COALESCE(excluded.{c}, civil_marriages.{c})")
                else:
                    upd_parts.append(f"{c} = excluded.{c}")
            upd_parts.append("updated_at = datetime('now')")
            stmt = (
                f"INSERT INTO civil_marriages ({', '.join(cols)}) "
                f"VALUES ({','.join(sql_val(v) for v in vals)}) "
                f"ON CONFLICT(id) DO UPDATE SET {', '.join(upd_parts)};"
            )
            stmts.append(stmt)
            count += 1
    wb.close()

    files = write_stmt_batches("06_dalo_marriages", stmts)
    fts_path = os.path.join(SQL_OUT_DIR, "06_dalo_marriages_fts.sql")
    with open(fts_path, "w", encoding="utf-8") as f:
        f.write("DELETE FROM civil_marriages_fts;\n")
        f.write("INSERT INTO civil_marriages_fts (id, search_text) SELECT id, search_text FROM civil_marriages;\n")
    files.append(fts_path)
    return files, count


def build_dalo_deaths_batches(xlsx_path: str):
    """UPSERT для civil_deaths (усі аркуші книги ДАЛО про смерть з колонкою ID) + перебудова FTS5."""
    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    stmts = []
    count = 0
    cols = [
        "id", "archive_ref", "ark", "pdf_pages", "act_no", "reg_date", "death_date", "year",
        "village", "district", "oblast",
        "surname", "first_name", "father_name", "sex", "nationality",
        "age_text", "birth_date", "birth_year",
        "means_of_support", "occupation", "workplace", "residence", "years_in_loc",
        "cause_of_death", "med_docs", "special_marks", "declarant", "note",
        "birth_id", "marriage_id", "grave_id", "person_id",
        "scan_url", "search_text",
    ]
    for sname in wb.sheetnames:
        ws = wb[sname]
        rows = ws.iter_rows(values_only=True)
        headers = next(rows, None)
        if not headers:
            continue
        hmap = {clean_str(h): i for i, h in enumerate(headers) if h is not None}
        if "ID" not in hmap or "Прізвище" not in hmap:
            continue

        def g(row, name):
            idx = hmap.get(name)
            return clean_str(row[idx]) if idx is not None and idx < len(row) else ""

        def g_int(row, name):
            v = g(row, name)
            m = re.search(r"\d+", v)
            return int(m.group(0)) if m else None

        for row in rows:
            cid = g(row, "ID")
            if not cid or not cid.upper().startswith("CD-"):
                continue
            arch = g(row, "Архівна справа") or "ДАЛО Р-3321-21-26"
            ark = g(row, "Арк.")
            pdf_p = g(row, "Стор. PDF")
            act_no = g(row, "№ акту")
            reg_dt = g(row, "Дата реєстрації")
            ddt = g(row, "Дата смерті")
            yr = parse_year(ddt) or parse_year(reg_dt) or 1941
            vil = g(row, "Сільрада / Село")
            dist = g(row, "Район") or "Магерівський"
            obl = g(row, "Область") or "Львівська"
            sur = g(row, "Прізвище")
            fn = g(row, "Ім'я")
            fat = g(row, "Батько (по батькові)") or g(row, "Батько")
            sex = g(row, "Стать")
            nat = g(row, "Національність")
            age_txt = g(row, "Вік")
            bdt = g(row, "Дата народження")
            byr = parse_year(bdt)
            means = g(row, "Засоби існування")
            occ = g(row, "Заняття")
            wp = g(row, "Місце роботи")
            res = g(row, "Місце проживання")
            yiloc = g(row, "Скільки жив тут")
            cause = g(row, "Причина смерті")
            med = g(row, "Мед. документи")
            marks = g(row, "Особливі відмітки")
            decl = g(row, "Заявник")
            note = g(row, "Примітка")
            bid = g(row, "ID народження")
            mid = g(row, "ID шлюбу")
            gid = g(row, "ID могили")
            pid = g_int(row, "person_id")
            scan_url = g(row, "Скан (URL)")
            stxt = " ".join(x for x in [
                cid, arch, act_no, ddt, reg_dt, vil, sur, fn, fat, sex, nat,
                age_txt, bdt, means, occ, wp, res, cause, med, marks, decl, note
            ] if x)
            vals = [
                cid, arch, ark, pdf_p, act_no, reg_dt, ddt, yr,
                vil, dist, obl,
                sur, fn, fat, sex, nat,
                age_txt, bdt, byr,
                means, occ, wp, res, yiloc,
                cause, med, marks, decl, note,
                bid, mid, gid, pid,
                scan_url, stxt,
            ]
            upd_parts = []
            for c in cols[1:]:
                if c == "person_id":
                    upd_parts.append(f"{c} = COALESCE(excluded.{c}, civil_deaths.{c})")
                else:
                    upd_parts.append(f"{c} = excluded.{c}")
            upd_parts.append("updated_at = datetime('now')")
            stmt = (
                f"INSERT INTO civil_deaths ({', '.join(cols)}) "
                f"VALUES ({','.join(sql_val(v) for v in vals)}) "
                f"ON CONFLICT(id) DO UPDATE SET {', '.join(upd_parts)};"
            )
            stmts.append(stmt)
            count += 1
    wb.close()

    files = write_stmt_batches("07_dalo_deaths", stmts)
    fts_path = os.path.join(SQL_OUT_DIR, "07_dalo_deaths_fts.sql")
    with open(fts_path, "w", encoding="utf-8") as f:
        f.write("DELETE FROM civil_deaths_fts;\n")
        f.write("INSERT INTO civil_deaths_fts (id, search_text) SELECT id, search_text FROM civil_deaths;\n")
    files.append(fts_path)
    return files, count

def main():
    local_test = "--local-test" in sys.argv
    execute_d1 = "--execute-d1" in sys.argv
    only_target = ""
    for arg in sys.argv[1:]:
        if arg.startswith("--only="):
            only_target = arg.split("=", 1)[1].strip().lower()
    os.makedirs(SQL_OUT_DIR, exist_ok=True)
    for old in os.listdir(SQL_OUT_DIR):
        os.remove(os.path.join(SQL_OUT_DIR, old))

    # Швидкий режим: синхронізація лише permits, dalo або dalo_deaths (без перестворення основних 4 таблиць!)
    if only_target in ("permits", "dalo", "dalo_deaths"):
        batch_files = [write_ensure_extra_schema_sql()]
        cfg = EXTRA_SHEETS[only_target]
        if not local_test:
            download_sheet_optional(cfg, strict=True)
        if only_target == "permits":
            p_files, p_cnt = build_permits_batches(cfg["local"], cfg["tab"])
            batch_files += p_files
            print(f"Prepared {p_cnt} marriage_permits rows in {len(p_files)} SQL files.")
        elif only_target == "dalo":
            d_files, d_cnt = build_dalo_marriages_batches(cfg["local"])
            batch_files += d_files
            print(f"Prepared {d_cnt} civil_marriages (DALO) rows in {len(d_files)} SQL files.")
        else:
            cd_files, cd_cnt = build_dalo_deaths_batches(cfg["local"])
            batch_files += cd_files
            print(f"Prepared {cd_cnt} civil_deaths (DALO) rows in {len(cd_files)} SQL files.")
        if execute_d1:
            for i, bf in enumerate(batch_files, start=1):
                print(f"[{i}/{len(batch_files)}] Uploading {os.path.basename(bf)}...")
                run_d1_file(bf)
            print(f"SYNCED {only_target.upper()} TO CLOUDFLARE D1!")
        return

    if not local_test:
        for cfg in SHEETS.values():
            download_sheet(cfg["id"], cfg["local"])

    paths = {
        "births": "downloads/births_main_after_182.xlsx" if local_test else SHEETS["births"]["local"],
        "marriages": "downloads/marriages_looker.xlsx" if local_test else SHEETS["marriages"]["local"],
        "deaths": "downloads/deaths_looker.xlsx" if local_test else SHEETS["deaths"]["local"],
        "graves": "downloads/graves_looker.xlsx" if local_test else SHEETS["graves"]["local"],
    }

    all_books = set()
    b_villages, b_surnames, b_years = Counter(), Counter(), Counter()
    m_villages, m_years = set(), Counter()
    d_villages, d_years = set(), Counter()
    g_cemeteries = Counter()
    vocab_surnames = Counter()
    vocab_names = Counter()
    cross_count = 0

    def add_vocab_sur(*vals):
        for v in vals:
            if v and len(v) > 1 and not v.isdigit():
                vocab_surnames[v] += 1

    def add_vocab_name(*vals):
        for v in vals:
            if v and len(v) > 1 and not v.isdigit():
                vocab_names[v] += 1

    # 1. BIRTHS
    wb, rows, idx = read_sheet(paths["births"], SHEETS["births"]["tab"])
    b_tuples = []
    b_year_by_id = {}
    for row in rows:
        cid = get_col(row, idx, "Код")
        if not cid and all(x is None for x in row):
            continue
        name = get_col(row, idx, "Ім'я народженого")
        sur = get_col(row, idx, "Фамілія народженого")
        dt = get_col(row, idx, "Дата народження")
        yr = extract_year(dt)
        vill = get_col(row, idx, "Населений пункт")
        house = get_col(row, idx, "Номер будинку")
        fn = get_col(row, idx, "Ім'я батька")
        mn = get_col(row, idx, "Ім'я матері")
        ms = get_col(row, idx, "Мати (дівоча фамілія)")
        ff = get_col(row, idx, "Батько батька (ім'я)")
        fm = get_col(row, idx, "Мати батька (ім'я)")
        fms = get_col(row, idx, "Мати батька (дівоча фамілія)")
        mf = get_col(row, idx, "Батько матері (ім'я)")
        mm = get_col(row, idx, "Мати матері (ім'я)")
        mms = get_col(row, idx, "Мати матері (дівоча фамілія)")
        bk = get_col(row, idx, "Метрична книга")
        pg = get_col(row, idx, "Номер сторінки")
        st = get_col(row, idx, "Вид діяльності")
        nt = get_col(row, idx, "Примітка")
        u = get_col(row, idx, "Послання на зображення")
        gu = get_col(row, idx, "Лінк на фото пам'ятника")
        m_ids = get_col(row, idx, "Код шлюбу")
        d_ids = get_col(row, idx, "Код смерті")
        g_ids = get_col(row, idx, "Код фото пам'ятника")

        if vill: b_villages[vill] += 1
        if sur: b_surnames[sur] += 1
        if yr:
            b_years[yr] += 1
            if cid: b_year_by_id[cid] = yr
        if bk: all_books.add(bk)
        if m_ids: cross_count += 1
        if d_ids: cross_count += 1
        if g_ids: cross_count += 1
        add_vocab_sur(sur, ms, fms, mms)
        add_vocab_name(name, fn, mn, ff, fm, mf, mm)

        gf = (get_col(row, idx, "Ім'я хрещеного") + " " + get_col(row, idx, "Фамілія хрещеного")).strip()
        gm = (get_col(row, idx, "Ім'я хрещеної") + " " + get_col(row, idx, "Фамілія хрещеної")).strip()
        fc_raw = get_col(row, idx, "Перша дитина").lower()
        b_extra = pack_extra({
            "baptism_date": get_col(row, idx, "Дата хрещення"),
            "house_extra": get_col(row, idx, "Дод номер будинку"),
            "name_extra": get_col(row, idx, "Дод ім'я"),
            "surname_alt": get_col(row, idx, "Інша фамілія"),
            "father_name_extra": get_col(row, idx, "Дод ім'я батька"),
            "ff_name_extra": get_col(row, idx, "Батько батька (дод ім'я)"),
            "fm_name_extra": get_col(row, idx, "Мати батька (дод ім'я)"),
            "fm_surname_alt": get_col(row, idx, "Мати батька (ін фамілія)"),
            "father_origin": get_col(row, idx, "Звідки батько"),
            "mother_name_extra": get_col(row, idx, "Дод ім'я матері"),
            "mother_surname_alt": get_col(row, idx, "Мати (ін фамілія)"),
            "mother_prev_marriage": get_col(row, idx, "Мати (фамілія за ін шлюбом)"),
            "mf_name_extra": get_col(row, idx, "Батько матері (дод ім'я)"),
            "mm_name_extra": get_col(row, idx, "Мати матері (дод ім'я)"),
            "mm_surname_alt": get_col(row, idx, "Мати матері (ін фамілія)"),
            "mother_origin": get_col(row, idx, "Звідки мати"),
            "godfather": gf,
            "godmother": gm,
            "first_child": "Так" if fc_raw in ("true", "1", "так") else "",
            "alt_scan_url": get_col(row, idx, "Альтернативне посилання (FamilySearch)"),
        })
        stxt = " ".join(x for x in [cid, sur, name, vill, house, fn, mn, ms, ff, fm, fms, mf, mm, mms, gf, gm, bk, dt, nt] if x).lower()
        vals = [cid, name, sur, dt, yr, vill, house, fn, mn, ms, ff, fm, fms, mf, mm, mms, bk, pg, st, nt, u, gu, m_ids, d_ids, g_ids, b_extra, stxt]
        b_tuples.append("(" + ",".join(sql_val(v) for v in vals) + ")")
    wb.close()

    # 2. MARRIAGES
    wb, rows, idx = read_sheet(paths["marriages"], SHEETS["marriages"]["tab"])
    m_tuples = []
    for row in rows:
        cid = get_col(row, idx, "Код")
        if not cid and all(x is None for x in row):
            continue
        dt = get_col(row, idx, "Дата одруження")
        yr = extract_year(dt)
        gn = get_col(row, idx, "Ім'я чоловіка")
        gs = get_col(row, idx, "Фамілія чоловіка")
        ga = get_col(row, idx, "Вік чоловіка")
        gv = get_col(row, idx, "Населений пункт (ч)")
        gh = get_col(row, idx, "Номер будинку (ч)")
        bn = get_col(row, idx, "Ім'я дружини")
        bs = get_col(row, idx, "Дружина (дівоча фамілія)")
        ba = get_col(row, idx, "Вік дружини")
        bv = get_col(row, idx, "Населений пункт (ж)")
        bh = get_col(row, idx, "Номер будинку (ж)")
        g_fn = get_col(row, idx, "Ім'я батька (ч)")
        g_mn = get_col(row, idx, "Ім'я матері (ч)")
        g_mm = get_col(row, idx, "Мати ч (дівоча фамілія)")
        b_fn = get_col(row, idx, "Батько др (ім'я)")
        b_mn = get_col(row, idx, "Мати др (ім'я)")
        b_mm = get_col(row, idx, "Мати др (дівоча фамілія)")
        w1 = (get_col(row, idx, "Ім'я свідка 1") + " " + get_col(row, idx, "Фамілія свідка 1")).strip()
        w2 = (get_col(row, idx, "Ім'я свідка 2") + " " + get_col(row, idx, "Фамілія свідка 2")).strip()
        w = ", ".join(x for x in [w1, w2] if x)
        bk = get_col(row, idx, "Метрична книга")
        pg = get_col(row, idx, "Номер сторінки")
        nt = get_col(row, idx, "Примітка")
        u = get_col(row, idx, "Послання на зображення")
        gb = get_col(row, idx, "Код із таблиці народжень (ч)")
        bb = get_col(row, idx, "Код із таблиці народжень (др)")
        gd = get_col(row, idx, "Код смерті (ч)")
        bd = get_col(row, idx, "Код смерті (др)")
        gg = get_col(row, idx, "Код фото пам'ятника (ч)")
        bg = get_col(row, idx, "Код фото пам'ятника (др)")

        if gv: m_villages.add(gv)
        if bv: m_villages.add(bv)
        if yr: m_years[yr] += 1
        if bk: all_books.add(bk)
        add_vocab_sur(gs, bs, g_mm, b_mm)
        add_vocab_name(gn, bn, g_fn, g_mn, b_fn, b_mn)

        m_extra = pack_extra({
            "groom_name_extra": get_col(row, idx, "Дод ім'я"),
            "groom_surname_alt": get_col(row, idx, "Інша фамілія (ч)"),
            "groom_father_extra": get_col(row, idx, "Дод ім'я батька (ч)"),
            "groom_mother_extra": get_col(row, idx, "Дод ім'я матері (ч)"),
            "groom_mother_alt": get_col(row, idx, "Мати ч (ін фамілія)"),
            "groom_father_origin": get_col(row, idx, "Звідки батько ч"),
            "groom_status": get_col(row, idx, "Вид діяльності ч"),
            "groom_calc_birth": get_col(row, idx, "Обчислена дата народження чоловіка"),
            "groom_birth_scan": get_col(row, idx, "Лінк на скан про народження (ч)"),
            "bride_name_extra": get_col(row, idx, "Дод ім'я дружини"),
            "bride_surname_alt": get_col(row, idx, "Дружина (ін фамілія)"),
            "bride_prev_marriage": get_col(row, idx, "Дружина (фамілія за ін шлюбом)"),
            "bride_father_extra": get_col(row, idx, "Батько др (дод ім'я)"),
            "bride_mother_extra": get_col(row, idx, "Мати др (дод ім'я)"),
            "bride_mother_alt": get_col(row, idx, "Мати др (ін фамілія)"),
            "bride_mother_origin": get_col(row, idx, "Звідки мати"),
            "bride_status": get_col(row, idx, "Вид діяльності (ж)"),
            "bride_calc_birth": get_col(row, idx, "Обчислена дата народження дружини"),
            "bride_birth_scan": get_col(row, idx, "Лінк на скан про народження (др)"),
        })
        stxt = " ".join(x for x in [cid, gs, gn, gv, gh, g_fn, g_mn, g_mm, bs, bn, bv, bh, b_fn, b_mn, b_mm, w, bk, dt, nt] if x).lower()
        vals = [cid, dt, yr, gn, gs, ga, gv, gh, bn, bs, ba, bv, bh, g_fn, g_mn, g_mm, b_fn, b_mn, b_mm, w, bk, pg, nt, u, gb, bb, gd, bd, gg, bg, m_extra, stxt]
        m_tuples.append("(" + ",".join(sql_val(v) for v in vals) + ")")
    wb.close()

    # 3. DEATHS
    wb, rows, idx = read_sheet(paths["deaths"], SHEETS["deaths"]["tab"])
    d_tuples = []
    for row in rows:
        cid = get_col(row, idx, "Ідентифікатор")
        if not cid and all(x is None for x in row):
            continue
        name = get_col(row, idx, "Ім'я")
        sur = get_col(row, idx, "Фамілія")
        dt = get_col(row, idx, "Дата смерті")
        yr = extract_year(dt)
        vill = get_col(row, idx, "Населений_пункт")
        house = get_col(row, idx, "Номер_Будинку")
        age = (get_col(row, idx, "Вік_число") + " " + get_col(row, idx, "Вік_одиниця")).strip()
        bk = get_col(row, idx, "Метрична книга")
        pg = get_col(row, idx, "Номер сторінки")
        nt = get_col(row, idx, "Примітка")
        u = get_col(row, idx, "Посилання на зображення")
        b_ids = get_col(row, idx, "Код народження")
        m_ids = get_col(row, idx, "Код шлюбу")
        g_ids = get_col(row, idx, "Код фото пам'ятника")

        if vill: d_villages.add(vill)
        if yr: d_years[yr] += 1
        if bk: all_books.add(bk)
        add_vocab_sur(sur)
        add_vocab_name(name)

        d_extra = pack_extra({
            "calc_birth_year": get_col(row, idx, "Орієнтовна_дата_народження"),
        })
        stxt = " ".join(x for x in [cid, sur, name, vill, house, age, bk, dt, nt] if x).lower()
        vals = [cid, name, sur, dt, yr, vill, house, age, bk, pg, nt, u, b_ids, m_ids, g_ids, d_extra, stxt]
        d_tuples.append("(" + ",".join(sql_val(v) for v in vals) + ")")
    wb.close()

    # 4. GRAVES
    wb, rows, idx = read_sheet(paths["graves"], SHEETS["graves"]["tab"])
    g_tuples = []
    for row in rows:
        cid = get_col(row, idx, "Номер")
        if not cid and all(x is None for x in row):
            continue
        fn = get_col(row, idx, "Назва фотофайлу")
        sur = get_col(row, idx, "Фамілія")
        name = get_col(row, idx, "Ім'я")
        pat = get_col(row, idx, "По батькові")
        bd = get_col(row, idx, "Дата народження")
        dd = get_col(row, idx, "Дата смерті")
        cem = get_col(row, idx, "Місце поховання")
        nt = get_col(row, idx, "Примітки")
        u = get_col(row, idx, "Посилання на фото")
        b_ids = get_col(row, idx, "Номер запису в таблиці народження")
        d_ids = get_col(row, idx, "Номер запису в таблиці смертей")
        m_ids = get_col(row, idx, "Код шлюбу")
        linked_by = 0
        if b_ids:
            for bid in re.split(r"[,;\s]+", b_ids):
                if bid and bid in b_year_by_id:
                    linked_by = b_year_by_id[bid]
                    break
        bd, dd = fix_excel_serial_grave_dates(bd, dd, cem, linked_by)

        if cem: g_cemeteries[cem] += 1
        add_vocab_sur(sur)
        add_vocab_name(name)
        stxt = " ".join(x for x in [cid, sur, name, pat, cem, fn, bd, dd, nt] if x).lower()
        vals = [cid, fn, sur, name, pat, bd, dd, cem, nt, u, b_ids, d_ids, m_ids, stxt]
        g_tuples.append("(" + ",".join(sql_val(v) for v in vals) + ")")
    wb.close()

    # Stats, Filter dropdowns & Vocabulary caches
    all_years = [y for y in list(b_years) + list(m_years) + list(d_years) if 1780 <= y <= 1950]
    decades = sorted(set((y // 10) * 10 for y in all_years))
    stats = {
        "totals": {
            "births": len(b_tuples),
            "marriages": len(m_tuples),
            "deaths": len(d_tuples),
            "graves": len(g_tuples),
            "all": len(b_tuples) + len(m_tuples) + len(d_tuples) + len(g_tuples),
            "books": len(all_books),
            "crossLinks": cross_count,
        },
        "yearSpan": {"min": min(all_years) if all_years else 1784, "max": max(all_years) if all_years else 1938},
        "topVillages": [{"name": k, "count": v} for k, v in b_villages.most_common(12)],
        "topSurnames": [{"name": k, "count": v} for k, v in b_surnames.most_common(15)],
        "cemeteries": [{"name": k, "count": v} for k, v in g_cemeteries.most_common(10)],
        "decades": [
            {
                "decade": f"{dec}-ті",
                "births": sum(v for k, v in b_years.items() if dec <= k < dec + 10),
                "marriages": sum(v for k, v in m_years.items() if dec <= k < dec + 10),
                "deaths": sum(v for k, v in d_years.items() if dec <= k < dec + 10),
            }
            for dec in decades
        ],
    }
    filters_cache = {
        "births": sorted(b_villages.keys()),
        "marriages": sorted(m_villages),
        "deaths": sorted(d_villages),
        "graves": sorted(g_cemeteries.keys()),
        "books": sorted(all_books),
    }
    vocab_cache = {
        "surnames": [[k, v] for k, v in vocab_surnames.most_common(4000)],
        "names": [[k, v] for k, v in vocab_names.most_common(1500)],
    }

    batch_files = []
    batch_files += write_batches(
        "01_births",
        "INSERT OR REPLACE INTO births (id,name,surname,birth_date,year,village,house,father_name,mother_name,mother_maiden,ff_name,fm_name,fm_maiden,mf_name,mm_name,mm_maiden,book,page,status,note,scan_url,grave_url,marriage_ids,death_ids,grave_ids,extra_json,search_text)",
        b_tuples,
    )
    batch_files += write_batches(
        "02_marriages",
        "INSERT OR REPLACE INTO marriages (id,marriage_date,year,groom_name,groom_surname,groom_age,groom_village,groom_house,bride_name,bride_surname,bride_age,bride_village,bride_house,groom_father_name,groom_mother_name,groom_mother_maiden,bride_father_name,bride_mother_name,bride_mother_maiden,witnesses,book,page,note,scan_url,groom_birth_id,bride_birth_id,groom_death_id,bride_death_id,groom_grave_id,bride_grave_id,extra_json,search_text)",
        m_tuples,
    )
    batch_files += write_batches(
        "03_deaths",
        "INSERT OR REPLACE INTO deaths (id,name,surname,death_date,year,village,house,age,book,page,note,scan_url,birth_ids,marriage_ids,grave_ids,extra_json,search_text)",
        d_tuples,
    )
    batch_files += write_batches(
        "04_graves",
        "INSERT INTO graves (id,photo_file,surname,name,patronymic,birth_date,death_date,cemetery,note,photo_url,birth_ids,death_ids,marriage_ids,search_text)",
        g_tuples,
    )

    # 5. MARRIAGE PERMITS (Дозволи на одруження 1806–1843)
    if not local_test and download_sheet_optional(EXTRA_SHEETS["permits"], strict=False):
        p_files, p_cnt = build_permits_batches(EXTRA_SHEETS["permits"]["local"], EXTRA_SHEETS["permits"]["tab"])
        batch_files += p_files
        print(f"Added {p_cnt} marriage_permits rows ({len(p_files)} SQL files).")

    # 6. DALO CIVIL MARRIAGES (ДАЛО — Акти про шлюб)
    if not local_test and download_sheet_optional(EXTRA_SHEETS["dalo"], strict=False):
        d_files, d_cnt = build_dalo_marriages_batches(EXTRA_SHEETS["dalo"]["local"])
        batch_files += d_files
        print(f"Added {d_cnt} civil_marriages (DALO) rows ({len(d_files)} SQL files).")

    # 7. DALO CIVIL DEATHS (ДАЛО — Акти про смерть)
    if not local_test and download_sheet_optional(EXTRA_SHEETS["dalo_deaths"], strict=False):
        cd_files, cd_cnt = build_dalo_deaths_batches(EXTRA_SHEETS["dalo_deaths"]["local"])
        batch_files += cd_files
        print(f"Added {cd_cnt} civil_deaths (DALO) rows ({len(cd_files)} SQL files).")

    final_sql = os.path.join(SQL_OUT_DIR, "99_finalize.sql")
    with open(final_sql, "w", encoding="utf-8") as f:
        f.write("INSERT INTO births_fts (id, search_text) SELECT id, search_text FROM births;\n")
        f.write("INSERT INTO marriages_fts (id, search_text) SELECT id, search_text FROM marriages;\n")
        f.write("INSERT INTO deaths_fts (id, search_text) SELECT id, search_text FROM deaths;\n")
        f.write("INSERT INTO graves_fts (row_id, search_text) SELECT row_id, search_text FROM graves;\n")
        f.write(f"INSERT OR REPLACE INTO portal_stats (key, value_json) VALUES ('main', {sql_val(json.dumps(stats, ensure_ascii=False))});\n")
        f.write(f"INSERT OR REPLACE INTO portal_stats (key, value_json) VALUES ('filters', {sql_val(json.dumps(filters_cache, ensure_ascii=False))});\n")
        f.write(f"INSERT OR REPLACE INTO portal_stats (key, value_json) VALUES ('vocab', {sql_val(json.dumps(vocab_cache, ensure_ascii=False))});\n")
    batch_files.append(final_sql)

    print(f"Generated {len(batch_files)} SQL batch files for {stats['totals']['all']} records (vocab: {len(vocab_cache['surnames'])} surnames, {len(vocab_cache['names'])} names).")

    if local_test:
        test_db = "/tmp/test_kamianka.sqlite"
        if os.path.exists(test_db):
            os.remove(test_db)
        conn = sqlite3.connect(test_db)
        with open(os.path.join(ROOT_DIR, "schema.sql"), "r", encoding="utf-8") as f:
            conn.executescript(f.read())
        for bf in batch_files:
            with open(bf, "r", encoding="utf-8") as f:
                conn.executescript(f.read())
        import time
        t0 = time.time()
        res = conn.execute("SELECT b.id, b.name, b.surname, b.village FROM births_fts f JOIN births b ON b.id = f.id WHERE births_fts MATCH '\"місінська\"*' LIMIT 10").fetchall()
        dt_ms = (time.time() - t0) * 1000
        print(f"SQLite FTS5 test query ('місінська') returned {len(res)} rows in {dt_ms:.2f} ms!")
        conn.close()
        os.remove(test_db)

    if execute_d1:
        schema_path = os.path.join(ROOT_DIR, "schema.sql")
        print("Applying schema.sql to Cloudflare D1...")
        run_d1_file(schema_path)
        for i, bf in enumerate(batch_files, start=1):
            print(f"[{i}/{len(batch_files)}] Uploading {os.path.basename(bf)}...")
            run_d1_file(bf)
        print("ALL 71,860+ RECORDS SYNCED TO CLOUDFLARE D1!")


if __name__ == "__main__":
    main()
