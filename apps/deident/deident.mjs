// Rule-based de-identification of clinical text, pure.
// - find(): returns non-overlapping spans { start, end, type, text } for HIPAA Safe Harbor identifier kinds.
// - Names need evidence (a title, a label like "Patient:", a known first name, or a repeat of an
//   already-found name) so eponyms such as "Parkinson disease" or "Down syndrome" survive.
// - scrub(): replace spans with [TAGS], consistent fake surrogates, or █ blocks; dates can be
//   shifted by a fixed number of days so intervals between visits are kept.
// - Rules, not a model: a floor, not a certificate — nicknames, misspellings and rare names slip.

export const TYPES = ['NAME', 'DATE', 'AGE', 'PHONE', 'EMAIL', 'SSN', 'MRN', 'ID', 'ADDRESS', 'ZIP', 'URL', 'IP'];

const FIRST = new Set(`james john robert michael william david richard joseph thomas charles christopher daniel matthew anthony mark donald steven paul andrew joshua kenneth kevin brian george timothy ronald edward jason jeffrey ryan jacob gary nicholas eric jonathan stephen larry justin scott brandon benjamin samuel gregory alexander frank patrick raymond jack dennis jerry tyler aaron jose adam nathan henry douglas zachary peter kyle ethan walter noah jeremy christian keith roger terry gerald harold sean austin carl arthur lawrence dylan jesse jordan bryan billy joe bruce gabriel logan albert willie alan juan wayne elijah randy roy vincent ralph eugene russell bobby mason philip louis mary patricia jennifer linda elizabeth barbara susan jessica sarah karen lisa nancy betty margaret sandra ashley kimberly emily donna michelle carol amanda dorothy melissa deborah stephanie rebecca sharon laura cynthia kathleen amy angela shirley anna brenda pamela emma nicole helen samantha katherine christine debra rachel carolyn janet catherine maria heather diane ruth julie olivia joyce virginia victoria kelly lauren christina joan evelyn judith megan andrea cheryl hannah jacqueline martha gloria teresa ann sara madison frances kathryn janice jean abigail alice judy sophia grace denise amber doris marilyn danielle beverly isabella theresa diana natalie brittany charlotte marie kayla alexis lori parisa ali reza sara fatima mohammed ahmed wei li mei hiroshi yuki priya raj sanjay carlos luis ana sofia lucia mateo pierre jean luc sophie camille`.split(/\s+/));

const TITLE = String.raw`(?:Dr|Mr|Mrs|Ms|Miss|Prof|Nurse|Pt)\.?`;
const CAP = String.raw`[A-Z][a-z'’-]+`;
const MONTH = String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)`;
const STREET = String.raw`(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Place|Pl|Terrace|Crescent|Cres)`;

const RULES = [
  ['EMAIL', /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g],
  ['URL', /\bhttps?:\/\/[^\s)]+|\bwww\.[^\s)]+/g],
  ['IP', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ['SSN', /\b\d{3}-\d{2}-\d{4}\b/g],
  ['PHONE', /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g],
  ['MRN', /\b(?:MRN|Medical Record(?: Number)?|Record #|Chart #)\s*[:#]?\s*[A-Z]{0,3}\d{5,10}\b/gi],
  ['ID', /\b(?:Acct|Account|Policy|Member ID|Insurance ID|License|Lic|Health Card|HCN|Device(?: serial)?|Serial)(?:\s*(?:No\.?|Number|#))?\s*[:#]?\s*(?=[A-Z0-9-]*\d)[A-Z0-9-]{5,}\b/gi],
  ['DATE', new RegExp(String.raw`\b(?:\d{1,2}[\/.-]\d{1,2}[\/.-](?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2}|${MONTH}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+${MONTH}\.?,?\s+\d{4}|${MONTH}\.?\s+\d{4}|${MONTH}\.?\s+\d{1,2}(?:st|nd|rd|th)?)\b`, 'g')],
  ['ADDRESS', new RegExp(String.raw`\b\d{1,6}\s+(?:${CAP}\s+){1,3}${STREET}\.?(?:,?\s+(?:Apt|Unit|Suite|#)\s*\w+)?`, 'g')],
  ['ZIP', /\b\d{5}(?:-\d{4})?\b(?=\s*(?:$|[.,;)\n]))|\b[A-Z]\d[A-Z]\s?\d[A-Z]\d\b/g],
  ['AGE', /\b(?:9\d|1[0-1]\d)(?=[\s-]*(?:years?|yrs?|y\/?o|year-old|-year-old)\b)|\b(?:aged?|age:)\s*(?:9\d|1[0-1]\d)\b/gi],
];

