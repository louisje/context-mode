// src/core/ops/doctor-env.ts — ctx_doctor environment rows: D1 version, D2 Node and node:sqlite, D6 MCP,
// D7 project and worktree, D10 enforcement mode.
// Spec: impl/07 §5 D1 D2 D6 D7 D10, ADR-0010; DEVIATIONS D-M5-arch-3, D-M5-arch-5, D-M5-C2-1, D-M5-U1-6, D-M5-D1-1,
// D-DOCTOR-D1-TAGS-1.
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import {
  D1_DEFAULT_TAG,
  D1_PACKAGE_FILE,
  D1_PRERELEASE_SEP,
  D10_DETAIL,
  D10_PERMISSION_DETAIL,
  D10_PERMISSION_FIX,
  D10_PERMISSION_MISSING_DETAIL,
  D11_PASS_DETAIL,
  D11_POSIX_DETAIL,
  D11_POSIX_FIX,
  D11_RUNTIME_DETAIL,
  D11_RUNTIME_FIX,
  D11_WIN_DETAIL,
  D11_WIN_FIX,
  D2_BUN_DETAIL,
  D2_NODE_DETAIL,
  D2_NODE_FIX,
  D2_SQLITE_DETAIL,
  D2_SQLITE_FIX,
  D4_REASON_JOIN,
  D6_IN_PROCESS_DETAIL,
  D6_UNKNOWN_DETAIL,
  D7_DETAIL,
  D7_FIX,
  D7_NO_PROJECT_DETAIL,
  DOCTOR_NEEDS_PROJECT_DETAIL,
  DOCTOR_LABEL,
  DOCTOR_PASS_DETAIL,
  NODE_MIN,
  NODE_VERSION_PREFIX,
  NODE_VERSION_SEP,
  EXEC_LANGUAGES,
  SQLITE_MODULE,
} from "../contracts/constants.ts";
import type { AdapterRow, DoctorCheckId, DoctorRow, HostPermission, ProjectContext, ToolContext } from "../contracts/types.ts";
import { CtxError } from "../contracts/errors.ts";
import { findRuntime, lookupRuntime } from "../sandbox/runtimes.ts";

function pass(id: DoctorCheckId, detail: string = DOCTOR_PASS_DETAIL): DoctorRow {
  return { id, label: DOCTOR_LABEL[id], status: "PASS", detail };
}
function unknown(id: DoctorCheckId, detail: string, fixCommand?: string): DoctorRow {
  return fixCommand === undefined ? { id, label: DOCTOR_LABEL[id], status: "UNKNOWN", detail } : { id, label: DOCTOR_LABEL[id], status: "UNKNOWN", detail, fixCommand };
}
function fail(id: DoctorCheckId, detail: string, fixCommand: string): DoctorRow {
  return { id, label: DOCTOR_LABEL[id], status: "FAIL", detail, fixCommand };
}
function warn(id: DoctorCheckId, detail: string, fixCommand: string): DoctorRow {
  return { id, label: DOCTOR_LABEL[id], status: "WARN", detail, fixCommand };
}

/** D-DOCTOR-D1-CAUSE-1: the version in <bundleDir>/package.json; no file or no string version is undefined. */
export function bundleVersion(bundleDir: string): string | undefined {
  try {
    const v: unknown = JSON.parse(readFileSync(join(bundleDir, D1_PACKAGE_FILE), "utf8")).version;
    return typeof v === "string" && v !== "" ? v : undefined;
  } catch {
    return undefined;
  }
}

/** The npm dist-tag of a version's channel: 2.0.0-next.26 -> "next", 2.0.0 -> "latest". */
export function channelOf(version: string): string {
  const at = version.indexOf(D1_PRERELEASE_SEP);
  if (at < 0) return D1_DEFAULT_TAG;
  const pre = version.slice(at + 1);
  const dot = pre.indexOf(".");
  const tag = dot < 0 ? pre : pre.slice(0, dot);
  return tag === "" ? D1_DEFAULT_TAG : tag;
}

export interface ParsedVersion {
  core: [number, number, number]; // major.minor.patch
  pre: [] | [string] | [string, number]; // "" | "-next" | "-next.32"
}

function digits(s: string): boolean {
  if (s === "") return false;
  for (const ch of s) if (ch < "0" || ch > "9") return false;
  return true;
}

