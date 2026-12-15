import { randomUUID } from 'node:crypto'
import { db, coords } from '../lib/db.js'
import { hash } from '../lib/auth.js'
if (process.env.DEMO_PASSWORD && !['fuelgo_local', 'fuelgo_test'].includes(process.env.MONGODB_DB))
  throw Error('Clear DEMO_PASSWORD in fuelgo-backend/.env.local for Atlas. Keep the line DEMO_PASSWORD=.')
if (process.env.ADMIN_EMAIL && (!process.env.ADMIN_EMAIL.trim() || !(process.env.ADMIN_PASSWORD?.length >= 12)))
  throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) for first setup, or clear both for an existing admin.')
if (process.env.DEMO_PASSWORD && process.env.DEMO_PASSWORD.length < 12)
  throw Error('DEMO_PASSWORD must contain at least 12 characters')

const d = await db()
try {
  await d.users.createIndex({ email: 1 }, { unique: true })
  await d.limits.createIndex({ expires: 1 }, { expireAfterSeconds: 0 })
  await d.stations.createIndex({ location: '2dsphere' })
  await d.orders.createIndex({ customerId: 1, key: 1 }, { unique: true })
  for (const key of ['stationId', 'customerId', 'riderId', 'status'])
    await d.orders.createIndex({ [key]: 1, created: -1 })
  await d.settings.updateOne(
    { _id: 'pricing' },
    { $setOnInsert: { petrol: 380, diesel: 320, fee: 20 } },
    { upsert: true },
  )
  async function account(email, password, role, stationId = null) {
    const filter = { email: email.trim().toLowerCase() }
    if (await d.users.findOne(filter, { projection: { _id: 1 } })) return
    await d.users.updateOne(
      filter,
      {
        $setOnInsert: {
          _id: randomUUID(),
          name: 'FuelGo ' + role,
          phone: '',
          role,
          stationId,
          hash: await hash(password),
          version: 1,
        },
      },
      { upsert: true },
    )
  }
  if (process.env.ADMIN_EMAIL)
    await account(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, 'admin')
  if (process.env.DEMO_PASSWORD) {
    const p = { latitude: 7.4863, longitude: 80.3647 }
    const station = await d.stations.findOneAndUpdate(
      { name: 'Kurunegala East (sample)' },
      {
        $setOnInsert: {
          _id: randomUUID(),
          ...p,
          location: coords(p),
          open: true,
          petrol: 100,
          diesel: 100,
          version: 1,
        },
      },
      { upsert: true, returnDocument: 'after' },
    )
    for (const role of ['customer', 'rider', 'operator', 'admin'])
      await account(
        role + '@example.com',
        process.env.DEMO_PASSWORD,
        role,
        role === 'operator' ? station._id : null,
      )
  }
  const atlas = /\.mongodb\.net(?=[:/,?]|$)/i.test(process.env.MONGODB_URI.split('@').pop().split('?')[0])
  console.log(`FuelGo indexes and settings ready on ${atlas ? 'Atlas' : 'MongoDB'} (${d.users.dbName})`)
} finally {
  await d.client.close()
}
