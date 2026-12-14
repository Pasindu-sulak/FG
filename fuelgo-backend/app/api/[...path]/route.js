import { z } from 'zod'
import { db, check, Problem, id } from '../../../lib/db.js'
import { authenticate, auth, limit } from '../../../lib/auth.js'
import { state } from '../../../lib/state.js'
import { manage } from '../../../lib/manage.js'
import { create, update, location } from '../../../lib/orders.js'
import { webhook, checkout } from '../../../lib/stripe.js'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
async function handle(req, ctx) {
  const route = (await ctx.params).path.join('/')
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  }
  const origin = req.headers.get('origin')
  if (origin && origin === process.env.WEB_ORIGIN)
    Object.assign(headers, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    })
  const send = (data, status = 200) => Response.json(data, { status, headers })
  try {
    if (req.method === 'OPTIONS') return send({})
    if (route === 'return')
      return new Response(
        'Return to FuelGo and open Activity to check the verified payment status.',
        { headers },
      )
    const d = await db()
    if (req.method === 'GET') {
      check(route === 'state', 'Not found.', 404)
      return send(await state(d, await authenticate(d, req)))
    }
    const raw = await req.text()
    check(
      raw.length <= (route === 'stripe' ? 256000 : 12000),
      'Request too large.',
      413,
    )
    if (route === 'stripe')
      return send(await webhook(d, raw, req.headers.get('stripe-signature')))
    check(
      req.headers.get('content-type')?.startsWith('application/json'),
      'Expected JSON.',
      415,
    )
    const b = z.record(z.string(), z.unknown()).parse(JSON.parse(raw))
    if (['register', 'login', 'forgot', 'reset'].includes(route)) {
      const source =
        process.env.TRUST_PROXY === '1' ? req.headers.get('x-real-ip') : 'local'
      await limit(d, 'auth:' + source, 60)
      return send(await auth(d, route, b))
    }
    const u = await authenticate(d, req)
    switch (route) {
      case 'orders':
        await limit(d, 'orders:' + u._id, 10)
        return send(await create(d, u, b), 201)
      case 'orders/update':
        return send(await update(d, u, b))
      case 'orders/location':
        return send(await location(d, u, b))
      case 'orders/pay':
        return send(
          await checkout(
            d,
            await d.orders.findOne({ _id: id.parse(b.id), customerId: u._id }),
          ),
        )
      default:
        return send(await manage(d, u, route, b))
    }
  } catch (e) {
    if (e instanceof Problem) return send({ error: e.message }, e.status)
    if (e instanceof z.ZodError)
      return send(
        { error: e.issues[0].path.join('.') + ' ' + e.issues[0].message },
        400,
      )
    if (e instanceof SyntaxError) return send({ error: 'Invalid JSON.' }, 400)
    if (e.code === 11000)
      return send(
        { error: 'Record already exists. Check your account or Activity.' },
        409,
      )
    console.error(route, e.name, e.code)
    return send(
      {
        error: 'Service unavailable. Check Activity before retrying an order.',
      },
      503,
    )
  }
}
export { handle as GET, handle as POST, handle as OPTIONS }
