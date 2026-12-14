import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react-native'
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
  fireEvent.press(screen.getByText(/Checkout now/))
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
  expect(screen.getByText(/Order now/)).toBeDisabled()
})
