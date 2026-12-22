import fs from 'node:fs';
import path from 'node:path';

const files = ['index.html'];
if (fs.existsSync('assets/js')) {
  for (const fn of fs.readdirSync('assets/js').filter(f => f.endsWith('.js')).sort()) {
    files.push(path.join('assets/js', fn));
  }
}

// Scan tr('ua', 'en', 'pl') calls across index.html and assets/js/*.js
const cyrillicRe = /[А-Яа-яІіЇїЄєҐґ]/;
const trRe = /\btr\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3(?:\s*,\s*(['"`])((?:\\.|(?!\5)[^\\])*)\5)?\s*\)/g;

let totalTr = 0;
let missingPl = [];
let cyrInEn = [];
let cyrInPl = [];

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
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
        missingPl.push({ file, line: i + 1, ua: ua.slice(0, 50) });
      } else {
        const enClean = en.replace(/\$\{[^}]*\}/g, '');
        const plClean = pl.replace(/\$\{[^}]*\}/g, '');
        if (cyrillicRe.test(enClean)) cyrInEn.push({ file, line: i + 1, en: enClean.slice(0, 60) });
        if (cyrillicRe.test(plClean)) cyrInPl.push({ file, line: i + 1, pl: plClean.slice(0, 60) });
      }
    }
  }
}

console.log(`🌐 i18n Audit Summary (${files.length} files: index.html + assets/js/*.js):`);
console.log(`   Total tr() calls checked: ${totalTr}`);
console.log(`   Missing PL argument:      ${missingPl.length}`);
console.log(`   Cyrillic leaked in EN:    ${cyrInEn.length}`);
console.log(`   Cyrillic leaked in PL:    ${cyrInPl.length}`);

if (missingPl.length) {
  console.log('\n⚠️ Missing PL argument (first 10):');
  missingPl.slice(0, 10).forEach(x => console.log(`   ${x.file}:L${x.line}: "${x.ua}"`));
}
if (cyrInEn.length) {
  console.log('\n⚠️ Cyrillic in EN translation (first 10):');
  cyrInEn.slice(0, 10).forEach(x => console.log(`   ${x.file}:L${x.line}: "${x.en}"`));
}
if (cyrInPl.length) {
  console.log('\n⚠️ Cyrillic in PL translation (first 10):');
  cyrInPl.slice(0, 10).forEach(x => console.log(`   ${x.file}:L${x.line}: "${x.pl}"`));
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    `### 🌐 i18n Audit (\`${files.length} files\`)`,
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

if (missingPl.length > 0) {
  console.error('\n❌ i18n check failed: some tr() calls are missing the Polish translation argument.');
  process.exit(1);
}
console.log('\n✅ i18n structural check passed!');
