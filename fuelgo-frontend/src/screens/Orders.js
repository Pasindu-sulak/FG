import React, { useEffect, useState } from 'react'
import { View, Linking, Pressable } from 'react-native'
import {
  T,
  Row,
  Card,
  Btn,
  Link,
  muted,
  red,
  money,
  status,
  terminal,
} from '../ui'
import Map from '../Map'
import { locate } from './Shop'
const emptyOrders = {
  rider: 'No deliveries assigned yet. Your next pickup will appear here.',
  operator: 'No orders yet. New requests for your station will appear here.',
  customer: 'Your orders will appear here once you order fuel from Home.',
  admin: 'No orders yet across your stations.',
}
export function Activity({ data: { orders, user }, go }) {
  return orders.length ? (
    orders.map((o) => (
      <Pressable key={o._id} onPress={() => go('Order', o._id)}>
        <Card>
          <Row>
            <T bold size={17}>
              {o.qty} L · {o.fuel}
            </T>
            <T bold>{money(o.total)}</T>
          </Row>
          <T>
            {o.station} · {new Date(o.created).toLocaleDateString()}
          </T>
          <T bold color={red}>
            {status[o.status]} →
          </T>
        </Card>
      </Pressable>
    ))
  ) : (
    <T color={muted}>{emptyOrders[user.role]}</T>
  )
}
export function Notifications({ data: { orders }, go }) {
  const events = orders
    .flatMap((o) => o.history.map((e) => ({ ...e, id: o._id, fuel: o.fuel })))
    .sort((a, b) => b.at.localeCompare(a.at))
  return events.length ? (
    events.map((e) => (
      <Card key={e.id + e.at}>
        <T bold>
          {e.fuel} · {status[e.status]}
        </T>
        <T color={muted}>{new Date(e.at).toLocaleString()}</T>
        <Link onPress={() => go('Order', e.id)}>View order</Link>
      </Card>
    ))
  ) : (
    <T>Your order updates will appear here.</T>
  )
}
function SharePosition({ id, api }) {
  const [message, set] = useState(
    'Sharing your location while this screen stays open…',
  )
  useEffect(() => {
    let alive = true,
      timer
    async function update() {
      try {
        const point = await locate()
        if (!alive) return
        await api('orders/location', { id, ...point })
        if (alive)
          set(
            'Last position sent at ' +
              new Date().toLocaleTimeString() +
              '. Keep this screen open to share updates.',
          )
      } catch (e) {
        if (alive) set(e.message)
      }
      if (alive) timer = setTimeout(update, 10000)
    }
    update()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [id])
  return (
    <T size={13} color={muted}>
      {message}
    </T>
  )
}
export function Order({ data, params: id, run, post, busy, api }) {
  const o = data.orders.find((x) => x._id === id),
    role = data.user.role
  const [confirm, set] = useState('')
  if (!o) return <T>Go back to Activity and try opening this order again.</T>
  const change = (action, label, riderId) => (
    <Btn
      key={riderId || action}
      disabled={busy}
      light={['cancel', 'reject'].includes(action)}
      onPress={() => {
        if (
          ['cancel', 'reject', 'deliver'].includes(action) &&
          confirm !== action
        )
          return set(action)
        run(() => post('orders/update', { id, action, riderId }))
      }}
    >
      {confirm === action ? 'Confirm · ' + label : label}
    </Btn>
  )
  return (
    <>
      {o.pickup && (
        <>
          <Map point={o.pickup} />
          <Btn
            light
            onPress={() =>
              run(() =>
                Linking.openURL(
                  'https://www.google.com/maps/dir/?api=1&destination=' +
                    o.pickup.latitude +
                    ',' +
                    o.pickup.longitude,
                ),
              )
            }
          >
            Directions to station
          </Btn>
        </>
      )}
      {o.address && <Map point={o.address} rider={o.position} />}
      <Card>
        <T color={red} bold size={21}>
          {status[o.status]}
        </T>
        <T bold>
          {o.station} · #{id.slice(-7)}
        </T>
        {!terminal(o) && <T>{o.eta} min estimated delivery time</T>}
        {o.position && (
          <T color={muted}>
            Rider location updated at{' '}
            {new Date(o.position.at).toLocaleTimeString()}
          </T>
        )}
        {o.address && <T>{o.address.line}</T>}
        {o.contact?.phone && (
          <>
            <T bold>{o.contact.name}</T>
            <Row>
              {['tel', 'sms'].map((s) => (
                <Link
                  key={s}
                  onPress={() =>
                    run(() => Linking.openURL(s + ':' + o.contact.phone))
                  }
                >
                  {s === 'tel' ? 'Call' : 'Message'}
                </Link>
              ))}
            </Row>
          </>
        )}
      </Card>
      <Card>
        <Row>
          <T bold>
            {o.qty} L · {o.fuel}
          </T>
          <T>{money(o.price * o.qty)}</T>
        </Row>
        <Row>
          <T>Delivery</T>
          <T>{money(o.fee)}</T>
        </Row>
        <Row>
          <T bold>
            {o.method} · {o.payment}
          </T>
          <T bold>{money(o.total)}</T>
        </Row>
      </Card>
      {role === 'customer' && o.status === 'unpaid' && (
        <Btn
          onPress={() =>
            run(async () =>
              Linking.openURL((await post('orders/pay', { id })).url),
            )
          }
        >
          Resume card payment
        </Btn>
      )}
      {['admin', 'customer'].includes(role) &&
        (['unpaid', 'pending'].includes(o.status) ||
          (role === 'admin' && ['accepted', 'ready'].includes(o.status))) &&
        change('cancel', 'Cancel order')}
      {role === 'operator' && o.status === 'pending' && (
        <>
          {change('accept', 'Accept request')}
          {change('reject', 'Decline request')}
        </>
      )}
      {['operator', 'admin'].includes(role) && o.status === 'accepted' && (
        <>
          <T bold>Who’s picking up this order?</T>
          {data.riders.length ? (
            data.riders.map((r) =>
              change('ready', 'Assign to ' + r.name, r._id),
            )
          ) : (
            <T>No riders are available yet. Check again in a few minutes.</T>
          )}
        </>
      )}
      {role === 'rider' && o.status === 'ready' && (
        <>
          <T color={muted}>
            Confirm at the station. Your location will be shared with the
            customer while this delivery screen is open.
          </T>
          {change('pickup', 'Confirm pickup')}
        </>
      )}
      {role === 'rider' && o.status === 'transit' && (
        <>
          <SharePosition {...{ id, api }} />
          <Btn
            light
            onPress={() =>
              run(() =>
                Linking.openURL(
                  'https://www.google.com/maps/dir/?api=1&destination=' +
                    o.address.latitude +
                    ',' +
                    o.address.longitude,
                ),
              )
            }
          >
            Get directions
          </Btn>
          {change(
            'deliver',
            o.method === 'Cash'
              ? 'Cash collected and delivered'
              : 'Confirm delivery',
          )}
        </>
      )}
      <T bold>Order history</T>
      {o.history.map((e) => (
        <Row key={e.status}>
          <T>{status[e.status]}</T>
          <T size={12} color={muted}>
            {new Date(e.at).toLocaleString()}
          </T>
        </Row>
      ))}
    </>
  )
}
