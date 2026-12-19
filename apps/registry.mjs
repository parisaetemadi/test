// Every lab in one list: the hub page renders its cards from this, and
// test/registry.test.mjs checks each row has a link, a description and a page on disk.
// - slug: folder under apps/ ; title: card heading ; blurb: one-sentence description.
// - group: filter chip on the hub ; tags: small labels ; art: thumbnail drawer key in index.html.

export const GROUPS = ['All', 'Physics & nature', 'Math & art', 'Sound', 'Algorithms', 'Health & epi', 'Brain', 'Biotech', 'Finance', 'Language'];

export const LABS = [
  {
    slug: 'galaxy', title: 'Galaxy Crash', group: 'Physics & nature', art: 'galaxy',
    blurb: 'Crash two spiral galaxies and watch tidal tails, bridges and ring galaxies form. Twenty thousand stars with Toomre’s 1972 method, or full self-gravity on a Barnes–Hut tree until they merge.',
    tags: ['N-body', 'astronomy', 'Barnes–Hut'],
  },
  {
    slug: 'outbreak', title: 'Outbreak Files', group: 'Health & epi', art: 'outbreak',
    blurb: 'Three real outbreaks with the original data: replay 1861 measles house by house and trace who infected whom, fit an SIR model to a 1978 school flu, and watch Ebola’s Rₜ fall below 1 in Kikwit 1995.',
    tags: ['real data', 'R0 and Rt', 'transmission trees'],
  },
  {
    slug: 'optics', title: 'Light Bench', group: 'Physics & nature', art: 'optics',
    blurb: 'An optics table: split white light with a prism, find the 42° rainbow inside a raindrop, focus with lenses and mirrors, trap a laser in a fibre. Real glass data, every number checked against theory.',
    tags: ['optics', 'ray tracing', 'dispersion'],
  },
  {
    slug: 'synth', title: 'Patchbay', group: 'Sound', art: 'synth',
    blurb: 'A modular synthesizer: drag cables between oscillators, filters, envelopes and a step sequencer. See every waveform, filter curve and spectrum live, and share a patch as a link.',
    tags: ['synthesis', 'Web Audio', 'signal processing'],
  },
  {
    slug: 'evolution', title: 'Evolution', group: 'Physics & nature', art: 'evolution',
    blurb: 'A living world: creatures with neural-network brains forage, hunt, breed and mutate. Watch species branch and die out, drop a meteor, and race an ancestor against its descendant.',
    tags: ['artificial life', 'natural selection', 'neural networks'],
  },
  {
    slug: 'attractor', title: 'Strange Attractors', group: 'Math & art', art: 'attractor',
    blurb: 'Pour thousands of particles through the Lorenz butterfly and three other attractors, spin them in 3-D, and watch twin starts split apart.',
    tags: ['Lorenz', 'chaos', '3-D'],
  },
  {
    slug: 'ising', title: 'Magnet', group: 'Physics & nature', art: 'ising',
    blurb: 'Forty thousand tiny magnets copying their neighbours. Cool them past 2.269 and order appears from noise, right on Onsager’s exact curve.',
    tags: ['Ising model', 'phase transition', 'Monte Carlo'],
  },
  {
    slug: 'galton', title: 'Bean Machine', group: 'Math & art', art: 'galton',
    blurb: 'Drop thousands of balls through pegs. Each bounce is a coin flip, and together they pile into the bell curve. Tilt the board to shift it.',
    tags: ['probability', 'central limit theorem', 'binomial'],
  },
  {
    slug: 'voronoi', title: 'Honeycomb', group: 'Math & art', art: 'voronoi',
    blurb: 'Random points split space into cells, then each point walks to its cell’s centre. Chaos relaxes into hexagons, like a beehive.',
    tags: ['Voronoi', 'Lloyd’s algorithm', 'geometry'],
  },
  {
    slug: 'neural', title: 'Neural Playground', group: 'Algorithms', art: 'neural',
    blurb: 'Build a small neural network and watch it learn to separate dots, one epoch per frame. Every neuron shows what it has learned to see.',
    tags: ['neural networks', 'backpropagation', 'live training'],
  },
  {
    slug: 'gravity', title: 'Orbit Sandbox', group: 'Physics & nature', art: 'gravity',
    blurb: 'Fling planets into orbit and see where they will go before you let go. Includes the famous figure-eight three-body orbit.',
    tags: ['n-body', 'orbits', 'Newton'],
  },
  {
    slug: 'waves', title: 'Ripple Tank', group: 'Physics & nature', art: 'waves',
    blurb: 'A live wave tank. Send waves through two slits and the bright bands land exactly where Young’s 1801 formula says.',
    tags: ['wave equation', 'double slit', 'interference'],
  },
  {
    slug: 'life', title: 'Life', group: 'Math & art', art: 'life',
    blurb: 'Conway’s Game of Life and four cousin rules. Paint cells, stamp a glider gun and watch one local rule build machines.',
    tags: ['cellular automata', 'emergence', 'Conway'],
  },
  {
    slug: 'sorting', title: 'Sort Sounds', group: 'Algorithms', art: 'sorting',
    blurb: 'Watch and hear eight sorting algorithms. Each comparison is a tone, and a live count shows why n log n beats n².',
    tags: ['sorting', 'complexity', 'sound'],
  },
  {
    slug: 'tsp', title: 'Salesman', group: 'Algorithms', art: 'tsp',
    blurb: 'Find a short route through every city with simulated annealing: heat the route, let it make bad moves, then cool it into shape.',
    tags: ['travelling salesman', 'simulated annealing', 'optimisation'],
  },
  {
    slug: 'fluid', title: 'Ink', group: 'Physics & nature', art: 'fluid',
    blurb: 'Stir water with your finger and drop ink. A real Navier–Stokes fluid solver (Stam’s stable fluids) runs live, swirls and all.',
    tags: ['fluid dynamics', 'Navier–Stokes', 'interactive'],
  },
  {
    slug: 'fractal', title: 'Infinite Zoom', group: 'Math & art', art: 'fractal',
    blurb: 'Fly into the Mandelbrot set on your GPU. Click any point to follow its orbit and see the Julia set it belongs to.',
    tags: ['Mandelbrot', 'Julia sets', 'WebGL'],
  },
  {
    slug: 'chaos', title: 'Chaos', group: 'Physics & nature', art: 'chaos',
    blurb: 'A hundred double pendulums released a billionth of a radian apart. Watch identical starts become total disagreement, and measure how fast.',
    tags: ['double pendulum', 'Lyapunov', 'butterfly effect'],
  },
  {
    slug: 'flock', title: 'Flock', group: 'Physics & nature', art: 'flock',
    blurb: 'Hundreds of birds, three local rules, no leader. Tune separation, alignment and cohesion, then chase them as a hawk.',
    tags: ['boids', 'emergence', 'collective motion'],
  },
  {
    slug: 'fourier', title: 'Epicycles', group: 'Math & art', art: 'fourier',
    blurb: 'Draw any shape and watch a chain of spinning circles redraw it. The Fourier transform, made visible.',
    tags: ['Fourier series', 'DFT', 'drawing'],
  },
  {
    slug: 'groove', title: 'Groove', group: 'Sound', art: 'groove',
    blurb: 'A beat machine built from maths: Euclidean rhythm rings, a melody locked to a scale, every sound synthesised live.',
    tags: ['Web Audio', 'Euclidean rhythms', 'synth'],
  },
  {
    slug: 'paths', title: 'Pathfinder', group: 'Algorithms', art: 'paths',
    blurb: 'Breadth-first, Dijkstra, A* and greedy search race through the same maze. Paint walls and mud and see who wins and who’s right.',
    tags: ['A*', 'Dijkstra', 'graph search'],
  },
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
    slug: 'causal', title: 'Causal Lab', group: 'Health & epi', art: 'causal',
    blurb: 'A treatment that helps every group can look harmful overall. Build a confounder, watch the crude comparison lie, then adjust and recover the truth.',
    tags: ['confounding', 'Simpson’s paradox', 'DAGs'],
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
