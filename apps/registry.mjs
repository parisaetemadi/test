// Every lab in one list: the hub page renders its cards from this, and
// test/registry.test.mjs checks each row has a link, a description and a page on disk.
// - slug: folder under apps/ ; title: card heading ; blurb: one-sentence description.
// - group: filter chip on the hub ; tags: small labels ; art: thumbnail drawer key in index.html.

export const GROUPS = ['All', 'Health & epi', 'Brain', 'Biotech', 'Finance', 'Math & art', 'Language'];

export const LABS = [
  {
    slug: 'epidemic', title: 'Epidemic Lab', group: 'Health & epi', art: 'epidemic',
    blurb: 'Watch an outbreak spread through 1,200 agents, then bend the curve with vaccination, distancing and isolation. A SEIR model runs alongside as a check.',
    tags: ['agent-based', 'SEIR', 'R₀'],
  },
  {
    slug: 'neuron', title: 'Neuron Lab', group: 'Brain', art: 'neuron',
    blurb: 'The Hodgkin–Huxley equations, live. Inject current, block sodium or potassium channels and watch the action potential and its gates respond.',
    tags: ['Hodgkin–Huxley', 'ion channels', 'ODE'],
  },
  {
    slug: 'bayes', title: 'Test Accuracy', group: 'Health & epi', art: 'bayes',
    blurb: 'Why a 99%-accurate test can still be wrong most of the time. Move prevalence, sensitivity and specificity and see 1,000 people sort into true and false results.',
    tags: ['PPV / NPV', 'Bayes', 'screening'],
  },
  {
    slug: 'survival', title: 'Survival Lab', group: 'Health & epi', art: 'survival',
    blurb: 'Simulate a two-arm trial with censoring, then read it the way a paper does: Kaplan–Meier curves, number at risk, median survival and a log-rank test.',
    tags: ['Kaplan–Meier', 'log-rank', 'hazard ratio'],
  },
  {
    slug: 'power', title: 'Power & Sample Size', group: 'Health & epi', art: 'power',
    blurb: 'How many people does a study need? Power curves for comparing two proportions or two means, with the null and alternative distributions drawn.',
    tags: ['power', 'α / β', 'study design'],
  },
  {
    slug: 'deident', title: 'PHI Scrubber', group: 'Health & epi', art: 'deident',
    blurb: 'Paste a clinical note and watch names, dates, phone numbers, addresses and IDs get found and replaced — all in your browser, nothing sent anywhere.',
    tags: ['de-identification', 'HIPAA Safe Harbor', 'regex'],
  },
  {
    slug: 'circadian', title: 'Circadian Light', group: 'Brain', art: 'circadian',
    blurb: 'How much does your screen at night delay your body clock? A melanopic-light model of melatonin suppression across a 24-hour day.',
    tags: ['melanopsin', 'melatonin', 'sleep'],
  },
  {
    slug: 'sequence', title: 'Sequence Lab', group: 'Biotech', art: 'sequence',
    blurb: 'Paste DNA and get every open reading frame in six frames, the translated protein, GC content along the strand, and a codon-usage map.',
    tags: ['ORF finder', 'translation', 'GC skew'],
  },
  {
    slug: 'volcano', title: 'Expression Explorer', group: 'Biotech', art: 'volcano',
    blurb: 'A simulated RNA-seq experiment: moderated t-tests on 2,000 genes, Benjamini–Hochberg FDR, an interactive volcano plot and a clustered heatmap of the hits.',
    tags: ['volcano plot', 'FDR', 'clustering'],
  },
  {
    slug: 'options', title: 'Options Lab', group: 'Finance', art: 'options',
    blurb: 'Build a multi-leg options strategy and see its payoff today and at expiry, every Greek, and the implied volatility that backs out of a market price.',
    tags: ['Black–Scholes', 'Greeks', 'implied vol'],
  },
  {
    slug: 'montecarlo', title: 'Portfolio Futures', group: 'Finance', art: 'montecarlo',
    blurb: 'Ten thousand possible futures for a portfolio. A fan chart of outcomes, the odds of hitting a goal, and how deep the worst drawdowns go.',
    tags: ['Monte Carlo', 'GBM', 'drawdown'],
  },
  {
    slug: 'turing', title: 'Turing Patterns', group: 'Math & art', art: 'turing',
    blurb: 'Two chemicals, one rule, endless forms. A Gray–Scott reaction–diffusion system that grows coral, spots, stripes and dividing cells as you paint.',
    tags: ['reaction–diffusion', 'morphogenesis', 'generative'],
  },
  {
    slug: 'conjugate', title: 'Conjugueur', group: 'Language', art: 'conjugate',
    blurb: 'A French conjugation engine — regular groups, 40+ irregular verbs, six tenses — plus a drill mode that learns which forms you keep missing.',
    tags: ['French', 'verbs', 'spaced practice'],
  },
];
