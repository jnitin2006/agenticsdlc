#!/usr/bin/env node
/**
 * Safe deploys to shared sandboxes (many developers, one org per environment).
 *
 * The feature branch is merged with the environment's branch IN MEMORY (`git merge-tree`, Git 2.38+):
 *   - a merge conflict blocks the deploy (and, in the git MCP tools, the push and the PR);
 *   - only the Salesforce files the merge changes are deployed (salesforce.deployScope "changedOnly"),
 *     and their MERGED content is deployed, so other developers' work already in the environment branch
 *     is never removed from the org;
 *   - before deploying, every changed component that someone else last changed in the org is compared with
 *     the environment branch and the merged result; when the org holds a version that is in neither
 *     (someone deployed work that is not merged yet), the deploy is blocked and who/when/what is shown.
 *
 * CLI (used by scripts/Invoke-SFVerify.ps1; prints one JSON object, exit code 2 when blocked):
 *   node deploy-plan.js prepare --config <sdlc.config.json> --target-branch <branch> [--org <username>]
 *   node deploy-plan.js cleanup --dir <folder returned by prepare>
 */
'use strict';

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TEMP_PREFIX = 'sdlc-deploy-';
const DEPLOY_SCOPES = ['changedOnly', 'all'];
// Metadata types whose members live in folders ("Folder/Name") and must be listed per folder.
const FOLDER_TYPES = ['Report', 'Dashboard', 'Document', 'EmailTemplate'];
// Windows cmd.exe accepts about 8 000 characters per command; keep each sf call well below that.
const MAX_ARGS_CHARS = 6000;

function git(root, args, { input, env, encoding = 'utf8', allowExit = [] } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      input: typeof input === 'string' ? Buffer.from(input, 'utf8') : input,
      encoding,
      maxBuffer: 512 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (err) {
    if (allowExit.includes(err.status)) return err.stdout;
    const detail = String(err.stderr || err.message || '').trim();
    throw new Error(`git ${args[0]} failed: ${detail}`);
  }
}

function assertBranchName(name) {
  const b = String(name || '').trim();
  if (!b || b.startsWith('-') || b.includes('..') || /[\s~^:?*[\\\x00-\x1f]/.test(b)) {
    throw new Error(`"${name}" is not a valid branch name.`);
  }
  return b;
}

function sourcePathsOf(config) {
  const p = config?.salesforce?.sourcePaths;
  return (Array.isArray(p) && p.length ? p : ['force-app']).map((s) => String(s).replace(/\\/g, '/').replace(/\/+$/, ''));
}

function deployScopeOf(config) {
  return config?.salesforce?.deployScope || 'changedOnly';
}

/** Fetches the environment branch and returns its remote-tracking ref and commit. */
function fetchTarget(root, { remote = 'origin', branch, fetch = true }) {
  const b = assertBranchName(branch);
  const r = assertBranchName(remote);
  const ref = `refs/remotes/${r}/${b}`;
  if (fetch) {
    try {
      git(root, ['fetch', '--no-tags', r, `+refs/heads/${b}:${ref}`]);
    } catch (err) {
      throw new Error(`could not download the latest "${b}" from "${r}" to check for conflicts (${err.message.split('\n')[0]}). Check your network or Git sign-in and try again.`);
    }
  }
  let commit;
  try {
    commit = git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).trim();
  } catch {
    throw new Error(`branch "${b}" was not found on "${r}"; it must exist before you can deploy to or open a PR into it.`);
  }
  return { ref, commit };
}

