/**
 * Delivery flow (sdlc.config.json -> branches + environments, config version 3).
 *
 *   branches.createFeatureBranchesFrom   branch every feature branch is created from
 *   branches.featurePullRequestTarget    environment whose branch receives feature-branch PRs
 *   environments[]                       ordered { name, branch, salesforceOrgUrl, salesforceOrgAlias,
 *                                        deployBeforePush, apexTestLevel, promotion }
 *     promotion.method = "pullRequest"   feature branches open PRs straight into the environment (default)
 *     promotion.method = "releaseBranch" a release branch is created from createReleaseBranchFrom, approved
 *                                        commits are cherry-picked from cherryPickCommitsFrom, and only that
 *                                        release branch may open a PR into the environment
 *
 * Old configs (version 2 `pipeline.stages`) are translated by upgradeConfig(). When neither is present
 * the legacy git.* keys (baseBranch, targetPrBranch, promotion*) still work.
 * The normalised result keeps the internal stage shape { name, branch, orgUrl, orgAlias, requireDeploy,
 * testLevel, promoteVia: { type: "pr" | "release", ... } } used by the MCP tools and gates.
 * Pure functions only (unit-testable).
 */
'use strict';

const { renderTemplate, formatDateTokens, sanitizeBranchSegment } = require('./branch-template');
const { TEST_LEVELS } = require('../shared/gates');
const { upgradeConfig, hasEnvironments } = require('../shared/config-model');
const { normalizeOrgUrl } = require('../shared/org-guard');

const DEFAULT_RELEASE_TEMPLATE = 'release/{targetBranch}-{date}-{time}';
const DATE_TOKENS = ['date', 'dateIso', 'time', 'year', 'month', 'day'];
const METHODS = { pullRequest: 'pr', releaseBranch: 'release' };

function nonEmpty(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function methodOf(env) {
  return env?.promotion?.method === undefined ? 'pullRequest' : env.promotion.method;
}

/** Same rule as the Git MCP server: branch names are lower-cased unless lowercaseBranchNames is false. */
function lowercaseFor(config = {}) {
  const c = upgradeConfig(config).config;
  const v = c.branches?.lowercaseBranchNames !== undefined ? c.branches.lowercaseBranchNames : c.git?.lowercaseBranchNames;
  return v !== false;
}

/**
 * Release-branch-name tokens that are fixed for an environment (they never change between releases),
 * so they form part of the release-branch prefix: {target}/{stage}, {targetBranch}, {orgAlias},
 * {source} (environment name of cherryPickCommitsFrom, or the branch) and {sourceBranch}.
 */
function releaseStageTokens(envs, i) {
  const s = envs[i];
  const sourceBranch = String(s.promotion?.cherryPickCommitsFrom || envs[i - 1]?.branch || '').trim();
  const sourceEnv = envs.find((o) => o && String(o.branch || '').trim() === sourceBranch);
  const name = String(s.name || '').trim();
  return {
    target: name,
    stage: name,
    targetBranch: String(s.branch || '').trim(),
    orgAlias: String(s.salesforceOrgAlias || '').trim(),
    source: sourceEnv ? String(sourceEnv.name).trim() : sourceBranch,
    sourceBranch,
  };
}

/**
 * Fixed start of every branch a release template produces: the stage tokens are filled in and the
 * text is cut at the first remaining (date/time) token, then cleaned like a rendered branch name.
 */
function computeReleasePrefix(template, tokens, lowercase) {
  const filled = String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, key) =>
    Object.prototype.hasOwnProperty.call(tokens, key) ? String(tokens[key] ?? '') : m
  );
  const idx = filled.indexOf('{');
  const raw = idx === -1 ? filled : filled.slice(0, idx);
  let prefix = raw
    .split('/')
    .map((seg) => sanitizeBranchSegment(seg, lowercase))
    .filter(Boolean)
    .join('/');
  if (!prefix) return prefix;
  if (raw.endsWith('/')) return `${prefix}/`;
  // A separator before a date/time token (never empty) survives in every rendered branch name.
  const nextToken = idx === -1 ? '' : (filled.slice(idx).match(/^\{([a-zA-Z0-9_]+)\}/) || [])[1];
  const trailing = (raw.match(/[-.]+$/) || [''])[0].replace(/\.{2,}/g, '.').replace(/-+/g, '-');
  if (trailing && DATE_TOKENS.includes(nextToken)) prefix += trailing;
  return prefix;
}

