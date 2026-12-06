import { FormEvent, useRef, useState } from 'react'

type Msg = { role: 'user' | 'assistant'; content: string }

export default function App() {
  const [messages, setMessages] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    const next: Msg[] = [...messages, { role: 'user', content: text }]
    setMessages(next)
    setText('')
    setBusy(true)
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: next }) })
      const data = await r.json()
      setMessages([...next, { role: 'assistant', content: r.ok ? data.reply : `Error: ${data.detail ?? r.status}` }])
    } catch (err) {
      setMessages([...next, { role: 'assistant', content: `Error: ${(err as Error).message}` }])
    } finally {
      setBusy(false)
      setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    }
  }

  return (
    <main className="mx-auto flex h-screen max-w-2xl flex-col p-6">
      <h1 className="text-2xl font-bold text-indigo-600">@@APP_NAME@@</h1>
      <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
        {messages.length === 0 && <p className="text-slate-500">Ask something to get started.</p>}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
            <span className={`inline-block max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 ${m.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200'}`}>{m.content}</span>
          </div>
        ))}
        {busy && <p className="text-slate-400">Thinking…</p>}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="mt-4 flex gap-2">
        <input className="flex-1 rounded-lg border border-slate-300 px-3 py-2" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message" />
        <button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-50">Send</button>
      </form>
    </main>
  )
}