/** D-DOCTOR-D1-TAGS-1: "2.0.0-next.32" -> {core:[2,0,0], pre:["next",32]}; "1.0.169" -> pre []; any other shape is null. */
export function parseVersion(v: string): ParsedVersion | null {
  const at = v.indexOf(D1_PRERELEASE_SEP);
  const core = (at < 0 ? v : v.slice(0, at)).split(NODE_VERSION_SEP);
  if (core.length !== 3 || !core.every(digits)) return null;
  const nums: [number, number, number] = [Number(core[0]), Number(core[1]), Number(core[2])];
  if (at < 0) return { core: nums, pre: [] };
  const pre = v.slice(at + 1).split(NODE_VERSION_SEP);
  if (pre[0] === "" || digits(pre[0]) || pre.length > 2) return null;
  if (pre.length === 1) return { core: nums, pre: [pre[0]] };
  return digits(pre[1]) ? { core: nums, pre: [pre[0], Number(pre[1])] } : null;
}

function sign(n: number): -1 | 0 | 1 {
  return n < 0 ? -1 : n > 0 ? 1 : 0;
}

/** Numeric version order: major.minor.patch, then a release above its prereleases, then the prerelease name and number.
 *  null when either side does not parse. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (x === null || y === null) return null;
  for (let k = 0; k < 3; k++) if (x.core[k] !== y.core[k]) return sign(x.core[k] - y.core[k]);
  if (x.pre.length === 0 || y.pre.length === 0) return sign(y.pre.length - x.pre.length);
  if (x.pre[0] !== y.pre[0]) return x.pre[0] < y.pre[0] ? -1 : 1;
  return sign((x.pre[1] ?? -1) - (y.pre[1] ?? -1));
}

/** Fork: report installed version without contacting a registry or git remote. */
export function checkLocalVersion(bundleSha: string | undefined, version: string | undefined): DoctorRow {
  const detail = `Installed version: ${version ?? "unknown"}${bundleSha ? ` (${bundleSha.slice(0, 12)})` : ""}; remote version check disabled (offline fork).`;
  return version === undefined ? unknown("D1", detail) : pass("D1", detail);
}

export interface NodeInput {
  nodeVersion: string;             // process.version, e.g. "v24.15.0"
  bunVersion: string | undefined;  // process.versions.bun
}

function numbers(v: string): number[] {
  const bare = v.startsWith(NODE_VERSION_PREFIX) ? v.slice(NODE_VERSION_PREFIX.length) : v;
  return bare.split(NODE_VERSION_SEP).map(Number);
}

function belowMin(version: string): boolean {
  const got = numbers(version);
  const min = numbers(NODE_MIN);
  for (let k = 0; k < min.length; k++) {
    const g = got[k] ?? 0;
    if (g !== min[k]) return g < min[k];
  }
  return false;
}

async function sqliteLoads(): Promise<boolean> {
  try {
    await import(SQLITE_MODULE);
    return true;
  } catch {
    return false;
  }
}

// D2: Node at or above NODE_MIN and node:sqlite loads. A Bun runtime is named on every status (ADR-0010 D2).
export async function checkNode(i: NodeInput): Promise<DoctorRow> {
  const bun = i.bunVersion === undefined ? [] : [D2_BUN_DETAIL(i.bunVersion)];
  const withBun = (detail: string): string => [detail, ...bun].join(D4_REASON_JOIN);
  if (belowMin(i.nodeVersion)) return fail("D2", withBun(D2_NODE_DETAIL(i.nodeVersion)), D2_NODE_FIX);
  if (!(await sqliteLoads())) return fail("D2", withBun(D2_SQLITE_DETAIL), D2_SQLITE_FIX);
  return pass("D2", bun.length === 0 ? DOCTOR_PASS_DETAIL : bun.join(D4_REASON_JOIN));
}

// D6: client name and protocol version from the live request. Missing both is UNKNOWN, never FAIL (PRD §13).
// D-R49-DOCTOR-1339-3 (#1339): an in-process plugin (OpenCode, Pi, OMP) has no MCP session; the tool call that built this row
// ran inside the agent, which is the channel it checks, so that is a PASS that says so.
export function checkMcp(ctx: Pick<ToolContext, "clientInfo" | "protocolVersion">, adapter?: Pick<AdapterRow, "installMode">): DoctorRow {
  const named = ctx.clientInfo !== undefined && ctx.clientInfo.name !== "";
  const versioned = ctx.protocolVersion !== undefined && ctx.protocolVersion !== "";
  if (named || versioned) return pass("D6");
  return adapter?.installMode === "in-process" ? pass("D6", D6_IN_PROCESS_DETAIL) : unknown("D6", D6_UNKNOWN_DETAIL);
}

