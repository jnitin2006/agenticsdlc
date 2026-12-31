'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { upgradeConfig } = require('../mcp-servers/shared/config-model');
const { validateConfig } = require('../mcp-servers/shared/config-validate');
const { normalizePipeline, validatePipeline } = require('../mcp-servers/git-mcp/pipeline');

const BASE = {
  version: 3,
  project: { mode: 'brownfield' },
  git: {},
  jira: {},
  workflow: { stateFilePath: '.sdlc/state/current-story.json' },
};

const OLD = {
  ...BASE,
  version: 2,
  salesforce: { protectedOrgAliases: ['prod'], testLevel: 'RunLocalTests' },
  pipeline: {
    baseBranch: 'main',
    featureTarget: 'qa',
    featureBranchTemplate: '{branchType}/{jiraId}-{slug}',
    branchTypeMap: { Bug: 'bugfix' },
    slugMaxLength: 30,
    lowercaseBranchNames: false,
    stages: [
      { name: 'qa', branch: 'qa', orgAlias: 'qa_sb', requireDeploy: false, testLevel: 'NoTestRun' },
      {
        name: 'main', branch: 'main', orgAlias: 'uat_sb',
        promoteVia: { type: 'release', createFrom: 'main', cherryPickFrom: 'qa', branchTemplate: 'release/{targetBranch}-{date}' },
      },
    ],
  },
};

const NEW = {
  ...BASE,
  salesforce: { protectedOrgAliases: ['prod'], defaultApexTestLevel: 'RunLocalTests' },
  branches: {
    createFeatureBranchesFrom: 'main',
    featurePullRequestTarget: 'qa',
    featureBranchName: {
      pattern: '{branchType}/{jiraId}-{slug}',
      branchTypeByIssueType: { Bug: 'bugfix' },
      maxSlugLength: 30,
    },
    lowercaseBranchNames: false,
  },
  environments: [
    { name: 'qa', branch: 'qa', salesforceOrgAlias: 'qa_sb', deployBeforePush: false, apexTestLevel: 'NoTestRun' },
    {
      name: 'main', branch: 'main', salesforceOrgAlias: 'uat_sb',
      promotion: { method: 'releaseBranch', createReleaseBranchFrom: 'main', cherryPickCommitsFrom: 'qa', releaseBranchName: 'release/{targetBranch}-{date}' },
    },
  ],
};

test('upgradeConfig maps every old key to the version 3 layout', () => {
  const { config, usedOldNames } = upgradeConfig(OLD);
  assert.equal(usedOldNames, true);
  assert.equal(config.pipeline, undefined);
  assert.deepEqual(config.branches, NEW.branches);
  assert.deepEqual(config.environments, NEW.environments);
  assert.equal(config.salesforce.defaultApexTestLevel, 'RunLocalTests');
  assert.equal(config.salesforce.testLevel, undefined);
  assert.equal(upgradeConfig(NEW).usedOldNames, false);
});

test('new and old layouts normalize to the same pipeline', () => {
  assert.deepEqual(validatePipeline(NEW), []);
  assert.deepEqual(validatePipeline(OLD), []);
  assert.deepEqual(normalizePipeline(NEW), normalizePipeline(OLD));
});

test('mixing old and new names in one file is an error', () => {
  const mixed = { ...NEW, pipeline: OLD.pipeline };
  assert.ok(validateConfig(mixed).errors.length > 0);
});

test('validateConfig reports bad values in plain language and warns on old names', () => {
  assert.deepEqual(validateConfig(NEW), { errors: [], warnings: [] });
  assert.equal(validateConfig(OLD).errors.length, 0);
  assert.match(validateConfig(OLD).warnings[0], /old \(version 2\) key names/);

  const bad = { ...NEW, salesforce: { ...NEW.salesforce, minimumCodeCoverage: 120, codeAnalyzer: { failOnSeverity: 0 } } };
  const { errors } = validateConfig(bad);
  assert.ok(errors.some((e) => /minimumCodeCoverage/.test(e)));
  assert.ok(errors.some((e) => /failOnSeverity/.test(e)));
});

test('config-cli validate exits non-zero for a broken file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdlc-cfg-'));
  const cli = path.join(__dirname, '..', 'mcp-servers', 'shared', 'config-cli.js');
  const good = path.join(dir, 'good.json');
  const broken = path.join(dir, 'broken.json');
  fs.writeFileSync(good, JSON.stringify(NEW));
  fs.writeFileSync(broken, JSON.stringify({ ...NEW, project: { mode: 'sideways' } }));
  try {
    assert.equal(spawnSync(process.execPath, [cli, 'validate', good]).status, 0);
    assert.notEqual(spawnSync(process.execPath, [cli, 'validate', broken]).status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
