import React, { useState } from 'react'
import { View, Pressable, Platform, Image } from 'react-native'
import { T, Row, Btn, Field, Icon, Link, red, muted } from '../ui'
import { request, session } from '../api'
export default function Auth({ run, login, busy }) {
  const [mode, set] = useState('Sign in'),
    [form, update] = useState({}),
    [remember, save] = useState(true),
    [agree, accept] = useState(false)
  const signup = mode === 'Sign up',
    reset = mode === 'Reset password',
    forgot = mode === 'Forgot password'
  const field = (key, label, placeholder, props) => (
    <Field
      {...{ label, placeholder }}
      value={form[key] || ''}
      onChangeText={(v) => update({ ...form, [key]: v })}
      {...props}
    />
  )
  function submit() {
    run(async () => {
      if (forgot) {
        await request('forgot', { email: form.email })
        set('Reset password')
        return
      }
      if (reset) {
        await request('reset', form)
        update({ email: form.email })
        set('Sign in')
        return
      }
      const { token } = await request(signup ? 'register' : 'login', {
        ...form,
        agree,
      })
      if (remember) await session.set(token)
      login(token)
    })
  }
  return (
    <View style={{ gap: 19, paddingTop: 8 }}>
      <T
        size={39}
        color={red}
        bold
        style={{
          letterSpacing: -2.2,
          textAlign: 'center',
          fontStyle: 'italic',
        }}
      >
        FuelGo
      </T>
      {mode === 'Sign in' && (
        <Image
          source={require('../../assets/colombo.png')}
          accessible={false}
          resizeMode="contain"
          style={{ width: '100%', height: 108 }}
        />
      )}
      <Row style={{ gap: 0, marginBottom: 8 }}>
        {['Sign in', 'Sign up'].map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              set(m)
              update({ email: form.email })
            }}
            style={{
              flex: 1,
              alignItems: 'center',
              padding: 13,
              borderBottomWidth: 3,
              borderColor: mode === m ? red : '#eef0f3',
            }}
          >
            <T bold color={mode === m ? red : muted} size={17}>
              {m}
            </T>
          </Pressable>
        ))}
      </Row>
      {(forgot || reset) && (
        <T bold size={22}>
          {mode}
        </T>
      )}
      {signup &&
        field('name', 'Full name', 'Enter your full name', {
          icon: 'account-outline',
          autoCapitalize: 'words',
        })}
      {field('email', 'Email', 'you@example.com', {
        icon: 'email-outline',
        keyboardType: 'email-address',
        autoComplete: 'email',
      })}
      {signup &&
        field('phone', 'Phone number', '07X XXX XXXX', {
          icon: 'phone-outline',
          keyboardType: 'phone-pad',
        })}
      {reset && (
        <>
          <T>Check your inbox for a reset code. It expires in 15 minutes.</T>
          {field('code', 'Reset code', 'Enter code')}
        </>
      )}
      {!forgot &&
        field(
          'password',
          reset ? 'New password' : 'Password',
          signup || reset ? 'At least 10 characters' : 'Enter your password',
          {
            secret: true,
            autoComplete: signup || reset ? 'new-password' : 'current-password',
          },
        )}
      {!forgot && !reset && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: signup ? agree : remember }}
          onPress={() => (signup ? accept(!agree) : save(!remember))}
        >
          <Row style={{ justifyContent: 'flex-start' }}>
            <Icon
              name={
                (signup ? agree : remember)
                  ? 'checkbox-marked'
                  : 'checkbox-blank-outline'
              }
            />
            <T style={{ flex: 1 }} size={14}>
              {signup
                ? 'I agree to the service terms and privacy notice below.'
                : Platform.OS === 'web'
                  ? 'Remember me in this tab'
                  : 'Remember me'}
            </T>
          </Row>
        </Pressable>
      )}
      {signup && (
        <T size={13} color={muted}>
          Choose a place where fuel delivery is allowed. The station must accept
          your order. We save your profile, addresses and orders. Your rider
          sees your address and phone number during delivery. Stripe handles
          card payments.
        </T>
      )}
      <Btn disabled={busy || (signup && !agree)} onPress={submit}>
        {busy ? 'Please wait…' : forgot ? 'Email reset code' : mode}
      </Btn>
      {!signup && (
        <View style={{ alignItems: 'center' }}>
          <Link
            onPress={() => set(forgot || reset ? 'Sign in' : 'Forgot password')}
          >
            {forgot || reset ? 'Back to sign in' : 'Forgot password?'}
          </Link>
        </View>
      )}
    </View>
  )
}
