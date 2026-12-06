import { useState } from 'react'

export default function App() {
  const [count, setCount] = useState(0)
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-3xl font-bold text-indigo-600">@@APP_NAME@@</h1>
      <p className="mt-2 text-slate-600">React + Vite + Tailwind starter. Edit <code>src/App.tsx</code>.</p>
      <button
        className="mt-6 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
        onClick={() => setCount((c) => c + 1)}
      >
        Clicked {count} times
      </button>
    </main>
  )
}
