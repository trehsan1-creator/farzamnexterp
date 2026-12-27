import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const frontend = resolve(root, 'frontend')
const local = 'http://127.0.0.1:5173'
const exitCodes = { PASS: 0, FAIL: 1, BLOCKED: 2 }
const pass = { status: 'PASS' }
const fail = reason => ({ status: 'FAIL', reason })
const blocked = reason => ({ status: 'BLOCKED', reason })

function command(executable, args, cwd, timeout, { blockedExit = false } = {}) {
  return new Promise(resolveResult => {
    const signal = AbortSignal.timeout(timeout)
    const child = spawn(executable, args, { cwd, signal, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let output = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', chunk => { output = (output + chunk).slice(-20000) })
    child.stderr.on('data', chunk => { output = (output + chunk).slice(-20000) })
    let startupError
    child.on('error', error => { startupError = error })
    child.on('close', code => {
      if ((signal.aborted || code !== 0) && output.trim()) process.stderr.write(output)
      if (signal.aborted) resolveResult(fail('timed out'))
      else if (startupError) resolveResult(blocked('required command unavailable'))
      else if (code === 0) resolveResult(pass)
      else if (blockedExit && code === 2) resolveResult(blocked('Playwright or Chromium unavailable'))
      else resolveResult(fail(Number.isInteger(code) ? `exit ${code}` : 'process terminated'))
    })
  })
}

function nodeScript(script, args = [], timeout = 60_000, options) {
  const file = resolve(frontend, script)
  if (!existsSync(file)) return blocked('required script or local dependency missing')
  return command(process.execPath, [file, ...args], frontend, timeout, options)
}

async function localGet(path, verify) {
  try {
    const response = await fetch(local + path, { signal: AbortSignal.timeout(5_000), redirect: 'manual' })
    if (response.status !== 200) return fail(`HTTP ${response.status}`)
    return await verify(response) ? pass : fail('unexpected response')
  } catch {
    return blocked('local endpoint unavailable or timed out')
  }
}

const htmlPage = response => response.headers.get('content-type')?.includes('text/html')

function checkStructure() {
  const required = [
    'AGENTS.md', 'README.md', 'compose.local.yaml', 'docs/HANDOFF.md',
    'frontend/package.json', 'frontend/package-lock.json', 'frontend/index.html',
    'frontend/src/main.ts', 'frontend/vite.config.ts',
    'frontend/scripts/auth-regression.test.mjs', 'frontend/scripts/verify-foundation.mjs'
  ]
  const missing = required.filter(file => !existsSync(resolve(root, file)))
  return missing.length ? fail(`missing ${missing.join(', ')}`) : pass
}

const quickChecks = [
  ['Project structure', checkStructure],
  ['Git whitespace', () => command('git', ['diff', '--check'], root, 15_000)],
  ['Typecheck', () => nodeScript('node_modules/vue-tsc/bin/vue-tsc.js', ['-p', './tsconfig.app.json'])],
  ['Regression tests', () => command(process.execPath, [
    '--test', 'scripts/auth-regression.test.mjs', 'scripts/localization.test.mjs', 'scripts/customer-regression.test.mjs',
    'scripts/item-regression.test.mjs', 'scripts/purchase-regression.test.mjs', 'scripts/inventory-regression.test.mjs',
    'scripts/sales-regression.test.mjs', 'scripts/treasury-regression.test.mjs', 'scripts/accounting-regression.test.mjs',
    'scripts/contract-regression.test.mjs', 'scripts/hr-regression.test.mjs', 'scripts/dashboard-regression.test.mjs',
    'scripts/settings-regression.test.mjs', resolve(root, 'scripts/check.test.mjs')
  ], frontend, 60_000)]
]

const fullChecks = [
  ['Production build', () => nodeScript('node_modules/vite/bin/vite.js', ['build'], 120_000)],
  ['Local HTTP /', () => localGet('/', htmlPage)],
  ['Local HTTP /login', () => localGet('/login', htmlPage)],
  ['Frappe API ping', () => localGet('/api/method/ping', async response => {
    const payload = await response.json().catch(() => null)
    return payload?.message === 'pong'
  })],
  ['Foundation', async results => {
    if (['Local HTTP /', 'Local HTTP /login', 'Frappe API ping'].some(name => results.get(name)?.status !== 'PASS')) {
      return blocked('local HTTP and Frappe ping must pass')
    }
    const font = resolve(frontend, 'public/brand/fonts/Peyda-Regular.woff2')
    if (!existsSync(font)) return blocked('local Peyda font missing')
    const options = { blockedExit: true }
    const prerequisites = await nodeScript('scripts/verify-foundation.mjs', ['--check-prerequisites'], 15_000, options)
    if (prerequisites.status !== 'PASS') return prerequisites
    return nodeScript('scripts/verify-foundation.mjs', ['--read-only'], 150_000, options)
  }]
]

export async function runChecks(checks, write = console.log) {
  const results = new Map()
  for (const [name, run] of checks) {
    const start = performance.now()
    let result
    try {
      result = await run(results)
    } catch {
      result = fail('unexpected check error')
    }
    results.set(name, result)
    const seconds = ((performance.now() - start) / 1000).toFixed(2)
    write(`${result.status} ${name} (${seconds}s)${result.reason ? ` — ${result.reason}` : ''}`)
  }
  const statuses = [...results.values()].map(result => result.status)
  const overall = statuses.includes('FAIL') ? 'FAIL' : statuses.includes('BLOCKED') ? 'BLOCKED' : 'PASS'
  write(`${overall} overall`)
  return exitCodes[overall]
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, ...extra] = process.argv.slice(2)
  if (extra.length || !['--quick', '--full'].includes(mode)) {
    console.log('FAIL usage: node scripts/check.mjs --quick | --full')
    process.exitCode = exitCodes.FAIL
  } else {
    process.exitCode = await runChecks(mode === '--full' ? [...quickChecks, ...fullChecks] : quickChecks)
  }
}
