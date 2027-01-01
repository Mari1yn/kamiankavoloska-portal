// Extracted from functions/api/[[path]].js (Wave 3 modularization, v25.80.0)
// Marriage, birth, death, and grave deduplication rules and merge planner.

import { NAME_SYNONYM_MAP, normPhonetic, parseAgeYears, surnameStem } from './search-phonetics.mjs';
import { evaluateHouseContinuity, expandSurnameGenderForms } from './house-1850.mjs';
import { extractYearSimple, fatherNameFromPatronymic, namesMatch, surnamesMatch } from './family-tree.mjs';

// ============================================================================
// v25.26: Дедуплікація шлюбів (М1-А, М1-Б ±3 р.) та смертей (М2) + пошук повторних шлюбів без народження
// ============================================================================
function normDedupVillage(v) {
  return String(v || '').toLowerCase().replace(/[’`ʼ]/g, "'").replace(/\s+/g, ' ').trim();
}

function stripVillagePrefix(v) {
  const s = normDedupVillage(v);
  const m = s.match(/^(?:кам'янк[аиі]|кам'янці)[\s-]+(.+)$/i);
  if (m && m[1] && !/^волоськ/i.test(m[1].trim())) return m[1].trim();
  return s;
}

function dedupVillagesMatch(a, b) {
  const na = normDedupVillage(a);
  const nb = normDedupVillage(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  return stripVillagePrefix(na) === stripVillagePrefix(nb);
}

function normDedupHouse(h) {
  const s = String(h || '').trim().toLowerCase().replace(/^№\s*/, '').replace(/\s+/g, '');
  if (!s || s === '-' || s === '—' || s === '0') return '';
  return s;
}

function dedupNameStems(name) {
  const raw = String(name || '').toLowerCase().replace(/[’`ʼ]/g, "'").trim();
  if (!raw) return [];
  const variants = new Set([raw]);
  const grp = NAME_SYNONYM_MAP.get(raw);
  if (grp) grp.forEach(v => variants.add(String(v).toLowerCase()));
  const stems = new Set();
  for (const v of variants) {
    const clean = v.replace(/[^а-яіїєґa-z']/gi, '');
    if (!clean) continue;
    if (clean.length <= 3) {
      stems.add(clean);
    } else if (clean.length <= 5) {
      stems.add(clean.slice(0, clean.length - 1));
    } else {
      stems.add(clean.slice(0, Math.min(clean.length - 1, 6)));
      stems.add(clean.slice(0, Math.min(clean.length - 2, 5)));
    }
  }
  return [...stems].filter(s => s.length >= 2);
}

function noteContainsName(noteLower, name) {
  if (!noteLower || !name) return false;
  const stems = dedupNameStems(name);
  for (const st of stems) {
    const esc = st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^а-яіїєґa-z'])${esc}`, 'i');
    if (re.test(noteLower)) return true;
  }
  return false;
}

function noteContainsSurname(noteLower, notePhon, surname) {
  if (!noteLower || !surname) return false;
  const raw = String(surname).toLowerCase().replace(/[’`ʼ]/g, "'").trim();
  const st = surnameStem(raw);
  const candidates = new Set([raw, st].filter(x => x && x.length >= 3));
  for (const c of candidates) {
    const esc = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^а-яіїєґa-z'])${esc}`, 'i');
    if (re.test(noteLower)) return true;
  }
  if (notePhon && st && st.length >= 3) {
    const pst = normPhonetic(st);
    if (pst.length >= 3 && notePhon.includes(pst)) return true;
  }
  return false;
}

function extractMarriageSide(m, role) {
  const isBride = role === 'bride';
  const year = Number(m?.year) || null;
  const age = parseAgeYears(isBride ? m?.bride_age : m?.groom_age);
  const estBy = (year && age !== null && age >= 14 && age <= 85) ? (year - age) : null;
  return {
    role: isBride ? 'bride' : 'groom',
    year,
    name: String((isBride ? m?.bride_name : m?.groom_name) || '').trim(),
    surname: String((isBride ? m?.bride_surname : m?.groom_surname) || '').trim(),
    village: String((isBride ? m?.bride_village : m?.groom_village) || '').trim(),
    house: String((isBride ? m?.bride_house : m?.groom_house) || '').trim(),
    father: String((isBride ? m?.bride_father_name : m?.groom_father_name) || '').trim(),
    motherName: String((isBride ? m?.bride_mother_name : m?.groom_mother_name) || '').trim(),
    motherMaiden: String((isBride ? m?.bride_mother_maiden : m?.groom_mother_maiden) || '').trim(),
    spouseName: String((isBride ? m?.groom_name : m?.bride_name) || '').trim(),
    spouseSurname: String((isBride ? m?.groom_surname : m?.bride_surname) || '').trim(),
    estBy,
  };
}

function dedupAddressMatch(vA, hA, yA, vB, hB, yB) {
  const nhA = normDedupHouse(hA);
  const nhB = normDedupHouse(hB);
  if (!vA || !vB || !nhA || !nhB) return null;
  if (dedupVillagesMatch(vA, vB) && nhA === nhB) {
    return { kind: 'exact', label: `${vB}, буд. №${nhB}` };
  }
  const hc = evaluateHouseContinuity(vA, nhA, yA, vB, nhB, yB);
  if (hc && hc.level === 'exact_or_adjacent') {
    const tag = hc.diff === 0 ? 'точний якір' : `±${hc.diff}`;
    return {
      kind: 'cont1850',
      diff: hc.diff,
      label: `спадковість ~1850: Кам'янка Волоська №${hc.kvHouse} ≈ ${hc.hamlet} №${hc.hamletHouse} (${tag})`,
    };
  }
  return null;
}

function matchMarriagePairRule(a, b) {
  if (!a || !b || a.role !== b.role) return null;
  if (!namesMatch(a.name, b.name) || !surnamesMatch(a.surname, b.surname)) return null;
  const sameYear = a.year && b.year && a.year === b.year;
  const sameSpouse = namesMatch(a.spouseName, b.spouseName) && surnamesMatch(a.spouseSurname, b.spouseSurname);
  if (a.year && b.year) {
    const dy = Math.abs(a.year - b.year);
    if (dy > 35) return null;
    if (sameYear && !sameSpouse) return null;
  }
  // Жорстка перевірка конфлікту батьків (якщо вказані в обох шлюбах — мусять збігатися)
  if (a.father && b.father && !namesMatch(a.father, b.father)) return null;
  if (a.motherMaiden && b.motherMaiden && !surnamesMatch(a.motherMaiden, b.motherMaiden)) return null;
  if (a.motherName && b.motherName && !namesMatch(a.motherName, b.motherName)) return null;

  const hA = normDedupHouse(a.house);
  const hB = normDedupHouse(b.house);
  const sameHouse = !!(hA && hB && hA === hB);
  const vA = normDedupVillage(a.village);
  const vB = normDedupVillage(b.village);
  const sameVillage = !!(vA && vB && dedupVillagesMatch(vA, vB));
  const addrHit = dedupAddressMatch(a.village, hA, a.year, b.village, hB, b.year);
  const hc1850 = (!sameVillage && a.village && b.village) ? evaluateHouseContinuity(a.village, hA, a.year, b.village, hB, b.year) : null;
  const estDiff = (a.estBy !== null && b.estBy !== null) ? Math.abs(a.estBy - b.estBy) : null;

  // Правило М1-А: збіг обох батьків (батько + дівоче матері) + est_by ±5 р. + без конфлікту села
  if (a.father && b.father && a.motherMaiden && b.motherMaiden) {
    if (estDiff !== null && estDiff > 5) return null;
    if (vA && vB && !sameVillage && !sameHouse && !addrHit && !hc1850?.match) return null;
    return {
      rule: 'm1a',
      reason: `Збіг обох батьків (${a.father} і ${a.motherName ? a.motherName + ' ' : ''}${a.motherMaiden})` + (estDiff !== null ? `, нар. ±${estDiff} р.` : ''),
    };
  }

  // Правило М1-Б: те саме село + точний № будинку (або якір ~1850) + est_by ±3 р. + без конфлікту батьків
  if (addrHit && estDiff !== null && estDiff <= 3) {
    return {
      rule: 'm1b',
      reason: `${addrHit.label}, нар. ±${estDiff} р. (без конфлікту батьків)`,
    };
  }

  return null;
}

async function findExtraMarriagesWithoutBirth(db, m0, { entryType, role, canonicalPerson }) {
  if (!m0) return [];
  let inferredRole = null;
  if (entryType === 'marriage' && (role === 'groom' || role === 'bride')) {
    inferredRole = role;
  } else if (canonicalPerson) {
    const gMatch = namesMatch(m0.groom_name, canonicalPerson.name) && surnamesMatch(m0.groom_surname, canonicalPerson.surname);
    const bMatch = namesMatch(m0.bride_name, canonicalPerson.name) && surnamesMatch(m0.bride_surname, canonicalPerson.surname);
    if (bMatch && !gMatch) inferredRole = 'bride';
    else if (gMatch && !bMatch) inferredRole = 'groom';
    else if (canonicalPerson.gender === 'F') inferredRole = 'bride';
    else if (canonicalPerson.gender === 'M') inferredRole = 'groom';
  }
  if (!inferredRole) return [];

  const side0 = extractMarriageSide(m0, inferredRole);
  if (side0.estBy === null && canonicalPerson?.birth_year) side0.estBy = Number(canonicalPerson.birth_year);
  if (!side0.name || !side0.surname) return [];
  const hasParents = !!(side0.father && side0.motherMaiden);
  const hasAddrAge = !!(normDedupVillage(side0.village) && normDedupHouse(side0.house) && side0.estBy !== null);
  if (!hasParents && !hasAddrAge) return [];

  const stem = surnameStem(side0.surname);
  const prefix = (stem.length >= 3 ? stem.slice(0, Math.min(stem.length, 4)) : side0.surname.slice(0, 3));
  if (!prefix) return [];

  const surCol = inferredRole === 'bride' ? 'bride_surname' : 'groom_surname';
  const pLow = prefix.toLowerCase();
  const pCap = pLow.charAt(0).toUpperCase() + pLow.slice(1);
  const pUp = pLow.toUpperCase();
  const y0 = Number(m0.year) || null;
  const rows = y0
    ? await db.prepare(
        `SELECT * FROM marriages WHERE id != ? AND year >= ? AND year <= ? AND (${surCol} LIKE ? OR ${surCol} LIKE ? OR ${surCol} LIKE ?) ORDER BY year ASC LIMIT 400`
      ).bind(String(m0.id), y0 - 35, y0 + 35, `${pCap}%`, `${pLow}%`, `${pUp}%`).all().then(r => r.results || []).catch(() => [])
    : await db.prepare(
        `SELECT * FROM marriages WHERE id != ? AND (${surCol} LIKE ? OR ${surCol} LIKE ? OR ${surCol} LIKE ?) ORDER BY year ASC LIMIT 400`
      ).bind(String(m0.id), `${pCap}%`, `${pLow}%`, `${pUp}%`).all().then(r => r.results || []).catch(() => []);

  const out = [];
  for (const cand of rows) {
    const sideC = extractMarriageSide(cand, inferredRole);
    const hit = matchMarriagePairRule(side0, sideC);
    if (hit) out.push(cand);
  }
  return out;
}

function isPlaceholderPersonName(name) {
  const s = String(name || '').toLowerCase().trim();
  if (!s || s.length < 2) return true;
  if (/^[-—?.\s]+$/.test(s)) return true;
  if (/(мертвонар|невідом|безімен|невизнач|nn\b|n\.n\.|stillborn|nieznan)/i.test(s)) return true;
  return false;
}

function isTwinNote(note) {
  return /(близн|двійн|gemell|twin|bliźni)/i.test(String(note || ''));
}

function isFullDateStr(d) {
  const s = String(d || '').trim();
  return /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(s) || /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function normFullDateStr(d) {
  const s = String(d || '').trim();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[3]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return '';
}

function parseExactDateObj(d) {
  const norm = normFullDateStr(d);
  if (!norm) return null;
  const [dd, mm, yyyy] = norm.split('.').map(Number);
  if (!dd || !mm || !yyyy || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return { d: dd, m: mm, y: yyyy, ms: Date.UTC(yyyy, mm - 1, dd), norm };
}

function parseAgeDaysRange(ageStr) {
  const s = String(ageStr || '').trim().toLowerCase().replace(/,/g, '.');
  if (!s) return null;
  let m = s.match(/(\d+(?:\.\d+)?)\s*(?:год|годин|godz|h\b)/);
  if (m) return [0, 10];
  m = s.match(/(\d+(?:\.\d+)?)\s*(?:дн|день|дні|днів|dni|d\.)/);
  if (m) {
    const d = parseFloat(m[1]);
    return [Math.max(0, d - 10), d + 10];
  }
  m = s.match(/(\d+(?:\.\d+)?)\s*(?:тиж|нед|tyg)/);
  if (m) {
    const d = parseFloat(m[1]) * 7;
    return [Math.max(0, d - 15), d + 15];
  }
  m = s.match(/(\d+(?:\.\d+)?)\s*(?:міс|м\.|mies)/);
  if (m) {
    const d = parseFloat(m[1]) * 30.44;
    return [Math.max(0, d - 45), d + 45];
  }
  const yrs = parseAgeYears(s);
  if (yrs !== null && yrs < 2.5) {
    const d = yrs * 365.25;
    return [Math.max(0, d - 140), d + 140];
  }
  return null;
}

function infantDateAgeCompatible(birthDateStr, deathDateStr, ageStr) {
  const bd = parseExactDateObj(birthDateStr);
  const dd = parseExactDateObj(deathDateStr);
  if (!bd || !dd) return true;
  const diffDays = Math.round((dd.ms - bd.ms) / 86400000);
  if (diffDays < -2) return false;
  const rng = parseAgeDaysRange(ageStr);
  if (rng) {
    return diffDays >= rng[0] && diffDays <= rng[1];
  }
  return true;
}

function extractBirthDateFromNote(note) {
  const raw = String(note || '').trim();
  if (!raw) return '';
  const m = raw.match(/(?:нар\.?|народж\.?|ur\.?|urodz\.?|nat\.?)\s*(\d{1,2}\.\d{1,2}\.(?:1[789]\d{2}|20[0-2]\d))/i);
  return m ? normFullDateStr(m[1]) : '';
}

const GENITIVE_NAME_MAP = {
  'миколи': ['микола', 'николай'],
  'николая': ['микола', 'николай'],
  'івана': ['іван', 'йоан'],
  'йоана': ['іван', 'йоан'],
  'василя': ['василь', 'василій'],
  'григорія': ['григорій', 'гриць'],
  'гриня': ['григорій', 'гриць'],
  'гриця': ['григорій', 'гриць'],
  'стефана': ['стефан', 'степан'],
  'степана': ['степан', 'стефан'],
  'федора': ['федір', 'теодор'],
  'теодора': ['теодор', 'федір'],
  'пелипа': ['пилип', 'філіп'],
  'пилипа': ['пилип', 'філіп'],
  'петра': ['петро'],
  'павла': ['павло'],
  'дмитра': ['дмитро'],
  'михайла': ['михайло', 'михаїл'],
  'михаїла': ['михайло', 'михаїл'],
  'олекси': ['олекса', 'олексій'],
  'олексія': ['олексій', 'олекса'],
  'юрія': ['юрій', 'георгій'],
  'георгія': ['георгій', 'юрій'],
  'якова': ['яків', 'якуб'],
  'якуба': ['яків', 'якуб'],
  'симеона': ['семен', 'симеон'],
  'семена': ['семен', 'симеон'],
  'антона': ['антон', 'антоній'],
  'антонія': ['антоній', 'антон'],
  'андрія': ['андрій'],
  'ілька': ['ілля', 'ілько'],
  'іллі': ['ілля', 'ілько'],
  'тимофія': ['тимофій', 'тимко'],
  'тимка': ['тимофій', 'тимко'],
  'осипа': ['йосип', 'осип', 'йосиф'],
  'йосифа': ['йосиф', 'йосип', 'осип'],
  'йосипа': ['йосип', 'йосиф', 'осип'],
  'данила': ['данило'],
  'луки': ['лука'],
  'лукаша': ['лукаш', 'лука'],
  'матвія': ['матвій', 'матей'],
  'матея': ['матей', 'матвій'],
  'костянтина': ['костянтин', 'кость'],
  'костя': ['костянтин', 'кость'],
  'прокопа': ['прокіп', 'прокопій'],
  'максима': ['максим'],
  'романя': ['роман'],
  'романа': ['роман'],
  'євдокії': ['євдокія', 'явдоха'],
  'явдохи': ['євдокія', 'явдоха'],
  'марії': ['марія', 'марина'],
  'анни': ['анна', 'ганна'],
  'ганни': ['ганна', 'анна'],
  'катерини': ['катерина'],
  'параскевії': ['параскева', 'параска', 'параскевія'],
  'параскеви': ['параскева', 'параска', 'параскевія'],
  'параски': ['параска', 'параскева'],
  'анастасії': ['анастасія', 'настасія'],
  'настасії': ['настасія', 'анастасія'],
  'насті': ['анастасія', 'настасія'],
  'тетяни': ['тетяна', 'татіана'],
  'ксенії': ['ксенія', 'оксана'],
  'оксани': ['оксана', 'ксенія'],
  'пелагії': ['пелагія', 'палагна'],
  'палагни': ['палагна', 'пелагія'],
  'софії': ['софія'],
  'агафії': ['агафія', 'гафія'],
  'гафії': ['гафія', 'агафія'],
  'єлени': ['олена', 'єлена'],
  'олени': ['олена', 'єлена'],
  'ірини': ['ірина', 'ярина'],
  'ярини': ['ярина', 'ірина'],
  'варвари': ['варвара'],
  'єфросинії': ['єфросинія', 'фросина'],
  'марта': ['марта'],
  'марти': ['марта'],
  'юстини': ['юстина'],
  'теклі': ['текля'],
  'меланії': ['меланія'],
  'розалії': ['розалія'],
  'єви': ['єва'],
  'вікторії': ['вікторія'],
  'стефанії': ['стефанія'],
  'ольги': ['ольга'],
};

function noteParentNamesMatch(noteTok, birthParentName) {
  const rawNote = String(noteTok || '').trim();
  const rawBirth = String(birthParentName || '').trim();
  if (!rawNote || !rawBirth) return false;
  if (namesMatch(rawNote, rawBirth)) return true;
  const lo = rawNote.toLowerCase().replace(/[’`ʼ]/g, "'");
  const cands = new Set();
  if (GENITIVE_NAME_MAP[lo]) {
    for (const c of GENITIVE_NAME_MAP[lo]) cands.add(c);
  }
  if (lo.length >= 4) {
    if (lo.endsWith('ії')) cands.add(lo.slice(0, -2) + 'ія');
    if (lo.endsWith('ія')) cands.add(lo.slice(0, -2) + 'ій');
    if (lo.endsWith('ї')) cands.add(lo.slice(0, -1) + 'я');
    if (lo.endsWith('а')) {
      cands.add(lo.slice(0, -1));
      cands.add(lo.slice(0, -1) + 'о');
    }
    if (lo.endsWith('я')) {
      cands.add(lo.slice(0, -1) + 'ь');
      cands.add(lo.slice(0, -1) + 'й');
    }
    if (lo.endsWith('и')) {
      cands.add(lo.slice(0, -1) + 'а');
    }
    if (lo.endsWith('і')) {
      cands.add(lo.slice(0, -1) + 'я');
      cands.add(lo.slice(0, -1) + 'а');
    }
  }
  for (const c of cands) {
    if (namesMatch(c, rawBirth)) return true;
  }
  return false;
}

function parseParentsFromDeathNote(note) {
  const raw = String(note || '').trim();
  if (!raw) return { father: '', mother: '', illeg: false };
  const cleanTok = (t) => String(t || '').replace(/[.,;:()\[\]«»"']/g, '').trim();
  const NON_PARENT_RE = /^(?:позашлюбн|невідом|вдов|дружин|чоловік|гол[ео]|липн|помл|бобр|бишк|стар|кам['’ʼ]?ян|крив|миляв|буд[иа]|пільц|берез|круш|рав[аи]|магер|жовк)/i;
  // Позашлюбний син / дочка / дитина [Матері]
  let m = raw.match(/(?:позашлюбн(?:ий|а)\s+(?:син|дочка|донька|дитина|с\.|д\.))\s+([А-ЯІЇЄҐ][а-яіїєґ'’ʼ-]{2,})/i);
  if (m) {
    const mTok = cleanTok(m[1]);
    if (!NON_PARENT_RE.test(mTok)) return { father: '', mother: mTok, illeg: true };
  }
  // Син / дочка / донька / с. / д. [Батька] і/та [Матері]
  m = raw.match(/(?:^|[;,.\s])(?:син|дочка|донька|с\.|д\.)\s+([А-ЯІЇЄҐ][а-яіїєґ'’ʼ-]{2,})(?:\s+(?:і|та)\s+([А-ЯІЇЄҐ][а-яіїєґ'’ʼ-]{2,}))?/i);
  if (m) {
    const fTok = cleanTok(m[1]);
    if (!NON_PARENT_RE.test(fTok)) {
      const mTok = m[2] ? cleanTok(m[2]) : '';
      return { father: fTok, mother: NON_PARENT_RE.test(mTok) ? '' : mTok, illeg: false };
    }
  }
  return { father: '', mother: '', illeg: false };
}

function parseSpouseFromEventDesc(desc, metaJson) {
  let spouseName = '';
  let spouseSurname = '';
  let spousePersonId = 0;
  if (metaJson) {
    try {
      const meta = JSON.parse(metaJson);
      spousePersonId = Number(meta?.spouse_person_id || 0);
      if (meta?.spouse_surname) spouseSurname = String(meta.spouse_surname).trim();
      if (meta?.spouse_name) {
        const parts = String(meta.spouse_name).trim().split(/\s+/);
        spouseName = parts[0] || '';
        if (!spouseSurname && parts.length >= 2) spouseSurname = parts.slice(1).join(' ');
      }
    } catch (_) {}
  }
  if (!spouseName && !spouseSurname && desc) {
    const m = String(desc).match(/(?:подружжя|чоловік|дружина|шлюб\s+з)\s*[:\s]+([^;(]+)/i);
    if (m && m[1]) {
      const parts = m[1].trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        spouseName = parts[0];
        spouseSurname = parts[parts.length - 1];
      } else if (parts.length === 1) {
        spouseSurname = parts[0];
      }
    }
  }
  return { spouseName, spouseSurname, spousePersonId };
}

function allPersonSurnamesList(p) {
  const out = [];
  const push = (v) => {
    const s = String(v || '').trim();
    if (s && s.length >= 2) out.push(s);
  };
  push(p?.surname);
  push(p?.maiden_surname);
  for (const field of [p?.married_surnames, p?.alt_surnames]) {
    for (const part of String(field || '').split(/[,;]+/)) push(part);
  }
  return [...new Set(out)];
}


async function planMarriageDeathDedup(db, {
  enableB0 = false,
  enableD1 = false,
  enableD2 = false,
  enableM1A = true,
  enableM1B = true,
  enableM3 = false,
  enableB1 = false,
  enableB2 = false,
  enableB1N = false,
  enableM2 = true,
  enableE1 = false,
  enableE2 = false,
  enableG2 = false,
  enableG1 = false,
  enableCM1 = false,
} = {}) {
  const b0 = [];
  const d1 = [];
  const d2 = [];
  const m1a = [];
  const m1b = [];
  const m3 = [];
  const b1 = [];
  const b2 = [];
  const b1n = [];
  const m2 = [];
  const e1 = [];
  const e2 = [];
  const g2 = [];
  const g1 = [];
  const cm1 = [];
  const redirectMap = new Map();

  const resolveRedirect = (pid) => {
    let cur = Number(pid);
    const seen = new Set();
    while (redirectMap.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = redirectMap.get(cur);
    }
    return cur;
  };

  // Завантажуємо person_sources та ручні блокування (person_source_blocks), щоб ніколи не зливати роз'єднані модератором картки
  const [allSrcRows, blockRows] = await Promise.all([
    db.prepare(`SELECT person_id, entry_type, entry_id, source FROM person_sources WHERE status = 'approved'`).all().then(r => r.results || []),
    db.prepare(`SELECT person_id, entry_type, entry_id FROM person_source_blocks`).all().then(r => r.results || []).catch(() => []),
  ]);
  const pTypes = new Map(); // pid -> Set(entry_type)
  const pSrcCnt = new Map(); // pid -> count
  const pSrcKeys = new Map(); // pid -> Set("entry_type:entry_id")
  const pManualSplitTypes = new Map(); // pid -> Set(entry_type)
  for (const r of allSrcRows) {
    const pid = Number(r.person_id);
    let s = pTypes.get(pid);
    if (!s) { s = new Set(); pTypes.set(pid, s); }
    s.add(r.entry_type);
    pSrcCnt.set(pid, (pSrcCnt.get(pid) || 0) + 1);
    let sk = pSrcKeys.get(pid);
    if (!sk) { sk = new Set(); pSrcKeys.set(pid, sk); }
    sk.add(`${r.entry_type}:${r.entry_id}`);
    if (r.source === 'manual_split') {
      let ms = pManualSplitTypes.get(pid);
      if (!ms) { ms = new Set(); pManualSplitTypes.set(pid, ms); }
      ms.add(r.entry_type);
    }
  }
  const blockedByPid = new Map(); // pid -> Set("entry_type:entry_id")
  for (const b of blockRows) {
    const pid = Number(b.person_id);
    let set = blockedByPid.get(pid);
    if (!set) { set = new Set(); blockedByPid.set(pid, set); }
    set.add(`${b.entry_type}:${b.entry_id}`);
  }
  const isMergeBlocked = (pidA, pidB) => {
    const blkA = blockedByPid.get(pidA);
    const srcB = pSrcKeys.get(pidB);
    if (blkA && srcB) {
      for (const k of srcB) if (blkA.has(k)) return true;
    }
    const blkB = blockedByPid.get(pidB);
    const srcA = pSrcKeys.get(pidA);
    if (blkB && srcA) {
      for (const k of srcA) if (blkB.has(k)) return true;
    }
    // Не зливати назад картки, де одна була вручну відокремлена (manual_split) по тому самому типу події
    const msA = pManualSplitTypes.get(pidA);
    const tB = pTypes.get(pidB);
    if (msA && tB) {
      for (const et of msA) if (tB.has(et)) return true;
    }
    const msB = pManualSplitTypes.get(pidB);
    const tA = pTypes.get(pidA);
    if (msB && tA) {
      for (const et of msB) if (tA.has(et)) return true;
    }
    return false;
  };

  const scheduleMerge = (arr, op) => {
    const rSrc = resolveRedirect(op.source_id);
    const rTgt = resolveRedirect(op.target_id);
    if (!rSrc || !rTgt || rSrc === rTgt) return false;
    if (isMergeBlocked(rSrc, rTgt)) return false;
    redirectMap.set(rSrc, rTgt);
    arr.push({ ...op, source_id: rSrc, target_id: rTgt });
    return true;
  };
  const hasType = (pid, t) => !!(pTypes.get(Number(pid))?.has(t));
  const srcCount = (pid) => pSrcCnt.get(Number(pid)) || 0;

  // --- B0: Точні дублі народжень ---
  if (enableB0) {
    const rows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname,
             b.id AS birth_id, b.birth_date, b.year, b.name AS b_name, b.surname AS b_surname,
             b.village, b.house, b.father_name, b.mother_name, b.mother_maiden, b.note
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN births b ON b.id = ps.entry_id
      WHERE ps.entry_type = 'birth' AND ps.status = 'approved'
        AND p.status != 'merged'
        AND b.birth_date IS NOT NULL AND LENGTH(TRIM(b.birth_date)) >= 8
    `).all().then(r => r.results || []);

    const groups = new Map();
    for (const r of rows) {
      const name = String(r.b_name || r.p_name || '').trim();
      const sur = String(r.b_surname || r.p_surname || '').trim();
      const bd = String(r.birth_date || '').trim();
      const vill = stripVillagePrefix(r.village);
      const house = normDedupHouse(r.house);
      if (isPlaceholderPersonName(name) || !sur || !isFullDateStr(bd) || !vill || !house) continue;
      if (isTwinNote(r.note)) continue;
      const key = `${bd}|${vill}|${house}|${normPhonetic(surnameStem(sur)).slice(0, 4)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...r, _name: name, _sur: sur, _bd: bd, _house: house, _cnt: srcCount(r.person_id) });
    }

    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const byPid = new Map();
      for (const it of list) { if (!byPid.has(Number(it.person_id))) byPid.set(Number(it.person_id), it); }
      const uniq = [...byPid.values()];
      if (uniq.length < 2) continue;
      uniq.sort((a, b) => (b._cnt - a._cnt) || (Number(a.person_id) - Number(b.person_id)));
      for (let i = 0; i < uniq.length; i++) {
        for (let j = i + 1; j < uniq.length; j++) {
          const A = uniq[i], B = uniq[j];
          if (!namesMatch(A._name, B._name) || !surnamesMatch(A._sur, B._sur)) continue;
          if (A.father_name && B.father_name && !namesMatch(A.father_name, B.father_name)) continue;
          if (A.mother_maiden && B.mother_maiden && !surnamesMatch(A.mother_maiden, B.mother_maiden)) continue;
          if (A.mother_name && B.mother_name && !namesMatch(A.mother_name, B.mother_name)) continue;
          scheduleMerge(b0, {
            rule: 'b0',
            source_id: Number(B.person_id),
            target_id: Number(A.person_id),
            reason: `Ідентична дата нар. ${A._bd}, ${A.village}, буд. №${A._house}` + (A.father_name ? ` (батько ${A.father_name})` : ''),
            label: `${A._name} ${A._sur} (#${B.person_id} → #${A.person_id} нар. ${A._bd})`,
            source_info: `нар. ${B._bd}, ${B.village} №${B._house}`,
            target_info: `нар. ${A._bd}, ${A.village} №${A._house}`,
          });
        }
      }
    }
  }

  // --- D1: Точні дублі за датою смерті та будинком ---
  if (enableD1) {
    const rows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
             d.id AS death_id, d.death_date, d.year AS death_year, d.name AS d_name, d.surname AS d_surname,
             d.village, d.house, d.age, d.note
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN deaths d ON d.id = ps.entry_id
      WHERE ps.entry_type = 'death' AND ps.status = 'approved'
        AND p.status != 'merged'
        AND d.death_date IS NOT NULL AND LENGTH(TRIM(d.death_date)) >= 8
    `).all().then(r => r.results || []);

    const groups = new Map();
    for (const r of rows) {
      const name = String(r.d_name || r.p_name || '').trim();
      const sur = String(r.d_surname || r.p_surname || '').trim();
      const dd = String(r.death_date || '').trim();
      const vill = stripVillagePrefix(r.village);
      const house = normDedupHouse(r.house);
      if (isPlaceholderPersonName(name) || !sur || !isFullDateStr(dd) || !vill || !house) continue;
      if (isTwinNote(r.note)) continue;
      const key = `${dd}|${vill}|${house}|${normPhonetic(surnameStem(sur)).slice(0, 4)}`;
      if (!groups.has(key)) groups.set(key, []);
      const pid = Number(r.person_id);
      groups.get(key).push({
        ...r, _name: name, _sur: sur, _dd: dd, _house: house,
        _hb: hasType(pid, 'birth') ? 1 : 0,
        _hm: hasType(pid, 'marriage') ? 1 : 0,
        _cnt: srcCount(pid),
      });
    }

    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const byPid = new Map();
      for (const it of list) {
        const pid = resolveRedirect(Number(it.person_id));
        if (!byPid.has(pid)) byPid.set(pid, { ...it, person_id: pid });
      }
      const uniq = [...byPid.values()];
      if (uniq.length < 2) continue;
      uniq.sort((a, b) => (b._hb - a._hb) || (b._hm - a._hm) || (b._cnt - a._cnt) || (a.person_id - b.person_id));
      for (let i = 0; i < uniq.length; i++) {
        for (let j = i + 1; j < uniq.length; j++) {
          const A = uniq[i], B = uniq[j];
          if (!namesMatch(A._name, B._name) || !surnamesMatch(A._sur, B._sur)) continue;
          if (A._hb && B._hb && A.p_birth_year && B.p_birth_year && Math.abs(Number(A.p_birth_year) - Number(B.p_birth_year)) > 3) continue;
          scheduleMerge(d1, {
            rule: 'd1',
            source_id: B.person_id,
            target_id: A.person_id,
            reason: `Точна дата смерті ${A._dd}, ${A.village}, буд. №${A._house}`,
            label: `${A._name} ${A._sur} (#${B.person_id} → #${A.person_id} см. ${A._dd})`,
            source_info: `см. ${B._dd}, ${B.village} №${B._house}`,
            target_info: `см. ${A._dd}, ${A.village} №${A._house}`,
          });
        }
      }
    }
  }

  // --- М1-А та М1-Б (шлюбні картки без народження) ---
  if (enableM1A || enableM1B) {
    const mRows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
             p.village AS p_village, p.house AS p_house,
             ps.entry_id AS marriage_id, ps.entry_role AS source_role,
             m.year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
             m.groom_father_name, m.groom_mother_name, m.groom_mother_maiden,
             m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house,
             m.bride_father_name, m.bride_mother_name, m.bride_mother_maiden
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      JOIN marriages m ON m.id = ps.entry_id
      WHERE ps.entry_type = 'marriage' AND ps.status = 'approved'
        AND p.status != 'merged'
    `).all().then(r => r.results || []);

    const byPerson = new Map();
    for (const r of mRows) {
      if (hasType(r.person_id, 'birth')) continue;
      const pid = resolveRedirect(Number(r.person_id));
      const role = r.source_role === 'bride' ? 'bride' : 'groom';
      const side = extractMarriageSide(r, role);
      if (!side.name) side.name = String(r.p_name || '').trim();
      if (!side.surname) side.surname = String(r.p_surname || '').trim();
      if (!side.village) side.village = String(r.p_village || '').trim();
      if (!side.house) side.house = String(r.p_house || '').trim();
      if (side.estBy === null && r.p_birth_year) side.estBy = Number(r.p_birth_year);
      side.personId = pid;
      side.marriageId = String(r.marriage_id);
      if (!byPerson.has(pid)) byPerson.set(pid, []);
      byPerson.get(pid).push(side);
    }

    const buckets = new Map();
    for (const [pid, sides] of byPerson.entries()) {
      sides.sort((a, b) => (a.year || 9999) - (b.year || 9999));
      const rep = sides[0];
      if (isPlaceholderPersonName(rep.name) || !rep.surname) continue;
      const key = `${rep.role}|${normPhonetic(surnameStem(rep.surname)).slice(0, 3)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ pid, sides, rep });
    }

    const plannedPairs = [];
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const A = list[i], B = list[j];
          let bestHit = null;
          for (const sa of A.sides) {
            for (const sb of B.sides) {
              const hit = matchMarriagePairRule(sa, sb);
              if (hit && (!bestHit || (bestHit.rule === 'm1b' && hit.rule === 'm1a'))) {
                bestHit = { ...hit, sa, sb };
              }
            }
          }
          if (!bestHit) continue;
          if (bestHit.rule === 'm1a' && !enableM1A) continue;
          if (bestHit.rule === 'm1b' && !enableM1B) continue;
          const yA = A.rep.year || 9999, yB = B.rep.year || 9999;
          const [tgt, src] = (yA < yB || (yA === yB && A.pid < B.pid)) ? [A, B] : [B, A];
          plannedPairs.push({
            rule: bestHit.rule,
            source_id: src.pid,
            target_id: tgt.pid,
            reason: bestHit.reason,
            label: `${tgt.rep.name} ${tgt.rep.surname} (#${src.pid} шл. ${src.rep.year || '?'} → #${tgt.pid} шл. ${tgt.rep.year || '?'})`,
            source_info: `шл. ${src.rep.year || '?'} (${src.rep.spouseName} ${src.rep.spouseSurname})`.trim(),
            target_info: `шл. ${tgt.rep.year || '?'} (${tgt.rep.spouseName} ${tgt.rep.spouseSurname})`.trim(),
          });
        }
      }
    }
    plannedPairs.sort((a, b) => (a.rule === b.rule ? a.target_id - b.target_id : (a.rule === 'm1a' ? -1 : 1)));
    for (const op of plannedPairs) scheduleMerge(op.rule === 'm1a' ? m1a : m1b, op);
  }

  // --- Індекс народжень для M3, B1, B2, B1N ---
  if (enableM3 || enableB1 || enableB2 || enableB1N) {
    const [birthRows, deathEvYearRows, birthEvDateRows] = await Promise.all([
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.death_year AS p_death_year,
               b.year AS b_year, b.birth_date, b.name AS b_name, b.surname AS b_surname,
               b.village, b.house, b.father_name, b.mother_name, b.mother_maiden
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN births b ON b.id = ps.entry_id
        WHERE ps.entry_type = 'birth' AND ps.status = 'approved'
          AND p.status != 'merged' AND b.year IS NOT NULL
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT person_id, MIN(event_year) AS min_dy
        FROM person_events
        WHERE event_type = 'death' AND status = 'approved' AND event_year IS NOT NULL
        GROUP BY person_id
      `).all().then(r => r.results || []).catch(() => []),
      db.prepare(`
        SELECT person_id, event_date
        FROM person_events
        WHERE event_type IN ('birth', 'marriage_birth_note') AND status = 'approved'
          AND LENGTH(TRIM(COALESCE(event_date, ''))) >= 8
      `).all().then(r => r.results || []).catch(() => []),
    ]);
    const evDeathYearByPid = new Map();
    for (const r of deathEvYearRows) evDeathYearByPid.set(Number(r.person_id), Number(r.min_dy));
    const evBirthDateByPid = new Map();
    for (const r of birthEvDateRows) {
      const nd = normFullDateStr(r.event_date);
      if (nd && !evBirthDateByPid.has(Number(r.person_id))) evBirthDateByPid.set(Number(r.person_id), nd);
    }

    const birthsByKey = new Map();
    for (const r of birthRows) {
      const rawPid = Number(r.person_id);
      const pid = resolveRedirect(rawPid);
      const name = String(r.b_name || r.p_name || '').trim();
      const sur = String(r.b_surname || r.p_surname || '').trim();
      if (isPlaceholderPersonName(name) || !sur) continue;
      const item = {
        pid, name, surname: sur, year: Number(r.b_year),
        birthDate: String(r.birth_date || '').trim(),
        village: String(r.village || '').trim(),
        house: normDedupHouse(r.house),
        father: String(r.father_name || '').trim(),
        motherName: String(r.mother_name || '').trim(),
        motherMaiden: String(r.mother_maiden || '').trim(),
        hasMarriage: hasType(rawPid, 'marriage'),
        hasDeath: hasType(rawPid, 'death'),
        deathYear: (r.p_death_year ? Number(r.p_death_year) : (evDeathYearByPid.get(rawPid) || null)),
      };
      const k = normPhonetic(surnameStem(sur)).slice(0, 3);
      if (!k) continue;
      if (!birthsByKey.has(k)) birthsByKey.set(k, []);
      birthsByKey.get(k).push(item);
    }

    // --- M3 ---
    if (enableM3) {
      const mOnlyRows = await db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               ps.entry_role AS source_role,
               m.year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
               m.groom_father_name, m.groom_mother_name, m.groom_mother_maiden,
               m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house,
               m.bride_father_name, m.bride_mother_name, m.bride_mother_maiden, m.note AS m_note
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN marriages m ON m.id = ps.entry_id
        WHERE ps.entry_type = 'marriage' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []);

      const usedBirthForM3 = new Set();
      const seenM3Src = new Set();
      for (const r of mOnlyRows) {
        if (hasType(r.person_id, 'birth')) continue;
        const srcPid = resolveRedirect(Number(r.person_id));
        if (seenM3Src.has(srcPid)) continue;
        const role = r.source_role === 'bride' ? 'bride' : 'groom';
        const side = extractMarriageSide(r, role);
        if (!side.name) side.name = String(r.p_name || '').trim();
        if (!side.surname) side.surname = String(r.p_surname || '').trim();
        if (side.estBy === null && r.p_birth_year) side.estBy = Number(r.p_birth_year);
        if (isPlaceholderPersonName(side.name) || !side.surname || !side.year) continue;

        const cands = birthsByKey.get(normPhonetic(surnameStem(side.surname)).slice(0, 3)) || [];
        const sHouse = normDedupHouse(side.house);
        const hits = new Map();
        for (const b of cands) {
          if (b.hasMarriage || b.pid === srcPid) continue;
          if (b.deathYear && side.year && b.deathYear < side.year) continue;
          if (!namesMatch(side.name, b.name) || !surnamesMatch(side.surname, b.surname)) continue;
          const ageAtM = side.year - b.year;
          if (ageAtM < 14 || ageAtM > 75) continue;
          if (side.father && b.father && !namesMatch(side.father, b.father)) continue;
          if (side.motherMaiden && b.motherMaiden && !surnamesMatch(side.motherMaiden, b.motherMaiden)) continue;
          if (side.motherName && b.motherName && !namesMatch(side.motherName, b.motherName)) continue;

          const estDiff = side.estBy !== null ? Math.abs(side.estBy - b.year) : null;
          const sameVill = !!(side.village && b.village && dedupVillagesMatch(side.village, b.village));
          const sameHouse = !!(sHouse && b.house && sHouse === b.house);
          const addrHit = dedupAddressMatch(side.village, sHouse, side.year, b.village, b.house, b.year);
          const hc1850 = (!sameVill && side.village && b.village) ? evaluateHouseContinuity(side.village, sHouse, side.year, b.village, b.house, b.year) : null;
          const bothParents = !!(side.father && b.father && side.motherMaiden && b.motherMaiden);

          const mExactBd = evBirthDateByPid.get(Number(r.person_id)) || extractBirthDateFromNote(r.m_note);
          const bNormBd = normFullDateStr(b.birthDate);
          const exactBirthDateHit = !!(mExactBd && bNormBd && mExactBd === bNormBd);
          let reason = '';
          if (exactBirthDateHit) {
            reason = `Точна дата нар. ${bNormBd} (примітка/подія шлюбу)`;
          } else if (bothParents && (estDiff === null || estDiff <= 5) && (!side.village || !b.village || sameVill || sameHouse || !!addrHit || !!hc1850?.match)) {
            reason = `Збіг обох батьків (${b.father} і ${b.motherName ? b.motherName + ' ' : ''}${b.motherMaiden})` + (estDiff !== null ? `, нар. ±${estDiff} р.` : '');
          } else if (addrHit && estDiff !== null && estDiff <= 2) {
            reason = `${addrHit.label}, нар. ±${estDiff} р. (без конфлікту батьків)`;
          } else continue;
          if (!hits.has(b.pid)) hits.set(b.pid, { b, reason });
        }
        if (hits.size !== 1) continue;
        const [[tgtPid, info]] = hits.entries();
        if (usedBirthForM3.has(tgtPid)) continue;
        seenM3Src.add(srcPid);
        usedBirthForM3.add(tgtPid);
        scheduleMerge(m3, {
          rule: 'm3',
          source_id: srcPid,
          target_id: tgtPid,
          reason: info.reason,
          label: `${info.b.name} ${info.b.surname} (#${srcPid} шл. ${side.year} → #${tgtPid} нар. ${info.b.birthDate || info.b.year})`,
          source_info: `шл. ${side.year} (${side.spouseName} ${side.spouseSurname})`.trim(),
          target_info: `нар. ${info.b.birthDate || info.b.year}, ${info.b.village}`,
        });
      }
    }

    // --- B1, B2 та B1N (смерть → народження з урахуванням батьків із примітки смерті) ---
    if (enableB1 || enableB2 || enableB1N) {
      const dOnlyRows = await db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village, d.house, d.note AS d_note
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []);

      const usedBirthForDeath = new Set();
      if (enableB1 || enableB2) {
        for (const d of dOnlyRows) {
          if (hasType(d.person_id, 'birth') || hasType(d.person_id, 'marriage')) continue;
          const srcPid = resolveRedirect(Number(d.person_id));
          const dName = String(d.d_name || d.p_name || '').trim();
          const dSur = String(d.d_surname || d.p_surname || '').trim();
          const dYear = Number(d.death_year) || null;
          const dVill = String(d.village || '').trim();
          const dHouse = normDedupHouse(d.house);
          if (isPlaceholderPersonName(dName) || !dSur || !dYear || !dVill || !dHouse) continue;
          const dAge = parseAgeYears(d.d_age);
          const dEstBy = dAge !== null ? (dYear - dAge) : (d.p_birth_year ? Number(d.p_birth_year) : null);
          if (dEstBy === null) continue;
          const ageSpan = dYear - dEstBy;
          const isChild = ageSpan >= 0 && ageSpan <= 15;
          if (isChild && !enableB1) continue;
          if (!isChild && !enableB2) continue;
          const maxDiff = isChild ? 1 : 2;
          const notePar = parseParentsFromDeathNote(d.d_note);

          const cands = birthsByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
          const hits = new Map();
          for (const b of cands) {
            if (b.hasDeath || b.pid === srcPid || dYear < b.year || Math.abs(dEstBy - b.year) > maxDiff) continue;
            // Захист від конфлікту зі схваленою GEDCOM/ручною датою смерті на картці народження
            if (b.deathYear && Math.abs(b.deathYear - dYear) > 1) continue;
            if (!namesMatch(dName, b.name) || !surnamesMatch(dSur, b.surname)) continue;
            // Точність до днів/місяців для немовлят (<2.5 р.) + захист death_date < birth_date
            if (!infantDateAgeCompatible(b.birthDate, d.death_date, d.d_age)) continue;
            // Захист від конфлікту батьків із примітки смерті (з урахуванням родового відмінка)
            if (notePar.father && b.father && !noteParentNamesMatch(notePar.father, b.father)) continue;
            if (notePar.mother && b.motherName && !noteParentNamesMatch(notePar.mother, b.motherName)) continue;
            const addrHit = dedupAddressMatch(dVill, dHouse, dYear, b.village, b.house, b.year);
            if (!addrHit) continue;
            if (!hits.has(b.pid)) hits.set(b.pid, { b, addrHit });
          }
          if (hits.size !== 1) continue;
          const [[tgtPid, hitInfo]] = hits.entries();
          const { b, addrHit } = hitInfo;
          if (usedBirthForDeath.has(tgtPid)) continue;
          usedBirthForDeath.add(tgtPid);
          scheduleMerge(isChild ? b1 : b2, {
            rule: isChild ? 'b1' : 'b2',
            source_id: srcPid,
            target_id: tgtPid,
            reason: `${addrHit.label}, ${isChild ? 'дитина' : 'дорослий'}, нар. ±${Math.abs(dEstBy - b.year)} р. (унікальний збіг)`,
            label: `${b.name} ${b.surname} (#${srcPid} см. ${d.death_date || dYear} → #${tgtPid} нар. ${b.birthDate || b.year})`,
            source_info: `см. ${d.death_date || dYear} (вік ${d.d_age || '?'})`,
            target_info: `нар. ${b.birthDate || b.year}, ${b.village} №${b.house}`,
          });
        }
      }

      // --- B1N: Смерть із приміткою про батьків або точною датою нар. DD.MM.YYYY → народження ---
      if (enableB1N) {
        const srcToTgts = new Map();
        const tgtToSrcs = new Map();
        for (const d of dOnlyRows) {
          if (hasType(d.person_id, 'birth') || hasType(d.person_id, 'marriage')) continue;
          if (redirectMap.has(Number(d.person_id))) continue;
          const srcPid = resolveRedirect(Number(d.person_id));
          const notePar = parseParentsFromDeathNote(d.d_note);
          const noteBirthDate = extractBirthDateFromNote(d.d_note) || evBirthDateByPid.get(Number(d.person_id)) || '';
          const hasParentCue = !!(notePar.father || (notePar.illeg && notePar.mother));
          if (!hasParentCue && !noteBirthDate) continue;
          const dName = String(d.d_name || d.p_name || '').trim();
          const dSur = String(d.d_surname || d.p_surname || '').trim();
          const dYear = Number(d.death_year) || null;
          const dVill = String(d.village || '').trim();
          if (isPlaceholderPersonName(dName) || !dSur || !dYear) continue;
          if (!noteBirthDate && !dVill) continue;
          const dAge = parseAgeYears(d.d_age);
          const dEstBy = dAge !== null ? (dYear - dAge) : (d.p_birth_year ? Number(d.p_birth_year) : (noteBirthDate ? extractYearSimple(noteBirthDate) : null));
          if (dEstBy === null) continue;
          const ageSpan = dYear - dEstBy;
          const isChild = ageSpan >= 0 && ageSpan <= 15;
          const maxDiff = isChild ? 1 : 2;

          const cands = birthsByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
          for (const b of cands) {
            if (b.hasDeath || usedBirthForDeath.has(b.pid) || b.pid === srcPid) continue;
            if (dYear < b.year) continue;
            if (b.deathYear && Math.abs(b.deathYear - dYear) > 1) continue;
            if (!namesMatch(dName, b.name) || !surnamesMatch(dSur, b.surname)) continue;
            if (!infantDateAgeCompatible(b.birthDate, d.death_date, d.d_age)) continue;
            const bNormBd = normFullDateStr(b.birthDate);
            const exactBdMatch = !!(noteBirthDate && bNormBd && noteBirthDate === bNormBd);
            if (exactBdMatch) {
              if (notePar.father && b.father && !noteParentNamesMatch(notePar.father, b.father)) continue;
              if (notePar.mother && b.motherName && !noteParentNamesMatch(notePar.mother, b.motherName)) continue;
            } else {
              if (!hasParentCue || !dVill) continue;
              if (Math.abs(dEstBy - b.year) > maxDiff) continue;
              if (!dedupVillagesMatch(dVill, b.village)) continue;
              if (notePar.father) {
                if (!b.father || !noteParentNamesMatch(notePar.father, b.father)) continue;
                if (notePar.mother && b.motherName && !noteParentNamesMatch(notePar.mother, b.motherName)) continue;
              } else if (notePar.illeg && notePar.mother) {
                if (b.father) continue; // позашлюбна дитина без батька в метриці
                if (!b.motherName || !noteParentNamesMatch(notePar.mother, b.motherName)) continue;
              }
            }
            if (!srcToTgts.has(srcPid)) srcToTgts.set(srcPid, new Map());
            if (!srcToTgts.get(srcPid).has(b.pid)) {
              srcToTgts.get(srcPid).set(b.pid, { d, b, notePar, dEstBy, dYear, dVill, exactBdMatch, noteBirthDate });
            }
            if (!tgtToSrcs.has(b.pid)) tgtToSrcs.set(b.pid, new Set());
            tgtToSrcs.get(b.pid).add(srcPid);
          }
        }
        for (const [srcPid, tMap] of srcToTgts.entries()) {
          if (tMap.size !== 1) continue;
          const [[tgtPid, info]] = tMap.entries();
          if ((tgtToSrcs.get(tgtPid)?.size || 0) !== 1) continue;
          if (usedBirthForDeath.has(tgtPid)) continue;
          usedBirthForDeath.add(tgtPid);
          const { d, b, notePar, dEstBy, dYear, dVill, exactBdMatch, noteBirthDate } = info;
          const parLbl = notePar.father
            ? `батько ${b.father}${notePar.mother && b.motherName ? ' і мати ' + b.motherName : ''}`
            : (notePar.illeg && b.motherName ? `позашлюбна, мати ${b.motherName}` : '');
          const reason = exactBdMatch
            ? `Точна дата нар. ${noteBirthDate} у примітці/події смерті` + (parLbl ? ` (${parLbl})` : '')
            : `Примітка смерті підтверджує батьків (${parLbl}), ${dVill}, нар. ±${Math.abs(dEstBy - b.year)} р.`;
          scheduleMerge(b1n, {
            rule: 'b1n',
            source_id: srcPid,
            target_id: tgtPid,
            reason,
            label: `${b.name} ${b.surname} (#${srcPid} см. ${d.death_date || dYear} → #${tgtPid} нар. ${b.birthDate || b.year})`,
            source_info: `см. ${d.death_date || dYear} (вік ${d.d_age || '?'}, буд. №${normDedupHouse(d.house) || '?'})`,
            target_info: `нар. ${b.birthDate || b.year}, ${b.village} №${b.house || '?'}`,
          });
        }
      }
    }
  }

  // --- М2 ---
  if (enableM2) {
    const SPOUSE_CUE_RE = /(вдів|вдов|дружин|жінк|чоловік|муж|жона|з дому|по\s+[А-ЯІЇЄҐ])/i;
    const [dRows, pRows] = await Promise.all([
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               p.village AS p_village, p.house AS p_house,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village AS d_village, d.house AS d_house, d.note AS d_note
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
          AND d.note IS NOT NULL AND TRIM(d.note) != ''
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               p.village AS p_village, p.house AS p_house,
               ps.entry_role AS source_role,
               m.year AS m_year, m.groom_name, m.groom_surname, m.groom_age, m.groom_village, m.groom_house,
               m.bride_name, m.bride_surname, m.bride_age, m.bride_village, m.bride_house
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN marriages m ON m.id = ps.entry_id
        WHERE ps.entry_type = 'marriage' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []),
    ]);

    const marriedByKey = new Map();
    const addMarriedKey = (sur, item) => {
      const k = normPhonetic(surnameStem(sur)).slice(0, 3);
      if (!k) return;
      if (!marriedByKey.has(k)) marriedByKey.set(k, []);
      marriedByKey.get(k).push(item);
    };
    for (const r of pRows) {
      if (hasType(r.person_id, 'death')) continue;
      const role = r.source_role === 'bride' ? 'bride' : 'groom';
      const side = extractMarriageSide(r, role);
      const estBy = r.p_birth_year ? Number(r.p_birth_year) : side.estBy;
      const item = {
        pid: resolveRedirect(Number(r.person_id)),
        role,
        name: side.name || String(r.p_name || '').trim(),
        surname: side.surname || String(r.p_surname || '').trim(),
        husbandSurname: role === 'bride' ? String(r.groom_surname || '').trim() : '',
        spouseName: side.spouseName,
        spouseSurname: side.spouseSurname,
        mYear: Number(r.m_year) || null,
        estBy,
        village: side.village || String(r.p_village || '').trim(),
        house: side.house || String(r.p_house || '').trim(),
      };
      addMarriedKey(item.surname, item);
      if (item.husbandSurname && item.husbandSurname !== item.surname) addMarriedKey(item.husbandSurname, item);
    }

    const usedTargets = new Set();
    for (const d of dRows) {
      if (hasType(d.person_id, 'birth') || hasType(d.person_id, 'marriage')) continue;
      if (redirectMap.has(Number(d.person_id))) continue;
      const srcPid = resolveRedirect(Number(d.person_id));
      const note = String(d.d_note || '').trim();
      if (!SPOUSE_CUE_RE.test(note)) continue;
      const noteLower = note.toLowerCase().replace(/[’`ʼ]/g, "'");
      const notePhon = normPhonetic(noteLower);
      const dName = String(d.d_name || d.p_name || '').trim();
      const dSurname = String(d.d_surname || d.p_surname || '').trim();
      const dYear = Number(d.death_year) || null;
      const dAge = parseAgeYears(d.d_age);
      const dEstBy = d.p_birth_year ? Number(d.p_birth_year) : ((dYear && dAge !== null && dAge >= 14 && dAge <= 105) ? dYear - dAge : null);
      const dVillage = String(d.d_village || d.p_village || '').trim();
      const dHouse = normDedupHouse(d.d_house || d.p_house);

      const cands = marriedByKey.get(normPhonetic(surnameStem(dSurname)).slice(0, 3)) || [];
      const matchedTargetMap = new Map();
      for (const c of cands) {
        if (!namesMatch(dName, c.name)) continue;
        const surOk = c.role === 'bride'
          ? (surnamesMatch(dSurname, c.husbandSurname) || surnamesMatch(dSurname, c.surname))
          : surnamesMatch(dSurname, c.surname);
        if (!surOk) continue;
        if (dYear && c.mYear && dYear < c.mYear) continue;
        if (dEstBy !== null && c.estBy !== null && Math.abs(dEstBy - c.estBy) > 5) continue;
        if (!noteContainsName(noteLower, c.spouseName)) continue;

        const cHouse = normDedupHouse(c.house);
        const sameHouse = !!(dHouse && cHouse && dHouse === cHouse);
        const sameVillage = !!(dVillage && c.village && dedupVillagesMatch(dVillage, c.village));
        const addrHit = dedupAddressMatch(dVillage, dHouse, dYear, c.village, cHouse, c.mYear);
        const villageCore = stripVillagePrefix(c.village);
        const villageInNote = !!(villageCore && villageCore.length >= 4 && noteLower.includes(villageCore.slice(0, Math.min(villageCore.length, 6))));
        if (!sameHouse && !sameVillage && !villageInNote && !addrHit) continue;
        if (!sameHouse && !addrHit && c.role === 'groom' && c.spouseSurname && !noteContainsSurname(noteLower, notePhon, c.spouseSurname)) continue;

        const cPid = resolveRedirect(c.pid);
        if (!matchedTargetMap.has(cPid)) matchedTargetMap.set(cPid, { c, sameHouse, addrHit });
      }
      if (matchedTargetMap.size !== 1) continue;
      const [[tgtPid, info]] = matchedTargetMap.entries();
      if (usedTargets.has(tgtPid)) continue;
      usedTargets.add(tgtPid);
      scheduleMerge(m2, {
        rule: 'm2',
        source_id: srcPid,
        target_id: tgtPid,
        reason: `Примітка смерті підтверджує подружжя (${info.c.spouseName} ${info.c.spouseSurname})` + (info.addrHit?.kind === 'cont1850' ? `, ${info.addrHit.label}` : (info.sameHouse ? `, буд. №${dHouse}` : '')),
        label: `${dName} ${dSurname} (#${srcPid} см. ${dYear || '?'} → #${tgtPid} шл. ${info.c.mYear || '?'})`,
        source_info: `см. ${d.death_date || dYear || '?'} — «${note.slice(0, 75)}${note.length > 75 ? '…' : ''}»`,
        target_info: `шл. ${info.c.mYear || '?'} (${info.c.spouseName} ${info.c.spouseSurname})`.trim(),
      });
    }
  }

  // --- D2: Смерті заміжніх жінок за прізвищем чоловіка (село + буд. № чоловіка, вік ±3 р., строго 1-до-1) ---
  if (enableD2) {
    const [pendingEvRows, brideRows, deathRows] = await Promise.all([
      db.prepare(`SELECT DISTINCT person_id FROM person_events WHERE status = 'pending'`).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               m.year AS m_year, m.groom_name, m.groom_surname, m.groom_village, m.groom_house,
               m.bride_name, m.bride_surname, m.bride_age
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN marriages m ON m.id = ps.entry_id
        WHERE ps.entry_type = 'marriage' AND ps.entry_role = 'bride' AND ps.status = 'approved'
          AND p.status != 'merged'
          AND m.groom_surname IS NOT NULL AND TRIM(m.groom_surname) != ''
          AND m.groom_village IS NOT NULL AND TRIM(m.groom_village) != ''
          AND m.groom_house IS NOT NULL AND TRIM(m.groom_house) != ''
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village AS d_village, d.house AS d_house
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
          AND d.year IS NOT NULL
          AND d.village IS NOT NULL AND TRIM(d.village) != ''
          AND d.house IS NOT NULL AND TRIM(d.house) != ''
          AND d.age IS NOT NULL AND TRIM(d.age) != ''
      `).all().then(r => r.results || []),
    ]);

    const pendingPids = new Set(pendingEvRows.map(r => Number(r.person_id)));
    const bridesByKey = new Map();
    const seenBrideEntry = new Set();

    for (const r of brideRows) {
      const rawPid = Number(r.person_id);
      if (hasType(rawPid, 'death') || pendingPids.has(rawPid)) continue;
      const pid = resolveRedirect(rawPid);
      const bName = String(r.bride_name || r.p_name || '').trim();
      const bSur = String(r.p_surname || r.bride_surname || '').trim();
      const gName = String(r.groom_name || '').trim();
      const gSur = String(r.groom_surname || '').trim();
      const gVill = String(r.groom_village || '').trim();
      const gHouse = normDedupHouse(r.groom_house);
      const mYear = Number(r.m_year) || null;
      if (isPlaceholderPersonName(bName) || !gSur || !gVill || !gHouse) continue;
      if (bSur && surnamesMatch(bSur, gSur)) continue;

      const brideAge = parseAgeYears(r.bride_age);
      const estBy = r.p_birth_year
        ? Number(r.p_birth_year)
        : ((mYear && brideAge !== null && brideAge >= 14 && brideAge <= 75) ? (mYear - brideAge) : null);
      if (estBy === null || estBy < 1750 || estBy > 1940) continue;

      const groomForms = expandSurnameGenderForms(gSur);
      if (!groomForms.length) groomForms.push(gSur);
      const dedupEntryKey = `${pid}|${normPhonetic(surnameStem(gSur))}|${stripVillagePrefix(gVill)}|${gHouse}|${mYear || ''}`;
      if (seenBrideEntry.has(dedupEntryKey)) continue;
      seenBrideEntry.add(dedupEntryKey);

      const item = {
        pid,
        name: bName,
        maidenSurname: bSur,
        maidenLabel: bSur ? `${bName} ${bSur}` : bName,
        groomFull: `${gName} ${gSur}`.trim(),
        groomSurname: gSur,
        groomForms,
        groomVillage: gVill,
        groomHouse: gHouse,
        mYear,
        estBy,
      };
      const addedBuckets = new Set();
      for (const f of groomForms) {
        const k = normPhonetic(surnameStem(f)).slice(0, 3);
        if (!k || addedBuckets.has(k)) continue;
        addedBuckets.add(k);
        if (!bridesByKey.has(k)) bridesByKey.set(k, []);
        bridesByKey.get(k).push(item);
      }
    }

    const srcToTgts = new Map();
    const tgtToSrcs = new Map();
    for (const d of deathRows) {
      const rawPid = Number(d.person_id);
      if (hasType(rawPid, 'birth') || hasType(rawPid, 'marriage')) continue;
      if (pendingPids.has(rawPid) || redirectMap.has(rawPid)) continue;
      const srcPid = resolveRedirect(rawPid);
      const dName = String(d.d_name || d.p_name || '').trim();
      const dSur = String(d.d_surname || d.p_surname || '').trim();
      const dYear = Number(d.death_year) || null;
      const dVill = String(d.d_village || '').trim();
      const dHouse = normDedupHouse(d.d_house);
      const dAge = parseAgeYears(d.d_age);
      if (isPlaceholderPersonName(dName) || !dSur || !dYear || !dVill || !dHouse) continue;
      if (dAge === null || dAge < 15 || dAge > 105) continue;
      const dEstBy = dYear - dAge;

      const cands = bridesByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
      for (const c of cands) {
        const tgtPid = resolveRedirect(c.pid);
        if (tgtPid === srcPid) continue;
        if (!namesMatch(dName, c.name)) continue;
        if (!c.groomForms.some(f => surnamesMatch(dSur, f))) continue;
        const addrHit = dedupAddressMatch(dVill, dHouse, dYear, c.groomVillage, c.groomHouse, c.mYear);
        if (!addrHit) continue;
        if (c.mYear && dYear < c.mYear) continue;
        const lifeSpan = dYear - c.estBy;
        if (lifeSpan < 15 || lifeSpan > 100) continue;
        const ageDiff = Math.abs(dEstBy - c.estBy);
        if (ageDiff > 3) continue;

        if (!srcToTgts.has(srcPid)) srcToTgts.set(srcPid, new Map());
        const tMap = srcToTgts.get(srcPid);
        if (!tMap.has(tgtPid)) {
          tMap.set(tgtPid, { d, c, dName, dSur, dYear, dVill, dHouse, ageDiff, addrHit });
        }
        if (!tgtToSrcs.has(tgtPid)) tgtToSrcs.set(tgtPid, new Set());
        tgtToSrcs.get(tgtPid).add(srcPid);
      }
    }

    for (const [srcPid, tMap] of srcToTgts.entries()) {
      if (tMap.size !== 1) continue;
      const [[tgtPid, info]] = tMap.entries();
      if ((tgtToSrcs.get(tgtPid)?.size || 0) !== 1) continue;
      const { d, c, dName, dSur, dYear, dVill, dHouse, ageDiff, addrHit } = info;
      scheduleMerge(d2, {
        rule: 'd2',
        source_id: srcPid,
        target_id: tgtPid,
        reason: `Смерть за прізвищем чоловіка (${c.groomFull} · ${addrHit.label}, нар. ±${ageDiff} р.)`,
        label: `${dName} ${dSur} (#${srcPid} см. ${d.death_date || dYear} → #${tgtPid} ${c.maidenLabel})`,
        source_info: `см. ${d.death_date || dYear} (вік ${d.d_age}, ${dVill} №${dHouse})`,
        target_info: `шл. ${c.mYear || '?'} (${c.groomFull}, ${c.groomVillage} №${c.groomHouse})`,
      });
    }
  }


  // --- E1: Метрика смерті → картка зі схваленою подією смерті (GEDCOM / ручна / примітка народження чи шлюбу) ---
  if (enableE1) {
    const [evRows, dOnlyRows] = await Promise.all([
      db.prepare(`
        SELECT pe.id AS ev_id, pe.person_id, pe.event_date, pe.event_year, pe.place, pe.house, pe.source_entry_type,
               p.name, p.surname, p.maiden_surname, p.married_surnames, p.alt_surnames,
               p.village AS p_village, p.house AS p_house, p.birth_year AS p_birth_year
        FROM person_events pe
        JOIN persons p ON p.id = pe.person_id
        WHERE pe.event_type = 'death' AND pe.status = 'approved'
          AND p.status != 'merged'
          AND (pe.event_year IS NOT NULL OR LENGTH(TRIM(COALESCE(pe.event_date, ''))) >= 8)
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village AS d_village, d.house AS d_house
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []),
    ]);

    const targetsByKey = new Map();
    const seenEvTarget = new Set();
    for (const r of evRows) {
      const rawPid = Number(r.person_id);
      if (hasType(rawPid, 'death')) continue;
      const pid = resolveRedirect(rawPid);
      const name = String(r.name || '').trim();
      const surList = allPersonSurnamesList(r);
      if (isPlaceholderPersonName(name) || !surList.length) continue;
      const normDt = normFullDateStr(r.event_date);
      const evYear = Number(r.event_year) || extractYearSimple(r.event_date) || null;
      if (!normDt && !evYear) continue;
      const dedKey = `${pid}|${normDt || evYear}`;
      if (seenEvTarget.has(dedKey)) continue;
      seenEvTarget.add(dedKey);

      const expandedSurs = [...new Set(surList.flatMap(s => {
        const f = expandSurnameGenderForms(s);
        return f.length ? f : [s];
      }))];
      const item = {
        pid, name, surname: surList[0], allSurs: expandedSurs,
        normDt, evDateRaw: String(r.event_date || '').trim(), evYear,
        village: String(r.place || r.p_village || '').trim(),
        house: normDedupHouse(r.house || r.p_house),
        birthYear: r.p_birth_year ? Number(r.p_birth_year) : null,
        srcType: String(r.source_entry_type || 'manual').trim() || 'manual',
      };
      const addedBuckets = new Set();
      for (const s of expandedSurs) {
        const k = normPhonetic(surnameStem(s)).slice(0, 3);
        if (!k || addedBuckets.has(k)) continue;
        addedBuckets.add(k);
        if (!targetsByKey.has(k)) targetsByKey.set(k, []);
        targetsByKey.get(k).push(item);
      }
    }

    const srcToTgts = new Map();
    const tgtToSrcs = new Map();
    for (const d of dOnlyRows) {
      const rawPid = Number(d.person_id);
      if (hasType(rawPid, 'birth') || hasType(rawPid, 'marriage')) continue;
      if (redirectMap.has(rawPid)) continue;
      const srcPid = resolveRedirect(rawPid);
      const dName = String(d.d_name || d.p_name || '').trim();
      const dSur = String(d.d_surname || d.p_surname || '').trim();
      if (isPlaceholderPersonName(dName) || !dSur) continue;
      const dNormDt = normFullDateStr(d.death_date);
      const dYear = Number(d.death_year) || extractYearSimple(d.death_date) || null;
      if (!dNormDt && !dYear) continue;
      const dVill = String(d.d_village || '').trim();
      const dHouse = normDedupHouse(d.d_house);
      const dAge = parseAgeYears(d.d_age);
      const dEstBy = dAge !== null && dYear ? (dYear - dAge) : (d.p_birth_year ? Number(d.p_birth_year) : null);

      const cands = targetsByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
      for (const c of cands) {
        const tgtPid = resolveRedirect(c.pid);
        if (tgtPid === srcPid) continue;
        if (!namesMatch(dName, c.name)) continue;
        if (!c.allSurs.some(s => surnamesMatch(dSur, s))) continue;
        if (dEstBy !== null && c.birthYear !== null && Math.abs(dEstBy - c.birthYear) > 4) continue;

        const exactDate = !!(dNormDt && c.normDt && dNormDt === c.normDt);
        const yearClose = !!(dYear && c.evYear && Math.abs(dYear - c.evYear) <= 1);
        const sameVill = !!(dVill && c.village && dedupVillagesMatch(dVill, c.village));
        const addrHit = dedupAddressMatch(dVill, dHouse, dYear, c.village, c.house, c.evYear);

        let reason = '';
        if (exactDate) {
          if (dVill && c.village && !sameVill && !addrHit) continue;
          reason = `Точна дата смерті ${dNormDt} збігається з подією (${c.srcType})`;
        } else if (yearClose && addrHit) {
          reason = `Рік смерті ${dYear} (±${Math.abs(dYear - c.evYear)} р.) + ${addrHit.label} (подія ${c.srcType})`;
        } else continue;

        if (!srcToTgts.has(srcPid)) srcToTgts.set(srcPid, new Map());
        if (!srcToTgts.get(srcPid).has(tgtPid)) {
          srcToTgts.get(srcPid).set(tgtPid, { d, c, dName, dSur, dYear, reason });
        }
        if (!tgtToSrcs.has(tgtPid)) tgtToSrcs.set(tgtPid, new Set());
        tgtToSrcs.get(tgtPid).add(srcPid);
      }
    }

    for (const [srcPid, tMap] of srcToTgts.entries()) {
      if (tMap.size !== 1) continue;
      const [[tgtPid, info]] = tMap.entries();
      if ((tgtToSrcs.get(tgtPid)?.size || 0) !== 1) continue;
      const { d, c, dName, dSur, dYear, reason } = info;
      scheduleMerge(e1, {
        rule: 'e1',
        source_id: srcPid,
        target_id: tgtPid,
        reason,
        label: `${dName} ${dSur} (#${srcPid} метрика см. ${d.death_date || dYear} → #${tgtPid} подія ${c.evDateRaw || c.evYear})`,
        source_info: `см. ${d.death_date || dYear} (${d.d_village || ''} №${normDedupHouse(d.d_house) || '?'})`,
        target_info: `подія ${c.srcType}: см. ${c.evDateRaw || c.evYear}`,
      });
    }
  }

  // --- E2: Смерть заміжньої особи → картка з GEDCOM/ручним шлюбом (person_events) або зв’язком spouse_of (person_relations) ---
  if (enableE2) {
    const SPOUSE_CUE_RE = /(вдів|вдов|дружин|жінк|чоловік|муж|жона|з дому|по\s+[А-ЯІЇЄҐ])/i;
    const [marrEvRows, spouseRelRows, dOnlyRows] = await Promise.all([
      db.prepare(`
        SELECT pe.person_id, pe.event_year, pe.place, pe.house, pe.description, pe.meta_json, pe.source_entry_type,
               p.name, p.surname, p.maiden_surname, p.married_surnames, p.gender,
               p.village AS p_village, p.house AS p_house, p.birth_year AS p_birth_year
        FROM person_events pe
        JOIN persons p ON p.id = pe.person_id
        WHERE pe.event_type = 'marriage' AND pe.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []),
      db.prepare(`
        SELECT pr.from_entry_id, pr.to_entry_id,
               p1.id AS p1_id, p1.name AS p1_name, p1.surname AS p1_surname, p1.maiden_surname AS p1_maiden,
               p1.married_surnames AS p1_married, p1.gender AS p1_gender, p1.village AS p1_village, p1.house AS p1_house, p1.birth_year AS p1_by,
               p2.id AS p2_id, p2.name AS p2_name, p2.surname AS p2_surname, p2.maiden_surname AS p2_maiden,
               p2.married_surnames AS p2_married, p2.gender AS p2_gender, p2.village AS p2_village, p2.house AS p2_house, p2.birth_year AS p2_by
        FROM person_relations pr
        JOIN persons p1 ON p1.id = CAST(pr.from_entry_id AS INTEGER)
        JOIN persons p2 ON p2.id = CAST(pr.to_entry_id AS INTEGER)
        WHERE pr.relation_type = 'spouse_of' AND pr.status = 'approved'
          AND pr.from_entry_type = 'person' AND pr.to_entry_type = 'person'
          AND p1.status != 'merged' AND p2.status != 'merged'
      `).all().then(r => r.results || []).catch(() => []),
      db.prepare(`
        SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.birth_year AS p_birth_year,
               d.year AS death_year, d.death_date, d.name AS d_name, d.surname AS d_surname,
               d.age AS d_age, d.village AS d_village, d.house AS d_house, d.note AS d_note
        FROM person_sources ps
        JOIN persons p ON p.id = ps.person_id
        JOIN deaths d ON d.id = ps.entry_id
        WHERE ps.entry_type = 'death' AND ps.status = 'approved'
          AND p.status != 'merged'
      `).all().then(r => r.results || []),
    ]);

    const targetsByKey = new Map();
    const seenKey = new Set();
    const registerSpouseTarget = (item) => {
      if (hasType(item.pid, 'death')) return;
      if (isPlaceholderPersonName(item.name) || !item.matchSurs.length) return;
      const dedKey = `${item.pid}|${item.spouseName}|${item.spouseSurname}|${item.mYear || ''}`;
      if (seenKey.has(dedKey)) return;
      seenKey.add(dedKey);
      const addedBuckets = new Set();
      for (const s of item.matchSurs) {
        const k = normPhonetic(surnameStem(s)).slice(0, 3);
        if (!k || addedBuckets.has(k)) continue;
        addedBuckets.add(k);
        if (!targetsByKey.has(k)) targetsByKey.set(k, []);
        targetsByKey.get(k).push(item);
      }
    };

    for (const r of marrEvRows) {
      const pid = resolveRedirect(Number(r.person_id));
      const sp = parseSpouseFromEventDesc(r.description, r.meta_json);
      if (!sp.spouseName && !sp.spouseSurname) continue;
      const baseSurs = [...allPersonSurnamesList(r), ...(sp.spouseSurname ? [sp.spouseSurname] : [])];
      const matchSurs = [...new Set(baseSurs.flatMap(s => { const f = expandSurnameGenderForms(s); return f.length ? f : [s]; }))];
      registerSpouseTarget({
        pid, name: String(r.name || '').trim(), matchSurs,
        spouseName: sp.spouseName, spouseSurname: sp.spouseSurname,
        mYear: r.event_year ? Number(r.event_year) : null,
        village: String(r.place || r.p_village || '').trim(),
        house: normDedupHouse(r.house || r.p_house),
        birthYear: r.p_birth_year ? Number(r.p_birth_year) : null,
        srcLabel: `шлюб (${r.source_entry_type || 'manual'})`,
      });
    }

    for (const r of spouseRelRows) {
      const pairs = [
        { me: { id: r.p1_id, name: r.p1_name, surname: r.p1_surname, maiden_surname: r.p1_maiden, married_surnames: r.p1_married, village: r.p1_village, house: r.p1_house, by: r.p1_by },
          sp: { name: r.p2_name, surname: r.p2_surname, village: r.p2_village, house: r.p2_house } },
        { me: { id: r.p2_id, name: r.p2_name, surname: r.p2_surname, maiden_surname: r.p2_maiden, married_surnames: r.p2_married, village: r.p2_village, house: r.p2_house, by: r.p2_by },
          sp: { name: r.p1_name, surname: r.p1_surname, village: r.p1_village, house: r.p1_house } },
      ];
      for (const { me, sp } of pairs) {
        const pid = resolveRedirect(Number(me.id));
        const baseSurs = [...allPersonSurnamesList(me), ...(sp.surname ? [sp.surname] : [])];
        const matchSurs = [...new Set(baseSurs.flatMap(s => { const f = expandSurnameGenderForms(s); return f.length ? f : [s]; }))];
        registerSpouseTarget({
          pid, name: String(me.name || '').trim(), matchSurs,
          spouseName: String(sp.name || '').trim(), spouseSurname: String(sp.surname || '').trim(),
          mYear: null,
          village: String(sp.village || me.village || '').trim(),
          house: normDedupHouse(sp.house || me.house),
          birthYear: me.by ? Number(me.by) : null,
          srcLabel: 'зв’язок spouse_of',
        });
      }
    }

    const srcToTgts = new Map();
    const tgtToSrcs = new Map();
    for (const d of dOnlyRows) {
      const rawPid = Number(d.person_id);
      if (hasType(rawPid, 'birth') || hasType(rawPid, 'marriage')) continue;
      if (redirectMap.has(rawPid)) continue;
      const srcPid = resolveRedirect(rawPid);
      const dName = String(d.d_name || d.p_name || '').trim();
      const dSur = String(d.d_surname || d.p_surname || '').trim();
      const dYear = Number(d.death_year) || null;
      const dVill = String(d.d_village || '').trim();
      const dHouse = normDedupHouse(d.d_house);
      const dAge = parseAgeYears(d.d_age);
      const dEstBy = (dYear && dAge !== null && dAge >= 14 && dAge <= 105) ? (dYear - dAge) : (d.p_birth_year ? Number(d.p_birth_year) : null);
      if (isPlaceholderPersonName(dName) || !dSur || !dYear) continue;
      const note = String(d.d_note || '').trim();
      const noteLower = note.toLowerCase().replace(/[’`ʼ]/g, "'");
      const hasSpouseCue = SPOUSE_CUE_RE.test(note);

      const cands = targetsByKey.get(normPhonetic(surnameStem(dSur)).slice(0, 3)) || [];
      for (const c of cands) {
        const tgtPid = resolveRedirect(c.pid);
        if (tgtPid === srcPid) continue;
        if (!namesMatch(dName, c.name)) continue;
        if (!c.matchSurs.some(s => surnamesMatch(dSur, s))) continue;
        if (c.mYear && dYear < c.mYear) continue;
        if (dEstBy !== null && c.birthYear !== null && Math.abs(dEstBy - c.birthYear) > 5) continue;

        const addrHit = dedupAddressMatch(dVill, dHouse, dYear, c.village, c.house, c.mYear || dYear);
        const sameVill = !!(dVill && c.village && dedupVillagesMatch(dVill, c.village));
        const spouseInNote = !!(hasSpouseCue && c.spouseName && noteContainsName(noteLower, c.spouseName));

        let reason = '';
        if (spouseInNote && (addrHit || sameVill)) {
          reason = `Примітка смерті підтверджує подружжя (${c.spouseName} ${c.spouseSurname}) через ${c.srcLabel}`;
        } else if (addrHit && dEstBy !== null && c.birthYear !== null && Math.abs(dEstBy - c.birthYear) <= 3 && c.spouseSurname && surnamesMatch(dSur, c.spouseSurname)) {
          reason = `Смерть за прізвищем подружжя (${c.spouseName} ${c.spouseSurname}) + ${addrHit.label}, нар. ±${Math.abs(dEstBy - c.birthYear)} р. (${c.srcLabel})`;
        } else continue;

        if (!srcToTgts.has(srcPid)) srcToTgts.set(srcPid, new Map());
        if (!srcToTgts.get(srcPid).has(tgtPid)) {
          srcToTgts.get(srcPid).set(tgtPid, { d, c, dName, dSur, dYear, reason });
        }
        if (!tgtToSrcs.has(tgtPid)) tgtToSrcs.set(tgtPid, new Set());
        tgtToSrcs.get(tgtPid).add(srcPid);
      }
    }

    for (const [srcPid, tMap] of srcToTgts.entries()) {
      if (tMap.size !== 1) continue;
      const [[tgtPid, info]] = tMap.entries();
      if ((tgtToSrcs.get(tgtPid)?.size || 0) !== 1) continue;
      const { d, c, dName, dSur, dYear, reason } = info;
      scheduleMerge(e2, {
        rule: 'e2',
        source_id: srcPid,
        target_id: tgtPid,
        reason,
        label: `${dName} ${dSur} (#${srcPid} см. ${d.death_date || dYear} → #${tgtPid} ${c.name})`,
        source_info: `см. ${d.death_date || dYear} (${d.d_village || ''} №${normDedupHouse(d.d_house) || '?'})`,
        target_info: `${c.srcLabel}: ${c.spouseName} ${c.spouseSurname}`.trim(),
      });
    }
  }

  // --- G2 та G1 ---
  if (enableG2 || enableG1) {
    const graveRows = await db.prepare(`
      SELECT p.id AS person_id, p.name AS p_name, p.surname AS p_surname, p.patronymic AS p_patronymic,
             p.birth_date AS p_bd, p.death_date AS p_dd, p.birth_year AS p_by, p.death_year AS p_dy,
             g.name AS g_name, g.surname AS g_surname, g.patronymic AS g_patronymic,
             g.birth_date AS g_bd, g.death_date AS g_dd, g.cemetery
      FROM person_sources ps
      JOIN persons p ON p.id = ps.person_id
      LEFT JOIN graves g ON g.id = ps.entry_id
      WHERE ps.entry_type = 'grave' AND ps.status = 'approved'
        AND p.status != 'merged'
    `).all().then(r => r.results || []);

    const graves = [];
    const seenGPid = new Set();
    for (const r of graveRows) {
      if (hasType(r.person_id, 'birth') || hasType(r.person_id, 'marriage') || hasType(r.person_id, 'death')) continue;
      const pid = resolveRedirect(Number(r.person_id));
      if (seenGPid.has(pid)) continue;
      seenGPid.add(pid);
      const name = String(r.g_name || r.p_name || '').trim();
      const sur = String(r.g_surname || r.p_surname || '').trim();
      if (isPlaceholderPersonName(name) || !sur) continue;
      const bd = String(r.g_bd || r.p_bd || '').trim();
      const dd = String(r.g_dd || r.p_dd || '').trim();
      const by = Number(r.p_by) || extractYearSimple(bd) || null;
      const dy = Number(r.p_dy) || extractYearSimple(dd) || null;
      const pat = String(r.g_patronymic || r.p_patronymic || '').trim();
      const inferredFather = pat ? fatherNameFromPatronymic(pat) : '';
      graves.push({ pid, name, surname: sur, bd, dd, by, dy, pat, inferredFather, cemetery: String(r.cemetery || '').trim() });
    }

    if (enableG2) {
      const gBuckets = new Map();
      for (const g of graves) {
        const k = normPhonetic(surnameStem(g.surname)).slice(0, 3);
        if (!gBuckets.has(k)) gBuckets.set(k, []);
        gBuckets.get(k).push(g);
      }
      for (const list of gBuckets.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => a.pid - b.pid);
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const A = list[i], B = list[j];
            if (!namesMatch(A.name, B.name) || !surnamesMatch(A.surname, B.surname)) continue;
            if (A.inferredFather && B.inferredFather && !namesMatch(A.inferredFather, B.inferredFather)) continue;
            if (A.cemetery && B.cemetery && !dedupVillagesMatch(A.cemetery, B.cemetery)) continue;
            const exactBd = isFullDateStr(A.bd) && isFullDateStr(B.bd) && A.bd === B.bd;
            const exactDd = isFullDateStr(A.dd) && isFullDateStr(B.dd) && A.dd === B.dd;
            const bothYrs = !!(A.by && B.by && A.by === B.by && A.dy && B.dy && A.dy === B.dy);
            if (!exactBd && !exactDd && !bothYrs) continue;
            scheduleMerge(g2, {
              rule: 'g2',
              source_id: B.pid,
              target_id: A.pid,
              reason: `Дубль пам’ятника (${exactBd ? 'нар. ' + A.bd : (exactDd ? 'см. ' + A.dd : A.by + '–' + A.dy)})`,
              label: `${A.name} ${A.surname} (#${B.pid} → #${A.pid} пам’ятник)`,
              source_info: `${B.bd || B.by || '?'} — ${B.dd || B.dy || '?'}`,
              target_info: `${A.bd || A.by || '?'} — ${A.dd || A.dy || '?'}`,
            });
          }
        }
      }
    }

    if (enableG1) {
      const [targetRows, bfRows] = await Promise.all([
        db.prepare(`SELECT id AS person_id, name, surname, maiden_surname, married_surnames, alt_surnames, birth_date, death_date, birth_year, death_year FROM persons WHERE status != 'merged'`).all().then(r => r.results || []),
        db.prepare(`SELECT ps.person_id, b.father_name FROM person_sources ps JOIN births b ON b.id = ps.entry_id WHERE ps.entry_type = 'birth' AND ps.status = 'approved' AND b.father_name != ''`).all().then(r => r.results || []),
      ]);
      const fatherByPid = new Map();
      for (const r of bfRows) fatherByPid.set(Number(r.person_id), String(r.father_name || '').trim());

      const tByKey = new Map();
      for (const r of targetRows) {
        const rawPid = Number(r.person_id);
        if (hasType(rawPid, 'grave')) continue;
        if (!hasType(rawPid, 'birth') && !hasType(rawPid, 'marriage') && !hasType(rawPid, 'death')) continue;
        const pid = resolveRedirect(rawPid);
        const name = String(r.name || '').trim();
        const surList = allPersonSurnamesList(r);
        if (isPlaceholderPersonName(name) || !surList.length) continue;
        const expandedSurs = [...new Set(surList.flatMap(s => {
          const f = expandSurnameGenderForms(s);
          return f.length ? f : [s];
        }))];
        const item = {
          pid, name, surname: surList[0], allSurs: expandedSurs,
          bd: normFullDateStr(r.birth_date) || String(r.birth_date || '').trim(),
          dd: normFullDateStr(r.death_date) || String(r.death_date || '').trim(),
          by: Number(r.birth_year) || null,
          dy: Number(r.death_year) || null,
          father: fatherByPid.get(rawPid) || '',
        };
        const addedKeys = new Set();
        for (const s of expandedSurs) {
          const k = normPhonetic(surnameStem(s)).slice(0, 3);
          if (!k || addedKeys.has(k)) continue;
          addedKeys.add(k);
          if (!tByKey.has(k)) tByKey.set(k, []);
          tByKey.get(k).push(item);
        }
      }

      const usedForG1 = new Set();
      for (const g of graves) {
        if (redirectMap.has(g.pid)) continue;
        if (!isFullDateStr(g.bd) && !isFullDateStr(g.dd) && !(g.by && g.dy) && !(g.by && g.inferredFather)) continue;
        const gBdNorm = normFullDateStr(g.bd) || g.bd;
        const gDdNorm = normFullDateStr(g.dd) || g.dd;
        const cands = tByKey.get(normPhonetic(surnameStem(g.surname)).slice(0, 3)) || [];
        const hits = new Map();
        for (const t of cands) {
          if (t.pid === g.pid) continue;
          if (!namesMatch(g.name, t.name)) continue;
          if (!t.allSurs.some(s => surnamesMatch(g.surname, s))) continue;
          if (g.inferredFather && t.father && !namesMatch(g.inferredFather, t.father)) continue;
          if (g.dy && t.dy && Math.abs(g.dy - t.dy) > 1) continue;
          if (g.by && t.by && Math.abs(g.by - t.by) > 2) continue;
          const exactBd = isFullDateStr(gBdNorm) && isFullDateStr(t.bd) && gBdNorm === t.bd;
          const exactDd = isFullDateStr(gDdNorm) && isFullDateStr(t.dd) && gDdNorm === t.dd;
          const bothYrs = !!(g.by && t.by && Math.abs(g.by - t.by) <= 1 && g.dy && t.dy && g.dy === t.dy);
          const birthAndPat = !!(g.by && t.by && g.by === t.by && g.inferredFather && t.father && namesMatch(g.inferredFather, t.father));
          if (!exactBd && !exactDd && !bothYrs && !birthAndPat) continue;
          const reason = exactBd ? `Точна дата нар. ${gBdNorm}`
            : (exactDd ? `Точна дата см. ${gDdNorm}`
            : (bothYrs ? `Збіг років (${g.by}–${g.dy})`
            : `Рік нар. ${g.by} + по батькові (${t.father})`));
          if (!hits.has(t.pid)) hits.set(t.pid, { t, reason });
        }
        if (hits.size !== 1) continue;
        const [[tgtPid, info]] = hits.entries();
        if (usedForG1.has(tgtPid)) continue;
        usedForG1.add(tgtPid);
        scheduleMerge(g1, {
          rule: 'g1',
          source_id: g.pid,
          target_id: tgtPid,
          reason: `Пам’ятник → картка: ${info.reason}` + (g.pat ? ` (${g.pat})` : ''),
          label: `${g.name} ${g.surname} (#${g.pid} пам’ятник → #${tgtPid})`,
          source_info: `${g.bd || g.by || '?'} — ${g.dd || g.dy || '?'}`,
          target_info: `${info.t.bd || info.t.by || '?'} — ${info.t.dd || info.t.dy || '?'}`,
        });
      }
    }
  }

  // ============================================================================
  // Правило CM1: ДАЛО · РАЦС (civil_marriages) → існуюча канонічна картка особи
  // ============================================================================
  if (enableCM1) {
    const [cmRows, targetRows, bfRows, gfRows] = await Promise.all([
      db.prepare(`SELECT id, year, marriage_date, village, groom_name, groom_surname_before, groom_father, groom_age, groom_birth_date, groom_person_id, bride_name, bride_surname_before, bride_surname_after, bride_father, bride_age, bride_birth_date, bride_person_id FROM civil_marriages`).all().then(r => r.results || []).catch(() => []),
      db.prepare(`SELECT id AS person_id, name, surname, maiden_surname, married_surnames, alt_surnames, patronymic, gender, village, birth_date, death_date, birth_year, death_year FROM persons WHERE status != 'merged'`).all().then(r => r.results || []),
      db.prepare(`SELECT ps.person_id, b.father_name FROM person_sources ps JOIN births b ON b.id = ps.entry_id WHERE ps.entry_type = 'birth' AND ps.status = 'approved' AND b.father_name != ''`).all().then(r => r.results || []),
      db.prepare(`SELECT ps.person_id, g.patronymic FROM person_sources ps JOIN graves g ON (g.row_id = ps.entry_id OR g.id = ps.entry_id) WHERE ps.entry_type = 'grave' AND ps.status = 'approved' AND g.patronymic != ''`).all().then(r => r.results || []).catch(() => []),
    ]);

    const fatherByPid = new Map();
    for (const r of bfRows) fatherByPid.set(Number(r.person_id), String(r.father_name || '').trim());
    for (const r of gfRows) {
      const pid = Number(r.person_id);
      if (!fatherByPid.has(pid) && r.patronymic) {
        const inf = fatherNameFromPatronymic(r.patronymic);
        if (inf) fatherByPid.set(pid, inf);
      }
    }

    const tByKey = new Map();
    const activePids = new Set();
    for (const r of targetRows) {
      const rawPid = Number(r.person_id);
      activePids.add(rawPid);
      if (hasType(rawPid, 'civil_marriage')) continue;
      if (!hasType(rawPid, 'birth') && !hasType(rawPid, 'marriage') && !hasType(rawPid, 'death') && !hasType(rawPid, 'grave')) continue;
      const pid = resolveRedirect(rawPid);
      const name = String(r.name || '').trim();
      const surList = allPersonSurnamesList(r);
      if (isPlaceholderPersonName(name) || !surList.length) continue;
      const expandedSurs = [...new Set(surList.flatMap(s => {
        const f = expandSurnameGenderForms(s);
        return f.length ? f : [s];
      }))];
      const patFather = fatherByPid.get(rawPid) || (r.patronymic ? fatherNameFromPatronymic(r.patronymic) : '');
      const item = {
        pid, name, surname: surList[0], allSurs: expandedSurs,
        gender: String(r.gender || 'U').toUpperCase(),
        village: String(r.village || '').trim(),
        bd: normFullDateStr(r.birth_date) || String(r.birth_date || '').trim(),
        by: Number(r.birth_year) || null,
        dy: Number(r.death_year) || null,
        father: patFather || '',
      };
      const addedKeys = new Set();
      for (const s of expandedSurs) {
        const k = normPhonetic(surnameStem(s)).slice(0, 3);
        if (!k || addedKeys.has(k)) continue;
        addedKeys.add(k);
        if (!tByKey.has(k)) tByKey.set(k, []);
        tByKey.get(k).push(item);
      }
    }

    const usedForCM1 = new Set();
    for (const cm of cmRows) {
      const parties = [
        {
          role: 'groom', gender: 'M',
          pid: Number(cm.groom_person_id || 0),
          name: String(cm.groom_name || '').trim(),
          surs: [cm.groom_surname_before].filter(Boolean).map(s => String(s).trim()),
          father: String(cm.groom_father || '').trim(),
          bd: normFullDateStr(cm.groom_birth_date) || String(cm.groom_birth_date || '').trim(),
          age: parseInt(String(cm.groom_age || '').replace(/[^\d]/g, ''), 10) || null,
        },
        {
          role: 'bride', gender: 'F',
          pid: Number(cm.bride_person_id || 0),
          name: String(cm.bride_name || '').trim(),
          surs: [cm.bride_surname_before, cm.bride_surname_after].filter(Boolean).map(s => String(s).trim()),
          father: String(cm.bride_father || '').trim(),
          bd: normFullDateStr(cm.bride_birth_date) || String(cm.bride_birth_date || '').trim(),
          age: parseInt(String(cm.bride_age || '').replace(/[^\d]/g, ''), 10) || null,
        }
      ];
      for (const p of parties) {
        if (!p.pid || !activePids.has(p.pid) || redirectMap.has(p.pid)) continue;
        if (hasType(p.pid, 'birth')) continue; // уже прив'язано до народження
        if (isPlaceholderPersonName(p.name) || !p.surs.length) continue;
        const estBy = (isFullDateStr(p.bd) ? parseInt(p.bd.slice(-4), 10) : null)
          || (cm.year && p.age >= 14 && p.age <= 80 ? Number(cm.year) - p.age : null);
        if (!isFullDateStr(p.bd) && !(estBy && p.father)) continue;

        const candPool = new Map();
        for (const s of p.surs) {
          const k = normPhonetic(surnameStem(s)).slice(0, 3);
          for (const t of (tByKey.get(k) || [])) candPool.set(t.pid, t);
        }

        const hits = new Map();
        for (const t of candPool.values()) {
          if (t.pid === p.pid) continue;
          if (t.gender !== 'U' && t.gender !== p.gender) continue;
          if (!namesMatch(p.name, t.name)) continue;
          if (!p.surs.some(ps => t.allSurs.some(ts => surnamesMatch(ps, ts)))) continue;
          if (t.dy && cm.year && t.dy < Number(cm.year)) continue; // помер до шлюбу
          if (p.father && t.father && !namesMatch(p.father, t.father)) continue;
          if (estBy && t.by && Math.abs(estBy - t.by) > 3) continue;
          const exactBd = isFullDateStr(p.bd) && isFullDateStr(t.bd) && p.bd === t.bd;
          const fatherAndYr = !!(estBy && t.by && Math.abs(estBy - t.by) <= 3 && p.father && t.father && namesMatch(p.father, t.father));
          if (!exactBd && !fatherAndYr) continue;
          if (!exactBd && cm.village && t.village && !dedupVillagesMatch(cm.village, t.village)) continue;
          const reason = exactBd
            ? `Точна дата нар. ${p.bd}`
            : `Рік нар. ~${estBy} (±${Math.abs(estBy - t.by)} р.) + батько (${t.father})`;
          if (!hits.has(t.pid)) hits.set(t.pid, { t, reason });
        }
        if (hits.size !== 1) continue;
        const [[tgtPid, info]] = hits.entries();
        if (usedForCM1.has(tgtPid)) continue;
        usedForCM1.add(tgtPid);
        scheduleMerge(cm1, {
          rule: 'cm1',
          source_id: p.pid,
          target_id: tgtPid,
          reason: `ДАЛО (${cm.id}) → картка: ${info.reason}`,
          label: `${p.name} ${p.surs[0]} (#${p.pid} ДАЛО → #${tgtPid})`,
          source_info: `${p.bd || (estBy ? '~' + estBy : '?')} · ${cm.village || ''}`,
          target_info: `${info.t.bd || info.t.by || '?'} · ${info.t.village || ''}`,
        });
      }
    }
  }

  return { b0, d1, d2, m1a, m1b, m3, b1, b2, b1n, m2, e1, e2, g2, g1, cm1 };
}

export {
  dedupAddressMatch,
  dedupNameStems,
  dedupVillagesMatch,
  extractMarriageSide,
  findExtraMarriagesWithoutBirth,
  isFullDateStr,
  isPlaceholderPersonName,
  isTwinNote,
  matchMarriagePairRule,
  normDedupHouse,
  normDedupVillage,
  noteContainsName,
  extractBirthDateFromNote,
  infantDateAgeCompatible,
  noteContainsSurname,
  noteParentNamesMatch,
  parseParentsFromDeathNote,
  planMarriageDeathDedup,
  stripVillagePrefix
};
