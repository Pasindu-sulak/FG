import React from 'react'
import { Pressable, View } from 'react-native'
import {
  Card,
  Icon,
  Row,
  T,
  blue,
  ink,
  money,
  muted,
  red,
  status,
  terminal,
} from '../ui'

function FuelOption({ product, hasAddress, onPress }) {
  const { id, name, price, available } = product
  const petrol = id === 'petrol'
  const soldOut = hasAddress && !available
  return (
    <Pressable accessibilityRole="button" disabled={soldOut} onPress={onPress}>
      <Card style={{ padding: 16 }}>
        <Row>
          <View
            style={{
              padding: 11,
              borderRadius: 12,
              backgroundColor: petrol ? '#fff0ef' : '#edf4ff',
            }}
          >
            <Icon name="gas-station" color={petrol ? red : blue} size={28} />
          </View>
          <View style={{ flex: 1 }}>
            <T bold size={17}>
              {petrol ? 'Petrol · ' : ''}
              {name}
            </T>
            <T color={muted} size={14}>
              {soldOut ? 'Sold out nearby' : money(price) + ' per litre'}
            </T>
          </View>
          {!soldOut && <Icon name="chevron-right" color={muted} />}
        </Row>
      </Card>
    </Pressable>
  )
}

export default function Home({
  data: { user, products, stations, orders },
  go,
}) {
  const active = orders.find((order) => !terminal(order))
  const firstName = user.name?.trim().split(/\s+/)[0]
  return (
    <>
      <Row>
        <T bold size={25} style={{ flex: 1 }}>
          {firstName ? 'Hi, ' + firstName : 'FuelGo'}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() => go('Notifications')}
          style={{ padding: 10 }}
        >
          <Icon name="bell-outline" color={ink} />
        </Pressable>
      </Row>
      <Pressable accessibilityRole="button" onPress={() => go('Location')}>
        <Card style={{ backgroundColor: red }}>
          <Row>
            <Icon name="map-marker-outline" color="white" size={29} />
            <View style={{ flex: 1 }}>
              <T size={14} color="white">
                {user.address
                  ? 'Deliver to ' + (user.address.label || 'this address')
                  : 'Where do you need fuel?'}
              </T>
              <T bold color="white" size={17}>
                {user.address?.line || 'Choose a location'}
              </T>
            </View>
            <Icon name="chevron-right" color="white" />
          </Row>
        </Card>
      </Pressable>
      {active && (
        <Pressable
          accessibilityRole="button"
          onPress={() => go('Order', active._id)}
        >
          <Row>
            <Icon name="truck-outline" />
            <View style={{ flex: 1 }}>
              <T bold>{status[active.status]}</T>
              <T color={muted}>
                {active.qty} L of {active.fuel} · {active.station}
              </T>
            </View>
            <Icon name="chevron-right" color={muted} />
          </Row>
        </Pressable>
      )}
      <View style={{ gap: 11 }}>
        <T bold size={20}>
          Choose your fuel
        </T>
        {products.map((product) => (
          <FuelOption
            key={product.id}
            product={product}
            hasAddress={!!user.address}
            onPress={() =>
              user.address ? go('Product', product.id) : go('Location')
            }
          />
        ))}
      </View>
      {user.address ? (
        <View style={{ gap: 6 }}>
          <T size={19} bold>
            Open nearby
          </T>
          {!stations.length && (
            <T color={muted}>
              No stations are open within 15 km. Try another address or check
              back later.
            </T>
          )}
          {stations.map((station) => (
            <Row
              key={station._id}
              style={{
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderColor: '#e3e5e9',
              }}
            >
              <View style={{ flex: 1 }}>
                <T bold>{station.name}</T>
                <T size={13} color={muted}>
                  {station.petrol} L petrol · {station.diesel} L diesel
                </T>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <T bold>{station.km} km</T>
                <T size={13} color={muted}>
                  ~{station.eta} min
                </T>
              </View>
            </Row>
          ))}
        </View>
      ) : (
        <T color={muted}>
          Choose a delivery address to see which stations have fuel nearby.
        </T>
      )}
    </>
  )
}
