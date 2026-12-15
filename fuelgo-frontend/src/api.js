import { Platform } from 'react-native'
import * as Storage from 'expo-secure-store'
import Constants from 'expo-constants'
const web = Platform.OS === 'web'
const host = web
  ? location.hostname
  : Constants.expoConfig?.hostUri?.split(':')[0]
const base =
  process.env.EXPO_PUBLIC_API_URL ||
  (web && !__DEV__
    ? location.origin + '/api'
    : __DEV__
      ? 'http://' + (host || 'localhost') + ':3000/api'
      : '')
export const session = {
  get: () =>
    web ? sessionStorage.getItem('fuelgo') : Storage.getItemAsync('fuelgo'),
  set: (t) =>
    web
      ? sessionStorage.setItem('fuelgo', t)
      : Storage.setItemAsync('fuelgo', t),
  clear: () =>
    web
      ? sessionStorage.removeItem('fuelgo')
      : Storage.deleteItemAsync('fuelgo'),
}
export async function request(path, body, token) {
  if (
    !base ||
    (!__DEV__ &&
      !base.startsWith('https://') &&
      !/^http:\/\/(localhost|127\.0\.0\.1):/.test(base))
  )
    throw Error('Configure a secure API address.')
  const control = new AbortController(),
    timer = setTimeout(() => control.abort(), 20000)
  try {
    const res = await fetch(base + '/' + path, {
      method: body ? 'POST' : 'GET',
      signal: control.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json()
    if (!res.ok)
      throw Object.assign(Error(data.error || 'Please retry.'), {
        status: res.status,
      })
    return data
  } catch (e) {
    if (e.status) throw e
    throw Error(
      path === 'orders'
        ? 'We lost the connection. Check Activity before placing the order again.'
        : 'Can’t reach FuelGo. Check your connection and try again.',
    )
  } finally {
    clearTimeout(timer)
  }
}
