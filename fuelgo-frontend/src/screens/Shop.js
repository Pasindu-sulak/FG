import React, { useState } from 'react'
import { View, Linking, Platform } from 'react-native'
import * as Location from 'expo-location'
import { randomUUID } from 'expo-crypto'
import {
  T,
  Row,
  Card,
  Icon,
  Btn,
  Link,
  Field,
  Choices,
  red,
  blue,
  muted,
  money,
} from '../ui'
import Map from '../Map'
export const town = { latitude: 7.4863, longitude: 80.3647 }
export async function locate() {
  if (!(await Location.requestForegroundPermissionsAsync()).granted)
    throw Error(
      'Location permission denied. Enable it in settings or choose a map point.',
    )
  const {
    coords: { latitude, longitude },
  } = await Location.getCurrentPositionAsync({})
  return { latitude, longitude }
}
export function Address({ data: { user }, post, back, run, busy }) {
  const [address, change] = useState(
    user.address || { label: 'Home', line: '', ...town },
  )
  const [confirmed, confirm] = useState(!!user.address)
  function edit(p) {
    change((a) => ({ ...a, ...p }))
    confirm(true)
  }
  function gps() {
    run(async () => {
      const point = await locate()
      edit(point)
      if (Platform.OS !== 'web') {
        const [a] = await Location.reverseGeocodeAsync(point).catch(() => [])
        if (a)
          change((v) => ({
            ...v,
            line:
              [a.streetNumber, a.street, a.city].filter(Boolean).join(', ') ||
              v.line,
          }))
      }
    })
  }
  return (
    <>
      <Map point={address} set={edit} />
      <Btn light icon="crosshairs-gps" onPress={gps}>
        Use current location
      </Btn>
      <T color={muted} size={14}>
        Tap the map where you’ll meet the rider. Make sure the address matches
        the pin.
      </T>
      <Field
        label="Delivery address"
        placeholder="House number, street, town"
        value={address.line}
        onChangeText={(line) => change({ ...address, line })}
      />
      <Choices
        values={['Home', 'Work', 'Other']}
        value={address.label}
        set={(label) => change({ ...address, label })}
      />
      <Btn
        disabled={busy || !confirmed || address.line.trim().length < 5}
        onPress={() =>
          run(async () => {
            await post('addresses', address)
            back()
          })
        }
      >
        Confirm location
      </Btn>
      {user.addresses?.map((a) => (
        <Card key={a.label}>
          <T bold>{a.label}</T>
          <T>{a.line}</T>
          <Row>
            <Link onPress={() => edit(a)}>Select</Link>
            <Link
              onPress={() =>
                run(() => post('addresses/remove', { label: a.label }))
              }
            >
              Remove
            </Link>
          </Row>
        </Card>
      ))}
    </>
  )
}
export function Product({ data, params, go }) {
  const p = data.products.find((x) => x.id === params)
  const [qty, set] = useState(1)
  return (
    <>
      <Card>
        <Row>
          <View>
            <T bold size={22}>
              {p.name}
            </T>
            <T color={muted}>
              {p.id === 'petrol' ? 'Premium petrol' : 'Automotive diesel'}
            </T>
          </View>
          <T size={20} bold color={red}>
            {money(p.price)}/L
          </T>
        </Row>
        <T color={muted}>
          We deliver in sealed one-litre containers. Check the fuel type on your
          vehicle’s fuel cap or in the manual.
        </T>
      </Card>
      <Row>
        <T bold size={18}>
          Litres
        </T>
        <Row>
          <Btn light disabled={qty === 1} onPress={() => set(qty - 1)}>
            −
          </Btn>
          <T bold>{qty} L</T>
          <Btn light disabled={qty >= p.available} onPress={() => set(qty + 1)}>
            +
          </Btn>
        </Row>
      </Row>
      <Choices
        values={[1, 5, 10, 20]
          .filter((v) => v <= p.available)
          .map((v) => v + ' L')}
        value={qty + ' L'}
        set={(v) => set(parseInt(v))}
      />
      <T color={muted}>Delivery costs {money(data.fee)} per order.</T>
      <Row>
        <T>Fuel subtotal</T>
        <T bold size={22}>
          {money(p.price * qty)}
        </T>
      </Row>
      <Btn
        disabled={qty > p.available}
        onPress={() =>
          go('Review', {
            fuel: p.id,
            qty,
            key: randomUUID(),
            price: p.price,
            fee: data.fee,
            address: data.user.address,
          })
        }
      >
        {qty > p.available ? 'Insufficient stock' : 'Review order'}
      </Btn>
    </>
  )
}
export function Review({ params: q, data, go, run, busy, post, replace }) {
  const [method, set] = useState('Cash')
  const [testCard, chooseTestCard] = useState('Approved · 4242')
  const p = data.products.find((p) => p.id === q.fuel)
  const station = data.stations.find((s) => s[q.fuel] >= q.qty)
  const subtotal = q.price * q.qty
  const invalid =
    !station || !data.user.address || p.price !== q.price || data.fee !== q.fee
  function order() {
    run(async () => {
      const o = await post('orders', {
        ...q,
        method,
        ...(method === 'Test card' && {
          testCard: testCard.startsWith('Approved') ? 'approve' : 'decline',
        }),
        stationId: station._id,
        address: data.user.address,
      })
      replace('Order', o._id)
      if (o.url) await Linking.openURL(o.url)
    })
  }
  return (
    <>
      <Card>
        <Row>
          <T bold>Deliver to</T>
          <Link onPress={() => go('Location')}>Change address</Link>
        </Row>
        <T>{data.user.address?.line || 'Choose an address'}</T>
        <T color={muted}>
          {station
            ? station.name + ' · ' + station.eta + ' min estimated delivery'
            : 'No nearby station has enough fuel'}
        </T>
      </Card>
      <Card>
        <Row>
          <T bold>Order details</T>
          <Icon name="gas-station-outline" color={blue} />
        </Row>
        <Row>
          <T>
            {p.name} × {q.qty} L
          </T>
          <T bold>{money(subtotal)}</T>
        </Row>
      </Card>
      <T bold>Payment method</T>
      <Choices
        values={[
          'Cash',
          ...(data.card ? ['Card'] : []),
          ...(data.testCard ? ['Test card'] : []),
        ]}
        value={method}
        set={set}
      />
      <T color={muted} size={14}>
        {method === 'Cash'
          ? 'Pay the rider on delivery.'
          : method === 'Test card'
            ? 'Choose a test card below. You won’t be charged.'
            : 'Pay securely through Stripe, then return here.'}{' '}
        We’ll let you know when the station accepts.
      </T>
      {method === 'Test card' && (
        <Choices
          values={['Approved · 4242', 'Declined · 0002']}
          value={testCard}
          set={chooseTestCard}
        />
      )}
      <Row>
        <T>Delivery fee</T>
        <T>{money(q.fee)}</T>
      </Row>
      <Row>
        <T bold size={20}>
          Total
        </T>
        <T bold size={22}>
          {money(subtotal + q.fee)}
        </T>
      </Row>
      {invalid && (
        <T color={red}>
          The price or stock has changed. Go back and check your order.
        </T>
      )}
      <Btn disabled={invalid || busy} onPress={order}>
        {busy
          ? 'Submitting…'
          : method === 'Cash'
            ? 'Place order'
            : method === 'Test card'
              ? 'Pay with test card'
              : 'Continue to payment'}
      </Btn>
    </>
  )
}
