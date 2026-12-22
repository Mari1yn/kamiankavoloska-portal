// Extracted from functions/api/[[path]].js (Wave 4 modularization, v25.81.0)
// Google OAuth sessions, HMAC tokens, RBAC staff auth, Resend notifications, and audit log.

function jsonNoCache(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

let _cabinetSchemaReady = false;
async function ensureCabinetTables(db) {
  if (_cabinetSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL DEFAULT '',
      picture TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_bookmarks (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL DEFAULT 'birth',
      entry_id TEXT NOT NULL,
      person_label TEXT NOT NULL DEFAULT '',
      field_key TEXT NOT NULL DEFAULT 'general',
      note_text TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`)
  ]);
  try { await db.prepare(`ALTER TABLE user_bookmarks ADD COLUMN tree_status TEXT NOT NULL DEFAULT ''`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN is_blocked INTEGER NOT NULL DEFAULT 0`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN ai_vip INTEGER NOT NULL DEFAULT 0`).run(); } catch (_) {}
  try { await db.prepare(`ALTER TABLE users ADD COLUMN admin_note TEXT NOT NULL DEFAULT ''`).run(); } catch (_) {}
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS user_role_invites (
      email TEXT PRIMARY KEY,
      role TEXT NOT NULL DEFAULT 'moderator',
      admin_note TEXT NOT NULL DEFAULT '',
      invited_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_email TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL DEFAULT '',
      target TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_audit_log_created ON admin_audit_log(created_at DESC)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS user_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'site_news',
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      link_hash TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      email_sent INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_user_notif_user ON user_notifications(user_id, is_read, id DESC)`)
  ]);
  const v20Cols = [
    "ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN custom_avatar TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN research_surnames TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN research_villages TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN contact_link TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN sub_site_news INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN sub_tree_updates INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN sub_bookmarks_updates INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN sub_surname_activity INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN email_enabled INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE users ADD COLUMN unsub_token TEXT NOT NULL DEFAULT ''"
  ];
  for (const sql of v20Cols) {
    try { await db.prepare(sql).run(); } catch (_) {}
  }
  _cabinetSchemaReady = true;
}


// [Wave 2] Visitor & Cloudflare Web Analytics moved to lib/api/analytics.mjs

function getSessionSecret(env) {
  return String((env && (env.SESSION_SECRET || env.ADMIN_KEY)) || 'kv-session-fallback-secret-2026-change-me');
}

function b64urlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecodeToStr(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function signSessionToken(payloadObj, secret) {
  const enc = new TextEncoder();
  const payloadB64 = b64urlEncode(enc.encode(JSON.stringify(payloadObj)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64)));
  return `${payloadB64}.${b64urlEncode(sig)}`;
}

