import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeftRight, BellRing, Bomb, BriefcaseBusiness, Check, Coins, Droplets, Eye, Fingerprint, Flame, KeyRound, Pause, Play, LockKeyhole, LockKeyholeOpen, Radio, ScanSearch, Smartphone, ThumbsDown, ThumbsUp, Trophy, Vault, X, type LucideIcon } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState, type CSSProperties } from 'react'
import { EmojiClueIcons } from '../components/EmojiClueIcons'
import { FmTvAudio, formatTime, playbackPositionMs } from '../components/FmPlayer'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { PlayerIdCard } from '../components/PlayerIdCard'
import { VicePriceIcon } from '../components/VicePriceIcon'
import { formatPrice } from '../formatPrice'
import { formatEventDate } from '../formatEventDate'
import { blackoutIsLive } from '../blackout'
import { TAKE_COUNT_MS } from '../types'
import { crewTotal, crewTotalLabel, crewTotalText, crewWord, finalCrewOf, formatMoney, formatMoneyClimbing, formatMoneyDelta, ledgerTitle } from '../money'
import type { CrowdBetChoice, IntroState, NightTile, Player, RoomState } from '../types'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'
import { useSound } from '../sound/useSound'
import { isTvPreview } from '../tvPreview'

const optionLetters = ['A', 'B', 'C', 'D']

function activeScreenTheme(state: RoomState) {
  if (state.buyIn.status === 'payout' || state.buyIn.status === 'betting' || state.buyIn.status === 'sealed') return 'buyin'
  if (state.finale.status !== 'idle' || state.viceFm.status !== 'idle') return 'fm'
  if (state.theSwitch.status !== 'idle') return 'switch'
  if (state.safeCracker.status !== 'idle') return 'safe'
  if (state.dyePack.status !== 'idle') return 'dye'
  if (state.alibi.status !== 'idle') return 'alibi'
  if (state.focus.status !== 'idle') return 'focus'
  if (state.theHeist.status !== 'idle') return 'heist'
  if (state.barOuPasBar.status !== 'idle') return 'bar'
  if (state.mostWanted.status !== 'idle') return 'wanted'
  if (state.vicePrice.status !== 'idle') return 'price'
  if (state.streetScramble.status !== 'idle') return 'street'
  if (state.emojiGang.status !== 'idle') return 'emoji'
  if (state.quiz.status !== 'idle') return 'quiz'
  return 'lobby'
}

type BeatKey = keyof RoomState['settings']['beats']

// The heist step a game stands for. Emoji Gang has one per topic. Empty means no line.
function beatFor(state: RoomState, key: BeatKey): string {
  if (key === 'emoji') return state.settings.emojiTopicBeats[state.emojiGang.topic] ?? state.settings.beats.emoji
  return state.settings.beats[key]
}

function BeatLine({ state, game }: { state: RoomState; game: BeatKey }) {
  const beat = beatFor(state, game)
  return beat ? <p className="beat-line">{beat}</p> : null
}

function beatForSegment(state: RoomState, segment: string): string {
  if (segment.startsWith('emoji-')) {
    return state.settings.emojiTopicBeats[segment.slice(6) as keyof RoomState['settings']['emojiTopicBeats']] ?? ''
  }
  return state.settings.beats[segment as BeatKey] ?? ''
}

function isMiniGame(state: RoomState, key: BeatKey): boolean {
  const { miniSegments } = state.settings
  if (key === 'emoji') return miniSegments.includes(state.showFlow.currentSegment)
  return miniSegments.includes(key)
}

// Round header name. Minis have no intro, so their header carries the beat.
function headerName(state: RoomState, key: BeatKey): string {
  const name = state.settings.gameNames[key].toUpperCase()
  const beat = beatFor(state, key)
  return isMiniGame(state, key) && beat ? `${name} · ${beat.toUpperCase()}` : name
}

