/**
 * Plain-language validation of a whole sdlc.config.json (old or new key names).
 * Used by scripts/validate_config.py, scripts/Test-SDLCSetup.ps1 and the config CLI.
 */
'use strict';

const { upgradeConfig } = require('./config-model');
const { TEST_LEVELS } = require('./gates');
const { DEPLOY_SCOPES } = require('./deploy-plan');
const { validatePipeline } = require('../git-mcp/pipeline');

const REQUIRED_SECTIONS = ['version', 'project', 'salesforce', 'git', 'jira', 'workflow'];

/** Returns { errors, warnings } as lists of plain-language sentences. */
function validateConfig(raw) {
  const { config: c, usedOldNames } = upgradeConfig(raw);
  const errors = [];
  const warnings = [];
  for (const section of REQUIRED_SECTIONS) {
    if (c[section] === undefined) errors.push(`missing top-level section "${section}"`);
  }
  if (c.project && !['brownfield', 'greenfield'].includes(c.project.mode)) {
    errors.push(`project.mode must be "brownfield" or "greenfield" (found ${JSON.stringify(c.project.mode)})`);
  }
  const sf = c.salesforce || {};
  if (sf.sourcePaths !== undefined && (!Array.isArray(sf.sourcePaths) || sf.sourcePaths.length === 0)) {
    errors.push('salesforce.sourcePaths must list at least one folder, e.g. ["force-app/main/default"]');
  }
  const cov = sf.minimumCodeCoverage;
  if (cov !== undefined && !(Number.isInteger(cov) && cov >= 0 && cov <= 100)) {
    errors.push(`salesforce.minimumCodeCoverage must be a whole number from 0 to 100 (found ${JSON.stringify(cov)})`);
  }
  if (sf.defaultApexTestLevel !== undefined && !TEST_LEVELS.includes(sf.defaultApexTestLevel)) {
    errors.push(`salesforce.defaultApexTestLevel must be one of ${TEST_LEVELS.join(', ')}`);
  }
  if (sf.deployScope !== undefined && !DEPLOY_SCOPES.includes(sf.deployScope)) {
    errors.push(`salesforce.deployScope must be one of ${DEPLOY_SCOPES.join(', ')} (found ${JSON.stringify(sf.deployScope)})`);
  } else if (sf.deployScope === 'all') {
    warnings.push('salesforce.deployScope is "all": every deploy sends all source folders and can overwrite other developers\' work in shared sandboxes. Use "changedOnly" when several developers share an org.');
  }
  const sev = sf.codeAnalyzer?.failOnSeverity;
  if (sev !== undefined && !(Number.isInteger(sev) && sev >= 1 && sev <= 5)) {
    errors.push(`salesforce.codeAnalyzer.failOnSeverity must be a whole number from 1 (Critical) to 5 (Info) (found ${JSON.stringify(sev)})`);
  }
  errors.push(...validatePipeline(raw));
  if (usedOldNames) {
    warnings.push('this file uses old (version 2) key names; they still work. To switch to the new names run: node mcp-servers/shared/config-cli.js upgrade --write <file>');
  }
  return { errors, warnings };
}

module.exports = { validateConfig, REQUIRED_SECTIONS };
