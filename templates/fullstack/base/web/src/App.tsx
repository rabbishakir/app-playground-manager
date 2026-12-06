import { FormEvent, useEffect, useState } from 'react'

type Note = { id: number; text: string; created_at: string }

export default function App() {
  const [notes, setNotes] = useState<Note[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    try {
      const r = await fetch('/api/notes')
      if (!r.ok) throw new Error(`API returned ${r.status}`)
      setNotes(await r.json())
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  useEffect(() => { load() }, [])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    await fetch('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) })
    setText('')
    load()
  }
  const remove = async (id: number) => {
    await fetch(`/api/notes/${id}`, { method: 'DELETE' })
    load()
  }

  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-3xl font-bold text-indigo-600">@@APP_NAME@@</h1>
      <p className="mt-1 text-slate-600">React + Express + PostgreSQL. Notes are stored in your project database.</p>
      <form onSubmit={add} className="mt-6 flex gap-2">
        <input className="flex-1 rounded-lg border border-slate-300 px-3 py-2" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note" />
        <button className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700">Add</button>
      </form>
      {error && <p className="mt-4 text-red-600">{error}</p>}
      <ul className="mt-6 space-y-2">
        {notes.map((n) => (
          <li key={n.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
            <span>{n.text}</span>
            <button onClick={() => remove(n.id)} className="text-sm text-red-600 hover:underline">Delete</button>
          </li>
        ))}
      </ul>
    </main>
  )
}