/** Commit holding the working tree as it is now (tracked + untracked, not ignored), without touching the index. */
function workingTreeCommit(root) {
  if (git(root, ['ls-files', '--unmerged']).trim()) {
    throw new Error('a merge is not finished (some files still have conflicts). Resolve them and commit the merge, then try again.');
  }
  const tmpIndex = path.join(os.tmpdir(), `${TEMP_PREFIX}index-${process.pid}-${Date.now()}`);
  const env = { GIT_INDEX_FILE: tmpIndex };
  try {
    // Start from a copy of the real index so git can reuse its file-stat cache instead of rehashing every file.
    const realIndex = path.resolve(root, git(root, ['rev-parse', '--git-path', 'index']).trim());
    if (fs.existsSync(realIndex)) fs.copyFileSync(realIndex, tmpIndex);
    else git(root, ['read-tree', 'HEAD'], { env });
    git(root, ['add', '-A', '--', '.'], { env });
    const tree = git(root, ['write-tree'], { env }).trim();
    return git(root, ['commit-tree', tree, '-p', 'HEAD', '-m', 'sdlc deploy preview'], {
      env: {
        GIT_AUTHOR_NAME: 'sdlc', GIT_AUTHOR_EMAIL: 'sdlc@localhost',
        GIT_COMMITTER_NAME: 'sdlc', GIT_COMMITTER_EMAIL: 'sdlc@localhost',
      },
    }).trim();
  } finally {
    fs.rmSync(tmpIndex, { force: true });
  }
}

