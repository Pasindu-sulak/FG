import { nearby, eta, openStates } from './db.js'
export const cardEnabled = () =>
  !!(
    process.env.STRIPE_SECRET_KEY &&
    process.env.STRIPE_WEBHOOK_SECRET &&
    process.env.PUBLIC_URL?.startsWith('https://')
  )

// Use the same gate for the customer dashboard and order submission.
export const testCardEnabled = () =>
  process.env.ENABLE_TEST_CHECKOUT === '1' &&
  (process.env.NODE_ENV === 'development' ||
    (process.env.NODE_ENV === 'test' && !!process.env.MONGODB_DB?.startsWith('fuelgo_test_'))) &&
  !cardEnabled()

export async function state(d, u) {
  const { _id, name, email, phone, role, address, addresses, stationId } = u
  const result = {
    user: {
      _id,
      name,
      email,
      phone,
      role,
      address,
      addresses,
      pushEnabled: !!u.pushToken,
    },
  }
  const filter = {
    customer: { customerId: _id },
    operator: { stationId, status: { $ne: 'unpaid' } },
    rider: { riderId: _id },
    admin: {},
  }[role]
  const orders = await d.orders
    .find(filter)
    .sort({ created: -1 })
    .limit(100)
    .toArray()
  const active = await d.orders
    .find({ ...filter, status: { ...filter.status, $in: openStates } })
    .toArray()
  const list = [
    ...active,
    ...orders.filter((o) => !openStates.includes(o.status)),
  ]
  const contacts = list
    .filter(
      (o) => o.status === 'transit' && ['customer', 'rider'].includes(role),
    )
    .map((o) => (role === 'customer' ? o.riderId : o.customerId))
  const people = await d.users
    .find({ _id: { $in: contacts } }, { projection: { name: 1, phone: 1 } })
    .toArray()
  result.orders = list.map((o) => {
    const {
      _id,
      qty,
      fuel,
      fee,
      total,
      price,
      method,
      payment,
      status,
      created,
      history,
      station,
      eta,
    } = o
    const view = {
      _id,
      qty,
      fuel,
      fee,
      total,
      price,
      method,
      payment,
      status,
      created,
      history,
      station,
      eta,
    }
    if (role === 'rider' && status === 'ready') view.pickup = o.pickup
    if (role === 'customer' || (role === 'rider' && status === 'transit')) {
      view.address = o.address
      if (status === 'transit') {
        view.position = o.position
        view.contact = people.find(
          (p) => p._id === (role === 'customer' ? o.riderId : o.customerId),
        )
      }
    }
    return view
  })
  const prices = await d.settings.findOne({ _id: 'pricing' })
  if (role === 'customer') {
    const stations = await nearby(d, address)
    result.stations = stations.map(
      ({ _id, name, distance, petrol, diesel }) => ({
        _id,
        name,
        km: +(distance / 1000).toFixed(2),
        eta: eta(distance / 1000),
        petrol,
        diesel,
      }),
    )
    result.products = ['petrol', 'diesel'].map((id) => ({
      id,
      name: id === 'petrol' ? 'Octane 95' : 'Auto Diesel',
      price: prices[id],
      available: Math.min(20, Math.max(0, ...stations.map((s) => s[id]))),
    }))
    result.fee = prices.fee
    result.card = cardEnabled()
    result.testCard = testCardEnabled()
  }
  if (role === 'admin' || role === 'operator') {
    result.stations = await d.stations
      .find(role === 'admin' ? {} : { _id: stationId })
      .toArray()
    result.riders = await d.users
      .find(
        { role: 'rider', disabled: { $ne: true }, job: null },
        { projection: { name: 1 } },
      )
      .toArray()
  }
  if (role === 'admin') {
    result.users = await d.users
      .find(
        {},
        {
          projection: { name: 1, email: 1, role: 1, disabled: 1, stationId: 1 },
        },
      )
      .toArray()
    result.prices = prices
  }
  return result
}