export function ScreenPage() {
  const { state, connected } = useRoom('screen')
  const { needsUnlock } = useSound(state, connected)
  // Vice FM's player screen is bare: no header, no backdrop, colours from the song.
  const fmTv = ['round', 'buzzed', 'reveal'].includes(state.viceFm.status) && Boolean(state.viceFm.round)
  const fmPalette = state.viceFm.palette

  return (
    <main
      className={`screen-page theme-${activeScreenTheme(state)}${fmTv ? ' fm-tv-active' : ''}`}
      style={fmTv && fmPalette ? { '--fm-tv-primary': fmPalette.primary, '--fm-tv-secondary': fmPalette.secondary, '--fm-tv-text': fmPalette.text } as CSSProperties : undefined}
    >
      <MiamiBackdrop />
      {needsUnlock && <p className="sound-prompt">Cliquer pour activer le son</p>}
      {!state.intro && <ScreenHeader connected={connected} title={state.settings.event.title} />}
      <AnimatePresence mode="wait">
        {state.intro ? (
          <IntroScreen key={`intro-${state.intro.kind}-${state.intro.key}-${state.intro.cardIndex}`} intro={state.intro} state={state} />
        ) : state.buyIn.status === 'payout' ? (
          <BuyInPayoutScreen key="buyin-payout" state={state} />
        ) : state.buyIn.status === 'betting' ? (
          <BuyInBettingScreen key="buyin-betting" state={state} />
        ) : state.buyIn.status === 'sealed' ? (
          <BuyInSealedScreen key="buyin-sealed" state={state} />
        ) : state.step && state.step.phase !== 'due' ? (
          <StepScreen key={`step-${state.step.kind}-${state.step.phase === 'sealed' ? 'sealed' : 'open'}`} state={state} />
        ) : state.finale.status === 'ready' ? (
          <FinaleReadyScreen key="finale-ready" state={state} />
        ) : state.finale.status === 'numbers' ? (
          <FinaleNumbersScreen key="finale-numbers" state={state} />
        ) : state.finale.status === 'accusePink' || state.finale.status === 'accuseCyan' ? (
          <FinaleAccuseScreen key={`finale-${state.finale.status}`} state={state} />
        ) : state.finale.status === 'molePink' || state.finale.status === 'moleCyan' ? (
          <FinaleMoleScreen key={`finale-${state.finale.status}`} state={state} />
        ) : state.finale.status === 'bill' ? (
          <FinaleBillScreen key="finale-bill" state={state} />
        ) : state.finale.status === 'sideJobs' ? (
          <FinaleSideJobsScreen key="finale-side-jobs" state={state} />
        ) : state.finale.status === 'take' ? (
          <FinaleTakeScreen key="finale-take" state={state} />
        ) : state.finale.status === 'winner' ? (
          <FinaleWinnerScreen key="finale-winner" state={state} />
        ) : state.alibi.status === 'transition' ? (
          <AlibiTransitionScreen key="alibi-transition" state={state} />
        ) : ['setup', 'prep', 'question', 'compare', 'verdict'].includes(state.alibi.status) ? (
          <AlibiScreen key={`alibi-${state.alibi.turnIndex}`} state={state} />
        ) : state.alibi.status === 'summary' ? (
          <AlibiSummaryScreen key={`alibi-summary-${state.alibi.turnIndex}`} state={state} />
        ) : state.alibi.status === 'scoreboard' ? (
          <AlibiScoreboard key="alibi-scoreboard" state={state} />
        ) : state.dyePack.status === 'transition' ? (
          <DyePackTransitionScreen key="dye-transition" state={state} />
        ) : ['ready', 'live', 'boom'].includes(state.dyePack.status) ? (
          <DyePackScreen key={`dye-${state.dyePack.roundIndex}`} state={state} />
        ) : state.dyePack.status === 'scoreboard' ? (
          <DyePackScoreboard key="dye-scoreboard" state={state} />
        ) : state.safeCracker.status === 'transition' ? (
          <SafeCrackerTransitionScreen key="safe-transition" state={state} />
        ) : state.safeCracker.status === 'round' ? (
          <SafeCrackerRoundScreen key={`safe-round-${state.safeCracker.roundIndex}`} state={state} />
        ) : state.safeCracker.status === 'reveal' ? (
          <SafeCrackerRevealScreen key={`safe-reveal-${state.safeCracker.roundIndex}`} state={state} />
        ) : state.safeCracker.status === 'scoreboard' ? (
          <SafeCrackerScoreboard key="safe-scoreboard" state={state} />
        ) : state.theSwitch.status === 'transition' ? (
          <TheSwitchTransitionScreen key="switch-transition" state={state} />
        ) : ['setup', 'bluff', 'decision', 'result'].includes(state.theSwitch.status) ? (
          <TheSwitchRoundScreen key={`switch-${state.theSwitch.roundIndex}-${state.theSwitch.status}`} state={state} />
        ) : state.theSwitch.status === 'scoreboard' ? (
          <TheSwitchScoreboard key="switch-scoreboard" state={state} />
        ) : state.viceFm.status === 'transition' ? (
          <ViceFmTransitionScreen key="fm-transition" state={state} />
        ) : state.viceFm.status === 'round' || state.viceFm.status === 'buzzed' || state.viceFm.status === 'reveal' ? (
          <ViceFmRoundScreen key={`fm-${state.viceFm.round?.id ?? 'round'}`} state={state} />
        ) : state.viceFm.status === 'scoreboard' ? (
          <ViceFmScoreboard key="fm-scoreboard" state={state} />
        ) : state.focus.status === 'transition' ? (
          <FocusTransitionScreen key="focus-transition" state={state} />
        ) : state.focus.status === 'round' || state.focus.status === 'buzzed' || state.focus.status === 'reveal' ? (
          <FocusRoundScreen key={`focus-${state.focus.round?.id ?? 'round'}`} state={state} />
        ) : state.focus.status === 'scoreboard' ? (
          <FocusScoreboard key="focus-scoreboard" state={state} />
        ) : state.theHeist.status === 'transition' ? (
          <TheHeistTransitionScreen key="heist-transition" state={state} />
        ) : state.theHeist.status === 'setup' ? (
          <TheHeistSetupScreen key={`heist-setup-${state.theHeist.turnIndex}`} state={state} />
        ) : state.theHeist.status === 'turn' ? (
          <TheHeistTurnScreen key={`heist-turn-${state.theHeist.turnIndex}`} state={state} />
        ) : state.theHeist.status === 'summary' ? (
          <TheHeistSummaryScreen key={`heist-summary-${state.theHeist.turnIndex}`} state={state} />
        ) : state.theHeist.status === 'scoreboard' ? (
          <TheHeistScoreboard key="heist-scoreboard" state={state} />
        ) : state.barOuPasBar.status === 'transition' ? (
          <BarTransitionScreen key="bar-transition" state={state} />
        ) : state.barOuPasBar.status === 'round' || state.barOuPasBar.status === 'reveal' ? (
          <BarRoundScreen key={`bar-${state.barOuPasBar.round?.id ?? 'round'}`} state={state} />
        ) : state.barOuPasBar.status === 'scoreboard' ? (
          <BarScoreboard key="bar-scoreboard" state={state} />
        ) : state.mostWanted.status === 'transition' ? (
          <MostWantedTransitionScreen key="wanted-transition" state={state} />
        ) : state.mostWanted.status === 'round' || state.mostWanted.status === 'buzzed' || state.mostWanted.status === 'reveal' ? (
          <MostWantedScreen
            key={`wanted-${state.mostWanted.round?.id ?? 'round'}`}
            state={state}
          />
        ) : state.mostWanted.status === 'scoreboard' ? (
          <MostWantedScoreboard key="wanted-scoreboard" state={state} />
        ) : state.vicePrice.status === 'transition' ? (
          <VicePriceTransitionScreen key="price-transition" state={state} />
        ) : state.vicePrice.status === 'round' || state.vicePrice.status === 'reveal' ? (
          <VicePriceScreen
            key={`price-${state.vicePrice.round?.id ?? 'round'}`}
            state={state}
          />
        ) : state.vicePrice.status === 'scoreboard' ? (
          <VicePriceScoreboard key="price-scoreboard" state={state} />
        ) : state.streetScramble.status === 'transition' ? (
          <StreetTransitionScreen key="street-transition" state={state} />
        ) : state.streetScramble.status === 'round' || state.streetScramble.status === 'buzzed' || state.streetScramble.status === 'reveal' ? (
          <StreetScrambleScreen
            key={`street-${state.streetScramble.round?.id ?? 'round'}`}
            state={state}
          />
        ) : state.streetScramble.status === 'scoreboard' ? (
          <StreetScrambleScoreboard key="street-scoreboard" state={state} />
        ) : state.emojiGang.status === 'transition' ? (
          <CityTransitionScreen key="emoji-transition" state={state} />
        ) : state.emojiGang.status === 'clue' || state.emojiGang.status === 'reveal' ? (
          <EmojiGangScreen key="emoji-clue" state={state} />
        ) : state.emojiGang.status === 'scoreboard' ? (
          <EmojiGangScoreboard key="emoji-scoreboard" state={state} />
        ) : state.quiz.status === 'transition' ? (
          <QuizTransitionScreen key={`quiz-transition-${state.quiz.questionIndex}`} state={state} />
        ) : state.quiz.status === 'question' || state.quiz.status === 'reveal' ? (
          <QuizScreen key={`quiz-question-${state.quiz.questionIndex}`} state={state} />
        ) : state.quiz.status === 'leaderboard' ? (
          <LeaderboardScreen key="leaderboard" state={state} />
        ) : state.quiz.status === 'teams' && state.loading.active ? (
          <LoadingScreen key="loading" state={state} />
        ) : state.quiz.status === 'teams' ? (
          <TeamsScreen key="teams" state={state} />
        ) : (
          <LobbyScreen key="lobby" state={state} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {state.buzzer.status !== 'idle' && state.buzzer.context === 'free' && <BuzzerScreenOverlay state={state} />}
      </AnimatePresence>
      <SignalOverlay state={state} />
    </main>
  )
}

// A Blackout hit: a crew and a number of seconds. Large, short, gone when the round ends.
const SIGNAL_SHOWN_MS = 4_000

function SignalOverlay({ state }: { state: RoomState }) {
  const hit = state.blackout
  const live = blackoutIsLive(state)
  const key = hit ? `${hit.segment}-${hit.roundIndex}` : ''
  const [hiddenKey, setHiddenKey] = useState('')

  useEffect(() => {
    if (!live || !key) return
    const timer = window.setTimeout(() => setHiddenKey(key), SIGNAL_SHOWN_MS)
    return () => window.clearTimeout(timer)
  }, [key, live])

  const visible = Boolean(hit) && live && hiddenKey !== key
  // The layer places the banner; the banner only animates. The animation sets the banner's
  // transform, so the banner cannot also be centred with one.
  return (
    <div className="signal-layer">
      <AnimatePresence>
        {visible && hit && (
          <motion.div
            animate={{ opacity: 1, scale: 1 }}
            className={`signal-overlay signal-${hit.team}`}
            exit={{ opacity: 0 }}
            initial={{ opacity: 0, scale: 1.08 }}
            key={key}
            role="alert"
            transition={{ duration: 0.18 }}
          >
            <strong>SIGNAL COMPROMISED</strong>
            <span>{crewWord(state, true)} {state.settings.teams[hit.team].name} · −{String(hit.seconds).replace('.', ',')} s</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function BuzzerScreenOverlay({ state }: { state: RoomState }) {
  const buzzer = state.buzzer
  const buzzedPlayer = state.players.find((player) => player.id === buzzer.buzzedPlayerId)
  const winner = state.players.find((player) => player.id === buzzer.winnerPlayerId)
  const activePlayer = winner ?? buzzedPlayer

  return (
    <motion.section className={`buzzer-screen-overlay buzzer-${buzzer.status}`} initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .94 }}>
      <div className="buzzer-screen-pulse" aria-hidden="true" />
      {buzzer.status === 'open' ? (
        <>
          <BellRing aria-hidden="true" />
          <p className="eyebrow">BUZZERS ACTIVÉS</p>
          <h1>À vos téléphones.</h1>
          <p>Le premier joueur garde la main.</p>
        </>
      ) : (
        <>
          {winner ? <Trophy aria-hidden="true" /> : <BellRing aria-hidden="true" />}
          <p className="eyebrow">{winner ? 'BONNE RÉPONSE' : 'PREMIER BUZZ'}</p>
          {activePlayer && <PlayerAvatar avatar={activePlayer.avatar} size="large" />}
          <h1>{activePlayer?.nickname}</h1>
          {winner ? <strong>{formatMoneyDelta(buzzer.pointsAwarded)}</strong> : <p>Donne ta réponse.</p>}
        </>
      )}
    </motion.section>
  )
}

function ScreenHeader({ connected, title }: { connected: boolean; title: string }) {
  return (
    <header className="screen-header">
      <div className="event-mark">
        <span className="event-kicker">GAME NIGHT</span>
        <strong>{title}</strong>
        <small>PRIVATE EVENT</small>
      </div>
      <span className={`live-pill ${connected ? 'is-live' : ''}`}>
        <i /> {connected ? 'LIVE' : 'CONNEXION'}
      </span>
    </header>
  )
}

function LobbyScreen({ state }: { state: RoomState }) {
  return (
    <motion.div
      className={`screen-content lobby-content ${state.players.length ? 'has-players' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -20 }}
    >
      <section className="lobby-stage">
        <motion.div
          className="lobby-copy"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
        >
          <p className="eyebrow">VICE COUNTY PRESENTS</p>
          <h1 className="lobby-title">
            <span>GAME NIGHT</span>
            <strong>VICE CITY BABY</strong>
          </h1>
          <div className="lobby-meta">
            <span>{formatEventDate(state.settings.event.date)}</span>
            <span>8 JOUEURS · 2 {crewWord(state, true)}S</span>
          </div>
        </motion.div>

        <motion.div
          className="join-card"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.45 }}
        >
          <div className="join-card-head"><span>REJOINS LA PARTIE</span><b>{state.players.length}/8</b></div>
          <div className="qr-frame">
            {state.guestUrl ? (
              <QRCodeSVG value={state.guestUrl} size={196} level="M" />
            ) : (
              <div className="qr-placeholder" />
            )}
          </div>
          <div className="room-code-block">
            <span>CODE</span>
            <strong>{state.roomCode || '------'}</strong>
          </div>
          <p>{state.roomOpen ? 'Scanne pour créer ton Vice ID' : 'Salle fermée'}</p>
        </motion.div>
      </section>

      <PlayerDock crewWordText={crewWord(state, true)} date={state.settings.event.date} players={state.players} teamNames={{ pink: state.settings.teams.pink.name, cyan: state.settings.teams.cyan.name }} />
    </motion.div>
  )
}

function QuizTransitionScreen({ state }: { state: RoomState }) {
  const quiz = state.quiz
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    quiz.status === 'transition',
    state.serverNow,
  )
  const progress = quiz.durationMs ? remainingMs / quiz.durationMs : 0

  return (
    <motion.section
      className="screen-content quiz-transition-screen"
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: .97 }}
      transition={{ duration: .32 }}
    >
      <motion.p
        className="eyebrow"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: .12 }}
      >
        {headerName(state, 'quiz')}
      </motion.p>
      {quiz.questionIndex === 0 && <BeatLine game="quiz" state={state} />}
      <motion.div
        className="quiz-transition-number"
        initial={{ opacity: 0, y: 28, scale: .9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 20 }}
      >
        <span>QUESTION</span>
        <strong>{String(quiz.questionIndex + 1).padStart(2, '0')}</strong>
      </motion.div>
      <div className="quiz-transition-track" aria-hidden="true">
        <i style={{ transform: `scaleX(${1 - progress})` }} />
      </div>
      <p>Préparez vos téléphones.</p>
    </motion.section>
  )
}

function QuizScreen({ state }: { state: RoomState }) {
  const quiz = state.quiz
  const isQuestion = quiz.status === 'question'
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    isQuestion,
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const progress = quiz.durationMs ? remainingMs / quiz.durationMs : 0
  const timerTone = isQuestion && seconds <= 5
    ? 'is-urgent'
    : isQuestion && seconds <= 10
      ? 'is-warning'
      : ''
  const rankedPlayers = quiz.ranking
    .map((playerId) => state.players.find((player) => player.id === playerId))
    .filter((player): player is Player => Boolean(player))

  if (!quiz.question) return null

  return (
    <motion.section
      className="screen-content quiz-screen"
      initial={{ opacity: 0, x: 110, filter: 'blur(10px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: -90, filter: 'blur(8px)' }}
      transition={{ duration: .42, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'quiz')}</p>
          <strong>QUESTION {quiz.questionIndex + 1}/{quiz.totalQuestions}</strong>
        </div>
        <div
          aria-label={quiz.status === 'reveal' ? 'Réponse révélée' : `${seconds} secondes restantes`}
          className={`tv-timer ${quiz.status === 'reveal' ? 'timer-reveal' : ''} ${timerTone}`}
          style={{ '--timer-progress': progress } as CSSProperties}
          role="timer"
        >
          <strong>{quiz.status === 'reveal' ? '✓' : seconds}</strong>
          <span>{quiz.status === 'reveal' ? 'RÉPONSE' : 'SECONDES'}</span>
        </div>
      </div>

      <div className={`quiz-time-rail ${timerTone}`} aria-hidden="true">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>

      <h1 className="quiz-question">{quiz.question.prompt}</h1>

      <div className="tv-options">
        {quiz.question.options.map((option, index) => {
          const isCorrect = quiz.status === 'reveal' && quiz.correctIndex === index
          const isWrong = quiz.status === 'reveal' && quiz.correctIndex !== index
          return (
            <motion.article
              animate={isCorrect
                ? { opacity: 1, y: 0, scale: [1, 1.035, 1] }
                : { opacity: 1, y: 0, scale: 1 }}
              className={`tv-option option-${index} ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-wrong' : ''}`}
              initial={{ opacity: 0, y: 24 }}
              key={option}
              layout
              transition={{ delay: index * .055, duration: .36 }}
            >
              <span className="option-letter">{optionLetters[index]}</span>
              <strong>{option}</strong>
              {quiz.status === 'reveal' && (
                <span className="option-votes">{quiz.optionCounts[index]} vote{quiz.optionCounts[index] === 1 ? '' : 's'}</span>
              )}
            </motion.article>
          )
        })}
      </div>

      <div className="answer-meter">
        <span>RÉPONSES</span>
        <div><i style={{ width: `${state.players.length ? (quiz.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{quiz.answerCount}/{state.players.length}</strong>
      </div>

      {quiz.status === 'reveal' && (
        <div className="reveal-ranking" aria-label="Classement après cette question">
          {rankedPlayers.map((player, index) => (
            <div key={player.id}>
              <span>{index + 1}</span>
              <PlayerAvatar avatar={player.avatar} size="small" />
              <strong>{player.nickname}</strong>
              <em>{player.quizScore}</em>
            </div>
          ))}
        </div>
      )}
    </motion.section>
  )
}

function TheSwitchTransitionScreen({ state }: { state: RoomState }) {
  const game = state.theSwitch
  const remainingMs = useCountdown(game.startedAt, game.durationMs, true, state.serverNow)
  return (
    <motion.section className="screen-content switch-transition-screen" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="switch-case-mark"><BriefcaseBusiness aria-hidden="true" /></div>
      <p className="eyebrow">DERNIER COUP</p>
      <BeatLine game="switch" state={state} />
      <h1>{state.settings.gameNames.switch}</h1>
      <p>UN SAC CONTIENT {formatMoney(game.bagPoints)}. L’AUTRE EST VIDE.</p>
      <strong className="transition-countdown">{Math.ceil(remainingMs / 1000)}</strong>
    </motion.section>
  )
}

// While a crowd bet is open: how many have bet, nothing about who chose what.
function CrowdBetCount({ kind, state }: { kind: 'switch' | 'alibi'; state: RoomState }) {
  const bet = state.crowdBet
  if (bet.kind !== kind || bet.phase !== 'open' || bet.of === 0) return null
  return (
    <p className="crowd-bet-line">
      {bet.placed}/{bet.of} ont parié{bet.stake > 0 ? ` · mise ${formatMoney(bet.stake)}` : ''}
    </p>
  )
}

// At the result: who bet on each choice, and what the bets moved for each crew. Never a total.
function CrowdBetResult({ columns, kind, state }: {
  columns: Array<{ choice: CrowdBetChoice; label: string }>
  kind: 'switch' | 'alibi'
  state: RoomState
}) {
  const bet = state.crowdBet
  const result = bet.kind === kind && bet.phase === 'result' ? bet.result : null
  if (!result) return null
  const moved = (['pink', 'cyan'] as const).filter((team) => result.delta[team] !== 0)
  return (
    <div className="crowd-bet-result">
      <div className="crowd-bet-columns">
        {columns.map((column) => {
          const bettors = result.picks
            .filter((pick) => pick.choice === column.choice)
            .map((pick) => state.players.find((player) => player.id === pick.playerId))
            .filter((player): player is Player => Boolean(player))
          return (
            <div className={`crowd-bet-column ${result.truth === column.choice ? 'is-right' : 'is-wrong'}`} key={column.choice}>
              <strong>{column.label}</strong>
              <ul>
                {bettors.map((player) => (
                  <li className={`team-${player.team ?? 'none'}`} key={player.id}>
                    <PlayerAvatar avatar={player.avatar} size="small" />
                    <span>{player.nickname}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      {moved.length > 0 && (
        <p className="crowd-bet-money">
          Paris du public · {moved.map((team) => `${state.settings.teams[team].name} ${formatMoneyDelta(result.delta[team])}`).join(' · ')}
        </p>
      )}
    </div>
  )
}

function TheSwitchRoundScreen({ state }: { state: RoomState }) {
  const game = state.theSwitch
  const insider = state.players.find((player) => player.id === game.insiderId)
  const decider = state.players.find((player) => player.id === game.deciderId)
  const moneyHolder = state.players.find((player) => player.id === game.moneyHolderId)
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'bluff', state.serverNow)
  const insiderHasMoney = game.status === 'result' && game.moneyHolderId === game.insiderId
  const bagMoney = formatMoney(game.bagPoints)
  const deciderHasMoney = game.status === 'result' && game.moneyHolderId === game.deciderId

  const headline = game.status === 'setup'
    ? 'L’initié consulte son sac'
    : game.status === 'bluff'
      ? `${insider?.nickname ?? 'L’initié'} doit convaincre son adversaire`
      : game.status === 'decision'
        ? `${decider?.nickname ?? 'Le décideur'} tranche maintenant`
        : `${moneyHolder?.nickname ?? 'Un joueur'} repart avec ${bagMoney}`

  return (
    <motion.section className={`screen-content switch-round-screen switch-${game.status}`} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }}>
      <div className="quiz-topline">
        <div><p className="eyebrow">{headerName(state, 'switch')}</p><strong>DUEL {game.roundIndex + 1}/{game.totalRounds}</strong></div>
        {game.status === 'bluff' && (
          <div className="tv-timer" style={{ '--timer-progress': game.durationMs ? remainingMs / game.durationMs : 0 } as CSSProperties}>
            {Math.ceil(remainingMs / 1000)}
          </div>
        )}
        {game.status === 'decision' && <div className="tv-timer timer-reveal"><ArrowLeftRight aria-hidden="true" /></div>}
        {game.status === 'result' && <div className="tv-timer timer-reveal"><Check aria-hidden="true" /></div>}
      </div>

      <div className="switch-duel-copy">
        <p>{game.status === 'result' ? (game.choice === 'keep' ? 'LES SACS SONT GARDÉS' : 'LES SACS SONT ÉCHANGÉS') : game.status === 'decision' ? 'GARDER OU ÉCHANGER ?' : 'UN SAC. UN BLUFF. UNE DÉCISION.'}</p>
        <h1>{headline}</h1>
      </div>

      <div className="switch-player-stage">
        <article className={`switch-player-card team-${insider?.team ?? 'none'}`}>
          {insider && <PlayerAvatar avatar={insider.avatar} size="large" />}
          <span>INITIÉ</span><strong>{insider?.nickname ?? 'Joueur'}</strong>
          <div className={`switch-bag ${game.status === 'result' ? (insiderHasMoney ? 'has-money' : 'is-empty') : ''}`}><BriefcaseBusiness aria-hidden="true" /><b>{game.status === 'result' ? (insiderHasMoney ? bagMoney : 'VIDE') : '?'}</b></div>
        </article>
        <ArrowLeftRight className={`switch-arrow ${game.choice === 'switch' ? 'did-switch' : ''}`} aria-hidden="true" />
        <article className={`switch-player-card team-${decider?.team ?? 'none'}`}>
          {decider && <PlayerAvatar avatar={decider.avatar} size="large" />}
          <span>DÉCIDEUR</span><strong>{decider?.nickname ?? 'Joueur'}</strong>
          <div className={`switch-bag ${game.status === 'result' ? (deciderHasMoney ? 'has-money' : 'is-empty') : ''}`}><BriefcaseBusiness aria-hidden="true" /><b>{game.status === 'result' ? (deciderHasMoney ? bagMoney : 'VIDE') : '?'}</b></div>
        </article>
      </div>

      {game.status === 'setup' && <p className="switch-instruction">Regardez les téléphones. Le bluff commence sur ordre de l’hôte.</p>}
      {game.status === 'bluff' && <p className="switch-instruction">{decider?.nickname}, écoute bien. Tu décideras à la fin du chrono.</p>}
      {game.status === 'decision' && <p className="switch-instruction">{decider?.nickname}, choisis GARDER ou ÉCHANGER sur ton téléphone.</p>}
      {game.status === 'result' && <p className="switch-result-points">{formatMoneyDelta(game.pointsAwarded)} · {crewWord(state, true)} {game.winnerTeam ? state.settings.teams[game.winnerTeam].name.toUpperCase() : ''}</p>}
      {game.status === 'bluff' && <CrowdBetCount kind="switch" state={state} />}
      {game.status === 'result' && (
        <CrowdBetResult
          columns={[
            { choice: 'insider', label: `Pour ${insider?.nickname ?? 'l’initié'}` },
            { choice: 'decider', label: `Pour ${decider?.nickname ?? 'le décideur'}` },
          ]}
          kind="switch"
          state={state}
        />
      )}
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function TheSwitchScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.switch.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.theSwitch.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function formatClock(ms: number | null): string {
  if (ms === null) return '—'
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function SafeCrackerTransitionScreen({ state }: { state: RoomState }) {
  const game = state.safeCracker
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'transition', state.serverNow)
  return (
    <motion.section
      className="screen-content city-transition-screen safe-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="heist-vault-door" aria-hidden="true">
        <Vault />
        <i /><i /><i /><i />
      </div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="safe" state={state} />
      <h1>{state.settings.gameNames.safe}</h1>
      {/* A safe has two to six clues: the count is not stated. */}
      <div className="transition-topic">UN CODE. DES INDICES CACHÉS.</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Chaque joueur cache un indice. Ouvrez le coffre avant l’autre crew.</p>
    </motion.section>
  )
}

function SafeCrewPanel({ state, team }: { state: RoomState; team: 'pink' | 'cyan' }) {
  const crew = state.safeCracker.crews[team]
  return (
    <article className={`safe-crew-panel team-${team} ${crew.open ? 'is-open' : ''}`}>
      <span className="safe-crew-name">{crewWord(state, true)} {state.settings.teams[team].name}</span>
      <div className="safe-crew-lock" aria-hidden="true">{crew.open ? <LockKeyholeOpen /> : <LockKeyhole />}</div>
      <strong>{!crew.hasPlayers ? 'ABSENTS' : crew.open ? 'OUVERT' : 'VERROUILLÉ'}</strong>
      {crew.open && <span className="safe-crew-time">{formatClock(crew.openedAfterMs)}</span>}
      {crew.hasPlayers && !crew.open && (
        <span className="safe-crew-misses">{crew.wrongAttempts === 0 ? 'Aucun essai raté' : `${crew.wrongAttempts} essai${crew.wrongAttempts > 1 ? 's' : ''} raté${crew.wrongAttempts > 1 ? 's' : ''}`}</span>
      )}
    </article>
  )
}

function SafeCrackerRoundScreen({ state }: { state: RoomState }) {
  const game = state.safeCracker
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'round', state.serverNow)
  const progress = game.durationMs ? remainingMs / game.durationMs : 0
  return (
    <motion.section
      className="screen-content safe-round-screen"
      initial={{ opacity: 0, x: 60 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -60 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'safe')}</p>
          <strong>COFFRE {game.roundIndex + 1}/{game.totalRounds}</strong>
        </div>
        <div className="tv-timer" style={{ '--timer-progress': progress } as CSSProperties}>
          {Math.ceil(remainingMs / 1000)}
        </div>
      </div>
      <div className="safe-crews">
        <SafeCrewPanel state={state} team="pink" />
        <SafeCrewPanel state={state} team="cyan" />
      </div>
      <p className="safe-instruction">Chaque téléphone cache un indice. Parlez-vous.</p>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function SafeCrackerRevealScreen({ state }: { state: RoomState }) {
  const game = state.safeCracker
  const reveal = game.reveal
  if (!reveal) return null
  return (
    <motion.section
      className="screen-content safe-reveal-screen"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'safe')}</p>
          <strong>COFFRE {game.roundIndex + 1}/{game.totalRounds}</strong>
        </div>
        <div className="tv-timer timer-reveal"><Check aria-hidden="true" /></div>
      </div>
      <div className="safe-crews">
        {(['pink', 'cyan'] as const).map((team) => {
          const crew = game.crews[team]
          const crewReveal = reveal[team]
          return (
            <article className={`safe-crew-panel safe-reveal-panel team-${team} ${crew.open ? 'is-open' : 'is-failed'}`} key={team}>
              <span className="safe-crew-name">{crewWord(state, true)} {state.settings.teams[team].name}</span>
              <div className={`safe-code ${game.kind === 'word' ? 'safe-code-word' : ''}`} aria-label={`${game.kind === 'word' ? 'Mot' : 'Code'} ${crewReveal.code}`}>
                {crewReveal.code.split('').map((digit, index) => <b key={index}>{digit}</b>)}
              </div>
              <strong className="safe-result">{!crew.hasPlayers ? 'ABSENTS' : crew.open ? formatMoneyDelta(crew.points) : 'ÉCHEC'}</strong>
              <ul className="safe-clue-list">
                {crewReveal.clues.map((clue) => (
                  <li key={clue.text}>
                    <span>{clue.text}</span>
                    <em>{clue.holders.join(' · ')}</em>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function SafeCrackerScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.safe.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.safeCracker.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function DyePackTransitionScreen({ state }: { state: RoomState }) {
  const game = state.dyePack
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'transition', state.serverNow)
  return (
    <motion.section
      className="screen-content city-transition-screen dye-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="dye-bag-mark" aria-hidden="true"><Bomb /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="dye" state={state} />
      <h1>{state.settings.gameNames.dye}</h1>
      <div className="transition-topic">NE GARDE PAS LE SAC</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Une réponse à voix haute, et le sac passe à l’autre crew.</p>
    </motion.section>
  )
}

function DyePackScreen({ state }: { state: RoomState }) {
  const game = state.dyePack
  const holder = state.players.find((player) => player.id === game.holderId)
  const team = game.status === 'boom' ? game.boomTeam : game.holderTeam
  const teamLabel = team ? state.settings.teams[team].name : ''
  return (
    <motion.section
      className={`screen-content dye-screen dye-${game.status} dye-team-${team ?? 'none'}`}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -18 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'dye')}</p>
          <strong>SAC {game.roundIndex + 1}/{game.totalRounds}</strong>
        </div>
      </div>
      <h1 className="dye-theme">{game.theme}</h1>
      <div className="dye-stage">
        <div className={`dye-bag ${game.status === 'live' ? 'is-live' : ''} ${game.status === 'boom' ? 'is-boom' : ''}`} aria-hidden="true">
          {game.status === 'boom' ? <Droplets /> : <Bomb />}
        </div>
        {game.status === 'boom' ? (
          <div className="dye-holder">
            <strong className="dye-boom-word">BOOM</strong>
            <span>{crewWord(state, true)} {teamLabel} PERD {formatMoney(game.penalty)}</span>
          </div>
        ) : (
          <div className="dye-holder">
            <span>{game.status === 'ready' ? 'LE SAC DÉMARRE CHEZ' : 'LE SAC EST CHEZ'}</span>
            <div className="dye-holder-name">
              {holder && <PlayerAvatar avatar={holder.avatar} size="large" />}
              <strong>{holder?.nickname ?? ''}</strong>
            </div>
            <em>{crewWord(state, true)} {teamLabel}</em>
          </div>
        )}
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function DyePackScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section className="screen-content teams-screen" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.dye.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.dyePack.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function AlibiTransitionScreen({ state }: { state: RoomState }) {
  const game = state.alibi
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'transition', state.serverNow)
  return (
    <motion.section
      className="screen-content city-transition-screen alibi-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="dye-bag-mark" aria-hidden="true"><Fingerprint /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="alibi" state={state} />
      <h1>{state.settings.gameNames.alibi}</h1>
      <div className="transition-topic">UNE SEULE VERSION</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Deux suspects. Des réponses séparées. Elles doivent coller.</p>
    </motion.section>
  )
}

function AlibiSuspectCard({ state, playerId, answered, answer, showAnswer }: {
  state: RoomState
  playerId: string
  answered: boolean
  answer: string | null
  showAnswer: boolean
}) {
  const player = state.players.find((candidate) => candidate.id === playerId)
  return (
    <article className={`alibi-suspect team-${player?.team ?? 'none'} ${answered ? 'is-answered' : ''}`}>
      {player && <PlayerAvatar avatar={player.avatar} size="large" />}
      <strong>{player?.nickname ?? ''}</strong>
      {showAnswer
        ? <p className={`alibi-answer ${answer ? '' : 'is-empty'}`}>{answer ?? '—'}</p>
        : state.alibi.status === 'question' && <span className="alibi-answered-mark">{answered ? <Check aria-hidden="true" /> : '…'}</span>}
    </article>
  )
}

function AlibiScreen({ state }: { state: RoomState }) {
  const game = state.alibi
  const timed = game.status === 'prep' || game.status === 'question'
  const remainingMs = useCountdown(game.startedAt, game.durationMs, timed, state.serverNow)
  const progress = game.durationMs ? remainingMs / game.durationMs : 0
  const reveal = game.status === 'compare' || game.status === 'verdict'
  const teamLabel = game.team ? state.settings.teams[game.team].name : ''
  const answerFor = (id: string) => game.answers?.find((answer) => answer.playerId === id)?.text ?? null
  return (
    <motion.section
      className={`screen-content alibi-screen alibi-${game.status} alibi-team-${game.team ?? 'none'}`}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -18 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'alibi')} · {crewWord(state, true)} {teamLabel}</p>
          <strong>TOUR {game.turnIndex + 1}/{game.totalTurns}{game.question ? ` · QUESTION ${game.questionIndex + 1}/${game.totalQuestions}` : ''}</strong>
        </div>
        {timed && (
          <div className="tv-timer" style={{ '--timer-progress': progress } as CSSProperties}>{Math.ceil(remainingMs / 1000)}</div>
        )}
        {reveal && <div className="tv-timer timer-reveal"><Check aria-hidden="true" /></div>}
      </div>

      {game.question ? (
        <h1 className="alibi-headline">{game.question}</h1>
      ) : (
        <h1 className="alibi-headline">{game.scenario}</h1>
      )}

      <div className="alibi-suspects">
        {game.suspectIds.map((id, index) => (
          <div className="alibi-suspect-slot" key={id}>
            <AlibiSuspectCard
              answer={answerFor(id)}
              answered={game.answeredIds.includes(id)}
              playerId={id}
              showAnswer={reveal}
              state={state}
            />
            {index === 0 && <span className="alibi-versus" aria-hidden="true">≠</span>}
          </div>
        ))}
      </div>

      {game.status === 'setup' && <p className="alibi-hint">Les suspects sont convoqués.</p>}
      {game.status === 'prep' && <p className="alibi-hint">Mettez-vous d’accord.</p>}
      {game.status === 'prep' && <CrowdBetCount kind="alibi" state={state} />}
      {game.status === 'question' && <p className="alibi-hint">{game.answeredIds.length}/{game.suspectIds.length} ont répondu</p>}
      {game.status === 'compare' && <p className="alibi-hint">Les versions collent-elles ?</p>}
      {game.status === 'verdict' && (
        <p className={`alibi-stamp ${game.matched ? 'is-match' : 'is-miss'}`}>
          {game.matched ? `ÇA COLLE ${formatMoneyDelta(game.matchPoints)}` : 'GRILLÉS'}
        </p>
      )}
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function AlibiSummaryScreen({ state }: { state: RoomState }) {
  const game = state.alibi
  const matches = game.turnResults.filter((result) => result.matched).length
  const teamLabel = game.team ? state.settings.teams[game.team].name : ''
  return (
    <motion.section className={`screen-content alibi-summary-screen alibi-team-${game.team ?? 'none'}`} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <p className="eyebrow">TOUR {game.turnIndex + 1} TERMINÉ</p>
      <h1>{crewWord(state, true)} {teamLabel}</h1>
      <ul className="alibi-results">
        {game.turnResults.map((result) => (
          <li className={result.matched ? 'is-match' : 'is-miss'} key={result.question}>
            {result.matched ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
            <span>{result.question}</span>
          </li>
        ))}
      </ul>
      <div className="heist-summary-score">
        <span>{matches} VERSION{matches > 1 ? 'S' : ''} QUI COLLENT</span>
        <strong>{formatMoneyDelta(game.turnPoints)}</strong>
      </div>
      <CrowdBetResult
        columns={[
          { choice: 'holds', label: 'L’alibi tient' },
          { choice: 'falls', label: 'L’alibi tombe' },
        ]}
        kind="alibi"
        state={state}
      />
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function AlibiScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section className="screen-content teams-screen" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.alibi.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.alibi.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function BuyInBettingScreen({ state }: { state: RoomState }) {
  const game = state.buyIn
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'betting', state.serverNow)
  const progress = game.durationMs ? remainingMs / game.durationMs : 0
  return (
    <motion.section className="screen-content buyin-screen" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }}>
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'buyin')}</p>
          <strong>MISEZ SUR {game.target.toUpperCase()}</strong>
        </div>
        <div className="tv-timer" style={{ '--timer-progress': progress } as CSSProperties}>{Math.ceil(remainingMs / 1000)}</div>
      </div>
      <div className="safe-crews">
        {(['pink', 'cyan'] as const).map((team) => {
          const banker = state.players.find((player) => player.id === game.bankerIds[team])
          return (
            <article className={`safe-crew-panel buyin-crew team-${team} ${game.sealed[team] ? 'is-open' : ''}`} key={team}>
              <span className="safe-crew-name">{crewWord(state, true)} {state.settings.teams[team].name}</span>
              {banker ? <PlayerAvatar avatar={banker.avatar} size="large" /> : <div className="safe-crew-lock"><Coins aria-hidden="true" /></div>}
              <strong>{banker?.nickname ?? 'Pas de banquier'}</strong>
              <span className="safe-crew-misses">{game.sealed[team] ? 'MISE SCELLÉE' : 'Réfléchit…'}</span>
            </article>
          )
        })}
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function BuyInSealedScreen({ state }: { state: RoomState }) {
  const game = state.buyIn
  return (
    <motion.section className="screen-content buyin-sealed-screen" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="dye-bag-mark" aria-hidden="true"><LockKeyhole /></div>
      <p className="eyebrow">{headerName(state, 'buyin')}</p>
      <h1>LES MISES SONT SCELLÉES</h1>
      <p className="alibi-hint">Sur {game.target}, le crew qui marque le plus gagne sa mise. L’autre perd la sienne.</p>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function BuyInPayoutScreen({ state }: { state: RoomState }) {
  const game = state.buyIn
  const payout = game.payout
  if (!payout) return null
  return (
    <motion.section className="screen-content buyin-screen buyin-payout-screen" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'buyin')}</p>
          <strong>RÉSULTAT DES MISES · {game.target.toUpperCase()}</strong>
        </div>
      </div>
      <div className="safe-crews">
        {(['pink', 'cyan'] as const).map((team) => {
          const crew = payout[team]
          return (
            <article className={`safe-crew-panel buyin-crew team-${team} ${payout.winner === team ? 'is-open' : ''}`} key={team}>
              <span className="safe-crew-name">{crewWord(state, true)} {state.settings.teams[team].name}</span>
              <dl className="buyin-figures">
                <div><dt>GAGNÉ SUR {game.target.toUpperCase()}</dt><dd>{formatMoneyDelta(crew.gain)}</dd></div>
                <div><dt>MISE</dt><dd>{formatMoney(crew.bet)}</dd></div>
              </dl>
              <strong className={`buyin-delta ${crew.delta > 0 ? 'is-gain' : crew.delta < 0 ? 'is-loss' : ''}`}>{formatMoneyDelta(crew.delta)}</strong>
              <span className="safe-crew-misses">{crew.bet === 0 ? 'PAS DE MISE' : payout.winner === 'tie' ? 'ÉGALITÉ · MISES RENDUES' : payout.winner === team ? 'MISE EMPOCHÉE' : 'MISE PERDUE'}</span>
            </article>
          )
        })}
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function ViceFmTransitionScreen({ state }: { state: RoomState }) {
  const fm = state.viceFm
  const remainingMs = useCountdown(
    fm.startedAt,
    fm.durationMs,
    fm.status === 'transition',
    state.serverNow,
  )
  return (
    <motion.section
      className="screen-content city-transition-screen fm-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="fm-radio-halo" aria-hidden="true"><Radio /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="fm" state={state} />
      <h1>{state.settings.gameNames.fm}</h1>
      <div className="transition-topic">173.8 - CocoDIO FM</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>{fm.totalRounds} piste{fm.totalRounds === 1 ? '' : 's'}. Réponds vite pour gagner plus.</p>
    </motion.section>
  )
}

// The TV's elapsed song time, ticking while it plays.
function useFmElapsedMs(playback: RoomState['viceFm']['playback'], serverNow: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!playback.playing) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [playback.playing])
  const clockOffsetMs = serverNow - Date.now()
  return playbackPositionMs(playback, now + clockOffsetMs)
}

// Song length, read from the file's metadata only (this never plays).
function useFmTrackMs(src: string | null | undefined) {
  const [track, setTrack] = useState<{ src: string; ms: number } | null>(null)
  useEffect(() => {
    if (!src) return
    const probe = new Audio()
    probe.preload = 'metadata'
    const onMeta = () => { if (Number.isFinite(probe.duration)) setTrack({ src, ms: probe.duration * 1000 }) }
    probe.addEventListener('loadedmetadata', onMeta)
    probe.src = src
    return () => { probe.removeEventListener('loadedmetadata', onMeta); probe.src = '' }
  }, [src])
  return track && track.src === src ? track.ms : 0
}

function ViceFmRoundScreen({ state }: { state: RoomState }) {
  const fm = state.viceFm
  const isReveal = fm.status === 'reveal'
  const isBuzzed = fm.status === 'buzzed'
  const correctResults = fm.results
    .filter((result) => result.points > 0)
    .sort((left, right) => right.points - left.points)
  const foundResults = fm.correctPlayerId
    ? [{ playerId: fm.correctPlayerId, points: fm.pointsAwarded }]
    : correctResults
  const viceGain = getTeamGain(state.players, foundResults, 'pink')
  const cityGain = getTeamGain(state.players, foundResults, 'cyan')
  const activeAudioUrl = isReveal ? fm.revealAudioUrl : fm.round?.audioUrl
  const rawElapsedMs = useFmElapsedMs(fm.playback, state.serverNow)
  const trackMs = useFmTrackMs(activeAudioUrl)
  const elapsedMs = trackMs ? Math.min(rawElapsedMs, trackMs) : rawElapsedMs
  const playing = fm.playback.playing && !isBuzzed
  const buzzer = state.players.find((player) => player.id === fm.buzzedPlayerId) ?? null
  const trackNumber = fm.roundIndex + 1
  if (!fm.round) return null

  return (
    <motion.section
      className="screen-content fm-tv-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <header className="fm-tv-top">
        <span className="fm-tv-station"><Radio aria-hidden="true" />173.8 - CocoDIO FM</span>
        {fm.round.multiplier === 2 && <span className="fm-tv-double">GAINS ×2</span>}
      </header>

      {activeAudioUrl && !isTvPreview && (
        <FmTvAudio
          key={activeAudioUrl}
          playback={fm.playback}
          serverNow={state.serverNow}
          src={activeAudioUrl}
        />
      )}

      <div className="fm-tv-card">
        <div className="fm-tv-panel">
          <div className="fm-tv-cover">
            <AnimatePresence initial={false}>
              {isReveal && fm.cover ? (
                <motion.img
                  key="cover"
                  src={fm.cover}
                  alt=""
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6 }}
                />
              ) : (
                <motion.span key="unknown" className="fm-tv-unknown" aria-hidden="true" exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>?</motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="fm-tv-info">
            <p className="fm-tv-live">En direct</p>
            <h1 className="fm-tv-title">{isReveal ? fm.revealedTitle : `Titre ${trackNumber}`}</h1>
            <p className="fm-tv-artist">{isReveal ? fm.revealedArtist : `Artiste ${trackNumber}`}</p>
          </div>
        </div>

        <div className="fm-tv-controls">
          <div className="fm-tv-line">
            <span className="fm-tv-fill" style={{ width: `${trackMs ? Math.min(100, (elapsedMs / trackMs) * 100) : 0}%` }} />
          </div>
          <div className="fm-tv-times">
            <span>{formatTime(elapsedMs)}</span>
            <span>{trackMs ? formatTime(trackMs) : '--:--'}</span>
          </div>
          <span className={`fm-tv-state ${playing ? 'is-playing' : 'is-paused'}`} aria-label={playing ? 'Lecture' : 'Pause'}>
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </span>
        </div>
      </div>

      {isReveal ? (
        <div className="fm-tv-bottom fm-tv-result">
          <div className="fm-tv-gain"><span>{state.settings.teams.pink.name}</span><strong>{formatMoneyDelta(viceGain)}</strong></div>
          <div className="fm-tv-found">
            <span>{foundResults.length ? 'TROUVÉ PAR' : 'PERSONNE N’A TROUVÉ'}</span>
            {foundResults.length > 0 && <CorrectPlayers players={state.players} results={foundResults} />}
          </div>
          <div className="fm-tv-gain"><span>{state.settings.teams.cyan.name}</span><strong>{formatMoneyDelta(cityGain)}</strong></div>
        </div>
      ) : isBuzzed && buzzer ? (
        <div className="fm-tv-bottom fm-tv-buzz">
          <PlayerAvatar avatar={buzzer.avatar} size="small" />
          <span className="fm-tv-buzz-label">BUZZ</span>
          <strong className="fm-tv-buzz-name">{buzzer.nickname}</strong>
        </div>
      ) : null}
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function ViceFmScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen fm-scoreboard-screen"
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.fm.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.viceFm.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function FinaleReadyScreen({ state }: { state: RoomState }) {
  return (
    <motion.section
      className="screen-content fm-winner-screen finale-ready-screen"
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">{state.settings.event.title}</p>
      <h1>VERDICT FINAL</h1>
      <div className="finale-crews">
        <strong className="team-pink">{crewWord(state, true)} {state.settings.teams.pink.name}</strong>
        <i>VS</i>
        <strong className="team-cyan">{crewWord(state, true)} {state.settings.teams.cyan.name}</strong>
      </div>
      <p>Qui gagne la ville ?</p>
    </motion.section>
  )
}

// 0,42 s: the value of a tile, written the French way.
function formatSeconds(ms: number, digits: number): string {
  return `${(ms / 1000).toFixed(digits).replace('.', ',')} s`
}

function formatTileValue(tile: NightTile): string {
  switch (tile.kind) {
    case 'time': return formatSeconds(tile.value, 2)
    case 'crewTime': return formatSeconds(tile.value, 1)
    case 'money': return formatMoney(tile.value)
    case 'points': return `${tile.value} pts`
    case 'duel': return `duel ${tile.value}`
    default: return String(tile.value)
  }
}

function FinaleNumbersScreen({ state }: { state: RoomState }) {
  const tiles = state.finale.numbers
  return (
    <motion.section
      className="screen-content finale-numbers-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">{state.settings.event.title}</p>
      <h1>La soirée en chiffres</h1>
      <div className="night-tiles">
        {tiles.map((tile) => (
          <motion.article
            className={`night-tile night-tile-${tile.kind}`}
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            key={tile.id}
            transition={{ type: 'spring', stiffness: 240, damping: 22 }}
          >
            <span>{tile.label}</span>
            <strong>{tile.who}</strong>
            <b>{formatTileValue(tile)}</b>
            {tile.detail && <small>{tile.detail}</small>}
          </motion.article>
        ))}
      </div>
    </motion.section>
  )
}

// Both totals climb from zero at the same speed, so the smaller one stops first.
function FinaleTakeScreen({ state }: { state: RoomState }) {
  const totals = { pink: crewTotal(state, 'pink') ?? 0, cyan: crewTotal(state, 'cyan') ?? 0 }
  const startedAt = state.finale.takeStartedAt
  const serverNow = state.serverNow
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (startedAt === null) return
    const offsetMs = serverNow - Date.now()
    const update = () => setProgress(Math.min(1, Math.max(0, (Date.now() + offsetMs - startedAt) / TAKE_COUNT_MS)))
    update()
    const interval = window.setInterval(update, 40)
    return () => window.clearInterval(interval)
  }, [serverNow, startedAt])

  const largest = Math.max(Math.abs(totals.pink), Math.abs(totals.cyan))
  const shown = (total: number) => {
    const target = Math.abs(total)
    const climbed = Math.min(target, Math.round(largest * progress))
    // The exact total shows when it lands. While it climbs the figure keeps one width.
    if (climbed >= target) return formatMoney(total)
    return formatMoneyClimbing(total < 0 ? -climbed : climbed)
  }
  return (
    <motion.section
      className="screen-content finale-take-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="take-crews">
        <div className="take-crew take-pink">
          <span>{crewWord(state, true)} {state.settings.teams.pink.name}</span>
          <strong>{shown(totals.pink)}</strong>
        </div>
        <div className="take-crew take-cyan">
          <span>{crewWord(state, true)} {state.settings.teams.cyan.name}</span>
          <strong>{shown(totals.cyan)}</strong>
        </div>
      </div>
    </motion.section>
  )
}

// Beat one of a crew's reveal: who it accused. The truth comes on the next step.
function FinaleAccuseScreen({ state }: { state: RoomState }) {
  const reveal = state.finale.accusations.at(-1)
  if (!reveal) return null
  const crew = `${crewWord(state, true)} ${state.settings.teams[reveal.team].name}`
  return (
    <motion.section
      className="screen-content finale-mole-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">{reveal.accused ? `${crew} a accusé` : crew}</p>
      {reveal.accused ? (
        <div className="mole-reveal mole-accused">
          <PlayerIdCard
            avatar={reveal.accused.avatar}
            crew={{ word: crewWord(state, true), name: state.settings.teams[reveal.team].name, team: reveal.team }}
            date={state.settings.event.date}
            nickname={reveal.accused.nickname}
            playerId={reveal.accused.playerId}
          />
          <div className="mole-facts"><h1>{reveal.accused.nickname}</h1></div>
        </div>
      ) : (
        <h1 className="mole-nobody">Personne n’est accusé.</h1>
      )}
    </motion.section>
  )
}

const VERDICT_LINES = {
  right: 'Bonne accusation.',
  wrong: 'Mauvaise accusation.',
  none: 'Pas d’arrestation.',
} as const

// Beat two: the verdict, then the mole's card with their real crew and their title, and the facts.
function FinaleMoleScreen({ state }: { state: RoomState }) {
  const reveal = state.finale.moleReveals.at(-1)
  if (!reveal) return null
  const crew = (team: 'pink' | 'cyan') => `${crewWord(state, true)} ${state.settings.teams[team].name}`
  const accused = state.finale.accusations.find((candidate) => candidate.team === reveal.hidIn)?.accused
  return (
    <motion.section
      className="screen-content finale-mole-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow mole-verdict">
        {VERDICT_LINES[reveal.verdict]}{accused ? ` ${accused.nickname} ${reveal.verdict === 'right' ? 'était la taupe' : 'n’était pas la taupe'}.` : ''}
      </p>
      <div className="mole-reveal">
        <PlayerIdCard
          avatar={reveal.avatar}
          crew={{ word: crewWord(state, true), name: state.settings.teams[reveal.realCrew].name, team: reveal.realCrew }}
          date={state.settings.event.date}
          nickname={reveal.nickname}
          playerId={reveal.playerId}
        />
        <div className="mole-facts">
          <p className={`mole-title mole-title-${reveal.title}`}>{reveal.title === 'ghost' ? 'GHOST OPERATIVE' : 'AGENT GRILLÉ'}</p>
          <h1>{reveal.nickname} travaillait pour {crew(reveal.realCrew)}, sous couverture chez {crew(reveal.hidIn)}</h1>
          <ul>
            {reveal.contracts.map((contract) => (
              <li className={contract.done ? 'is-done' : 'is-missed'} key={contract.title}>
                {contract.done ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
                {contract.title}
              </li>
            ))}
          </ul>
          <p>Blackout : {reveal.blackoutUsed ? 'utilisé' : 'pas utilisé'}</p>
          {reveal.votes.length > 0 && (
            <p>Votes de suspicion : {reveal.votes.map((count) => `${count}`).join(' puis ')} voix contre.</p>
          )}
          {reveal.mission && (
            <p>Mission : {reveal.mission.done ? 'réussie' : `ratée (${reveal.mission.progress}/${reveal.mission.goal})`}.</p>
          )}
          <p className="mole-moved">
            {reveal.moved > 0
              ? `${formatMoney(reveal.moved)} passent chez ${crew(reveal.realCrew)}${reveal.bonus ? ' (bonus compris)' : ''}`
              : 'Aucun contrat rempli.'}
          </p>
        </div>
      </div>
    </motion.section>
  )
}

// Signed lines per crew; a line with nothing is left out. These are not totals.
function FinaleBillScreen({ state }: { state: RoomState }) {
  const bill = state.finale.bill
  if (!bill) return null
  const lines: Array<['contracts' | 'accusation' | 'mission', string]> = [
    ['contracts', 'Contrats'],
    ['accusation', 'Accusation'],
    ['mission', 'Mission'],
  ]
  // Two moles can move the same amount in opposite ways, and two crews can both be right or both
  // be wrong, which cancels out. The reveals said so, so the line stays, at zero.
  const announced = {
    contracts: state.finale.moleReveals.some((reveal) => reveal.moved > 0),
    accusation: state.finale.moleReveals.some((reveal) => reveal.verdict !== 'none'),
    mission: state.finale.moleReveals.some((reveal) => reveal.mission?.done === true),
  }
  return (
    <motion.section
      className="screen-content finale-bill-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">La note des taupes</p>
      <div className="bill-crews">
        {(['pink', 'cyan'] as const).map((team) => (
          <div className={`bill-crew bill-${team}`} key={team}>
            <h2>{crewWord(state, true)} {state.settings.teams[team].name}</h2>
            {lines.filter(([key]) => bill[team][key] !== 0 || announced[key]).map(([key, label]) => (
              <p key={key}>{label} <b>{bill[team][key] === 0 ? '$0' : formatMoney(bill[team][key], { sign: true })}</b></p>
            ))}
            <p className="bill-net">Net <b>{bill[team].net === 0 ? '$0' : formatMoney(bill[team].net, { sign: true })}</b></p>
          </div>
        ))}
      </div>
    </motion.section>
  )
}

// Every side job: the player, the title, done or not, in two columns by crew, and what the done
// ones brought their crew. With the ledger dark, what moved, never a total.
function FinaleSideJobsScreen({ state }: { state: RoomState }) {
  const jobs = state.finale.sideJobs
  if (jobs.length === 0) return null
  const crewGain = (team: 'pink' | 'cyan') => jobs.filter((job) => job.crew === team).reduce((sum, job) => sum + job.moved, 0)
  return (
    <motion.section
      className="screen-content finale-bill-screen finale-side-jobs-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">Les jobs annexes</p>
      <div className="bill-crews">
        {(['pink', 'cyan'] as const).map((team) => (
          <div className={`bill-crew bill-${team}`} key={team}>
            <h2>{crewWord(state, true)} {state.settings.teams[team].name}</h2>
            <ul className="side-jobs-list">
              {jobs.filter((job) => job.crew === team).map((job) => (
                <li className={job.done ? 'is-done' : 'is-missed'} key={job.playerId}>
                  {job.done ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
                  <span>{job.nickname} · {job.title}</span>
                  {job.moved > 0 && <b>{formatMoneyDelta(job.moved)}</b>}
                </li>
              ))}
            </ul>
            {/* What the done ones bring the crew: what moved, never a total. */}
            <p className="bill-net">Jobs remplis <b>{crewGain(team) === 0 ? '$0' : formatMoneyDelta(crewGain(team))}</b></p>
          </div>
        ))}
      </div>
    </motion.section>
  )
}

// A police raid: loud and short. Everybody touches their phone, the slowest pays.
function RaidScreen({ state }: { state: RoomState }) {
  const step = state.step!
  const running = step.phase === 'on'
  const remainingMs = useCountdown(step.startedAt, step.durationMs, running, state.serverNow)
  if (step.phase === 'result' && step.raid) return <RaidResult state={state} />
  const touched = step.voted.pink.count + step.voted.cyan.count
  const total = step.voted.pink.of + step.voted.cyan.of
  return (
    <motion.section className="screen-content raid-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <h1 className="raid-word">DESCENTE DE POLICE</h1>
      <p className="raid-order">Tout le monde touche son téléphone. Maintenant.</p>
      <p className="raid-count">{touched} / {total} ont touché · {Math.ceil(remainingMs / 1000)}</p>
    </motion.section>
  )
}

function RaidResult({ state }: { state: RoomState }) {
  const raid = state.step!.raid!
  const caught = state.players.find((player) => player.id === raid.caughtId)
  const fastest = state.players.find((player) => player.id === raid.fastestId)
  const team = caught?.team ?? null
  return (
    <motion.section className="screen-content raid-screen raid-result" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <p className="eyebrow">DESCENTE DE POLICE</p>
      <h1 className="raid-caught">{caught?.nickname ?? 'Quelqu’un'} se fait attraper</h1>
      {caught && team && (
        <div className="raid-card">
          <PlayerIdCard
            avatar={caught.avatar}
            crew={{ word: crewWord(state, true), name: state.settings.teams[team].name, team }}
            date={state.settings.event.date}
            nickname={caught.nickname}
            playerId={caught.id}
          />
        </div>
      )}
      <p className="raid-order">{raid.touched ? 'Le plus lent à toucher son téléphone.' : 'N’a pas touché son téléphone.'}</p>
      {raid.fine > 0 && team && <p className="raid-fine">{crewWord(state, true)} {state.settings.teams[team].name} {formatMoneyDelta(-raid.fine)}</p>}
      {fastest && <p className="raid-count">Le plus rapide : {fastest.nickname}</p>}
    </motion.section>
  )
}

// A suspicion vote or the final accusation: evidence, then the vote, then sealed. Counts only.
function StepScreen({ state }: { state: RoomState }) {
  const step = state.step
  const running = step?.phase === 'vote'
  const remainingMs = useCountdown(step?.startedAt ?? null, step?.durationMs ?? 0, running, state.serverNow)
  if (!step || step.phase === 'due') return null
  if (step.kind === 'raid') return <RaidScreen state={state} />
  const accusation = step.kind === 'accusation'
  const { accusationPoints } = state.settings.moles
  const seconds = Math.ceil(remainingMs / 1000)
  const progress = step.durationMs ? remainingMs / step.durationMs : 0
  return (
    <motion.section
      className="screen-content step-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">{accusation ? 'Accusation finale' : 'Vote de suspicion'}</p>
      {step.phase === 'sealed' ? (
        <>
          <h1>{accusation ? 'Les accusations sont scellées.' : 'Les votes sont scellés.'}</h1>
          <p className="step-note">{accusation ? 'Le verdict viendra à la fin de la soirée.' : 'Rien ne sera dit avant la fin.'}</p>
        </>
      ) : (
        <>
          <h1>{accusation ? 'Qui est la taupe de ton crew ?' : 'Qui se comporte bizarrement ?'}</h1>
          {accusation && (
            <p className="step-note">
              Bonne accusation : {formatMoney(accusationPoints)} pour ton crew. Mauvaise : {formatMoney(accusationPoints)} pour l’autre. Égalité : personne n’est arrêté.
            </p>
          )}
          <div className="step-crews">
            {(['pink', 'cyan'] as const).map((team) => (
              <div className={`step-crew step-${team}`} key={team}>
                <h2>{crewWord(state, true)} {state.settings.teams[team].name}</h2>
                {(step.evidence?.[team] ?? []).length > 0 ? (
                  <ul>{step.evidence![team].map((line) => <li key={line}>{line}</li>)}</ul>
                ) : (
                  <p className="step-none">Aucune preuve pour l’instant.</p>
                )}
                <p aria-hidden={step.phase !== 'vote'} className={`step-voted ${step.phase === 'vote' ? '' : 'is-waiting'}`}>
                  {step.voted[team].count} / {step.voted[team].of} ont voté
                </p>
              </div>
            ))}
          </div>
          {/* The clock keeps its place while the evidence is read, so nothing moves when the vote opens. */}
          <div
            aria-hidden={step.phase !== 'vote'}
            className={`step-clock ${step.phase === 'vote' ? '' : 'is-waiting'}`}
            style={{ '--progress': progress } as CSSProperties}
          >
            <strong>{step.phase === 'vote' ? seconds : ''}</strong>
          </div>
        </>
      )}
    </motion.section>
  )
}

function FinaleWinnerScreen({ state }: { state: RoomState }) {
  const fm = state.finale
  const tie = fm.winnerTeam === 'tie'
  const winnerName = fm.winnerTeam === 'pink'
    ? state.settings.teams.pink.name
    : state.settings.teams.cyan.name
  // A mole is listed with the crew they really worked for.
  const winners = tie
    ? state.players
    : state.players.filter((player) => finalCrewOf(state, player) === fm.winnerTeam)

  return (
    <motion.section
      className={`screen-content fm-winner-screen winner-${fm.winnerTeam ?? 'none'}`}
      initial={{ opacity: 0, scale: 1.12 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1 }}
    >
      <div className="winner-rays" aria-hidden="true" />
      <Trophy aria-hidden="true" />
      <p className="eyebrow">{state.settings.event.title}</p>
      <h1>{tie ? 'ÉGALITÉ' : `${state.settings.labels.topCrew.toUpperCase()} ${winnerName}`}</h1>
      <h2>{tie ? 'TOUT LE MONDE GAGNE' : 'GAGNE LA VILLE'}</h2>
      <div className="fm-final-score">
        <span>{state.settings.teams.pink.name} <strong>{crewTotalText(state, 'pink')}</strong></span>
        <i>—</i>
        <span><strong>{crewTotalText(state, 'cyan')}</strong> {state.settings.teams.cyan.name}</span>
      </div>
      <div className="fm-winner-players">
        {winners.map((player) => (
          <div key={player.id}>
            <PlayerAvatar avatar={player.avatar} size="medium" />
            <span>{player.nickname}</span>
          </div>
        ))}
      </div>
    </motion.section>
  )
}

function FocusTransitionScreen({ state }: { state: RoomState }) {
  const focus = state.focus
  const remainingMs = useCountdown(
    focus.startedAt,
    focus.durationMs,
    focus.status === 'transition',
    state.serverNow,
  )
  return (
    <motion.section className="screen-content city-transition-screen focus-transition-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="focus-lens" aria-hidden="true"><ScanSearch /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="focus" state={state} />
      <h1>{state.settings.gameNames.focus}</h1>
      <div className="transition-topic">BUZZE AVANT LES AUTRES</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>L’image devient nette. Une seule tentative par joueur.</p>
    </motion.section>
  )
}

function FocusRoundScreen({ state }: { state: RoomState }) {
  const focus = state.focus
  const isRound = focus.status === 'round'
  const countdownMs = useCountdown(
    focus.startedAt,
    focus.durationMs,
    isRound,
    state.serverNow,
  )
  const remainingMs = focus.status === 'buzzed' ? focus.remainingMs : countdownMs
  const blurRatio = focus.status === 'reveal'
    ? 0
    : Math.max(0, remainingMs / focus.totalDurationMs)
  const blurPx = focus.maxBlurPx * blurRatio
  const buzzedPlayer = state.players.find((player) => player.id === focus.buzzedPlayerId)
  const correctPlayer = state.players.find((player) => player.id === focus.correctPlayerId)

  if (!focus.round) return null

  return (
    <motion.section className="screen-content focus-round-screen" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'focus')}</p>
          <strong>IMAGE {focus.roundIndex + 1}/{focus.totalRounds}</strong>
        </div>
        <div className={`tv-timer ${focus.status === 'reveal' ? 'timer-reveal' : ''}`}>
          {focus.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div className={`focus-image-frame ${focus.status === 'buzzed' ? 'is-paused' : ''} ${focus.status === 'reveal' ? 'is-revealed' : ''}`}>
        <img
          alt={focus.status === 'reveal' ? (focus.revealedAnswer ?? 'Image révélée') : 'Image mystère progressivement dévoilée'}
          src={focus.round.image}
          style={{ filter: `blur(${blurPx}px)`, transform: `scale(${1 + blurRatio * 0.09})` }}
        />
        {focus.status === 'buzzed' && (
          <motion.div className="focus-buzz-overlay" initial={{ opacity: 0, scale: .85 }} animate={{ opacity: 1, scale: 1 }}>
            <BellRing aria-hidden="true" />
            <span>A BUZZÉ</span>
            {/* The letter count sizes the name to the picture frame: a long first name was cut by it. */}
            <strong style={{ '--name-chars': Math.max(6, [...(buzzedPlayer?.nickname ?? '')].length) } as CSSProperties}>{buzzedPlayer?.nickname}</strong>
          </motion.div>
        )}
      </div>

      {focus.status === 'reveal' ? (
        <div className="focus-reveal-copy">
          <span>LA RÉPONSE</span>
          <h1>{focus.revealedAnswer}</h1>
          {correctPlayer ? (
            <div><PlayerAvatar avatar={correctPlayer.avatar} size="small" /><strong>{correctPlayer.nickname}</strong><em>{formatMoneyDelta(focus.pointsAwarded)}</em></div>
          ) : <p>Personne n’a trouvé.</p>}
        </div>
      ) : focus.status === 'buzzed' ? (
        <p className="focus-instruction">Le temps est arrêté. Donne ta réponse.</p>
      ) : (
        <p className="focus-instruction">L’image devient plus nette. Buzze sur ton téléphone.</p>
      )}

      <div className="focus-lock-count">{focus.lockedPlayerIds.length}/{state.players.length} tentatives perdues</div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function FocusScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section className="screen-content teams-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.focus.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.focus.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function TheHeistTransitionScreen({ state }: { state: RoomState }) {
  const heist = state.theHeist
  const remainingMs = useCountdown(
    heist.startedAt,
    heist.durationMs,
    heist.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen heist-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="heist-vault-door" aria-hidden="true">
        <LockKeyhole />
        <i /><i /><i /><i />
      </div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="heist" state={state} />
      <h1>{state.settings.gameNames.heist}</h1>
      <div className="transition-topic">MOT DE PASSE</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>{heist.wordsPerCrew} mots par crew. Un seul mot par indice. {formatMoney(heist.pointsPerWord)} au premier essai.</p>
    </motion.section>
  )
}

// Mot de passe board: whose try, guide and guesser, the value ladder, tries so far, words found.
function HeistMdpBoard({ state }: { state: RoomState }) {
  const heist = state.theHeist
  const guide = state.players.find((player) => player.id === heist.clueGiverId)
  const guesser = state.players.find((player) => player.id === heist.guesserId)
  return (
    <>
      <div className="heist-mdp-roles">
        <div>
          {guide && <PlayerAvatar avatar={guide.avatar} size="large" />}
          <span>GUIDE</span>
          <strong>{guide?.nickname ?? '…'}</strong>
        </div>
        <div>
          {guesser && <PlayerAvatar avatar={guesser.avatar} size="large" />}
          <span>DEVINE</span>
          <strong>{guesser?.nickname ?? '…'}</strong>
        </div>
      </div>
      <ol className="heist-mdp-ladder" aria-label="Valeur du mot">
        {heist.attemptValues.map((value, index) => (
          <li
            className={index === heist.attemptIndex ? 'is-now' : index < heist.attemptIndex ? 'is-gone' : ''}
            key={index}
          >
            {formatMoney(value)}
          </li>
        ))}
      </ol>
      {heist.wordAttempts.length > 0 && (
        <ul className="heist-mdp-tries">
          {heist.wordAttempts.map((attempt, index) => (
            <li className={`heist-mdp-try-${attempt.team} is-${attempt.outcome}`} key={index}>
              {attempt.outcome === 'correct' ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
              <span>{state.settings.teams[attempt.team].name}</span>
              <b>{attempt.outcome === 'correct' ? 'Trouvé' : attempt.outcome === 'foul' ? 'Faute' : 'Raté'}</b>
            </li>
          ))}
        </ul>
      )}
      <div className="heist-mdp-found">
        <div className="heist-mdp-found-pink"><span>{state.settings.teams.pink.name}</span><strong>{heist.found.pink}</strong></div>
        <div className="heist-mdp-found-cyan"><span>{state.settings.teams.cyan.name}</span><strong>{heist.found.cyan}</strong></div>
      </div>
    </>
  )
}

function TheHeistSetupScreen({ state }: { state: RoomState }) {
  const heist = state.theHeist
  const teamName = state.settings.teams[heist.currentTeam].name
  return (
    <motion.section
      className={`screen-content heist-mdp-screen heist-team-${heist.currentTeam}`}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">{headerName(state, 'heist')} · MOT {heist.turnIndex + 1}/{heist.totalTurns}</p>
      <h1>{crewWord(state, true)} {teamName} commence</h1>
      <HeistMdpBoard state={state} />
      <p className="heist-mdp-status">Le mot arrive sur le téléphone du guide.</p>
    </motion.section>
  )
}

function TheHeistTurnScreen({ state }: { state: RoomState }) {
  const heist = state.theHeist
  const teamName = state.settings.teams[heist.currentTeam].name
  return (
    <motion.section
      className={`screen-content heist-mdp-screen heist-team-${heist.currentTeam}`}
      initial={{ opacity: 0, x: 60 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -60 }}
    >
      <p className="eyebrow">{headerName(state, 'heist')} · MOT {heist.turnIndex + 1}/{heist.totalTurns}</p>
      <h1>À {crewWord(state)} {teamName}</h1>
      <strong className="heist-mdp-value">{formatMoney(heist.currentValue)}</strong>
      <HeistMdpBoard state={state} />
      <p className="heist-mdp-status">{heist.clueGiven ? 'Indice donné. Réponse !' : 'Un seul mot pour l’indice.'}</p>
    </motion.section>
  )
}

function TheHeistSummaryScreen({ state }: { state: RoomState }) {
  const heist = state.theHeist
  const found = heist.wordResult === 'found' && heist.wordWinner
  const won = heist.wordAttempts.find((attempt) => attempt.outcome === 'correct')
  return (
    <motion.section
      className={`screen-content heist-mdp-screen heist-team-${heist.wordWinner ?? 'none'}`}
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <p className="eyebrow">MOT {heist.turnIndex + 1}/{heist.totalTurns} · {found ? 'TROUVÉ' : 'PERDU'}</p>
      <h1 className="heist-mdp-word">{heist.revealedWord ?? '…'}</h1>
      <strong className="heist-mdp-value">
        {found && heist.wordWinner
          ? `${crewWord(state, true)} ${state.settings.teams[heist.wordWinner].name} ${formatMoneyDelta(won?.value ?? 0)}`
          : 'Personne ne gagne.'}
      </strong>
      <div className="heist-mdp-found">
        <div className="heist-mdp-found-pink"><span>{state.settings.teams.pink.name}</span><strong>{heist.found.pink}</strong></div>
        <div className="heist-mdp-found-cyan"><span>{state.settings.teams.cyan.name}</span><strong>{heist.found.cyan}</strong></div>
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function TheHeistScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.heist.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.theHeist.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function BarTransitionScreen({ state }: { state: RoomState }) {
  const game = state.barOuPasBar
  const remainingMs = useCountdown(
    game.startedAt,
    game.durationMs,
    game.status === 'transition',
    state.serverNow,
  )
  return (
    <motion.section className="screen-content city-transition-screen bar-transition-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="bar-transition-icons" aria-hidden="true"><Flame /><ThumbsDown /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="bar" state={state} />
      <h1>{state.settings.gameNames.bar}</h1>
      <div className="transition-topic">BAR OU PAS BAR ?</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Vote sur ton téléphone avant le verdict.</p>
    </motion.section>
  )
}

function BarRoundScreen({ state }: { state: RoomState }) {
  const game = state.barOuPasBar
  const isRound = game.status === 'round'
  const remainingMs = useCountdown(
    game.startedAt,
    game.durationMs,
    isRound,
    state.serverNow,
  )
  const correctResults = game.results.filter((result) => result.points > 0)
  const viceGain = getTeamGain(state.players, correctResults, 'pink')
  const cityGain = getTeamGain(state.players, correctResults, 'cyan')
  if (!game.round) return null

  return (
    <motion.section className={`screen-content bar-round-screen ${game.status === 'reveal' ? 'is-reveal' : ''}`} initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -40 }}>
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'bar')}</p>
          <strong>PUNCHLINE {game.roundIndex + 1}/{game.totalRounds}</strong>
        </div>
        <div className={`tv-timer ${game.status === 'reveal' ? 'timer-reveal' : ''}`}>
          {game.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      {/* A long punchline is set smaller, so the verdict under it stays on the TV. */}
      <blockquote className={`bar-line ${game.round.line.length > 140 ? 'is-xlong' : game.round.line.length > 70 ? 'is-long' : ''}`}>« {game.round.line} »</blockquote>

      {game.status === 'reveal' ? (
        <div className={`bar-verdict verdict-${game.revealedVerdict}`}>
          {game.revealedVerdict === 'bar' ? <Flame aria-hidden="true" /> : <ThumbsDown aria-hidden="true" />}
          <span>VERDICT</span>
          <h1>{game.revealedVerdict === 'bar' ? 'BAR' : 'PAS BAR'}</h1>
          {game.revealedSource && <p>{game.revealedSource}</p>}
          <div className="bar-payout">
            <div className="bar-vote-split">
              <div><span>BAR</span><strong>{game.choiceCounts.bar}</strong></div>
              <div><span>PAS BAR</span><strong>{game.choiceCounts.pasBar}</strong></div>
            </div>
            <div className="emoji-team-gains">
              <div className="gain-vice"><span>{state.settings.teams.pink.name}</span><strong>{formatMoneyDelta(viceGain)}</strong></div>
              <div className="gain-city"><span>{state.settings.teams.cyan.name}</span><strong>{formatMoneyDelta(cityGain)}</strong></div>
            </div>
          </div>
          <CorrectPlayers players={state.players} results={correctResults} />
        </div>
      ) : (
        <div className="bar-vote-prompt">
          <div><ThumbsUp aria-hidden="true" /><span>BAR</span></div>
          <strong>OU</strong>
          <div><ThumbsDown aria-hidden="true" /><span>PAS BAR</span></div>
        </div>
      )}

      <div className="answer-meter">
        <span>VOTES</span>
        <div><i style={{ width: `${state.players.length ? (game.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{game.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function BarScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section className="screen-content teams-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.bar.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.barOuPasBar.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function MostWantedTransitionScreen({ state }: { state: RoomState }) {
  const wanted = state.mostWanted
  const remainingMs = useCountdown(
    wanted.startedAt,
    wanted.durationMs,
    wanted.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen most-wanted-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="wanted-scanlines" aria-hidden="true" />
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="wanted" state={state} />
      <h1>{state.settings.gameNames.wanted}</h1>
      <div className="transition-topic">IDENTIFIE LA CIBLE</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>{wanted.totalRounds} photo{wanted.totalRounds === 1 ? '' : 's'} modifiée{wanted.totalRounds === 1 ? '' : 's'}. Buzze sur ton téléphone. Réponds à voix haute.</p>
    </motion.section>
  )
}

function MostWantedScreen({ state }: { state: RoomState }) {
  const wanted = state.mostWanted
  const countdownMs = useCountdown(
    wanted.startedAt,
    wanted.durationMs,
    wanted.status === 'round',
    state.serverNow,
  )
  const remainingMs = wanted.status === 'buzzed' ? (wanted.remainingMs ?? 0) : countdownMs
  const progress = wanted.durationMs ? Math.min(1, Math.max(0, remainingMs / wanted.durationMs)) : 0
  const buzzedPlayer = state.players.find((player) => player.id === wanted.buzzedPlayerId)
  const correctPlayer = state.players.find((player) => player.id === wanted.correctPlayerId)
  const lockedCount = (wanted.lockedPlayerIds ?? []).length

  if (!wanted.round) return null

  return (
    <motion.section
      className="screen-content most-wanted-screen wanted-buzz-screen"
      initial={{ opacity: 0, x: 80 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -80 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'wanted')}</p>
          <strong>SUSPECT {wanted.roundIndex + 1}/{wanted.totalRounds}</strong>
        </div>
        <div className={`tv-timer ${wanted.status === 'reveal' ? 'timer-reveal' : ''}`}>
          {wanted.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div className={`wanted-buzz-frame ${wanted.status === 'buzzed' ? 'is-paused' : ''} ${wanted.status === 'reveal' ? 'is-revealed' : ''}`}>
        <img
          alt={wanted.status === 'reveal' ? (wanted.revealedAnswer ?? 'Portrait original') : 'Portrait modifié à identifier'}
          src={wanted.status === 'reveal' && wanted.revealedImage ? wanted.revealedImage : wanted.round.alteredImage}
        />
        {wanted.status === 'buzzed' && (
          <motion.div className="focus-buzz-overlay wanted-buzz-overlay" initial={{ opacity: 0, scale: .85 }} animate={{ opacity: 1, scale: 1 }}>
            <BellRing aria-hidden="true" />
            <span>A BUZZÉ</span>
            <strong style={{ '--name-chars': Math.max(6, [...(buzzedPlayer?.nickname ?? '')].length) } as CSSProperties}>{buzzedPlayer?.nickname}</strong>
          </motion.div>
        )}
      </div>

      {wanted.status !== 'reveal' && (
        <div className="wanted-buzz-bar" aria-hidden="true"><i style={{ width: `${progress * 100}%` }} /></div>
      )}

      {wanted.status === 'reveal' ? (
        <div className="focus-reveal-copy wanted-buzz-reveal">
          <span>IDENTITÉ CONFIRMÉE</span>
          <h1>{wanted.revealedAnswer}</h1>
          {correctPlayer ? (
            <div><PlayerAvatar avatar={correctPlayer.avatar} size="small" /><strong>{correctPlayer.nickname}</strong><em>{formatMoneyDelta(wanted.pointsAwarded ?? 0)}</em></div>
          ) : <p>Personne n’a trouvé.</p>}
        </div>
      ) : wanted.status === 'buzzed' ? (
        <p className="focus-instruction">Le temps est arrêté. Donne ta réponse.</p>
      ) : (
        <p className="focus-instruction">Qui est-ce ? Buzze sur ton téléphone.</p>
      )}

      <div className="focus-lock-count">{lockedCount}/{state.players.length} tentatives perdues</div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function MostWantedScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.wanted.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.mostWanted.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function VicePriceTransitionScreen({ state }: { state: RoomState }) {
  const price = state.vicePrice
  const remainingMs = useCountdown(
    price.startedAt,
    price.durationMs,
    price.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen vice-price-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="drive-lanes" aria-hidden="true"><i /><i /><i /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="price" state={state} />
      <h1>{state.settings.gameNames.price}</h1>
      <div className="transition-topic">LE PLUS PROCHE GAGNE</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>{price.totalRounds} produit{price.totalRounds === 1 ? '' : 's'}. Ne dépasse pas le prix.</p>
    </motion.section>
  )
}

function VicePriceScreen({ state }: { state: RoomState }) {
  const price = state.vicePrice
  const isRound = price.status === 'round'
  const remainingMs = useCountdown(
    price.startedAt,
    price.durationMs,
    isRound,
    state.serverNow,
  )
  const progress = price.durationMs ? remainingMs / price.durationMs : 0
  const submittedResults = price.results.filter((result) => result.submitted)
  const positionedResults = [...submittedResults].sort(
    (left, right) => left.guessCents - right.guessCents,
  )
  const scoringResults = price.results.filter((result) => result.points > 0)
  const viceGain = getTeamGain(state.players, scoringResults, 'pink')
  const cityGain = getTeamGain(state.players, scoringResults, 'cyan')
  const actualPrice = price.revealedPriceCents ?? 1
  const maxScale = actualPrice * 2

  if (!price.round) return null

  return (
    <motion.section
      className={`screen-content vice-price-screen ${price.status === 'reveal' ? 'is-reveal' : ''}`}
      initial={{ opacity: 0, x: 80 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -80 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'price')}</p>
          <strong>PRODUIT {price.roundIndex + 1}/{price.totalRounds}</strong>
        </div>
        <div
          className={`tv-timer ${price.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {price.status === 'reveal' ? '€' : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div className="vice-price-product">
        {price.round.image ? (
          <img className="vice-price-product-image" src={price.round.image} alt={price.round.name} />
        ) : (
          <VicePriceIcon icon={price.round.icon} />
        )}
        <div>
          <h1>{price.round.name}</h1>
          <p>{price.round.detail}</p>
        </div>
        {price.status === 'reveal' && (
          <motion.strong
            className="vice-price-real-price"
            initial={{ opacity: 0, scale: 0.65 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            {formatPrice(price.revealedPriceCents)}
          </motion.strong>
        )}
      </div>

      {price.status === 'reveal' ? (
        <div className="vice-price-reveal">
          <div className="price-line" aria-label="Estimations des joueurs" role="group">
            <div className="price-line-track">
              <span className="price-line-start">0 €</span>
              <i
                className="price-actual-marker"
                style={{
                  '--marker-left': `${((price.revealedPriceCents ?? 0) / maxScale) * 100}%`,
                } as CSSProperties}
              >
                <b>VRAI PRIX</b>
              </i>
              {positionedResults.map((result, index) => {
                const player = state.players.find((candidate) => candidate.id === result.playerId)
                if (!player) return null
                const beyondScale = result.guessCents > maxScale
                return (
                  <span
                    className={`price-player-marker team-${player.team ?? 'none'} ${result.over ? 'is-over' : ''} ${result.rank === 1 ? 'is-winner' : ''} ${beyondScale ? 'is-beyond' : ''}`}
                    key={result.playerId}
                    style={{
                      '--marker-left': `${(Math.min(result.guessCents, maxScale) / maxScale) * 100}%`,
                      '--marker-lane': index,
                    } as CSSProperties}
                  >
                    <b>{player.nickname}</b>
                    <em>{formatPrice(result.guessCents)}</em>
                  </span>
                )
              })}
            </div>
          </div>

          {/* Who scored and what each crew takes share one row: stacked, the reveal left the TV at 1080p. */}
          <div className="price-payout">
            <div className="price-winners">
              {scoringResults
                .sort((left, right) => (left.rank ?? 99) - (right.rank ?? 99))
                .map((result) => {
                  const player = state.players.find((candidate) => candidate.id === result.playerId)
                  return player ? (
                    <div key={result.playerId}>
                      <PlayerAvatar avatar={player.avatar} size="small" />
                      <span>{result.rank === 1 ? 'MEILLEUR PRIX' : 'DEUXIÈME'}</span>
                      <strong>{player.nickname}</strong>
                      <em>{formatMoneyDelta(result.points)}</em>
                    </div>
                  ) : null
                })}
            </div>

            <div className="emoji-team-gains">
              <div className="gain-vice"><span>{state.settings.teams.pink.name}</span><strong>{formatMoneyDelta(viceGain)}</strong></div>
              <div className="gain-city"><span>{state.settings.teams.cyan.name}</span><strong>{formatMoneyDelta(cityGain)}</strong></div>
            </div>
          </div>
        </div>
      ) : (
        <div className="emoji-instruction">Entre ton prix sur ton téléphone.</div>
      )}

      <div className="answer-meter">
        <span>ESTIMATIONS</span>
        <div><i style={{ width: `${state.players.length ? (price.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{price.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function VicePriceScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.price.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.vicePrice.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function StreetTransitionScreen({ state }: { state: RoomState }) {
  const street = state.streetScramble
  const remainingMs = useCountdown(
    street.startedAt,
    street.durationMs,
    street.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen street-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="drive-lanes" aria-hidden="true"><i /><i /><i /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <BeatLine game="street" state={state} />
      <h1>{state.settings.gameNames.street}</h1>
      <div className="transition-topic">DÉMÊLE LES MOTS</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>{street.totalRounds} mot{street.totalRounds === 1 ? '' : 's'}. Buzze dès que tu as le mot. Réponds à voix haute.</p>
    </motion.section>
  )
}

function StreetScrambleScreen({ state }: { state: RoomState }) {
  const street = state.streetScramble
  const countdownMs = useCountdown(
    street.startedAt,
    street.durationMs,
    street.status === 'round',
    state.serverNow,
  )
  const remainingMs = street.status === 'buzzed' ? street.remainingMs : countdownMs
  const progress = street.totalDurationMs ? remainingMs / street.totalDurationMs : 0
  const buzzedPlayer = state.players.find((player) => player.id === street.buzzedPlayerId)
  const correctPlayer = state.players.find((player) => player.id === street.correctPlayerId)

  if (!street.round) return null

  return (
    <motion.section
      className="screen-content street-scramble-screen"
      initial={{ opacity: 0, x: 70 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -70 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'street')}</p>
          <strong>MOT {street.roundIndex + 1}/{street.totalRounds}</strong>
        </div>
        <div
          className={`tv-timer ${street.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {street.status === 'reveal' ? '✓' : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div
        aria-label={`Lettres mélangées : ${street.round.scrambled}`}
        className="scrambled-word"
        role="img"
      >
        {street.round.scrambled.split('').map((letter, index) => (
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, y: -24, rotate: -8 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ delay: index * 0.05 }}
            key={`${letter}-${index}`}
          >
            {letter}
          </motion.span>
        ))}
      </div>

      {street.status === 'reveal' ? (
        <div className="street-reveal-block">
          <span>LA RÉPONSE</span>
          <h1>{street.revealedAnswer}</h1>
          {correctPlayer ? (
            <div className="street-reveal-winner"><PlayerAvatar avatar={correctPlayer.avatar} size="small" /><strong>{correctPlayer.nickname}</strong><em>{formatMoneyDelta(street.pointsAwarded)}</em></div>
          ) : <p>Personne n’a trouvé.</p>}
        </div>
      ) : street.status === 'buzzed' ? (
        <motion.div className="street-buzz-banner" initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }}>
          <BellRing aria-hidden="true" />
          <span>A BUZZÉ</span>
          <strong>{buzzedPlayer?.nickname}</strong>
        </motion.div>
      ) : (
        <div className="emoji-instruction">Buzze sur ton téléphone.</div>
      )}

      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function StreetScrambleScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.street.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochaine étape : {state.streetScramble.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function CityTransitionScreen({ state }: { state: RoomState }) {
  const emojiGang = state.emojiGang
  const remainingMs = useCountdown(
    emojiGang.startedAt,
    emojiGang.durationMs,
    emojiGang.status === 'transition',
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)

  return (
    <motion.section
      className="screen-content city-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="drive-lanes" aria-hidden="true"><i /><i /><i /></div>
      <p className="eyebrow">PROCHAINE ÉTAPE</p>
      <BeatLine game="emoji" state={state} />
      <h1>{state.settings.gameNames.emoji}</h1>
      <div className="transition-topic">{emojiGang.topicLabel}</div>
      <div className="transition-countdown">{seconds}</div>
      <p>{emojiGang.instruction}</p>
    </motion.section>
  )
}

function EmojiGangScreen({ state }: { state: RoomState }) {
  const emojiGang = state.emojiGang
  const isClue = emojiGang.status === 'clue'
  const buzzerOpen = state.buzzer.context === 'emoji' && state.buzzer.status === 'open'
  const buzzedPlayer = state.players.find(
    (player) => player.id === state.buzzer.buzzedPlayerId,
  )
  const remainingMs = useCountdown(
    emojiGang.startedAt,
    emojiGang.durationMs,
    isClue && buzzerOpen,
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const progress = emojiGang.durationMs ? remainingMs / emojiGang.durationMs : 0
  const scoringResults = emojiGang.results
  const correctResults = scoringResults
    .filter((result) => result.points > 0)
    .sort((left, right) => right.points - left.points)
  const viceGain = scoringResults.reduce((total, result) => {
    const player = state.players.find((candidate) => candidate.id === result.playerId)
    return player?.team === 'pink' ? total + result.points : total
  }, 0)
  const cityGain = scoringResults.reduce((total, result) => {
    const player = state.players.find((candidate) => candidate.id === result.playerId)
    return player?.team === 'cyan' ? total + result.points : total
  }, 0)

  if (!emojiGang.clue) return null

  return (
    <motion.section
      className="screen-content emoji-gang-screen"
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -60 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">{headerName(state, 'emoji')} · {emojiGang.topicLabel.toUpperCase()}</p>
          <strong>{emojiGang.itemLabel.toUpperCase()} {emojiGang.clueIndex + 1}/{emojiGang.totalClues}</strong>
        </div>
        <div
          className={`tv-timer ${emojiGang.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {emojiGang.status === 'reveal' ? '✓' : buzzerOpen ? seconds : <BellRing aria-hidden="true" />}
        </div>
      </div>

      <EmojiClueIcons className="emoji-clue-row" emojis={emojiGang.clue.emojis} />

      {emojiGang.status === 'reveal' ? (
        <div className="emoji-reveal-block">
          <span>LA RÉPONSE</span>
          <h1>{emojiGang.revealedAnswer}</h1>
          <div className="emoji-team-gains">
            <div className="gain-vice"><span>{state.settings.teams.pink.name}</span><strong>{formatMoneyDelta(viceGain)}</strong></div>
            <div className="gain-city"><span>{state.settings.teams.cyan.name}</span><strong>{formatMoneyDelta(cityGain)}</strong></div>
          </div>
          <div className="emoji-winners">
            {correctResults.length === 0 && <p>Aucune bonne réponse.</p>}
            {correctResults.map((result) => {
              const player = state.players.find((candidate) => candidate.id === result.playerId)
              if (!player) return null
              return (
                <div key={result.playerId}>
                  <PlayerAvatar avatar={player.avatar} size="small" />
                  <strong>{player.nickname}</strong>
                </div>
              )
            })}
          </div>
        </div>
      ) : state.buzzer.context === 'emoji' && state.buzzer.status === 'buzzed' ? (
        <div className="emoji-buzzed-player">
          {buzzedPlayer && <PlayerAvatar avatar={buzzedPlayer.avatar} size="medium" />}
          <span>PREMIER BUZZ</span>
          <strong>{buzzedPlayer?.nickname}</strong>
          <p>Donne ta réponse à voix haute.</p>
        </div>
      ) : (
        <div className="emoji-instruction">{buzzerOpen ? 'Buzze sur ton téléphone.' : 'Le host va ouvrir les buzzers.'}</div>
      )}

      <div className="answer-meter">
        <span>TENTATIVES</span>
        <div><i style={{ width: `${state.players.length ? (emojiGang.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{emojiGang.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function EmojiGangScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')

  return (
    <motion.section
      className="screen-content teams-screen emoji-scoreboard-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.emoji.toUpperCase()} TERMINÉ</p>
        <h1>{ledgerTitle(state)}</h1>
        <p>Prochain jeu : {state.emojiGang.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function CorrectPlayers({
  players,
  results,
}: {
  players: Player[]
  results: Array<{ playerId: string; points: number }>
}) {
  return (
    <div className="emoji-winners">
      {results.length === 0 && <p>Aucune bonne réponse.</p>}
      {results.map((result) => {
        const player = players.find((candidate) => candidate.id === result.playerId)
        if (!player) return null
        return (
          <div key={result.playerId}>
            <PlayerAvatar avatar={player.avatar} size="small" />
            <strong>{player.nickname}</strong>
          </div>
        )
      })}
    </div>
  )
}

function segmentName(state: RoomState, segment: RoomState['showFlow']['currentSegment']): string {
  switch (segment) {
    case 'quiz': return state.settings.gameNames.quiz
    case 'emoji-films': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.films}`
    case 'street': return state.settings.gameNames.street
    case 'emoji-places': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.places}`
    case 'price': return state.settings.gameNames.price
    case 'bar': return state.settings.gameNames.bar
    case 'emoji-people': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.people}`
    case 'wanted': return state.settings.gameNames.wanted
    case 'focus': return state.settings.gameNames.focus
    case 'emoji-songs': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.songs}`
    case 'heist': return state.settings.gameNames.heist
    case 'safe': return state.settings.gameNames.safe
    case 'dye': return state.settings.gameNames.dye
    case 'alibi': return state.settings.gameNames.alibi
    case 'buyin': return state.settings.gameNames.buyin
    case 'switch': return state.settings.gameNames.switch
    case 'fm': return state.settings.gameNames.fm
  }
}

function getTeamGain(
  players: Player[],
  results: Array<{ playerId: string; points: number }>,
  team: 'pink' | 'cyan',
): number {
  return results.reduce((total, result) => {
    const player = players.find((candidate) => candidate.id === result.playerId)
    return player?.team === team ? total + result.points : total
  }, 0)
}

function TeamScoresBar({ state }: { state: RoomState }) {
  return (
    <div className="team-scores-bar">
      <div className="score-vice"><span>{state.settings.teams.pink.name}</span><strong>{crewTotalText(state, 'pink')}</strong></div>
      <small className="team-scores-label">{crewTotalLabel(state)}</small>
      <div className="score-city"><strong>{crewTotalText(state, 'cyan')}</strong><span>{state.settings.teams.cyan.name}</span></div>
    </div>
  )
}

function LeaderboardScreen({ state }: { state: RoomState }) {
  const rankedPlayers = state.quiz.ranking
    .map((playerId) => state.players.find((player) => player.id === playerId))
    .filter((player): player is Player => Boolean(player))
  // The same cut as the server makes when it forms the crews, so the colours are right with fewer than eight players.
  const splitIndex = Math.ceil(rankedPlayers.length / 2)

  return (
    <motion.section
      className="screen-content leaderboard-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{state.settings.gameNames.quiz.toUpperCase()} TERMINÉ</p>
        <h1>Classement final</h1>
        <p>Le haut du classement affrontera le bas.</p>
      </div>
      <div className="ranking-grid">
        {rankedPlayers.map((player, index) => (
          <motion.article
            className={`ranking-row ${index < splitIndex ? 'top-half' : 'bottom-half'}`}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.07 }}
            key={player.id}
          >
            <span className="rank-number">{index + 1}</span>
            <PlayerAvatar avatar={player.avatar} size="small" />
            <strong>{player.nickname}</strong>
            <span className="rank-score">{player.quizScore} pts</span>
          </motion.article>
        ))}
      </div>
    </motion.section>
  )
}

// Rule card icons: lucide names the show may use. An unknown name shows no icon.
const INTRO_ICONS: Record<string, LucideIcon> = {
  'arrow-left-right': ArrowLeftRight, 'bell-ring': BellRing, bomb: Bomb, briefcase: BriefcaseBusiness, check: Check,
  coins: Coins, droplets: Droplets, eye: Eye, fingerprint: Fingerprint, flame: Flame, 'key-round': KeyRound,
  'lock-keyhole': LockKeyhole, radio: Radio, 'scan-search': ScanSearch, smartphone: Smartphone, trophy: Trophy, vault: Vault, x: X,
}

// A card the host plays before a chapter or a game. It moves only when the host says so.
// title: the name, huge, lower left, over the picture. story: the picture dimmed, white lines. rule: number, icon, line.
function IntroScreen({ intro, state }: { intro: IntroState; state: RoomState }) {
  const reduceMotion = useReducedMotion()
  const card = intro.cards[intro.cardIndex]
  if (!card) return null
  const picture = intro.cards[0]?.image
  const chapterNumber = state.settings.intros.chapters.findIndex((chapter) => chapter.id === intro.key) + 1
  const ruleNumber = intro.cards.slice(0, intro.cardIndex + 1).filter((item) => item.kind === 'rule').length
  const Icon = card.icon ? INTRO_ICONS[card.icon] : undefined
  const slam = card.kind === 'title'
  return (
    <motion.section
      className={`intro-screen intro-${card.kind}${picture ? ' has-picture' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.25 }}
    >
      <div className="intro-bg" aria-hidden="true">
        {picture && <img alt="" src={picture} />}
      </div>
      <motion.div
        className="intro-copy"
        initial={reduceMotion ? false : slam ? { opacity: 0, scale: 1.35 } : { opacity: 0, x: -60 }}
        animate={{ opacity: 1, scale: 1, x: 0 }}
        transition={{ duration: reduceMotion ? 0 : slam ? 0.42 : 0.35, ease: [0.2, 1.4, 0.4, 1] }}
      >
        {card.kind === 'title' && intro.kind === 'chapter' && chapterNumber > 0 && <span className="intro-kicker">CHAPITRE {chapterNumber}</span>}
        {card.kind === 'rule' && (
          <div className="intro-rule-head">
            <b className="intro-number">{ruleNumber}</b>
            {Icon && <Icon aria-hidden="true" className="intro-icon" strokeWidth={1.6} />}
          </div>
        )}
        {card.kind === 'title' ? <h1>{card.title}</h1> : <p>{card.line}</p>}
      </motion.div>
      {intro.totalCards > 1 && (
        <div className="intro-progress" aria-hidden="true">
          {intro.cards.map((_, index) => <i className={index <= intro.cardIndex ? 'is-on' : ''} key={index} />)}
        </div>
      )}
    </motion.section>
  )
}

// The gap between two games: what comes next, one joke tip, the money, a bar that never ends.
function LoadingScreen({ state }: { state: RoomState }) {
  const nextSegment = segmentName(state, state.showFlow.currentSegment)
  const nextBeat = beatForSegment(state, state.showFlow.currentSegment)
  const announcesDark = state.ledger.dark && state.showFlow.currentSegment === state.settings.ending.darkFrom
  return (
    <motion.section className="screen-content loading-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="loading-next">
        <p className="eyebrow">PROCHAIN JEU</p>
        {nextBeat && <p className="beat-line">{nextBeat}</p>}
        <h2>{nextSegment}</h2>
        {announcesDark && <p className="loading-dark">À partir de maintenant, les comptes sont scellés.</p>}
      </div>
      {state.loading.tip && <p className="loading-tip">{state.loading.tip}</p>}
      <div className="loading-bar" aria-hidden="true"><i /></div>
      <TeamScoresBar state={state} />
    </motion.section>
  )
}

function TeamsScreen({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  const afterIntermission = state.showFlow.currentIndex > 1
  const nextSegment = segmentName(state, state.showFlow.currentSegment)
  const nextBeat = beatForSegment(state, state.showFlow.currentSegment)
  // The ledger goes dark on the screen that introduces its first game: say so, once.
  const announcesDark = afterIntermission && state.ledger.dark && state.showFlow.currentSegment === state.settings.ending.darkFrom

  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{afterIntermission ? 'PROCHAIN JEU' : 'NOUVELLE PARTIE'}</p>
        {afterIntermission && nextBeat && <p className="beat-line">{nextBeat}</p>}
        <h1>{afterIntermission ? nextSegment : `Les ${state.settings.labels.crew}s`}</h1>
        <p>
          {announcesDark
            ? 'À partir de maintenant, les comptes sont scellés.'
            : afterIntermission
              ? 'Les montants sont conservés.'
              : state.moles.inPlay
                ? 'Une taupe se cache dans chaque crew.'
                : 'Les montants repartent à zéro.'}
        </p>
      </div>
      <div className="teams-grid">
        <TeamCard state={state} cards={afterIntermission ? undefined : { date: state.settings.event.date, word: crewWord(state, true), crewName: state.settings.teams.pink.name }} name={`${crewWord(state, true)} ${state.settings.teams.pink.name}`} players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard state={state} cards={afterIntermission ? undefined : { date: state.settings.event.date, word: crewWord(state, true), crewName: state.settings.teams.cyan.name }} name={`${crewWord(state, true)} ${state.settings.teams.cyan.name}`} players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function leaderName(state: RoomState, team: 'pink' | 'cyan') {
  return state.players.find((player) => player.id === state.leaders[team])?.nickname ?? null
}

function TeamCard({ cards, name, players, state, team }: { state: RoomState; cards?: { date: string; word: string; crewName: string }; name: string; players: Player[]; team: 'pink' | 'cyan' }) {
  return (
    <article className={`team-card team-${team}`}>
      <span>{name}</span>
      <strong>{crewTotalText(state, team)}</strong>
      {leaderName(state, team) && <small className="leader-line">★ Chef du crew : {leaderName(state, team)}</small>}
      {cards ? (
        <div className="team-id-cards">
          {players.map((player) => (
            <PlayerIdCard
              avatar={player.avatar}
              compact
              crew={{ word: cards.word, name: cards.crewName, team }}
              date={cards.date}
              key={player.id}
              nickname={player.nickname}
              playerId={player.id}
            />
          ))}
        </div>
      ) : (
        <div>
          {players.map((player) => (
            <div className="team-player" key={player.id}>
              <PlayerAvatar avatar={player.avatar} size="small" />
              <span>{player.nickname}</span>
            </div>
          ))}
        </div>
      )}
    </article>
  )
}

function PlayerDock({ crewWordText, date, players, teamNames }: { crewWordText: string; date: string; players: Player[]; teamNames: { pink: string; cyan: string } }) {
  return (
    <section className="player-dock player-id-dock">
      <div className="player-dock-heading">
        <div>
          <span>VICE COUNTY REGISTRY</span>
          <small>Les cartes apparaissent dès validation.</small>
        </div>
        <strong>{players.length}/8</strong>
      </div>
      <div className="player-id-grid">
        <AnimatePresence mode="popLayout">
          {players.map((player) => (
            <motion.div
              className="player-id-entry"
              key={player.id}
              layout
              initial={{ opacity: 0, y: 28, rotate: -2, scale: 0.92 }}
              animate={{ opacity: player.connected ? 1 : 0.55, y: 0, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            >
              <PlayerIdCard
                avatar={player.avatar}
                crew={player.team ? { word: crewWordText, name: teamNames[player.team], team: player.team } : null}
                compact
                connected={player.connected}
                date={date}
                nickname={player.nickname}
                playerId={player.id}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        {Array.from({ length: Math.max(0, 8 - players.length) }).map((_, index) => (
          <div className="player-id-empty" key={`empty-${index}`}>
            <span>{String(players.length + index + 1).padStart(2, '0')}</span>
            <b>EN ATTENTE</b>
          </div>
        ))}
      </div>
    </section>
  )
}
