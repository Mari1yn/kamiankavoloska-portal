// Extracted from functions/api/[[path]].js (Wave 2 modularization, v25.79.0)
// Visitor analytics tables and Cloudflare Web Analytics GraphQL client.

// ==================== АНАЛІТИКА ВІДВІДУВАНЬ ТА CLOUDFLARE WEB ANALYTICS ====================
let _analyticsSchemaReady = false;
async function ensureAnalyticsTables(db) {
  if (_analyticsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS portal_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS analytics_sessions (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS analytics_events (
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
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_asess_last ON analytics_sessions(last_seen)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_aev_day_type ON analytics_events(day, event_type)`)
  ]);
  const alterCols = [
    "user_id INTEGER NOT NULL DEFAULT 0",
    "user_name TEXT NOT NULL DEFAULT ''",
    "user_email TEXT NOT NULL DEFAULT ''",
    "user_picture TEXT NOT NULL DEFAULT ''",
    "last_page TEXT NOT NULL DEFAULT ''",
    "last_label TEXT NOT NULL DEFAULT ''",
    "country TEXT NOT NULL DEFAULT ''"
  ];
  for (const colDef of alterCols) {
    try { await db.prepare(`ALTER TABLE analytics_sessions ADD COLUMN ${colDef}`).run(); } catch (_) {}
  }
  _analyticsSchemaReady = true;
}

function normalizeReferrerSource(rawRef) {
  const raw = String(rawRef || '').trim();
  if (!raw) return 'Прямі переходи';
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
    if (!host || host.includes('kamiankavoloska.org') || host.includes('pages.dev')) return 'Прямі переходи';
    if (host.includes('facebook.com') || host.includes('fb.com') || host.includes('messenger.com')) return 'Facebook';
    if (host.includes('google.')) return 'Google';
    if (host === 't.me' || host.includes('telegram.')) return 'Telegram';
    if (host.includes('instagram.com')) return 'Instagram';
    if (host.includes('youtube.com') || host === 'youtu.be') return 'YouTube';
    if (host.includes('bing.com')) return 'Bing';
    return host.slice(0, 60);
  } catch {
    return 'Прямі переходи';
  }
}

async function getCloudflareConfig(db, env) {
  await ensureAnalyticsTables(db);
  const rows = await db.prepare("SELECT key, value FROM portal_settings WHERE key IN ('cf_beacon_token', 'cf_site_tag', 'cf_account_id', 'cf_api_token')").all();
  const dbMap = new Map((rows.results || []).map(r => [r.key, String(r.value || '').trim()]));
  const beaconToken = String((env && env.CF_BEACON_TOKEN) || dbMap.get('cf_beacon_token') || '').trim();
  const siteTag = String((env && env.CF_SITE_TAG) || dbMap.get('cf_site_tag') || '').trim();
  const accountId = String((env && env.CF_ACCOUNT_ID) || dbMap.get('cf_account_id') || '').trim();
  const apiToken = String((env && env.CF_API_TOKEN) || dbMap.get('cf_api_token') || '').trim();
  return { beaconToken, siteTag, accountId, apiToken };
}

async function fetchCloudflareWebAnalytics(cfg, days = 30) {
  const baseInfo = {
    configured: !!(cfg.apiToken && cfg.accountId),
    hasBeaconToken: !!cfg.beaconToken,
    hasSiteTag: !!cfg.siteTag,
    hasAccountId: !!cfg.accountId,
    hasApiToken: !!cfg.apiToken,
    beaconToken: cfg.beaconToken,
    siteTag: cfg.siteTag,
    accountId: cfg.accountId,
    apiTokenPreview: cfg.apiToken ? `${cfg.apiToken.slice(0, 4)}••••${cfg.apiToken.slice(-4)}` : ''
  };
  if (!cfg.apiToken || !cfg.accountId) return baseInfo;

  const endDt = new Date();
  const startDt = new Date(endDt.getTime() - Math.min(Math.max(days, 1), 30) * 86400 * 1000);
  const startIso = startDt.toISOString();
  const endIso = endDt.toISOString();

  const filterObj = cfg.siteTag
    ? `filter: { datetime_geq: $start, datetime_leq: $end, siteTag: $siteTag }`
    : `filter: { datetime_geq: $start, datetime_leq: $end }`;

  const query = `
    query KvWebAnalytics($accountTag: string!, $start: Time!, $end: Time!${cfg.siteTag ? ', $siteTag: string!' : ''}) {
      viewer {
        accounts(filter: { accountTag: $accountTag }) {
          totals: rumPageloadEventsAdaptiveGroups(limit: 1, ${filterObj}) {
            count
            sum { visits }
          }
          daily: rumPageloadEventsAdaptiveGroups(limit: 40, ${filterObj}, orderBy: [date_ASC]) {
            dimensions { date }
            count
            sum { visits }
          }
          paths: rumPageloadEventsAdaptiveGroups(limit: 10, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { requestPath }
            count
          }
          referrers: rumPageloadEventsAdaptiveGroups(limit: 10, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { refererHost }
            count
          }
          countries: rumPageloadEventsAdaptiveGroups(limit: 10, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { countryName }
            count
          }
          devices: rumPageloadEventsAdaptiveGroups(limit: 5, ${filterObj}, orderBy: [count_DESC]) {
            dimensions { deviceType }
            count
          }
        }
      }
    }
  `;

  const variables = { accountTag: cfg.accountId, start: startIso, end: endIso };
  if (cfg.siteTag) variables.siteTag = cfg.siteTag;

  try {
    const resp = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query, variables })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || (data && data.errors && data.errors.length)) {
      const msg = (data && data.errors && data.errors[0]?.message) || `HTTP ${resp.status}`;
      return { ...baseInfo, error: `Cloudflare API: ${msg}` };
    }
    const acc = data?.data?.viewer?.accounts?.[0];
    if (!acc) return { ...baseInfo, error: 'Акаунт Cloudflare не знайдено або токен не має доступу Analytics:Read' };

    const tRow = acc.totals?.[0];
    return {
      ...baseInfo,
      error: '',
      totals: {
        pageviews: Number(tRow?.count || 0),
        visits: Number(tRow?.sum?.visits || 0)
      },
      daily: (acc.daily || []).map(r => ({
        date: r.dimensions?.date || '',
        pageviews: Number(r.count || 0),
        visits: Number(r.sum?.visits || 0)
      })),
      topPaths: (acc.paths || []).map(r => ({ path: r.dimensions?.requestPath || '/', count: Number(r.count || 0) })),
      topReferrers: (acc.referrers || []).map(r => ({ host: r.dimensions?.refererHost || 'Прямі переходи', count: Number(r.count || 0) })),
      countries: (acc.countries || []).map(r => ({ country: r.dimensions?.countryName || '—', count: Number(r.count || 0) })),
      devices: (acc.devices || []).map(r => ({ device: r.dimensions?.deviceType || 'other', count: Number(r.count || 0) }))
    };
  } catch (err) {
    return { ...baseInfo, error: `Помилка з'єднання з Cloudflare: ${err.message || 'timeout'}` };
  }
}

export {
  ensureAnalyticsTables,
  normalizeReferrerSource,
  getCloudflareConfig,
  fetchCloudflareWebAnalytics
};
