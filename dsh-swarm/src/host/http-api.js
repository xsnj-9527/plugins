// @ts-check
/**
 * Host HTTP + SSE 接口（挂载于 `/dsh-swarm/api`）：
 * - GET  /dsh-swarm/api/state?sessionId=...
 * - GET  /dsh-swarm/api/events?sessionId=...        (SSE 实时流：snapshot / telemetry / arm)
 * - GET  /dsh-swarm/api/member?sessionId=...&name=...
 * - GET  /dsh-swarm/api/models
 * - GET  /dsh-swarm/api/screenshot?sessionId=...&id=...（仅允许读取已登记在 Swarm 截图列表中的图片，杜绝任意路径读取）
 * - POST /dsh-swarm/api/post                        (人类发帖并 @ 唤醒)
 * - POST /dsh-swarm/api/model                       (成员热切模型)
 * - POST /dsh-swarm/api/action                      (interrupt / kill / stop / clear / monitor / arm)
 */

import fs from 'node:fs';
import path from 'node:path';

const API_PREFIX = '/dsh-swarm/api';
const MAX_BODY_BYTES = 256 * 1024;
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw new Error('Request body too large.');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Request body must be a JSON object.');
  }
  return parsed;
}

/**
 * 挂载 Swarm HTTP + SSE 路由，返回清理函数。
 * @param {any} webCtx
 * @param {import('./runtime.js').SwarmRuntime} runtime
 * @param {import('./store.js').SwarmStore} store
 * @param {import('./telemetry.js').SwarmTelemetry} telemetry
 */
