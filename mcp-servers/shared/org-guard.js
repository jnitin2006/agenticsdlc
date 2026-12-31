#!/usr/bin/env node
/**
 * Salesforce org safety checks, run by scripts/Invoke-SFVerify.ps1 before any deploy or dry-run.
 *
 * Orgs are identified by their web address (My Domain URL), which is the same for everyone. Salesforce
 * CLI aliases are only nicknames each developer picks, so an alias alone cannot prove which org it is.
 *
 * Refuses an org when:
 *   - its alias is in salesforce.protectedOrgAliases,
 *   - its URL is in salesforce.protectedOrgUrls,
 *   - it is not the org the environment expects (environments[].salesforceOrgUrl),
 *   - it is a production org (not a sandbox, scratch org or Developer Edition org), or this cannot be confirmed.
 *
 * CLI: node org-guard.js --config <sdlc.config.json> [--org <alias or username>] [--expected-url <url>]
 * Prints one JSON object ({ ok: true, target, ... } or { ok: false, problems }) and never prints tokens.
 */
'use strict';

const fs = require('fs');
const { spawnSync } = require('child_process');

const NON_PRODUCTION_EDITIONS = ['Developer Edition'];

/** "https://<my-domain host>" for comparison, or '' when not a valid https address. */
function normalizeOrgUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) && !/^https:\/\//i.test(raw)) return '';
  let u;
  try {
    u = new URL(/^https:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return '';
  }
  let host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.')) return '';
  // The Lightning and Setup addresses of an org map to its My Domain address.
  host = host
    .replace(/\.lightning\.force\.com$/, '.my.salesforce.com')
    .replace(/\.my\.salesforce-setup\.com$/, '.my.salesforce.com');
  return `https://${host}`;
}

function isScratchOrg(org) {
  return Boolean(org?.isScratch) || /\.scratch\.my\.salesforce\.com$/.test(normalizeOrgUrl(org?.instanceUrl));
}

/** The logged-in org to use: by alias/username when given, otherwise by URL. Throws a plain message. */
function pickOrg(orgs, { alias = '', url = '' } = {}) {
  const list = Array.isArray(orgs) ? orgs : [];
  if (alias) {
    const a = String(alias).toLowerCase();
    const hit = list.find(
      (o) => (o.alias && o.alias.toLowerCase() === a) || (o.username && o.username.toLowerCase() === a)
    );
    if (!hit) {
      const how = url ? `sf org login web --alias ${alias} --instance-url ${normalizeOrgUrl(url)}` : `sf org login web --alias ${alias}`;
      throw new Error(`You are not logged in to an org called "${alias}". Log in with: ${how}`);
    }
    return hit;
  }
  const want = normalizeOrgUrl(url);
  if (!want) throw new Error('No org given: the environment has no salesforceOrgUrl or salesforceOrgAlias.');
  const hits = list.filter((o) => normalizeOrgUrl(o.instanceUrl) === want);
  if (!hits.length) {
    throw new Error(`You are not logged in to ${want}. Log in with: sf org login web --instance-url ${want} --alias <any name>`);
  }
  return hits.find((o) => o.connectedStatus === 'Connected') || hits[0];
}

/**
 * Reasons to refuse the org (empty = safe). `orgInfo` is the live Organization record
 * ({ isSandbox, organizationType }) or null when it could not be read.
 */
function evaluateOrg({ org, orgInfo, expectedUrl = '', protectedUrls = [], protectedAliases = [] }) {
  const problems = [];
  const name = org.alias || org.username;
  const url = normalizeOrgUrl(org.instanceUrl);
  if (!url) {
    problems.push(`could not read the web address of org "${name}"`);
    return problems;
  }
  const aliases = protectedAliases.map((a) => String(a).toLowerCase());
  if (org.alias && aliases.includes(org.alias.toLowerCase())) {
    problems.push(`alias "${org.alias}" is in salesforce.protectedOrgAliases`);
  }
  if (protectedUrls.map(normalizeOrgUrl).filter(Boolean).includes(url)) {
    problems.push(`${url} is in salesforce.protectedOrgUrls`);
  }
  const expected = normalizeOrgUrl(expectedUrl);
  if (expected && url !== expected) {
    problems.push(`"${name}" is ${url}, but this environment's org is ${expected}`);
  }
  if (!isScratchOrg(org)) {
    if (!orgInfo) {
      problems.push(`could not confirm that ${url} is not a production org (log in again with: sf org login web --instance-url ${url})`);
    } else if (orgInfo.isSandbox !== true && !NON_PRODUCTION_EDITIONS.includes(orgInfo.organizationType)) {
      problems.push(`${url} is a production org (${orgInfo.organizationType || 'not a sandbox'}); the kit never deploys to or validates against production`);
    }
  }
  return problems;
}

