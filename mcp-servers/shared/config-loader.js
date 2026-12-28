/**
 * Loads sdlc.config.json and optional git-ignored .env file without overriding
 * explicit environment variables injected by VS Code or the OS shell.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

function parseDotEnv(content) {
  const vars = {};
  const lines = content.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) vars[key] = val;
  }
  return vars;
}

function findFileUpwards(startDir, fileName, maxDepth = 6) {
  let dir = path.resolve(startDir);
  for (let i = 0; i <= maxDepth; i++) {
    const candidate = path.join(dir, fileName);
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function loadDotEnv(baseDir) {
  const envPath = findFileUpwards(baseDir, '.env');
  if (!envPath) return null;
  try {
    const parsed = parseDotEnv(fs.readFileSync(envPath, 'utf8'));
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined || process.env[k] === '') {
        process.env[k] = v;
      }
    }
    return envPath;
  } catch {
    return null;
  }
}

function loadSdlcConfig(startDir = process.cwd()) {
  const explicit = process.env.SDLC_CONFIG_PATH;
  let configPath = null;
  if (explicit && fs.existsSync(explicit)) {
    configPath = path.resolve(explicit);
  } else {
    configPath = findFileUpwards(startDir, 'sdlc.config.json');
  }

  const projectRoot = configPath ? path.dirname(configPath) : path.resolve(startDir);
  const envPath = loadDotEnv(projectRoot);

  let config = {};
  if (configPath) {
    const raw = fs.readFileSync(configPath, 'utf8');
    config = JSON.parse(raw);
  }
  return { config, configPath, projectRoot, envPath };
}

function envOr(name, fallback = '') {
  const v = process.env[name];
  return v !== undefined && v !== '' ? v : fallback;
}

module.exports = { loadSdlcConfig, loadDotEnv, parseDotEnv, envOr };