export function registerSwarmHttpApi(webCtx, runtime, store, telemetry) {
  if (typeof webCtx?.webServer?.register !== 'function') return () => {};

  /** @type {Set<{ sessionId: string, res: any, heartbeat: any }>} */
  const sseClients = new Set();

  const writeSse = (client, data) => {
    try {
      client.res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch {
      closeClient(client);
    }
  };

  const closeClient = (client) => {
    if (!sseClients.has(client)) return;
    sseClients.delete(client);
    clearInterval(client.heartbeat);
    try { client.res.end(); } catch {}
  };

  const resolveForSession = (sessionId) => {
    const hit = store.resolveBySessionId(sessionId);
    return {
      swarm: hit ? store.snapshotOf(hit.swarm) : null,
      rootSessionId: hit?.swarm?.rootSessionId || sessionId,
      viewingMember: hit?.memberName || null,
      armed: runtime.isSessionArmed(sessionId),
    };
  };

  const unsubStore = store.subscribe((swarm) => {
    for (const client of [...sseClients]) {
      const hit = store.resolveBySessionId(client.sessionId);
      if (!hit || hit.swarm.rootSessionId !== swarm.rootSessionId) continue;
      writeSse(client, {
        type: 'snapshot',
        swarm: store.snapshotOf(swarm),
        viewingMember: hit.memberName,
        armed: runtime.isSessionArmed(client.sessionId),
      });
    }
  });

  const unsubTelemetry = telemetry.subscribe((payload) => {
    for (const client of [...sseClients]) {
      const hit = store.resolveBySessionId(client.sessionId);
      if (!hit || hit.swarm.rootSessionId !== payload.rootSessionId) continue;
      writeSse(client, payload);
    }
  });

  const unsubArm = runtime.subscribeArmed((sessionId, armed) => {
    for (const client of [...sseClients]) {
      if (client.sessionId === sessionId) {
        writeSse(client, { type: 'arm', armed });
      }
    }
  });

  const disposeRoute = webCtx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    auth: 'required',
    handler: async (req, res) => {
      try {
        const url = new URL(req.url || '/', 'https://localhost');
        const subPath = url.pathname.slice(API_PREFIX.length) || '/';
        const method = String(req.method || 'GET').toUpperCase();

        if (method === 'GET' && subPath === '/state') {
          const sessionId = url.searchParams.get('sessionId') || '';
          const payload = resolveForSession(sessionId);
          sendJson(res, 200, { ok: true, ...payload });
          return;
        }

        if (method === 'GET' && subPath === '/models') {
          const models = await runtime.listModels();
          sendJson(res, 200, { ok: true, models });
          return;
        }

        if (method === 'GET' && subPath === '/member') {
          const sessionId = url.searchParams.get('sessionId') || '';
          const name = url.searchParams.get('name') || '';
          const hit = store.resolveBySessionId(sessionId);
          const member = hit?.swarm?.members?.[name];
          if (!member) {
            sendJson(res, 404, { ok: false, error: 'Member not found.' });
            return;
          }
          const detail = telemetry.getMemberDetail(member.sessionId);
          sendJson(res, 200, {
            ok: true,
            member: {
              name: member.name,
              role: member.role,
              sessionId: member.sessionId,
              parentSessionId: member.parentSessionId || hit.swarm.rootSessionId,
              status: member.status,
              provider: member.provider,
              model: member.model,
              workspaceMode: member.workspaceMode,
              workspacePath: member.workspacePath,
              branchName: member.branchName,
              brief: member.brief,
            },
            ...detail,
          });
          return;
        }

        if (method === 'GET' && subPath === '/screenshot') {
          const sessionId = url.searchParams.get('sessionId') || '';
          const shotId = url.searchParams.get('id') || '';
          const hit = store.resolveBySessionId(sessionId);
          const shot = hit?.swarm?.screenshots?.find((s) => s.id === shotId);
          if (!shot || !shot.path || !fs.existsSync(shot.path)) {
            sendJson(res, 404, { ok: false, error: 'Screenshot not found.' });
            return;
          }
          const ext = path.extname(shot.path).toLowerCase();
          const mime = MIME_BY_EXT[ext];
          if (!mime) {
            sendJson(res, 400, { ok: false, error: 'Unsupported screenshot format.' });
            return;
          }
          const bytes = fs.readFileSync(shot.path);
          res.writeHead(200, {
            'Content-Type': mime,
            'Content-Length': String(bytes.length),
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(bytes);
          return;
        }

        if (method === 'GET' && subPath === '/events') {
          const sessionId = url.searchParams.get('sessionId') || '';
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
          const client = {
            sessionId,
            res,
            heartbeat: setInterval(() => {
              try { res.write(': keepalive\n\n'); } catch { closeClient(client); }
            }, 25_000),
          };
          client.heartbeat.unref?.();
          sseClients.add(client);
          req.on('close', () => closeClient(client));
          const init = resolveForSession(sessionId);
          writeSse(client, { type: 'snapshot', ...init });
          return;
        }

        if (method === 'POST' && subPath === '/post') {
          const body = await readJsonBody(req);
          const hit = store.resolveBySessionId(body.sessionId || '');
          const rootId = hit?.swarm?.rootSessionId || body.sessionId;
          const resPost = await runtime.postHumanMessage(rootId, String(body.message || ''));
          sendJson(res, 200, { ok: true, ...resPost });
          return;
        }

        if (method === 'POST' && subPath === '/model') {
          const body = await readJsonBody(req);
          const hit = store.resolveBySessionId(body.sessionId || '');
          const rootId = hit?.swarm?.rootSessionId || body.sessionId;
          const resSwitch = await runtime.switchModel(null, rootId, body.name, body.model, { isUserAction: true });
          sendJson(res, 200, { ok: true, ...resSwitch });
          return;
        }

        if (method === 'POST' && subPath === '/action') {
          const body = await readJsonBody(req);
          const sessionId = String(body.sessionId || '');
          const action = String(body.action || '');
          const hit = store.resolveBySessionId(sessionId);
          const rootId = hit?.swarm?.rootSessionId || sessionId;

          if (action === 'arm') {
            const armed = runtime.setSessionArmed(sessionId, Boolean(body.armed));
            sendJson(res, 200, { ok: true, armed });
            return;
          }
          if (action === 'interrupt') {
            runtime.interruptMember(rootId, String(body.name || ''));
            sendJson(res, 200, { ok: true });
            return;
          }
          if (action === 'kill') {
            const killed = await runtime.killMembers(null, rootId, String(body.name || ''), { isUserAction: true });
            sendJson(res, 200, { ok: true, killed });
            return;
          }
          if (action === 'monitor') {
            const swarm = store.loadIfExists(rootId);
            if (!swarm) {
              sendJson(res, 404, { ok: false, error: 'No Swarm found.' });
              return;
            }
            store.setMonitorEnabled(swarm, Boolean(body.enabled));
            sendJson(res, 200, { ok: true, monitorEnabled: swarm.monitorEnabled });
            return;
          }
          if (action === 'stop') {
            const out = await runtime.stopSwarm(rootId);
            sendJson(res, 200, { ok: true, ...out });
            return;
          }
          if (action === 'clear') {
            const out = await runtime.clearSwarm(rootId);
            sendJson(res, 200, { ok: true, ...out });
            return;
          }

          sendJson(res, 400, { ok: false, error: `Unknown action "${action}".` });
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Not found.' });
      } catch (err) {
        if (!res.headersSent) {
          sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
      }
    },
  });

  return () => {
    unsubStore();
    unsubTelemetry();
    unsubArm();
    for (const c of [...sseClients]) closeClient(c);
    try { disposeRoute(); } catch {}
  };
}