export interface ProjectInput {
  project: ProjectContext;
  adapter: Pick<AdapterRow, "id" | "projectSource">;
  piCwd: string | undefined; // Pi's ctx.cwd captured at plugin load; undefined for every other agent
}

// Pi: the resolved worktree must contain the live ctx.cwd (both realpaths).
function piCwdInside(worktree: string, piCwd: string | undefined): boolean {
  if (piCwd === undefined || !existsSync(piCwd)) return false;
  const rel = relative(worktree, realpathSync.native(piCwd));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

// D7: ctx.project.source equals the adapter's declared projectSource; for pi the worktree holds piCwd.
export function checkProject(i: ProjectInput): DoctorRow {
  const bad = fail("D7", D7_DETAIL(i.project.source), D7_FIX);
  if (i.project.source !== i.adapter.projectSource) return bad;
  if (i.adapter.projectSource === "pi:ctx.cwd" && !piCwdInside(i.project.worktree, i.piCwd)) return bad;
  return pass("D7");
}

/** D-1410-DOCTOR-NO-PROJECT-1 (ADR-0014 §1): the project, or the source kind NO_PROJECT named. Any other error stays thrown. */
export function projectOrMissing(ctx: Pick<ToolContext, "project">): { project: ProjectContext } | { missing: string } {
  try {
    return { project: ctx.project };
  } catch (err) {
    if (err instanceof CtxError && err.code === "NO_PROJECT") return { missing: String(err.vars.kind) };
    throw err;
  }
}

/** D7 when the project did not resolve: a FAIL that names the missing source, so ctx_doctor answers (D-1410-DOCTOR-NO-PROJECT-1). */
export function noProjectRow(kind: string): DoctorRow {
  return fail("D7", D7_NO_PROJECT_DETAIL(kind), D7_FIX);
}

/** A project-scoped check while the project did not resolve: UNKNOWN, D7 carries the cause (D-1410-DOCTOR-NO-PROJECT-1). */
export function needsProjectRow(id: DoctorCheckId): DoctorRow {
  return unknown(id, DOCTOR_NEEDS_PROJECT_DETAIL);
}

// D10: the adapter's denyChannel as row data, always PASS (D-M5-arch-3: no enforcement import).
// D-1331-OC-PERM-1 (#1331): an OpenCode plugin session also reports its permission wiring; "missing" is FAIL.
export function checkMode(adapter: Pick<AdapterRow, "denyChannel">, hostPermission?: HostPermission): DoctorRow {
  if (hostPermission === "missing") return fail("D10", D10_PERMISSION_MISSING_DETAIL, D10_PERMISSION_FIX);
  if (hostPermission === "wired") return pass("D10", D10_PERMISSION_DETAIL(adapter.denyChannel));
  return pass("D10", D10_DETAIL(adapter.denyChannel));
}

// D11 (D-VT-WINBASH-1): the shell ctx_execute and ctx_batch start. Windows: Git Bash from the installed Git; POSIX: sh on PATH.
// No shell is a FAIL, never a silent switch to another shell.
export function checkShell(env: NodeJS.ProcessEnv): DoctorRow {
  const win = process.platform === "win32";
  const shell = findRuntime("shell", env);
  if (shell !== null) return pass("D11", D11_PASS_DETAIL(shell, win));
  return win ? fail("D11", D11_WIN_DETAIL, D11_WIN_FIX) : fail("D11", D11_POSIX_DETAIL, D11_POSIX_FIX);
}

// D-1373-STAT-1: D11 also resolves each sandbox language. A language whose lookup finds nothing while a PATH candidate
// exists but cannot be read (the Windows Store app alias) is a WARN naming the language and the paths. A FAIL or WARN
// shell row stays as it is; a language that is simply not installed is not a finding.
export function checkRuntimes(env: NodeJS.ProcessEnv, shellRow: DoctorRow): DoctorRow {
  if (shellRow.status !== "PASS") return shellRow;
  for (const lang of EXEC_LANGUAGES) {
    if (lang === "shell") continue;
    const r = lookupRuntime(lang, env);
    if (r.found === null && r.unreadable.length > 0) return warn("D11", D11_RUNTIME_DETAIL(lang, r.unreadable), D11_RUNTIME_FIX(lang));
  }
  return shellRow;
}
