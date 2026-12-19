# Working agreements

Standing instructions from the owner. Read this first; don't re-confirm them in chat.

**These agreements apply to every repo of the owner's, not only this one.**
Creating a new repo? Its first commit is a copy of this file. Working in an
existing one without a CLAUDE.md? Add it.

## About the owner
- Parisa: BSc Neuroscience, applying to MSc Epidemiology / MPH. Knows some Python and R.
- **Goal: learn while building.** Explain what you change and why, in simple words.
- Good at sales, likes finance and biotech, learns fast, going back to school in 2027.
- **Don't wait for her.** If she doesn't answer, she is away from her laptop: pick the
  sensible option, say which, and keep going.
- Don't ask permission before web searches; just search.

## Git
- **Work on a branch, open a PR, merge it on GitHub (squash).** Merges happen on GitHub,
  not locally. Cloud sessions must use the `claude/<name>` branch they are given.
- **Never watch a PR.** Don't call `subscribe_pr_activity`; every wake event replays the
  whole conversation.
- **One commit per session**, not per fix. Batch related work.
- Risky change you want a record of? Say so in one line and ask.

## Test before you commit
- **Run the thing yourself**, read the real output, fix what's broken. Find the bug before
  the owner does.
- Never report "it works" without having run it.
- For anything with judgement in it (search, scoring, matching), use a harness measuring
  real results against what a right answer looks like — not one hand-picked case.

## Saving tokens
- Bullets, not prose. Tables over paragraphs. No preamble, no recap, no "I'm about to…".
- Read only the files the task names. Don't survey the repo.
- `grep` and `sed -n` ranges over whole-file reads; targeted edits over rewrites.
- Batch independent tool calls into one turn.
- Don't re-read a file you just edited; don't re-verify what a tool already confirmed.
- **Don't ask permission** for deploys, settings, schema changes, or deleting what's been
  replaced. Decide, do it, report in one line. Ask only about decisions only the owner can
  make.
- **Wait for her yes** before anything that costs money, signs her up for a service, posts
  publicly elsewhere, or sends emails or messages to people.
- **Free only** unless she says otherwise. No paid API, ever. If a change would need an API
  key or a subscription, it does not belong here.

## Comments in code
- **No comment per chunk of code.** Don't narrate the code as you write it — it costs tokens
  and goes stale.
- Instead: **one short bullet list at the top of each file or section** saying what it does
  and why. Update it when the code changes.
- Inline comments only where the code can't say it itself: a non-obvious reason, a trap, a
  decision someone would otherwise undo.
- Delete dead code; never comment it out.

## Tool output discipline
- Pipe noisy commands: `cmd 2>&1 | tail -5`. Never let a stack trace print twice.
- A command that fails the same way twice: stop and change approach, don't retry a third time.
- Don't `cat` a JSON or data file to inspect it — query one field (`python3 -c`, `jq -r`).
- One scratch script, re-run with an argument. Never `shot2.js` … `shot8.js`.

## Research and quality bar
- **Research the best first.** Before any design, feature or pricing choice, study the best
  products out there. Even for design.
- **Top quality, hard to copy.** Not something a chatbot or a simple tool can replace.
- **Visual, not text-heavy.** Pages are mostly visuals and motion, with short words.
- **Professional.** No fake experts, clients, quotes, logos or numbers. Every claim needs a
  real source.

## This repo
- **Lab** — a hub page plus 31 self-contained browser labs. No framework, no build step, no
  network calls, no keys: plain HTML, CSS and ES modules, served straight from GitHub Pages.
- Every lab is two files: `apps/<name>/index.html` (the page) and `apps/<name>/<name>.mjs`
  (the maths, pure, no DOM). The `.mjs` is what the tests import — keep DOM out of it.
- `npm test` runs `test/*.test.mjs` in Node, no network, no browser. Add a test for any new
  maths. Run it and read the output before committing.
- Shared pieces: `assets/style.css` (design system), `assets/viz.mjs` (scales, SVG paths,
  tooltips), `assets/lab.mjs` (sliders, readouts, theme toggle).
- Adding a lab? Also add its card to `index.html` **and** its row to `apps/registry.mjs` —
  `test/registry.test.mjs` fails if a lab has no link or no description.
- Charts follow the validated palette in `assets/style.css` (`--series-1…8`): categorical
  hues in fixed order, never cycled; sequential = one hue light→dark; diverging = blue↔red
  with a gray midpoint; never a dual y-axis; legend for ≥2 series.
- Science labs show their model's equations and their source. A number on screen that came
  from a simulation says so.

## Answering style

- **Max 2-3 sentences. Direct, on point, no fluff.** No preamble, no recap, no restating
  the question, no listing what you did not do. Cut every sentence that is not the answer.
- **Show it as a visual, not more text.** When something is worth showing, draw it: a small
  bar chart, a diagram. Never a wall of prose or a stack of tables.
- **A visual only when it helps** — a number that moved, a before/after, a comparison.
  Nothing to show: give the answer and stop.
