const BASE = (process.env.TARGET_URL || 'https://kamiankavoloska.org').replace(/\/+$/, '');
const UA = 'Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)';

const checks = [
  {
    name: 'Homepage HTML',
    path: '/',
    validate: async (res) => {
      const txt = await res.text();
      if (!txt.includes('kamiankavoloska') && !txt.includes("Кам'янка")) throw new Error('Unexpected HTML body');
      return `${txt.length} bytes`;
    }
  },
  {
    name: 'API /api/stats',
    path: '/api/stats',
    validate: async (res) => {
      const d = await res.json();
      if (!d || typeof d !== 'object') throw new Error('Invalid JSON');
      return `keys=${Object.keys(d).length}`;
    }
  },
  {
    name: 'API /api/search?q=Вовк (married_surnames)',
    path: '/api/search?q=' + encodeURIComponent('Вовк'),
    validate: async (res) => {
      const d = await res.json();
      if (!Array.isArray(d.people) || d.people.length === 0) throw new Error('Empty people results');
      const hasMarriedField = d.people.some(p => 'married_surnames' in p);
      if (!hasMarriedField) throw new Error('married_surnames field missing in /api/search');
      return `people=${d.people.length}, births=${(d.births || []).length}`;
    }
  },
  {
    name: 'API /api/people?surnames=Вовк',
    path: '/api/people?surnames=' + encodeURIComponent('Вовк') + '&page=1',
    validate: async (res) => {
      const d = await res.json();
      if (!Array.isArray(d.items) || d.items.length === 0) throw new Error('Empty people catalog');
      return `total=${d.total}, items=${d.items.length}`;
    }
  },
  {
    name: 'API /api/surnames',
    path: '/api/surnames',
    validate: async (res) => {
      const d = await res.json();
      const arr = Array.isArray(d) ? d : (d.items || d.surnames || []);
      if (!arr.length) throw new Error('Empty surnames catalog');
      return `count=${arr.length}`;
    }
  },
  {
    name: 'API /api/records/pick (death)',
    path: '/api/records/pick?type=death&q=' + encodeURIComponent('Вовк') + '&limit=5',
    validate: async (res) => {
      const d = await res.json();
      if (!d || !Array.isArray(d.items)) throw new Error('Invalid records/pick response');
      return `items=${d.items.length}`;
    }
  }
];

let failed = 0;
console.log(`🔎 Running API Smoke Tests against ${BASE}...\n`);
for (const c of checks) {
  const url = `${BASE}${c.path}`;
  try {
    const t0 = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const info = await c.validate(res);
    console.log(`✅ ${c.name} (${Date.now() - t0}ms) — ${info}`);
  } catch (e) {
    console.error(`❌ ${c.name} FAILED: ${e.message}`);
    failed++;
  }
}

if (failed > 0) {
  console.error(`\n❌ ${failed} smoke test(s) failed!`);
  process.exit(1);
}
console.log('\n🎉 All API smoke tests passed!');
