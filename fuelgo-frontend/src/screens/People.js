import React, { useState } from 'react'
import { Pressable } from 'react-native'
import { T, Btn, Card, Choices, Field, Icon, Row, muted, red } from '../ui'

const roles = ['customer', 'operator', 'rider', 'admin']

function PersonForm({ person, stations, onSave, cancel, busy }) {
  const [role, setRole] = useState(person?.role || 'customer')
  const [stationId, setStation] = useState(person?.stationId)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const needsStation =
    role === 'operator' && !stations.some((s) => s._id === stationId)

  function submit() {
    const access = { role, stationId: role === 'operator' ? stationId : null }
    if (person) onSave('users', { id: person._id, ...access })
    else onSave('users/create', { name, email, phone, password, ...access })
  }

  return (
    <Card>
      <T bold size={19}>
        {person ? person.name : 'New account'}
      </T>
      {person ? (
        <T color={muted}>{person.email}</T>
      ) : (
        <>
          <Field
            label="Full name"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            maxLength={80}
          />
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCorrect={false}
          />
          <Field
            label="Phone number"
            placeholder="07X XXX XXXX"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <Field
            label="Password"
            placeholder="At least 10 characters"
            secret
            value={password}
            onChangeText={setPassword}
            autoComplete="new-password"
            maxLength={128}
          />
        </>
      )}
      <T bold>Role</T>
      <Choices values={roles} value={role} set={setRole} />
      {role === 'admin' && (
        <T color={red}>
          Admins can manage all accounts, stations, prices and orders.
        </T>
      )}
      {role === 'operator' && (
        <>
          <T bold>Choose a station</T>
          {!stations.length && (
            <T color={muted}>Add a station in Stations first.</T>
          )}
          {stations.map((station) => (
            <Pressable
              key={station._id}
              accessibilityRole="radio"
              accessibilityState={{ checked: stationId === station._id }}
              onPress={() => setStation(station._id)}
            >
              <Row style={{ minHeight: 44 }}>
                <Icon
                  name={
                    stationId === station._id
                      ? 'radiobox-marked'
                      : 'radiobox-blank'
                  }
                />
                <T style={{ flex: 1 }}>{station.name}</T>
              </Row>
            </Pressable>
          ))}
        </>
      )}
      <Btn disabled={busy || needsStation} onPress={submit}>
        {person ? 'Save role' : 'Create account'}
      </Btn>
      <Btn light disabled={busy} onPress={cancel}>
        Cancel
      </Btn>
    </Card>
  )
}

export default function People({
  data: { user, users, stations },
  run,
  post,
  busy,
}) {
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState('')
  function edit(person) {
    setMessage('')
    setEditing(person)
  }
  function save(path, body) {
    run(async () => {
      await post(path, body)
      setEditing(null)
      setMessage(
        path === 'users/create'
          ? 'Account created for ' + body.name.trim()
          : 'Role updated.',
      )
    })
  }
  if (editing)
    return (
      <PersonForm
        person={editing.person}
        stations={stations}
        busy={busy}
        onSave={save}
        cancel={() => edit(null)}
      />
    )
  return (
    <>
      <Btn icon="account-plus-outline" onPress={() => edit({})}>
        Add person
      </Btn>
      {!!message && <T bold>{message}</T>}
      {users
        .filter((person) => person._id !== user._id)
        .map((person) => {
          const station = stations.find((s) => s._id === person.stationId)
          return (
            <Card key={person._id}>
              <T bold size={17}>
                {person.name}
              </T>
              <T>{person.email}</T>
              <T color={muted}>
                {person.role}
                {station ? ' · ' + station.name : ''}
                {person.disabled ? ' · Disabled' : ''}
              </T>
              <Btn light onPress={() => edit({ person })}>
                Edit role
              </Btn>
              <Btn
                light
                disabled={busy}
                onPress={() =>
                  run(() =>
                    post('users', {
                      id: person._id,
                      disabled: !person.disabled,
                    }),
                  )
                }
              >
                {person.disabled ? 'Enable account' : 'Disable account'}
              </Btn>
            </Card>
          )
        })}
    </>
  )
}
