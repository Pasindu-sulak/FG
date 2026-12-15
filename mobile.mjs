import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { parseEnv } from 'node:util'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))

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
  const config = parseEnv(readFileSync(backend + '/.env.local', 'utf8'))
  const uri = process.env.MONGODB_URI || config.MONGODB_URI
  const database = process.env.MONGODB_DB || config.MONGODB_DB || 'fuelgo'
  if (!uri) throw new Error('Set MONGODB_URI in fuelgo-backend/.env.local')
  const localDemo = uri.startsWith('mongodb://127.0.0.1:27017/') && database === 'fuelgo_local'
  // Preserve the original local demo default for older setup files.
  if (localDemo && config.ENABLE_TEST_CHECKOUT === undefined)
    process.env.ENABLE_TEST_CHECKOUT ??= '1'
  if (localDemo)
    run('docker', ['compose', 'up', '-d', '--wait'])

  for (const folder of [backend, frontend]) {
    const marker = folder + '/node_modules/.fuelgo-install'
    const hash = createHash('sha256')
      .update(readFileSync(folder + '/package-lock.json'))
      .update(process.version)
      .digest('hex')
    if (!existsSync(marker) || readFileSync(marker, 'utf8') !== hash) {
      run(npm, ['ci', '--prefix', folder, '--no-audit'], npmOptions)
      writeFileSync(marker, hash)
    }
  }
  run(npm, ['run', 'seed', '--prefix', backend], npmOptions)

  const port = process.env.FUELGO_API_PORT || '3000'
  const api = start(backend, [
    'node_modules/next/dist/bin/next', 'dev', '--hostname', '0.0.0.0', '--port', port,
  ])
  const deadline = Date.now() + 90000
  while (true) {
    if (api.exitCode !== null || Date.now() >= deadline)
      throw new Error(`FuelGo API did not start on port ${port}. Check the server output.`)
    const response = await fetch(`http://127.0.0.1:${port}/api/state`, {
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
