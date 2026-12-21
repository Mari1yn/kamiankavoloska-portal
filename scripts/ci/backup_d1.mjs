import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '4298d7729de94224948b6a88b874534d';
const DATABASE_ID = process.env.D1_DATABASE_ID || '114d3fa4-9cf2-4e37-aaa7-66e1a7178223';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const OUT_DIR = process.env.BACKUP_DIR || 'backups';

if (!API_TOKEN) {
  console.error('❌ Missing CLOUDFLARE_API_TOKEN environment variable.');
  process.exit(1);
}

const EXPORT_URL = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/export`;

async function pollExport(currentBookmark = null) {
  const payload = { output_format: 'polling' };
  if (currentBookmark) payload.current_bookmark = currentBookmark;
  const res = await fetch(EXPORT_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(`Cloudflare D1 export API error (${res.status}): ${JSON.stringify(data.errors || data)}`);
  }
  return data.result;
}

const t0 = Date.now();
console.log(`🗄️ Starting Cloudflare D1 export for database ${DATABASE_ID}...`);

let result = await pollExport();
let attempts = 0;
while (result.status !== 'complete') {
  attempts++;
  if (attempts > 90) {
    throw new Error(`D1 export timed out after ${attempts} polls (last status: ${result.status})`);
  }
  if (result.status === 'error') {
    throw new Error(`D1 export failed: ${result.error || JSON.stringify(result)}`);
  }
  console.log(`   [${attempts}] status=${result.status}${result.messages?.length ? ` (${result.messages.join('; ')})` : ''}`);
  await new Promise(r => setTimeout(r, 3000));
  result = await pollExport(result.at_bookmark || null);
}

const signedUrl = result.result?.signed_url;
if (!signedUrl) {
  throw new Error('D1 export completed without signed_url');
}

console.log('⬇️ Downloading SQL dump...');
const dumpRes = await fetch(signedUrl);
if (!dumpRes.ok) {
  throw new Error(`Failed to download D1 SQL dump: HTTP ${dumpRes.status}`);
}
const sqlText = await dumpRes.text();
if (sqlText.length < 1000 || !sqlText.includes('CREATE TABLE')) {
  throw new Error(`Downloaded SQL dump looks invalid (${sqlText.length} bytes)`);
}

const tableCount = (sqlText.match(/CREATE TABLE/gi) || []).length;
const dateTag = new Date().toISOString().slice(0, 10);
fs.mkdirSync(OUT_DIR, { recursive: true });
const outFile = path.join(OUT_DIR, `kamianka-db-${dateTag}.sql.gz`);
const gzBuf = zlib.gzipSync(Buffer.from(sqlText, 'utf8'), { level: 9 });
fs.writeFileSync(outFile, gzBuf);

const rawMb = (Buffer.byteLength(sqlText, 'utf8') / (1024 * 1024)).toFixed(2);
const gzMb = (gzBuf.length / (1024 * 1024)).toFixed(2);
const sec = ((Date.now() - t0) / 1000).toFixed(1);

console.log(`✅ Backup saved: ${outFile} (${gzMb} MB gzipped / ${rawMb} MB SQL, ${tableCount} tables, ${sec}s)`);

if (process.env.GITHUB_STEP_SUMMARY) {
  const summary = [
    `### 🗄️ Cloudflare D1 Backup Summary (\`${dateTag}\`)`,
    '| Metric | Value |',
    '|---|---|',
    `| Archive | \`${path.basename(outFile)}\` |`,
    `| Compressed Size | **${gzMb} MB** |`,
    `| Raw SQL Size | ${rawMb} MB |`,
    `| Tables Exported | ${tableCount} |`,
    `| Duration | ${sec}s |`,
    '',
  ].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
