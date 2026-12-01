import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { npmPackageJson, assertOutPackageJson } from '../build/manifests.ts';
test('fork package is scoped and registry is enforced', () => {
  const pkg = npmPackageJson('2.2.4');
  assert.equal(pkg.name, '@louisje/context-mode');
  assert.deepEqual(pkg.bin, {'context-mode':'cli.mjs'});
  assertOutPackageJson(pkg);
  assert.throws(() => assertOutPackageJson({...pkg, publishConfig:{registry:'https://registry.npmjs.org'}}), /GitHub Packages/);
});
test('fork workflow is manual, repository and tag guarded, GitHub Packages only', () => {
  const yml = readFileSync(new URL('../.github/workflows/publish.yml', import.meta.url), 'utf8');
  assert.match(yml, /workflow_dispatch:/);
  assert.doesNotMatch(yml, /^  push:/m);
  assert.ok(yml.includes("github.repository == 'louisje/context-mode'"));
  assert.ok(yml.includes('refs/tags/v${VERSION}^{commit}'));
  assert.ok(yml.includes('check-npm-tarball.mjs release-out'));
  assert.deepEqual(yml.match(/run: npm publish[^\n]*/g), ['run: npm publish --registry=https://npm.pkg.github.com --tag latest']);
  assert.equal(existsSync(new URL('../.github/workflows/release.yml', import.meta.url)), false);
});

 test('upstream workflows are archived, not active', () => {
 for (const name of ['release','weekly','readme-stats','issue-intake','fixed-on-main']) {
 assert.equal(existsSync(new URL(`../.github/workflows/${name}.yml`,import.meta.url)),false);
 assert.equal(existsSync(new URL(`../docs/fork/upstream-workflows/${name}.yml`,import.meta.url)),true);
 }
});

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assertForkRemote } from '../scripts/release/fork-remote.mjs';
test('fork remote guard rejects upstream and mismatched push URL before network access', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cm-fork-remote-'));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  const git = (...args) => assert.equal(spawnSync('git', ['-C',dir,...args], {encoding:'utf8'}).status,0);
  git('init','-q');
  git('remote','add','origin','https://github.com/louisje/context-mode.git');
  assert.doesNotThrow(() => assertForkRemote('origin',dir));
  git('remote','set-url','--push','origin','https://github.com/mksglu/context-mode.git');
  assert.throws(() => assertForkRemote('origin',dir), /release remote must be the fork/);
  assert.throws(() => assertForkRemote('https://github.com/mksglu/context-mode.git',dir), /release remote must be the fork/);
  git('remote','set-url','--push','origin','git@github.com:louisje/context-mode.git');
  git('remote','set-url','--add','--push','origin','https://github.com/mksglu/context-mode.git');
  assert.throws(() => assertForkRemote('origin',dir), /release remote must be the fork/);
});
