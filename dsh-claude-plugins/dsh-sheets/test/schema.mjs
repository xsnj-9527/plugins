/**
 * Guard: DSH rejects the WHOLE plugin when a tool schema lists a required name
 * that is missing from properties. Walk every input/output schema and check.
 */
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { SheetStore } from '../lib/store.js'
import { registerTools } from '../lib/tools.js'

const root = await mkdtemp(path.join(os.tmpdir(), 'schema-guard-'))
const defs = []
registerTools({ tools: { register: (d) => defs.push(d) }, get() {}, logger: { warn() {} } }, new SheetStore(root))
assert.ok(defs.length > 0, 'no tools registered')

let problems = []
function walk(schema, where) {
  if (schema === null || typeof schema !== 'object') return
  if (Array.isArray(schema)) return schema.forEach((item, i) => walk(item, `${where}[${i}]`))
  if (Array.isArray(schema.required)) {
    const props = schema.properties ?? {}
    for (const name of schema.required) if (!(name in props)) problems.push(`${where}: required "${name}" not in properties`)
  }
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'properties') for (const [name, sub] of Object.entries(value)) walk(sub, `${where}.${name}`)
    else if (key !== 'required' && key !== 'enum' && key !== 'default') walk(value, `${where}.${key}`)
  }
}
for (const def of defs) {
  assert.equal(typeof def.name, 'string')
  assert.ok(def.parameters, `${def.name}: parameters missing`)
  assert.ok(def.output?.schema, `${def.name}: output.schema missing`)
  walk(def.parameters, `${def.name}.parameters`)
  walk(def.output.schema, `${def.name}.output`)
}
assert.deepEqual(problems, [], problems.join('\n'))
console.log(`ok - ${defs.length} tool schemas valid (${defs.map((d) => d.name).join(', ')})`)
