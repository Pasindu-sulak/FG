import Stripe from 'stripe'
import { transaction, check } from './db.js'
import { transition } from './orders.js'
const stripe = () =>
  new Stripe(process.env.STRIPE_SECRET_KEY, {
    timeout: 10000,
    maxNetworkRetries: 1,
  })
export async function checkout(d, o) {
  check(o && o.status === 'unpaid', 'Payment no longer available.', 409)
  const base = process.env.PUBLIC_URL + '/api/return'
  const session = await stripe().checkout.sessions.create(
    {
      mode: 'payment',
      payment_method_types: ['card'],
      client_reference_id: o._id,
      line_items: [
        {
          price_data: {
            currency: 'lkr',
            unit_amount: o.total * 100,
            product_data: {
              name:
                'FuelGo · ' + o.qty + ' L ' + o.fuel + ' including delivery',
            },
          },
          quantity: 1,
        },
      ],
      expires_at: Math.floor(o.created.getTime() / 1000) + 3600,
      success_url: base,
      cancel_url: base,
    },
    { idempotencyKey: o._id },
  )
  await d.orders.updateOne({ _id: o._id }, { $set: { checkoutId: session.id } })
  return { url: session.url }
}
export async function webhook(d, raw, signature) {
  let event
  try {
    event = stripe().webhooks.constructEvent(
      raw,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    )
  } catch {
    check(false, 'Invalid signature.', 400)
  }
  const s = event.data.object
  if (
    ['checkout.session.completed', 'checkout.session.expired'].includes(
      event.type,
    )
  ) {
    await transaction(d, async (opt) => {
      const o = await d.orders.findOne(
        { _id: s.client_reference_id, method: 'Card' },
        opt,
      )
      if (!o) return
      check(s.id === o.checkoutId, 'Session mismatch.', 409)
      if (event.type.endsWith('expired')) {
        if (o.status === 'unpaid') await transition(d, o, 'cancelled', {}, opt)
        return
      }
      check(
        s.amount_total === o.total * 100 &&
          s.currency === 'lkr' &&
          s.payment_status === 'paid',
        'Payment mismatch.',
        400,
      )
      if (o.paymentIntent) return
      const fields = { paymentIntent: s.payment_intent, payment: 'paid' }
      if (o.status === 'unpaid') await transition(d, o, 'pending', fields, opt)
      else if (o.status === 'cancelled')
        await d.orders.updateOne(
          { _id: o._id },
          { $set: { ...fields, payment: 'refund pending' } },
          opt,
        )
    })
  }
  return { received: true }
}
export async function reconcile(d) {
  for (const o of await d.orders
    .find({ payment: 'refund pending' })
    .limit(50)
    .toArray()) {
    const refund = o.refundId
      ? await stripe().refunds.retrieve(o.refundId)
      : await stripe().refunds.create(
          { payment_intent: o.paymentIntent },
          { idempotencyKey: 'refund-' + o._id },
        )
    await d.orders.updateOne(
      { _id: o._id },
      {
        $set: {
          refundId: refund.id,
          payment:
            refund.status === 'succeeded'
              ? 'refunded'
              : ['failed', 'canceled'].includes(refund.status)
                ? 'refund failed'
                : 'refund pending',
        },
      },
    )
  }
  for (const o of await d.orders
    .find({
      status: 'cancelled',
      checkoutId: { $exists: true },
      closed: { $ne: true },
      payment: 'void',
    })
    .limit(50)
    .toArray()) {
    const session = await stripe().checkout.sessions.retrieve(o.checkoutId)
    if (session.status === 'open')
      await stripe().checkout.sessions.expire(o.checkoutId)
    await d.orders.updateOne({ _id: o._id }, { $set: { closed: true } })
  }
}
