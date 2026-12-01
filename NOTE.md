# NOTE

Rolling record of current migration work; retire obsolete entries as work progresses. Future work belongs in ROADMAP.md.

## v2 migration baseline (2026-11-30)

- Worktree `~/projects/context-mode-v2`, branch `feat/v2-migration`, upstream tag `v2.2.4` (`cd8c0d23`). Existing v1 main `ac7bca03` remains untouched.
- macOS, Node v24.22.3, npm 11.19.1. npm install (118 packages), release build and TypeScript check passed. No upstream lockfile; npm warned about esbuild postinstall approval.
- Original gate `--all --quick` stopped because `node --test tests/` fails directory resolution on this Node version. Explicit glob `node --test --test-reporter=tap 'tests/**/*.test.mjs'` completed; log `/tmp/context-mode-v2-baseline.tap`.
- Observed upstream baseline failure: ADR-0009 recall/session-scoped-units (#1401), timing assertion under concurrent test load (182.38 ms with other units, 71.00 ms store-wide, 0.74 ms alone). Rerun in isolation before diagnosing.
- No product code changes or publication yet.

- Full pristine unit baseline: 3163 tests, 3101 pass, 8 fail, 54 skip, 0 cancelled; 1429.96 s. Failures: recall #1401 (1), Copilot setup/doctor (2), Claude setup (1), Kiro/VSCode path change (2), Kiro gate (2). Isolated sequential file rerun execution `8092631b-b3fd-459a-ada4-e7fd6141eddd`, log `/tmp/context-mode-v2-retest.tap`. CI checks/prompt lint/M6 E2E execution `7065a4d8-ab7f-4d10-bfa7-d4d692df18b5`, log `/tmp/context-mode-v2-e2e.log` (if reached). M6 matches upstream CI; M7 remains pending.

- Sequential retest: 166 tests, 161 pass, 4 fail, 1 skip. Recall #1401 and path-change tests passed; remaining Copilot (2), Claude (1), Kiro (1). CI/E2E still pending.

- M6 E2E completed: 185 pass, 0 fail; CI checks completed. Fork package metadata, generated manifest registry guard, and gate glob changed; build and typecheck passed. Upstream release workflow archived outside Actions; replacement manual dispatch workflow checks repository and tag before GitHub Packages publish. No publish executed. Release contract tests and install docs need adaptation; M7 and remaining host failures pending.

## Offline fork migration

- Doctor D1 now reports local version only; remote lookup implementation removed. Upgrade CLI, MCP handler and command skills removed. CLI targeted tests 8/8; Doctor/host config cleanup 418 pass, 1 skip, 1 failure subsequently passed in isolated retest (Codex user hook preservation). Doctor issue report retest 6/6.
- v1 self-heal commits 20c0fea9 and 47744413 reviewed: no equivalent automatic plugin registry/symlink repair found in v2 entry/hook/adapter scan. Retain DB recovery and owner cleanup. Explicit fetch remains supported.
- M6 fork E2E running: ab998cce-b563-4e2c-8248-1bde1070176b. Generated repository plugin tree and full regression still pending. No publication.

## Fetch and article migration
- Markdown negotiation, sibling and same-origin llms.txt fallback implemented; four fetch ladder tests pass. Article classification integrated for HTML-derived URLs with schema v8, stable source IDs, session/worktree/agent/origin scoping, transactional FTS replacement and source-delete trigger. Initial integration test and build/typecheck pass. Full converted article explicitly searchable via raw-suffixed label (latest change pending test).
- Second fork M6 E2E: 179 pass, 1 stale repository assertion fixed. Third run reported search p95 53.1ms against 50ms; isolated retest pending. No publication.
- Remaining: bound classification write costs, rollback and migration tests, legacy hook migration, generated plugin tree, full regression and Pi verification.
- Store/article/fetch regression: 75 passing, zero failed; v7 migration and injected transaction rollback verified. Isolated search performance E2E passed unchanged 50ms threshold. Codex explicit legacy hook migration and user approval preservation E2E passed.
- Article reclassification budget: 32 documents or 4 MiB converted text per session/worktree/agent/origin; beyond budget retain newly indexed full text without reclassifying existing sources. This bounds reindex work, not total database size. Pending budget regression.
- Runtime review: v2 lazy filesystem PATH lookup already avoids subprocess version probes and returns interpreter paths; JS/TS use Node rather than Bun. Explicit setup uses stableNodePath (Homebrew stable symlink), so no machine-specific node pin or v1 Bun hook rewrite port needed. Windows runtime behavior remains upstream and needs platform verification.
- Archived upstream scheduled/issue automation workflows to avoid upstream-specific side effects on fork. CI and guarded manual GitHub Packages publish remain active.
- Fetch fallback now restricts redirects before network access to a different origin and skips probing when original URL carries credentials or query parameters. Pending regression.

## Integration status

- Supersedes pending statuses above: article budget boundary test passed; scoped Doctor 45/45, OpenCode gate 20/20, Pi gate and OMP setup/remove 14/14, install docs 48/48. Typecheck and release build passed. OpenCode/OMP gates use simulated hosts; actual binaries unavailable. Real Pi native fire tests 3/3 passed in isolated home.
- First host regression 425 pass / 40 fail / 3 skip before scoped fixture corrections. First full regression (completed): 42e9d7be-e563-49b2-95de-280b1502ecf8, log /tmp/context-mode-v2-full-regression.tap. Do not interpret targeted passes as full suite success.
- Fork release tests 142 pass / 3 skip; latest fork/index focused regression 252 pass / 1 skip. No commits, pushes, tags or publication made.

## Regression follow-up

- First full regression: 3105 tests, 2971 pass, 80 fail, 54 skip. Scoped package, removed upgrade, archived workflows, policy and schema fixture corrections followed. Isolated host gates 5/5 and Claude fuzz 2/2 (500 payloads, max 1302ms) pass without changing timeout thresholds.
- Release reach classification corrected for scoped package vs GitHub repository. Strict tracked-tree cleanup restored; intentional deletions staged, no commit. Host config/article regression 131 pass, 1 skip, zero fail. New native git migration and UTF-8 4 MiB budget tests 2/2 pass.
- Round 2 full regression used test-concurrency=2 to reduce host resource contention; individual test timeouts unchanged. Real OpenCode/OMP unavailable.

- Round 2 full regression: 3121 tests, 3059 pass, 8 fail, 54 skip (2328 s). All eight failures plus build guard regression passed in isolated retest (9/9); docs wording fixed and optional CM_TEST_SERIAL=1 added for constrained runners, no timeout changes. Full run remains recorded as failed.

- Final M6 E2E: 180 pass / 0 fail, 911 s, exit 0; /tmp/context-mode-v2-final-m6.log.

- Real Pi lifecycle in isolated HOME/PI_CODING_AGENT_DIR, PI_OFFLINE=1: setup/doctor/remove all exit 0, packages empty after remove; hook-seen warning expected before a tool call (real fire tests already passed).

- Fork build guard now points to scoped GitHub Packages install and fork guide. M7 legacy upgrade test snapshots guard into disposable git repo; actual upstream v1.0.169 remains intact after upgrade attempt, then uninstalled and replaced by locally packed scoped v2. Guard unit tests 4/4 and black-box migration 1/1 pass. Remote fork registry install not tested.

- M7 full E2E: 207 pass / 3 fail. OMP scoped fixture corrected; hook CPU isolated retest passed unchanged 20 ms budget; OpenCode report correctly identifies agent and client separately, assertion narrowed to check rows.

## Final release audit

- Release helpers publish, commit-main, rollback and dev-version --write --push now validate fork fetch/push URLs; destructive stage and commit-main require disposable fork CI checkout (explicit local bare test mode preserved). GitHub Release and branch protection target louisje/context-mode explicitly. Release suite 140 pass / 2 fail / 3 skip; both stale CLI argument expectations fixed; focused retest 4/4, fork guard 4/4 and branch protection 9/9 passed. No real remote writes.
- Release v2.2.4 build, native tree regeneration, tarball SHA256SUMS, typecheck and strict repo cleanup passed. Direct removed ctx_upgrade MCP call returns error and server remains usable (1/1, now M6). Generated hook bundle has four whitespace warnings within template literals; source diff and staged diff clean.
- v1 differential now parses structured permission decisions and verifies every ask reason is advisory routing. All 371 cases pass: 312 identical, 59 documented differences (10 fork ask), zero unexplained.
- Third full unit regression uses CM_TEST_SERIAL=1 and test-concurrency=1, unchanged performance thresholds; avoid overlapping E2E. Original v1 main ac7bca03 clean. No commits, pushes or publication.

- Third full unit regression completed with exit 0: 3122 tests, 289 suites, 3068 pass, 0 fail, 54 skip, 0 cancelled, 3379.626 s. Serialized execution (CM_TEST_SERIAL=1, test-concurrency=1); no relaxed timeout or performance thresholds. Log /tmp/context-mode-v2-full-regression-round3.tap.

## Setup verification follow-up

- Final M7 run: 210 pass / 1 fail, all GP1–GP11 green; GP-SETUP failed ZCode hook-runs. Isolated lifecycle retest instead failed VS Code hook-runs and Kiro MCP/hook under host load. Cause not conclusively established.
- Setup engine now waits for MCP child close, records a single verdict, kills verification child, distinguishes initialize/tools-list timeout and hook launch/timeout/signal failure, and rejects failed bare-node baseline samples. Verification deadline remains 10 seconds. Typecheck/build passed; setup engine 121 pass / 2 skip / 0 fail.
- Isolated GP-SETUP after change passed all ten agents, including setup/doctor/idempotence/remove (201 s); hook-overhead warnings remain under host load. Full earlier unit and M7 results predate this engine change.

- Final M7 round 3: all 211 tests passed, zero failures, exit 0 (858.7 s), including GP-SETUP. Log: /tmp/context-mode-v2-final-e2e-round3.log. No timeout or performance threshold relaxation.
