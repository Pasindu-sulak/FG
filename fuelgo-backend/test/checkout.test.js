import { test } from 'node:test'
import assert from 'node:assert/strict'
import { testCardEnabled } from '../lib/state.js'

// This file runs in its own test process. No Atlas connection is needed.
test('Atlas development checkout requires opt-in and stays off in production', () => {
  Object.assign(process.env, {
    MONGODB_DB: 'fuelgo',
    NODE_ENV: 'development',
    STRIPE_SECRET_KEY: '',
  })
  delete process.env.ENABLE_TEST_CHECKOUT
  assert.equal(testCardEnabled(), false)
  process.env.ENABLE_TEST_CHECKOUT = '0'
  assert.equal(testCardEnabled(), false)
  process.env.ENABLE_TEST_CHECKOUT = '1'
  assert.equal(testCardEnabled(), true)
  Object.assign(process.env, {
    STRIPE_SECRET_KEY: 'dummy',
    STRIPE_WEBHOOK_SECRET: 'dummy',
    PUBLIC_URL: 'https://example.org',
  })
  assert.equal(testCardEnabled(), false)
  delete process.env.STRIPE_SECRET_KEY
  process.env.NODE_ENV = 'production'
  assert.equal(testCardEnabled(), false)
  process.env.MONGODB_DB = 'fuelgo_local'
  assert.equal(testCardEnabled(), false)
})
