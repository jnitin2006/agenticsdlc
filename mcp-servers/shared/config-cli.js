#!/usr/bin/env node
/**
 * Command-line helper for sdlc.config.json, used by the PowerShell / Python scripts so they read the
 * config exactly like the MCP servers do (old key names upgraded, defaults applied).
 *
 *   node mcp-servers/shared/config-cli.js resolve [file]          -> JSON { configPath, usedOldNames, config, pipeline }
 *   node mcp-servers/shared/config-cli.js validate [file ...]     -> plain-language problems; exit code 1 if any
 *   node mcp-servers/shared/config-cli.js upgrade [--write] [file] -> config with the new (version 3) key names
 *
 * [file] defaults to the sdlc.config.json found from the current folder (or SDLC_CONFIG_PATH).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadSdlcConfig } = require('./config-loader');
const { upgradeConfig } = require('./config-model');
const { validateConfig } = require('./config-validate');
const { normalizePipeline } = require('../git-mcp/pipeline');

const CURRENT_VERSION = '3.0.0';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function defaultConfigPath() {
  const { configPath } = loadSdlcConfig();
  if (!configPath) throw new Error('sdlc.config.json not found (set SDLC_CONFIG_PATH or run inside the repo).');
  return configPath;
}

/** Puts the sections in the documented order so upgraded files read top-down. */
function ordered(config) {
  const order = ['$schema', 'version', 'project', 'branches', 'environments', 'salesforce', 'git', 'jira', 'workflow'];
  const out = {};
  for (const k of order) if (config[k] !== undefined) out[k] = config[k];
  for (const [k, v] of Object.entries(config)) if (!(k in out)) out[k] = v;
  return out;
}

function main(argv) {
  const [command, ...rest] = argv;
  const write = rest.includes('--write');
  const files = rest.filter((a) => a !== '--write');

  if (command === 'resolve') {
    const file = path.resolve(files[0] || defaultConfigPath());
    const { config, usedOldNames, problems } = upgradeConfig(readJson(file));
    if (problems.length) throw new Error(problems.join('; '));
    const pipeline = normalizePipeline(config);
    process.stdout.write(`${JSON.stringify({ configPath: file, usedOldNames, config, pipeline })}\n`);
    return 0;
  }

  if (command === 'validate') {
    const targets = files.length ? files : [defaultConfigPath()];
    let failed = 0;
    for (const f of targets) {
      const rel = path.relative(process.cwd(), path.resolve(f)) || f;
      let result;
      try {
        result = validateConfig(readJson(f));
      } catch (e) {
        result = { errors: [`cannot read JSON: ${e.message}`], warnings: [] };
      }
      for (const w of result.warnings) process.stdout.write(`WARN  ${rel}: ${w}\n`);
      for (const e of result.errors) process.stdout.write(`ERROR ${rel}: ${e}\n`);
      if (result.errors.length) failed += 1;
      else process.stdout.write(`OK    ${rel}\n`);
    }
    return failed ? 1 : 0;
  }

  if (command === 'upgrade') {
    const file = path.resolve(files[0] || defaultConfigPath());
    const { config, problems } = upgradeConfig(readJson(file));
    if (problems.length) throw new Error(problems.join('; '));
    config.version = CURRENT_VERSION;
    const text = `${JSON.stringify(ordered(config), null, 2)}\n`;
    if (write) {
      fs.writeFileSync(file, text, 'utf8');
      process.stdout.write(`Upgraded ${file} to version ${CURRENT_VERSION}.\n`);
    } else {
      process.stdout.write(text);
    }
    return 0;
  }

  process.stderr.write('Usage: config-cli.js resolve [file] | validate [file ...] | upgrade [--write] [file]\n');
  return 2;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`ERROR: ${e.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { main, CURRENT_VERSION };
