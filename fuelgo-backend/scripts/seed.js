import { randomUUID } from 'node:crypto'
import { db, coords } from '../lib/db.js'
import { hash } from '../lib/auth.js'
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
    if (!email || !password || password.length < 12)
      throw Error('Set email and a password of at least 12 characters')
    await d.users.updateOne(
      { email: email.trim().toLowerCase() },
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
    if (!['fuelgo_local', 'fuelgo_test'].includes(process.env.MONGODB_DB))
      throw Error('Sample accounts require a local/test database name')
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
  console.log('FuelGo indexes and settings ready')
} finally {
  await d.client.close()
}