/** Plain-language problems with branches/environments (empty = valid, or legacy git.* config). */
function validatePipeline(config = {}) {
  const { config: c, problems } = upgradeConfig(config);
  const errors = [...problems];
  if (!hasEnvironments(c)) return errors;
  const b = c.branches;
  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    errors.push('branches must be an object, e.g. { "createFeatureBranchesFrom": "main", "featurePullRequestTarget": "qa" }');
    return errors;
  }
  if (!nonEmpty(b.createFeatureBranchesFrom)) {
    errors.push('branches.createFeatureBranchesFrom is required (the branch every feature branch is created from, e.g. "main")');
  }
  const envs = c.environments;
  if (!Array.isArray(envs) || envs.length === 0) {
    errors.push('environments must list at least one environment, e.g. [{ "name": "qa", "branch": "qa" }]');
    return errors;
  }
  const names = new Set();
  const branches = new Set();
  const protectedOrgs = (c.salesforce?.protectedOrgAliases || []).map((a) => String(a).toLowerCase());
  const rawUrls = c.salesforce?.protectedOrgUrls;
  if (rawUrls !== undefined && !Array.isArray(rawUrls)) errors.push('salesforce.protectedOrgUrls must be a list of web addresses');
  const protectedUrls = Array.isArray(rawUrls) ? rawUrls.map(normalizeOrgUrl).filter(Boolean) : [];
  (Array.isArray(rawUrls) ? rawUrls : []).forEach((u, i) => {
    if (!normalizeOrgUrl(u)) errors.push(`salesforce.protectedOrgUrls[${i}] "${u}" is not a valid https web address`);
  });
  envs.forEach((s, i) => {
    const label = `environments[${i}]`;
    if (!s || !nonEmpty(s.name)) errors.push(`${label}.name is required`);
    if (!s || !nonEmpty(s.branch)) errors.push(`${label}.branch is required`);
    if (!s) return;
    if (names.has(s.name)) errors.push(`duplicate environment name "${s.name}"`);
    if (branches.has(s.branch)) errors.push(`duplicate environment branch "${s.branch}"`);
    names.add(s.name);
    branches.add(s.branch);
    const org = s.salesforceOrgAlias;
    if (org !== undefined && typeof org !== 'string') errors.push(`${label}.salesforceOrgAlias must be text`);
    if (nonEmpty(org) && protectedOrgs.includes(org.toLowerCase())) {
      errors.push(`${label}.salesforceOrgAlias "${org}" is listed in salesforce.protectedOrgAliases (orgs the tools must never deploy to)`);
    }
    const url = s.salesforceOrgUrl;
    if (url !== undefined && typeof url !== 'string') errors.push(`${label}.salesforceOrgUrl must be text`);
    else if (nonEmpty(url) && !normalizeOrgUrl(url)) {
      errors.push(`${label}.salesforceOrgUrl "${url}" is not a valid https web address, e.g. "https://yourcompany--qa.sandbox.my.salesforce.com"`);
    } else if (nonEmpty(url) && protectedUrls.includes(normalizeOrgUrl(url))) {
      errors.push(`${label}.salesforceOrgUrl "${url}" is listed in salesforce.protectedOrgUrls (orgs the tools must never deploy to)`);
    }
    const hasOrg = nonEmpty(org) || nonEmpty(url);
    if (s.deployBeforePush === true && !hasOrg) {
      errors.push(`${label}.deployBeforePush is true but no salesforceOrgUrl or salesforceOrgAlias is set`);
    }
    if (s.apexTestLevel !== undefined) {
      if (!TEST_LEVELS.includes(s.apexTestLevel)) errors.push(`${label}.apexTestLevel must be one of ${TEST_LEVELS.join(', ')}`);
      else if (!hasOrg) errors.push(`${label}.apexTestLevel is set but no salesforceOrgUrl or salesforceOrgAlias is set (tests need an org)`);
    }
    if (s.promotion !== undefined) {
      const method = methodOf(s);
      if (!METHODS[method]) errors.push(`${label}.promotion.method must be "pullRequest" or "releaseBranch"`);
      if (method === 'releaseBranch' && !nonEmpty(s.promotion.cherryPickCommitsFrom) && i === 0) {
        errors.push(`${label}.promotion.cherryPickCommitsFrom is required for the first environment`);
      }
      if (method === 'releaseBranch' && s.promotion.releaseBranchName !== undefined && !/^[^{]+\//.test(String(s.promotion.releaseBranchName))) {
        errors.push(`${label}.promotion.releaseBranchName must start with a fixed folder, e.g. "release/"`);
      }
    }
  });
  // Release branches are matched to their environment by the fixed prefix (environment tokens filled
  // in), so prefixes must not overlap.
  const prefixes = [];
  const lowercase = lowercaseFor(c);
  envs.forEach((s, i) => {
    if (!s || methodOf(s) !== 'releaseBranch') return;
    const tpl = String(s.promotion.releaseBranchName || DEFAULT_RELEASE_TEMPLATE);
    const prefix = computeReleasePrefix(tpl, releaseStageTokens(envs, i), lowercase);
    const clash = prefixes.find((o) => o.prefix.startsWith(prefix) || prefix.startsWith(o.prefix));
    if (clash) {
      errors.push(
        `environments[${i}].promotion.releaseBranchName prefix "${prefix}" overlaps environment "${clash.name}" ("${clash.prefix}"); give each release environment its own prefix, e.g. "release/${s.branch}/"`
      );
    }
    prefixes.push({ name: s.name, prefix });
  });
  const ft = b.featurePullRequestTarget;
  if (ft !== undefined) {
    const env = envs.find((s) => s && (s.name === ft || s.branch === ft));
    if (!env) {
      const known = envs.filter(Boolean).map((s) => s.name).join(', ');
      errors.push(`branches.featurePullRequestTarget "${ft}" does not match any environment (environments: ${known})`);
    } else if (methodOf(env) === 'releaseBranch') {
      errors.push(`branches.featurePullRequestTarget "${ft}" is a release environment (promotion.method "releaseBranch"); feature branches cannot open PRs into it`);
    }
  }
  return errors;
}

