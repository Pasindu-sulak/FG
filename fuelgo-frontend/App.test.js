import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react-native'
import People from './src/screens/People'
import Home from './src/screens/Home'
import { Product, Review } from './src/screens/Shop'
jest.mock('./src/Map', () => () => null)
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }))
const data = {
  products: [{ id: 'petrol', name: 'Octane 95', price: 380, available: 2 }],
  fee: 20,
  user: { address: { line: 'Main Road' } },
  stations: [{ name: 'East', petrol: 2, eta: 15 }],
}
test('quantity is limited by stock and persists into checkout', () => {
  const go = jest.fn()
  render(<Product data={data} params="petrol" go={go} />)
  fireEvent.press(screen.getByText('+'))
  expect(screen.getByText('+')).toBeDisabled()
  expect(screen.getByText('Rs. 760')).toBeOnTheScreen()
  fireEvent.press(screen.getByText(/Review order/))
  expect(go).toHaveBeenCalledWith(
    'Review',
    expect.objectContaining({ qty: 2, fee: 20, price: 380 }),
  )
})
test('price changes prevent confirmation', () => {
  render(
    <Review
      data={data}
      params={{ price: 379, qty: 1, fee: 20, fuel: 'petrol' }}
    />,
  )
  expect(screen.getByText(/Place order/)).toBeDisabled()
})

test('choosing fuel without an address opens the map first', () => {
  const go = jest.fn()
  render(
    <Home
      data={{ ...data, user: { name: 'Nimal Silva' }, orders: [] }}
      go={go}
    />,
  )
  expect(screen.getByText('Hi, Nimal')).toBeOnTheScreen()
  fireEvent.press(screen.getByText(/Octane 95/))
  expect(go).toHaveBeenCalledWith('Location')
})

test('a customer can open an active order while nearby fuel is sold out', () => {
  const go = jest.fn()
  render(
    <Home
      data={{
        ...data,
        user: { address: { label: 'Work', line: 'Main Road' } },
        stations: [],
        products: [{ ...data.products[0], available: 0 }],
        orders: [
          {
            _id: 'abc',
            qty: 2,
            fuel: 'petrol',
            status: 'transit',
            station: 'East',
          },
        ],
      }}
      go={go}
    />,
  )
  expect(screen.getByText('Sold out nearby')).toBeDisabled()
  fireEvent.press(screen.getByText('On the way'))
  expect(go).toHaveBeenCalledWith('Order', 'abc')
})

test('admin must choose a station when registering an operator', async () => {
  const post = jest.fn().mockResolvedValue({})
  render(
    <People
      data={{
        user: { _id: 'admin' },
        users: [],
        stations: [{ _id: 'east', name: 'East' }],
      }}
      run={(fn) => fn()}
      post={post}
    />,
  )
  fireEvent.press(screen.getByText('Add person'))
  fireEvent.changeText(screen.getByLabelText('Full name'), 'New Operator')
  fireEvent.changeText(screen.getByLabelText('Email'), 'new@example.com')
  fireEvent.changeText(screen.getByLabelText('Phone number'), '0771234567')
  fireEvent.changeText(screen.getByLabelText('Password'), 'test-password')
  fireEvent.press(screen.getByText('operator'))
  expect(screen.getByText('Create account')).toBeDisabled()
  fireEvent.press(screen.getByText('East'))
  fireEvent.press(screen.getByText('Create account'))
  expect(
    await screen.findByText('Account created for New Operator'),
  ).toBeOnTheScreen()
  expect(post).toHaveBeenCalledWith(
    'users/create',
    expect.objectContaining({
      role: 'operator',
      stationId: 'east',
      email: 'new@example.com',
    }),
  )
})
