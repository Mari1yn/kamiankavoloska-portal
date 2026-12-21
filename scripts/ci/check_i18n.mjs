import fs from 'node:fs';

const html = fs.readFileSync('index.html', 'utf8');
const lines = html.split('\n');

// Scan tr('ua', 'en', 'pl') calls for missing args or leaked Cyrillic in EN/PL
const cyrillicRe = /[А-Яа-яІіЇїЄєҐґ]/;
const trRe = /\btr\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3(?:\s*,\s*(['"`])((?:\\.|(?!\5)[^\\])*)\5)?\s*\)/g;

let totalTr = 0;
let missingPl = [];
let cyrInEn = [];
let cyrInPl = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  let m;
  trRe.lastIndex = 0;
  while ((m = trRe.exec(line)) !== null) {
    totalTr++;
    const ua = m[2] || '';
    const en = m[4] || '';
    const pl = m[6];
    if (pl === undefined) {
      missingPl.push({ line: i + 1, ua: ua.slice(0, 50) });
    } else {
      // Ignore template interpolation ${...} when checking Cyrillic leaks
      const enClean = en.replace(/\$\{[^}]*\}/g, '');
      const plClean = pl.replace(/\$\{[^}]*\}/g, '');
      if (cyrillicRe.test(enClean)) cyrInEn.push({ line: i + 1, en: enClean.slice(0, 60) });
      if (cyrillicRe.test(plClean)) cyrInPl.push({ line: i + 1, pl: plClean.slice(0, 60) });
    }
  }
}

console.log(`🌐 i18n Audit Summary (index.html):`);
console.log(`   Total tr() calls checked: ${totalTr}`);
console.log(`   Missing PL argument:      ${missingPl.length}`);
console.log(`   Cyrillic leaked in EN:    ${cyrInEn.length}`);
console.log(`   Cyrillic leaked in PL:    ${cyrInPl.length}`);

if (missingPl.length) {
  console.log('\n⚠️ Missing PL argument (first 10):');
  missingPl.slice(0, 10).forEach(x => console.log(`   L${x.line}: "${x.ua}"`));
}
if (cyrInEn.length) {
  console.log('\n⚠️ Cyrillic in EN translation (first 10):');
  cyrInEn.slice(0, 10).forEach(x => console.log(`   L${x.line}: "${x.en}"`));
}
if (cyrInPl.length) {
  console.log('\n⚠️ Cyrillic in PL translation (first 10):');
  cyrInPl.slice(0, 10).forEach(x => console.log(`   L${x.line}: "${x.pl}"`));
}

// Write GitHub Step Summary if available
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    '### 🌐 i18n Audit (`index.html`)',
    '| Metric | Count |',
    '|---|---:|',
    `| Total \`tr()\` calls | ${totalTr} |`,
    `| Missing PL | ${missingPl.length} |`,
    `| Cyrillic leaked in EN | ${cyrInEn.length} |`,
    `| Cyrillic leaked in PL | ${cyrInPl.length} |`,
    ''
  ].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
}

// Fail if there are missing PL args (hard structural error)
if (missingPl.length > 0) {
  console.error('\n❌ i18n check failed: some tr() calls are missing the Polish translation argument.');
  process.exit(1);
}
console.log('\n✅ i18n structural check passed!');
