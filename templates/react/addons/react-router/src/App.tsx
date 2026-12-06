import { useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import About from './pages/About'

function Home() {
  const [count, setCount] = useState(0)
  return (
    <>
      <h1 className="text-3xl font-bold text-indigo-600">@@APP_NAME@@</h1>
      <p className="mt-2 text-slate-600">React + Vite + Tailwind + Router starter. Edit <code>src/App.tsx</code>.</p>
      <button
        className="mt-6 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
        onClick={() => setCount((c) => c + 1)}
      >
        Clicked {count} times
      </button>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <main className="mx-auto max-w-2xl p-8">
        <nav className="mb-8 flex gap-4 text-indigo-600 underline">
          <Link to="/">Home</Link>
          <Link to="/about">About</Link>
        </nav>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
