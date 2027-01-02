import { useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { FmHostPlayer } from '../components/FmPlayer'
import { HoldToReveal } from '../components/HoldToReveal'
import { SoundControl } from '../components/SoundControl'
import { deName } from '../french'
import { crewWord, formatMoney, formatMoneyDelta } from '../money'
import { MAX_ROOM_PLAYERS } from '../types'
import type { FinaleStep, NightTile, Player, RoomState } from '../types'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'

const TV_PREVIEW_KEY = 'gn-host-tv-preview'

// The « Aperçu TV » switch, remembered on this device. On unless the host turned it off.
function useStoredTvPreview(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try { return window.localStorage.getItem(TV_PREVIEW_KEY) !== '0' } catch { return true }
  })
  const set = (next: boolean) => {
    setOn(next)
    try { window.localStorage.setItem(TV_PREVIEW_KEY, next ? '1' : '0') } catch { /* private mode: not remembered */ }
  }
  return [on, set]
}

// The public TV page, silent (?apercu=1), scaled from 1920 x 1080 to the frame's width.
function TvPreviewFrame() {
  const boxRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setScale(box.clientWidth / 1920))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return (
    <div aria-label="Aperçu du grand écran" className="host-tv-frame" ref={boxRef} role="region">
      {scale > 0 && (
        <iframe scrolling="no" src="/screen?apercu=1" style={{ transform: `scale(${scale})` }} tabIndex={-1} title="Aperçu du grand écran" />
      )}
    </div>
  )
}

