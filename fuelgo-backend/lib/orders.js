import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  check,
  transaction,
  nearby,
  eta,
  id,
  point,
  address,
  openStates,
} from './db.js'
import { cardEnabled, testCardEnabled } from './state.js'
import { checkout } from './stripe.js'
const schema = z.object({
  key: id,
  fuel: z.enum(['petrol', 'diesel']),
  qty: z.number().int().min(1).max(20),
  stationId: id,
  address,
  price: z.number(),
  fee: z.number(),
  testCard: z.enum(['approve', 'decline']).optional(),
  method: z.enum(['Cash', 'Card', 'Test card']),
})
async function notify(d, o, opt) {
  const recipients = [o.customerId]
  if (o.riderId) recipients.push(o.riderId)
  const query = {
    $or: [
      { _id: { $in: recipients } },
      { role: 'operator', stationId: o.stationId },
    ],
    disabled: { $ne: true },
    pushToken: { $type: 'string' },
  }
  for (const user of await d.users.find(query, opt).toArray()) {
    await d.alerts.insertOne(
      {
        userId: user._id,
        status: o.status,
        orderId: o._id,
        created: new Date(),
      },
      opt,
    )
  }
}
export async function create(d, u, body) {
  check(u.role === 'customer')
  const { testCard, ...b } = schema.parse(body)
  const simulated = b.method === 'Test card'
  check(simulated ? testCardEnabled() : b.method === 'Cash' || cardEnabled(), 'Card payments unavailable.', 409)
  const unique = { customerId: u._id, key: b.key }
  const order = await transaction(d, async (opt) => {
    const existing = await d.orders.findOne(unique, opt)
    if (existing) return existing
    if (simulated) check(testCard === 'approve', 'Test card declined. Choose the approved test card to retry.', 402)
    const prices = await d.settings.findOne({ _id: 'pricing' }, opt)
    const price = prices[b.fuel],
      fee = prices.fee
    check(
      price === b.price && fee === b.fee,
      'Pricing changed. Review again.',
      409,
    )
    const station = (await nearby(d, b.address, opt)).find(
      (s) => s[b.fuel] >= b.qty,
    )
    check(
      station && station._id === b.stationId,
      'Station availability changed. Review again.',
      409,
    )
    const reserve = await d.stations.updateOne(
      { _id: station._id, open: true, [b.fuel]: { $gte: b.qty } },
      { $inc: { [b.fuel]: -b.qty, version: 1 } },
      opt,
    )
    check(reserve.modifiedCount, 'Stock unavailable.', 409)
    const status = b.method === 'Card' ? 'unpaid' : 'pending'
    const created = new Date()
    const o = {
      ...b,
      ...unique,
      _id: randomUUID(),
      price,
      fee,
      total: price * b.qty + fee,
      station: station.name,
      pickup: {
        longitude: station.location.coordinates[0],
        latitude: station.location.coordinates[1],
      },
      eta: eta(station.distance / 1000),
      status,
      payment: simulated ? 'test paid' : status === 'pending' ? 'due' : 'unpaid',
      created,
      history: [{ status, at: created }],
    }
    await d.orders.insertOne(o, opt)
    if (status === 'pending') await notify(d, o, opt)
    return o
  })
  return {
    _id: order._id,
    ...(order.status === 'unpaid' ? await checkout(d, order) : {}),
  }
}
export async function transition(d, o, status, fields, opt) {
  const abort = ['cancelled', 'rejected'].includes(status)
  if (abort) {
    await d.stations.updateOne(
      { _id: o.stationId },
      { $inc: { [o.fuel]: o.qty, version: 1 } },
      opt,
    )
    fields.payment = o.payment === 'paid' ? 'refund pending' : o.payment === 'test paid' ? 'test refunded' : 'void'
  }
  if ((abort || status === 'delivered') && o.riderId)
    await d.users.updateOne(
      { _id: o.riderId, job: o._id },
      { $unset: { job: '' } },
      opt,
    )
  const update = {
    $set: { status, ...fields },
    $push: { history: { status, at: new Date() } },
  }
  if (abort || status === 'delivered') update.$unset = { position: '' }
  const next = await d.orders.findOneAndUpdate(
    { _id: o._id, status: o.status },
    update,
    { ...opt, returnDocument: 'after' },
  )
  check(next, 'Order already updated.', 409)
  await notify(d, next, opt)
}
export async function update(d, u, b) {
  const _id = id.parse(b.id)
  return transaction(d, async (opt) => {
    const o = await d.orders.findOne({ _id }, opt)
    check(o, 'Order not found.', 404)
    const operator = u.role === 'operator' && u.stationId === o.stationId
    const rider = u.role === 'rider' && o.riderId === u._id
    const admin = u.role === 'admin'
    const fields = {}
    let next
    switch (b.action) {
      case 'cancel':
        check(
          (admin &&
            ['unpaid', 'pending', 'accepted', 'ready'].includes(o.status)) ||
            (u._id === o.customerId &&
              ['pending', 'unpaid'].includes(o.status)),
        )
        next = 'cancelled'
        break
      case 'accept':
      case 'reject':
        check(operator && o.status === 'pending')
        next = b.action === 'accept' ? 'accepted' : 'rejected'
        break
      case 'ready': {
        check((operator || admin) && o.status === 'accepted')
        const assigned = await d.users.updateOne(
          {
            _id: id.parse(b.riderId),
            role: 'rider',
            disabled: { $ne: true },
            job: null,
          },
          { $set: { job: _id } },
          opt,
        )
        check(assigned.modifiedCount, 'Choose an available rider.', 409)
        fields.riderId = b.riderId
        next = 'ready'
        break
      }
      case 'pickup':
        check(rider && o.status === 'ready')
        next = 'transit'
        break
      case 'deliver':
        check(rider && o.status === 'transit')
        if (o.method === 'Cash') fields.payment = 'collected'
        next = 'delivered'
        break
      default:
        check(false, 'Unknown order action.', 400)
    }
    await transition(d, o, next, fields, opt)
    return {}
  })
}
export async function location(d, u, b) {
  check(u.role === 'rider')
  const p = point.parse(b)
  const o = await d.orders.findOne({
    _id: id.parse(b.id),
    riderId: u._id,
    status: 'transit',
  })
  check(o)
  const rad = Math.PI / 180
  const km =
    111.2 *
    Math.hypot(
      o.address.latitude - p.latitude,
      (o.address.longitude - p.longitude) * Math.cos(rad * p.latitude),
    )
  await d.orders.updateOne(
    { _id: o._id, status: 'transit' },
    {
      $set: {
        position: { ...p, at: new Date() },
        eta: Math.max(1, Math.ceil(km * 3)),
      },
    },
  )
  return {}
}
