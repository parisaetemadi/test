// French conjugation engine, pure.
// - Six tenses: présent, imparfait, passé composé, futur simple, conditionnel présent, subjonctif présent.
// - Regular groups: -er (with -cer/-ger, e→è, é→è, -eler/-eter doubling, -yer), -ir (finir type), -re (vendre type).
// - Irregulars are tables of present + participle + stems; everything else is derived by rule:
//   imparfait from the nous-present stem, subjonctif from the ils-present stem (nous/vous = imparfait),
//   futur/conditionnel from the infinitive or an irregular stem.
// - Passé composé uses être for the "Dr & Mrs Vandertramp" verbs (intransitive use) and shows agreement as (e)(s).
// - je elides to j' before a vowel or a mute h.

export const TENSES = ['present', 'imparfait', 'passe', 'futur', 'conditionnel', 'subjonctif'];
export const TENSE_NAMES = {
  present: 'Présent', imparfait: 'Imparfait', passe: 'Passé composé',
  futur: 'Futur simple', conditionnel: 'Conditionnel', subjonctif: 'Subjonctif',
};
export const PRONOUNS = ['je', 'tu', 'il/elle', 'nous', 'vous', 'ils/elles'];

const I = (pres, pp, extra = {}) => ({ pres: pres.split(' '), pp, ...extra });

export const IRREGULAR = {
  'être': I('suis es est sommes êtes sont', 'été', { fut: 'ser', impf: 'ét', subj: 'sois sois soit soyons soyez soient' }),
  avoir: I('ai as a avons avez ont', 'eu', { fut: 'aur', subj: 'aie aies ait ayons ayez aient' }),
  aller: I('vais vas va allons allez vont', 'allé', { fut: 'ir', subj: 'aille ailles aille allions alliez aillent' }),
  faire: I('fais fais fait faisons faites font', 'fait', { fut: 'fer', subj: 'fasse fasses fasse fassions fassiez fassent' }),
  dire: I('dis dis dit disons dites disent', 'dit'),
  pouvoir: I('peux peux peut pouvons pouvez peuvent', 'pu', { fut: 'pourr', subj: 'puisse puisses puisse puissions puissiez puissent' }),
  vouloir: I('veux veux veut voulons voulez veulent', 'voulu', { fut: 'voudr', subj: 'veuille veuilles veuille voulions vouliez veuillent' }),
  savoir: I('sais sais sait savons savez savent', 'su', { fut: 'saur', subj: 'sache saches sache sachions sachiez sachent' }),
  valoir: I('vaux vaux vaut valons valez valent', 'valu', { fut: 'vaudr', subj: 'vaille vailles vaille valions valiez vaillent' }),
  venir: I('viens viens vient venons venez viennent', 'venu', { fut: 'viendr' }),
  tenir: I('tiens tiens tient tenons tenez tiennent', 'tenu', { fut: 'tiendr' }),
  prendre: I('prends prends prend prenons prenez prennent', 'pris'),
  mettre: I('mets mets met mettons mettez mettent', 'mis'),
  voir: I('vois vois voit voyons voyez voient', 'vu', { fut: 'verr' }),
  devoir: I('dois dois doit devons devez doivent', 'dû', { fut: 'devr' }),
  recevoir: I('reçois reçois reçoit recevons recevez reçoivent', 'reçu', { fut: 'recevr' }),
  partir: I('pars pars part partons partez partent', 'parti'),
  sortir: I('sors sors sort sortons sortez sortent', 'sorti'),
  dormir: I('dors dors dort dormons dormez dorment', 'dormi'),
  sentir: I('sens sens sent sentons sentez sentent', 'senti'),
  servir: I('sers sers sert servons servez servent', 'servi'),
  ouvrir: I('ouvre ouvres ouvre ouvrons ouvrez ouvrent', 'ouvert'),
  offrir: I('offre offres offre offrons offrez offrent', 'offert'),
  courir: I('cours cours court courons courez courent', 'couru', { fut: 'courr' }),
  mourir: I('meurs meurs meurt mourons mourez meurent', 'mort', { fut: 'mourr' }),
  boire: I('bois bois boit buvons buvez boivent', 'bu'),
  croire: I('crois crois croit croyons croyez croient', 'cru'),
  lire: I('lis lis lit lisons lisez lisent', 'lu'),
  'écrire': I('écris écris écrit écrivons écrivez écrivent', 'écrit'),
  vivre: I('vis vis vit vivons vivez vivent', 'vécu'),
  suivre: I('suis suis suit suivons suivez suivent', 'suivi'),
  'connaître': I('connais connais connaît connaissons connaissez connaissent', 'connu'),
  'naître': I('nais nais naît naissons naissez naissent', 'né'),
  plaire: I('plais plais plaît plaisons plaisez plaisent', 'plu'),
  rire: I('ris ris rit rions riez rient', 'ri'),
  conduire: I('conduis conduis conduit conduisons conduisez conduisent', 'conduit'),
  craindre: I('crains crains craint craignons craignez craignent', 'craint'),
  peindre: I('peins peins peint peignons peignez peignent', 'peint'),
  battre: I('bats bats bat battons battez battent', 'battu'),
  envoyer: I('envoie envoies envoie envoyons envoyez envoient', 'envoyé', { fut: 'enverr' }),
};

