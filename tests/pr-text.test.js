'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseRemoteUrl, buildManualPrUrl, createPullRequest } = require('../mcp-servers/git-mcp/providers');

const ROOT = path.join(__dirname, '..');
const PR = { title: 'CRM-123: Show a rating on each account', body: '## In plain English\n- What & why', sourceBranch: 'feature/CRM-123-show-account-rating', targetBranch: 'qa' };

test('GitHub PR template stays identical to templates/pull-request.md', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(read('.github/pull_request_template.md'), read('templates/pull-request.md'));
});

test('manual PR link pre-fills title and description where the host supports it', () => {
  const gh = buildManualPrUrl('github', parseRemoteUrl('https://github.com/acme/crm.git'), PR);
  assert.equal(gh.prefilled, 'title and description');
  const u = new URL(gh.url);
  assert.equal(u.pathname, '/acme/crm/compare/qa...feature/CRM-123-show-account-rating');
  assert.equal(u.searchParams.get('title'), PR.title);
  assert.equal(u.searchParams.get('body'), PR.body);

  const gl = new URL(buildManualPrUrl('gitlab', parseRemoteUrl('git@gitlab.com:acme/crm.git'), PR).url);
  assert.equal(gl.searchParams.get('merge_request[description]'), PR.body);

  const long = buildManualPrUrl('github', parseRemoteUrl('https://github.com/acme/crm'), { ...PR, body: 'x'.repeat(10000) });
  assert.match(long.prefilled, /title only/);
  assert.equal(new URL(long.url).searchParams.get('body'), null);

  assert.equal(buildManualPrUrl('generic', parseRemoteUrl('https://git.example.com/acme/crm'), PR), null);
});

test('without GIT_TOKEN, createPullRequest returns the link plus the full title and description', async () => {
  const res = await createPullRequest({ provider: 'github', parsed: parseRemoteUrl('https://github.com/acme/crm.git'), token: '', ...PR });
  assert.equal(res.created, false);
  assert.match(res.openPrUrl, /^https:\/\/github\.com\/acme\/crm\/compare\//);
  assert.equal(res.pullRequest.title, PR.title);
  assert.equal(res.pullRequest.body, PR.body);
});