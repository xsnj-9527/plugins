/**
 * dsh-sheets: spreadsheet tools, the Web panel's local data route, and the
 * bundled skill that tells the model when to reach for a sheet.
 */
import path from 'node:path'
import os from 'node:os'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SheetStore } from './lib/store.js'
import { registerTools } from './lib/tools.js'
import { computeWorkbook } from './lib/formula.js'

export const name = 'sheets'
export const inject = ['tools', 'webServer']

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = path.join(ROOT, 'skills', 'dsh-sheets')
export const STATE_PREFIX = '/plugins/dsh-sheets/state'
const MAX_BODY_BYTES = 4 * 1024 * 1024

const SKILL_DESCRIPTION =
  'Create and maintain spreadsheets: multi-sheet workbooks with formulas (100+ Excel-compatible functions), formatting, conditional formatting, dropdowns, checkboxes, comments, charts, CSV/xlsx import, tracked cell changes, version restore and .xlsx/CSV/HTML export. Use whenever the user asks for a table with numbers, a tracker, budget, roster, plan, or wants cells edited with formulas.'

export function apply(ctx) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const dataDir = process.env.DSH_SHEETS_DIR || path.join(home, 'dsh-sheets')
  const store = new SheetStore(dataDir)
  registerTools(ctx, store)
  registerRoutes(ctx, store)
  registerSkill(ctx)
}

function registerRoutes(ctx, store) {
  const webServer = ctx.webServer ?? (typeof ctx.get === 'function' ? ctx.get('webServer') : undefined)
  if (typeof webServer?.register !== 'function') return
  ctx.effect(
    () => webServer.register({ kind: 'prefix', path: STATE_PREFIX, handler: createStateHandler(store) }),
    'sheets: state route',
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
      if (url.pathname === `${STATE_PREFIX}/sheets`) {
        if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
        const documents = await store.list()
        return sendJson(res, 200, {
          documents: documents.map((item) => ({ sheetDocId: item.sheetId, title: item.title, version: item.version, counts: item.counts })),
        })
      }

      if (url.pathname === `${STATE_PREFIX}/sheet`) {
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
          const id = typeof parsed?.sheetDocId === 'string' ? parsed.sheetDocId : ''
          if (id === '') return sendJson(res, 400, { error: 'sheetDocId is required' })
          const document = await store.replace(id, parsed.sheet)
          return sendJson(res, 200, { ...(await withPanel(store, document)), changed: recentChanges(document) })
        }
        return sendJson(res, 405, { error: 'method not allowed' })
      }

      if (url.pathname === `${STATE_PREFIX}/selection`) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
        const text = await readBody(req)
        if (text === null) return sendJson(res, 413, { error: 'body too large' })
        let parsed
        try {
          parsed = JSON.parse(text)
        } catch {
          return sendJson(res, 400, { error: 'invalid JSON' })
        }
        const id = typeof parsed?.sheetDocId === 'string' ? parsed.sheetDocId : ''
        if (id === '') return sendJson(res, 400, { error: 'sheetDocId is required' })
        return sendJson(res, 200, await store.setSelection(id, parsed))
      }

      if (url.pathname === `${STATE_PREFIX}/rollback`) {
        if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
        const text = await readBody(req)
        if (text === null) return sendJson(res, 413, { error: 'body too large' })
        let parsed
        try {
          parsed = JSON.parse(text)
        } catch {
          return sendJson(res, 400, { error: 'invalid JSON' })
        }
        const id = typeof parsed?.sheetDocId === 'string' ? parsed.sheetDocId : ''
        if (id === '') return sendJson(res, 400, { error: 'sheetDocId is required' })
        const document = await store.rollback(id, parsed.version)
        return sendJson(res, 200, { ...(await withPanel(store, document)), changed: recentChanges(document) })
      }

      return sendJson(res, 404, { error: 'not found' })
    } catch (error) {
      const missing = error.code === 'ENOENT'
      return sendJson(res, missing ? 404 : 500, { error: missing ? 'sheet not found' : String(error?.message ?? error) })
    }
  }
}

/** Attach computed display values so the browser never re-implements formulas. */
function withValues(document) {
  return { ...document, values: computeWorkbook(document) }
}

async function withPanel(store, document) {
  return { ...withValues(document), versions: await store.versions(document.id) }
}

function recentChanges(document) {
  const batch = document.changes?.[0]
  return batch ? batch.cells.map((cell) => `${cell.sheet}!${cell.ref}`) : []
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
    ctx.logger?.warn(`[sheets] bundled skill not loaded: ${error.message}`)
    return
  }
  try {
    skills.register({ name: 'dsh-sheets', description: SKILL_DESCRIPTION, content, resourceBase: { kind: 'directory', path: SKILL_DIR } })
  } catch (error) {
    ctx.logger?.warn(`[sheets] skill registration failed: ${error.message}`)
  }
}
