import React from 'react'
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native'
import { MaterialCommunityIcons } from '@expo/vector-icons'
export const red = '#df192e',
  ink = '#181c26',
  blue = '#095cea',
  muted = '#626875'
export const money = (n) => 'Rs. ' + n.toLocaleString('en-US')
export const status = {
  unpaid: 'Awaiting payment',
  pending: 'Waiting for station',
  accepted: 'Preparing fuel',
  ready: 'Ready for pickup',
  transit: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  rejected: 'Declined by station',
}
export const terminal = (o) =>
  ['delivered', 'cancelled', 'rejected'].includes(o.status)
export function Icon({ name, color = red, size = 23 }) {
  return <MaterialCommunityIcons {...{ name, color, size }} />
}
export function T({ children, size = 15, bold, color = ink, style }) {
  return (
    <Text
      style={[
        {
          fontSize: size,
          lineHeight: Math.round(size * 1.38),
          fontWeight: bold ? '700' : '400',
          color,
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}
export function Row({ children, style }) {
  return <View style={[s.row, style]}>{children}</View>
}
export function Card({ children, style }) {
  return <View style={[s.card, style]}>{children}</View>
}
export function Btn({ children, onPress, light, disabled, icon, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        {
          backgroundColor: light ? '#fff0f1' : red,
          opacity: disabled ? 0.45 : pressed ? 0.74 : 1,
        },
        style,
      ]}
    >
      {icon && <Icon name={icon} color={light ? red : 'white'} size={20} />}
      <T
        style={{ flexShrink: 1, textAlign: 'center' }}
        bold
        color={light ? red : 'white'}
      >
        {children}
      </T>
    </Pressable>
  )
}
export function Link({ children, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={onPress}
      style={{ paddingVertical: 7 }}
    >
      <T size={14} bold color={red}>
        {children}
      </T>
    </Pressable>
  )
}
export function Field({ label, value, onChangeText, secret, icon, ...props }) {
  const [show, set] = React.useState(false)
  return (
    <View style={s.field}>
      <T size={13} bold style={s.label}>
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor="#858a93"
        style={s.input}
        secureTextEntry={secret && !show}
        {...{ value, onChangeText }}
        {...props}
      />
      {secret ? (
        <Pressable
          accessibilityLabel="Toggle password visibility"
          hitSlop={10}
          onPress={() => set(!show)}
        >
          <Icon
            name={show ? 'eye-off-outline' : 'eye-outline'}
            color={muted}
            size={20}
          />
        </Pressable>
      ) : (
        icon && <Icon name={icon} color={muted} size={19} />
      )}
    </View>
  )
}
export function Choices({ values, value, set }) {
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      {values.map((v) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityState={{ selected: v === value }}
          onPress={() => set(v)}
          style={[
            s.choice,
            v === value && { backgroundColor: '#fff1f2', borderColor: red },
          ]}
        >
          <T bold size={14} color={v === value ? red : muted}>
            {v}
          </T>
        </Pressable>
      ))}
    </Row>
  )
}
export const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  card: {
    borderRadius: 14,
    padding: 19,
    gap: 14,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#eaebef',
  },
  btn: {
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 50,
    gap: 7,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 9,
    borderColor: '#cdd1d9',
    paddingHorizontal: 13,
    marginTop: 6,
    backgroundColor: '#fff',
  },
  label: {
    position: 'absolute',
    top: -10,
    left: 10,
    paddingHorizontal: 4,
    backgroundColor: 'white',
  },
  input: {
    flex: 1,
    minHeight: 55,
    fontSize: 16,
    color: ink,
    paddingVertical: 10,
  },
  choice: {
    minWidth: 58,
    flexGrow: 1,
    alignItems: 'center',
    padding: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#d6d9df',
    backgroundColor: 'white',
  },
})
