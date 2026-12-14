import React, { useState } from 'react'
import { View, Pressable, Linking, Platform } from 'react-native'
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
  terminal,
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
        Tap the map to set the exact drop-off. Check the street address before
        confirming.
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
export function Home({ data: { user, products, stations, orders }, go }) {
  const active = orders.find((o) => !terminal(o))
  return (
    <>
      <Row>
        <Pressable style={{ flex: 1 }} onPress={() => go('Location')}>
          <T size={11} bold color={muted} style={{ letterSpacing: 1.4 }}>
            LOCATION
          </T>
          <Row style={{ justifyContent: 'flex-start', gap: 4 }}>
            <Icon name="map-marker-outline" size={18} />
            <T bold style={{ flex: 1 }}>
              {user.address?.line || 'Choose delivery location'}
            </T>
          </Row>
        </Pressable>
        <Pressable
          accessibilityLabel="Notifications"
          onPress={() => go('Notifications')}
          style={{ padding: 10, borderRadius: 25, backgroundColor: 'white' }}
        >
          <Icon name="bell-outline" color="#252a32" />
        </Pressable>
      </Row>
      {active && (
        <Btn light onPress={() => go('Order', active._id)}>
          View active delivery →
        </Btn>
      )}
      <T bold size={22}>
        Choose fuel type
      </T>
      {products.map((p) => {
        const petrol = p.id === 'petrol',
          color = petrol ? 'white' : blue
        return (
          <Pressable
            key={p.id}
            onPress={() => go(user.address ? 'Product' : 'Location', p.id)}
          >
            <Card
              style={{
                backgroundColor: petrol ? red : 'white',
                gap: 24,
                padding: 23,
              }}
            >
              <Row>
                <View>
                  <T bold size={24} color={color}>
                    {p.id.toUpperCase()}
                  </T>
                  <T color={petrol ? '#ffe7e9' : muted}>{p.name}</T>
                </View>
                <Icon name="gas-station-outline" size={52} color={color} />
              </Row>
              <Row>
                <View>
                  <T bold size={19} color={color}>
                    {money(p.price)}/L
                  </T>
                  <T size={13} color={petrol ? 'white' : muted}>
                    {!user.address
                      ? 'Set location for stock'
                      : p.available
                        ? 'Available'
                        : 'Unavailable'}
                  </T>
                </View>
                <View
                  style={{
                    backgroundColor: petrol ? 'white' : red,
                    paddingVertical: 11,
                    paddingHorizontal: 20,
                    borderRadius: 9,
                  }}
                >
                  <T bold color={petrol ? red : 'white'}>
                    Order now
                  </T>
                </View>
              </Row>
            </Card>
          </Pressable>
        )
      })}
      <T size={19} bold>
        Nearby stations
      </T>
      {!stations.length && (
        <T color={muted}>
          {user.address
            ? 'No open stations within range.'
            : 'Choose your address to find open stations.'}
        </T>
      )}
      {stations.map((s) => (
        <Card key={s._id}>
          <Row>
            <Icon name="fire" size={32} />
            <View style={{ flex: 1 }}>
              <T bold>{s.name}</T>
              <T color={muted}>
                {s.km} km away · {s.petrol} L petrol · {s.diesel} L diesel
              </T>
            </View>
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
        <Row>
          <Icon name="shield-check-outline" />
          <T style={{ flex: 1 }}>Station sealed</T>
          <Icon name="truck-fast-outline" />
          <T style={{ flex: 1 }}>Local delivery</T>
        </Row>
      </Card>
      <T bold size={18}>
        Product description
      </T>
      <T color={muted}>
        {p.id === 'petrol'
          ? '95 octane petrol for compatible petrol engines.'
          : 'Auto diesel for compatible diesel engines.'}{' '}
        Delivered in sealed one-litre containers. Check your vehicle’s fuel
        specification before ordering.
      </T>
      <Row>
        <T bold size={18}>
          Set quantity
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
      <View style={{ flex: 1 }} />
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
        {qty > p.available ? 'Insufficient stock' : 'Checkout now  →'}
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
        ...(method === 'Test card' && { testCard: testCard.startsWith('Approved') ? 'approve' : 'decline' }),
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
            ? station.name + ' · ' + station.eta + ' min estimate'
            : 'No matching station'}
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
        values={['Cash', ...(data.card ? ['Card'] : []), ...(data.testCard ? ['Test card'] : [])]}
        value={method}
        set={set}
      />
      <T color={muted} size={14}>
        {method === 'Cash'
          ? 'Pay the rider on delivery.'
          : method === 'Test card'
            ? 'Simulated checkout. No money moves and no real card is needed.'
            : 'Pay securely through Stripe, then return here.'}{' '}
        Your station must accept the order before delivery is confirmed.
      </T>
      {method === 'Test card' && <Choices
        values={['Approved · 4242', 'Declined · 0002']}
        value={testCard}
        set={chooseTestCard}
      />}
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
          Availability or price changed. Return to the catalogue and review
          again.
        </T>
      )}
      <Btn disabled={invalid || busy} onPress={order}>
        {busy
          ? 'Submitting…'
          : method === 'Cash'
            ? 'Order now  →'
            : method === 'Test card' ? 'Pay with test card' : 'Continue to payment'}
      </Btn>
    </>
  )
}