async function verifySessionToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sigB64] = token.split('.');
  if (!payloadB64 || !sigB64) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expectedSig = b64urlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64))));
  if (expectedSig !== sigB64) return null;
  try {
    const data = JSON.parse(b64urlDecodeToStr(payloadB64));
    if (!data || !data.uid || (data.exp && Date.now() > data.exp)) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(request) {
  const raw = request.headers.get('Cookie') || '';
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return map;
}

const ROLE_RANK = { user: 0, moderator: 1, admin: 2, owner: 3 };

function isOwnerEmail(email, env) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return false;
  const extras = String((env && env.OWNER_EMAIL) || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  return e === 'soltisp@gmail.com' || extras.includes(e);
}

function normalizeUserRecord(u, env) {
  if (!u) return null;
  const owner = isOwnerEmail(u.email, env);
  const rawRole = String(u.role || 'user').toLowerCase();
  const role = owner ? 'owner' : (['admin', 'moderator', 'user'].includes(rawRole) ? rawRole : 'user');
  const displayName = String(u.display_name || '').trim();
  const customAvatar = String(u.custom_avatar || '').trim();
  return {
    id: u.id,
    email: u.email || '',
    name: displayName || u.name || '',
    google_name: u.name || '',
    display_name: displayName,
    picture: customAvatar || u.picture || '',
    google_picture: u.picture || '',
    custom_avatar: customAvatar,
    research_surnames: String(u.research_surnames || ''),
    research_villages: String(u.research_villages || ''),
    contact_link: String(u.contact_link || ''),
    sub_site_news: u.sub_site_news === undefined || u.sub_site_news === null ? 1 : (Number(u.sub_site_news) ? 1 : 0),
    sub_tree_updates: u.sub_tree_updates === undefined || u.sub_tree_updates === null ? 1 : (Number(u.sub_tree_updates) ? 1 : 0),
    sub_bookmarks_updates: Number(u.sub_bookmarks_updates || 0) ? 1 : 0,
    sub_surname_activity: u.sub_surname_activity === undefined || u.sub_surname_activity === null ? 1 : (Number(u.sub_surname_activity) ? 1 : 0),
    email_enabled: u.email_enabled === undefined || u.email_enabled === null ? 1 : (Number(u.email_enabled) ? 1 : 0),
    email_service_configured: Boolean(env && env.RESEND_API_KEY),
    role,
    is_owner: owner,
    is_blocked: owner ? 0 : (Number(u.is_blocked || 0) ? 1 : 0),
    ai_vip: owner ? 1 : (Number(u.ai_vip || 0) ? 1 : 0)
  };
}

async function getAuthUser(request, env, db) {
  const cookies = parseCookies(request);
  const sess = await verifySessionToken(cookies.kv_session, getSessionSecret(env));
  if (!sess) return null;
  await ensureCabinetTables(db);
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').bind(sess.uid).first();
  return normalizeUserRecord(row, env);
}

function escapeHtmlEmail(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function splitSurnameTokens(str) {
  return String(str || '')
    .split(/[,;\n/|]+/)
    .map(x => x.trim().toLowerCase())
    .filter(x => x.length >= 2);
}

async function ensureUserUnsubToken(db, user) {
  let tok = String(user?.unsub_token || '').trim();
  if (!tok && user?.id) {
    tok = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID().replace(/-/g, '')
      : (Date.now().toString(36) + Math.random().toString(36).slice(2, 14));
    try { await db.prepare('UPDATE users SET unsub_token = ? WHERE id = ?').bind(tok, user.id).run(); } catch (_) {}
  }
  return tok;
}

async function sendResendEmail(env, { to, subject, title, body, ctaUrl, ctaLabel, unsubUrl }) {
  const apiKey = String((env && env.RESEND_API_KEY) || '').trim();
  if (!apiKey || !to || !String(to).includes('@')) return false;
  const from = String((env && env.RESEND_FROM) || 'Кам’янка Волоська <news@kamiankavoloska.org>').trim();
  const safeTitle = escapeHtmlEmail(title || subject);
  const safeBody = escapeHtmlEmail(body || '').replace(/\n/g, '<br>');
  const safeCta = escapeHtmlEmail(ctaLabel || 'Переглянути на порталі');
  const html = `<!DOCTYPE html><html lang="uk"><body style="margin:0;padding:24px;background:#FAF7F2;font-family:Inter,Arial,sans-serif;color:#1E242B;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E6DDD0;border-radius:16px;overflow:hidden;">
      <div style="height:5px;background:#8B3A3A;"></div>
      <div style="padding:20px 24px;border-bottom:1px solid #E6DDD0;background:#FAF7F2;">
        <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#64707D;font-weight:600;">KAMIANKAVOLOSKA.ORG</div>
        <div style="font-family:Georgia,serif;font-size:20px;font-weight:700;color:#1E242B;margin-top:2px;">Кам’янка Волоська</div>
      </div>
      <div style="padding:24px;">
        <h2 style="font-family:Georgia,serif;font-size:19px;margin:0 0 12px;color:#1E242B;">${safeTitle}</h2>
        <p style="font-size:14px;line-height:1.65;color:#334155;margin:0 0 20px;">${safeBody}</p>
        ${ctaUrl ? `<a href="${escapeHtmlEmail(ctaUrl)}" style="display:inline-block;padding:11px 20px;background:#8B3A3A;color:#FFFFFF;text-decoration:none;border-radius:10px;font-size:13px;font-weight:600;">${safeCta} →</a>` : ''}
      </div>
      <div style="padding:14px 24px;border-top:1px solid #E6DDD0;background:#FAF7F2;font-size:11px;color:#64707D;line-height:1.5;">
        Ви отримали цей лист, бо підписані на сповіщення порталу kamiankavoloska.org.<br>
        ${unsubUrl ? `<a href="${escapeHtmlEmail(unsubUrl)}" style="color:#8B3A3A;">Відписатися від email-сповіщень в один клік</a>` : ''}
      </div>
    </div>
  </body></html>`;
  const text = `${title || subject}\n\n${body || ''}${ctaUrl ? `\n\n${ctaLabel || 'Переглянути'}: ${ctaUrl}` : ''}${unsubUrl ? `\n\nВідписатися: ${unsubUrl}` : ''}`;
  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };
  const payload = {
    from,
    to: [String(to).trim()],
    subject: String(subject || title || 'Оновлення на kamiankavoloska.org').slice(0, 180),
    html,
    text
  };
  if (unsubUrl) {
    payload.headers = { 'List-Unsubscribe': `<${unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  }
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers, body: JSON.stringify(payload) });
    return r.ok;
  } catch (_) {
    return false;
  }
}

async function dispatchUserNotifications(db, env, origin, recipients, { kind, title, body, linkHash = '', ctaLabel = 'Переглянути на порталі' }) {
  await ensureCabinetTables(db);
  const uniq = new Map();
  for (const r of (recipients || [])) {
    if (!r || !r.id || Number(r.is_blocked || 0)) continue;
    if (!uniq.has(Number(r.id))) uniq.set(Number(r.id), r);
  }
  const list = [...uniq.values()];
  if (!list.length) return { notified: 0, emailsSent: 0 };
  const safeKind = String(kind || 'site_news').slice(0, 40);
  const safeTitle = String(title || '').trim().slice(0, 220);
  const safeBody = String(body || '').trim().slice(0, 1000);
  const safeHash = String(linkHash || '').trim().slice(0, 240);
  const baseOrigin = String(origin || 'https://kamiankavoloska.org').replace(/\/+$/, '');
  const ctaUrl = safeHash ? (safeHash.startsWith('http') ? safeHash : `${baseOrigin}/${safeHash.replace(/^\/+/, '')}`) : baseOrigin;
  const hasResend = Boolean(env && env.RESEND_API_KEY);
  let emailsSent = 0;

  for (const u of list) {
    let sent = 0;
    if (hasResend && Number(u.email_enabled ?? 1) === 1 && u.email && String(u.email).includes('@')) {
      const tok = await ensureUserUnsubToken(db, u);
      const unsubUrl = tok ? `${baseOrigin}/api/unsubscribe?token=${encodeURIComponent(tok)}` : '';
      const ok = await sendResendEmail(env, { to: u.email, subject: safeTitle, title: safeTitle, body: safeBody, ctaUrl, ctaLabel, unsubUrl });
      if (ok) { sent = 1; emailsSent++; }
    }
    try {
      await db.prepare(`
        INSERT INTO user_notifications (user_id, kind, title, body, link_hash, email_sent)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(u.id, safeKind, safeTitle, safeBody, safeHash, sent).run();
    } catch (_) {}
  }
  return { notified: list.length, emailsSent };
}

async function notifyWatchersForCard(db, env, origin, { entryId, entryType = '', surname = '', excludeUserId = 0, kind = 'tree_memory', title, body, linkHash }) {
  try {
    await ensureCabinetTables(db);
    const recips = new Map();
    const tid = String(entryId || '').trim();
    if (tid) {
      const bmSql = entryType
        ? `SELECT u.id, u.email, u.email_enabled, u.is_blocked, u.unsub_token, u.sub_tree_updates, u.sub_bookmarks_updates, b.tree_status
           FROM user_bookmarks b JOIN users u ON u.id = b.user_id
           WHERE b.entry_id = ? AND b.entry_type = ? AND COALESCE(u.is_blocked, 0) = 0`
        : `SELECT u.id, u.email, u.email_enabled, u.is_blocked, u.unsub_token, u.sub_tree_updates, u.sub_bookmarks_updates, b.tree_status
           FROM user_bookmarks b JOIN users u ON u.id = b.user_id
           WHERE b.entry_id = ? AND COALESCE(u.is_blocked, 0) = 0`;
      const bmRows = entryType
        ? await db.prepare(bmSql).bind(tid, entryType).all()
        : await db.prepare(bmSql).bind(tid).all();
      for (const r of (bmRows.results || [])) {
        if (excludeUserId && Number(r.id) === Number(excludeUserId)) continue;
        const inTree = r.tree_status === 'in_tree' && Number(r.sub_tree_updates ?? 1) === 1;
        const allBm = Number(r.sub_bookmarks_updates || 0) === 1;
        if (inTree || allBm) recips.set(Number(r.id), r);
      }
    }
    const wantSur = String(surname || '').trim().toLowerCase();
    if (wantSur.length >= 2) {
      const uRows = await db.prepare(`
        SELECT id, email, email_enabled, is_blocked, unsub_token, research_surnames
        FROM users
        WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_surname_activity, 1) = 1 AND research_surnames != ''
      `).all();
      for (const u of (uRows.results || [])) {
        if (excludeUserId && Number(u.id) === Number(excludeUserId)) continue;
        const tokens = splitSurnameTokens(u.research_surnames);
        if (tokens.includes(wantSur)) recips.set(Number(u.id), u);
      }
    }
    if (recips.size) {
      return await dispatchUserNotifications(db, env, origin, [...recips.values()], { kind, title, body, linkHash });
    }
  } catch (_) {}
  return { notified: 0, emailsSent: 0 };
}

async function notifySiteNewsSubscribers(db, env, origin, { kind = 'site_news', title, body, linkHash = '#/library', ctaLabel = 'Читати на порталі' }) {
  try {
    await ensureCabinetTables(db);
    const rows = await db.prepare(`
      SELECT id, email, email_enabled, is_blocked, unsub_token
      FROM users
      WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_site_news, 1) = 1
    `).all();
    return await dispatchUserNotifications(db, env, origin, rows.results || [], { kind, title, body, linkHash, ctaLabel });
  } catch (_) {
    return { notified: 0, emailsSent: 0 };
  }
}

async function notifySurnameSubscribers(db, env, origin, { surnamesStr, kind = 'surname_fb', title, body, linkHash = '', ctaLabel = 'Переглянути на порталі' }) {
  try {
    const targetTokens = new Set(splitSurnameTokens(surnamesStr));
    if (!targetTokens.size) return { notified: 0, emailsSent: 0 };
    await ensureCabinetTables(db);
    const rows = await db.prepare(`
      SELECT id, email, email_enabled, is_blocked, unsub_token, research_surnames
      FROM users
      WHERE COALESCE(is_blocked, 0) = 0 AND COALESCE(sub_surname_activity, 1) = 1 AND research_surnames != ''
    `).all();
    const matched = (rows.results || []).filter(u => splitSurnameTokens(u.research_surnames).some(t => targetTokens.has(t)));
    return await dispatchUserNotifications(db, env, origin, matched, { kind, title, body, linkHash, ctaLabel });
  } catch (_) {
    return { notified: 0, emailsSent: 0 };
  }
}

function jsonWithCookie(data, cookieHeader, status = 200) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (cookieHeader) headers['Set-Cookie'] = cookieHeader;
  return new Response(JSON.stringify(data), { status, headers });
}