// Verbs that conjugate like a model verb; the differing head is swapped (construire ← conduire).
const DERIVED = {
  devenir: 'venir', revenir: 'venir', parvenir: 'venir', obtenir: 'tenir', maintenir: 'tenir', appartenir: 'tenir', retenir: 'tenir',
  comprendre: 'prendre', apprendre: 'prendre', surprendre: 'prendre', reprendre: 'prendre',
  permettre: 'mettre', promettre: 'mettre', admettre: 'mettre', remettre: 'mettre',
  revoir: 'voir', découvrir: 'ouvrir', couvrir: 'ouvrir', souffrir: 'offrir',
  repartir: 'partir', ressortir: 'sortir', endormir: 'dormir', ressentir: 'sentir', mentir: 'sentir',
  construire: 'conduire', détruire: 'conduire', produire: 'conduire', traduire: 'conduire', réduire: 'conduire', introduire: 'conduire',
  reconnaître: 'connaître', paraître: 'connaître', apparaître: 'connaître', disparaître: 'connaître',
  décrire: 'écrire', inscrire: 'écrire', relire: 'lire', sourire: 'rire', survivre: 'vivre', poursuivre: 'suivre',
  apercevoir: 'recevoir', décevoir: 'recevoir', concevoir: 'recevoir', combattre: 'battre', débattre: 'battre',
  éteindre: 'peindre', atteindre: 'peindre', plaindre: 'craindre', refaire: 'faire', défaire: 'faire',
  renvoyer: 'envoyer', déplaire: 'plaire',
};

export const ETRE_VERBS = new Set(['aller', 'venir', 'devenir', 'revenir', 'parvenir', 'arriver', 'partir', 'repartir', 'entrer', 'rentrer', 'sortir', 'ressortir', 'monter', 'descendre', 'naître', 'mourir', 'rester', 'tomber', 'retourner', 'passer', 'apparaître', 'décéder']);

const H_ASPIRE = new Set(['haïr', 'hurler', 'heurter', 'hacher', 'hausser', 'hanter', 'harceler', 'hisser', 'huer']);

const E_GRAVE = /e([bcdfghjklmnpqrstvwxz])er$/;
const E_ACUTE = /é([bcdfghjklmnpqrstvwxz]+)er$/;
const DOUBLE = new Set(['appeler', 'rappeler', 'jeter', 'rejeter', 'projeter', 'renouveler', 'épeler']);

/** Which regular pattern an -er verb follows, if any special. */
function erKind(v) {
  if (DOUBLE.has(v)) return 'double';
  if (/[ou]yer$/.test(v) || /ayer$/.test(v)) return 'yer';
  if (/cer$/.test(v)) return 'cer';
  if (/ger$/.test(v)) return 'ger';
  if (E_ACUTE.test(v)) return 'eacute';
  if (E_GRAVE.test(v)) return 'egrave';
  return 'plain';
}

/** Stem used before a mute -e ending (je/tu/il/ils present & subjunctive) for -er verbs. */
function muteStem(v) {
  const stem = v.slice(0, -2);
  switch (erKind(v)) {
    case 'double': return stem + stem.at(-1);
    case 'yer': return stem.slice(0, -1) + 'i';
    case 'egrave': return stem.replace(/e([^e]+)$/, 'è$1');
    case 'eacute': return stem.replace(/é([^é]+)$/, 'è$1');
    default: return stem;
  }
}

function presentRegular(v) {
  if (v.endsWith('er')) {
    const s = v.slice(0, -2), m = muteStem(v), k = erKind(v);
    const nous = k === 'cer' ? s.slice(0, -1) + 'çons' : k === 'ger' ? s + 'eons' : s + 'ons';
    return [m + 'e', m + 'es', m + 'e', nous, s + 'ez', m + 'ent'];
  }
  if (v.endsWith('ir')) {
    const s = v.slice(0, -2);
    return [s + 'is', s + 'is', s + 'it', s + 'issons', s + 'issez', s + 'issent'];
  }
  if (v.endsWith('re')) {
    const s = v.slice(0, -2);
    return [s + 's', s + 's', s, s + 'ons', s + 'ez', s + 'ent'];
  }
  return null;
}

function participleRegular(v) {
  if (v.endsWith('er')) return v.slice(0, -2) + 'é';
  if (v.endsWith('ir')) return v.slice(0, -2) + 'i';
  if (v.endsWith('re')) return v.slice(0, -2) + 'u';
  return null;
}

function futureStemRegular(v) {
  if (v.endsWith('re')) return v.slice(0, -1);
  if (v.endsWith('er')) {
    const k = erKind(v);
    if (k === 'double' || k === 'egrave' || k === 'yer') return muteStem(v) + 'er';
    return v;
  }
  return v;
}

