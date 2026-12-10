import { MotionConfig } from 'motion/react'
import './App.css'
import { HostPage } from './pages/HostPage'
import { PlayerPage } from './pages/PlayerPage'
import { ScreenPage } from './pages/ScreenPage'

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <CurrentPage />
    </MotionConfig>
  )
}

function CurrentPage() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'

  if (path === '/play') return <PlayerPage />
  if (path === '/screen') return <ScreenPage />
  if (path === '/host' || path === '/') return <HostPage />

  return (
    <main className="not-found">
      <h1>Page introuvable</h1>
      <a href="/host">Retour à la console</a>
    </main>
  )
}

export default App
