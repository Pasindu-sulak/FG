import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  ScrollView,
  Pressable,
  BackHandler,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  AppState,
} from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { request, session } from './src/api'
import { Row, T, Icon, red, muted, Link } from './src/ui'
import Auth from './src/screens/Auth'
import Home from './src/screens/Home'
import { Address, Product, Review } from './src/screens/Shop'
import { Activity, Notifications, Order } from './src/screens/Orders'
import { Account, Operations } from './src/screens/Operations'
const screens = {
  Location: Address,
  Home,
  Product,
  Review,
  Activity,
  Notifications,
  Order,
  Account,
}
const titles = {
  Location: 'Select location',
  Product: 'How much fuel?',
  Review: 'Review your order',
  Order: 'Delivery tracking',
}
function Shell() {
  const [token, login] = useState(),
    [data, set] = useState(),
    [busy, wait] = useState(false),
    [error, alert] = useState(''),
    [stack, nav] = useState([{ name: 'Home' }])
  const seq = useRef(0),
    lock = useRef(false)
  const { name, params } = stack[stack.length - 1]
  const api = (path, body) => request(path, body, token)
  function logout() {
    if (token) api('logout', {}).catch(() => {})
    session.clear()
    seq.current++
    login(null)
    set(null)
    nav([{ name: 'Home' }])
    alert('')
  }
  async function refresh() {
    const id = ++seq.current
    try {
      const next = await api('state')
      if (id === seq.current) set(next)
    } catch (e) {
      if (id !== seq.current) return
      if (e.status === 401) logout()
      alert(e.message)
    }
  }
  useEffect(() => {
    Promise.resolve(session.get())
      .then((x) => login(x || null))
      .catch(() => login(null))
  }, [])
  useEffect(() => {
    if (!token) return
    let live = true,
      timer
    const poll = async () => {
      if (AppState.currentState !== 'background' && !lock.current)
        await refresh()
      if (live) timer = setTimeout(poll, 6000)
    }
    poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [token])
  function back() {
    alert('')
    nav((a) => (a.length > 1 ? a.slice(0, -1) : a))
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length === 1) return false
      back()
      return true
    })
    return () => sub.remove()
  }, [stack])
  async function run(fn) {
    if (lock.current) return
    lock.current = true
    wait(true)
    alert('')
    try {
      await fn()
    } catch (e) {
      if (e.status === 401 && token) logout()
      alert(e.message)
    } finally {
      wait(false)
      lock.current = false
    }
  }
  const post = async (path, body) => {
    const result = await api(path, body)
    await refresh()
    return result
  }
  function go(name, params) {
    alert('')
    nav((a) => [...a, { name, params }])
  }
  function replace(name, params) {
    nav([{ name: 'Activity' }, { name, params }])
  }
  const Screen =
    name === 'Home' && data?.user.role !== 'customer'
      ? Operations
      : screens[name]
  const props = {
    token,
    login,
    data,
    go,
    replace,
    back,
    run,
    busy,
    post,
    api,
    params,
    logout,
  }
  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: token ? '#f6f7f9' : 'white',
        maxWidth: 560,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {error !== '' && (
          <Pressable
            onPress={() => {
              alert('')
              if (token) refresh()
            }}
            style={{ padding: 14, backgroundColor: '#ffebed' }}
          >
            <T color={red}>{error} ×</T>
          </Pressable>
        )}
        {data && name !== 'Home' && (
          <Row style={{ padding: 16 }}>
            {stack.length > 1 ? (
              <Pressable accessibilityLabel="Back" hitSlop={12} onPress={back}>
                <Icon name="chevron-left" color={muted} />
              </Pressable>
            ) : (
              <View style={{ width: 23 }} />
            )}
            <T bold size={17}>
              {titles[name] || name}
            </T>
            <View style={{ width: 23 }} />
          </Row>
        )}
        <ScrollView
          key={name + (token ? 'in' : 'out')}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 21,
            paddingBottom: 32,
            gap: 20,
            flexGrow: 1,
          }}
        >
          {token === null ? (
            <Auth {...props} />
          ) : data ? (
            <Screen {...props} />
          ) : (
            <>
              <ActivityIndicator color={red} />
              {token && <Link onPress={logout}>Sign out</Link>}
            </>
          )}
        </ScrollView>
        {data && stack.length === 1 && (
          <Row
            style={{
              backgroundColor: 'white',
              paddingVertical: 12,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              boxShadow: '0 -3px 18px #11182709',
            }}
          >
            {Object.entries({
              Home: 'home-outline',
              Activity: 'receipt-text-outline',
              Account: 'account-outline',
            }).map(([tab, icon]) => {
              const color = tab === name ? red : muted
              return (
                <Pressable
                  key={tab}
                  style={{ flex: 1, alignItems: 'center' }}
                  onPress={() => {
                    alert('')
                    nav([{ name: tab }])
                    refresh()
                  }}
                >
                  <Icon name={icon} color={color} />
                  <T size={12} color={color} bold>
                    {tab}
                  </T>
                </Pressable>
              )
            })}
          </Row>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
export default function App() {
  return (
    <SafeAreaProvider style={{ backgroundColor: '#e7e9ee' }}>
      <Shell />
    </SafeAreaProvider>
  )
}
