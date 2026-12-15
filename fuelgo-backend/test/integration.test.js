import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import Stripe from 'stripe'
import { db, coords } from '../lib/db.js'
import { GET, POST } from '../app/api/[...path]/route.js'
import { webhook } from '../lib/stripe.js'
const password = randomBytes(16).toString('hex')
const uri = 'mongodb://127.0.0.1:27017/?replicaSet=rs0'
const name = 'fuelgo_test_' + randomUUID()
Object.assign(process.env, {
  MONGODB_URI: uri,
  MONGODB_DB: name,
  JWT_SECRET: randomBytes(32).toString('hex'),
  STRIPE_SECRET_KEY: 'sk_test_fake',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
})
const address = {
  latitude: 7.4863,
  longitude: 80.3647,
  label: 'Home',
  line: '21 Main Road',
}
const tokens = {},
  users = {}
let d,
  stationId = randomUUID()
async function call(role, path, body, expected = 200) {
  const method = body ? 'POST' : 'GET'
  const request = new Request('http://localhost/api/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + tokens[role],
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const response = await (body ? POST : GET)(request, {
    params: { path: path.split('/') },
  })
  const json = await response.json()
  assert.equal(
    response.status,
    expected,
    path + ': ' + JSON.stringify(json.error),
  )
  return json
}
const order = (qty = 2) => ({
  key: randomUUID(),
  fuel: 'petrol',
  qty,
  address,
  method: 'Cash',
  price: 380,
  fee: 20,
  stationId,
})
const act = (role, id, action, code = 200) =>
  call(role, 'orders/update', { id, action, riderId: users.rider }, code)
before(async () => {
  execFileSync(process.execPath, ['scripts/seed.js'], {
    env: { ...process.env, DEMO_PASSWORD: '', ADMIN_EMAIL: '' },
  })
  d = await db()
  for (const role of ['customer', 'other', 'operator', 'rider', 'admin']) {
    const email = role + '@example.com'
    const { token } = await call(null, 'register', {
      name: role,
      email,
      password,
      phone: '0771234567',
      agree: true,
      role: 'admin',
    })
    const { user } = await callWith(token)
    assert.equal(user.role, 'customer')
    users[role] = user._id
    tokens[role] = token
    if (!['customer', 'other'].includes(role))
      await d.users.updateOne({ _id: user._id }, { $set: { role, stationId } })
  }
  for (const [id, lat, petrol, open] of [
    [stationId, 7.49, 20, true],
    [randomUUID(), 7.52, 1, true],
    [randomUUID(), 7.4863, 200, false],
  ]) {
    await d.stations.insertOne({
      _id: id,
      name: 'Station',
      location: coords({ ...address, latitude: lat }),
      petrol,
      diesel: 10,
      version: 1,
      open,
    })
  }
  async function callWith(t) {
    tokens.tmp = t
    return call('tmp', 'state')
  }
})
after(async () => {
  if (d) {
    await d.client.db(name).dropDatabase()
    await d.client.close()
  }
})
test('registration, access control, nearest open station and price validation', async () => {
  await call('none', 'state', undefined, 401)
  await call('customer', 'prices', { petrol: 1, diesel: 1, fee: 1 }, 403)
  await call('customer', 'addresses', address)
  const state = await call('customer', 'state')
  assert.equal(state.stations[0]._id, stationId)
  assert.equal(state.stations.length, 2)
  await call('customer', 'orders', { ...order(), price: 1 }, 409)
  await call('customer', 'orders', order(-1), 400)
  await call(
    'customer',
    'orders',
    { ...order(), address: { ...address, latitude: 0 } },
    409,
  )
})
test('cash order, retries, rider location and privacy after delivery', async () => {
  const payload = order()
  const { _id: id } = await call('customer', 'orders', payload, 201)
  assert.equal((await call('customer', 'orders', payload, 201))._id, id)
  assert.equal((await call('other', 'state')).orders.length, 0)
  assert.equal((await call('operator', 'state')).orders[0].address, undefined)
  await act('other', id, 'cancel', 403)
  await act('rider', id, 'deliver', 403)
  await act('operator', id, 'accept')
  await act('operator', id, 'ready')
  await act('rider', id, 'pickup')
  await call('rider', 'orders/location', { id, ...address })
  const live = (await call('customer', 'state')).orders[0]
  assert.equal(live.position.latitude, address.latitude)
  assert.equal(live.total, 780)
  assert.equal(live.contact.name, 'rider')
  await act('rider', id, 'deliver')
  const final = (await call('rider', 'state')).orders[0]
  assert.equal(final.payment, 'collected')
  assert.equal(final.address, undefined)
  assert.equal(final.position, undefined)
})
test('simultaneous reservations cannot oversell, rejection restores stock once', async () => {
  const attempts = await Promise.allSettled([
    call('customer', 'orders', order(15), 201),
    call('other', 'orders', order(15), 201),
  ])
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
  const id = attempts.find((a) => a.value).value._id
  const stock = async () =>
    (await d.stations.findOne({ _id: stationId })).petrol
  assert.equal(await stock(), 3)
  await act('operator', id, 'reject')
  await act('operator', id, 'reject', 403)
  assert.equal(await stock(), 18)
})
test('signed payment callback verifies amount, ignores replay and queues late refunds', async () => {
  const stripe = new Stripe('sk_test_fake')
  const _id = randomUUID()
  await d.orders.insertOne({
    ...order(),
    _id,
    customerId: users.customer,
    method: 'Card',
    status: 'cancelled',
    checkoutId: 'cs_fake',
    total: 780,
    history: [],
  })
  async function emit(amount, secret = process.env.STRIPE_WEBHOOK_SECRET) {
    const payload = JSON.stringify({
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_fake',
          client_reference_id: _id,
          payment_intent: 'pi_fake',
          payment_status: 'paid',
          amount_total: amount,
          currency: 'lkr',
        },
      },
    })
    await webhook(
      d,
      payload,
      stripe.webhooks.generateTestHeaderString({ payload, secret }),
    )
  }
  await assert.rejects(emit(78000, 'invalid'), /signature/)
  await assert.rejects(emit(20), /mismatch/)
  await emit(78000)
  await emit(78000)
  assert.equal((await d.orders.findOne({ _id })).payment, 'refund pending')
})
test('sign out invalidates a token', async () => {
  await call('other', 'logout', {})
  await call('other', 'state', undefined, 401)
})

