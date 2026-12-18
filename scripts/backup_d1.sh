#!/usr/bin/env bash
set -euo pipefail

DB_NAME="${D1_DATABASE_NAME:-kamianka-db}"
OUT_DIR="${BACKUP_DIR:-backups}"
KEEP_DAYS="${KEEP_DAYS:-90}"
STAMP="$(date -u +%Y-%m-%d_%H%M)"
mkdir -p "$OUT_DIR"

SQL_FILE="$OUT_DIR/${DB_NAME}-${STAMP}.sql"
GZ_FILE="${SQL_FILE}.gz"

echo "Exporting Cloudflare D1 database '$DB_NAME'..."
npx --yes wrangler d1 export "$DB_NAME" --remote --output="$SQL_FILE"

if [ ! -s "$SQL_FILE" ]; then
  echo "ERROR: Exported SQL file is empty!" >&2
  exit 1
fi

RAW_SIZE="$(du -h "$SQL_FILE" | cut -f1)"
INSERT_LINES="$(grep -c '^INSERT INTO' "$SQL_FILE" || true)"
gzip -9 "$SQL_FILE"
GZ_SIZE="$(du -h "$GZ_FILE" | cut -f1)"

echo "Backup created: $GZ_FILE (compressed: $GZ_SIZE, raw: $RAW_SIZE, INSERT rows: $INSERT_LINES)"

# Local rotation (useful when running on NUC / cron)
if [ "${ROTATE_LOCAL:-0}" = "1" ]; then
  find "$OUT_DIR" -name "${DB_NAME}-*.sql.gz" -type f -mtime +"$KEEP_DAYS" -delete
fi
