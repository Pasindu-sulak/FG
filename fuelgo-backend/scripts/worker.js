import { db, transaction } from '../lib/db.js'
import { transition } from '../lib/orders.js'
import { reconcile } from '../lib/stripe.js'
import { setTimeout as sleep } from 'node:timers/promises'
const d = await db()
async function expire() {
  const filter = {
    $or: [
      { status: 'unpaid', created: { $lt: new Date(Date.now() - 65 * 60000) } },
      {
        status: 'pending',
        history: {
          $not: {
            $elemMatch: {
              status: 'pending',
              at: { $gt: new Date(Date.now() - 20 * 60000) },
            },
          },
        },
      },
    ],
  }
  for (const order of await d.orders.find(filter).limit(100).toArray()) {
    await transaction(d, async (opt) => {
      const current = await d.orders.findOne({ _id: order._id, ...filter }, opt)
      if (current) await transition(d, current, 'cancelled', {}, opt)
    })
  }
}
async function push() {
  for (const alert of await d.alerts.find({}).limit(100).toArray()) {
    const u = await d.users.findOne({
      _id: alert.userId,
      disabled: { $ne: true },
    })
    if (u?.pushToken) {
      const r = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.EXPO_ACCESS_TOKEN
            ? { Authorization: 'Bearer ' + process.env.EXPO_ACCESS_TOKEN }
            : {}),
        },
        body: JSON.stringify({
          to: u.pushToken,
          title: 'FuelGo',
          body: 'Order #' + alert.orderId.slice(-7) + ' · ' + alert.status,
          sound: 'default',
        }),
      })
      if (!r.ok) throw Error('Push request failed')
      const { data } = await r.json()
      if (
        data.status === 'error' &&
        data.details?.error !== 'DeviceNotRegistered'
      )
        continue
    }
    await d.alerts.deleteOne({ _id: alert._id })
  }
}
do {
  for (const task of [expire, push, reconcile]) {
    try {
      await task(d)
    } catch (e) {
      console.error(task.name, e.name, e.code)
    }
  }
  if (process.argv.includes('--once')) break
  await sleep(10000)
} while (true)
await d.client.close()
