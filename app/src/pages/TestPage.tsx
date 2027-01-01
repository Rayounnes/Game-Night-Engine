import { ExternalLink } from 'lucide-react'
import { ManualPanel } from '../components/ManualPanel'
import { TestControlDock } from '../components/TestControlDock'
import { isHostedOnline } from '../hostSocket'
import { useRoom } from '../useRoom'

export function TestPage() {
  const { socket, state, connected } = useRoom('host')

  return (
    <main className="test-mode-page">
      <header className="test-mode-header">
        <div>
          <p className="eyebrow">MODE TEST{isHostedOnline() ? '' : ' · LOCAL UNIQUEMENT'}</p>
          <h1>Pilote la soirée.</h1>
        </div>
        <div className="test-mode-header-actions">
          <span><i className={connected ? 'is-live' : ''} />{connected ? 'Connecté' : 'Déconnecté'}</span>
          <a href="/screen" target="_blank">
            Grand écran
            <ExternalLink aria-hidden="true" />
          </a>
        </div>
      </header>

      <div className="test-mode-main">
        <section className="test-tv-frame" aria-label="Aperçu du grand écran">
          <iframe src="/screen" title="Aperçu du grand écran" />
        </section>
        <ManualPanel socket={socket} state={state} />
      </div>

      <TestControlDock socket={socket} state={state} />
    </main>
  )
}
