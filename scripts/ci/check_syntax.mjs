import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

let failed = false;
const logOk = (msg) => console.log(`✅ ${msg}`);
const logErr = (msg) => { console.error(`❌ ${msg}`); failed = true; };

// 1. Check merge conflict markers in key files
for (const file of ['index.html', 'functions/api/[[path]].js']) {
  const txt = fs.readFileSync(file, 'utf8');
  if (/^(<{7}|={7}|>{7})\s/m.test(txt)) {
    logErr(`Conflict marker found in ${file}`);
  } else {
    logOk(`No conflict markers in ${file}`);
  }
}

// 2. Check ESM syntax of functions/api/[[path]].js
{
  const apiSrc = fs.readFileSync('functions/api/[[path]].js', 'utf8');
  const res = spawnSync(process.execPath, ['--input-type=module', '--check'], {
    input: apiSrc,
    encoding: 'utf8'
  });
  if (res.status !== 0) {
    logErr(`API ESM syntax error:\n${res.stderr}`);
  } else {
    logOk(`functions/api/[[path]].js ESM syntax OK (${apiSrc.split('\n').length} lines)`);
  }
}

// 3. Check all inline <script> blocks in index.html
{
  const html = fs.readFileSync('index.html', 'utf8');
  const scriptRe = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  let jsIdx = 0;
  let ldIdx = 0;
  while ((m = scriptRe.exec(html)) !== null) {
    const attrs = m[1] || '';
    const body = m[2] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    if (/application\/ld\+json/i.test(attrs)) {
      ldIdx++;
      try {
        JSON.parse(body);
        logOk(`index.html JSON-LD #${ldIdx} valid JSON`);
      } catch (e) {
        logErr(`index.html JSON-LD #${ldIdx} invalid JSON: ${e.message}`);
      }
      continue;
    }
    jsIdx++;
    const tmpFile = path.join(os.tmpdir(), `kv_inline_script_${jsIdx}.js`);
    fs.writeFileSync(tmpFile, body, 'utf8');
    const res = spawnSync(process.execPath, ['--check', tmpFile], { encoding: 'utf8' });
    fs.unlinkSync(tmpFile);
    if (res.status !== 0) {
      logErr(`index.html inline script #${jsIdx} syntax error:\n${res.stderr}`);
    } else {
      logOk(`index.html inline script #${jsIdx} syntax OK (${body.split('\n').length} lines)`);
    }
  }
  if (jsIdx === 0) logErr('No inline JS scripts found in index.html');
}

if (failed) process.exit(1);
console.log('\n🎉 All syntax checks passed!');
