import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
process.env.ENABLE_TEST_CHECKOUT = '1'

const backend = 'fuelgo-backend'
const frontend = 'fuelgo-frontend'
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const children = []
const npmOptions = { shell: process.platform === 'win32' }

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.error || result.status !== 0)
    throw new Error(result.error?.message || `${command} ${args.join(' ')} failed`)
}

function start(folder, args) {
  const child = spawn(process.execPath, args, { cwd: folder, stdio: 'inherit' })
  children.push(child)
  return child
}

function stopChildren() {
  for (const child of children) child.kill()
}
process.once('SIGINT', stopChildren)
process.once('SIGTERM', stopChildren)

try {
  if (!existsSync(`${backend}/.env.local`))
    run(process.execPath, ['setup.mjs'])
  run('docker', ['compose', 'up', '-d', '--wait'])
  for (const folder of [backend, frontend])
    run(npm, ['ci', '--prefix', folder], npmOptions)
  run(npm, ['run', 'seed', '--prefix', backend], npmOptions)

  const api = start(backend, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '0.0.0.0'])
  const deadline = Date.now() + 90000
  while (true) {
    if (api.exitCode !== null || Date.now() >= deadline)
      throw new Error('FuelGo API did not start on port 3000. Check the server output.')
    const response = await fetch('http://127.0.0.1:3000/api/state', {
      signal: AbortSignal.timeout(2000),
    }).catch(() => null)
    if (response?.status === 401 && response.headers.get('content-type')?.includes('application/json'))
      break
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  start(backend, ['--env-file=.env.local', 'scripts/worker.js'])
  console.log('On the same Wi-Fi, scan the Expo QR code below.')
  const expo = start(frontend, ['node_modules/expo/bin/cli', 'start', '--port', '8090', '--lan'])
  process.exitCode = await new Promise((resolve, reject) => {
    for (const child of children) {
      child.once('error', reject)
      child.once('exit', code => resolve(child === expo ? code ?? 0 : code || 1))
    }
  })
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  stopChildren()
}