/** Normalised delivery flow (defaults applied) or null when the config uses the legacy git.* keys. */
function normalizePipeline(config = {}) {
  const { config: c } = upgradeConfig(config);
  if (!hasEnvironments(c)) return null;
  const errors = validatePipeline(config);
  if (errors.length) throw new Error(`Invalid sdlc.config.json: ${errors.join('; ')}`);
  const b = c.branches;
  const envs = c.environments;
  const name = b.featureBranchName || {};
  const stages = envs.map((s, i) => {
    const orgAlias = String(s.salesforceOrgAlias || '').trim();
    const orgUrl = normalizeOrgUrl(s.salesforceOrgUrl);
    const hasOrg = Boolean(orgAlias || orgUrl);
    const type = METHODS[methodOf(s)];
    const stage = {
      name: s.name.trim(),
      branch: s.branch.trim(),
      orgUrl,
      orgAlias,
      requireDeploy: s.deployBeforePush !== undefined ? Boolean(s.deployBeforePush) : hasOrg,
      // Apex test level for this environment's org; falls back to salesforce.defaultApexTestLevel.
      testLevel: hasOrg ? s.apexTestLevel || c.salesforce?.defaultApexTestLevel || '' : '',
      promoteVia: { type },
    };
    if (type === 'release') {
      const tokens = releaseStageTokens(envs, i);
      const branchTemplate = s.promotion.releaseBranchName || DEFAULT_RELEASE_TEMPLATE;
      stage.promoteVia = {
        type,
        branchTemplate,
        createFrom: s.promotion.createReleaseBranchFrom || stage.branch,
        cherryPickFrom: s.promotion.cherryPickCommitsFrom || envs[i - 1].branch,
        source: tokens.source,
        prefix: computeReleasePrefix(branchTemplate, tokens, lowercaseFor(c)),
      };
    }
    return stage;
  });
  const ft = b.featurePullRequestTarget;
  const featureTarget = ft ? stages.find((s) => s.name === ft || s.branch === ft) : stages[0];
  return {
    baseBranch: b.createFeatureBranchesFrom.trim(),
    featureBranchTemplate: name.pattern || '',
    lowercaseBranchNames: b.lowercaseBranchNames,
    slugMaxLength: name.maxSlugLength,
    branchTypeMap: name.branchTypeByIssueType,
    featureTarget,
    stages,
  };
}

