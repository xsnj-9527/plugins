/**
 * dsh-whiteboards: model tools, the Web panel's local data route, and an
 * embedded skill for turning conversation into structured boards stored under
 * $DSH_HOME.
 */
import path from 'node:path'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { BoardStore } from './lib/store.js'
import { registerTools } from './lib/tools.js'
import { computeGeometry, svgNode } from './lib/geometry.js'

export const name = 'whiteboards'
export const inject = ['tools', 'webServer']

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = path.join(ROOT, 'skills', 'dsh-whiteboards')
export const STATE_PREFIX = '/plugins/dsh-whiteboards/state'
const MAX_BODY_BYTES = 1024 * 1024

const SKILL_DESCRIPTION =
  'Build and maintain an interactive whiteboard from a spoken plan, brainstorm, retro or project sketch: sticky notes, theme groups, timelines, action items and relations, exported as Markdown, a slide outline, or a self-contained HTML board. Use whenever the user asks for a whiteboard, plan board, brainstorming board, retro board, or wants a plan turned into cards.'

/**
 * Register tools, the Web panel's data route, and the bundled skill when the
 * profile provides the matching services.
 * @param ctx - plugin context carrying tools, and optionally webServer/skills.
 */
export function apply(ctx) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const dataDir = process.env.DSH_WHITEBOARDS_DIR || path.join(home, 'dsh-whiteboards')
  const store = new BoardStore(dataDir)
  registerTools(ctx, store)
  registerRoutes(ctx, store)
  registerSkill(ctx)
}

function registerRoutes(ctx, store) {
  const webServer = ctx.webServer ?? (typeof ctx.get === 'function' ? ctx.get('webServer') : undefined)
  if (typeof webServer?.register !== 'function') return
  ctx.effect(
    () => webServer.register({ kind: 'prefix', path: STATE_PREFIX, handler: createStateHandler(store) }),
    'whiteboards: state route',
  )
}

/**
 * Local-only JSON endpoint for the sidebar panel. Kept off the network: a
 * non-loopback Host header is refused before any work happens.
 * @param store - board storage to read and write.
 */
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
      if (url.pathname === `${STATE_PREFIX}/boards`) {
        if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
        return sendJson(res, 200, { boards: await store.list() })
      }

      if (url.pathname === `${STATE_PREFIX}/board`) {
        if (req.method === 'GET') {
          const id = url.searchParams.get('id') ?? ''
          return sendJson(res, 200, await withPanel(store, await store.read(id)))
        }
        if (req.method === 'POST') {
          const text = await readBody(req)
          if (text === null) return sendJson(res, 413, { error: 'body too large' })
          let parsed
          try {
            parsed = JSON.parse(text)
          } catch {
            return sendJson(res, 400, { error: 'invalid JSON' })
          }
          const id = typeof parsed?.boardId === 'string' ? parsed.boardId : ''
          if (id === '') return sendJson(res, 400, { error: 'boardId is required' })
          return sendJson(res, 200, await withPanel(store, await store.replace(id, parsed.board)))
        }
        return sendJson(res, 405, { error: 'method not allowed' })
      }

      if (url.pathname === `${STATE_PREFIX}/rollback` || url.pathname === `${STATE_PREFIX}/selection`) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
        const text = await readBody(req)
        if (text === null) return sendJson(res, 413, { error: 'body too large' })
        let parsed
        try {
          parsed = JSON.parse(text)
        } catch {
          return sendJson(res, 400, { error: 'invalid JSON' })
        }
        const id = typeof parsed?.boardId === 'string' ? parsed.boardId : ''
        if (id === '') return sendJson(res, 400, { error: 'boardId is required' })
        if (url.pathname.endsWith('/selection')) return sendJson(res, 200, await store.setSelection(id, parsed))
        return sendJson(res, 200, await withPanel(store, await store.rollback(id, parsed.version)))
      }

      return sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      const missing = error.code === 'ENOENT'
      return sendJson(res, missing ? 404 : 500, { error: missing ? 'board not found' : String(error?.message ?? error) })
    }
  }
}

/** Panel payload: the board plus drawn geometry and its version list. */
async function withPanel(store, board) {
  const geometry = computeGeometry(board)
  const byId = new Map(board.nodes.map((node) => [node.id, node]))
  for (const [id, box] of Object.entries(geometry.nodes)) {
    box.ox = box.x
    box.oy = box.y
    box.svg = svgNode(byId.get(id), box)
  }
  return { ...board, geometry, versions: await store.versions(board.id) }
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
    ctx.logger?.warn(`[whiteboards] bundled skill not loaded: ${error.message}`)
    return
  }
  try {
    skills.register({ name: 'dsh-whiteboards', description: SKILL_DESCRIPTION, content, resourceBase: { kind: 'directory', path: SKILL_DIR } })
  } catch (error) {
    ctx.logger?.warn(`[whiteboards] skill registration failed: ${error.message}`)
  }
}