/** Fields the kit needs from `sf org list --json` (tokens are dropped here). */
function orgsFromList(result = {}) {
  const seen = new Set();
  return ['nonScratchOrgs', 'sandboxes', 'scratchOrgs', 'devHubs', 'other']
    .flatMap((k) => (Array.isArray(result[k]) ? result[k] : []))
    .filter((o) => o && o.username && !seen.has(o.username) && seen.add(o.username))
    .map((o) => ({
      alias: o.alias || '',
      username: o.username,
      instanceUrl: o.instanceUrl || '',
      orgId: o.orgId || '',
      isScratch: Boolean(o.isScratch),
      connectedStatus: o.connectedStatus || '',
    }));
}

function runSf(args, { cwd } = {}) {
  // `sf` is a .cmd shim on Windows, so a shell is needed. Arguments are fixed values, checked names, or
  // file paths / component names from the repo; anything a shell could interpret is refused.
  for (const a of args) {
    if (/["%!^\r\n`$]/.test(String(a))) throw new Error(`refusing to pass "${a}" to the Salesforce CLI (unsupported characters).`);
  }
  const cmd = ['sf', ...args.map((a) => (/^[\w.@+\-=/:]+$/.test(a) ? a : `"${a}"`))].join(' ');
  const r = spawnSync(cmd, { shell: true, cwd, encoding: 'utf8', timeout: 600000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  const out = r.stdout || '';
  const start = out.indexOf('{');
  try {
    return start === -1 ? null : JSON.parse(out.slice(start));
  } catch {
    return null;
  }
}

const SAFE_NAME = /^[\w.@+-]+$/;

function check({ config, org: alias = '', expectedUrl = '', sf = runSf }) {
  const salesforce = config?.salesforce || {};
  if (alias && !SAFE_NAME.test(alias)) throw new Error(`"${alias}" is not a valid org alias or username.`);
  const list = sf(['org', 'list', '--json']);
  if (!list?.result) throw new Error('Could not list your Salesforce logins. Is the Salesforce CLI (sf) installed?');
  const org = pickOrg(orgsFromList(list.result), { alias, url: expectedUrl });
  const base = { expectedUrl, protectedUrls: salesforce.protectedOrgUrls || [], protectedAliases: salesforce.protectedOrgAliases || [] };
  // Cheap checks first, so a blocked org is never queried.
  let problems = evaluateOrg({ ...base, org: { ...org, isScratch: true } });
  let orgInfo = null;
  if (!problems.length && !isScratchOrg(org)) {
    const q = sf(['data', 'query', '--query', 'SELECT Id, IsSandbox, OrganizationType FROM Organization', '--target-org', org.username, '--json']);
    const rec = q?.result?.records?.[0];
    orgInfo = rec ? { id: rec.Id, isSandbox: rec.IsSandbox === true, organizationType: rec.OrganizationType || '' } : null;
  }
  if (!problems.length) problems = evaluateOrg({ ...base, org, orgInfo });
  return {
    ok: problems.length === 0,
    problems,
    target: org.username,
    alias: org.alias,
    url: normalizeOrgUrl(org.instanceUrl),
    orgId: orgInfo?.id || org.orgId,
    organizationType: orgInfo?.organizationType || (isScratchOrg(org) ? 'Scratch' : ''),
    isSandbox: orgInfo ? orgInfo.isSandbox : null,
  };
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, '');
    opts[key] = argv[i + 1] ?? '';
  }
  return opts;
}

if (require.main === module) {
  let result;
  try {
    const opts = parseArgs(process.argv.slice(2));
    const config = JSON.parse(fs.readFileSync(opts.config, 'utf8'));
    result = check({ config, org: opts.org || '', expectedUrl: opts['expected-url'] || '' });
  } catch (err) {
    result = { ok: false, problems: [err.message] };
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exitCode = result.ok ? 0 : 2;
}

module.exports = { normalizeOrgUrl, isScratchOrg, pickOrg, evaluateOrg, orgsFromList, check, runSf };