/**
 * Git config view consumed by resolveBranchNames(). With environments, base/feature/target come from
 * them and legacy promotion keys are ignored; without them, git.* is returned untouched.
 */
function toBranchConfig(config = {}) {
  const git = config.git || {};
  const p = normalizePipeline(config);
  if (!p) return git;
  const pick = (a, b) => (a !== undefined ? a : b);
  return {
    ...git,
    baseBranch: p.baseBranch,
    baseBranchTemplate: '',
    featureBranchTemplate: p.featureBranchTemplate || git.featureBranchTemplate,
    lowercaseBranchNames: pick(p.lowercaseBranchNames, git.lowercaseBranchNames),
    slugMaxLength: pick(p.slugMaxLength, git.slugMaxLength),
    branchTypeMap: pick(p.branchTypeMap, git.branchTypeMap),
    targetPrBranch: p.featureTarget.branch,
    promotionBranchTemplate: '',
    promotionBranchRules: [],
    autoCreatePromotionBranch: false,
  };
}

function findStage(pipeline, nameOrBranch) {
  if (!pipeline || !nameOrBranch) return null;
  const key = String(nameOrBranch).trim();
  return pipeline.stages.find((s) => s.name === key || s.branch === key) || null;
}

/** Fixed start of the environment's release branches, e.g. "release/qa-main-" (set by normalizePipeline). */
function releasePrefix(stage) {
  return stage?.promoteVia?.prefix || '';
}

/** Release stage whose release-branch prefix matches `branch`, or null. */
function releaseStageForBranch(pipeline, branch) {
  if (!pipeline || !branch) return null;
  return (
    pipeline.stages.find(
      (s) => s.promoteVia.type === 'release' && releasePrefix(s) && String(branch).startsWith(releasePrefix(s))
    ) || null
  );
}

function renderReleaseBranch(stage, { now, lowercase = false } = {}) {
  if (stage?.promoteVia?.type !== 'release') throw new Error(`Environment "${stage?.name}" is not a release environment.`);
  const vars = {
    ...formatDateTokens(now ? new Date(now) : new Date()),
    targetBranch: stage.branch,
    stage: stage.name,
    target: stage.name,
    orgAlias: stage.orgAlias,
    source: stage.promoteVia.source,
    sourceBranch: stage.promoteVia.cherryPickFrom,
  };
  return renderTemplate(stage.promoteVia.branchTemplate, vars, { lowercase, asBranch: true });
}

/**
 * Validates (source -> target) against the pipeline and returns the target stage.
 * Feature branches may only target the featureTarget stage or other "pr" stages; release stages
 * only accept their own release branches.
 */
function assertPipelinePr(pipeline, source, target) {
  const stage = findStage(pipeline, target);
  if (!stage || stage.branch !== target) {
    const allowed = pipeline.stages.map((s) => s.branch).join(', ');
    throw new Error(`PR target "${target}" is not an environment branch (allowed: ${allowed}).`);
  }
  if (stage.promoteVia.type === 'release') {
    if (!String(source).startsWith(releasePrefix(stage))) {
      throw new Error(
        `Environment "${stage.name}" only accepts PRs from release branches (${releasePrefix(stage)}...). Use git_preview_release / git_create_release_branch.`
      );
    }
  } else if (releaseStageForBranch(pipeline, source)) {
    throw new Error(`Release branch "${source}" can only open a PR into its release environment.`);
  }
  return stage;
}

module.exports = {
  DEFAULT_RELEASE_TEMPLATE,
  validatePipeline,
  normalizePipeline,
  toBranchConfig,
  findStage,
  releasePrefix,
  releaseStageForBranch,
  renderReleaseBranch,
  assertPipelinePr,
};