/** In-memory merge of `ours` into `targetRef`: { clean, tree, conflicts: [paths] }. */
function mergePreview(root, targetRef, ours) {
  let out;
  try {
    out = execFileSync('git', ['merge-tree', '--write-tree', '--name-only', '--no-messages', targetRef, ours], {
      cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return { clean: true, tree: out.split('\n')[0].trim(), conflicts: [] };
  } catch (err) {
    if (err.status === 1 && err.stdout) {
      const lines = String(err.stdout).split('\n');
      const conflicts = [...new Set(lines.slice(1).map((l) => l.trim()).filter(Boolean))];
      return { clean: false, tree: lines[0].trim(), conflicts };
    }
    const detail = String(err.stderr || err.message || '');
    if (/unknown option|usage: git merge-tree/i.test(detail)) {
      throw new Error(`Git ${gitVersion()} is too old to check for merge conflicts; install Git 2.38 or newer.`);
    }
    throw new Error(`git merge-tree failed: ${detail.trim()}`);
  }
}

function gitVersion() {
  try {
    return execFileSync('git', ['--version'], { encoding: 'utf8' }).replace(/^git version\s*/, '').trim();
  } catch {
    return '(unknown)';
  }
}

/** Salesforce files the merge changes compared with the environment branch. */
function mergeChanges(root, targetRef, tree, sourcePaths) {
  const out = git(root, ['diff', '--name-status', '--no-renames', '-z', targetRef, tree, '--', ...sourcePaths]);
  const parts = out.split('\0').filter(Boolean);
  const changed = [];
  const deleted = [];
  for (let i = 0; i < parts.length; i += 2) {
    (parts[i] === 'D' ? deleted : changed).push(parts[i + 1]);
  }
  return { changed: changed.sort(), deleted: deleted.sort() };
}

/** Fingerprint of the merged content of the changed files (and the list of deleted ones). */
function mergedFingerprint(root, tree, changed, deleted) {
  const hash = crypto.createHash('sha256');
  if (changed.length) {
    const blobs = listTree(root, tree, changed);
    for (const f of changed) hash.update(`${f}\0${blobs.get(f) || ''}\n`);
  }
  for (const f of deleted) hash.update(`${f}\0-\n`);
  return hash.digest('hex');
}

/** Map path -> blob id for files in `tree` under `paths`. */
function listTree(root, tree, paths) {
  const out = git(root, ['ls-tree', '-r', '-z', tree, '--', ...paths]);
  const map = new Map();
  for (const entry of out.split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    const [mode, type, sha] = entry.slice(0, tab).split(' ');
    if (type === 'blob' && mode !== '120000') map.set(entry.slice(tab + 1), sha);
  }
  return map;
}

function readBlobs(root, shas) {
  const unique = [...new Set(shas)];
  const result = new Map();
  if (!unique.length) return result;
  const buf = git(root, ['cat-file', '--batch'], { input: `${unique.join('\n')}\n`, encoding: 'buffer' });
  let pos = 0;
  while (pos < buf.length) {
    const nl = buf.indexOf(10, pos);
    if (nl === -1) break;
    const [sha, , size] = buf.slice(pos, nl).toString('utf8').split(' ');
    const len = Number(size);
    result.set(sha, buf.slice(nl + 1, nl + 1 + len));
    pos = nl + 1 + len + 1;
  }
  return result;
}

/**
 * The git part of the plan: { targetRef, targetCommit, ours, tree, conflicts, changed, deleted, fingerprint }.
 * `ours` defaults to the working tree as it is now.
 */
function planMerge(root, { config, targetBranch, remote, ours, fetch = true }) {
  const target = fetchTarget(root, { remote: remote || config?.git?.remoteName || 'origin', branch: targetBranch, fetch });
  const head = ours || workingTreeCommit(root);
  const merge = mergePreview(root, target.ref, head);
  const plan = {
    targetBranch,
    targetRef: target.ref,
    targetCommit: target.commit,
    ours: head,
    tree: merge.tree,
    conflicts: merge.conflicts,
    changed: [],
    deleted: [],
    fingerprint: '',
  };
  if (!merge.clean) return plan;
  const sourcePaths = sourcePathsOf(config);
  Object.assign(plan, mergeChanges(root, target.ref, merge.tree, sourcePaths));
  plan.fingerprint = mergedFingerprint(root, merge.tree, plan.changed, plan.deleted);
  return plan;
}

function conflictMessage(branch, conflicts) {
  const shown = conflicts.slice(0, 20).map((f) => `  - ${f}`).join('\n');
  const more = conflicts.length > 20 ? `\n  ... and ${conflicts.length - 20} more` : '';
  return (
    `MERGE CONFLICT: your branch conflicts with "${branch}" in ${conflicts.length} file(s):\n${shown}${more}\n` +
    `Someone changed the same lines in "${branch}". Nothing was deployed, pushed or opened. ` +
    `Update your branch so it no longer conflicts (see docs/SETUP-GUIDE.md, "Merge conflicts with an environment branch"), then try again.`
  );
}

// ---------------------------------------------------------------- Salesforce part

function runSfDefault(args, { cwd } = {}) {
  return require('./org-guard').runSf(args, { cwd });
}

/** Writes every file of `tree` under the source paths into a new temporary SFDX project. */
function materialize(root, tree, config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), TEMP_PREFIX));
  try {
    return fillProject(dir, root, tree, config);
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

function fillProject(dir, root, tree, config) {
  const sourcePaths = sourcePathsOf(config);
  const files = listTree(root, tree, sourcePaths);
  const blobs = readBlobs(root, [...files.values()]);
  for (const [file, sha] of files) {
    const dest = path.join(dir, file);
    if (!path.resolve(dest).startsWith(path.resolve(dir) + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, blobs.get(sha));
  }
  let project;
  const projectFile = path.join(root, 'sfdx-project.json');
  if (fs.existsSync(projectFile)) {
    project = JSON.parse(fs.readFileSync(projectFile, 'utf8'));
  } else {
    project = {
      packageDirectories: [...new Set(sourcePaths.map((p) => p.split('/')[0]))].map((p, i) => ({ path: p, default: i === 0 })),
      sourceApiVersion: config?.salesforce?.apiVersion || undefined,
    };
  }
  for (const pkg of project.packageDirectories || []) {
    if (pkg?.path) fs.mkdirSync(path.join(dir, pkg.path), { recursive: true });
  }
  fs.writeFileSync(path.join(dir, 'sfdx-project.json'), JSON.stringify(project, null, 2));
  const forceignore = path.join(root, '.forceignore');
  if (fs.existsSync(forceignore)) fs.copyFileSync(forceignore, path.join(dir, '.forceignore'));
  return dir;
}

function chunkArgs(flag, values) {
  const chunks = [];
  let current = [];
  let size = 0;
  for (const v of values) {
    const len = flag.length + v.length + 4;
    if (current.length && size + len > MAX_ARGS_CHARS) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(flag, v);
    size += len;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

function parseManifest(xml) {
  const comps = [];
  for (const block of String(xml).match(/<types>[\s\S]*?<\/types>/g) || []) {
    const type = (block.match(/<name>([^<]+)<\/name>/) || [])[1];
    for (const m of block.matchAll(/<members>([^<]+)<\/members>/g)) comps.push({ type, fullName: m[1] });
  }
  return comps;
}

function writeManifest(file, components, apiVersion) {
  const byType = new Map();
  for (const c of components) {
    if (!byType.has(c.type)) byType.set(c.type, new Set());
    byType.get(c.type).add(c.fullName);
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const types = [...byType.keys()].sort().map((t) =>
    `    <types>\n${[...byType.get(t)].sort().map((m) => `        <members>${esc(m)}</members>`).join('\n')}\n        <name>${esc(t)}</name>\n    </types>`
  );
  const version = apiVersion ? `\n    <version>${esc(apiVersion)}</version>` : '';
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n<Package xmlns="http://soap.sforce.com/2006/04/metadata">\n${types.join('\n')}${version}\n</Package>\n`);
}

/** Components (type + name) for the changed files, resolved by the Salesforce CLI inside `dir`. */
function componentsFor(dir, changed, { sf = runSfDefault } = {}) {
  const seen = new Map();
  chunkArgs('--source-dir', changed).forEach((args, i) => {
    const name = `part${i}`;
    const res = sf(['project', 'generate', 'manifest', ...args, '--output-dir', '.sdlc-manifest', '--name', name, '--json'], { cwd: dir });
    const file = path.join(dir, '.sdlc-manifest', `${name}.xml`);
    if (!res || res.status !== 0 || !fs.existsSync(file)) {
      throw new Error(`the Salesforce CLI could not work out which components these files belong to (${res?.message || 'no result'}).`);
    }
    for (const c of parseManifest(fs.readFileSync(file, 'utf8'))) seen.set(`${c.type}:${c.fullName}`, c);
  });
  return [...seen.values()].sort((a, b) => `${a.type}:${a.fullName}`.localeCompare(`${b.type}:${b.fullName}`));
}

function normalizeContent(buf, file) {
  let s = Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf ?? '');
  s = s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();
  if (/\.xml$/i.test(file)) s = s.replace(/>\s+</g, '><');
  return s;
}

/** Content of the repo file (in `tree`) whose path ends with `tail`, or null. */
function contentAt(root, tree, files, tail, cache) {
  const match = [...files.keys()].find((f) => f === tail || f.endsWith(`/${tail}`));
  if (!match) return null;
  const sha = files.get(match);
  if (!cache.has(sha)) cache.set(sha, readBlobs(root, [sha]).get(sha));
  return cache.get(sha);
}

/**
 * Components someone else last changed in the org whose org version is neither in the environment branch
 * nor in the merged result: deploying would remove that person's unmerged work. Returns
 * { overwrites: [{ type, fullName, lastModifiedByName, lastModifiedDate }], notInOrg: [...] } or throws.
 */
function findOverwrites(root, { dir, components, org, plan, config, sf = runSfDefault }) {
  const me = sf(['org', 'display', 'user', '--target-org', org, '--json'], { cwd: dir })?.result?.id;
  if (!me) throw new Error('could not read your Salesforce user, so other developers\' changes cannot be checked.');
  const byType = new Map();
  for (const c of components) {
    const key = FOLDER_TYPES.includes(c.type) && c.fullName.includes('/') ? `${c.type}|${c.fullName.split('/')[0]}` : `${c.type}|`;
    if (!byType.has(key)) byType.set(key, []);
    byType.get(key).push(c);
  }
  const flagged = [];
  const notInOrg = [];
  for (const [key, comps] of byType) {
    const [type, folder] = key.split('|');
    const args = ['org', 'list', 'metadata', '--metadata-type', type, '--target-org', org, '--json'];
    if (folder) args.push('--folder', folder);
    const res = sf(args, { cwd: dir });
    if (!res || res.status !== 0) {
      throw new Error(`could not list ${type} components in the org to check for other developers' changes (${res?.message || 'no result'}).`);
    }
    const list = Array.isArray(res.result) ? res.result : res.result ? [res.result] : [];
    const inOrg = new Map(list.map((m) => [String(m.fullName).toLowerCase(), m]));
    for (const c of comps) {
      const m = inOrg.get(c.fullName.toLowerCase());
      if (!m) {
        notInOrg.push(c);
        continue;
      }
      if (m.lastModifiedById && m.lastModifiedById !== me && m.manageableState !== 'installed') {
        flagged.push({ ...c, lastModifiedByName: m.lastModifiedByName || m.lastModifiedById, lastModifiedDate: m.lastModifiedDate || '' });
      }
    }
  }
  if (!flagged.length) return { overwrites: [], notInOrg };

  const outDir = path.join(dir, '.sdlc-org-copy');
  const retrieved = new Map();
  for (const args of chunkArgs('--metadata', flagged.map((c) => `${c.type}:${c.fullName}`))) {
    const res = sf(['project', 'retrieve', 'start', ...args, '--target-org', org, '--output-dir', '.sdlc-org-copy', '--json'], { cwd: dir });
    if (!res || res.status !== 0) {
      throw new Error(`could not read components from the org to compare them (${res?.message || 'no result'}).`);
    }
    for (const f of res.result?.files || []) {
      if (f.state === 'Failed' || !f.filePath) continue;
      const key = `${f.type}:${f.fullName}`;
      if (!retrieved.has(key)) retrieved.set(key, []);
      retrieved.get(key).push(path.relative(outDir, f.filePath).replace(/\\/g, '/'));
    }
  }
  const sourcePaths = sourcePathsOf(config);
  const targetFiles = listTree(root, plan.targetRef, sourcePaths);
  const mergedFiles = listTree(root, plan.tree, sourcePaths);
  const cache = new Map();
  const overwrites = [];
  for (const c of flagged) {
    const tails = retrieved.get(`${c.type}:${c.fullName}`) || [];
    if (!tails.length) {
      overwrites.push({ ...c, reason: 'could not be read from the org to compare' });
      continue;
    }
    const same = (tree, files) =>
      tails.every((tail) => {
        const repo = contentAt(root, tree, files, tail, cache);
        return repo !== null && normalizeContent(repo, tail) === normalizeContent(fs.readFileSync(path.join(outDir, tail)), tail);
      });
    if (!same(plan.targetRef, targetFiles) && !same(plan.tree, mergedFiles)) overwrites.push(c);
  }
  return { overwrites, notInOrg };
}

function overwriteMessage(branch, org, overwrites) {
  const lines = overwrites.map((o) => {
    const when = o.lastModifiedDate ? new Date(o.lastModifiedDate).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : 'unknown time';
    return `  - ${o.type} "${o.fullName}": changed in the org by ${o.lastModifiedByName} on ${when}${o.reason ? ` (${o.reason})` : ''}`;
  });
  return (
    `OVERWRITE BLOCK: deploying would replace another developer's work in ${org} that is not in "${branch}":\n${lines.join('\n')}\n` +
    `Their version in the org is not in "${branch}" and not in your merged changes. Nothing was deployed. ` +
    `Ask them to merge their change into "${branch}" (or to remove it from the org), then deploy again. This block cannot be overridden.`
  );
}

/**
 * Full deploy preparation for Invoke-SFVerify.ps1. Never deploys; returns what to deploy and why it is
 * blocked (problems). `checkOrg` runs the overwrite check (needs `org`).
 */
function prepare(root, { config, targetBranch, org = '', checkOrg = true, fetch = true, sf = runSfDefault }) {
  const scope = deployScopeOf(config);
  const result = { ok: false, problems: [], scope, targetBranch, components: [], changed: [], deleted: [], conflicts: [], overwrites: [], notInOrg: [], projectDir: '', manifest: '' };
  let plan;
  try {
    plan = planMerge(root, { config, targetBranch, fetch });
  } catch (err) {
    result.problems.push(err.message);
    return result;
  }
  Object.assign(result, {
    targetCommit: plan.targetCommit,
    conflicts: plan.conflicts,
    changed: plan.changed,
    deleted: plan.deleted,
    mergedFingerprint: plan.fingerprint,
  });
  if (plan.conflicts.length) {
    result.problems.push(conflictMessage(targetBranch, plan.conflicts));
    return result;
  }
  if (scope === 'all') {
    result.ok = true;
    return result;
  }
  if (plan.deleted.length) {
    result.problems.push(
      `DELETE BLOCK: your branch deletes or renames ${plan.deleted.length} Salesforce file(s) (${plan.deleted.slice(0, 10).join(', ')}${plan.deleted.length > 10 ? ', ...' : ''}). ` +
        'The kit does not delete components from shared orgs yet. Remove them through your release process, or keep the files for now.'
    );
    return result;
  }
  if (!plan.changed.length) {
    result.ok = true;
    return result;
  }
  try {
    result.projectDir = materialize(root, plan.tree, config);
    result.components = componentsFor(result.projectDir, plan.changed, { sf });
    result.manifest = path.join(result.projectDir, 'package.xml');
    writeManifest(result.manifest, result.components, config?.salesforce?.apiVersion);
    if (checkOrg) {
      if (!org) throw new Error('no org was given for the overwrite check.');
      const found = findOverwrites(root, { dir: result.projectDir, components: result.components, org, plan, config, sf });
      result.overwrites = found.overwrites;
      result.notInOrg = found.notInOrg;
      if (found.overwrites.length) result.problems.push(overwriteMessage(targetBranch, org, found.overwrites));
    }
  } catch (err) {
    result.problems.push(err.message.startsWith('OVERWRITE') ? err.message : `SAFETY BLOCK: ${err.message}`);
  }
  result.ok = result.problems.length === 0;
  return result;
}

function cleanup(dir) {
  const resolved = path.resolve(String(dir || ''));
  if (!path.basename(resolved).startsWith(TEMP_PREFIX) || path.dirname(resolved) !== path.resolve(os.tmpdir())) {
    throw new Error(`refusing to remove "${dir}": not a deploy folder created by this kit.`);
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

function parseArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) opts[argv[i].slice(2)] = argv[i + 1] ?? '', i++;
    else opts._.push(argv[i]);
  }
  return opts;
}

if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2));
  let result;
  try {
    if (opts._[0] === 'cleanup') {
      cleanup(opts.dir);
      result = { ok: true };
    } else if (opts._[0] === 'prepare') {
      const { upgradeConfig } = require('./config-model');
      const config = upgradeConfig(JSON.parse(fs.readFileSync(opts.config, 'utf8'))).config;
      const root = path.dirname(path.resolve(opts.config));
      result = prepare(root, { config, targetBranch: opts['target-branch'], org: opts.org || '', checkOrg: Boolean(opts.org) });
    } else {
      throw new Error('usage: deploy-plan.js prepare --config <file> --target-branch <branch> [--org <username>] | cleanup --dir <folder>');
    }
  } catch (err) {
    result = { ok: false, problems: [err.message] };
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exitCode = result.ok ? 0 : 2;
}

module.exports = {
  DEPLOY_SCOPES,
  TEMP_PREFIX,
  deployScopeOf,
  workingTreeCommit,
  mergePreview,
  planMerge,
  conflictMessage,
  parseManifest,
  normalizeContent,
  findOverwrites,
  overwriteMessage,
  prepare,
  cleanup,
};
