import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const checkUrl = new URL('./check.mjs', import.meta.url)

for (const [statuses, exit, overall] of [
  [['PASS'], 0, 'PASS'],
  [['PASS', 'BLOCKED'], 2, 'BLOCKED'],
  [['BLOCKED', 'FAIL', 'PASS'], 1, 'FAIL']
]) {
  test(`Quality checks report ${overall} and exit with ${exit}`, () => {
    const source = `
      import { runChecks } from ${JSON.stringify(checkUrl.href)}
      const statuses = ${JSON.stringify(statuses)}
      process.exitCode = await runChecks(statuses.map((status, i) => [
        'sample ' + i, () => ({ status })
      ]))
    `
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', source], {
      cwd: tmpdir(), encoding: 'utf8', timeout: 10_000
    })
    assert.equal(result.status, exit, result.stderr)
    const lines = result.stdout.trim().split(/\r?\n/)
    for (const [index, status] of statuses.entries()) {
      assert.match(lines[index], new RegExp(`^${status} sample ${index} \\(\\d+\\.\\d{2}s\\)$`))
    }
    assert.equal(lines.at(-1), overall + ' overall')
  })
}

test('Invalid check mode fails before running checks', () => {
  const result = spawnSync(process.execPath, [fileURLToPath(checkUrl), '--invalid'], {
    cwd: tmpdir(), encoding: 'utf8', timeout: 10_000
  })
  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stdout.trim(), /^FAIL usage:/)
})