function checkAdminKey(request, env) {
  const expected = (env && env.ADMIN_KEY ? String(env.ADMIN_KEY) : 'kamianka2026').trim();
  const provided = (request.headers.get('X-Admin-Key') || '').trim();
  return !!(provided && provided === expected);
}

async function getStaffActor(request, env, db) {
  const user = await getAuthUser(request, env, db);
  if (user && !user.is_blocked && (ROLE_RANK[user.role] || 0) >= 1) {
    return {
      id: user.id,
      email: user.email,
      name: user.name || user.email,
      role: user.role,
      is_owner: user.is_owner,
      via: 'google'
    };
  }
  if (checkAdminKey(request, env)) {
    return {
      id: 0,
      email: 'admin-key',
      name: 'Резервний ключ адміністратора',
      role: 'owner',
      is_owner: true,
      via: 'key'
    };
  }
  return null;
}

async function requireStaff(request, env, db, minRole = 'moderator') {
  const actor = await getStaffActor(request, env, db);
  if (!actor) {
    return { actor: null, error: jsonNoCache({ error: 'Потрібен вхід адміністратора або модератора' }, 401) };
  }
  const need = ROLE_RANK[minRole] || 1;
  const have = ROLE_RANK[actor.role] || 0;
  if (have < need) {
    return { actor: null, error: jsonNoCache({ error: 'Недостатньо прав доступу для цієї дії (потрібна роль адміністратора)' }, 403) };
  }
  return { actor, error: null };
}

async function logAudit(db, actor, action, target = '', details = '') {
  try {
    await ensureCabinetTables(db);
    await db.prepare(`
      INSERT INTO admin_audit_log (actor_email, actor_name, actor_role, action, target, details)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      String(actor?.email || '').slice(0, 160),
      String(actor?.name || '').slice(0, 120),
      String(actor?.role || '').slice(0, 30),
      String(action || '').slice(0, 80),
      String(target || '').slice(0, 200),
      String(details || '').slice(0, 400)
    ).run();
  } catch (_) {}
}

export {
  ROLE_RANK,
  b64urlDecodeToStr,
  b64urlEncode,
  checkAdminKey,
  dispatchUserNotifications,
  ensureCabinetTables,
  ensureUserUnsubToken,
  escapeHtmlEmail,
  getAuthUser,
  getSessionSecret,
  getStaffActor,
  isOwnerEmail,
  jsonWithCookie,
  logAudit,
  normalizeUserRecord,
  notifySiteNewsSubscribers,
  notifySurnameSubscribers,
  notifyWatchersForCard,
  parseCookies,
  requireStaff,
  sendResendEmail,
  signSessionToken,
  splitSurnameTokens,
  verifySessionToken
};