const NAME_RULES = [
  new RegExp(String.raw`\b${TITLE}\s+(${CAP}(?:\s+${CAP})?)`, 'g'),
  new RegExp(String.raw`\b(?:Patient|Name|Pt name|Patient name|[Ff]irst name|[Gg]iven name|[Ll]ast name|[Ss]urname|[Ff]amily name|Seen by|Attending|Referred by|Signed|Contact|Mother|Father|Wife|Husband|Daughter|Son|Sister|Brother|Spouse|Partner|NOK|Emergency contact)\s*[:,-]?\s*(${CAP}(?:\s+(?:[A-Z]\.\s*)?${CAP})?)`, 'g'),
  new RegExp(String.raw`\b(${CAP},\s+${CAP})\b(?=\s*(?:\(|DOB|MRN|,|$))`, 'g'),
];

const NOT_NAME = new Set('the patient he she they his her this that today tomorrow yesterday mother father monday tuesday wednesday thursday friday saturday sunday history plan assessment exam diagnosis medications allergies none no yes denies reports and with for was is has had being'.split(' '));

function pushRegex(spans, type, re, text, group = 0) {
  re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    const t = m[group];
    if (!t) continue;
    const start = m.index + (group ? m[0].indexOf(t) : 0);
    spans.push({ start, end: start + t.length, type, text: t });
    if (m[0].length === 0) re.lastIndex++;
  }
}