/** Resolve a verb to its table: { pres, pp, fut, impf, subj } with derived prefixes applied. */
export function lookup(verb) {
  const v = verb.trim().toLowerCase();
  if (IRREGULAR[v]) return { verb: v, ...IRREGULAR[v], irregular: true };
  const base = DERIVED[v];
  if (base) {
    const b = IRREGULAR[base];
    let k = 0;
    while (k < Math.min(v.length, base.length) && v.at(-1 - k) === base.at(-1 - k)) k++;
    const bHead = base.slice(0, base.length - k), vHead = v.slice(0, v.length - k);
    const add = (x) => (x == null ? x : x.startsWith(bHead) ? vHead + x.slice(bHead.length) : x);
    return {
      verb: v, irregular: true, base,
      pres: b.pres.map(add), pp: add(b.pp),
      fut: b.fut ? add(b.fut) : undefined, impf: b.impf ? add(b.impf) : undefined,
      subj: b.subj ? b.subj.split(' ').map(add).join(' ') : undefined,
    };
  }
  const pres = presentRegular(v);
  if (!pres) return null;
  return { verb: v, pres, pp: participleRegular(v), fut: futureStemRegular(v), irregular: false };
}

const IMPF = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const FUT = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];
const COND = IMPF;
const SUBJ = ['e', 'es', 'e', 'ions', 'iez', 'ent'];

/** Before an ending starting with i, -cer/-ger stems lose their ç / e. */
const softJoin = (stem, end) => (end[0] === 'i' ? stem.replace(/ç$/, 'c').replace(/(g)e$/, '$1') : stem) + end;

export function conjugate(verb, tense) {
  const t = lookup(verb);
  if (!t) return null;
  const v = t.verb;
  const nousStem = t.impf || t.pres[3].replace(/ons$/, '');
  switch (tense) {
    case 'present': return t.pres.slice();
    case 'imparfait': return IMPF.map((e) => softJoin(nousStem, e));
    case 'futur': return FUT.map((e) => (t.fut || futureStemRegular(v)) + e);
    case 'conditionnel': return COND.map((e) => (t.fut || futureStemRegular(v)) + e);
    case 'subjonctif': {
      if (t.subj) return t.subj.split(' ');
      const ils = t.pres[5].replace(/ent$/, '');
      return SUBJ.map((e, i) => (i === 3 || i === 4 ? softJoin(nousStem, e) : ils + e));
    }
    case 'passe': {
      const etre = ETRE_VERBS.has(v);
      const aux = etre ? IRREGULAR['être'].pres : IRREGULAR.avoir.pres;
      const pp = t.pp;
      const agree = etre ? [pp + '(e)', pp + '(e)', pp, pp + '(e)s', pp + '(e)(s)', pp + 's'] : new Array(6).fill(pp);
      return aux.map((a, i) => a + ' ' + agree[i]);
    }
    default: return null;
  }
}

const startsVowel = (w) => /^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(w) || (/^h/i.test(w) && !H_ASPIRE.has(w));

/** Full display line with pronoun, elision and "que" for the subjunctive. */
export function withPronoun(form, person, tense) {
  let p = PRONOUNS[person];
  if (person === 0 && startsVowel(form)) p = "j'";
  let line = p === "j'" ? p + form : p + ' ' + form;
  if (tense === 'subjonctif') line = (person === 2 || person === 5 ? "qu'" : 'que ') + line;
  return line;
}

/** Accent- and case-insensitive comparison; returns 'exact' | 'accents' | 'wrong'. */
export function check(answer, form) {
  const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[’']/g, "'");
  const plain = (s) => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const variants = [form, form.replace(/\(e\)|\(s\)/g, '')];
  if (/ai(e|es|ent)$/.test(form) && /ayer$/.test(form)) variants.push(form.replace(/ai/, 'ay'));
  answer = norm(answer).replace(/^(que |qu')?(je |j'|tu |il |elle |on |nous |vous |ils |elles )/, '');
  const a = norm(answer);
  if (variants.some((f) => norm(f) === a)) return 'exact';
  if (variants.some((f) => plain(f) === plain(answer))) return 'accents';
  return 'wrong';
}

export const COMMON = ['être', 'avoir', 'aller', 'faire', 'dire', 'pouvoir', 'vouloir', 'savoir', 'venir', 'prendre', 'mettre', 'voir', 'devoir', 'partir', 'parler', 'aimer', 'finir', 'choisir', 'vendre', 'attendre', 'manger', 'commencer', 'acheter', 'appeler', 'préférer', 'payer', 'boire', 'lire', 'écrire', 'connaître', 'recevoir', 'ouvrir', 'tenir', 'croire', 'vivre', 'courir', 'mourir', 'naître', 'devenir', 'comprendre', 'envoyer', 'jeter', 'nettoyer', 'réussir', 'répondre', 'habiter', 'sortir', 'dormir', 'conduire', 'rire'];
