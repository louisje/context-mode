// Fail closed before release helpers mutate a checkout or remote.
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { ISSUE_REPO_SLUG } from '../../src/core/contracts/constants.ts';
const allowed = new Set([`https://github.com/${ISSUE_REPO_SLUG}`, `https://github.com/${ISSUE_REPO_SLUG}.git`, `git@github.com:${ISSUE_REPO_SLUG}.git`, `ssh://git@github.com/${ISSUE_REPO_SLUG}.git`]);
function git(...args) {
  const r = spawnSync('git', args, {encoding:'utf8'});
  return r.status === 0 ? r.stdout.trim() : null;
}
export function assertForkRemote(remote, cwd = process.cwd()) {
  const fetch = git('-C',cwd,'remote','get-url','--all',remote);
  const push = git('-C',cwd,'remote','get-url','--push','--all',remote);
  const urls = [...(fetch ?? remote).split('\n'), ...(push ?? remote).split('\n')];
  if (urls.every(u => allowed.has(u))) return;
  if (process.env.CM_RELEASE_LOCAL_TEST === '1' && urls.every(u => path.isAbsolute(u) && existsSync(u) && statSync(u).isDirectory() && git('-C',u,'rev-parse','--is-bare-repository') === 'true')) return;
  throw new Error('release remote must be the fork: ' + ISSUE_REPO_SLUG);
}
export function assertDisposableCheckout() {
  if (process.env.CM_RELEASE_LOCAL_TEST === '1') return;
  if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REPOSITORY !== ISSUE_REPO_SLUG || git('symbolic-ref','-q','HEAD') !== null || !existsSync('.git') || !statSync('.git').isDirectory()) throw new Error('release mutation requires a disposable detached fork CI checkout');
  if (git('status','--porcelain','--untracked-files=no') !== '') throw new Error('release mutation requires a clean tracked tree');
}
