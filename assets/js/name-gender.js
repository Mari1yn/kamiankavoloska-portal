// ==================== КЛАСИФІКАЦІЯ ЧОЛОВІЧИХ ТА ЖІНОЧИХ ІМЕН (ГАЛИЧИНА 1784–1938) ====================
const MALE_NAMES_ENDING_A = new Set([
  'микола', 'никола', 'николай', 'мікола', 'микула', 'ілля', 'ілія', 'илія', 'іліяш', 'ілляш',
  'лука', 'лукіян', 'лукян', 'микита', 'никита', 'кузьма', 'козьма', 'косма', 'кузма',
  'сава', 'савва', 'савка', 'саватій', 'хома', 'фома', 'тома', 'олекса', 'олексія',
  'ярема', 'єрема', 'єремія', 'ієремія', 'йона', 'іона', 'захарія', 'ісая', 'ісаія',
  'юда', 'іуда', 'ананія', 'азарія', 'варнава', 'сіла', 'сила', 'малахія', 'осія',
  'софонія', 'василько', 'івась', 'гриць', 'мисько', 'костя', 'льоня', 'саша', 'юра',
  'петя', 'вася', 'володя', 'толя', 'коля', 'діма', 'боня', 'андрія', 'єлисея'
]);

const FEMALE_NAMES_NON_A = new Set([
  'любов', 'нінель', 'естер', 'рут', 'юдиф', 'рахель', 'едіт', 'інгрід',
  'адель', 'ніколь', 'етель', 'олів', 'раїс'
]);

function classifyNameGender(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || /^[-–—?0-9]/.test(s) || /мертвонародж|невідом|дитина|немовля|син |дочка /i.test(s)) return '';
  const first = s.split(/[\s,/()]+/)[0] || '';
  if (!first) return '';
  if (MALE_NAMES_ENDING_A.has(first)) return 'M';
  if (FEMALE_NAMES_NON_A.has(first)) return 'F';
  if (first.endsWith('а') || first.endsWith('я')) return 'F';
  return 'M';
}

function getVocabNamesByGender(namesList, gender) {
  const arr = Array.isArray(namesList) ? namesList : [];
  const g = String(gender || '').trim().toUpperCase();
  if (g !== 'M' && g !== 'F') return arr;
  return arr.filter(item => {
    const val = Array.isArray(item) ? item[0] : (typeof item === 'object' && item ? (item.v || item.value || '') : item);
    return classifyNameGender(val) === g;
  });
}

function populateGenderedNameDatalists(namesList) {
  try {
    const ensureList = (id, g) => {
      let dl = document.getElementById(id);
      if (!dl) {
        dl = document.createElement('datalist');
        dl.id = id;
        document.body.appendChild(dl);
      }
      const items = getVocabNamesByGender(namesList, g).slice(0, 120);
      dl.innerHTML = items.map(it => {
        const v = String(Array.isArray(it) ? it[0] : it).replace(/"/g, '&quot;');
        return `<option value="${v}"></option>`;
      }).join('');
    };
    ensureList('dl-male-names', 'M');
    ensureList('dl-female-names', 'F');
  } catch (_) {}
}
