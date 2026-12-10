import { PlayerAvatar } from '../components/PlayerAvatar'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'

export function HostPage() {
  const { socket, state, connected } = useRoom()
  const quiz = state.quiz
  const emojiGang = state.emojiGang
  const streetScramble = state.streetScramble
  const vicePrice = state.vicePrice
  const mostWanted = state.mostWanted
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    quiz.status === 'question',
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const emojiRemainingMs = useCountdown(
    emojiGang.startedAt,
    emojiGang.durationMs,
    emojiGang.status === 'transition' || emojiGang.status === 'clue',
    state.serverNow,
  )
  const emojiSeconds = Math.ceil(emojiRemainingMs / 1000)
  const streetRemainingMs = useCountdown(
    streetScramble.startedAt,
    streetScramble.durationMs,
    streetScramble.status === 'transition' || streetScramble.status === 'round',
    state.serverNow,
  )
  const streetSeconds = Math.ceil(streetRemainingMs / 1000)
  const priceRemainingMs = useCountdown(
    vicePrice.startedAt,
    vicePrice.durationMs,
    vicePrice.status === 'transition' || vicePrice.status === 'round',
    state.serverNow,
  )
  const priceSeconds = Math.ceil(priceRemainingMs / 1000)
  const wantedRemainingMs = useCountdown(
    mostWanted.startedAt,
    mostWanted.durationMs,
    mostWanted.status === 'transition' || mostWanted.status === 'round',
    state.serverNow,
  )
  const wantedSeconds = Math.ceil(wantedRemainingMs / 1000)
  const finalQuestion = quiz.questionIndex === quiz.totalQuestions - 1
  const finalEmojiClue = emojiGang.clueIndex === emojiGang.totalClues - 1
  const finalStreetRound = streetScramble.roundIndex === streetScramble.totalRounds - 1
  const finalPriceRound = vicePrice.roundIndex === vicePrice.totalRounds - 1
  const finalWantedRound = mostWanted.roundIndex === mostWanted.totalRounds - 1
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
              disabled={
                quiz.status !== 'idle' ||
                emojiGang.status !== 'idle' ||
                streetScramble.status !== 'idle' ||
                vicePrice.status !== 'idle' ||
                mostWanted.status !== 'idle'
              }
              onClick={() => socket.emit('host:set-room-open', !state.roomOpen)}
              type="button"
            >
              {state.roomOpen ? 'Fermer' : 'Ouvrir'}
            </button>
          </div>
          <dl className="room-details">
            <div><dt>Adresse joueurs</dt><dd>{state.guestUrl || 'Chargement…'}</dd></div>
            <div><dt>Joueurs</dt><dd>{state.players.length}/8</dd></div>
            <div><dt>Étape</dt><dd>{showLabel(quiz.status, emojiGang.status, streetScramble.status, vicePrice.status, mostWanted.status)}</dd></div>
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
                    {player.team
                      ? `Équipe ${player.team === 'pink' ? 'Vice' : 'City'} · ${player.teamScore} pts`
                      : `${player.quizScore} points`}
                  </span>
                </div>
                {quiz.status === 'idle' &&
                  emojiGang.status === 'idle' &&
                  streetScramble.status === 'idle' &&
                  vicePrice.status === 'idle' &&
                  mostWanted.status === 'idle' && (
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
            <p className="host-note">Les équipes sont formées.</p>
          )}

          {quiz.status !== 'idle' && (
            <button className="secondary-button host-reset-action" onClick={resetQuiz} type="button">
              Recommencer le Quiz
            </button>
          )}
        </article>

        <article className="host-panel emoji-control-panel">
          <div className="panel-title-row">
            <h2>Emoji Gang</h2>
            <span>
              {emojiGang.status === 'transition' || emojiGang.status === 'clue'
                ? `${emojiSeconds}s`
                : emojiGangLabel(emojiGang.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            emojiGang.status === 'idle' &&
            !emojiGang.playedTopics.includes(emojiGang.topic) && (
            <>
              <p className="host-note">{emojiGang.instruction} Chaque bonne réponse rapporte jusqu'à 50 points.</p>
              <button
                className="primary-button host-main-action"
                disabled={connectedPlayers !== 8}
                onClick={() => socket.emit('host:emoji-start', emojiGang.topic)}
                type="button"
              >
                Démarrer Emoji Gang : {emojiGang.topicLabel}
              </button>
            </>
          )}

          {emojiGang.status === 'idle' && emojiGang.playedTopics.includes(emojiGang.topic) && (
            <p className="host-note">Intermission {emojiGang.topicLabel} terminée. {emojiGang.nextGame} vient ensuite.</p>
          )}

          {emojiGang.status === 'transition' && (
            <p className="host-note">La transition commence. Le premier indice arrive dans {emojiSeconds}s.</p>
          )}

          {(emojiGang.status === 'clue' || emojiGang.status === 'reveal') && (
            <>
              <div className="host-question-summary">
                <span>{emojiGang.itemLabel.toUpperCase()} {emojiGang.clueIndex + 1}/{emojiGang.totalClues}</span>
                <strong>{emojiGang.status === 'reveal' ? emojiGang.revealedAnswer : 'Indice affiché'}</strong>
                <small>{emojiGang.answerCount}/{state.players.length} réponses</small>
              </div>
              {emojiGang.status === 'clue' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:emoji-reveal')} type="button">
                  Révéler maintenant
                </button>
              ) : finalEmojiClue ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:emoji-scoreboard')} type="button">
                  Afficher les scores
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:emoji-next')} type="button">
                  Indice suivant
                </button>
              )}
            </>
          )}

          {emojiGang.status === 'scoreboard' && (
            <>
              <p className="host-note">Intermission terminée. {emojiGang.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:emoji-finish')} type="button">
                Continuer vers {emojiGang.nextGame}
              </button>
            </>
          )}
        </article>

        <article className="host-panel street-control-panel">
          <div className="panel-title-row">
            <h2>Street Scramble</h2>
            <span>
              {streetScramble.status === 'transition' || streetScramble.status === 'round'
                ? `${streetSeconds}s`
                : streetScrambleLabel(streetScramble.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            emojiGang.playedTopics.includes('films') &&
            streetScramble.status === 'idle' &&
            !streetScramble.completed && (
            <>
              <p className="host-note">Dix mots. Trente secondes. Jusqu'à 100 points par réponse.</p>
              <button
                className="primary-button host-main-action"
                disabled={connectedPlayers !== 8}
                onClick={() => socket.emit('host:street-start')}
                type="button"
              >
                Démarrer Street Scramble
              </button>
            </>
          )}

          {streetScramble.status === 'transition' && (
            <p className="host-note">La course commence dans {streetSeconds}s.</p>
          )}

          {(streetScramble.status === 'round' || streetScramble.status === 'reveal') && streetScramble.round && (
            <>
              <div className="host-question-summary">
                <span>MOT {streetScramble.roundIndex + 1}/{streetScramble.totalRounds}</span>
                <strong>
                  {streetScramble.status === 'reveal'
                    ? streetScramble.revealedAnswer
                    : streetScramble.round.scrambled}
                </strong>
                <small>{streetScramble.answerCount}/{state.players.length} réponses</small>
              </div>
              {streetScramble.status === 'round' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:street-reveal')} type="button">
                  Révéler maintenant
                </button>
              ) : finalStreetRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:street-scoreboard')} type="button">
                  Afficher les scores
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:street-next')} type="button">
                  Mot suivant
                </button>
              )}
            </>
          )}

          {streetScramble.status === 'scoreboard' && (
            <>
              <p className="host-note">Street Scramble terminé. {streetScramble.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:street-finish')} type="button">
                Continuer vers {streetScramble.nextGame}
              </button>
            </>
          )}

          {streetScramble.completed && (
            <p className="host-note">Street Scramble terminé. Les scores sont conservés.</p>
          )}
        </article>

        <article className="host-panel price-control-panel">
          <div className="panel-title-row">
            <h2>Vice Price</h2>
            <span>
              {vicePrice.status === 'transition' || vicePrice.status === 'round'
                ? `${priceSeconds}s`
                : vicePriceLabel(vicePrice.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            emojiGang.playedTopics.includes('places') &&
            vicePrice.status === 'idle' &&
            !vicePrice.completed && (
            <>
              <p className="host-note">Six produits. Le plus proche sans dépasser gagne.</p>
              <button
                className="primary-button host-main-action"
                disabled={connectedPlayers !== 8}
                onClick={() => socket.emit('host:price-start')}
                type="button"
              >
                Démarrer Vice Price
              </button>
            </>
          )}

          {vicePrice.status === 'transition' && (
            <p className="host-note">Le premier produit arrive dans {priceSeconds}s.</p>
          )}

          {(vicePrice.status === 'round' || vicePrice.status === 'reveal') && vicePrice.round && (
            <>
              <div className="host-question-summary">
                <span>PRODUIT {vicePrice.roundIndex + 1}/{vicePrice.totalRounds}</span>
                <strong>{vicePrice.round.name}</strong>
                <small>{vicePrice.answerCount}/{state.players.length} estimations</small>
              </div>
              {vicePrice.status === 'round' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:price-reveal')} type="button">
                  Révéler le prix
                </button>
              ) : finalPriceRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:price-scoreboard')} type="button">
                  Afficher les scores
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:price-next')} type="button">
                  Produit suivant
                </button>
              )}
            </>
          )}

          {vicePrice.status === 'scoreboard' && (
            <>
              <p className="host-note">Vice Price terminé. {vicePrice.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:price-finish')} type="button">
                Continuer vers {vicePrice.nextGame}
              </button>
            </>
          )}

          {vicePrice.completed && (
            <p className="host-note">Vice Price terminé. Les scores sont conservés.</p>
          )}
        </article>
        <article className="host-panel wanted-control-panel">
          <div className="panel-title-row">
            <h2>Most Wanted</h2>
            <span>
              {mostWanted.status === 'transition' || mostWanted.status === 'round'
                ? `${wantedSeconds}s`
                : mostWantedLabel(mostWanted.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            emojiGang.playedTopics.includes('people') &&
            mostWanted.status === 'idle' &&
            !mostWanted.completed && (
            <>
              <p className="host-note">Huit suspects. Trente secondes. Jusqu'à 100 points.</p>
              <button
                className="primary-button host-main-action"
                disabled={connectedPlayers !== 8}
                onClick={() => socket.emit('host:wanted-start')}
                type="button"
              >
                Démarrer Most Wanted
              </button>
            </>
          )}

          {mostWanted.status === 'transition' && (
            <p className="host-note">Le premier dossier arrive dans {wantedSeconds}s.</p>
          )}

          {(mostWanted.status === 'round' || mostWanted.status === 'reveal') && mostWanted.round && (
            <>
              <div className="host-question-summary">
                <span>SUSPECT {mostWanted.roundIndex + 1}/{mostWanted.totalRounds}</span>
                <strong>
                  {mostWanted.status === 'reveal'
                    ? mostWanted.revealedAnswer
                    : 'Photo modifiée affichée'}
                </strong>
                <small>{mostWanted.answerCount}/{state.players.length} réponses</small>
              </div>
              {mostWanted.status === 'round' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:wanted-reveal')} type="button">
                  Révéler la personne
                </button>
              ) : finalWantedRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:wanted-scoreboard')} type="button">
                  Afficher les scores
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:wanted-next')} type="button">
                  Suspect suivant
                </button>
              )}
            </>
          )}

          {mostWanted.status === 'scoreboard' && (
            <>
              <p className="host-note">Most Wanted terminé. {mostWanted.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:wanted-finish')} type="button">
                Continuer vers {mostWanted.nextGame}
              </button>
            </>
          )}

          {mostWanted.completed && (
            <p className="host-note">Most Wanted terminé. Les scores sont conservés.</p>
          )}
        </article>
      </section>
    </main>
  )
}

function showLabel(
  quizStatus: string,
  emojiStatus: string,
  streetStatus: string,
  priceStatus: string,
  wantedStatus: string,
): string {
  if (wantedStatus !== 'idle') return `Most Wanted · ${mostWantedLabel(wantedStatus)}`
  if (priceStatus !== 'idle') return `Vice Price · ${vicePriceLabel(priceStatus)}`
  if (streetStatus !== 'idle') return `Street Scramble · ${streetScrambleLabel(streetStatus)}`
  return emojiStatus === 'idle' ? quizLabel(quizStatus) : `Emoji Gang · ${emojiGangLabel(emojiStatus)}`
}

function mostWantedLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'round': return 'Réponses ouvertes'
    case 'reveal': return 'Identité affichée'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function vicePriceLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'round': return 'Estimations ouvertes'
    case 'reveal': return 'Prix affiché'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function streetScrambleLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'round': return 'Mot actif'
    case 'reveal': return 'Réponse affichée'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function emojiGangLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'clue': return 'Indice actif'
    case 'reveal': return 'Réponse affichée'
    case 'scoreboard': return 'Scores'
    default: return status
  }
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
