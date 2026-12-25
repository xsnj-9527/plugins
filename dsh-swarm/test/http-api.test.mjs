import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { registerSwarmHttpApi } from '../src/host/http-api.js';
import { SwarmRuntime } from '../src/host/runtime.js';
import { SwarmStore } from '../src/host/store.js';
import { SwarmTelemetry } from '../src/host/telemetry.js';
import { resolveConfig } from '../src/shared/config.js';

function requestJson(baseUrl, method, reqPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      `${baseUrl}${reqPath}`,
      {
        method,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode, headers: res.headers, raw, json: safeJson(raw) });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function safeJson(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

test('HTTP API serves state, arm toggle, human post, and blocks unregistered screenshot paths', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-swarm-http-'));
  const store = new SwarmStore(dataDir);
  const telemetry = new SwarmTelemetry();
  const config = resolveConfig({ dataDir, autoMonitor: false });

  const coordAgent = {
    id: 'sess-root',
    status: 'idle',
    options: { provider: 'deepseek', model: 'deepseek-chat' },
    session: { id: 'sess-root', header: { id: 'sess-root', origin: 'user', cwd: dataDir } },
    ctx: { on: () => () => {} },
    model: { current: () => ({ provider: 'deepseek', model: 'deepseek-chat' }), select: () => {} },
    followup: () => {},
    steer: () => {},
  };

  let registeredHandler = null;
  const ctx = {
    agents: { get: (id) => (id === 'sess-root' ? coordAgent : undefined) },
    subagents: {},
    llm: { async listProviders() { return []; }, async listModels() { return []; } },
    webServer: {
      register(route) {
        registeredHandler = route.handler;
        return () => { registeredHandler = null; };
      },
    },
    get(k) { return this[k]; },
    on: () => () => {},
  };

  const runtime = new SwarmRuntime(ctx, store, telemetry, config, dataDir);
  const disposeApi = registerSwarmHttpApi(ctx, runtime, store, telemetry);

  const server = http.createServer((req, res) => {
    if (registeredHandler) void registeredHandler(req, res);
    else { res.statusCode = 404; res.end(); }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Arm toggle
    const armRes = await requestJson(baseUrl, 'POST', '/dsh-swarm/api/action', {
      sessionId: 'sess-root',
      action: 'arm',
      armed: true,
    });
    assert.equal(armRes.status, 200);
    assert.equal(armRes.json.armed, true);

    // 2. Activate & attach a valid screenshot
    const imgPath = path.join(dataDir, 'preview.png');
    fs.writeFileSync(imgPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const swarm = runtime.activateSwarm(coordAgent, { goal: 'UI 联调' });
    const post = store.appendPost(swarm, {
      author: 'coordinator',
      body: `验收截图\nScreenshot: ${imgPath} | 暗色面板`,
    });
    assert.equal(post.screenshots.length, 1);

    const stateRes = await requestJson(baseUrl, 'GET', '/dsh-swarm/api/state?sessionId=sess-root');
    assert.equal(stateRes.status, 200);
    assert.equal(stateRes.json.swarm.title, 'UI 联调');

    // 3. Registered screenshot returns image/png; arbitrary id returns 404
    const shotId = post.screenshots[0].id;
    const okShot = await requestJson(baseUrl, 'GET', `/dsh-swarm/api/screenshot?sessionId=sess-root&id=${encodeURIComponent(shotId)}`);
    assert.equal(okShot.status, 200);
    assert.equal(okShot.headers['content-type'], 'image/png');

    const badShot = await requestJson(baseUrl, 'GET', '/dsh-swarm/api/screenshot?sessionId=sess-root&id=../../secret');
    assert.equal(badShot.status, 404);
  } finally {
    disposeApi();
    await runtime.dispose();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
