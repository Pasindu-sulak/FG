import { MongoClient } from 'mongodb'
import { z } from 'zod'
export class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function check(ok, message = 'Access denied', status = 403) {
  if (!ok) throw new Problem(message, status)
}
export async function db() {
  if (!process.env.MONGODB_URI) throw Error('MONGODB_URI missing')
  if (!globalThis.fuelgoClient) {
    const client = new MongoClient(process.env.MONGODB_URI)
    globalThis.fuelgoClient = client.connect().catch((e) => {
      delete globalThis.fuelgoClient
      throw e
    })
  }
  const client = await globalThis.fuelgoClient
  const database = client.db(process.env.MONGODB_DB || 'fuelgo')
  const c = (name) => database.collection(name)
  return {
    client,
    users: c('users'),
    stations: c('stations'),
    orders: c('orders'),
    settings: c('settings'),
    limits: c('limits'),
    alerts: c('alerts'),
  }
}
export function transaction(d, fn) {
  return d.client.withSession((session) =>
    session.withTransaction(() => fn({ session })),
  )
}
export const point = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const address = point.extend({
  label: z.enum(['Home', 'Work', 'Other']),
  line: z.string().trim().min(5).max(180),
})
export const id = z.string().uuid()
export const contact = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .transform((x) => x.replace(/[\s-]/g, ''))
    .pipe(
      z.string().regex(/^(?:0|\+94)\d{9}$/, 'Enter a Sri Lankan phone number'),
    ),
})
export const openStates = ['unpaid', 'pending', 'accepted', 'ready', 'transit']
export function coords(p) {
  return { type: 'Point', coordinates: [p.longitude, p.latitude] }
}
export function eta(km) {
  return Math.ceil(10 + km * 3)
}
export async function nearby(d, p, opt = {}) {
  if (!p) return []
  return d.stations
    .aggregate(
      [
        {
          $geoNear: {
            near: coords(p),
            distanceField: 'distance',
            spherical: true,
            maxDistance: 15000,
            query: { open: true },
          },
        },
        { $sort: { distance: 1, _id: 1 } },
      ],
      opt,
    )
    .toArray()
}
