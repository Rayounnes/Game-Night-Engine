import { PlayerAvatar } from '../components/PlayerAvatar'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'

export function HostPage() {
  const { socket, state, connected } = useRoom()
  const quiz = state.quiz
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    quiz.status === 'question',
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const finalQuestion = quiz.questionIndex === quiz.totalQuestions - 1
  const connectedPlayers = state.players.filter((player) => player.connected).length
  const canStart = state.players.length === 8 && connectedPlayers === 8

  function resetQuiz() {
    if (!window.confirm('Recommencer le Quiz et effacer tous les scores ?')) return
    socket.emit('host:quiz-reset')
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
              disabled={quiz.status !== 'idle'}
              onClick={() => socket.emit('host:set-room-open', !state.roomOpen)}
              type="button"
            >
              {state.roomOpen ? 'Fermer' : 'Ouvrir'}
            </button>
          </div>
          <dl className="room-details">
            <div><dt>Adresse joueurs</dt><dd>{state.guestUrl || 'Chargement…'}</dd></div>
            <div><dt>Joueurs</dt><dd>{state.players.length}/8</dd></div>
            <div><dt>Étape</dt><dd>{quizLabel(quiz.status)}</dd></div>
          </dl>
          <a className="secondary-button" href="/screen" target="_blank">Ouvrir le grand écran</a>
        </article>

        <article className="host-panel player-panel">
          <div className="panel-title-row">
            <h2>Joueurs</h2>
            <span>{state.players.filter((player) => player.connected).length} en ligne</span>
          </div>
          <div className="host-player-list">
            {state.players.length === 0 && <p className="empty-message">Les joueurs apparaîtront ici.</p>}
            {state.players.map((player) => (
              <div className="host-player-row" key={player.id}>
                <PlayerAvatar avatar={player.avatar} size="small" />
                <div>
                  <strong>{player.nickname}</strong>
                  <span>
                    {player.team ? `Équipe ${player.team === 'pink' ? 'Vice' : 'City'}` : `${player.quizScore} points`}
                  </span>
                </div>
                {quiz.status === 'idle' && (
                  <button
                    aria-label={`Retirer ${player.nickname}`}
                    onClick={() => socket.emit('host:remove-player', player.id)}
                    type="button"
                  >
                    Retirer
                  </button>
                )}
              </div>
            ))}
          </div>
        </article>

        <article className="host-panel quiz-control-panel">
          <div className="panel-title-row">
            <h2>Vice Quiz</h2>
            <span>{quiz.status === 'question' ? `${seconds}s` : quizLabel(quiz.status)}</span>
          </div>

          {quiz.status === 'idle' && (
            <>
              <p className="host-note">{quiz.totalQuestions} questions. Les 8 joueurs doivent être connectés.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:quiz-start')}
                type="button"
              >
                Démarrer Vice Quiz
              </button>
            </>
          )}

          {(quiz.status === 'question' || quiz.status === 'reveal') && quiz.question && (
            <>
              <div className="host-question-summary">
                <span>QUESTION {quiz.questionIndex + 1}/{quiz.totalQuestions}</span>
                <strong>{quiz.question.prompt}</strong>
                <small>{quiz.answerCount}/{state.players.length} réponses</small>
              </div>
              {quiz.status === 'question' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:quiz-reveal')} type="button">
                  Révéler maintenant
                </button>
              ) : finalQuestion ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:quiz-show-leaderboard')} type="button">
                  Afficher le classement
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:quiz-next')} type="button">
                  Question suivante
                </button>
              )}
            </>
          )}

          {quiz.status === 'leaderboard' && (
            <>
              <p className="host-note">Le classement est affiché. Les scores seront remis à zéro.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:quiz-form-teams')} type="button">
                Former les équipes
              </button>
            </>
          )}

          {quiz.status === 'teams' && (
            <p className="host-note">Les équipes sont formées. Tous les scores sont à zéro.</p>
          )}

          {quiz.status !== 'idle' && (
            <button className="secondary-button host-reset-action" onClick={resetQuiz} type="button">
              Recommencer le Quiz
            </button>
          )}
        </article>
      </section>
    </main>
  )
}

function quizLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Lobby'
    case 'question': return 'Question active'
    case 'reveal': return 'Réponse affichée'
    case 'leaderboard': return 'Classement'
    case 'teams': return 'Équipes formées'
    default: return status
  }
}
