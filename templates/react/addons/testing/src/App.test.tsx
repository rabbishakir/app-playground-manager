import { render, screen, fireEvent } from '@testing-library/react'
import App from './App'

test('counter increments', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /clicked 0 times/i }))
  expect(screen.getByRole('button', { name: /clicked 1 times/i })).toBeInTheDocument()
})
