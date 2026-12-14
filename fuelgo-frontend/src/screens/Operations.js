import React, { useState } from 'react'
import { Platform } from 'react-native'
import Constants from 'expo-constants'
import { T, Btn, Card, Choices, Field, Link, Row, muted } from '../ui'
import { Activity } from './Orders'
function Edit({ source, keys, title, save, busy }) {
  const [form, set] = useState(source)
  return (
    <Card>
      <T bold size={17}>
        {title}
      </T>
      {keys.map((k) => (
        <Field
          key={k}
          label={k[0].toUpperCase() + k.slice(1)}
          value={String(form[k] ?? '')}
          onChangeText={(v) => set({ ...form, [k]: v })}
        />
      ))}
      {source.open !== undefined && (
        <Choices
          values={['Open', 'Closed']}
          value={form.open ? 'Open' : 'Closed'}
          set={(v) => set({ ...form, open: v === 'Open' })}
        />
      )}
      <Btn disabled={busy} onPress={() => save(form)}>
        Save changes
      </Btn>
    </Card>
  )
}
function Member({ u, stations, save }) {
  const [role, set] = useState(u.role)
  return (
    <Card>
      <T bold>{u.name}</T>
      <T>
        {u.email} · {u.role}
      </T>
      <Choices
        values={['customer', 'operator', 'rider', 'admin']}
        value={role}
        set={set}
      />
      {role === 'operator' ? (
        stations.map((s) => (
          <Link
            key={s._id}
            onPress={() => save({ id: u._id, role, stationId: s._id })}
          >
            Assign to {s.name}
          </Link>
        ))
      ) : (
        <Link onPress={() => save({ id: u._id, role })}>Apply role</Link>
      )}
      <Btn light onPress={() => save({ id: u._id, disabled: !u.disabled })}>
        {u.disabled ? 'Enable account' : 'Disable account'}
      </Btn>
    </Card>
  )
}
export function Operations(props) {
  const {
    data: { user, stations, users, prices },
    run,
    post,
    busy,
  } = props
  const [tab, set] = useState('Orders')
  const admin = user.role === 'admin'
  const save = (path) => (body) => run(() => post(path, body))
  const keys = admin
    ? ['name', 'latitude', 'longitude', 'petrol', 'diesel']
    : ['petrol', 'diesel']
  return (
    <>
      <T bold size={22}>
        {admin
          ? 'Administration'
          : user.role === 'rider'
            ? 'My deliveries'
            : 'Station dashboard'}
      </T>
      {user.role !== 'rider' && (
        <Choices
          values={
            admin
              ? ['Orders', 'Stations', 'People', 'Prices']
              : ['Orders', 'Stock']
          }
          value={tab}
          set={set}
        />
      )}
      {tab === 'Orders' && <Activity {...props} />}
      {tab === 'People' &&
        users
          .filter((u) => u._id !== user._id)
          .map((u) => (
            <Member
              key={u._id + u.role}
              {...{ u, stations }}
              save={save('users')}
            />
          ))}
      {tab === 'Prices' && (
        <Edit
          title="LKR per litre and delivery fee"
          source={prices}
          keys={['petrol', 'diesel', 'fee']}
          busy={busy}
          save={save('prices')}
        />
      )}
      {['Stations', 'Stock'].includes(tab) && (
        <>
          <T color={muted}>
            Enter unreserved stock in litres. Only open licensed stations
            verified for delivery.
          </T>
          {stations.map((s) => (
            <Edit
              key={s._id + s.version}
              title={s.name}
              source={s}
              keys={keys}
              busy={busy}
              save={save('stations')}
            />
          ))}
          {admin && (
            <Edit
              key={stations.length}
              title="Register station"
              source={{ open: false }}
              keys={keys}
              busy={busy}
              save={save('stations')}
            />
          )}
        </>
      )}
    </>
  )
}
export function Account({ data: { user }, post, run, busy, logout, go }) {
  async function push() {
    const n = await import('expo-notifications')
    if (Platform.OS === 'android')
      await n.setNotificationChannelAsync('default', {
        name: 'Order updates',
        importance: n.AndroidImportance.HIGH,
      })
    if (!(await n.requestPermissionsAsync()).granted)
      throw Error('Allow notifications in device settings.')
    const { data: pushToken } = await n.getExpoPushTokenAsync({
      projectId: Constants.easConfig?.projectId,
    })
    await post('profile/push', { pushToken })
  }
  return (
    <>
      <T bold size={20}>
        {user.email}
      </T>
      <T color={muted}>{user.role}</T>
      <Edit
        source={user}
        title="Contact information"
        keys={['name', 'phone']}
        busy={busy}
        save={({ name, phone }) => run(() => post('profile', { name, phone }))}
      />
      {user.role === 'customer' && (
        <Btn light onPress={() => go('Location')}>
          Saved addresses
        </Btn>
      )}
      <Btn light onPress={() => go('Notifications')}>
        Order notifications
      </Btn>
      {Platform.OS !== 'web' && Constants.easConfig?.projectId && (
        <Btn
          light
          onPress={() =>
            run(
              user.pushEnabled
                ? () => post('profile/push', { pushToken: null })
                : push,
            )
          }
        >
          {user.pushEnabled ? 'Turn off push alerts' : 'Enable push alerts'}
        </Btn>
      )}
      <Btn onPress={logout}>Sign out</Btn>
    </>
  )
}
