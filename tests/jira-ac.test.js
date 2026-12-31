'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractAcceptanceCriteria } = require('../mcp-servers/jira-mcp/adf');

test('acceptance criteria field can be configured by display name or field ID', () => {
  const fields = { customfield_10050: 'Given a user, when they save, then it works' };
  const names = { customfield_10050: 'Acceptance Criteria', summary: 'Summary' };

  const byName = extractAcceptanceCriteria('', fields, ['Acceptance Criteria'], names);
  assert.deepEqual(byName, [{ source: 'Acceptance Criteria (customfield_10050)', text: fields.customfield_10050 }]);

  const byId = extractAcceptanceCriteria('', fields, ['customfield_10050'], names);
  assert.deepEqual(byId, [{ source: 'customfield_10050', text: fields.customfield_10050 }]);

  const both = extractAcceptanceCriteria('', fields, ['customfield_10050', 'acceptance criteria'], names);
  assert.equal(both.length, 1);
});

test('falls back to the description when no configured field has a value', () => {
  const description = 'Intro\nAcceptance Criteria:\n1. Rating shows on account';
  const result = extractAcceptanceCriteria(description, {}, ['Acceptance Criteria'], {});
  assert.deepEqual(result, [{ source: 'description', text: '1. Rating shows on account' }]);
});
