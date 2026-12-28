/**
 * Minimal, zero-dependency MCP stdio JSON-RPC 2.0 server runtime.
 * Follows MCP stdio transport specification: newline-delimited JSON messages
 * on stdin/stdout, diagnostic logging strictly on stderr.
 */
'use strict';

const readline = require('node:readline');

const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
];

function redactSecrets(text, extraSecrets = []) {
  if (typeof text !== 'string') return String(text ?? '');
  let out = text;
  const envSecretKeys = Object.keys(process.env).filter((k) =>
    /(TOKEN|PASSWORD|SECRET|API_KEY|PAT)/i.test(k)
  );
  const values = [
    ...extraSecrets,
    ...envSecretKeys.map((k) => process.env[k]),
  ].filter((v) => v && String(v).length >= 6);

  for (const val of values) {
    out = out.split(String(val)).join('***REDACTED***');
  }
  // Redact common Authorization / token URL patterns
  out = out.replace(/(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 ***REDACTED***');
  out = out.replace(/(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, '$1***:***@');
  return out;
}

class McpServer {
  constructor({ name, version, description = '' }) {
    this.name = name;
    this.version = version;
    this.description = description;
    this.tools = new Map();
    this.initialized = false;
  }

  registerTool(definition, handler) {
    if (!definition || !definition.name || !definition.inputSchema) {
      throw new Error(`Invalid tool definition: ${JSON.stringify(definition)}`);
    }
    this.tools.set(definition.name, { definition, handler });
  }

  log(level, message) {
    const safe = redactSecrets(message);
    process.stderr.write(`[${this.name}] [${level}] ${safe}\n`);
  }

  send(payload) {
    process.stdout.write(`${JSON.stringify(payload)}\n`);
  }

  sendResult(id, result) {
    this.send({ jsonrpc: '2.0', id, result });
  }

  sendError(id, code, message, data) {
    const err = { code, message: redactSecrets(message) };
    if (data !== undefined) err.data = data;
    this.send({ jsonrpc: '2.0', id, error: err });
  }

  async handleMessage(msg) {
    if (!msg || msg.jsonrpc !== '2.0') {
      if (msg && msg.id !== undefined) {
        this.sendError(msg.id, -32600, 'Invalid JSON-RPC 2.0 request');
      }
      return;
    }

    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;

    try {
      switch (method) {
        case 'initialize': {
          const requestedVersion = params?.protocolVersion;
          const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
            ? requestedVersion
            : SUPPORTED_PROTOCOL_VERSIONS[SUPPORTED_PROTOCOL_VERSIONS.length - 1];
          this.sendResult(id, {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: this.name,
              version: this.version,
            },
          });
          return;
        }
        case 'notifications/initialized': {
          this.initialized = true;
          return;
        }
        case 'notifications/cancelled': {
          return;
        }
        case 'ping': {
          if (!isNotification) this.sendResult(id, {});
          return;
        }
        case 'tools/list': {
          const tools = Array.from(this.tools.values()).map((t) => t.definition);
          this.sendResult(id, { tools });
          return;
        }
        case 'tools/call': {
          const toolName = params?.name;
          const args = params?.arguments || {};
          const entry = this.tools.get(toolName);
          if (!entry) {
            this.sendError(id, -32602, `Unknown tool: ${toolName}`);
            return;
          }
          try {
            const output = await entry.handler(args);
            const text =
              typeof output === 'string'
                ? output
                : JSON.stringify(output, null, 2);
            this.sendResult(id, {
              content: [{ type: 'text', text: redactSecrets(text) }],
              isError: false,
            });
          } catch (toolErr) {
            const message = redactSecrets(toolErr?.message || String(toolErr));
            this.log('error', `Tool ${toolName} failed: ${message}`);
            this.sendResult(id, {
              content: [{ type: 'text', text: `ERROR: ${message}` }],
              isError: true,
            });
          }
          return;
        }
        default: {
          if (!isNotification) {
            this.sendError(id, -32601, `Method not found: ${method}`);
          }
          return;
        }
      }
    } catch (err) {
      this.log('error', `Unhandled error in ${method}: ${err?.stack || err}`);
      if (!isNotification) {
        this.sendError(id, -32603, err?.message || 'Internal server error');
      }
    }
  }

  start() {
    this.log('info', `Starting ${this.name} v${this.version} (stdio)`);
    const rl = readline.createInterface({
      input: process.stdin,
      crlfDelay: Infinity,
    });

    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch (e) {
        this.sendError(null, -32700, `Parse error: ${e.message}`);
        return;
      }
      Promise.resolve(this.handleMessage(parsed)).catch((err) => {
        this.log('error', `Async dispatch error: ${err?.message || err}`);
      });
    });

    rl.on('close', () => {
      this.log('info', 'stdin closed, shutting down.');
      process.exit(0);
    });

    process.on('SIGINT', () => process.exit(0));
    process.on('SIGTERM', () => process.exit(0));
  }
}

module.exports = { McpServer, redactSecrets };
