export default function Home() {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-3xl font-bold text-indigo-600">@@APP_NAME@@</h1>
      <p className="mt-2 text-slate-600">
        Next.js + Tailwind starter. Edit <code>app/page.tsx</code>. Health check: <a className="underline" href="/api/health">/api/health</a>
      </p>
    </main>
  );
}