export function find(text) {
  const spans = [];
  for (const [type, re] of RULES) pushRegex(spans, type, re, text);
  for (const re of NAME_RULES) pushRegex(spans, 'NAME', re, text, 1);

  // Known first name followed by a capitalised word.
  const fn = new RegExp(String.raw`\b(${CAP})\s+(${CAP})\b`, 'g');
  let m;
  while ((m = fn.exec(text))) {
    if (FIRST.has(m[1].toLowerCase()) && !NOT_NAME.has(m[2].toLowerCase())) {
      spans.push({ start: m.index, end: m.index + m[0].length, type: 'NAME', text: m[0] });
    }
    fn.lastIndex = m.index + m[1].length + 1;
  }

  let clean = resolve(spans.filter((s) => s.type !== 'NAME' || !NOT_NAME.has(s.text.toLowerCase())));

  // Every token of a found name is a name wherever it appears again ("Mr. Okafor" → later "Okafor").
  const tokens = new Set();
  for (const s of clean) if (s.type === 'NAME') for (const t of s.text.split(/[\s,]+/)) if (t.length > 2 && /^[A-Z]/.test(t)) tokens.add(t.replace(/\.$/, ''));
  if (tokens.size) {
    const re = new RegExp(String.raw`\b(?:${[...tokens].map(esc).join('|')})\b`, 'g');
    const extra = [];
    pushRegex(extra, 'NAME', re, text);
    clean = resolve(clean.concat(extra));
  }
  return clean;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PRIORITY = { EMAIL: 9, URL: 9, SSN: 8, MRN: 8, ID: 8, PHONE: 7, IP: 7, ADDRESS: 6, DATE: 5, AGE: 5, NAME: 4, ZIP: 3 };

/** Keep the longest / highest-priority span where spans overlap. */
function resolve(spans) {
  const sorted = spans.slice().sort((a, b) => (b.end - b.start) - (a.end - a.start) || PRIORITY[b.type] - PRIORITY[a.type]);
  const taken = [];
  for (const s of sorted) if (!taken.some((t) => s.start < t.end && t.start < s.end)) taken.push(s);
  return taken.sort((a, b) => a.start - b.start);
}

const FAKE_FIRST = ['Alex', 'Jordan', 'Sam', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Avery', 'Quinn'];
const FAKE_LAST = ['Rivera', 'Chen', 'Novak', 'Haddad', 'Moreau', 'Kim', 'Silva', 'Okoye', 'Larsen', 'Patel'];

function parseDate(s) {
  const d = new Date(s.replace(/(\d)(st|nd|rd|th)/, '$1'));
  if (!Number.isNaN(+d) && /\d{4}/.test(s)) return d;
  const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(y, +m[1] - 1, +m[2]); }
  return null;
}

/**
 * mode: 'tag' | 'surrogate' | 'redact'. shiftDays: integer, applied to parseable dates in every mode.
 * Returns { text, spans, map, pieces } — pieces alternate plain strings and { type, orig, rep } for display.
 */
export function scrub(text, { mode = 'tag', shiftDays = 0 } = {}) {
  const spans = find(text);
  const map = new Map();
  const counters = {};
  let out = '', last = 0;
  const pieces = [];
  for (const s of spans) {
    out += text.slice(last, s.start);
    pieces.push(text.slice(last, s.start));
    let rep;
    if (s.type === 'DATE' && shiftDays) {
      const d = parseDate(s.text);
      if (d) {
        d.setDate(d.getDate() + shiftDays);
        rep = d.toISOString().slice(0, 10);
      }
    }
    if (!rep) {
      if (mode === 'redact') rep = '█'.repeat(Math.max(3, s.text.length));
      else if (mode === 'surrogate') {
        const key = s.type + '|' + s.text.toLowerCase();
        if (!map.has(key)) {
          const i = (counters[s.type] = (counters[s.type] || 0) + 1);
          map.set(key, surrogate(s.type, i, s.text));
        }
        rep = map.get(key);
      } else rep = `[${s.type}]`;
    }
    out += rep;
    pieces.push({ type: s.type, orig: s.text, rep });
    last = s.end;
  }
  out += text.slice(last);
  pieces.push(text.slice(last));
  return { text: out, spans, map, pieces };
}

function surrogate(type, i, orig) {
  switch (type) {
    case 'NAME': return orig.includes(' ') || orig.includes(',') ? `${FAKE_FIRST[i % 10]} ${FAKE_LAST[(i * 3) % 10]}` : FAKE_LAST[(i * 3) % 10];
    case 'PHONE': return `555-01${String(i).padStart(2, '0')}`;
    case 'EMAIL': return `person${i}@example.org`;
    case 'SSN': return `000-00-${String(i).padStart(4, '0')}`;
    case 'MRN': return `MRN ${String(9000000 + i)}`;
    case 'ID': return `ID-${String(100000 + i)}`;
    case 'ADDRESS': return `${100 + i} Example Street`;
    case 'ZIP': return '00000';
    case 'URL': return 'https://example.org';
    case 'IP': return '192.0.2.' + i;
    case 'AGE': return '90+';
    default: return `[${type}]`;
  }
}

/** Score found spans against labelled ones: per-type recall & precision by character overlap. */
export function score(text, gold) {
  const found = find(text);
  const res = {};
  const overlap = (a, b) => a.start < b.end && b.start < a.end;
  for (const g of gold) {
    const r = (res[g.type] ||= { tp: 0, fn: 0, fp: 0 });
    if (found.some((f) => overlap(f, g))) r.tp++; else r.fn++;
  }
  for (const f of found) {
    if (!gold.some((g) => overlap(f, g))) (res[f.type] ||= { tp: 0, fn: 0, fp: 0 }).fp++;
  }
  return { res, found };
}