test('simulated card checkout rejects failures and sends only approved orders to the station', async () => {
  const payload = { ...order(), method: 'Test card' }
  await call('customer', 'orders', { ...payload, testCard: 'approve' }, 409)
  process.env.NODE_ENV = 'test'
  process.env.ENABLE_TEST_CHECKOUT = '1'
  try {
    await call('customer', 'orders', { ...payload, testCard: 'decline' }, 402)
    assert.equal(await d.orders.countDocuments({ key: payload.key }), 0)
    const { _id } = await call(
      'customer',
      'orders',
      { ...payload, testCard: 'approve' },
      201,
    )
    const queue = await call('operator', 'state')
    assert.equal(
      queue.orders.find((order) => order._id === _id).payment,
      'test paid',
    )
    await act('operator', _id, 'reject')
    assert.equal((await d.orders.findOne({ _id })).payment, 'test refunded')
  } finally {
    delete process.env.ENABLE_TEST_CHECKOUT
    delete process.env.NODE_ENV
  }
})

test('only admins can register staff, assign stations and change roles', async () => {
  const person = {
    email: 'New.Operator@example.com',
    password,
    name: 'New Operator',
    phone: '0771234567',
    role: 'operator',
    stationId,
  }
  await call('customer', 'users/create', person, 403)
  await call(
    'admin',
    'users/create',
    { ...person, stationId: randomUUID() },
    400,
  )
  await call('admin', 'users/create', { ...person, role: 'unknown' }, 400)
  assert.deepEqual(await call('admin', 'users/create', person), {})
  await call(
    'admin',
    'users/create',
    { ...person, email: person.email.toLowerCase() },
    409,
  )
  const login = () => call(null, 'login', { email: person.email, password })
  tokens.staff = (await login()).token
  const { user, stations } = await call('staff', 'state')
  assert.equal(user.role, 'operator')
  assert.deepEqual(
    stations.map((station) => station._id),
    [stationId],
  )
  await call('admin', 'users', { id: user._id, role: 'rider' })
  await call('staff', 'state', undefined, 401)
  tokens.staff = (await login()).token
  const updated = await call('staff', 'state')
  assert.equal(updated.user.role, 'rider')
  const admin = await call('admin', 'state')
  assert.equal(
    admin.users.find((person) => person._id === user._id).stationId,
    null,
  )
})