export function HostPage() {
  const { socket, state, connected } = useRoom('host')
  const [tvPreview, setTvPreview] = useStoredTvPreview()
  const buzzer = state.buzzer
  const quiz = state.quiz
  const emojiGang = state.emojiGang
  const streetScramble = state.streetScramble
  const vicePrice = state.vicePrice
  const barOuPasBar = state.barOuPasBar
  const mostWanted = state.mostWanted
  const focus = state.focus
  const theHeist = state.theHeist
  const theSwitch = state.theSwitch
  const safeCracker = state.safeCracker
  const dyePack = state.dyePack
  const alibi = state.alibi
  const buyIn = state.buyIn
  const viceFm = state.viceFm
  // Mini events skip their scoreboard: the last reveal goes straight to the next game.
  const mini = new Set<string>(state.settings.miniSegments.map((segment) => segment.startsWith('emoji-') ? 'emoji' : segment))
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    quiz.status === 'transition' || quiz.status === 'question',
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
  const streetSeconds = streetScramble.status === 'buzzed'
    ? Math.ceil(streetScramble.remainingMs / 1000)
    : Math.ceil(streetRemainingMs / 1000)
  const priceRemainingMs = useCountdown(
    vicePrice.startedAt,
    vicePrice.durationMs,
    vicePrice.status === 'transition' || vicePrice.status === 'round',
    state.serverNow,
  )
  const priceSeconds = Math.ceil(priceRemainingMs / 1000)
  const barRemainingMs = useCountdown(
    barOuPasBar.startedAt,
    barOuPasBar.durationMs,
    barOuPasBar.status === 'transition' || barOuPasBar.status === 'round',
    state.serverNow,
  )
  const barSeconds = Math.ceil(barRemainingMs / 1000)
  const wantedRemainingMs = useCountdown(
    mostWanted.startedAt,
    mostWanted.durationMs,
    mostWanted.status === 'transition' || mostWanted.status === 'round',
    state.serverNow,
  )
  const wantedSeconds = Math.ceil(wantedRemainingMs / 1000)
  const focusRemainingMs = useCountdown(
    focus.startedAt,
    focus.durationMs,
    focus.status === 'transition' || focus.status === 'round',
    state.serverNow,
  )
  const focusSeconds = focus.status === 'buzzed'
    ? Math.ceil(focus.remainingMs / 1000)
    : Math.ceil(focusRemainingMs / 1000)
  const heistRemainingMs = useCountdown(
    theHeist.startedAt,
    theHeist.durationMs,
    theHeist.status === 'transition' || theHeist.status === 'turn',
    state.serverNow,
  )
  const heistSeconds = Math.ceil(heistRemainingMs / 1000)
  const switchRemainingMs = useCountdown(
    theSwitch.startedAt,
    theSwitch.durationMs,
    theSwitch.status === 'transition' || theSwitch.status === 'bluff',
    state.serverNow,
  )
  const switchSeconds = Math.ceil(switchRemainingMs / 1000)
  const safeRemainingMs = useCountdown(
    safeCracker.startedAt,
    safeCracker.durationMs,
    safeCracker.status === 'transition' || safeCracker.status === 'round',
    state.serverNow,
  )
  const safeSeconds = Math.ceil(safeRemainingMs / 1000)
  const dyeRemainingMs = useCountdown(
    dyePack.startedAt,
    dyePack.durationMs,
    dyePack.status === 'transition',
    state.serverNow,
  )
  const dyeSeconds = Math.ceil(dyeRemainingMs / 1000)
  const alibiRemainingMs = useCountdown(
    alibi.startedAt,
    alibi.durationMs,
    alibi.status === 'transition' || alibi.status === 'prep' || alibi.status === 'question',
    state.serverNow,
  )
  const alibiSeconds = Math.ceil(alibiRemainingMs / 1000)
  const buyInRemainingMs = useCountdown(
    buyIn.startedAt,
    buyIn.durationMs,
    buyIn.status === 'betting',
    state.serverNow,
  )
  const buyInSeconds = Math.ceil(buyInRemainingMs / 1000)
  const alibiSuspects = alibi.suspectIds.map((id) => state.players.find((player) => player.id === id)?.nickname ?? '')
  const dyeHolder = state.players.find((player) => player.id === dyePack.holderId)
  const finalDyeRound = dyePack.roundIndex === dyePack.totalRounds - 1
  const fmRemainingMs = useCountdown(
    viceFm.startedAt,
    viceFm.durationMs,
    viceFm.status === 'transition' || viceFm.status === 'round',
    state.serverNow,
  )
  const fmSeconds = Math.ceil(fmRemainingMs / 1000)
  const fmBuzzedPlayer = state.players.find((player) => player.id === viceFm.buzzedPlayerId)
  const fmCorrectPlayer = state.players.find((player) => player.id === viceFm.correctPlayerId)
  const finalQuestion = quiz.questionIndex === quiz.totalQuestions - 1
  const finalEmojiClue = emojiGang.clueIndex === emojiGang.totalClues - 1
  const finalStreetRound = streetScramble.roundIndex === streetScramble.totalRounds - 1
  const finalPriceRound = vicePrice.roundIndex === vicePrice.totalRounds - 1
  const finalBarRound = barOuPasBar.roundIndex === barOuPasBar.totalRounds - 1
  const finalWantedRound = mostWanted.roundIndex === mostWanted.totalRounds - 1
  const finalFocusRound = focus.roundIndex === focus.totalRounds - 1
  const finalHeistTurn = theHeist.turnIndex === theHeist.totalTurns - 1
  const finalSwitchRound = theSwitch.roundIndex === theSwitch.totalRounds - 1
  const finalSafeRound = safeCracker.roundIndex === safeCracker.totalRounds - 1
  const finalFmRound = viceFm.roundIndex === viceFm.totalRounds - 1
  const connectedPlayers = state.players.filter((player) => player.connected).length
  const canOpenBuzzer = connectedPlayers > 0 &&
    quiz.status !== 'transition' &&
    quiz.status !== 'question' &&
    quiz.status !== 'reveal' &&
    emojiGang.status === 'idle' &&
    streetScramble.status === 'idle' &&
    vicePrice.status === 'idle' &&
    barOuPasBar.status === 'idle' &&
    mostWanted.status === 'idle' &&
    focus.status === 'idle' &&
    theHeist.status === 'idle' &&
    safeCracker.status === 'idle' &&
    dyePack.status === 'idle' &&
    alibi.status === 'idle' &&
    ['idle', 'pending'].includes(buyIn.status) &&
    theSwitch.status === 'idle' &&
    viceFm.status === 'idle'
  // A vote or the accusation between two games comes first: the server refuses a game start until it is done.
  const canStart = connectedPlayers > 0 && buzzer.status === 'idle' && state.step === null
  const alibiCanStart = canStart && (['pink', 'cyan'] as const).some(
    (team) => state.players.filter((player) => player.connected && player.team === team).length >= 2,
  )
  const alibiWhyNot = state.step !== null
    ? 'Termine d’abord la descente ou le vote en cours.'
    : buzzer.status !== 'idle'
      ? 'Ferme d’abord le buzzer.'
      : connectedPlayers === 0
        ? 'Il faut au moins un joueur connecté.'
        : 'Il faut deux joueurs connectés dans un même crew.'
  const switchPinkPlayers = state.players.filter((player) => player.connected && player.team === 'pink').length
  const switchCyanPlayers = state.players.filter((player) => player.connected && player.team === 'cyan').length
  const switchCanStart = canStart && switchPinkPlayers > 0 && switchPinkPlayers === switchCyanPlayers
  const switchInsider = state.players.find((player) => player.id === theSwitch.insiderId)
  const switchDecider = state.players.find((player) => player.id === theSwitch.deciderId)
  const switchMoneyHolder = state.players.find((player) => player.id === theSwitch.moneyHolderId)
  const heistGuesser = state.players.find((player) => player.id === theHeist.guesserId)
  const heistClueGiver = state.players.find(
    (player) => player.id === theHeist.clueGiverId,
  )
  const streetBuzzedPlayer = state.players.find(
    (player) => player.id === streetScramble.buzzedPlayerId,
  )
  const focusBuzzedPlayer = state.players.find(
    (player) => player.id === focus.buzzedPlayerId,
  )
  const wantedBuzzedPlayer = state.players.find(
    (player) => player.id === mostWanted.buzzedPlayerId,
  )
  const buzzerPlayer = state.players.find(
    (player) => player.id === (buzzer.winnerPlayerId ?? buzzer.buzzedPlayerId),
  )

  // Removing a player is only offered between games.
  const canRemovePlayers = buzzer.status === 'idle' &&
                  quiz.status === 'idle' &&
                  emojiGang.status === 'idle' &&
                  streetScramble.status === 'idle' &&
                  vicePrice.status === 'idle' &&
                  mostWanted.status === 'idle' &&
                  theHeist.status === 'idle' &&
                  safeCracker.status === 'idle' &&
                  dyePack.status === 'idle' &&
                  alibi.status === 'idle' &&
                  ['idle', 'pending'].includes(buyIn.status) &&
                  theSwitch.status === 'idle' &&
                  viceFm.status === 'idle'


  // Show order: the game in play opens on top, the others fold to one line, in the night's order.
  const [openGames, setOpenGames] = useState<ReadonlySet<string>>(new Set())
  const flowKey = (segment: string) => (segment.startsWith('emoji') ? 'emoji' : segment)
  const flowOrder = state.settings.sequence.map(flowKey).filter((key, index, all) => all.indexOf(key) === index)
  const currentKey = state.showFlow.finished ? null : flowKey(state.showFlow.currentSegment)
  const flowObjects: Record<string, { status: string; completed?: boolean }> = {
    quiz: { status: quiz.status, completed: quiz.status === 'teams' },
    emoji: emojiGang, street: streetScramble, price: vicePrice, bar: barOuPasBar, wanted: mostWanted, focus,
    buyin: buyIn, heist: theHeist, safe: safeCracker, dye: dyePack, alibi, switch: theSwitch, fm: viceFm,
  }
  function flowState(key: string): string {
    const game = flowObjects[key]
    const position = flowOrder.indexOf(key)
    if (game.completed || (currentKey !== null && position >= 0 && position < flowOrder.indexOf(currentKey)) || (state.showFlow.finished && position >= 0)) return 'Terminé'
    if (key === currentKey && game.status !== 'idle' && game.status !== 'teams') return 'En cours'
    return 'Prêt'
  }
  function gamePanel(key: string, panelClass: string) {
    const isCurrent = key === currentKey
    const open = isCurrent || openGames.has(key)
    const position = flowOrder.indexOf(key)
    const toggle = () => setOpenGames((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
    return {
      className: `host-panel ${panelClass} host-flow-game ${isCurrent ? 'host-flow-current' : ''} ${open ? '' : 'host-flow-folded'}`,
      'data-flow-state': flowState(key),
      style: { order: isCurrent ? -10 : 100 + (position >= 0 ? position : 50) },
      tabIndex: open ? undefined : 0,
      onClick: (event: React.MouseEvent) => {
        if (!open) toggle()
        else if (!isCurrent && (event.target as HTMLElement).closest('.panel-title-row')) toggle()
      },
      onKeyDown: (event: React.KeyboardEvent) => {
        if (!open && event.key === 'Enter' && event.target === event.currentTarget) toggle()
      },
    }
  }
  const nightNames = state.settings.gameNames as Record<string, string>
  const nextSegment = state.settings.sequence[state.showFlow.currentIndex + 1]
  const flowTitle = (segment: string | undefined) => (segment ? nightNames[flowKey(segment)] ?? segment : null)
  const startBlocked = currentKey !== null && flowObjects[currentKey].status === 'idle' && !canStart && quiz.status !== 'idle'

  function resetQuiz() {
    if (!window.confirm('Recommencer le Quiz et effacer tous les scores ?')) return
    socket.emit('host:quiz-reset')
  }

  const peoplePanels = (
    <>
          <article className="host-panel room-panel">
            <div className="panel-heading">
              <div>
                <span>SALLE</span>
                <strong>{state.roomCode || '------'}</strong>
              </div>
              <button
                className={state.roomOpen ? 'secondary-button host-people-rare' : 'primary-button'}
                disabled={
                  buzzer.status !== 'idle' ||
                  quiz.status !== 'idle' ||
                  emojiGang.status !== 'idle' ||
                  streetScramble.status !== 'idle' ||
                  vicePrice.status !== 'idle' ||
                  barOuPasBar.status !== 'idle' ||
                  mostWanted.status !== 'idle' ||
                  focus.status !== 'idle' ||
                  theHeist.status !== 'idle' ||
                  safeCracker.status !== 'idle' ||
                  dyePack.status !== 'idle' ||
                  alibi.status !== 'idle' ||
                  ['betting', 'sealed', 'payout'].includes(buyIn.status) ||
                  theSwitch.status !== 'idle' ||
                  viceFm.status !== 'idle'
                }
                onClick={() => {
                  if (state.roomOpen && !window.confirm('Fermer la salle ? Les nouveaux joueurs ne pourront plus entrer.')) return
                  socket.emit('host:set-room-open', !state.roomOpen)
                }}
                type="button"
              >
                {state.roomOpen ? 'Fermer la salle' : 'Ouvrir la salle'}
              </button>
            </div>
            <dl className="room-details">
              <div>
                <dt>Adresse joueurs</dt>
                <dd className="host-people-address">
                  {state.guestUrl || 'Chargement…'}
                  {state.guestUrl && <CopyButton text={state.guestUrl} />}
                </dd>
              </div>
              <div><dt>Joueurs</dt><dd>{state.players.length}/{MAX_ROOM_PLAYERS}</dd></div>
              <div><dt>Étape</dt><dd>{showLabel(state)}</dd></div>
              {state.players.some((player) => player.team) && (
                <div>
                  <dt>Totaux</dt>
                  <dd>
                    {state.settings.teams.pink.name} {formatMoney(hostCrewTotal(state, 'pink'))} · {state.settings.teams.cyan.name} {formatMoney(hostCrewTotal(state, 'cyan'))}
                    {state.ledger.dark ? ` · ${state.settings.labels.dark} : les joueurs ne les voient pas` : ''}
                  </dd>
                </div>
              )}
            </dl>
            <nav aria-label="Autres pages" className="host-people-links">
              <a href="/screen" rel="noopener" target="_blank">Grand écran ↗</a>
              <a href="/test" rel="noopener" target="_blank">Mode test ↗</a>
              <a href="/admin" rel="noopener" target="_blank">Modifier la soirée ↗</a>
            </nav>
          </article>

          <article className="host-panel player-panel">
            <div className="panel-title-row">
              <h2>Joueurs</h2>
              <span>{connectedPlayers} en ligne{state.players.length > connectedPlayers ? ` · ${state.players.length - connectedPlayers} hors ligne` : ''}</span>
            </div>
            {state.players.length === 0 && <p className="empty-message">Les joueurs apparaîtront ici.</p>}
            {state.players.length > 0 && !state.players.some((player) => player.team) && (
              <div className="host-people-list">
                {state.players.map((player) => (
                  <HostPeopleRow canRemove={canRemovePlayers} key={player.id} player={player} socket={socket} />
                ))}
              </div>
            )}
            {state.players.some((player) => player.team) && (
              <div className="host-people-crews">
                {(['pink', 'cyan'] as const).map((team) => {
                  const members = state.players.filter((player) => player.team === team)
                  const leader = state.players.find((player) => player.id === state.leaders[team])
                  return (
                    <section className={`host-people-crew host-people-crew-${team}`} key={team}>
                      <header>
                        <strong>{crewWord(state)} {state.settings.teams[team].name}</strong>
                        <span className="host-people-money">{formatMoney(hostCrewTotal(state, team))}</span>
                      </header>
                      <p className="host-people-leader">
                        ★ Chef du crew : {leader ? leader.nickname : state.leaders.open ? 'vote en cours' : '—'}
                      </p>
                      <div className="host-people-list">
                        {members.map((player) => (
                          <HostPeopleRow
                            canRemove={canRemovePlayers}
                            isLeader={player.id === state.leaders[team]}
                            key={player.id}
                            player={player}
                            socket={socket}
                          />
                        ))}
                      </div>
                    </section>
                  )
                })}
                {state.players.some((player) => !player.team) && (
                  <section className="host-people-crew">
                    <header><strong>Sans crew</strong></header>
                    <div className="host-people-list">
                      {state.players.filter((player) => !player.team).map((player) => (
                        <HostPeopleRow canRemove={canRemovePlayers} key={player.id} player={player} socket={socket} />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </article>
    </>
  )

  return (
    <main className={`host-page${tvPreview ? ' host-tv-on' : ''}`}>
      <header className="host-header">
        <div>
          <p className="eyebrow">CONSOLE HÔTE</p>
          <h1>{state.settings.event.title}</h1>
        </div>
        <SoundControl socket={socket} state={state} />
        <label className="host-tv-switch">
          <input checked={tvPreview} onChange={(event) => setTvPreview(event.currentTarget.checked)} type="checkbox" />
          Aperçu TV
        </label>
        <div className="host-status">
          <span className={`connection-dot ${connected ? 'is-live' : ''}`} />
          {connected ? 'Connecté' : 'Déconnecté'}
        </div>
      </header>

      <div className={tvPreview ? 'host-tv-layout' : 'host-tv-off'}>
      {tvPreview && (
        <aside className="host-tv-side">
          <TvPreviewFrame />
          <div className="host-tv-people">{peoplePanels}</div>
        </aside>
      )}
      <section className="host-grid">
        <div className="host-flow-strip">
          <strong>{state.showFlow.finished ? 'Fin de soirée' : `Jeu ${state.showFlow.currentIndex + 1} sur ${state.settings.sequence.length}`}</strong>
          <span className="host-flow-now">{state.showFlow.finished ? 'Finale' : flowTitle(state.showFlow.currentSegment)}</span>
          {nextSegment && !state.showFlow.finished && <span className="host-flow-next">Ensuite : {flowTitle(nextSegment)}</span>}
          {startBlocked && <span className="host-flow-why">{alibiWhyNot}</span>}
        </div>
        {/* A new phase starts with the skip question closed. */}
        <IntroPanel currentKey={currentKey} flowOrder={flowOrder} gameIdle={currentKey !== null && ['idle', 'teams'].includes(flowObjects[currentKey]?.status ?? '')} socket={socket} state={state} />
        <StepPanel key={state.step ? `${state.step.kind}-${state.step.phase}` : 'none'} socket={socket} state={state} />
        {!tvPreview && peoplePanels}

        <article className="host-panel buzzer-control-panel">
          <div className="panel-title-row">
            <h2>Buzzer libre</h2>
            <span>{buzzer.context === 'emoji' ? 'Emoji Gang' : buzzer.status === 'idle' ? 'Prêt' : buzzer.status === 'open' ? 'Ouvert' : buzzer.status === 'buzzed' ? 'Buzz reçu' : 'Bonne réponse'}</span>
          </div>
          {buzzer.context === 'emoji' && (
            <p className="host-note">Le buzzer est contrôlé depuis la carte Emoji Gang.</p>
          )}
          {buzzer.context !== 'emoji' && buzzer.status === 'idle' && (
            <>
              <p className="host-note">Pose ta question, puis active tous les téléphones. Bonne réponse : {formatMoney(buzzer.points)}.</p>
              <button className="primary-button host-main-action" disabled={!canOpenBuzzer} onClick={() => socket.emit('host:buzzer-open')} type="button">Activer les buzzers</button>
            </>
          )}
          {buzzer.context !== 'emoji' && buzzer.status === 'open' && (
            <>
              <p className="host-note">Buzzers ouverts. {buzzer.lockedPlayerIds.length} joueur{buzzer.lockedPlayerIds.length === 1 ? '' : 's'} bloqué{buzzer.lockedPlayerIds.length === 1 ? '' : 's'}.</p>
              <button className="secondary-button host-main-action" onClick={() => socket.emit('host:buzzer-close')} type="button">Fermer les buzzers</button>
            </>
          )}
          {buzzer.context !== 'emoji' && buzzer.status === 'buzzed' && (
            <>
              <div className="host-question-summary">
                <span>PREMIER BUZZ</span>
                <strong>{buzzerPlayer?.nickname ?? 'Joueur'}</strong>
                <small>Écoute la réponse à voix haute.</small>
              </div>
              <div className="heist-host-actions">
                <button className="primary-button" onClick={() => socket.emit('host:buzzer-correct')} type="button">Bonne réponse</button>
                <button className="secondary-button" onClick={() => socket.emit('host:buzzer-wrong')} type="button">Mauvaise réponse</button>
              </div>
              <BuzzOrderPanel answeringId={buzzer.buzzedPlayerId} lockedIds={buzzer.lockedPlayerIds} socket={socket} state={state} />
            </>
          )}
          {buzzer.context !== 'emoji' && buzzer.status === 'correct' && (
            <>
              <p className="host-note">{buzzerPlayer?.nickname} gagne {formatMoney(buzzer.pointsAwarded)}.</p>
              <div className="heist-host-actions">
                <button className="primary-button" onClick={() => socket.emit('host:buzzer-open')} type="button">Nouvelle question</button>
                <button className="secondary-button" onClick={() => socket.emit('host:buzzer-close')} type="button">Fermer</button>
              </div>
            </>
          )}
        </article>

        <article {...gamePanel('quiz', 'quiz-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.quiz}</h2>
            <span>{quiz.status === 'transition' || quiz.status === 'question' ? `${seconds}s` : quizLabel(quiz.status)}</span>
          </div>

          {quiz.status === 'idle' && (
            <>
              <p className="host-note">{quiz.totalQuestions} questions. Un joueur connecté suffit pour commencer.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart || state.showFlow.currentSegment !== 'quiz'}
                onClick={() => socket.emit('host:quiz-start')}
                type="button"
              >
                Démarrer {state.settings.gameNames.quiz}
              </button>
            </>
          )}

          {quiz.status === 'transition' && (
            <div className="host-question-summary">
              <span>QUESTION {quiz.questionIndex + 1}/{quiz.totalQuestions}</span>
              <strong>La question arrive…</strong>
            </div>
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
                Former les {state.settings.labels.crew}s
              </button>
            </>
          )}

          {quiz.status === 'teams' && (
            <p className="host-note">Les {state.settings.labels.crew}s sont formés.</p>
          )}

          {quiz.status === 'teams' && state.showFlow.currentIndex <= 1 && (
            <div className="leader-host">
              {(['pink', 'cyan'] as const).map((team) => (
                <label className="leader-host-row" key={team}>
                  <span>Chef du crew {state.settings.teams[team].name}</span>
                  <select
                    onChange={(event) => socket.emit('host:leader-set', team, event.target.value)}
                    value={state.leaders[team] ?? ''}
                  >
                    <option disabled value="">{state.leaders.open ? 'Vote en cours' : '—'}</option>
                    {state.players.filter((player) => player.team === team).map((player) => (
                      <option key={player.id} value={player.id}>{player.nickname}</option>
                    ))}
                  </select>
                </label>
              ))}
              {state.leaders.open && (
                <button className="secondary-button" onClick={() => socket.emit('host:leaders-settle')} type="button">
                  Valider les chefs
                </button>
              )}
            </div>
          )}

          {quiz.status !== 'idle' && (
            <button className="secondary-button host-reset-action" onClick={resetQuiz} type="button">
              Recommencer le Quiz
            </button>
          )}
        </article>

        <article {...gamePanel('emoji', 'emoji-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.emoji}</h2>
            <span>
              {emojiGang.status === 'transition' ||
                (emojiGang.status === 'clue' && buzzer.context === 'emoji' && buzzer.status === 'open')
                ? `${emojiSeconds}s`
                : emojiGangLabel(emojiGang.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            emojiGang.status === 'idle' &&
            state.showFlow.currentSegment === `emoji-${emojiGang.topic}` &&
            !emojiGang.playedTopics.includes(emojiGang.topic) && (
            <>
              <p className="host-note">Les joueurs buzzent, puis répondent à voix haute. {formatMoneyDelta(emojiGang.awardPoints)} si correct, {formatMoneyDelta(-emojiGang.deductPoints)} si pénalisé.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:emoji-start', emojiGang.topic)}
                type="button"
              >
                Démarrer {state.settings.gameNames.emoji} : {emojiGang.topicLabel}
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
                <strong>{emojiGang.status === 'reveal'
                  ? emojiGang.revealedAnswer
                  : buzzer.context === 'emoji' && buzzer.status === 'buzzed'
                    ? `${buzzerPlayer?.nickname ?? 'Joueur'} a buzzé`
                    : buzzer.context === 'emoji' && buzzer.status === 'open'
                      ? 'Buzzers ouverts'
                      : 'Indice affiché'}</strong>
                <small>{emojiGang.answerCount} tentative{emojiGang.answerCount === 1 ? '' : 's'} terminée{emojiGang.answerCount === 1 ? '' : 's'}</small>
              </div>
              {emojiGang.status === 'clue' ? (
                <>
                  {buzzer.status === 'idle' && (
                    <button className="primary-button host-main-action" onClick={() => socket.emit('host:emoji-open-buzzer')} type="button">Activer les buzzers</button>
                  )}
                  {buzzer.context === 'emoji' && buzzer.status === 'open' && (
                    <p className="host-note">Les joueurs peuvent buzzer maintenant.</p>
                  )}
                  {buzzer.context === 'emoji' && buzzer.status === 'buzzed' && (
                    <div className="emoji-buzzer-actions">
                      <button className="primary-button" onClick={() => socket.emit('host:emoji-award')} type="button">Bonne réponse · {formatMoneyDelta(emojiGang.awardPoints)}</button>
                      <button className="danger-button" onClick={() => socket.emit('host:emoji-deduct')} type="button">Mauvaise réponse · {formatMoneyDelta(-emojiGang.deductPoints)}</button>
                      <button className="secondary-button" onClick={() => socket.emit('host:emoji-retry')} type="button">Rouvrir sans pénalité</button>
                    </div>
                  )}
                  {buzzer.context === 'emoji' && buzzer.status === 'buzzed' && (
                    <BuzzOrderPanel answeringId={buzzer.buzzedPlayerId} lockedIds={buzzer.lockedPlayerIds} socket={socket} state={state} />
                  )}
                  <button className="secondary-button host-main-action" onClick={() => socket.emit('host:emoji-reveal')} type="button">Révéler la réponse</button>
                </>
              ) : finalEmojiClue ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('emoji') ? 'host:emoji-finish' : 'host:emoji-scoreboard')} type="button">
                  {mini.has('emoji') ? `Continuer vers ${emojiGang.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}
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

        <article {...gamePanel('street', 'street-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.street}</h2>
            <span>
              {streetScramble.status === 'transition' || streetScramble.status === 'round' || streetScramble.status === 'buzzed'
                ? `${streetSeconds}s`
                : streetScrambleLabel(streetScramble.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'street' &&
            streetScramble.status === 'idle' &&
            !streetScramble.completed && (
            <>
              <p className="host-note">Buzzer sur chaque mot. Le premier qui buzze répond à voix haute.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:street-start')}
                type="button"
              >
                Démarrer {state.settings.gameNames.street}
              </button>
            </>
          )}

          {streetScramble.status === 'transition' && (
            <p className="host-note">La course commence dans {streetSeconds}s.</p>
          )}

          {(streetScramble.status === 'round' || streetScramble.status === 'buzzed' || streetScramble.status === 'reveal') && streetScramble.round && (
            <>
              <div className="host-question-summary">
                <span>MOT {streetScramble.roundIndex + 1}/{streetScramble.totalRounds}</span>
                <strong>
                  {streetScramble.status === 'buzzed'
                    ? `${streetBuzzedPlayer?.nickname ?? 'Joueur'} a buzzé`
                    : streetScramble.status === 'reveal' ? streetScramble.revealedAnswer : 'Buzzer ouvert'}
                </strong>
                <small>{streetScramble.lockedPlayerIds.length} joueur{streetScramble.lockedPlayerIds.length === 1 ? '' : 's'} bloqué{streetScramble.lockedPlayerIds.length === 1 ? '' : 's'}</small>
                {streetScramble.expectedAnswer && <small>Réponse attendue : {streetScramble.expectedAnswer}</small>}
              </div>
              {streetScramble.status === 'buzzed' && (
                <div className="heist-host-actions">
                  <button className="primary-button" onClick={() => socket.emit('host:street-correct')} type="button">Bonne réponse</button>
                  <button className="secondary-button" onClick={() => socket.emit('host:street-wrong')} type="button">Mauvaise réponse</button>
                </div>
              )}
              {streetScramble.status === 'buzzed' && (
                <BuzzOrderPanel answeringId={streetScramble.buzzedPlayerId} lockedIds={streetScramble.lockedPlayerIds} socket={socket} state={state} />
              )}
              {streetScramble.status === 'round' && (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:street-reveal')} type="button">
                  Révéler le mot
                </button>
              )}
              {streetScramble.status === 'reveal' && (finalStreetRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('street') ? 'host:street-finish' : 'host:street-scoreboard')} type="button">
                  {mini.has('street') ? `Continuer vers ${streetScramble.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:street-next')} type="button">
                  Mot suivant
                </button>
              ))}
            </>
          )}

          {streetScramble.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.street} terminé. {streetScramble.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:street-finish')} type="button">
                Continuer vers {streetScramble.nextGame}
              </button>
            </>
          )}

          {streetScramble.completed && (
            <p className="host-note">{state.settings.gameNames.street} terminé. Les montants sont conservés.</p>
          )}
        </article>

        <article {...gamePanel('price', 'price-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.price}</h2>
            <span>
              {vicePrice.status === 'transition' || vicePrice.status === 'round'
                ? `${priceSeconds}s`
                : vicePriceLabel(vicePrice.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'price' &&
            vicePrice.status === 'idle' &&
            !vicePrice.completed && (
            <>
              <p className="host-note">Six produits. Le plus proche sans dépasser gagne.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:price-start')}
                type="button"
              >
                Démarrer {state.settings.gameNames.price}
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
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('price') ? 'host:price-finish' : 'host:price-scoreboard')} type="button">
                  {mini.has('price') ? `Continuer vers ${vicePrice.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}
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
              <p className="host-note">{state.settings.gameNames.price} terminé. {vicePrice.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:price-finish')} type="button">
                Continuer vers {vicePrice.nextGame}
              </button>
            </>
          )}

          {vicePrice.completed && (
            <p className="host-note">{state.settings.gameNames.price} terminé. Les montants sont conservés.</p>
          )}
        </article>
        <article {...gamePanel('bar', 'bar-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.bar}</h2>
            <span>
              {barOuPasBar.status === 'transition' || barOuPasBar.status === 'round'
                ? `${barSeconds}s`
                : barOuPasBarLabel(barOuPasBar.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'bar' &&
            barOuPasBar.status === 'idle' &&
            !barOuPasBar.completed && (
            <>
              <p className="host-note">Les joueurs votent Bar ou Pas Bar.</p>
              <button className="primary-button host-main-action" disabled={!canStart} onClick={() => socket.emit('host:bar-start')} type="button">
                Démarrer {state.settings.gameNames.bar}
              </button>
            </>
          )}

          {barOuPasBar.status === 'transition' && (
            <p className="host-note">La première punchline arrive dans {barSeconds}s.</p>
          )}

          {(barOuPasBar.status === 'round' || barOuPasBar.status === 'reveal') && barOuPasBar.round && (
            <>
              <div className="host-question-summary">
                <span>PUNCHLINE {barOuPasBar.roundIndex + 1}/{barOuPasBar.totalRounds}</span>
                <strong>{barOuPasBar.round.line}</strong>
                <small>{barOuPasBar.answerCount}/{state.players.length} votes</small>
              </div>
              {barOuPasBar.status === 'round' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:bar-reveal')} type="button">Révéler le verdict</button>
              ) : finalBarRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('bar') ? 'host:bar-finish' : 'host:bar-scoreboard')} type="button">{mini.has('bar') ? `Continuer vers ${barOuPasBar.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}</button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:bar-next')} type="button">Punchline suivante</button>
              )}
            </>
          )}

          {barOuPasBar.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.bar} terminé. {barOuPasBar.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:bar-finish')} type="button">Continuer vers {barOuPasBar.nextGame}</button>
            </>
          )}

          {barOuPasBar.completed && <p className="host-note">{state.settings.gameNames.bar} terminé.</p>}
        </article>

        <article {...gamePanel('wanted', 'wanted-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.wanted}</h2>
            <span>
              {mostWanted.status === 'transition' || mostWanted.status === 'round'
                ? `${wantedSeconds}s`
                : mostWantedLabel(mostWanted.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'wanted' &&
            mostWanted.status === 'idle' &&
            !mostWanted.completed && (
            <>
              <p className="host-note">{mostWanted.totalRounds} photo{mostWanted.totalRounds === 1 ? '' : 's'} modifiée{mostWanted.totalRounds === 1 ? '' : 's'}. Buzzer : la première main répond à voix haute.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:wanted-start')}
                type="button"
              >
                Démarrer {state.settings.gameNames.wanted}
              </button>
            </>
          )}

          {mostWanted.status === 'transition' && (
            <p className="host-note">Le premier dossier arrive dans {wantedSeconds}s.</p>
          )}

          {(mostWanted.status === 'round' || mostWanted.status === 'buzzed' || mostWanted.status === 'reveal') && mostWanted.round && (
            <>
              <div className="host-question-summary">
                <span>SUSPECT {mostWanted.roundIndex + 1}/{mostWanted.totalRounds}</span>
                <strong>
                  {mostWanted.status === 'buzzed'
                    ? `${wantedBuzzedPlayer?.nickname ?? 'Joueur'} a buzzé`
                    : mostWanted.status === 'reveal' ? mostWanted.revealedAnswer : 'Buzzer ouvert'}
                </strong>
                <small>{mostWanted.lockedPlayerIds.length} joueur{mostWanted.lockedPlayerIds.length === 1 ? '' : 's'} bloqué{mostWanted.lockedPlayerIds.length === 1 ? '' : 's'}</small>
                {mostWanted.expectedAnswer && mostWanted.status !== 'reveal' && <small>Réponse attendue : {mostWanted.expectedAnswer}</small>}
              </div>
              {mostWanted.status === 'buzzed' && (
                <div className="heist-host-actions">
                  <button className="primary-button" onClick={() => socket.emit('host:wanted-correct')} type="button">Bonne réponse</button>
                  <button className="secondary-button" onClick={() => socket.emit('host:wanted-wrong')} type="button">Mauvaise réponse</button>
                </div>
              )}
              {mostWanted.status === 'buzzed' && (
                <BuzzOrderPanel answeringId={mostWanted.buzzedPlayerId} lockedIds={mostWanted.lockedPlayerIds} socket={socket} state={state} />
              )}
              {mostWanted.status === 'round' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:wanted-reveal')} type="button">
                  Révéler la personne
                </button>
              ) : mostWanted.status === 'buzzed' ? null : finalWantedRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('wanted') ? 'host:wanted-finish' : 'host:wanted-scoreboard')} type="button">
                  {mini.has('wanted') ? `Continuer vers ${mostWanted.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}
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
              <p className="host-note">{state.settings.gameNames.wanted} terminé. {mostWanted.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:wanted-finish')} type="button">
                Continuer vers {mostWanted.nextGame}
              </button>
            </>
          )}

          {mostWanted.completed && (
            <p className="host-note">{state.settings.gameNames.wanted} terminé. Les montants sont conservés.</p>
          )}
        </article>
        <article {...gamePanel('focus', 'focus-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.focus}</h2>
            <span>
              {focus.status === 'transition' || focus.status === 'round' || focus.status === 'buzzed'
                ? `${focusSeconds}s`
                : focusLabel(focus.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'focus' &&
            focus.status === 'idle' &&
            !focus.completed && (
            <>
              <p className="host-note">L’image devient nette. Le premier joueur peut buzzer.</p>
              <button className="primary-button host-main-action" disabled={!canStart} onClick={() => socket.emit('host:focus-start')} type="button">
                Démarrer {state.settings.gameNames.focus}
              </button>
            </>
          )}

          {focus.status === 'transition' && (
            <p className="host-note">La première image arrive dans {focusSeconds}s.</p>
          )}

          {(focus.status === 'round' || focus.status === 'buzzed' || focus.status === 'reveal') && focus.round && (
            <>
              <div className="host-question-summary">
                <span>IMAGE {focus.roundIndex + 1}/{focus.totalRounds}</span>
                <strong>
                  {focus.status === 'buzzed'
                    ? `${focusBuzzedPlayer?.nickname ?? 'Joueur'} a buzzé`
                    : focus.status === 'reveal' ? focus.revealedAnswer : 'Buzzer ouvert'}
                </strong>
                <small>{focus.lockedPlayerIds.length} joueur{focus.lockedPlayerIds.length === 1 ? '' : 's'} bloqué{focus.lockedPlayerIds.length === 1 ? '' : 's'}</small>
                {focus.expectedAnswer && <small>Réponse attendue : {focus.expectedAnswer}</small>}
              </div>
              {focus.status === 'buzzed' && (
                <div className="heist-host-actions">
                  <button className="primary-button" onClick={() => socket.emit('host:focus-correct')} type="button">Bonne réponse</button>
                  <button className="secondary-button" onClick={() => socket.emit('host:focus-wrong')} type="button">Mauvaise réponse</button>
                </div>
              )}
              {focus.status === 'buzzed' && (
                <BuzzOrderPanel answeringId={focus.buzzedPlayerId} lockedIds={focus.lockedPlayerIds} socket={socket} state={state} />
              )}
              {focus.status === 'round' && (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:focus-reveal')} type="button">Révéler l’image</button>
              )}
              {focus.status === 'reveal' && (finalFocusRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('focus') ? 'host:focus-finish' : 'host:focus-scoreboard')} type="button">{mini.has('focus') ? `Continuer vers ${focus.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}</button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:focus-next')} type="button">Image suivante</button>
              ))}
            </>
          )}

          {focus.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.focus} terminé. {focus.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:focus-finish')} type="button">Continuer vers {focus.nextGame}</button>
            </>
          )}

          {focus.completed && <p className="host-note">{state.settings.gameNames.focus} terminé.</p>}
        </article>

        <article {...gamePanel('buyin', 'buyin-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.buyin}</h2>
            <span>{buyIn.status === 'betting' ? `${buyInSeconds}s` : buyInLabel(buyIn.status)}</span>
          </div>

          {quiz.status === 'teams' && state.showFlow.currentSegment === 'buyin' && buyIn.status === 'idle' && !buyIn.completed && (
            <>
              <p className="host-note">Chaque crew mise en secret sur {buyIn.target}. Le crew qui marque le plus gagne sa mise, l’autre perd la sienne.</p>
              <button className="primary-button host-main-action" disabled={!canStart} onClick={() => socket.emit('host:buyin-start')} type="button">Démarrer {state.settings.gameNames.buyin}</button>
            </>
          )}

          {buyIn.status === 'betting' && (
            <>
              <div className="host-question-summary">
                <span>MISES SUR {buyIn.target.toUpperCase()}</span>
                <strong>{state.settings.teams.pink.name} : {buyIn.sealed.pink ? 'scellée' : 'en cours'} · {state.settings.teams.cyan.name} : {buyIn.sealed.cyan ? 'scellée' : 'en cours'}</strong>
                <small>Les montants restent secrets jusqu’au résultat.</small>
              </div>
              <button className="danger-button host-main-action" onClick={() => socket.emit('host:buyin-close')} type="button">Fermer les mises</button>
            </>
          )}

          {buyIn.status === 'sealed' && (
            <>
              <p className="host-note">Mises scellées. Continue vers {buyIn.target} : le résultat s’affichera à la fin du jeu.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:buyin-continue')} type="button">Continuer vers {buyIn.target}</button>
            </>
          )}

          {buyIn.status === 'pending' && <p className="host-note">Mises en attente. Résultat à la fin de {buyIn.target}.</p>}

          {buyIn.status === 'payout' && buyIn.payout && (
            <>
              <div className="host-question-summary">
                <span>RÉSULTAT DES MISES</span>
                <strong>
                  {state.settings.teams.pink.name} {buyIn.payout.pink.delta >= 0 ? '+' : ''}{buyIn.payout.pink.delta}
                  {' · '}
                  {state.settings.teams.cyan.name} {buyIn.payout.cyan.delta >= 0 ? '+' : ''}{buyIn.payout.cyan.delta}
                </strong>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:buyin-dismiss')} type="button">Fermer le résultat</button>
            </>
          )}

          {buyIn.completed && buyIn.status === 'idle' && <p className="host-note">{state.settings.gameNames.buyin} terminé.</p>}
        </article>
        <article {...gamePanel('heist', 'heist-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.heist}</h2>
            <span>
              {theHeist.status === 'transition'
                ? `${heistSeconds}s`
                : theHeistLabel(theHeist.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'heist' &&
            theHeist.status === 'idle' &&
            !theHeist.completed && (
            <>
              <p className="host-note">{theHeist.totalTurns} mots. {formatMoney(theHeist.pointsPerWord)} au premier essai.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:heist-start')}
                type="button"
              >
                Démarrer {state.settings.gameNames.heist}
              </button>
            </>
          )}

          {theHeist.status === 'transition' && (
            <p className="host-note">Le braquage commence dans {heistSeconds}s.</p>
          )}

          {theHeist.status === 'setup' && (
            <>
              <div className="host-question-summary">
                <span>MOT {theHeist.turnIndex + 1}/{theHeist.totalTurns}</span>
                <strong>{crewWord(state)} {state.settings.teams[theHeist.currentTeam].name}</strong>
                <small>Guide : {heistClueGiver?.nickname ?? 'Joueur inconnu'} · Devine : {heistGuesser?.nickname ?? 'Joueur inconnu'}</small>
              </div>
              <button
                className="primary-button host-main-action"
                disabled={!heistClueGiver?.connected}
                onClick={() => socket.emit('host:heist-start-turn')}
                type="button"
              >
                Montrer le mot au guide
              </button>
            </>
          )}

          {theHeist.status === 'turn' && (
            <>
              <div className="host-question-summary heist-secret-summary">
                <span>MOT {theHeist.turnIndex + 1}/{theHeist.totalTurns} · {crewWord(state)} {state.settings.teams[theHeist.currentTeam].name} · {formatMoney(theHeist.currentValue)}</span>
                <strong>{theHeist.secretWord}</strong>
                <small>Guide : {heistClueGiver?.nickname ?? '…'} · Devine : {heistGuesser?.nickname ?? '…'}</small>
              </div>
              <div className="heist-host-actions heist-mdp-host-actions">
                <button className="secondary-button" disabled={theHeist.clueGiven} onClick={() => socket.emit('host:heist-clue')} type="button">
                  Indice donné
                </button>
                <button className="primary-button" disabled={!theHeist.clueGiven} onClick={() => socket.emit('host:heist-correct')} type="button">
                  Juste · {formatMoneyDelta(theHeist.currentValue)}
                </button>
                <button className="secondary-button" disabled={!theHeist.clueGiven} onClick={() => socket.emit('host:heist-wrong')} type="button">
                  Faux · indice suivant
                </button>
                <button className="danger-button" onClick={() => socket.emit('host:heist-foul')} type="button">
                  Faute · mot perdu
                </button>
              </div>
              <p className="host-note heist-mdp-host-why">
                {theHeist.clueGiven
                  ? 'Indice déjà donné. Attends la réponse.'
                  : 'Juste et Faux attendent l’indice.'}
              </p>
              <button className="danger-button host-main-action" onClick={() => socket.emit('host:heist-end-turn')} type="button">
                Temps écoulé · mot perdu
              </button>
            </>
          )}

          {theHeist.status === 'summary' && (
            <>
              <div className="host-question-summary">
                <span>{theHeist.wordResult === 'found' ? 'MOT TROUVÉ' : 'MOT PERDU'}</span>
                <strong>{theHeist.revealedWord}</strong>
                <small>{state.settings.teams.pink.name} {theHeist.found.pink} · {state.settings.teams.cyan.name} {theHeist.found.cyan}</small>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:heist-next')} type="button">
                {finalHeistTurn ? `Afficher le ${state.settings.labels.ledger}` : 'Mot suivant'}
              </button>
            </>
          )}

          {theHeist.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.heist} terminé. {theHeist.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:heist-finish')} type="button">
                Continuer vers {theHeist.nextGame}
              </button>
            </>
          )}

          {theHeist.completed && (
            <p className="host-note">{state.settings.gameNames.heist} terminé. Les montants sont conservés.</p>
          )}
        </article>
        <article {...gamePanel('safe', 'safe-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.safe}</h2>
            <span>{safeCracker.status === 'transition' || safeCracker.status === 'round' ? `${safeSeconds}s` : safeCrackerLabel(safeCracker.status)}</span>
          </div>

          {quiz.status === 'teams' && state.showFlow.currentSegment === 'safe' && safeCracker.status === 'idle' && !safeCracker.completed && (
            <>
              <p className="host-note">Chaque crew a son coffre. Chaque téléphone cache un indice. Les deux crews jouent en même temps.</p>
              <button className="primary-button host-main-action" disabled={!canStart} onClick={() => socket.emit('host:safe-start')} type="button">Démarrer {state.settings.gameNames.safe}</button>
            </>
          )}

          {safeCracker.status === 'transition' && <p className="host-note">Distribution des indices…</p>}

          {safeCracker.status === 'round' && (
            <>
              <div className="host-question-summary">
                <span>COFFRE {safeCracker.roundIndex + 1}/{safeCracker.totalRounds}</span>
                <strong>
                  {state.settings.teams.pink.name} : {safeCracker.hostCodes?.pink ?? '·'.repeat(safeCracker.answerLength || 4)}
                  {' · '}
                  {state.settings.teams.cyan.name} : {safeCracker.hostCodes?.cyan ?? '·'.repeat(safeCracker.answerLength || 4)}
                </strong>
                <small>{safeCracker.kind === 'word' ? 'Mots visibles' : 'Codes visibles'} uniquement sur cette console.</small>
              </div>
              <button className="danger-button host-main-action" onClick={() => socket.emit('host:safe-reveal')} type="button">Révéler les coffres</button>
            </>
          )}

          {safeCracker.status === 'reveal' && (
            <>
              <div className="host-question-summary">
                <span>COFFRE {safeCracker.roundIndex + 1}/{safeCracker.totalRounds}</span>
                <strong>
                  {state.settings.teams.pink.name} : {safeCracker.crews.pink.open ? formatMoneyDelta(safeCracker.crews.pink.points) : 'échec'}
                  {' · '}
                  {state.settings.teams.cyan.name} : {safeCracker.crews.cyan.open ? formatMoneyDelta(safeCracker.crews.cyan.points) : 'échec'}
                </strong>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit(finalSafeRound && mini.has('safe') ? 'host:safe-finish' : 'host:safe-next')} type="button">{finalSafeRound ? (mini.has('safe') ? `Continuer vers ${safeCracker.nextGame}` : `Afficher le ${state.settings.labels.ledger}`) : 'Coffre suivant'}</button>
            </>
          )}

          {safeCracker.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.safe} terminé. {safeCracker.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:safe-finish')} type="button">Continuer vers {safeCracker.nextGame}</button>
            </>
          )}

          {safeCracker.completed && <p className="host-note">{state.settings.gameNames.safe} terminé.</p>}
        </article>
        <article {...gamePanel('dye', 'dye-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.dye}</h2>
            <span>{dyePack.status === 'transition' ? `${dyeSeconds}s` : dyePackLabel(dyePack.status)}</span>
          </div>

          {quiz.status === 'teams' && state.showFlow.currentSegment === 'dye' && dyePack.status === 'idle' && !dyePack.completed && (
            <>
              <p className="host-note">Un sac, une bombe d’encre cachée. Le sac change de crew à chaque réponse validée.</p>
              <button className="primary-button host-main-action" disabled={!canStart} onClick={() => socket.emit('host:dye-start')} type="button">Démarrer {state.settings.gameNames.dye}</button>
            </>
          )}

          {dyePack.status === 'transition' && <p className="host-note">Préparation du sac…</p>}

          {dyePack.status === 'ready' && (
            <>
              <div className="host-question-summary">
                <span>SAC {dyePack.roundIndex + 1}/{dyePack.totalRounds}</span>
                <strong>{dyePack.theme}</strong>
                <small>Départ : {dyeHolder?.nickname}</small>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:dye-launch')} type="button">Lancer le sac</button>
            </>
          )}

          {dyePack.status === 'live' && (
            <>
              <div className="host-question-summary">
                <span>SAC EN JEU · {dyePack.passCount} PASSE{dyePack.passCount > 1 ? 'S' : ''}</span>
                <strong>{dyeHolder?.nickname} ({dyePack.holderTeam ? state.settings.teams[dyePack.holderTeam].name : ''})</strong>
                <small>{dyePack.theme}</small>
              </div>
              <div className="heist-host-actions">
                <button className="primary-button" onClick={() => socket.emit('host:dye-accept')} type="button">Réponse validée</button>
                <button className="danger-button" onClick={() => socket.emit('host:dye-explode')} type="button">Faire exploser</button>
              </div>
            </>
          )}

          {dyePack.status === 'boom' && (
            <>
              <div className="host-question-summary">
                <span>BOOM</span>
                <strong>{crewWord(state)} {dyePack.boomTeam ? state.settings.teams[dyePack.boomTeam].name : ''} perd {formatMoney(dyePack.penalty)}</strong>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit(finalDyeRound && mini.has('dye') ? 'host:dye-finish' : 'host:dye-next')} type="button">{finalDyeRound ? (mini.has('dye') ? `Continuer vers ${dyePack.nextGame}` : `Afficher le ${state.settings.labels.ledger}`) : 'Sac suivant'}</button>
            </>
          )}

          {dyePack.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.dye} terminé. {dyePack.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:dye-finish')} type="button">Continuer vers {dyePack.nextGame}</button>
            </>
          )}

          {dyePack.completed && <p className="host-note">{state.settings.gameNames.dye} terminé.</p>}
        </article>
        <article {...gamePanel('alibi', 'alibi-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.alibi}</h2>
            <span>{alibi.status === 'transition' || alibi.status === 'prep' || alibi.status === 'question' ? `${alibiSeconds}s` : alibiLabel(alibi.status)}</span>
          </div>

          {quiz.status === 'teams' && state.showFlow.currentSegment === 'alibi' && alibi.status === 'idle' && !alibi.completed && (
            <>
              <p className="host-note">Deux suspects d’un même crew répondent séparément aux mêmes questions. Chaque version qui colle rapporte de l’argent.</p>
              {!alibiCanStart && <p className="host-note">{alibiWhyNot}</p>}
              <button className="primary-button host-main-action" disabled={!alibiCanStart} onClick={() => socket.emit('host:alibi-start')} type="button">Démarrer {state.settings.gameNames.alibi}</button>
            </>
          )}

          {alibi.status === 'transition' && <p className="host-note">Convocation des suspects…</p>}

          {alibi.status === 'setup' && (
            <>
              <div className="host-question-summary">
                <span>TOUR {alibi.turnIndex + 1}/{alibi.totalTurns} · {crewWord(state, true)} {alibi.team ? state.settings.teams[alibi.team].name : ''}</span>
                <strong>{alibiSuspects.join(' et ')}</strong>
                <small>{alibi.scenario}</small>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:alibi-start-prep')} type="button">Lancer la préparation</button>
            </>
          )}

          {alibi.status === 'prep' && (
            <>
              <p className="host-note">Les suspects se mettent d’accord. Les questions restent cachées.</p>
              {state.crowdBet.phase === 'open' && <p className="host-note">Paris du public : {state.crowdBet.placed}/{state.crowdBet.of}</p>}
              <button className="danger-button host-main-action" onClick={() => socket.emit('host:alibi-end-prep')} type="button">Terminer la préparation</button>
            </>
          )}

          {alibi.status === 'question' && (
            <>
              <div className="host-question-summary">
                <span>QUESTION {alibi.questionIndex + 1}/{alibi.totalQuestions} · {alibi.answeredIds.length}/{alibi.suspectIds.length} RÉPONSES</span>
                <strong>{alibi.question}</strong>
              </div>
              <button className="danger-button host-main-action" onClick={() => socket.emit('host:alibi-reveal')} type="button">Révéler les réponses</button>
            </>
          )}

          {alibi.status === 'compare' && (
            <>
              <div className="host-question-summary">
                <span>QUESTION {alibi.questionIndex + 1}/{alibi.totalQuestions}</span>
                <strong>{alibi.answers?.map((answer) => `${state.players.find((player) => player.id === answer.playerId)?.nickname} : ${answer.text ?? '—'}`).join(' · ')}</strong>
              </div>
              <div className="heist-host-actions">
                <button className="primary-button" onClick={() => socket.emit('host:alibi-match')} type="button">Ça colle</button>
                <button className="danger-button" onClick={() => socket.emit('host:alibi-mismatch')} type="button">Ça ne colle pas</button>
              </div>
            </>
          )}

          {alibi.status === 'verdict' && (
            <>
              <div className="host-question-summary">
                <span>{alibi.matched ? 'ÇA COLLE' : 'GRILLÉS'}</span>
                <strong>{alibi.matched ? formatMoneyDelta(alibi.matchPoints) : 'Rien'}</strong>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:alibi-next')} type="button">{alibi.questionIndex + 1 < alibi.totalQuestions ? 'Question suivante' : 'Bilan du tour'}</button>
            </>
          )}

          {alibi.status === 'summary' && (
            <>
              <div className="host-question-summary">
                <span>TOUR {alibi.turnIndex + 1} TERMINÉ</span>
                <strong>{formatMoneyDelta(alibi.turnPoints)}</strong>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:alibi-next')} type="button">{alibi.turnIndex + 1 < alibi.totalTurns ? 'Tour suivant' : `Afficher le ${state.settings.labels.ledger}`}</button>
            </>
          )}

          {alibi.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.alibi} terminé. {alibi.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:alibi-finish')} type="button">Continuer vers {alibi.nextGame}</button>
            </>
          )}

          {alibi.completed && <p className="host-note">{state.settings.gameNames.alibi} terminé.</p>}
        </article>
        <article {...gamePanel('switch', 'switch-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.switch}</h2>
            <span>{theSwitch.status === 'transition' || theSwitch.status === 'bluff' ? `${switchSeconds}s` : theSwitchLabel(theSwitch.status)}</span>
          </div>

          {quiz.status === 'teams' && state.showFlow.currentSegment === 'switch' && theSwitch.status === 'idle' && !theSwitch.completed && (
            <>
              <p className="host-note">Un duel par paire adverse. Chaque joueur passe une fois.</p>
              {!switchCanStart && <p className="host-note">Il faut le même nombre de joueurs connectés dans chaque crew.</p>}
              <button className="primary-button host-main-action" disabled={!switchCanStart} onClick={() => socket.emit('host:switch-start')} type="button">Démarrer {state.settings.gameNames.switch}</button>
            </>
          )}

          {theSwitch.status === 'transition' && <p className="host-note">Préparation des sacs et des duels…</p>}

          {theSwitch.status === 'setup' && (
            <>
              <div className="host-question-summary">
                <span>DUEL {theSwitch.roundIndex + 1}/{theSwitch.totalRounds}</span>
                <strong>{switchInsider?.nickname} face à {switchDecider?.nickname}</strong>
                <small>L’initié consulte son sac sur son téléphone.</small>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:switch-start-bluff')} type="button">Lancer le bluff</button>
            </>
          )}

          {theSwitch.status === 'bluff' && (
            <>
              <div className="host-question-summary">
                <span>BLUFF · {switchSeconds} SECONDES</span>
                <strong>{switchInsider?.nickname} doit convaincre {switchDecider?.nickname}</strong>
                <small>Un sac contient {formatMoney(theSwitch.bagPoints)}. L’autre est vide.</small>
                {state.crowdBet.phase === 'open' && <small>Paris du public : {state.crowdBet.placed}/{state.crowdBet.of}</small>}
              </div>
              <button className="danger-button host-main-action" onClick={() => socket.emit('host:switch-end-bluff')} type="button">Passer à la décision</button>
            </>
          )}

          {theSwitch.status === 'decision' && (
            <>
              <div className="host-question-summary">
                <span>DÉCISION</span>
                <strong>{switchDecider?.nickname} choisit sur son téléphone</strong>
                <small>Commandes de secours :</small>
              </div>
              <div className="heist-host-actions">
                <button className="primary-button" onClick={() => socket.emit('host:switch-decide', 'keep')} type="button">Garder</button>
                <button className="secondary-button" onClick={() => socket.emit('host:switch-decide', 'switch')} type="button">Échanger</button>
              </div>
            </>
          )}

          {theSwitch.status === 'result' && (
            <>
              <div className="host-question-summary">
                <span>{theSwitch.choice === 'keep' ? 'SACS GARDÉS' : 'SACS ÉCHANGÉS'}</span>
                <strong>{switchMoneyHolder?.nickname} repart avec {formatMoney(theSwitch.bagPoints)}</strong>
                <small>{formatMoneyDelta(theSwitch.pointsAwarded)} pour le {state.settings.labels.crew.toLowerCase()} {theSwitch.winnerTeam ? state.settings.teams[theSwitch.winnerTeam].name : ''}</small>
              </div>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:switch-next')} type="button">{finalSwitchRound ? `Afficher le ${state.settings.labels.ledger}` : 'Duel suivant'}</button>
            </>
          )}

          {theSwitch.status === 'scoreboard' && (
            <>
              <p className="host-note">{state.settings.gameNames.switch} terminé. {theSwitch.nextGame} vient ensuite.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:switch-finish')} type="button">Continuer vers {theSwitch.nextGame}</button>
            </>
          )}

          {theSwitch.completed && <p className="host-note">{state.settings.gameNames.switch} terminé.</p>}
        </article>
        <article {...gamePanel('fm', 'fm-control-panel')}>
          <div className="panel-title-row">
            <h2>{state.settings.gameNames.fm}</h2>
            <span>
              {viceFm.status === 'transition' || viceFm.status === 'round'
                ? `${fmSeconds}s`
                : viceFmLabel(viceFm.status)}
            </span>
          </div>

          {quiz.status === 'teams' &&
            state.showFlow.currentSegment === 'fm' &&
            viceFm.status === 'idle' &&
            !viceFm.completed && (
            <>
              <p className="host-note">{viceFm.totalRounds} piste{viceFm.totalRounds === 1 ? '' : 's'}. Un buzz coupe la musique.</p>
              <button
                className="primary-button host-main-action"
                disabled={!canStart}
                onClick={() => socket.emit('host:fm-start')}
                type="button"
              >
                Démarrer {state.settings.gameNames.fm}
              </button>
            </>
          )}

          {viceFm.status === 'transition' && (
            <p className="host-note">La station démarre dans {fmSeconds}s.</p>
          )}

          {(viceFm.status === 'round' || viceFm.status === 'buzzed' || viceFm.status === 'reveal') && viceFm.round && (
            <>
              <div className="host-question-summary">
                <span>PISTE {viceFm.roundIndex + 1}/{viceFm.totalRounds}</span>
                <strong>
                  {viceFm.status === 'reveal'
                    ? `${viceFm.revealedTitle} · ${viceFm.revealedArtist}`
                    : viceFm.status === 'buzzed'
                      ? `${fmBuzzedPlayer?.nickname ?? 'Joueur'} a buzzé`
                      : 'Écoute l’extrait'}
                </strong>
                {viceFm.status === 'reveal'
                  ? <small>{fmCorrectPlayer ? `${fmCorrectPlayer.nickname} · +${viceFm.pointsAwarded}` : 'Personne n’a trouvé'}</small>
                  : <small>{viceFm.lockedPlayerIds.length} joueur{viceFm.lockedPlayerIds.length === 1 ? '' : 's'} bloqué{viceFm.lockedPlayerIds.length === 1 ? '' : 's'}</small>}
                {viceFm.status !== 'reveal' && viceFm.expectedAnswer && <small>Réponse attendue : {viceFm.expectedAnswer}</small>}
              </div>
              {(viceFm.status === 'reveal' ? viceFm.revealAudioUrl : viceFm.round.audioUrl) && (
                <FmHostPlayer
                  key={viceFm.status === 'reveal' ? viceFm.revealAudioUrl : viceFm.round.audioUrl}
                  playback={viceFm.playback}
                  serverNow={state.serverNow}
                  socket={socket}
                  src={(viceFm.status === 'reveal' ? viceFm.revealAudioUrl : viceFm.round.audioUrl) ?? ''}
                />
              )}
              {viceFm.status === 'buzzed' && (
                <div className="heist-host-actions">
                  <button className="primary-button" onClick={() => socket.emit('host:fm-correct')} type="button">Bonne réponse</button>
                  <button className="secondary-button" onClick={() => socket.emit('host:fm-wrong')} type="button">Mauvaise réponse</button>
                </div>
              )}
              {viceFm.status === 'buzzed' && (
                <BuzzOrderPanel answeringId={viceFm.buzzedPlayerId} lockedIds={viceFm.lockedPlayerIds} socket={socket} state={state} />
              )}
              {viceFm.status === 'round' || viceFm.status === 'buzzed' ? (
                <button className="danger-button host-main-action" onClick={() => socket.emit('host:fm-reveal')} type="button">
                  Révéler la chanson
                </button>
              ) : finalFmRound ? (
                <button className="primary-button host-main-action" onClick={() => socket.emit(mini.has('fm') ? 'host:fm-finish' : 'host:fm-scoreboard')} type="button">
                  {mini.has('fm') ? `Continuer vers ${viceFm.nextGame}` : `Afficher le ${state.settings.labels.ledger}`}
                </button>
              ) : (
                <button className="primary-button host-main-action" onClick={() => socket.emit('host:fm-next')} type="button">
                  Piste suivante
                </button>
              )}
            </>
          )}

          {viceFm.status === 'scoreboard' && (
            <>
              <p className="host-note">Le {state.settings.labels.ledger} est affiché.</p>
              <button className="primary-button host-main-action" onClick={() => socket.emit('host:fm-finish')} type="button">
                Continuer vers {viceFm.nextGame}
              </button>
            </>
          )}

          {viceFm.completed && viceFm.status === 'idle' && <p className="host-note">{state.settings.gameNames.fm} terminé.</p>}
        </article>
        {/* An extra the host may never use: with the night's other panels, not where the first button of the page is. */}
        <RaidLauncher socket={socket} state={state} />
        <MolesPanel state={state} />
        <SideJobsPanel state={state} />
        <FinalePanel socket={socket} state={state} />
      </section>
      </div>
    </main>
  )
}

// One label per finale step: the button that moves to the step.
const finaleStepLabels: Record<FinaleStep, string> = {
  ready: 'Verdict prêt',
  numbers: 'Montrer la soirée en chiffres',
  accusePink: 'Révéler qui le premier crew a accusé',
  molePink: 'Dire la vérité sur le premier crew',
  accuseCyan: 'Révéler qui le second crew a accusé',
  moleCyan: 'Dire la vérité sur le second crew',
  bill: 'Régler la note des taupes',
  sideJobs: 'Montrer les jobs annexes',
  take: 'Révéler les comptes',
  winner: 'Révéler le crew gagnant',
}

// The host console always gets the real values from the server, even while the ledger is dark.
// Host-only list of who buzzed, in order, with the gap to the first buzz.
function BuzzOrderPanel({ answeringId, lockedIds, socket, state }: {
  answeringId: string | null
  lockedIds: string[]
  socket: Socket
  state: RoomState
}) {
  const order = state.buzzOrder
  if (order.length === 0) return null
  const firstAt = order[0]!.at
  const answering = state.players.find((player) => player.id === answeringId)
  const next = answering?.team
    ? order.find((entry) => entry.team !== null && entry.team !== answering.team &&
      entry.playerId !== answeringId && !lockedIds.includes(entry.playerId) &&
      state.players.some((player) => player.id === entry.playerId && player.connected))
    : undefined
  return (
    <div className="buzzorder-panel">
      <ol className="buzzorder-list">
        {order.map((entry) => {
          const player = state.players.find((candidate) => candidate.id === entry.playerId)
          const gap = entry.at - firstAt
          return (
            <li className={`buzzorder-row${entry.playerId === answeringId ? ' is-answering' : ''}${lockedIds.includes(entry.playerId) ? ' is-locked' : ''}`} key={entry.playerId}>
              <strong>{player?.nickname ?? 'Joueur'}</strong>
              <span>{entry.team ? state.settings.teams[entry.team].name : '-'}</span>
              <span>{gap === 0 ? '1er' : `+${gap} ms`}</span>
            </li>
          )
        })}
      </ol>
      {next?.team && (
        <button className="secondary-button" onClick={() => socket.emit('host:buzz-pass-opposing')} type="button">
          Main à {state.settings.teams[next.team].name}
        </button>
      )}
    </div>
  )
}

// One player in the people panel: who it is, whether the phone is still connected, and a small remove.
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <button className="host-people-copy" onClick={copy} type="button">{copied ? 'Copié' : 'Copier'}</button>
  )
}

function HostPeopleRow({ canRemove, isLeader = false, player, socket }: {
  canRemove: boolean
  isLeader?: boolean
  player: Player
  socket: Socket
}) {
  function remove() {
    if (!window.confirm(`Retirer ${player.nickname} de la soirée ?`)) return
    socket.emit('host:remove-player', player.id)
  }
  return (
    <div className={`host-people-row ${player.connected ? '' : 'is-offline'}`}>
      <PlayerAvatar avatar={player.avatar} size="small" />
      <strong>{isLeader && <span aria-label="Chef du crew" title="Chef du crew">★ </span>}{player.nickname}</strong>
      {!player.team && <span className="host-people-score">{player.quizScore} pts</span>}
      <span className="host-people-state">
        <span className={`connection-dot ${player.connected ? 'is-live' : ''}`} />
        {player.connected ? 'En ligne' : 'Hors ligne'}
      </span>
      {canRemove && (
        <button aria-label={`Retirer ${player.nickname}`} className="host-people-remove" onClick={remove} type="button">
          Retirer
        </button>
      )}
    </div>
  )
}

function hostCrewTotal(state: RoomState, crew: 'pink' | 'cyan'): number {
  return state.players.filter((player) => player.team === crew).reduce((total, player) => total + player.teamScore, 0)
}

function formatTileText(tile: NightTile): string {
  const seconds = (ms: number, digits: number) => `${(ms / 1000).toFixed(digits).replace('.', ',')} s`
  switch (tile.kind) {
    case 'time': return seconds(tile.value, 2)
    case 'crewTime': return seconds(tile.value, 1)
    case 'money': return formatMoney(tile.value)
    case 'points': return `${tile.value} pts`
    case 'duel': return `duel ${tile.value}`
    default: return String(tile.value)
  }
}

// The host's own raid button: only in a gap where nothing else is going on.
// Story cards on the TV. Only the host moves them. An intro never starts or changes a game.
function IntroPanel({ currentKey, flowOrder, gameIdle, socket, state }: {
  currentKey: string | null
  flowOrder: string[]
  gameIdle: boolean
  socket: Socket
  state: RoomState
}) {
  const { intro } = state
  if (intro) {
    return (
      <article className="host-panel">
        <div className="panel-title-row">
          <h2>INTRO</h2>
          <span>{intro.cardIndex + 1} sur {intro.totalCards}</span>
        </div>
        <div className="heist-host-actions intro-host-actions">
          <button className="primary-button host-main-action" onClick={() => socket.emit('host:intro-next')} type="button">Suivant</button>
          <button className="secondary-button" onClick={() => socket.emit('host:intro-skip')} type="button">Passer</button>
        </div>
      </article>
    )
  }
  if (!currentKey || !gameIdle || state.showFlow.finished) return null
  const { chapters, chapterIntros, gameIntros } = state.settings.intros
  const chapter = chapters.find((item) => item.games.includes(currentKey) && (chapterIntros[item.id]?.length ?? 0) > 0)
  const firstOfChapter = chapter !== undefined && flowOrder.find((key) => chapter.games.includes(key)) === currentKey
  const hasGameIntro = (gameIntros[currentKey]?.length ?? 0) > 0
  if (!hasGameIntro && !firstOfChapter) return null
  return (
    <article className="host-panel">
      <div className="panel-title-row"><h2>INTRO</h2></div>
      <div className="heist-host-actions intro-host-actions">
        {hasGameIntro && <button className="secondary-button host-main-action" onClick={() => socket.emit('host:intro-start', { kind: 'game', key: currentKey })} type="button">Lancer l’intro</button>}
        {firstOfChapter && chapter && <button className="secondary-button" onClick={() => socket.emit('host:intro-start', { kind: 'chapter', key: chapter.id })} type="button">Intro du chapitre</button>}
      </div>
    </article>
  )
}

function RaidLauncher({ socket, state }: { socket: Socket; state: RoomState }) {
  const { raids } = state.settings
  if (!raids.enabled) return null
  const gap = state.quiz.status === 'teams' && !state.showFlow.finished && state.step === null &&
    state.buyIn.status === 'idle' && state.buzzer.status === 'idle' &&
    [state.emojiGang, state.streetScramble, state.vicePrice, state.barOuPasBar, state.mostWanted, state.focus, state.theHeist,
      state.safeCracker, state.dyePack, state.alibi, state.theSwitch, state.viceFm].every((game) => game.status === 'idle')
  const crewPlayers = state.players.filter((player) => player.connected && player.team).length
  const ready = gap && crewPlayers >= 2
  return (
    <article className="host-panel raid-launcher">
      <div className="panel-title-row">
        <h2>DESCENTE DE POLICE</h2>
        <span>{ready ? 'possible' : 'indisponible'}</span>
      </div>
      <p className="host-note">
        {ready
          ? 'Lance une descente maintenant : elle ne remplace pas celles que la soirée a déjà prévues.'
          : crewPlayers < 2 && gap
            ? 'Il faut au moins deux joueurs connectés dans un crew.'
            : 'Possible seulement entre deux jeux, quand rien d’autre n’est en cours.'}
      </p>
      <button className="secondary-button host-main-action" disabled={!ready} onClick={() => socket.emit('host:raid-start')} type="button">Lancer une descente</button>
    </article>
  )
}

const stepPhaseLabels = {
  due: 'à lancer',
  evidence: 'les preuves sont à l’écran',
  vote: 'le vote est ouvert',
  sealed: 'scellé',
  on: 'en cours',
  result: 'résultat à l’écran',
} as const

// The step between two games: impossible to miss, hard to skip by mistake (skipping asks twice).
function StepPanel({ socket, state }: { socket: Socket; state: RoomState }) {
  const step = state.step
  const [confirmSkip, setConfirmSkip] = useState(false)
  if (!step) return null
  if (step.kind === 'raid') {
    return (
      <article className="host-panel step-panel raid-step-panel">
        <div className="panel-title-row">
          <h2>DESCENTE DE POLICE</h2>
          <span>{step.phase === 'due' ? 'prévue' : stepPhaseLabels[step.phase]}</span>
        </div>
        <p className="host-note">
          {step.phase === 'due' && 'Une descente commence toute seule dans quelques secondes. Rien n’est annoncé aux joueurs.'}
          {step.phase === 'on' && `Les joueurs touchent leur téléphone : ${step.voted.pink.count + step.voted.cyan.count} / ${step.voted.pink.of + step.voted.cyan.of}.`}
          {step.phase === 'result' && 'Le résultat s’affiche, puis la soirée reprend toute seule.'}
        </p>
        <p className="host-note">Aucun jeu ne peut démarrer tant que la descente n’est pas terminée.</p>
        {step.phase !== 'result' && (
          <div className="step-buttons">
            <button className="danger-button" onClick={() => socket.emit('host:step-skip')} type="button">Annuler la descente : personne ne paie</button>
          </div>
        )}
      </article>
    )
  }
  const title = step.kind === 'accusation' ? 'ACCUSATION FINALE' : 'VOTE DE SUSPICION'
  const payoutOpen = state.buyIn.status === 'payout'
  const crewName = (crew: 'pink' | 'cyan') => state.settings.teams[crew].name
  return (
    <article className="host-panel step-panel">
      <div className="panel-title-row">
        <h2>{title}</h2>
        <span>{stepPhaseLabels[step.phase]}</span>
      </div>
      <p className="host-note">Aucun jeu ne peut démarrer tant que cette étape n’est pas terminée.</p>
      {payoutOpen && <p className="host-note">Ferme d’abord le résultat des mises.</p>}
      {step.phase === 'vote' && (
        <p className="host-note">
          Votes : {crewName('pink')} {step.voted.pink.count}/{step.voted.pink.of} · {crewName('cyan')} {step.voted.cyan.count}/{step.voted.cyan.of}
        </p>
      )}
      <div className="step-buttons">
        {step.phase === 'due' && <button className="primary-button host-main-action" disabled={payoutOpen} onClick={() => socket.emit('host:step-start')} type="button">Montrer les preuves</button>}
        {step.phase === 'evidence' && <button className="primary-button host-main-action" onClick={() => socket.emit('host:step-open-vote')} type="button">Ouvrir le vote</button>}
        {step.phase === 'vote' && <button className="primary-button host-main-action" onClick={() => socket.emit('host:step-close')} type="button">Sceller maintenant</button>}
        {step.phase === 'sealed' && <button className="primary-button host-main-action" onClick={() => socket.emit('host:step-continue')} type="button">Continuer la soirée</button>}
        {step.phase !== 'sealed' && !confirmSkip && (
          <button className="danger-button" onClick={() => setConfirmSkip(true)} type="button">Sauter cette étape</button>
        )}
        {step.phase !== 'sealed' && confirmSkip && (
          <>
            <button className="danger-button" onClick={() => { setConfirmSkip(false); socket.emit('host:step-skip') }} type="button">Oui, sauter : rien ne sera enregistré</button>
            <button className="secondary-button" onClick={() => setConfirmSkip(false)} type="button">Non, garder l’étape</button>
          </>
        )}
      </div>
    </article>
  )
}

const cardLabels = { ready: 'prête', armed: 'armée', used: 'utilisée', locked: 'verrouillée' } as const
const coverLabels = { burned: 'grillée', holds: 'tient toujours', 'wrongly-accused': 'accusation à tort', clear: 'hors de cause' } as const
const verdictLabels = { right: 'bonne accusation', wrong: 'mauvaise accusation', none: 'pas d’arrestation' } as const

// Whether moles play tonight, or why not. The names and the progress stay hidden until the host
// presses and holds, so the host can run the show without knowing and a neighbour cannot read it.
function MolesPanel({ state }: { state: RoomState }) {
  const moles = state.moles
  const crewName = (crew: 'pink' | 'cyan') => `${state.settings.labels.crew} ${state.settings.teams[crew].name}`
  return (
    <article className="host-panel moles-panel">
      <div className="panel-title-row">
        <h2>Taupes</h2>
        <span>{moles.inPlay ? 'En jeu' : 'Pas ce soir'}</span>
      </div>
      {!moles.inPlay && (
        <p className="host-note">{moles.reason ?? 'Les taupes sont distribuées quand les crews sont formés.'}</p>
      )}
      {moles.inPlay && (
        <>
          <p className="host-note">Une taupe par crew. Les joueurs ne voient rien avant le verdict.</p>
          <HoldToReveal className="moles-hold" hint="Maintiens pour lire">
            {(moles.detail ?? []).map((entry) => (
              <div className="moles-entry" key={entry.playerId}>
                <strong>{entry.nickname} · sous couverture chez {crewName(entry.hidIn)}, travaille pour {crewName(entry.realCrew)}</strong>
                <span>Couverture : {entry.cover ? coverLabels[entry.cover] : 'pas encore jugée'}{entry.locked ? ' · pouvoirs verrouillés' : ''}{entry.votesReceived.length > 0 ? ` · votes de suspicion : ${entry.votesReceived.join(' puis ')} voix contre` : ''}</span>
                <ul>
                  {entry.jobs.map((job) => (
                    <li key={job.id}>
                      {job.title} {job.done ? 'rempli' : `${job.progress}/${job.goal}`}
                      {job.evidence ? ` · preuve : ${job.evidence}` : ''}
                    </li>
                  ))}
                  <li>
                    Blackout {cardLabels[entry.blackout]}
                    {entry.blackoutEvidence ? ` · preuve : ${entry.blackoutEvidence}` : ''}
                  </li>
                </ul>
              </div>
            ))}
            {(moles.report?.rounds ?? []).map((round, roundIndex) => (
              <div className="moles-entry" key={`round-${roundIndex}`}>
                <strong>{round.kind === 'vote' ? `Vote de suspicion ${roundIndex + 1}` : 'Bulletins de l’accusation'}</strong>
                <span>{round.ballots.length > 0 ? round.ballots.map((ballot) => `${ballot.from} → ${ballot.to}`).join(' · ') : 'Aucun bulletin.'}</span>
              </div>
            ))}
            {moles.report?.accusations && (['pink', 'cyan'] as const).map((team) => (
              <div className="moles-entry" key={`accusation-${team}`}>
                <strong>Accusation de {crewName(team)}</strong>
                <span>{moles.report!.accusations![team].accused ?? 'personne'} · {verdictLabels[moles.report!.accusations![team].verdict]}</span>
              </div>
            ))}
            {(moles.report?.missions ?? []).map((mission) => (
              <div className="moles-entry" key={`mission-${mission.owner}`}>
                <strong>Mission {deName(mission.owner)}</strong>
                <span>{mission.progress}/{mission.goal}{mission.done ? ' · réussie' : ''}</span>
              </div>
            ))}
          </HoldToReveal>
        </>
      )}
    </article>
  )
}

// One held area for every side job dealt, like the moles. Hidden until the host holds.
function SideJobsPanel({ state }: { state: RoomState }) {
  const detail = state.sideJobs.detail
  const crewName = (crew: 'pink' | 'cyan') => `${state.settings.labels.crew} ${state.settings.teams[crew].name}`
  if (!state.settings.sideJobs.enabled) return null
  return (
    <article className="host-panel side-jobs-panel">
      <div className="panel-title-row">
        <h2>Jobs annexes</h2>
        <span>{detail && detail.length > 0 ? `${detail.length} en jeu` : 'Aucun'}</span>
      </div>
      {(!detail || detail.length === 0) && (
        <p className="host-note">Distribués quand les crews sont formés, un par joueur loyal.</p>
      )}
      {detail && detail.length > 0 && (
        <HoldToReveal className="side-jobs-hold" hint="Maintiens pour lire">
          {detail.map((entry) => (
            <div className="moles-entry" key={entry.playerId}>
              <strong>{entry.nickname} · {crewName(entry.crew)} · {entry.job.title}</strong>
              <span>{entry.job.done ? 'Rempli' : `${entry.job.progress}/${entry.job.goal}`} · {entry.job.text}</span>
            </div>
          ))}
        </HoldToReveal>
      )}
    </article>
  )
}

function FinalePanel({ socket, state }: { socket: Socket; state: RoomState }) {
  const finale = state.finale
  const index = finale.steps.indexOf(finale.status as FinaleStep)
  const next = index >= 0 ? finale.steps[index + 1] : undefined
  const payoutOpen = state.buyIn.status === 'payout'
  const pinkTotal = hostCrewTotal(state, 'pink')
  const cyanTotal = hostCrewTotal(state, 'cyan')
  const winnerName = finale.winnerTeam && finale.winnerTeam !== 'tie'
    ? state.settings.teams[finale.winnerTeam].name
    : null
  return (
    <article className="host-panel finale-control-panel">
      <div className="panel-title-row">
        <h2>Verdict final</h2>
        <span>{finale.status === 'idle' ? 'En attente' : finaleStepLabels[finale.status]}</span>
      </div>
      {finale.status === 'idle' && <p className="host-note">Disponible après le dernier jeu.</p>}
      {finale.status !== 'idle' && (
        <p className="host-note">Étapes : {finale.steps.map((step) => (step === finale.status ? `[${finaleStepLabels[step]}]` : finaleStepLabels[step])).join(' → ')}</p>
      )}
      {state.ledger.dark && finale.status !== 'idle' && (
        <p className="host-note">Les comptes sont scellés : les joueurs ne voient pas les totaux. Total {state.settings.teams.pink.name} {formatMoney(pinkTotal)} · {state.settings.teams.cyan.name} {formatMoney(cyanTotal)}.</p>
      )}
      {finale.status !== 'idle' && finale.numbers.length > 0 && (
        <ul className="host-note host-night-list">
          {finale.numbers.map((tile) => (
            <li key={tile.id}>{tile.label} : {tile.who} · {formatTileText(tile)}{tile.detail ? ` (${tile.detail})` : ''}</li>
          ))}
        </ul>
      )}
      {payoutOpen && finale.status !== 'idle' && <p className="host-note">Ferme d’abord le résultat des mises.</p>}
      {next && (
        <button
          className="primary-button host-main-action"
          disabled={payoutOpen}
          onClick={() => socket.emit('host:finale-next')}
          type="button"
        >
          {finaleStepLabels[next]}
        </button>
      )}
      {finale.status === 'winner' && (
        <p className="host-note">
          {finale.winnerTeam === 'tie' ? 'Égalité finale.' : `${state.settings.labels.topCrew} : ${winnerName}.`}
        </p>
      )}
    </article>
  )
}

function showLabel(state: RoomState): string {
  if (state.finale.status !== 'idle' && state.buyIn.status !== 'payout') {
    return `Verdict final · ${finaleStepLabels[state.finale.status]}`
  }
  if (state.buyIn.status === 'betting' || state.buyIn.status === 'sealed' || state.buyIn.status === 'payout') {
    return `${state.settings.gameNames.buyin} · ${buyInLabel(state.buyIn.status)}`
  }
  const { quiz, emojiGang, streetScramble, vicePrice, barOuPasBar, mostWanted, focus, theHeist, safeCracker, dyePack, alibi, theSwitch, viceFm } = state
  const names = state.settings.gameNames
  if (viceFm.status !== 'idle') return `${names.fm} · ${viceFmLabel(viceFm.status)}`
  if (theSwitch.status !== 'idle') return `${names.switch} · ${theSwitchLabel(theSwitch.status)}`
  if (alibi.status !== 'idle') return `${names.alibi} · ${alibiLabel(alibi.status)}`
  if (dyePack.status !== 'idle') return `${names.dye} · ${dyePackLabel(dyePack.status)}`
  if (safeCracker.status !== 'idle') return `${names.safe} · ${safeCrackerLabel(safeCracker.status)}`
  if (theHeist.status !== 'idle') return `${names.heist} · ${theHeistLabel(theHeist.status)}`
  if (focus.status !== 'idle') return `${names.focus} · ${focusLabel(focus.status)}`
  if (mostWanted.status !== 'idle') return `${names.wanted} · ${mostWantedLabel(mostWanted.status)}`
  if (barOuPasBar.status !== 'idle') return `${names.bar} · ${barOuPasBarLabel(barOuPasBar.status)}`
  if (vicePrice.status !== 'idle') return `${names.price} · ${vicePriceLabel(vicePrice.status)}`
  if (streetScramble.status !== 'idle') return `${names.street} · ${streetScrambleLabel(streetScramble.status)}`
  return emojiGang.status === 'idle'
    ? quiz.status === 'idle' ? 'Lobby' : `${names.quiz} · ${quizLabel(quiz.status)}`
    : `${names.emoji} · ${emojiGangLabel(emojiGang.status)}`
}

function buyInLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'betting': return 'Mises en cours'
    case 'sealed': return 'Mises scellées'
    case 'pending': return 'En attente du résultat'
    case 'payout': return 'Résultat'
    default: return status
  }
}

function alibiLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Préparation'
    case 'setup': return 'Suspects désignés'
    case 'prep': return 'Concertation'
    case 'question': return 'Réponses en cours'
    case 'compare': return 'Comparaison'
    case 'verdict': return 'Verdict'
    case 'summary': return 'Bilan'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function dyePackLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Préparation'
    case 'ready': return 'Sac prêt'
    case 'live': return 'Sac en jeu'
    case 'boom': return 'Explosion'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function safeCrackerLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Préparation'
    case 'round': return 'Coffres en jeu'
    case 'reveal': return 'Codes révélés'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function viceFmLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Jingle'
    case 'round': return 'Piste active'
    case 'buzzed': return 'Buzz'
    case 'reveal': return 'Réponse affichée'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function theSwitchLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Préparation'
    case 'setup': return 'Sacs distribués'
    case 'bluff': return 'Bluff'
    case 'decision': return 'Décision'
    case 'result': return 'Résultat'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function theHeistLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'setup': return 'Préparation'
    case 'turn': return 'Manche active'
    case 'summary': return 'Bilan'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function focusLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'round': return 'Buzzer ouvert'
    case 'buzzed': return 'Réponse en cours'
    case 'reveal': return 'Image révélée'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function barOuPasBarLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'round': return 'Votes ouverts'
    case 'reveal': return 'Verdict affiché'
    case 'scoreboard': return 'Scores'
    default: return status
  }
}

function mostWantedLabel(status: string): string {
  switch (status) {
    case 'idle': return 'Prêt'
    case 'transition': return 'Transition'
    case 'round': return 'Buzzer ouvert'
    case 'buzzed': return 'Buzz'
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
    case 'round': return 'Buzzer ouvert'
    case 'buzzed': return 'Buzz reçu'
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
    case 'transition': return 'Question suivante'
    case 'question': return 'Question active'
    case 'reveal': return 'Réponse affichée'
    case 'leaderboard': return 'Classement'
    case 'teams': return 'Crews formés'
    default: return status
  }
}
