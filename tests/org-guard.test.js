'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeOrgUrl, pickOrg, evaluateOrg, orgsFromList, check } = require('../mcp-servers/shared/org-guard');

const DEV = 'https://acme--dev.sandbox.my.salesforce.com';
const UAT = 'https://acme--uat.sandbox.my.salesforce.com';
const SANDBOX = { isSandbox: true, organizationType: 'Enterprise Edition' };

test('normalizeOrgUrl gives one comparable address per org', () => {
  assert.equal(normalizeOrgUrl('https://Acme--Dev.sandbox.my.salesforce.com/'), DEV);
  assert.equal(normalizeOrgUrl('acme--dev.sandbox.my.salesforce.com'), DEV);
  assert.equal(normalizeOrgUrl('https://acme--dev.sandbox.lightning.force.com/lightning/setup/x'), DEV);
  assert.equal(normalizeOrgUrl('https://acme--dev.sandbox.my.salesforce-setup.com'), DEV);
  for (const bad of ['', 'http://acme.my.salesforce.com', 'ftp://acme.my.salesforce.com', 'localhost', 'https://', null]) {
    assert.equal(normalizeOrgUrl(bad), '', String(bad));
  }
});

test('pickOrg finds your login by alias, username or URL', () => {
  const orgs = [
    { alias: 'mine', username: 'me@acme.com.dev', instanceUrl: DEV, connectedStatus: 'Connected' },
    { alias: '', username: 'me@acme.com.uat', instanceUrl: UAT },
  ];
  assert.equal(pickOrg(orgs, { alias: 'MINE' }).username, 'me@acme.com.dev');
  assert.equal(pickOrg(orgs, { alias: 'me@acme.com.uat' }).instanceUrl, UAT);
  assert.equal(pickOrg(orgs, { url: `${DEV}/` }).alias, 'mine');
  assert.throws(() => pickOrg(orgs, { alias: 'nope', url: DEV }), /not logged in.*--instance-url https:\/\/acme--dev/);
  assert.throws(() => pickOrg(orgs, { url: 'https://other.my.salesforce.com' }), /not logged in to https:\/\/other/);
  assert.throws(() => pickOrg(orgs, {}), /No org given/);
});

test('evaluateOrg refuses protected, wrong and production orgs', () => {
  const org = { alias: 'mine', username: 'me@acme.com.dev', instanceUrl: DEV };
  assert.deepEqual(evaluateOrg({ org, orgInfo: SANDBOX, expectedUrl: DEV }), []);
  assert.deepEqual(evaluateOrg({ org, orgInfo: { isSandbox: false, organizationType: 'Developer Edition' } }), [], 'Developer Edition is allowed');
  assert.deepEqual(evaluateOrg({ org: { ...org, isScratch: true }, orgInfo: null }), [], 'scratch orgs are allowed');

  const cases = [
    [{ protectedAliases: ['MINE'] }, /protectedOrgAliases/],
    [{ protectedUrls: [`${DEV}/`] }, /protectedOrgUrls/],
    [{ expectedUrl: UAT }, /this environment's org is https:\/\/acme--uat/],
    [{ orgInfo: { isSandbox: false, organizationType: 'Enterprise Edition' } }, /production org/],
    [{ orgInfo: null }, /could not confirm/],
  ];
  for (const [extra, re] of cases) assert.match(evaluateOrg({ org, orgInfo: SANDBOX, ...extra }).join('; '), re);
});

test('check uses the live org record and never returns tokens', () => {
  const list = {
    result: {
      nonScratchOrgs: [{ alias: 'mine', username: 'me@acme.com.dev', instanceUrl: DEV, orgId: '00D1', accessToken: 'SECRET' }],
      sandboxes: [{ alias: 'mine', username: 'me@acme.com.dev', instanceUrl: DEV, orgId: '00D1', accessToken: 'SECRET' }],
    },
  };
  const calls = [];
  const sf = (info) => (args) => {
    calls.push(args.join(' '));
    return args[0] === 'org' ? list : info;
  };
  const config = { salesforce: { protectedOrgUrls: [UAT] } };
  const ok = check({ config, expectedUrl: DEV, sf: sf({ result: { records: [{ Id: '00D1', IsSandbox: true, OrganizationType: 'Enterprise Edition' }] } }) });
  assert.equal(ok.ok, true);
  assert.equal(ok.target, 'me@acme.com.dev');
  assert.equal(ok.url, DEV);
  assert.doesNotMatch(JSON.stringify(ok), /SECRET/);
  assert.equal(orgsFromList(list.result).length, 1, 'duplicates across lists are merged');

  const prod = check({ config, org: 'mine', sf: sf({ result: { records: [{ Id: '00D1', IsSandbox: false, OrganizationType: 'Unlimited Edition' }] } }) });
  assert.equal(prod.ok, false);
  assert.match(prod.problems.join(), /production org/);
  assert.equal(check({ config, org: 'mine', sf: sf(null) }).ok, false, 'a failed query blocks');

  calls.length = 0;
  const blocked = check({ config: { salesforce: { protectedOrgUrls: [DEV] } }, org: 'mine', sf: sf(null) });
  assert.equal(blocked.ok, false);
  assert.equal(calls.length, 1, 'a protected org is never queried');
  assert.throws(() => check({ config, org: 'x; rm -rf /', sf: sf(null) }), /not a valid org alias/);
});
