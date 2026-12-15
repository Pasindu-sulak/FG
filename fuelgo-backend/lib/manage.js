import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { credentials, hash } from './auth.js'
import {
  address,
  contact,
  check,
  point,
  id,
  coords,
  transaction,
  openStates,
} from './db.js'
const amount = z.preprocess(
  (x) => (typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : x),
  z.number().int().min(0).max(100000),
)
async function assignment(d, body) {
  const role = z
    .enum(['customer', 'operator', 'rider', 'admin'])
    .parse(body.role)
  if (role !== 'operator') return { role, stationId: null }
  const stationId = id.parse(body.stationId)
  check(
    await d.stations.findOne({ _id: stationId }),
    'Choose an existing station.',
    400,
  )
  return { role, stationId }
}

export async function manage(d, u, path, b) {
  const self = { _id: u._id }
  const admin = u.role === 'admin'
  switch (path) {
    case 'logout':
      await d.users.updateOne(self, {
        $inc: { version: 1 },
        $unset: { pushToken: '' },
      })
      break
    case 'profile':
      await d.users.updateOne(self, { $set: contact.parse(b) })
      break
    case 'profile/push': {
      const pushToken = z
        .string()
        .regex(/^(Expo|Exponent)PushToken\[[\w-]+\]$/)
        .nullable()
        .parse(b.pushToken)
      if (pushToken)
        await d.users.updateMany({ pushToken }, { $unset: { pushToken: '' } })
      await d.users.updateOne(self, { $set: { pushToken } })
      break
    }
    case 'addresses':
    case 'addresses/remove': {
      check(u.role === 'customer')
      const label = address.shape.label.parse(b.label)
      const addresses = (u.addresses || []).filter((a) => a.label !== label)
      if (path === 'addresses') addresses.unshift(address.parse(b))
      await d.users.updateOne(self, {
        $set: { addresses, address: addresses[0] || null },
      })
      break
    }
    case 'prices': {
      check(admin)
      const prices = z
        .object({ petrol: amount, diesel: amount, fee: amount })
        .parse(b)
      check(
        prices.petrol && prices.diesel,
        'Fuel prices must be positive.',
        400,
      )
      await d.settings.updateOne({ _id: 'pricing' }, { $set: prices })
      break
    }
    case 'users/create': {
      check(admin)
      const { email, password } = credentials.parse(b)
      const person = contact.parse(b)
      const access = await assignment(d, b)
      try {
        await d.users.insertOne({
          _id: randomUUID(),
          ...person,
          ...access,
          email,
          hash: await hash(password),
          version: 1,
          createdBy: u._id,
          createdAt: new Date(),
        })
      } catch (error) {
        if (error.code !== 11000) throw error
        check(
          false,
          'That email is already registered. Edit the existing account in People.',
          409,
        )
      }
      break
    }
    case 'users': {
      check(admin && id.parse(b.id) !== u._id)
      const changes =
        'disabled' in b
          ? { disabled: z.boolean().parse(b.disabled) }
          : await assignment(d, b)
      await transaction(d, async (opt) => {
        const user = await d.users.findOne({ _id: b.id }, opt)
        check(user, 'Unknown user.', 404)
        check(
          !user.job &&
            !(await d.orders.findOne(
              {
                status: { $in: openStates },
                $or: [
                  { customerId: b.id },
                  ...(user.role === 'operator'
                    ? [{ stationId: user.stationId }]
                    : []),
                ],
              },
              opt,
            )),
          'Resolve active orders first.',
          409,
        )
        await d.users.updateOne(
          { _id: b.id },
          { $set: changes, $inc: { version: 1 }, $unset: { pushToken: '' } },
          opt,
        )
      })
      break
    }
    case 'stations': {
      check(admin || (u.role === 'operator' && u.stationId === b._id))
      const station = z
        .object({ petrol: amount, diesel: amount, open: z.boolean() })
        .parse(b)
      if (admin) {
        const position = point.parse({
          latitude: coordinate(b.latitude),
          longitude: coordinate(b.longitude),
        })
        Object.assign(station, position, {
          location: coords(position),
          name: z.string().trim().min(2).max(90).parse(b.name),
        })
      }
      if (b._id) {
        const result = await d.stations.updateOne(
          { _id: id.parse(b._id), version: z.number().int().parse(b.version) },
          { $set: station, $inc: { version: 1 } },
        )
        check(
          result.matchedCount,
          'Stock changed. Refresh before editing.',
          409,
        )
      } else {
        check(admin)
        await d.stations.insertOne({
          ...station,
          _id: randomUUID(),
          version: 1,
        })
      }
      break
    }
    default:
      check(false, 'Route not found.', 404)
  }
  return {}
}
function coordinate(x) {
  return typeof x === 'string' && x.trim() ? Number(x) : x
}
