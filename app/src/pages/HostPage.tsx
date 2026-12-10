import { PlayerAvatar } from '../components/PlayerAvatar'
import type { ShowView } from '../types'
import { useRoom } from '../useRoom'

export function HostPage() {
  const { socket, state, connected } = useRoom()

  function setView(showView: ShowView) {
    socket.emit('host:set-view', showView)
  }

  return (
    <main className="host-page">
      <header className="host-header">
        <div>
          <p className="eyebrow">CONSOLE HÔTE</p>
          <h1>VICE CITY BABY</h1>
        </div>
        <div className="host-status">
          <span className={`connection-dot ${connected ? 'is-live' : ''}`} />
          {connected ? 'Connecté' : 'Déconnecté'}
        </div>
      </header>

      <section className="host-grid">
        <article className="host-panel room-panel">
          <div className="panel-heading">
            <div>
              <span>SALLE</span>
              <strong>{state.roomCode || '------'}</strong>
            </div>
            <button
              className={state.roomOpen ? 'danger-button' : 'primary-button'}
              onClick={() => socket.emit('host:set-room-open', !state.roomOpen)}
              type="button"
            >
              {state.roomOpen ? 'Fermer' : 'Ouvrir'}
            </button>
          </div>
          <dl className="room-details">
            <div><dt>Adresse joueurs</dt><dd>{state.guestUrl || 'Chargement…'}</dd></div>
            <div><dt>Joueurs</dt><dd>{state.players.length}/8</dd></div>
            <div><dt>Écran actuel</dt><dd>{state.showView}</dd></div>
          </dl>
          <a className="secondary-button" href="/screen" target="_blank">Ouvrir le grand écran</a>
        </article>

        <article className="host-panel player-panel">
          <div className="panel-title-row">
            <h2>Joueurs</h2>
            <span>{state.players.filter((player) => player.connected).length} en ligne</span>
          </div>
          <div className="host-player-list">
            {state.players.length === 0 && (
              <p className="empty-message">Les joueurs apparaîtront ici.</p>
            )}
            {state.players.map((player) => (
              <div className="host-player-row" key={player.id}>
                <PlayerAvatar avatar={player.avatar} size="small" />
                <div>
                  <strong>{player.nickname}</strong>
                  <span>{player.connected ? 'En ligne' : 'Déconnecté'}</span>
                </div>
                <button
                  aria-label={`Retirer ${player.nickname}`}
                  onClick={() => socket.emit('host:remove-player', player.id)}
                  type="button"
                >
                  Retirer
                </button>
              </div>
            ))}
          </div>
        </article>

        <article className="host-panel control-panel">
          <div className="panel-title-row">
            <h2>Écran</h2>
            <span>Première étape</span>
          </div>
          <div className="control-buttons">
            <button
              className={state.showView === 'lobby' ? 'active' : ''}
              onClick={() => setView('lobby')}
              type="button"
            >
              Lobby
            </button>
            <button
              className={state.showView === 'teams' ? 'active' : ''}
              disabled
              onClick={() => setView('teams')}
              type="button"
            >
              Équipes
            </button>
            <button
              className={state.showView === 'game' ? 'active' : ''}
              disabled
              onClick={() => setView('game')}
              type="button"
            >
              Jeu
            </button>
          </div>
          <p className="host-note">Le Quiz et les équipes arrivent dans la prochaine étape.</p>
        </article>
      </section>
    </main>
  )
}
