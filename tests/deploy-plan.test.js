'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { planMerge, prepare, cleanup, normalizeContent } = require('../mcp-servers/shared/deploy-plan');

const SRC = 'force-app/main/default';
const CLS = `${SRC}/classes/AccountService.cls`;
const config = { salesforce: { sourcePaths: [SRC], apiVersion: '62.0' }, git: { remoteName: 'origin' } };

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' },
  }).trim();
}

function write(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

/**
 * A remote with `master` and environment branch `dev`, plus a clone on feature branch `feature/x`
 * (cut from master). `devChange(root)` is committed to dev by "another developer".
 */
function setup(devChange) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-test-'));
  const remote = path.join(base, 'remote.git');
  const other = path.join(base, 'other');
  const me = path.join(base, 'me');
  git(base, 'init', '-q', '--bare', '-b', 'master', remote);
  git(base, 'clone', '-q', remote, other);
  git(other, 'checkout', '-q', '-b', 'master');
  write(other, CLS, 'line1\nline2\nline3\nline4\nline5\n');
  write(other, `${SRC}/classes/Other.cls`, 'other\n');
  git(other, 'add', '-A');
  git(other, 'commit', '-q', '-m', 'init');
  git(other, 'push', '-q', 'origin', 'master');
  git(other, 'checkout', '-q', '-b', 'dev');
  if (devChange) {
    devChange(other);
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', 'colleague change');
  }
  git(other, 'push', '-q', 'origin', 'dev');
  git(base, 'clone', '-q', '-b', 'master', remote, me);
  git(me, 'checkout', '-q', '-b', 'feature/x');
  return { base, me, other };
}

/** Fake Salesforce CLI: one component per changed file; org content and authors come from `org`. */
function fakeSf(org = {}) {
  return (args, { cwd }) => {
    const cmd = args.slice(0, 3).join(' ');
    if (cmd === 'project generate manifest') {
      const files = args.filter((a, i) => args[i - 1] === '--source-dir');
      const name = args[args.indexOf('--name') + 1];
      const members = files.map((f) => `<types><members>${path.basename(f).replace(/\..*$/, '')}</members><name>ApexClass</name></types>`);
      write(cwd, `.sdlc-manifest/${name}.xml`, `<Package>${members.join('')}</Package>`);
      return { status: 0 };
    }
    if (cmd === 'org display user') return { status: 0, result: { id: 'ME' } };
    if (cmd === 'org list metadata') {
      return { status: 0, result: Object.entries(org).map(([fullName, o]) => ({ fullName, lastModifiedById: o.by, lastModifiedByName: o.name, lastModifiedDate: '2026-12-31T10:02:00.000Z' })) };
    }
    if (cmd === 'project retrieve start') {
      const out = path.join(cwd, args[args.indexOf('--output-dir') + 1]);
      const files = [];
      args.filter((a, i) => args[i - 1] === '--metadata').forEach((m) => {
        const name = m.split(':')[1];
        const filePath = path.join(out, 'classes', `${name}.cls`);
        write(out, `classes/${name}.cls`, org[name].content);
        files.push({ type: 'ApexClass', fullName: name, filePath });
      });
      return { status: 0, result: { files } };
    }
    throw new Error(`unexpected sf call: ${args.join(' ')}`);
  };
}

