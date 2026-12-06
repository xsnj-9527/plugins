/**
 * dsh-data: dashboard tools, the Web panel's local data route, and the
 * bundled skill that tells the model when to reach for a dashboard.
 */
import path from 'node:path'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DataStore } from './lib/store.js'
import { registerTools } from './lib/tools.js'

export const name = 'dsh-data'
export const inject = ['tools', 'webServer']

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = path.join(ROOT, 'skills', 'dsh-data')
export const STATE_PREFIX = '/plugins/dsh-data/state'
const MAX_BODY_BYTES = 4 * 1024 * 1024

const SKILL_DESCRIPTION =
  'Create and maintain dashboards: connect CSV/JSON/SQLite/HTTP or ingested rows, run queries, build certified KPI cards and charts (query shown behind every number), write a sourced data story, themes, auto-refresh, roll back, export a local HTML report or scrolling data story. Use when the user asks for a dashboard, 仪表盘, KPI, 数据故事, certified metrics, or to chart a table of numbers.'

export function apply(ctx) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const dataDir = process.env.DSH_DATA_DIR || path.join(home, 'dsh-data')
  const store = new DataStore(dataDir)
  registerTools(ctx, store)
  registerRoutes(ctx, store)
  registerSkill(ctx)
}

function registerRoutes(ctx, store) {
  const webServer = ctx.webServer ?? (typeof ctx.get === 'function' ? ctx.get('webServer') : undefined)
  if (typeof webServer?.register !== 'function') return
  ctx.effect(
    () => webServer.register({ kind: 'prefix', path: STATE_PREFIX, handler: createStateHandler(store) }),
    'data: state route',
  )
}

export function createStateHandler(store) {
  return async function handle(req, res) {
    const hostname = String(req.headers.host ?? '')
      .trim()
      .toLowerCase()
      .replace(/:\d+$/u, '')
      .replace(/^\[|\]$/gu, '')
    if (hostname !== '127.0.0.1' && hostname !== 'localhost' && hostname !== '::1') {
      return sendJson(res, 403, { error: 'loopback_only' })
    }

    const url = new URL(String(req.url ?? '/'), 'http://127.0.0.1')
    try {
      if (url.pathname === `${STATE_PREFIX}/dashboards`) {
        if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
        return sendJson(res, 200, { dashboards: await store.listDashboards() })
      }

      if (url.pathname === `${STATE_PREFIX}/dashboard`) {
        if (req.method === 'GET') {
          const id = url.searchParams.get('id') ?? ''
          const dashboard = await store.readDashboardFresh(id)
          return sendJson(res, 200, { ...dashboard, versions: await store.versions(id) })
        }
        return sendJson(res, 405, { error: 'method not allowed' })
      }

      if (url.pathname === `${STATE_PREFIX}/refresh`) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
        const parsed = await readJson(req)
        if (parsed.error) return sendJson(res, parsed.status, { error: parsed.error })
        const id = typeof parsed.dashboardId === 'string' ? parsed.dashboardId : ''
        if (id === '') return sendJson(res, 400, { error: 'dashboardId is required' })
        const dashboard = await store.refreshDashboard(id)
        return sendJson(res, 200, { ...dashboard, versions: await store.versions(id) })
      }

      if (url.pathname === `${STATE_PREFIX}/rollback`) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
        const parsed = await readJson(req)
        if (parsed.error) return sendJson(res, parsed.status, { error: parsed.error })
        const id = typeof parsed.dashboardId === 'string' ? parsed.dashboardId : ''
        if (id === '') return sendJson(res, 400, { error: 'dashboardId is required' })
        const dashboard = await store.rollback(id, parsed.version)
        return sendJson(res, 200, { ...dashboard, versions: await store.versions(id) })
      }

      return sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      const missing = error.code === 'ENOENT'
      return sendJson(res, missing ? 404 : 500, { error: missing ? 'dashboard not found' : String(error?.message ?? error) })
    }
  }
}

async function readJson(req) {
  const text = await readBody(req)
  if (text === null) return { error: 'body too large', status: 413 }
  try {
    return JSON.parse(text)
  } catch {
    return { error: 'invalid JSON', status: 400 }
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function registerSkill(ctx) {
  const skills = typeof ctx.get === 'function' ? ctx.get('skills') : undefined
  if (!skills) return
  let content
  try {
    content = readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8')
  } catch (error) {
    ctx.logger?.warn(`[data] bundled skill not loaded: ${error.message}`)
    return
  }
  try {
    skills.register({ name: 'dsh-data', description: SKILL_DESCRIPTION, content, resourceBase: { kind: 'directory', path: SKILL_DIR } })
  } catch (error) {
    ctx.logger?.warn(`[data] skill registration failed: ${error.message}`)
  }
}
