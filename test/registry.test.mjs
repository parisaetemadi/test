// Every lab in the registry has a page, a description, and a card on the hub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { LABS, GROUPS } from '../apps/registry.mjs';

const root = new URL('../', import.meta.url);

test('each registry row has a page, a module, a blurb and a known group', () => {
  for (const l of LABS) {
    assert.ok(existsSync(new URL(`apps/${l.slug}/index.html`, root)), `${l.slug} page`);
    assert.ok(existsSync(new URL(`apps/${l.slug}/${l.slug}.mjs`, root)), `${l.slug} module`);
    assert.ok(l.blurb.length > 40, `${l.slug} blurb`);
    assert.ok(GROUPS.includes(l.group), `${l.slug} group`);
  }
});

test('every lab folder is in the registry', () => {
  const dirs = readdirSync(new URL('apps/', root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.deepEqual(dirs.sort(), LABS.map((l) => l.slug).sort());
});

test('hub renders cards from the registry and links each one', () => {
  const hub = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(hub, /from '\.\/apps\/registry\.mjs'/);
  assert.match(hub, /href: `apps\/\$\{lab\.slug\}\/`/);
  const art = hub.slice(hub.indexOf('const ART'));
  for (const l of LABS) assert.ok(art.includes(`  ${l.art}(g)`), `${l.slug} thumbnail`);
});

test('lab modules stay DOM-free so Node can test them', () => {
  for (const l of LABS) {
    const src = readFileSync(new URL(`apps/${l.slug}/${l.slug}.mjs`, root), 'utf8');
    assert.ok(!/\b(document|window)\.[a-zA-Z]/.test(src), `${l.slug} touches the DOM`);
  }
});