test('conflicting change in the environment branch blocks with the file list', () => {
  const { base, me } = setup((root) => write(root, CLS, 'line1\nCOLLEAGUE\nline3\nline4\nline5\n'));
  try {
    write(me, CLS, 'line1\nMINE\nline3\nline4\nline5\n');
    const r = prepare(me, { config, targetBranch: 'dev', checkOrg: false, sf: fakeSf() });
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(r.conflicts, [CLS]);
    assert.match(r.problems[0], /MERGE CONFLICT: your branch conflicts with "dev"/);
    assert.match(r.problems[0], /AccountService\.cls/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('deploys only changed files, with the merged content (keeps the colleague\'s lines)', () => {
  const { base, me } = setup((root) => {
    write(root, CLS, 'line1\nline2\nline3\nline4\nCOLLEAGUE\n');
    write(root, `${SRC}/classes/Other.cls`, 'other changed in dev\n');
  });
  let dir;
  try {
    write(me, CLS, 'MINE\nline2\nline3\nline4\nline5\n');
    const r = prepare(me, { config, targetBranch: 'dev', checkOrg: false, sf: fakeSf() });
    dir = r.projectDir;
    assert.strictEqual(r.ok, true, r.problems.join('\n'));
    assert.deepStrictEqual(r.changed, [CLS]);
    assert.deepStrictEqual(r.components, [{ type: 'ApexClass', fullName: 'AccountService' }]);
    assert.strictEqual(fs.readFileSync(path.join(dir, CLS), 'utf8'), 'MINE\nline2\nline3\nline4\nCOLLEAGUE\n');
    assert.match(fs.readFileSync(r.manifest, 'utf8'), /<members>AccountService<\/members>/);
    const again = planMerge(me, { config, targetBranch: 'dev', fetch: false });
    assert.strictEqual(again.fingerprint, r.mergedFingerprint);
  } finally {
    if (dir) cleanup(dir);
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('another developer\'s unmerged version in the org blocks; versions in the branch do not', () => {
  const { base, me } = setup();
  const dirs = [];
  try {
    write(me, CLS, 'MINE\nline2\nline3\nline4\nline5\n');
    const run = (org) => {
      const r = prepare(me, { config, targetBranch: 'dev', org: 'dev-user', sf: fakeSf(org) });
      dirs.push(r.projectDir);
      return r;
    };
    const blocked = run({ AccountService: { by: 'JANE', name: 'Jane Doe', content: 'UNMERGED WORK\n' } });
    assert.strictEqual(blocked.ok, false);
    assert.strictEqual(blocked.overwrites[0].lastModifiedByName, 'Jane Doe');
    assert.match(blocked.problems[0], /OVERWRITE BLOCK/);
    assert.match(blocked.problems[0], /ApexClass "AccountService": changed in the org by Jane Doe on 2026-12-31 10:02:00 UTC/);
    assert.match(blocked.problems[0], /cannot be overridden/);

    const inBranch = run({ AccountService: { by: 'JANE', name: 'Jane Doe', content: 'line1\r\nline2\r\nline3\r\nline4\r\nline5\r\n' } });
    assert.strictEqual(inBranch.ok, true, inBranch.problems.join('\n'));
    const mine = run({ AccountService: { by: 'ME', name: 'Me', content: 'anything\n' } });
    assert.strictEqual(mine.ok, true);
    const fresh = run({});
    assert.strictEqual(fresh.ok, true);
    assert.deepStrictEqual(fresh.notInOrg, [{ type: 'ApexClass', fullName: 'AccountService' }]);
  } finally {
    dirs.filter(Boolean).forEach(cleanup);
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('deleted Salesforce files block; nothing changed deploys nothing', () => {
  const { base, me } = setup();
  try {
    const nothing = prepare(me, { config, targetBranch: 'dev', checkOrg: false, sf: fakeSf() });
    assert.strictEqual(nothing.ok, true);
    assert.deepStrictEqual(nothing.components, []);
    assert.strictEqual(nothing.projectDir, '');

    fs.rmSync(path.join(me, `${SRC}/classes/Other.cls`));
    const r = prepare(me, { config, targetBranch: 'dev', checkOrg: false, sf: fakeSf() });
    assert.strictEqual(r.ok, false);
    assert.match(r.problems[0], /DELETE BLOCK/);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('a missing environment branch blocks; cleanup only removes kit folders; XML whitespace is ignored', () => {
  const { base, me } = setup();
  try {
    const r = prepare(me, { config, targetBranch: 'bh_sf_qa', checkOrg: false, sf: fakeSf() });
    assert.strictEqual(r.ok, false);
    assert.match(r.problems[0], /bh_sf_qa/);
    assert.throws(() => cleanup(base), /refusing to remove/);
    assert.strictEqual(normalizeContent('<a>\r\n  <b>x</b>\r\n</a>\r\n', 'f.xml'), normalizeContent('<a><b>x</b></a>', 'f.xml'));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
