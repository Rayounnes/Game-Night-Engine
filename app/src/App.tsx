import { lazy, Suspense } from 'react'
import { MotionConfig } from 'motion/react'
import './App.css'

const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })),
)
const HostPage = lazy(() =>
  import('./pages/HostPage').then((module) => ({ default: module.HostPage })),
)
const PlayerPage = lazy(() =>
  import('./pages/PlayerPage').then((module) => ({ default: module.PlayerPage })),
)
const ScreenPage = lazy(() =>
  import('./pages/ScreenPage').then((module) => ({ default: module.ScreenPage })),
)
const TestPage = lazy(() =>
  import('./pages/TestPage').then((module) => ({ default: module.TestPage })),
)

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<main className="admin-page"><div className="admin-loading">Chargement…</div></main>}>
        <CurrentPage />
      </Suspense>
    </MotionConfig>
  )
}

function CurrentPage() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'

  if (path === '/play') return <PlayerPage />
  if (path === '/screen') return <ScreenPage />
  if (path === '/test') return <TestPage />
  if (path === '/admin') return <AdminPage />
  if (path === '/host' || path === '/') return <HostPage />

  return (
    <main className="not-found">
      <h1>Page introuvable</h1>
      <a href="/host">Retour à la console</a>
    </main>
  )
}

export default App
