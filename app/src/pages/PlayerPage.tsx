import { useEffect, useRef, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Check, Lock, Trophy, X } from 'lucide-react'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import {
  AVATARS,
  type AnswerResult,
  type AvatarId,
  type JoinResult,
  type Player,
  type RoomState,
} from '../types'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'

const PLAYER_ID_KEY = 'vice-city-baby-player-id'
const RESUME_TOKEN_KEY = 'vice-city-baby-resume-token'
const optionLetters = ['A', 'B', 'C', 'D']

export function PlayerPage() {
  const { socket, state, connected } = useRoom()
  const [nickname, setNickname] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [avatar, setAvatar] = useState<AvatarId>('sunset')
  const [playerId, setPlayerId] = useState(() => localStorage.getItem(PLAYER_ID_KEY) ?? '')
  const [resumeToken, setResumeToken] = useState(
    () => localStorage.getItem(RESUME_TOKEN_KEY) ?? '',
  )
  const [sessionSocketId, setSessionSocketId] = useState('')
  const [resumeAttempt, setResumeAttempt] = useState(0)
  const [error, setError] = useState('')
  const [joining, setJoining] = useState(false)
  const [answerPendingKey, setAnswerPendingKey] = useState('')
  const [answerError, setAnswerError] = useState<{ key: string; message: string } | null>(null)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({})
  const resuming = useRef(false)

  const player = state.players.find((candidate) => candidate.id === playerId)
  const effectiveRoomCode = roomCode || state.roomCode
  const questionId = state.quiz.question?.id
  const currentAnswerKey = questionId ? answerKey(state.quiz.runId, questionId) : ''
  const currentAnswerError = answerError?.key === currentAnswerKey ? answerError.message : ''

  useEffect(() => {
    if (!connected || resuming.current || !player || sessionSocketId === socket.id) return
    if (!resumeToken) return

    resuming.current = true
    socket.timeout(3_000).emit(
      'player:join',
      {
        roomCode: state.roomCode,
        nickname: player.nickname,
        avatar: player.avatar,
        playerId: player.id,
        resumeToken,
      },
      (timeoutError: Error | null, result?: JoinResult) => {
        resuming.current = false
        if (timeoutError || !result) {
          setResumeAttempt((attempt) => attempt + 1)
          return
        }
        if (!result.ok) {
          clearStoredSession()
          setPlayerId('')
          setResumeToken('')
          setError(result.error)
          return
        }
        setError('')
        restoreCurrentAnswer(result)
        setSessionSocketId(socket.id ?? '')
      },
    )
  }, [connected, player, resumeAttempt, resumeToken, sessionSocketId, socket, state.roomCode])

  function saveSession(result: Extract<JoinResult, { ok: true }>) {
    localStorage.setItem(PLAYER_ID_KEY, result.playerId)
    localStorage.setItem(RESUME_TOKEN_KEY, result.resumeToken)
    setPlayerId(result.playerId)
    setResumeToken(result.resumeToken)
  }

  function restoreCurrentAnswer(result: Extract<JoinResult, { ok: true }>) {
    saveSession(result)
    if (!result.currentAnswer) return
    const key = answerKey(result.state.quiz.runId, result.currentAnswer.questionId)
    setSelectedAnswers((answers) => ({
      ...answers,
      [key]: result.currentAnswer!.optionIndex,
    }))
  }

  function join(event: FormEvent) {
    event.preventDefault()
    setError('')
    setJoining(true)

    socket.emit(
      'player:join',
      {
        roomCode: effectiveRoomCode,
        nickname,
        avatar,
        playerId: playerId || undefined,
        resumeToken: resumeToken || undefined,
      },
      (result: JoinResult) => {
        setJoining(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        restoreCurrentAnswer(result)
        setSessionSocketId(socket.id ?? '')
      },
    )
  }

  function answer(question: string, optionIndex: number) {
    const key = answerKey(state.quiz.runId, question)
    if (selectedAnswers[key] !== undefined || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:quiz-answer',
      optionIndex,
      (timeoutError: Error | null, result?: AnswerResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) {
          setAnswerError({ key, message: result.error })
          return
        }
        setSelectedAnswers((answers) => ({
          ...answers,
          [key]: result.optionIndex,
        }))
      },
    )
  }

  if (player && resumeToken && (!connected || sessionSocketId !== socket.id)) {
    return <ConnectingPhone connected={connected} />
  }

  if (player && resumeToken && connected && sessionSocketId === socket.id) {
    return (
      <PlayerExperience
        answerPending={answerPendingKey === currentAnswerKey}
        connected={connected}
        error={currentAnswerError}
        onAnswer={answer}
        player={player}
        selectedAnswers={selectedAnswers}
        state={state}
      />
    )
  }

  return (
    <main className="phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="GAME NIGHT" />

      <motion.form
        className="join-form glass-panel"
        onSubmit={join}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <p className="eyebrow">1 JANVIER 2027</p>
        <h1>Entre dans<br />la ville.</h1>

        <label>
          <span>TON PRÉNOM</span>
          <input
            autoComplete="nickname"
            maxLength={24}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Ex: Rayan"
            required
            value={nickname}
          />
        </label>

        <fieldset>
          <legend>TON STYLE</legend>
          <div className="avatar-grid">
            {AVATARS.map((option) => (
              <button
                aria-label={option.label}
                aria-pressed={avatar === option.id}
                className={avatar === option.id ? 'selected' : ''}
                key={option.id}
                onClick={() => setAvatar(option.id)}
                type="button"
              >
                <PlayerAvatar avatar={option.id} size="medium" />
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          <span>CODE DE LA SALLE</span>
          <input
            autoCapitalize="characters"
            maxLength={8}
            onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
            placeholder="VICE27"
            required
            value={effectiveRoomCode}
          />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button className="primary-button" disabled={!connected || joining} type="submit">
          {joining ? 'CONNEXION…' : 'REJOINDRE LA PARTIE'}
        </button>
      </motion.form>
    </main>
  )
}

function PlayerExperience({
  answerPending,
  connected,
  error,
  onAnswer,
  player,
  selectedAnswers,
  state,
}: {
  answerPending: boolean
  connected: boolean
  error: string
  onAnswer: (questionId: string, optionIndex: number) => void
  player: Player
  selectedAnswers: Record<string, number>
  state: RoomState
}) {
  const quiz = state.quiz

  if ((quiz.status === 'question' || quiz.status === 'reveal') && quiz.question) {
    const selectedIndex = selectedAnswers[answerKey(quiz.runId, quiz.question.id)]
    return (
      <QuizPhone
        answerPending={answerPending}
        connected={connected}
        error={error}
        onAnswer={(optionIndex) => onAnswer(quiz.question!.id, optionIndex)}
        player={player}
        selectedIndex={selectedIndex}
        state={state}
      />
    )
  }

  if (quiz.status === 'leaderboard') {
    const rank = quiz.ranking.indexOf(player.id) + 1
    return <LeaderboardPhone connected={connected} player={player} rank={rank} />
  }

  if (quiz.status === 'teams') {
    const teamScore = state.players
      .filter((candidate) => candidate.team === player.team)
      .reduce((total, candidate) => total + candidate.teamScore, 0)
    return <TeamPhone connected={connected} player={player} teamScore={teamScore} />
  }

  return <WaitingPhone connected={connected} player={player} />
}

function QuizPhone({
  answerPending,
  connected,
  error,
  onAnswer,
  player,
  selectedIndex,
  state,
}: {
  answerPending: boolean
  connected: boolean
  error: string
  onAnswer: (optionIndex: number) => void
  player: Player
  selectedIndex: number | undefined
  state: RoomState
}) {
  const quiz = state.quiz
  const isQuestion = quiz.status === 'question'
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    isQuestion,
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const locked = selectedIndex !== undefined || answerPending || !isQuestion || remainingMs === 0

  if (!quiz.question) return null

  const answerStatus = quiz.status === 'reveal'
    ? selectedIndex === quiz.correctIndex
      ? 'Bonne réponse.'
      : selectedIndex === undefined
        ? 'Aucune réponse.'
        : 'Mauvaise réponse.'
    : answerPending
      ? 'Envoi en cours.'
      : selectedIndex !== undefined
        ? 'Réponse envoyée.'
        : 'Choisis une réponse.'

  return (
    <main className="phone-page quiz-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`QUESTION ${quiz.questionIndex + 1}/${quiz.totalQuestions}`} />
      <section className="phone-quiz-card glass-panel">
        <div
          aria-label={quiz.status === 'reveal' ? 'Réponse révélée' : `${seconds} secondes restantes`}
          className={`phone-timer ${quiz.status === 'reveal' ? 'timer-reveal' : ''}`}
          role="timer"
        >
          {quiz.status === 'reveal' ? <Check aria-hidden="true" /> : seconds}
        </div>
        <h1>{quiz.question.prompt}</h1>
        <div className="phone-options">
          {quiz.question.options.map((option, index) => {
            const selected = selectedIndex === index
            const correct = quiz.status === 'reveal' && quiz.correctIndex === index
            const wrongSelection = quiz.status === 'reveal' && selected && !correct
            return (
              <button
                aria-pressed={selected}
                className={`${selected ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrongSelection ? 'wrong' : ''}`}
                disabled={locked}
                key={option}
                onClick={() => onAnswer(index)}
                type="button"
              >
                <span>{optionLetters[index]}</span>
                <strong>{option}</strong>
                {correct && <Check aria-hidden="true" />}
                {wrongSelection && <X aria-hidden="true" />}
                {correct && <span className="sr-only">Bonne réponse</span>}
                {wrongSelection && <span className="sr-only">Ta réponse est incorrecte</span>}
              </button>
            )
          })}
        </div>
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer" aria-live="polite">
          <span>{player.quizScore} PTS</span>
          <span>{selectedIndex !== undefined && quiz.status !== 'reveal' ? <Lock size={14} aria-hidden="true" /> : null}{answerStatus}</span>
        </div>
      </section>
    </main>
  )
}

function ConnectingPhone({ connected }: { connected: boolean }) {
  return (
    <main className="phone-page phone-waiting">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="VICE CITY BABY" />
      <section className="waiting-card glass-panel">
        <p className="eyebrow">RECONNEXION</p>
        <h1>Un instant…</h1>
        <div className="pulse-line"><span /></div>
      </section>
    </main>
  )
}

function WaitingPhone({ connected, player }: { connected: boolean; player: Player }) {
  return (
    <main className="phone-page phone-waiting">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="VICE CITY BABY" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <PlayerAvatar avatar={player.avatar} size="large" />
        <p className="eyebrow">BIENVENUE À VICE CITY</p>
        <h1>{player.nickname}</h1>
        <p className="waiting-message">Regarde le grand écran.<br />Le jeu va bientôt commencer.</p>
        <div className="pulse-line"><span /></div>
      </motion.section>
    </main>
  )
}

function LeaderboardPhone({ connected, player, rank }: { connected: boolean; player: Player; rank: number }) {
  return (
    <main className="phone-page phone-waiting">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="QUIZ TERMINÉ" />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} />
        <p className="eyebrow">CLASSEMENT INDIVIDUEL</p>
        <h1>#{rank}</h1>
        <strong className="result-score">{player.quizScore} POINTS</strong>
        <p className="waiting-message">Les équipes vont être formées.</p>
      </motion.section>
    </main>
  )
}

function TeamPhone({ connected, player, teamScore }: { connected: boolean; player: Player; teamScore: number }) {
  const isPink = player.team === 'pink'
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="ÉQUIPES FORMÉES" />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, rotate: -2, scale: 0.92 }} animate={{ opacity: 1, rotate: 0, scale: 1 }}>
        <PlayerAvatar avatar={player.avatar} size="large" />
        <p className="eyebrow">TU REJOINS</p>
        <h1>ÉQUIPE<br />{isPink ? 'VICE' : 'CITY'}</h1>
        <strong className="result-score">SCORE {teamScore}</strong>
        <p className="waiting-message">Tous tes prochains points seront pour ton équipe.</p>
      </motion.section>
    </main>
  )
}

function PhoneTopbar({ connected, label }: { connected: boolean; label: string }) {
  return (
    <div className="phone-topbar">
      <span className="mini-mark">{label}</span>
      <span className={`connection-dot ${connected ? 'is-live' : ''}`} aria-hidden="true" />
      <span className="sr-only">{connected ? 'Connecté' : 'Déconnecté'}</span>
    </div>
  )
}

function answerKey(runId: string | null, questionId: string): string {
  return `${runId ?? 'no-run'}:${questionId}`
}

function clearStoredSession() {
  localStorage.removeItem(PLAYER_ID_KEY)
  localStorage.removeItem(RESUME_TOKEN_KEY)
}
