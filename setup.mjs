import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const base = 'fuelgo-backend/.env.'
const password = randomBytes(12).toString('hex')
const local = readFileSync(base + 'example', 'utf8')
  .replace('JWT_SECRET=', 'JWT_SECRET=' + randomBytes(32).toString('hex'))
  .replace('DEMO_PASSWORD=', 'DEMO_PASSWORD=' + password)
  .replace('ENABLE_TEST_CHECKOUT=0', 'ENABLE_TEST_CHECKOUT=1')
writeFileSync(base + 'local', local, { flag: 'wx', mode: 0o600 })
console.log(
  'Local demo accounts only. Password saved in fuelgo-backend/.env.local under DEMO_PASSWORD.',
)
