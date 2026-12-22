// ==================== ЛОГУВАННЯ ПОМИЛОК (Client & API Telemetry) ====================
let _errorLogsSchemaReady = false;
export async function ensureErrorLogsSchema(db) {
  if (_errorLogsSchemaReady) return;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS error_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL DEFAULT 'client',
        level TEXT NOT NULL DEFAULT 'error',
        message TEXT NOT NULL DEFAULT '',
        stack TEXT NOT NULL DEFAULT '',
        route TEXT NOT NULL DEFAULT '',
        method TEXT NOT NULL DEFAULT '',
        status_code INTEGER NOT NULL DEFAULT 0,
        lang TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        user_email TEXT NOT NULL DEFAULT '',
        fingerprint TEXT NOT NULL DEFAULT '',
        occurrences INTEGER NOT NULL DEFAULT 1,
        resolved INTEGER NOT NULL DEFAULT 0,
        first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_error_logs_resolved_last ON error_logs(resolved, last_seen_at DESC)`).run();
    await db.prepare(`CREATE INDEX IF NOT EXISTS idx_error_logs_fingerprint ON error_logs(fingerprint, resolved)`).run();
    _errorLogsSchemaReady = true;
  } catch (_) {}
}

export async function recordErrorLog(db, payload = {}) {
  try {
    await ensureErrorLogsSchema(db);
    const source = payload.source === 'api' ? 'api' : 'client';
    const level = payload.level === 'warn' ? 'warn' : 'error';
    const message = String(payload.message || '').trim().slice(0, 400);
    if (!message) return;
    // Filter noisy browser-extension / non-actionable messages
    if (source === 'client' && (/^Script error\.?$/i.test(message) || /ResizeObserver loop/i.test(message))) return;
    const stack = String(payload.stack || '').trim().slice(0, 2000);
    const route = String(payload.route || '').trim().slice(0, 200);
    const method = String(payload.method || '').trim().slice(0, 16);
    const statusCode = Number(payload.status_code || 0) || 0;
    const lang = String(payload.lang || '').trim().slice(0, 8);
    const ua = String(payload.user_agent || '').trim().slice(0, 220);
    const email = String(payload.user_email || '').trim().slice(0, 120);
    const fp = `${source}:${route.split('?')[0].slice(0, 80)}:${message.slice(0, 120)}`.toLowerCase();

    const existing = await db.prepare(
      `SELECT id FROM error_logs WHERE fingerprint = ? AND resolved = 0 LIMIT 1`
    ).bind(fp).first();

    if (existing && existing.id) {
      await db.prepare(
        `UPDATE error_logs
         SET occurrences = occurrences + 1,
             last_seen_at = datetime('now'),
             user_agent = CASE WHEN ? != '' THEN ? ELSE user_agent END,
             user_email = CASE WHEN ? != '' THEN ? ELSE user_email END
         WHERE id = ?`
      ).bind(ua, ua, email, email, existing.id).run();
    } else {
      await db.prepare(
        `INSERT INTO error_logs (source, level, message, stack, route, method, status_code, lang, user_agent, user_email, fingerprint)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(source, level, message, stack, route, method, statusCode, lang, ua, email, fp).run();
    }
  } catch (_) {}
}
