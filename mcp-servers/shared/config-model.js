/**
 * Config model for sdlc.config.json (version 3).
 *
 * Version 3 describes the delivery flow with two plain sections:
 *   branches      where feature branches start, where their PRs go, how they are named
 *   environments  ordered list; each entry = one Git branch + (optionally) one Salesforce org
 *
 * Older configs (version 2 `pipeline.stages`, `salesforce.testLevel`) still work: upgradeConfig()
 * translates the old names to the new ones, so the rest of the code only reads the new shape.
 * Pure functions only (unit-testable).
 */
'use strict';

/** Old key -> new key, shown to developers when an old config is used. */
const RENAMED_KEYS = Object.freeze({
  'pipeline.baseBranch': 'branches.createFeatureBranchesFrom',
  'pipeline.featureTarget': 'branches.featurePullRequestTarget',
  'pipeline.featureBranchTemplate': 'branches.featureBranchName.pattern',
  'pipeline.branchTypeMap': 'branches.featureBranchName.branchTypeByIssueType',
  'pipeline.slugMaxLength': 'branches.featureBranchName.maxSlugLength',
  'pipeline.lowercaseBranchNames': 'branches.lowercaseBranchNames',
  'pipeline.stages': 'environments',
  'pipeline.stages[].orgAlias': 'environments[].salesforceOrgAlias',
  'pipeline.stages[].requireDeploy': 'environments[].deployBeforePush',
  'pipeline.stages[].testLevel': 'environments[].apexTestLevel',
  'pipeline.stages[].promoteVia': 'environments[].promotion',
  'pipeline.stages[].promoteVia.type ("pr" | "release")': 'environments[].promotion.method ("pullRequest" | "releaseBranch")',
  'pipeline.stages[].promoteVia.createFrom': 'environments[].promotion.createReleaseBranchFrom',
  'pipeline.stages[].promoteVia.cherryPickFrom': 'environments[].promotion.cherryPickCommitsFrom',
  'pipeline.stages[].promoteVia.branchTemplate': 'environments[].promotion.releaseBranchName',
  'salesforce.testLevel': 'salesforce.defaultApexTestLevel',
});

const PROMOTION_METHODS = Object.freeze({ pr: 'pullRequest', release: 'releaseBranch' });

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Copy of obj without undefined values (keeps the upgraded config tidy). */
function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

function upgradeStage(s) {
  if (!isObject(s)) return s;
  const out = compact({
    name: s.name,
    branch: s.branch,
    salesforceOrgAlias: s.orgAlias,
    deployBeforePush: s.requireDeploy,
    apexTestLevel: s.testLevel,
  });
  if (s.promoteVia !== undefined) {
    const via = s.promoteVia;
    out.promotion = isObject(via)
      ? compact({
          method: via.type === undefined ? undefined : PROMOTION_METHODS[via.type] || via.type,
          createReleaseBranchFrom: via.createFrom,
          cherryPickCommitsFrom: via.cherryPickFrom,
          releaseBranchName: via.branchTemplate,
        })
      : via;
  }
  return out;
}

/**
 * Returns { config, usedOldNames, problems }.
 *   config        the config with version 3 names (input is not modified)
 *   usedOldNames  true when the input used version 2 names
 *   problems      plain-language problems found while upgrading (e.g. old and new names mixed)
 */
function upgradeConfig(raw = {}) {
  if (!isObject(raw)) return { config: {}, usedOldNames: false, problems: ['sdlc.config.json must be a JSON object'] };
  const config = JSON.parse(JSON.stringify(raw));
  const problems = [];
  let usedOldNames = false;

  if (config.pipeline !== undefined) {
    usedOldNames = true;
    if (config.branches !== undefined || config.environments !== undefined) {
      problems.push('Use either the old "pipeline" section or the new "branches" + "environments" sections, not both.');
    } else if (!isObject(config.pipeline)) {
      problems.push('"pipeline" must be an object (better: replace it with "branches" + "environments").');
    } else {
      const p = config.pipeline;
      const featureBranchName = compact({
        pattern: p.featureBranchTemplate,
        branchTypeByIssueType: p.branchTypeMap,
        maxSlugLength: p.slugMaxLength,
      });
      config.branches = compact({
        createFeatureBranchesFrom: p.baseBranch,
        featurePullRequestTarget: p.featureTarget,
        lowercaseBranchNames: p.lowercaseBranchNames,
        featureBranchName: Object.keys(featureBranchName).length ? featureBranchName : undefined,
      });
      config.environments = Array.isArray(p.stages) ? p.stages.map(upgradeStage) : p.stages;
    }
    delete config.pipeline;
  }

  if (isObject(config.salesforce) && config.salesforce.testLevel !== undefined) {
    usedOldNames = true;
    if (config.salesforce.defaultApexTestLevel === undefined) {
      config.salesforce.defaultApexTestLevel = config.salesforce.testLevel;
    } else if (config.salesforce.defaultApexTestLevel !== config.salesforce.testLevel) {
      problems.push('Use either salesforce.testLevel (old) or salesforce.defaultApexTestLevel (new), not both.');
    }
    delete config.salesforce.testLevel;
  }

  return { config, usedOldNames, problems };
}

/** True when the config describes its delivery flow with branches/environments (or the old pipeline). */
function hasEnvironments(config = {}) {
  return config.environments !== undefined || config.branches !== undefined || config.pipeline !== undefined;
}

module.exports = { RENAMED_KEYS, upgradeConfig, hasEnvironments };
