// @ts-check
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = (/** @type {string} */ path) => readFileSync(join(ROOT, path), 'utf8');

/** @param {string} dir @returns {string[]} */
function filesIn(dir) {
  if (!existsSync(join(ROOT, dir))) return [];
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => relative(ROOT, join(d.parentPath, d.name)).split(sep).join('/'));
}

test('配信するファイルと sw.js の FILES が一致する（漏れると圏外で起動しない）', () => {
  const block = /const FILES = \[([\s\S]*?)\];/.exec(read('sw.js'));
  assert.ok(block);
  const listed = [...block[1].matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
  const actual = ['index.html', 'manifest.json', ...['icons', 'src', 'vendor'].flatMap(filesIn)];
  assert.deepEqual(listed.sort(), actual.sort());
});

test('manifest の id が、同じドメインの他のアプリと重ならない', () => {
  // id は start_url のフォルダではなくドメインの直下を基準に解決される
  const { id } = JSON.parse(read('manifest.json'));
  assert.equal(new URL(id, 'https://example.com').pathname, '/jumoku-karte/app');
});
