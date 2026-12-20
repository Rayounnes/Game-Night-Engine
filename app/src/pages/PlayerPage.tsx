import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { ArrowLeftRight, BellRing, Bomb, BriefcaseBusiness, CarFront, Check, Coins, Fingerprint, Flame, Headphones, KeyRound, Lock, LockKeyhole, LockKeyholeOpen, Radio, ScanFace, ScanSearch, Shuffle, ThumbsDown, Trophy, Vault, X } from 'lucide-react'
import { EmojiClueIcons } from '../components/EmojiClueIcons'
import { LookAtTv } from '../components/LookAtTv'
import { PhoneTimer } from '../components/PhoneTimer'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { PlayerIdCard } from '../components/PlayerIdCard'
import { VicePriceIcon } from '../components/VicePriceIcon'
import { formatPrice } from '../formatPrice'
import {
  AVATARS,
  type AnswerResult,
  type AvatarId,
  type BarChoice,
  type BarVoteResult,
  type BuzzerBuzzResult,
  type FocusBuzzResult,
  type JoinResult,
  type MostWantedAnswerResult,
  type Player,
  type AlibiAnswerResult,
  type BuyInBetResult,
  type RoomState,
  type SafeCodeResult,
  type StreetAnswerResult,
  type SwitchBagContent,
  type SwitchChoice,
  type SwitchChoiceResult,
  type ViceFmAnswerResult,
  type VicePriceGuessResult,
} from '../types'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'

const PLAYER_ID_KEY = 'vice-city-baby-player-id'
const RESUME_TOKEN_KEY = 'vice-city-baby-resume-token'
const STREET_DRAFTS_KEY = 'vice-city-baby-street-drafts'
const PRICE_DRAFTS_KEY = 'vice-city-baby-price-drafts'
const WANTED_DRAFTS_KEY = 'vice-city-baby-wanted-drafts'
const FM_DRAFTS_KEY = 'vice-city-baby-fm-drafts'
const optionLetters = ['A', 'B', 'C', 'D']

export function PlayerPage() {
  const { socket, state, connected } = useRoom('player')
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
  const [streetAnswers, setStreetAnswers] = useState<Record<string, string>>({})
  const [streetDrafts, setStreetDrafts] = useState<Record<string, string>>(
    () => readDrafts(STREET_DRAFTS_KEY),
  )
  const [priceGuesses, setPriceGuesses] = useState<Record<string, string>>({})
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>(
    () => readDrafts(PRICE_DRAFTS_KEY),
  )
  const [barVotes, setBarVotes] = useState<Record<string, BarChoice>>({})
  const [wantedAnswers, setWantedAnswers] = useState<Record<string, string>>({})
  const [wantedDrafts, setWantedDrafts] = useState<Record<string, string>>(
    () => readDrafts(WANTED_DRAFTS_KEY),
  )
  const [fmAnswers, setFmAnswers] = useState<Record<string, string>>({})
  const [fmDrafts, setFmDrafts] = useState<Record<string, string>>(
    () => readDrafts(FM_DRAFTS_KEY),
  )
  const [heistSecret, setHeistSecret] = useState<string | null>(null)
  const [switchBag, setSwitchBag] = useState<SwitchBagContent | null>(null)
  const [safeClues, setSafeClues] = useState<string[] | null>(null)
  const [buyInBet, setBuyInBet] = useState<number | null>(null)
  const resuming = useRef(false)

  useEffect(() => {
    const onHeistSecret = (secret: unknown) => {
      setHeistSecret(typeof secret === 'string' ? secret : null)
    }
    const onSwitchBag = (bag: unknown) => {
      setSwitchBag(bag === 'money' || bag === 'empty' ? bag : null)
    }
    socket.on('player:heist-secret', onHeistSecret)
    const onSafeClues = (clues: unknown) => {
      setSafeClues(Array.isArray(clues) && clues.every((clue) => typeof clue === 'string') ? clues : null)
    }
    socket.on('player:switch-bag', onSwitchBag)
    const onBuyInBet = (amount: unknown) => {
      setBuyInBet(typeof amount === 'number' ? amount : null)
    }
    socket.on('player:safe-clues', onSafeClues)
    socket.on('player:buyin-bet', onBuyInBet)
    return () => {
      socket.off('player:heist-secret', onHeistSecret)
      socket.off('player:switch-bag', onSwitchBag)
      socket.off('player:safe-clues', onSafeClues)
      socket.off('player:buyin-bet', onBuyInBet)
    }
  }, [socket])

  const player = state.players.find((candidate) => candidate.id === playerId)
  const effectiveRoomCode = roomCode || state.roomCode
  const questionId = state.quiz.question?.id
  const quizAnswerKey = questionId ? answerKey(state.quiz.runId, questionId) : ''
  const streetRoundId = state.streetScramble.round?.id
  const currentStreetAnswerKey = streetRoundId
    ? streetAnswerKey(state.streetScramble.runId, streetRoundId)
    : ''
  const priceRoundId = state.vicePrice.round?.id
  const currentPriceGuessKey = priceRoundId
    ? priceGuessKey(state.vicePrice.runId, priceRoundId)
    : ''
  const barRoundId = state.barOuPasBar.round?.id
  const currentBarVoteKey = barRoundId
    ? barVoteKey(state.barOuPasBar.runId, barRoundId)
    : ''
  const wantedRoundId = state.mostWanted.round?.id
  const currentWantedAnswerKey = wantedRoundId
    ? wantedAnswerKey(state.mostWanted.runId, wantedRoundId)
    : ''
  const fmRoundId = state.viceFm.round?.id
  const currentFmAnswerKey = fmRoundId
    ? fmAnswerKey(state.viceFm.runId, fmRoundId)
    : ''
  const focusRoundId = state.focus.round?.id
  const currentFocusBuzzKey = focusRoundId
    ? focusBuzzKey(state.focus.runId, focusRoundId)
    : ''
  const currentSwitchChoiceKey = state.theSwitch.status === 'decision' ? `switch-${state.theSwitch.runId}-${state.theSwitch.roundIndex}` : ''
  const currentBuzzerKey = state.buzzer.runId ? `buzzer-${state.buzzer.runId}` : ''
  const currentAnswerKey =
    currentBuzzerKey || currentSwitchChoiceKey || currentFmAnswerKey || currentFocusBuzzKey || currentWantedAnswerKey || currentBarVoteKey || currentPriceGuessKey || currentStreetAnswerKey || quizAnswerKey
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
    if (result.currentAnswer) {
      const key = answerKey(result.state.quiz.runId, result.currentAnswer.questionId)
      setSelectedAnswers((answers) => ({
        ...answers,
        [key]: result.currentAnswer!.optionIndex,
      }))
    }
    if (result.currentStreetAnswer) {
      const key = streetAnswerKey(
        result.state.streetScramble.runId,
        result.currentStreetAnswer.roundId,
      )
      setStreetAnswers((answers) => ({
        ...answers,
        [key]: result.currentStreetAnswer!.answer,
      }))
    }
    if (result.currentVicePriceGuess) {
      const key = priceGuessKey(
        result.state.vicePrice.runId,
        result.currentVicePriceGuess.roundId,
      )
      setPriceGuesses((guesses) => ({
        ...guesses,
        [key]: result.currentVicePriceGuess!.guess,
      }))
    }
    if (result.currentBarVote) {
      const key = barVoteKey(
        result.state.barOuPasBar.runId,
        result.currentBarVote.roundId,
      )
      setBarVotes((votes) => ({
        ...votes,
        [key]: result.currentBarVote!.choice,
      }))
    }
    if (result.currentMostWantedAnswer) {
      const key = wantedAnswerKey(
        result.state.mostWanted.runId,
        result.currentMostWantedAnswer.roundId,
      )
      setWantedAnswers((answers) => ({
        ...answers,
        [key]: result.currentMostWantedAnswer!.answer,
      }))
    }
    setHeistSecret(result.currentHeistSecret)
    setSwitchBag(result.currentSwitchBag)
    setSafeClues(result.currentSafeClues)
    setBuyInBet(result.currentBuyInBet)
    if (result.currentViceFmAnswer) {
      const key = fmAnswerKey(
        result.state.viceFm.runId,
        result.currentViceFmAnswer.roundId,
      )
      setFmAnswers((answers) => ({
        ...answers,
        [key]: result.currentViceFmAnswer!.answer,
      }))
    }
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

  function answerStreet(roundId: string, answerValue: string) {
    const key = streetAnswerKey(state.streetScramble.runId, roundId)
    if (streetAnswers[key] !== undefined || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:street-answer',
      answerValue,
      (timeoutError: Error | null, result?: StreetAnswerResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) {
          setAnswerError({ key, message: result.error })
          return
        }
        setStreetAnswers((answers) => ({
          ...answers,
          [key]: result.answer,
        }))
      },
    )
  }

  function guessPrice(roundId: string, guessValue: string) {
    const key = priceGuessKey(state.vicePrice.runId, roundId)
    if (priceGuesses[key] !== undefined || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:price-guess',
      guessValue,
      (timeoutError: Error | null, result?: VicePriceGuessResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) {
          setAnswerError({ key, message: result.error })
          return
        }
        setPriceGuesses((guesses) => ({
          ...guesses,
          [key]: result.guess,
        }))
      },
    )
  }

  function voteBar(roundId: string, choice: BarChoice) {
    const key = barVoteKey(state.barOuPasBar.runId, roundId)
    if (barVotes[key] !== undefined || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:bar-vote',
      choice,
      (timeoutError: Error | null, result?: BarVoteResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) {
          setAnswerError({ key, message: result.error })
          return
        }
        setBarVotes((votes) => ({ ...votes, [key]: result.choice }))
      },
    )
  }

  function buzz() {
    const key = currentBuzzerKey
    if (!key || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:buzzer-buzz',
      (timeoutError: Error | null, result?: BuzzerBuzzResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) setAnswerError({ key, message: result.error })
      },
    )
  }

  function buzzFocus(roundId: string) {
    const key = focusBuzzKey(state.focus.runId, roundId)
    if (answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:focus-buzz',
      (timeoutError: Error | null, result?: FocusBuzzResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) setAnswerError({ key, message: result.error })
      },
    )
  }

  function answerWanted(roundId: string, answerValue: string) {
    const key = wantedAnswerKey(state.mostWanted.runId, roundId)
    if (wantedAnswers[key] !== undefined || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:wanted-answer',
      answerValue,
      (timeoutError: Error | null, result?: MostWantedAnswerResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) {
          setAnswerError({ key, message: result.error })
          return
        }
        setWantedAnswers((answers) => ({
          ...answers,
          [key]: result.answer,
        }))
      },
    )
  }

  function sendBuyInBet(amount: number): Promise<BuyInBetResult | null> {
    return new Promise((resolve) => {
      socket.timeout(3_000).emit(
        'player:buyin-bet',
        amount,
        (timeoutError: Error | null, result?: BuyInBetResult) => {
          resolve(timeoutError || !result ? null : result)
        },
      )
    })
  }

  function sendAlibiAnswer(answer: string): Promise<AlibiAnswerResult | null> {
    return new Promise((resolve) => {
      socket.timeout(3_000).emit(
        'player:alibi-answer',
        answer,
        (timeoutError: Error | null, result?: AlibiAnswerResult) => {
          resolve(timeoutError || !result ? null : result)
        },
      )
    })
  }

  function sendSafeCode(code: string): Promise<SafeCodeResult | null> {
    return new Promise((resolve) => {
      socket.timeout(3_000).emit(
        'player:safe-code',
        code,
        (timeoutError: Error | null, result?: SafeCodeResult) => {
          resolve(timeoutError || !result ? null : result)
        },
      )
    })
  }

  function chooseSwitch(choice: SwitchChoice) {
    const key = `switch-${state.theSwitch.runId}-${state.theSwitch.roundIndex}`
    if (answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:switch-choice',
      choice,
      (timeoutError: Error | null, result?: SwitchChoiceResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) setAnswerError({ key, message: result.error })
      },
    )
  }

  function answerViceFm(roundId: string, answerValue: string) {
    const key = fmAnswerKey(state.viceFm.runId, roundId)
    if (fmAnswers[key] !== undefined || answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    socket.timeout(3_000).emit(
      'player:fm-answer',
      answerValue,
      (timeoutError: Error | null, result?: ViceFmAnswerResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) {
          setAnswerError({ key, message: result.error })
          return
        }
        setFmAnswers((answers) => ({
          ...answers,
          [key]: result.answer,
        }))
      },
    )
  }

  function updateStreetDraft(key: string, draft: string) {
    setStreetDrafts((drafts) => storeDraft(drafts, key, draft, STREET_DRAFTS_KEY))
  }

  function updatePriceDraft(key: string, draft: string) {
    setPriceDrafts((drafts) => storeDraft(drafts, key, draft, PRICE_DRAFTS_KEY))
  }

  function updateWantedDraft(key: string, draft: string) {
    setWantedDrafts((drafts) => storeDraft(drafts, key, draft, WANTED_DRAFTS_KEY))
  }

  function updateFmDraft(key: string, draft: string) {
    setFmDrafts((drafts) => storeDraft(drafts, key, draft, FM_DRAFTS_KEY))
  }

  if (player && resumeToken && (!connected || sessionSocketId !== socket.id)) {
    return <ConnectingPhone connected={connected} title={state.settings.event.title} />
  }

  if (player && resumeToken && connected && sessionSocketId === socket.id) {
    return (
      <PlayerExperience
        answerPending={answerPendingKey === currentAnswerKey}
        barVotes={barVotes}
        connected={connected}
        error={currentAnswerError}
        fmAnswers={fmAnswers}
        fmDrafts={fmDrafts}
        heistSecret={heistSecret}
        onAnswer={answer}
        onBarVote={voteBar}
        onBuzzerBuzz={buzz}
        onFocusBuzz={buzzFocus}
        onFmAnswer={answerViceFm}
        onFmDraftChange={updateFmDraft}
        onPriceDraftChange={updatePriceDraft}
        onPriceGuess={guessPrice}
        onStreetAnswer={answerStreet}
        onStreetDraftChange={updateStreetDraft}
        buyInBet={buyInBet}
        onAlibiAnswer={sendAlibiAnswer}
        onBuyInBet={sendBuyInBet}
        onSafeCode={sendSafeCode}
        onSwitchChoice={chooseSwitch}
        safeClues={safeClues}
        onWantedAnswer={answerWanted}
        onWantedDraftChange={updateWantedDraft}
        player={player}
        priceDrafts={priceDrafts}
        priceGuesses={priceGuesses}
        selectedAnswers={selectedAnswers}
        state={state}
        switchBag={switchBag}
        streetAnswers={streetAnswers}
        streetDrafts={streetDrafts}
        wantedAnswers={wantedAnswers}
        wantedDrafts={wantedDrafts}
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
        <div className="profile-create-heading">
          <p className="eyebrow">VICE COUNTY ID OFFICE</p>
          <h1>Crée ton ID</h1>
          <p>Choisis ton nom et ton portrait.</p>
        </div>

        <PlayerIdCard
          avatar={avatar}
          connected={connected}
          date={state.settings.event.date}
          nickname={nickname}
        />

        <div className="profile-fields">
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
            <legend>TON PORTRAIT</legend>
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
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <button className="primary-button" disabled={!connected || joining} type="submit">
          {joining ? 'CRÉATION…' : 'VALIDER MON PROFIL'}
        </button>
      </motion.form>
    </main>
  )
}

function PlayerExperience({
  answerPending,
  barVotes,
  connected,
  error,
  fmAnswers,
  fmDrafts,
  heistSecret,
  onAnswer,
  onBarVote,
  onBuzzerBuzz,
  onFmAnswer,
  onFmDraftChange,
  onFocusBuzz,
  onPriceDraftChange,
  onPriceGuess,
  onStreetAnswer,
  onStreetDraftChange,
  buyInBet,
  onAlibiAnswer,
  onBuyInBet,
  onSafeCode,
  onSwitchChoice,
  onWantedAnswer,
  onWantedDraftChange,
  player,
  priceDrafts,
  priceGuesses,
  safeClues,
  selectedAnswers,
  state,
  switchBag,
  streetAnswers,
  streetDrafts,
  wantedAnswers,
  wantedDrafts,
}: {
  answerPending: boolean
  barVotes: Record<string, BarChoice>
  connected: boolean
  error: string
  fmAnswers: Record<string, string>
  fmDrafts: Record<string, string>
  heistSecret: string | null
  onAnswer: (questionId: string, optionIndex: number) => void
  onBarVote: (roundId: string, choice: BarChoice) => void
  onBuzzerBuzz: () => void
  onFmAnswer: (roundId: string, answer: string) => void
  onFmDraftChange: (key: string, draft: string) => void
  onFocusBuzz: (roundId: string) => void
  onPriceDraftChange: (key: string, draft: string) => void
  onPriceGuess: (roundId: string, guess: string) => void
  onStreetAnswer: (roundId: string, answer: string) => void
  onStreetDraftChange: (key: string, draft: string) => void
  buyInBet: number | null
  onAlibiAnswer: (answer: string) => Promise<AlibiAnswerResult | null>
  onBuyInBet: (amount: number) => Promise<BuyInBetResult | null>
  onSafeCode: (code: string) => Promise<SafeCodeResult | null>
  onSwitchChoice: (choice: SwitchChoice) => void
  onWantedAnswer: (roundId: string, answer: string) => void
  onWantedDraftChange: (key: string, draft: string) => void
  player: Player
  priceDrafts: Record<string, string>
  priceGuesses: Record<string, string>
  safeClues: string[] | null
  selectedAnswers: Record<string, number>
  state: RoomState
  switchBag: SwitchBagContent | null
  streetAnswers: Record<string, string>
  streetDrafts: Record<string, string>
  wantedAnswers: Record<string, string>
  wantedDrafts: Record<string, string>
}) {
  const quiz = state.quiz
  const emojiGang = state.emojiGang
  const street = state.streetScramble
  const price = state.vicePrice
  const bar = state.barOuPasBar
  const wanted = state.mostWanted
  const focus = state.focus
  const heist = state.theHeist
  const switchGame = state.theSwitch
  const safe = state.safeCracker
  const dye = state.dyePack
  const alibi = state.alibi
  const buyIn = state.buyIn
  const fm = state.viceFm

  if (buyIn.status === 'payout' || buyIn.status === 'sealed') return <LookAtTv />

  if (buyIn.status === 'betting') {
    return (
      <BuyInPhone
        bet={buyInBet}
        connected={connected}
        key={`buyin-${buyIn.runId}`}
        onBet={onBuyInBet}
        player={player}
        state={state}
      />
    )
  }

  if (state.buzzer.status !== 'idle') {
    return (
      <BuzzerPhone
        answerPending={answerPending}
        connected={connected}
        error={error}
        onBuzz={onBuzzerBuzz}
        player={player}
        state={state}
      />
    )
  }

  if (alibi.status === 'transition') {
    return <AlibiTransitionPhone connected={connected} player={player} state={state} />
  }

  if (['setup', 'prep', 'question', 'compare', 'verdict', 'summary'].includes(alibi.status)) {
    return (
      <AlibiPhone
        connected={connected}
        key={`alibi-${alibi.runId}-${alibi.turnIndex}-${alibi.questionIndex}-${alibi.status === 'question' ? 'q' : 'p'}`}
        onSubmit={onAlibiAnswer}
        player={player}
        state={state}
      />
    )
  }

  if (alibi.status === 'scoreboard') {
    return <AlibiScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (dye.status === 'transition') {
    return <DyePackTransitionPhone connected={connected} player={player} state={state} />
  }

  if (dye.status === 'ready' || dye.status === 'live' || dye.status === 'boom') {
    return <DyePackPhone connected={connected} player={player} state={state} />
  }

  if (dye.status === 'scoreboard') {
    return <DyePackScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (safe.status === 'transition') {
    return <SafeCrackerTransitionPhone connected={connected} player={player} state={state} />
  }

  if (safe.status === 'round' || safe.status === 'reveal') {
    return (
      <SafeCrackerRoundPhone
        clues={safeClues}
        connected={connected}
        key={`safe-${safe.runId}-${safe.roundIndex}`}
        onSubmit={onSafeCode}
        player={player}
        state={state}
      />
    )
  }

  if (safe.status === 'scoreboard') {
    return <SafeCrackerScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (switchGame.status === 'transition') {
    return <TheSwitchTransitionPhone connected={connected} player={player} state={state} />
  }

  if (['setup', 'bluff', 'decision', 'result'].includes(switchGame.status)) {
    return (
      <TheSwitchRoundPhone
        answerPending={answerPending}
        bag={switchBag}
        connected={connected}
        error={error}
        onChoice={onSwitchChoice}
        player={player}
        state={state}
      />
    )
  }

  if (switchGame.status === 'scoreboard') {
    return <TheSwitchScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (fm.status === 'transition') {
    return <ViceFmTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((fm.status === 'round' || fm.status === 'reveal') && fm.round) {
    const key = fmAnswerKey(fm.runId, fm.round.id)
    return (
      <ViceFmRoundPhone
        answerPending={answerPending}
        connected={connected}
        draft={fmDrafts[key] ?? ''}
        error={error}
        key={fm.round.id}
        onAnswer={(answer) => onFmAnswer(fm.round!.id, answer)}
        onDraftChange={(draft) => onFmDraftChange(key, draft)}
        player={player}
        state={state}
        submittedAnswer={fmAnswers[key]}
      />
    )
  }

  if (fm.status === 'scoreboard') {
    return <ViceFmScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (state.finale.status === 'ready') return <LookAtTv />
  if (state.finale.status === 'winner') {
    return <FinaleWinnerPhone connected={connected} player={player} state={state} />
  }

  if (focus.status === 'transition') {
    return <FocusTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((focus.status === 'round' || focus.status === 'buzzed' || focus.status === 'reveal') && focus.round) {
    return (
      <FocusRoundPhone
        answerPending={answerPending}
        connected={connected}
        error={error}
        onBuzz={() => onFocusBuzz(focus.round!.id)}
        player={player}
        state={state}
      />
    )
  }

  if (focus.status === 'scoreboard') {
    return <FocusScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (heist.status === 'transition') {
    return <TheHeistTransitionPhone connected={connected} player={player} state={state} />
  }

  if (heist.status === 'setup') {
    return <TheHeistSetupPhone connected={connected} player={player} state={state} />
  }

  if (heist.status === 'turn') {
    return (
      <TheHeistTurnPhone
        connected={connected}
        player={player}
        secretWord={heistSecret}
        state={state}
      />
    )
  }

  if (heist.status === 'summary') {
    return <TheHeistSummaryPhone connected={connected} player={player} state={state} />
  }

  if (heist.status === 'scoreboard') {
    return <TheHeistScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (bar.status === 'transition') {
    return <BarTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((bar.status === 'round' || bar.status === 'reveal') && bar.round) {
    const key = barVoteKey(bar.runId, bar.round.id)
    return (
      <BarRoundPhone
        answerPending={answerPending}
        connected={connected}
        error={error}
        onVote={(choice) => onBarVote(bar.round!.id, choice)}
        player={player}
        selectedChoice={barVotes[key]}
        state={state}
      />
    )
  }

  if (bar.status === 'scoreboard') {
    return <BarScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (wanted.status === 'transition') {
    return <MostWantedTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((wanted.status === 'round' || wanted.status === 'reveal') && wanted.round) {
    const key = wantedAnswerKey(wanted.runId, wanted.round.id)
    return (
      <MostWantedPhone
        answerPending={answerPending}
        connected={connected}
        draft={wantedDrafts[key] ?? ''}
        error={error}
        key={wanted.round.id}
        onAnswer={(answer) => onWantedAnswer(wanted.round!.id, answer)}
        onDraftChange={(draft) => onWantedDraftChange(key, draft)}
        player={player}
        state={state}
        submittedAnswer={wantedAnswers[key]}
      />
    )
  }

  if (wanted.status === 'scoreboard') {
    return <MostWantedScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (price.status === 'transition') {
    return <VicePriceTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((price.status === 'round' || price.status === 'reveal') && price.round) {
    const key = priceGuessKey(price.runId, price.round.id)
    return (
      <VicePricePhone
        answerPending={answerPending}
        connected={connected}
        draft={priceDrafts[key] ?? ''}
        error={error}
        key={price.round.id}
        onDraftChange={(draft) => onPriceDraftChange(key, draft)}
        onGuess={(guess) => onPriceGuess(price.round!.id, guess)}
        player={player}
        state={state}
        submittedGuess={priceGuesses[key]}
      />
    )
  }

  if (price.status === 'scoreboard') {
    return <VicePriceScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (street.status === 'transition') {
    return <StreetTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((street.status === 'round' || street.status === 'reveal') && street.round) {
    const key = streetAnswerKey(street.runId, street.round.id)
    return (
      <StreetScramblePhone
        answerPending={answerPending}
        connected={connected}
        draft={streetDrafts[key] ?? ''}
        error={error}
        key={street.round.id}
        onAnswer={(answer) => onStreetAnswer(street.round!.id, answer)}
        onDraftChange={(draft) => onStreetDraftChange(key, draft)}
        player={player}
        state={state}
        submittedAnswer={streetAnswers[key]}
      />
    )
  }

  if (street.status === 'scoreboard') {
    return <StreetScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (emojiGang.status === 'transition') {
    return <EmojiTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((emojiGang.status === 'clue' || emojiGang.status === 'reveal') && emojiGang.clue) {
    return (
      <EmojiGangPhone
        connected={connected}
        key={emojiGang.clue.id}
        player={player}
        state={state}
      />
    )
  }

  if (emojiGang.status === 'scoreboard') {
    return <EmojiScoreboardPhone connected={connected} player={player} state={state} />
  }

  if (quiz.status === 'transition') {
    return <QuizTransitionPhone connected={connected} player={player} state={state} />
  }

  if ((quiz.status === 'question' || quiz.status === 'reveal') && quiz.question) {
    const selectedIndex = selectedAnswers[answerKey(quiz.runId, quiz.question.id)]
    return (
      <QuizPhone
        answerPending={answerPending}
        connected={connected}
        error={error}
        key={quiz.question.id}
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
    return <TeamPhone connected={connected} player={player} state={state} teamScore={teamScore} />
  }

  return <WaitingPhone connected={connected} player={player} state={state} />
}

function QuizTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const quiz = state.quiz
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    quiz.status === 'transition',
    state.serverNow,
  )
  const progress = quiz.durationMs ? remainingMs / quiz.durationMs : 0

  return (
    <main className="phone-page phone-waiting quiz-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={state.settings.gameNames.quiz.toUpperCase()} />
      <motion.section
        className="quiz-transition-phone-card"
        initial={{ opacity: 0, y: 24, scale: .96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 21 }}
      >
        <p className="eyebrow">PROCHAINE QUESTION</p>
        <motion.strong
          initial={{ opacity: 0, scale: .7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: .08, type: 'spring', stiffness: 260, damping: 18 }}
        >
          {String(quiz.questionIndex + 1).padStart(2, '0')}
        </motion.strong>
        <span>QUESTION</span>
        <div className="quiz-transition-track" aria-hidden="true">
          <i style={{ transform: `scaleX(${1 - progress})` }} />
        </div>
        <div className="quiz-transition-player">
          <PlayerAvatar avatar={player.avatar} size="small" />
          <b>{player.nickname}</b>
        </div>
      </motion.section>
    </main>
  )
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
  const progress = quiz.durationMs ? remainingMs / quiz.durationMs : 0
  const timerTone = isQuestion && seconds <= 5
    ? 'is-urgent'
    : isQuestion && seconds <= 10
      ? 'is-warning'
      : ''
  const locked = selectedIndex !== undefined || answerPending || !isQuestion || remainingMs === 0
  const waitingForReveal = isQuestion && (selectedIndex !== undefined || answerPending)

  if (!quiz.question) return null

  const answerStatus = quiz.status === 'reveal'
    ? selectedIndex === quiz.correctIndex
      ? 'Bonne réponse.'
      : selectedIndex === undefined
        ? 'Aucune réponse.'
        : 'Mauvaise réponse.'
    : answerPending
      ? 'Verrouillage…'
      : selectedIndex !== undefined
        ? 'Regarde l’écran.'
        : 'Choisis une réponse.'

  if (waitingForReveal) return <LookAtTv />

  return (
    <main className="phone-page quiz-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`QUESTION ${quiz.questionIndex + 1}/${quiz.totalQuestions}`} />
      <motion.section
        className="phone-quiz-card glass-panel"
        initial={{ opacity: 0, x: 34, filter: 'blur(8px)' }}
        animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
        transition={{ duration: .34, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          className="quiz-answer-stage"
          exit={{ opacity: 0, y: -18, filter: 'blur(6px)' }}
          initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
          key={quiz.status === 'reveal' ? 'reveal' : 'question'}
          transition={{ duration: .3, ease: [0.22, 1, 0.36, 1] }}
        >
              {quiz.status === 'question' && (
                <div
                  aria-label={`${seconds} secondes restantes`}
                  className={`phone-timer quiz-phone-timer ${timerTone}`}
                  role="timer"
                  style={{ '--timer-progress': progress } as CSSProperties}
                >
                  <strong>{seconds}</strong>
                  <i aria-hidden="true"><b style={{ transform: `scaleX(${progress})` }} /></i>
                </div>
              )}
              <h1>{quiz.question.prompt}</h1>
              <div className="phone-options">
                {quiz.question.options.map((option, index) => {
                  const selected = selectedIndex === index
                  const correct = quiz.status === 'reveal' && quiz.correctIndex === index
                  const wrongSelection = quiz.status === 'reveal' && selected && !correct
                  return (
                    <motion.button
                      animate={selected && quiz.status === 'question'
                        ? { scale: [1, .96, 1.025, 1] }
                        : wrongSelection
                          ? { x: [0, -7, 6, -4, 0] }
                          : { scale: 1, x: 0 }}
                      aria-pressed={selected}
                      className={`${selected ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrongSelection ? 'wrong' : ''}`}
                      disabled={locked}
                      key={option}
                      onClick={() => {
                        navigator.vibrate?.(35)
                        onAnswer(index)
                      }}
                      transition={{ duration: selected && quiz.status === 'question' ? .38 : .32 }}
                      type="button"
                      whileTap={{ scale: .965 }}
                    >
                      <span>{optionLetters[index]}</span>
                      <strong>{option}</strong>
                      {selected && quiz.status === 'question' && (
                        <motion.div
                          className="answer-locked-icon"
                          initial={{ opacity: 0, rotate: -20, scale: .4 }}
                          animate={{ opacity: 1, rotate: 0, scale: 1 }}
                        >
                          <Lock aria-hidden="true" />
                        </motion.div>
                      )}
                      {correct && <Check aria-hidden="true" />}
                      {wrongSelection && <X aria-hidden="true" />}
                      {correct && <span className="sr-only">Bonne réponse</span>}
                      {wrongSelection && <span className="sr-only">Ta réponse est incorrecte</span>}
                    </motion.button>
                  )
                })}
              </div>
        </motion.div>
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer" aria-live="polite">
          <span>{player.quizScore} PTS</span>
          <span>{selectedIndex !== undefined && quiz.status !== 'reveal' ? <Lock size={14} aria-hidden="true" /> : null}{answerStatus}</span>
        </div>
      </motion.section>
    </main>
  )
}

function TheSwitchTransitionPhone({ connected, state }: { connected: boolean; player: Player; state: RoomState }) {
  return (
    <main className="phone-page phone-waiting switch-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="DERNIER COUP" />
      <motion.section className="waiting-card switch-phone-card glass-panel" initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }}>
        <BriefcaseBusiness aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.switch.toUpperCase()}</p>
        <h1>Un sac contient $50K</h1>
        <p className="waiting-message">L’autre est vide. Prépare ton meilleur bluff.</p>
      </motion.section>
    </main>
  )
}

function TheSwitchRoundPhone({ answerPending, bag, connected, error, onChoice, player, state }: {
  answerPending: boolean
  bag: SwitchBagContent | null
  connected: boolean
  error: string
  onChoice: (choice: SwitchChoice) => void
  player: Player
  state: RoomState
}) {
  const game = state.theSwitch
  const insider = state.players.find((candidate) => candidate.id === game.insiderId)
  const decider = state.players.find((candidate) => candidate.id === game.deciderId)
  const moneyHolder = state.players.find((candidate) => candidate.id === game.moneyHolderId)
  const isInsider = player.id === game.insiderId
  const isDecider = player.id === game.deciderId
  const wonMoney = player.id === game.moneyHolderId
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'bluff', state.serverNow)

  let title = `Duel ${game.roundIndex + 1}/${game.totalRounds}`
  let message = 'Regarde le grand écran.'
  if (game.status === 'setup' || game.status === 'bluff') {
    if (isInsider) {
      title = bag === 'money' ? 'TON SAC CONTIENT $50K' : bag === 'empty' ? 'TON SAC EST VIDE' : 'OUVERTURE DU SAC…'
      message = game.status === 'bluff' ? 'Bluffe. Convaincs ton adversaire de garder ou d’échanger.' : 'Mémorise ton sac. Ne montre pas ton écran.'
    } else if (isDecider) {
      title = `${insider?.nickname ?? 'Ton adversaire'} connaît son sac`
      message = game.status === 'bluff' ? `Écoute son bluff. Décision dans ${Math.ceil(remainingMs / 1000)} secondes.` : 'Prépare-toi à écouter son bluff.'
    }
  } else if (game.status === 'decision') {
    title = isDecider ? 'À TOI DE CHOISIR' : `${decider?.nickname ?? 'Le décideur'} choisit`
    message = isDecider ? 'Garde les sacs en place ou échange-les.' : 'La décision arrive.'
  } else if (game.status === 'result') {
    title = wonMoney ? 'TU REPARS AVEC $50K' : `${moneyHolder?.nickname ?? 'Un joueur'} A LES $50K`
    message = wonMoney ? `+${game.pointsAwarded} points pour ton équipe.` : `Équipe ${game.winnerTeam ? state.settings.teams[game.winnerTeam].name : ''} : +${game.pointsAwarded} points.`
  }

  return (
    <main className={`phone-page phone-waiting switch-round-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`DUEL ${game.roundIndex + 1}/${game.totalRounds}`} />
      <motion.section className={`waiting-card switch-phone-card glass-panel ${wonMoney ? 'is-winner' : ''}`} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <div className={`switch-phone-bag ${isInsider && bag ? `bag-${bag}` : ''}`}>
          {wonMoney ? <Coins aria-hidden="true" /> : game.status === 'decision' && isDecider ? <ArrowLeftRight aria-hidden="true" /> : <BriefcaseBusiness aria-hidden="true" />}
        </div>
        <p className="eyebrow">{state.settings.gameNames.switch.toUpperCase()}</p>
        <h1>{title}</h1>
        <p className="waiting-message">{message}</p>
        {game.status === 'bluff' && (isInsider || isDecider) && <PhoneTimer durationMs={game.durationMs} remainingMs={remainingMs} />}
        {game.status === 'decision' && isDecider && (
          <div className="switch-choice-buttons">
            <button className="primary-button" disabled={answerPending} onClick={() => onChoice('keep')} type="button">GARDER</button>
            <button className="secondary-button" disabled={answerPending} onClick={() => onChoice('switch')} type="button">ÉCHANGER</button>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </motion.section>
    </main>
  )
}

function TheSwitchScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.switch.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.theSwitch.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function SafeCrackerTransitionPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const game = state.safeCracker
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'transition', state.serverNow)
  return (
    <main className="phone-page phone-waiting safe-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Vault size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.safe.toUpperCase()}</p>
        <h1>Ouvre<br />le coffre.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Ton indice reste secret. Parle avec ton équipe.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function SafeCrackerRoundPhone({ clues, connected, onSubmit, player, state }: {
  clues: string[] | null
  connected: boolean
  onSubmit: (code: string) => Promise<SafeCodeResult | null>
  player: Player
  state: RoomState
}) {
  const game = state.safeCracker
  const crew = player.team ? game.crews[player.team] : null
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [lookUp, setLookUp] = useState(false)
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'round', state.serverNow)
  const lockRemainingMs = useCountdown(
    crew?.lockedAt ?? null,
    game.lockoutMs,
    Boolean(crew?.lockedAt),
    state.serverNow,
  )
  const locked = Boolean(crew?.lockedAt) && lockRemainingMs > 0
  const open = Boolean(crew?.open)

  useEffect(() => {
    if (!open) return
    const timeout = window.setTimeout(() => setLookUp(true), 2_600)
    return () => window.clearTimeout(timeout)
  }, [open])

  if (!crew || !player.team || !crew.hasPlayers || lookUp || (game.status === 'reveal' && !open)) return <LookAtTv />

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked || pending || open || code.length !== 4) return
    setPending(true)
    setError('')
    const result = await onSubmit(code)
    setPending(false)
    setCode('')
    if (!result) setError('Connexion perdue. Réessaie.')
    else if (!result.ok) setError(result.error)
  }

  return (
    <main className={`phone-page quiz-phone-page safe-phone-page team-phone-${player.team}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`COFFRE ${game.roundIndex + 1}/${game.totalRounds}`} />
      <motion.form className="phone-quiz-card safe-phone-card glass-panel" onSubmit={submit} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        {!open && <PhoneTimer durationMs={game.durationMs} remainingMs={remainingMs} />}
        {open ? (
          <div className="safe-phone-open">
            <LockKeyholeOpen aria-hidden="true" />
            <h1>COFFRE OUVERT</h1>
          </div>
        ) : (
          <>
            <div className="safe-phone-clues">
              <span>{(clues?.length ?? 0) > 1 ? 'TES INDICES' : 'TON INDICE'}</span>
              {(clues ?? []).map((clue) => <p key={clue}>{clue}</p>)}
            </div>
            <input
              aria-label="Code du coffre"
              autoComplete="off"
              className="safe-code-input"
              disabled={locked || pending}
              inputMode="numeric"
              maxLength={4}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 4))}
              pattern="[0-9]*"
              placeholder="0000"
              value={code}
            />
            <p className={`safe-phone-status ${locked || error ? 'is-alarm' : ''}`} role="alert">
              {locked ? 'ALARME. Clavier bloqué.' : error}
            </p>
            <button className="primary-button" disabled={locked || pending || code.length !== 4} type="submit">
              {pending ? 'VÉRIFICATION…' : 'Ouvrir'}
            </button>
          </>
        )}
      </motion.form>
    </main>
  )
}

function SafeCrackerScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.safe.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.safeCracker.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function DyePackTransitionPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const game = state.dyePack
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'transition', state.serverNow)
  return (
    <main className="phone-page phone-waiting dye-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Bomb size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.dye.toUpperCase()}</p>
        <h1>Passe<br />le sac.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Il peut exploser à tout moment.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function DyePackPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const game = state.dyePack
  const holding = game.holderId === player.id && (game.status === 'ready' || game.status === 'live')
  if (!holding) return <LookAtTv />
  return (
    <main className={`phone-page quiz-phone-page team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`SAC ${game.roundIndex + 1}/${game.totalRounds}`} />
      <motion.section className="phone-quiz-card dye-phone-card glass-panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <div className={`dye-phone-bag ${game.status === 'live' ? 'is-live' : ''}`}><Bomb aria-hidden="true" /></div>
        <h1>À TOI</h1>
        <p className="dye-phone-theme">{game.theme}</p>
        <p className="waiting-message">{game.status === 'ready' ? 'Prépare-toi. Le sac part bientôt.' : 'Dis une réponse à voix haute. Vite.'}</p>
      </motion.section>
    </main>
  )
}

function DyePackScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.dye.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.dyePack.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function AlibiTransitionPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const game = state.alibi
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'transition', state.serverNow)
  return (
    <main className="phone-page phone-waiting alibi-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Fingerprint size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.alibi.toUpperCase()}</p>
        <h1>Une seule<br />version.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Deux suspects par tour. Les autres regardent.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function AlibiPhone({ connected, onSubmit, player, state }: {
  connected: boolean
  onSubmit: (answer: string) => Promise<AlibiAnswerResult | null>
  player: Player
  state: RoomState
}) {
  const game = state.alibi
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const timed = game.status === 'prep' || game.status === 'question'
  const remainingMs = useCountdown(game.startedAt, game.durationMs, timed, state.serverNow)
  const suspect = game.suspectIds.includes(player.id)
  const answered = game.answeredIds.includes(player.id)
  const showCard = suspect && (game.status === 'setup' || game.status === 'prep' || (game.status === 'question' && !answered))
  if (!showCard) return <LookAtTv />
  const partner = state.players.find((candidate) => candidate.id !== player.id && game.suspectIds.includes(candidate.id))
  const asking = game.status === 'question'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || !draft.trim()) return
    setPending(true)
    setError('')
    const result = await onSubmit(draft)
    setPending(false)
    if (!result) setError('Connexion perdue. Réessaie.')
    else if (!result.ok) setError(result.error)
  }

  return (
    <main className={`phone-page quiz-phone-page alibi-phone-page team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`TOUR ${game.turnIndex + 1}/${game.totalTurns}${asking ? ` · QUESTION ${game.questionIndex + 1}/${game.totalQuestions}` : ''}`} />
      <motion.form className="phone-quiz-card alibi-phone-card glass-panel" onSubmit={submit} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        {timed ? <PhoneTimer durationMs={game.durationMs} remainingMs={remainingMs} /> : <div className="alibi-phone-timer-spacer" />}
        <p className="eyebrow">TU ES SUSPECT AVEC {partner?.nickname.toUpperCase() ?? ''}</p>
        <h1>{asking ? game.question : game.scenario}</h1>
        {asking ? (
          <>
            <label className="emoji-answer-field">
              <span>TA RÉPONSE</span>
              <input autoComplete="off" disabled={pending} maxLength={60} onChange={(event) => setDraft(event.target.value)} placeholder="Ta version" value={draft} />
            </label>
            <p className="safe-phone-status is-alarm" role="alert">{error}</p>
            <button className="primary-button" disabled={pending || !draft.trim()} type="submit">{pending ? 'ENVOI…' : 'Envoyer'}</button>
          </>
        ) : (
          <p className="waiting-message">{game.status === 'prep' ? 'Mettez-vous d’accord. Les questions arrivent.' : 'Attends le début de la préparation.'}</p>
        )}
      </motion.form>
    </main>
  )
}

function AlibiScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.alibi.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.alibi.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function BuyInPhone({ bet, connected, onBet, player, state }: {
  bet: number | null
  connected: boolean
  onBet: (amount: number) => Promise<BuyInBetResult | null>
  player: Player
  state: RoomState
}) {
  const game = state.buyIn
  const team = player.team
  const isBanker = Boolean(team) && game.bankerIds[team!] === player.id
  const banker = team ? state.players.find((candidate) => candidate.id === game.bankerIds[team]) : undefined
  const cap = team ? game.caps[team] : 0
  const [amount, setAmount] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [lookUp, setLookUp] = useState(false)
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'betting', state.serverNow)
  const sealedAmount = bet
  useEffect(() => {
    if (sealedAmount === null) return
    const timeout = window.setTimeout(() => setLookUp(true), 2_600)
    return () => window.clearTimeout(timeout)
  }, [sealedAmount])

  if (!team || game.status !== 'betting' || lookUp) return <LookAtTv />
  const options = Array.from({ length: Math.floor(cap / game.step) + 1 }, (_, index) => index * game.step)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || !isBanker || sealedAmount !== null) return
    setPending(true)
    setError('')
    const result = await onBet(amount)
    setPending(false)
    if (!result) setError('Connexion perdue. Réessaie.')
    else if (!result.ok) setError(result.error)
  }

  return (
    <main className={`phone-page quiz-phone-page buyin-phone-page team-phone-${team}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={state.settings.gameNames.buyin.toUpperCase()} />
      <motion.form className="phone-quiz-card buyin-phone-card glass-panel" onSubmit={submit} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <PhoneTimer durationMs={game.durationMs} remainingMs={remainingMs} />
        <p className="eyebrow">MISE SUR {game.target.toUpperCase()}</p>
        {isBanker && sealedAmount === null && (
          <>
            <h1 className="buyin-amount">{amount}</h1>
            {options.length <= 9 ? (
              <div className="buyin-chips">
                {options.map((option) => (
                  <button aria-pressed={amount === option} className={amount === option ? 'is-selected' : ''} key={option} onClick={() => setAmount(option)} type="button">{option}</button>
                ))}
              </div>
            ) : (
              <input aria-label="Montant de la mise" className="buyin-range" max={cap} min={0} onChange={(event) => setAmount(Number(event.target.value))} step={game.step} type="range" value={amount} />
            )}
            <p className="safe-phone-status is-alarm" role="alert">{error}</p>
            <button className="primary-button" disabled={pending} type="submit">{pending ? 'ENVOI…' : 'Sceller la mise'}</button>
          </>
        )}
        {isBanker && sealedAmount !== null && (
          <div className="safe-phone-open">
            <Coins aria-hidden="true" />
            <h1>MISE SCELLÉE</h1>
            <p className="buyin-amount">{sealedAmount}</p>
          </div>
        )}
        {!isBanker && (
          <div className="safe-phone-open">
            <Coins aria-hidden="true" />
            <h1>{banker?.nickname ?? 'Ton banquier'} mise pour l’équipe</h1>
            <p className="waiting-message">Conseillez votre banquier.</p>
          </div>
        )}
      </motion.form>
    </main>
  )
}

function ViceFmTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const fm = state.viceFm
  const remainingMs = useCountdown(
    fm.startedAt,
    fm.durationMs,
    fm.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting fm-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="GRANDE FINALE" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Radio size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.fm.toUpperCase()}</p>
        <h1>Monte<br />le son.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Dix pistes. La finale vaut double.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function ViceFmRoundPhone({
  answerPending,
  connected,
  draft,
  error,
  onAnswer,
  onDraftChange,
  player,
  state,
  submittedAnswer,
}: {
  answerPending: boolean
  connected: boolean
  draft: string
  error: string
  onAnswer: (answer: string) => void
  onDraftChange: (draft: string) => void
  player: Player
  state: RoomState
  submittedAnswer: string | undefined
}) {
  const fm = state.viceFm
  const isRound = fm.status === 'round'
  const remainingMs = useCountdown(
    fm.startedAt,
    fm.durationMs,
    isRound,
    state.serverNow,
  )
  const result = fm.results.find((candidate) => candidate.playerId === player.id)
  const locked = Boolean(submittedAnswer) || answerPending || !isRound || remainingMs === 0
  const teamScore = getTeamScore(state.players, player)
  const correct = fm.status === 'reveal' && Boolean(result?.points)
  const missed = fm.status === 'reveal' && !submittedAnswer && !answerPending

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!locked && draft.trim()) onAnswer(draft)
  }

  return (
    <main className="phone-page quiz-phone-page fm-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`PISTE ${fm.roundIndex + 1}/${fm.totalRounds}`} />
      <motion.form
        className="phone-quiz-card fm-answer-card glass-panel"
        onSubmit={submit}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div
          aria-label={fm.status === 'reveal' ? 'Chanson révélée' : `${Math.ceil(remainingMs / 1000)} secondes restantes`}
          className={`phone-timer ${fm.status === 'reveal' ? 'timer-reveal' : ''}`}
          role="timer"
        >
          {fm.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
        <Headphones size={58} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.fm.toUpperCase()} · {fm.round?.modeLabel.toUpperCase()}</p>
        {fm.round?.multiplier === 2 && <span className="fm-phone-double">POINTS ×2</span>}
        <h1>
          {fm.status === 'reveal'
            ? fm.revealedTitle
            : fm.round?.clueText
              ? `« ${fm.round.clueText} »`
              : fm.round?.prompt}
        </h1>
        {fm.status === 'reveal' && <p className="fm-phone-artist">{fm.revealedArtist}</p>}

        <label className="emoji-answer-field">
          <span>TA RÉPONSE</span>
          <input
            autoCapitalize="words"
            autoComplete="off"
            disabled={locked}
            maxLength={80}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder="Titre ou artiste"
            value={submittedAnswer ?? draft}
          />
        </label>

        {fm.status === 'round' && (
          <button className="primary-button" disabled={locked || !draft.trim()} type="submit">
            {answerPending ? 'ENVOI…' : submittedAnswer ? 'RÉPONSE ENVOYÉE' : 'VALIDER'}
          </button>
        )}

        {fm.status === 'reveal' && (
          <div className={`emoji-phone-result ${correct ? 'is-correct' : missed ? 'is-missed' : 'is-wrong'}`} aria-live="polite">
            {correct ? <Check aria-hidden="true" /> : missed ? <Lock aria-hidden="true" /> : <X aria-hidden="true" />}
            <strong>
              {correct
                ? `Bonne réponse · +${result?.points}`
                : missed
                  ? 'Pas de réponse'
                  : 'Mauvaise réponse'}
            </strong>
          </div>
        )}

        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer">
          <span>ÉQUIPE {teamName(state, player.team)}</span>
          <span>{teamScore} PTS</span>
        </div>
      </motion.form>
    </main>
  )
}

function ViceFmScoreboardPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.fm.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">SCORES FINAUX</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Le gagnant arrive.</p>
      </motion.section>
    </main>
  )
}

function FinaleWinnerPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const finale = state.finale
  const teamScore = getTeamScore(state.players, player)
  const winner = finale.winnerTeam === 'tie' || finale.winnerTeam === player.team
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="FIN DE LA SOIRÉE" />
      <motion.section className="waiting-card result-phone-card fm-winner-phone glass-panel" initial={{ opacity: 0, scale: 0.82 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={64} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{winner ? 'VICTOIRE' : 'BIEN JOUÉ'}</h1>
        <strong className="result-score">{teamScore} POINTS</strong>
        <p className="waiting-message">
          {finale.winnerTeam === 'tie' ? 'Égalité parfaite.' : winner ? 'La ville est à vous.' : 'À la prochaine partie.'}
        </p>
      </motion.section>
    </main>
  )
}

function BuzzerPhone({
  answerPending,
  connected,
  error,
  onBuzz,
  player,
  state,
}: {
  answerPending: boolean
  connected: boolean
  error: string
  onBuzz: () => void
  player: Player
  state: RoomState
}) {
  const buzzer = state.buzzer
  const buzzedPlayer = state.players.find((candidate) => candidate.id === buzzer.buzzedPlayerId)
  const winner = state.players.find((candidate) => candidate.id === buzzer.winnerPlayerId)
  const locked = buzzer.lockedPlayerIds.includes(player.id)
  const isBuzzedPlayer = buzzer.buzzedPlayerId === player.id
  const isWinner = buzzer.winnerPlayerId === player.id
  const emojiBuzzer = buzzer.context === 'emoji'

  return (
    <main className="phone-page phone-waiting buzzer-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="BUZZER LIVE" />
      <motion.section className="waiting-card buzzer-phone-card glass-panel" initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }}>
        <p className="eyebrow">{emojiBuzzer ? `${state.settings.gameNames.emoji.toUpperCase()} · ${state.emojiGang.topicLabel.toUpperCase()}` : 'QUESTION HÔTE'}</p>
        {buzzer.status === 'open' ? (
          <>
            <button className="buzzer-main-button" disabled={locked || answerPending} onClick={onBuzz} type="button">
              <BellRing aria-hidden="true" />
              <strong>{answerPending ? 'BUZZ…' : locked ? 'TENTATIVE UTILISÉE' : 'BUZZER'}</strong>
            </button>
            <p className="waiting-message">{locked ? 'Regarde les autres jouer.' : 'Appuie avant les autres.'}</p>
          </>
        ) : buzzer.status === 'buzzed' ? (
          <>
            <BellRing className="buzzer-status-icon" aria-hidden="true" />
            <h1>{isBuzzedPlayer ? 'À toi !' : `${buzzedPlayer?.nickname ?? 'Un joueur'} a buzzé`}</h1>
            <p className="waiting-message">{isBuzzedPlayer ? 'Donne ta réponse à voix haute.' : 'Le buzzer est verrouillé.'}</p>
          </>
        ) : (
          <>
            {isWinner ? <Trophy className="buzzer-status-icon" aria-hidden="true" /> : <Check className="buzzer-status-icon" aria-hidden="true" />}
            <h1>{winner?.nickname ?? 'Bonne réponse'}</h1>
            <p className="waiting-message">{isWinner ? `+${buzzer.pointsAwarded} points` : 'Bonne réponse trouvée.'}</p>
          </>
        )}
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
      </motion.section>
    </main>
  )
}

function FocusTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const focus = state.focus
  const remainingMs = useCountdown(
    focus.startedAt,
    focus.durationMs,
    focus.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting focus-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <ScanSearch size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.focus.toUpperCase()}</p>
        <h1>Ouvre<br />les yeux.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Regarde l’écran. Buzze dès que tu reconnais l’image.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function FocusRoundPhone({
  answerPending,
  connected,
  error,
  onBuzz,
  player,
  state,
}: {
  answerPending: boolean
  connected: boolean
  error: string
  onBuzz: () => void
  player: Player
  state: RoomState
}) {
  const focus = state.focus
  const isRound = focus.status === 'round'
  const countdownMs = useCountdown(
    focus.startedAt,
    focus.durationMs,
    isRound,
    state.serverNow,
  )
  const remainingMs = focus.status === 'buzzed' ? focus.remainingMs : countdownMs
  const locked = focus.lockedPlayerIds.includes(player.id)
  const isBuzzedPlayer = focus.buzzedPlayerId === player.id
  const correct = focus.correctPlayerId === player.id
  const teamScore = getTeamScore(state.players, player)

  return (
    <main className="phone-page phone-waiting focus-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`IMAGE ${focus.roundIndex + 1}/${focus.totalRounds}`} />
      <motion.section className="waiting-card focus-phone-card glass-panel" initial={{ opacity: 0, scale: .94 }} animate={{ opacity: 1, scale: 1 }}>
        <div className={`phone-timer ${focus.status === 'reveal' ? 'timer-reveal' : ''}`} role="timer">
          {focus.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
        <p className="eyebrow">{state.settings.gameNames.focus.toUpperCase()}</p>
        {focus.status === 'round' ? (
          <>
            <button className="focus-buzz-button" disabled={locked || answerPending} onClick={onBuzz} type="button">
              <BellRing aria-hidden="true" />
              <strong>{answerPending ? 'BUZZ…' : locked ? 'TENTATIVE UTILISÉE' : 'BUZZER'}</strong>
            </button>
            <p className="waiting-message">{locked ? 'Regarde les autres jouer.' : 'Une seule tentative pour cette image.'}</p>
          </>
        ) : focus.status === 'buzzed' ? (
          <>
            <BellRing size={62} aria-hidden="true" />
            <h1>{isBuzzedPlayer ? 'À toi !' : 'Buzzer fermé'}</h1>
            <p className="waiting-message">{isBuzzedPlayer ? 'Donne ta réponse à voix haute.' : 'Un autre joueur répond.'}</p>
          </>
        ) : (
          <>
            {correct ? <Trophy size={62} aria-hidden="true" /> : <ScanSearch size={62} aria-hidden="true" />}
            <h1>{focus.revealedAnswer}</h1>
            <p className="waiting-message">{correct ? `Bonne réponse · +${focus.pointsAwarded}` : 'Image révélée.'}</p>
          </>
        )}
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer"><span>ÉQUIPE {teamName(state, player.team)}</span><span>{teamScore} PTS</span></div>
      </motion.section>
    </main>
  )
}

function FocusScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.focus.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.focus.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function TheHeistTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const heist = state.theHeist
  const remainingMs = useCountdown(
    heist.startedAt,
    heist.durationMs,
    heist.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting heist-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <LockKeyhole size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.heist.toUpperCase()}</p>
        <h1>Ouvre<br />le coffre.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Décris. Devine. Vole les points.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function TheHeistSetupPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const heist = state.theHeist
  const clueGiver = state.players.find((candidate) => candidate.id === heist.clueGiverId)
  const isClueGiver = player.id === heist.clueGiverId
  const isPlayingTeam = player.team === heist.currentTeam
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`MANCHE ${heist.turnIndex + 1}/${heist.totalTurns}`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        {isClueGiver ? <KeyRound size={62} aria-hidden="true" /> : <LockKeyhole size={62} aria-hidden="true" />}
        <p className="eyebrow">{state.settings.gameNames.heist.toUpperCase()}</p>
        <h1>
          {isClueGiver
            ? 'Tu es le guide'
            : isPlayingTeam
              ? `${clueGiver?.nickname} vous guide`
              : `Équipe ${teamName(state, heist.currentTeam)}`}
        </h1>
        <p className="waiting-message">
          {isClueGiver
            ? 'Le mot secret apparaîtra ici.'
            : isPlayingTeam
              ? 'Écoute bien. Devine vite.'
              : 'Observe la manche adverse.'}
        </p>
        <div className="pulse-line"><span /></div>
      </motion.section>
    </main>
  )
}

function TheHeistTurnPhone({
  connected,
  player,
  secretWord,
  state,
}: {
  connected: boolean
  player: Player
  secretWord: string | null
  state: RoomState
}) {
  const heist = state.theHeist
  const isClueGiver = player.id === heist.clueGiverId
  const isPlayingTeam = player.team === heist.currentTeam
  const remainingMs = useCountdown(
    heist.startedAt,
    heist.durationMs,
    heist.status === 'turn',
    state.serverNow,
  )
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting heist-turn-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`MOT ${heist.wordIndex + 1}/${heist.wordsPerTurn}`} />
      <motion.section className="waiting-card heist-phone-card glass-panel" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }}>
        <div className="phone-timer" role="timer">{Math.ceil(remainingMs / 1000)}</div>
        <p className="eyebrow">{state.settings.gameNames.heist.toUpperCase()}</p>
        {isClueGiver ? (
          <>
            <span className="heist-phone-role">MOT SECRET</span>
            <h1 className="heist-secret-word">{secretWord ?? 'Chargement…'}</h1>
            <p className="waiting-message">Décris-le sans prononcer le mot.</p>
          </>
        ) : isPlayingTeam ? (
          <>
            <KeyRound size={64} aria-hidden="true" />
            <h1>Devine !</h1>
            <p className="waiting-message">Écoute ton guide. Crie ta réponse.</p>
          </>
        ) : (
          <>
            <LockKeyhole size={64} aria-hidden="true" />
            <h1>Observe.</h1>
            <p className="waiting-message">L'équipe adverse joue.</p>
          </>
        )}
        <div className="heist-phone-progress">
          <span>{heist.correctCount} trouvés</span>
          <span>{heist.passedCount} passés</span>
        </div>
        <div className="phone-quiz-footer">
          <span>ÉQUIPE {teamName(state, player.team)}</span>
          <span>{teamScore} PTS</span>
        </div>
      </motion.section>
    </main>
  )
}

function TheHeistSummaryPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const heist = state.theHeist
  const teamScore = getTeamScore(state.players, player)
  const playedThisTurn = player.team === heist.currentTeam
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="MANCHE TERMINÉE" />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, heist.currentTeam)}</p>
        <h1>+{heist.correctCount * 100}</h1>
        <strong className="result-score">{heist.correctCount} MOTS TROUVÉS</strong>
        <p className="waiting-message">
          {playedThisTurn ? 'Bien joué.' : 'À votre tour bientôt.'}
        </p>
        <small>TON ÉQUIPE · {teamScore} POINTS</small>
      </motion.section>
    </main>
  )
}

function TheHeistScoreboardPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.heist.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.theHeist.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function BarTransitionPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const game = state.barOuPasBar
  const remainingMs = useCountdown(
    game.startedAt,
    game.durationMs,
    game.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting bar-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Flame size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.bar.toUpperCase()}</p>
        <h1>Bar ou<br />pas bar ?</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Lis la punchline. Vote avant le verdict.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function BarRoundPhone({
  answerPending,
  connected,
  error,
  onVote,
  player,
  selectedChoice,
  state,
}: {
  answerPending: boolean
  connected: boolean
  error: string
  onVote: (choice: BarChoice) => void
  player: Player
  selectedChoice: BarChoice | undefined
  state: RoomState
}) {
  const game = state.barOuPasBar
  const isRound = game.status === 'round'
  const remainingMs = useCountdown(
    game.startedAt,
    game.durationMs,
    isRound,
    state.serverNow,
  )
  const result = game.results.find((candidate) => candidate.playerId === player.id)
  const locked = Boolean(selectedChoice) || answerPending || !isRound || remainingMs === 0
  const teamScore = getTeamScore(state.players, player)
  const correct = game.status === 'reveal' && Boolean(result?.points)

  return (
    <main className="phone-page quiz-phone-page bar-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`PUNCHLINE ${game.roundIndex + 1}/${game.totalRounds}`} />
      <motion.section className="phone-quiz-card bar-phone-card glass-panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <div className={`phone-timer ${game.status === 'reveal' ? 'timer-reveal' : ''}`} role="timer">
          {game.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
        <p className="eyebrow">{state.settings.gameNames.bar.toUpperCase()}</p>
        <blockquote>« {game.round?.line} »</blockquote>
        {game.status === 'round' ? (
          <div className="bar-phone-buttons">
            <button className={selectedChoice === 'bar' ? 'selected' : ''} disabled={locked} onClick={() => onVote('bar')} type="button"><Flame aria-hidden="true" /><strong>BAR</strong></button>
            <button className={selectedChoice === 'pas-bar' ? 'selected' : ''} disabled={locked} onClick={() => onVote('pas-bar')} type="button"><ThumbsDown aria-hidden="true" /><strong>PAS BAR</strong></button>
          </div>
        ) : (
          <div className={`emoji-phone-result ${correct ? 'is-correct' : selectedChoice ? 'is-wrong' : 'is-missed'}`}>
            {correct ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
            <strong>{correct ? `Bon vote · +${result?.points}` : selectedChoice ? 'Mauvais vote' : 'Pas de vote'}</strong>
          </div>
        )}
        {selectedChoice && game.status === 'round' && <p className="bar-vote-sent">Vote envoyé : {selectedChoice === 'bar' ? 'BAR' : 'PAS BAR'}</p>}
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer"><span>ÉQUIPE {teamName(state, player.team)}</span><span>{teamScore} PTS</span></div>
      </motion.section>
    </main>
  )
}

function BarScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.bar.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.barOuPasBar.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function MostWantedTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const wanted = state.mostWanted
  const remainingMs = useCountdown(
    wanted.startedAt,
    wanted.durationMs,
    wanted.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting wanted-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <ScanFace size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.wanted.toUpperCase()}</p>
        <h1>Trouve<br />la cible.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Une photo modifiée.<br />Tape le vrai nom.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function MostWantedPhone({
  answerPending,
  connected,
  draft,
  error,
  onAnswer,
  onDraftChange,
  player,
  state,
  submittedAnswer,
}: {
  answerPending: boolean
  connected: boolean
  draft: string
  error: string
  onAnswer: (answer: string) => void
  onDraftChange: (draft: string) => void
  player: Player
  state: RoomState
  submittedAnswer: string | undefined
}) {
  const wanted = state.mostWanted
  const isRound = wanted.status === 'round'
  const remainingMs = useCountdown(
    wanted.startedAt,
    wanted.durationMs,
    isRound,
    state.serverNow,
  )
  const result = wanted.results.find((candidate) => candidate.playerId === player.id)
  const locked = Boolean(submittedAnswer) || answerPending || !isRound || remainingMs === 0
  const teamScore = getTeamScore(state.players, player)
  const correct = wanted.status === 'reveal' && Boolean(result?.points)
  const missed = wanted.status === 'reveal' && !submittedAnswer && !answerPending

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!locked && draft.trim()) onAnswer(draft)
  }

  return (
    <main className="phone-page quiz-phone-page wanted-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`SUSPECT ${wanted.roundIndex + 1}/${wanted.totalRounds}`} />
      <motion.form
        className="phone-quiz-card wanted-answer-card glass-panel"
        onSubmit={submit}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div
          aria-label={wanted.status === 'reveal' ? 'Identité révélée' : `${Math.ceil(remainingMs / 1000)} secondes restantes`}
          className={`phone-timer ${wanted.status === 'reveal' ? 'timer-reveal' : ''}`}
          role="timer"
        >
          {wanted.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
        <p className="eyebrow">{state.settings.gameNames.wanted.toUpperCase()}</p>
        <img
          alt={wanted.status === 'reveal' ? (wanted.revealedAnswer ?? 'Portrait original') : 'Portrait modifié à identifier'}
          className="wanted-phone-photo"
          src={wanted.status === 'reveal' && wanted.revealedImage
            ? wanted.revealedImage
            : wanted.round?.alteredImage}
        />
        <h1>{wanted.status === 'reveal' ? wanted.revealedAnswer : 'Qui est-ce ?'}</h1>

        <label className="emoji-answer-field">
          <span>TA RÉPONSE</span>
          <input
            autoCapitalize="words"
            autoComplete="off"
            disabled={locked}
            maxLength={60}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder="Nom de la personne"
            value={submittedAnswer ?? draft}
          />
        </label>

        {wanted.status === 'round' && (
          <button className="primary-button" disabled={locked || !draft.trim()} type="submit">
            {answerPending ? 'ENVOI…' : submittedAnswer ? 'RÉPONSE ENVOYÉE' : 'VALIDER'}
          </button>
        )}

        {wanted.status === 'reveal' && (
          <div className={`emoji-phone-result ${correct ? 'is-correct' : missed ? 'is-missed' : 'is-wrong'}`} aria-live="polite">
            {correct ? <Check aria-hidden="true" /> : missed ? <Lock aria-hidden="true" /> : <X aria-hidden="true" />}
            <strong>
              {correct
                ? `Bonne réponse · +${result?.points}`
                : missed
                  ? 'Pas de réponse'
                  : 'Mauvaise réponse'}
            </strong>
          </div>
        )}

        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer">
          <span>ÉQUIPE {teamName(state, player.team)}</span>
          <span>{teamScore} PTS</span>
        </div>
      </motion.form>
    </main>
  )
}

function MostWantedScoreboardPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.wanted.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.mostWanted.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function VicePriceTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const price = state.vicePrice
  const remainingMs = useCountdown(
    price.startedAt,
    price.durationMs,
    price.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting price-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Coins size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.price.toUpperCase()}</p>
        <h1>Le juste<br />prix.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Ne dépasse pas le vrai prix.<br />Le plus proche gagne.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function VicePricePhone({
  answerPending,
  connected,
  draft,
  error,
  onDraftChange,
  onGuess,
  player,
  state,
  submittedGuess,
}: {
  answerPending: boolean
  connected: boolean
  draft: string
  error: string
  onDraftChange: (draft: string) => void
  onGuess: (guess: string) => void
  player: Player
  state: RoomState
  submittedGuess: string | undefined
}) {
  const price = state.vicePrice
  const isRound = price.status === 'round'
  const remainingMs = useCountdown(
    price.startedAt,
    price.durationMs,
    isRound,
    state.serverNow,
  )
  const result = price.results.find((candidate) => candidate.playerId === player.id)
  const locked = Boolean(submittedGuess) || answerPending || !isRound || remainingMs === 0
  const teamScore = getTeamScore(state.players, player)
  const resultStyle = !result?.submitted
    ? 'is-missed'
    : result.over
      ? 'is-wrong'
      : result.points > 0
        ? 'is-correct'
        : 'is-missed'
  const ResultIcon = !result?.submitted
    ? Lock
    : result.over
      ? X
      : result.points > 0
        ? Trophy
        : Check

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!locked && draft.trim()) onGuess(draft)
  }

  return (
    <main className="phone-page quiz-phone-page vice-price-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`PRODUIT ${price.roundIndex + 1}/${price.totalRounds}`} />
      <motion.form
        className="phone-quiz-card vice-price-answer-card glass-panel"
        onSubmit={submit}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div
          aria-label={price.status === 'reveal' ? 'Prix révélé' : `${Math.ceil(remainingMs / 1000)} secondes restantes`}
          className={`phone-timer ${price.status === 'reveal' ? 'timer-reveal' : ''}`}
          role="timer"
        >
          {price.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
        {price.round && (price.round.image ? (
          <img className="vice-price-phone-image" src={price.round.image} alt={price.round.name} />
        ) : (
          <VicePriceIcon icon={price.round.icon} />
        ))}
        <p className="eyebrow">{state.settings.gameNames.price.toUpperCase()}</p>
        <h1 className="vice-price-phone-title">{price.round?.name}</h1>
        <p className="vice-price-phone-detail">{price.round?.detail}</p>

        {price.status === 'round' ? (
          <>
            <label className="emoji-answer-field price-answer-field">
              <span>TON PRIX</span>
              <div>
                <input
                  autoComplete="off"
                  disabled={locked}
                  inputMode="decimal"
                  maxLength={14}
                  onChange={(event) => onDraftChange(event.target.value)}
                  placeholder="Ex: 249,99"
                  value={submittedGuess ?? draft}
                />
                <strong>€</strong>
              </div>
            </label>
            <button className="primary-button" disabled={locked || !draft.trim()} type="submit">
              {answerPending ? 'ENVOI…' : submittedGuess ? 'PRIX ENVOYÉ' : 'VALIDER'}
            </button>
          </>
        ) : (
          <div className="price-phone-reveal" aria-live="polite">
            <span>LE VRAI PRIX</span>
            <strong>{formatPrice(price.revealedPriceCents)}</strong>
            <div className={`emoji-phone-result ${resultStyle}`}>
              <ResultIcon aria-hidden="true" />
              <strong>{priceResultLabel(result)}</strong>
            </div>
          </div>
        )}

        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer">
          <span>ÉQUIPE {teamName(state, player.team)}</span>
          <span>{teamScore} PTS</span>
        </div>
      </motion.form>
    </main>
  )
}

function VicePriceScoreboardPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.price.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.vicePrice.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function StreetTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const street = state.streetScramble
  const remainingMs = useCountdown(
    street.startedAt,
    street.durationMs,
    street.status === 'transition',
    state.serverNow,
  )
  return (
    <main className="phone-page phone-waiting street-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PREMIER JEU EN ÉQUIPE" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Shuffle size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.street.toUpperCase()}</p>
        <h1>Démêle<br />les mots.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Trente secondes par mot.<br />Tape la bonne réponse.</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function StreetScramblePhone({
  answerPending,
  connected,
  draft,
  error,
  onAnswer,
  onDraftChange,
  player,
  state,
  submittedAnswer,
}: {
  answerPending: boolean
  connected: boolean
  draft: string
  error: string
  onAnswer: (answer: string) => void
  onDraftChange: (draft: string) => void
  player: Player
  state: RoomState
  submittedAnswer: string | undefined
}) {
  const street = state.streetScramble
  const isRound = street.status === 'round'
  const remainingMs = useCountdown(
    street.startedAt,
    street.durationMs,
    isRound,
    state.serverNow,
  )
  const result = street.results.find((candidate) => candidate.playerId === player.id)
  const locked = Boolean(submittedAnswer) || answerPending || !isRound || remainingMs === 0
  const teamScore = getTeamScore(state.players, player)
  const correct = street.status === 'reveal' && Boolean(result?.points)
  const missed = street.status === 'reveal' && !submittedAnswer && !answerPending

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!locked && draft.trim()) onAnswer(draft)
  }

  return (
    <main className="phone-page quiz-phone-page street-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`MOT ${street.roundIndex + 1}/${street.totalRounds}`} />
      <motion.form
        className="phone-quiz-card street-answer-card glass-panel"
        onSubmit={submit}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div
          aria-label={street.status === 'reveal' ? 'Réponse révélée' : `${Math.ceil(remainingMs / 1000)} secondes restantes`}
          className={`phone-timer ${street.status === 'reveal' ? 'timer-reveal' : ''}`}
          role="timer"
        >
          {street.status === 'reveal' ? <Check aria-hidden="true" /> : Math.ceil(remainingMs / 1000)}
        </div>
        <p className="eyebrow">{state.settings.gameNames.street.toUpperCase()}</p>
        <div className="phone-scrambled-word">
          {street.status === 'reveal' ? street.revealedAnswer : street.round?.scrambled}
        </div>

        <label className="emoji-answer-field">
          <span>TA RÉPONSE</span>
          <input
            autoCapitalize="characters"
            autoComplete="off"
            disabled={locked}
            maxLength={40}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder="Le mot"
            value={submittedAnswer ?? draft}
          />
        </label>

        {street.status === 'round' && (
          <button className="primary-button" disabled={locked || !draft.trim()} type="submit">
            {answerPending ? 'ENVOI…' : submittedAnswer ? 'RÉPONSE ENVOYÉE' : 'VALIDER'}
          </button>
        )}

        {street.status === 'reveal' && (
          <div className={`emoji-phone-result ${correct ? 'is-correct' : missed ? 'is-missed' : 'is-wrong'}`} aria-live="polite">
            {correct ? <Check aria-hidden="true" /> : missed ? <Lock aria-hidden="true" /> : <X aria-hidden="true" />}
            <strong>
              {correct
                ? `Bonne réponse · +${result?.points}`
                : missed
                  ? 'Pas de réponse'
                  : 'Mauvaise réponse'}
            </strong>
          </div>
        )}

        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer">
          <span>ÉQUIPE {teamName(state, player.team)}</span>
          <span>{teamScore} PTS</span>
        </div>
      </motion.form>
    </main>
  )
}

function StreetScoreboardPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.street.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochaine étape : {state.streetScramble.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function EmojiTransitionPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const emojiGang = state.emojiGang
  const remainingMs = useCountdown(
    emojiGang.startedAt,
    emojiGang.durationMs,
    emojiGang.status === 'transition',
    state.serverNow,
  )

  return (
    <main className="phone-page phone-waiting emoji-transition-phone">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROCHAINE ÉTAPE" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <CarFront size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.emoji.toUpperCase()}</p>
        <h1>{emojiGang.topicLabel}</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Regarde le grand écran.<br />{emojiGang.instruction}</p>
        <div className="pulse-line"><span /></div>
        <small>ÉQUIPE {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function EmojiGangPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const emojiGang = state.emojiGang
  const result = emojiGang.results.find((candidate) => candidate.playerId === player.id)
  const teamScore = getTeamScore(state.players, player)

  return (
    <main className="phone-page quiz-phone-page emoji-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${emojiGang.itemLabel.toUpperCase()} ${emojiGang.clueIndex + 1}/${emojiGang.totalClues}`} />
      <motion.section className="phone-quiz-card emoji-answer-card glass-panel" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <p className="eyebrow">{state.settings.gameNames.emoji.toUpperCase()} · {emojiGang.topicLabel.toUpperCase()}</p>
        {emojiGang.clue && (
          <EmojiClueIcons className="phone-emoji-clue" emojis={emojiGang.clue.emojis} />
        )}
        <h1>{emojiGang.status === 'reveal' ? emojiGang.revealedAnswer : 'Regarde le grand écran'}</h1>
        {emojiGang.status === 'clue' ? (
          <div className="emoji-buzzer-wait">
            <BellRing aria-hidden="true" />
            <strong>{state.buzzer.status === 'idle' ? 'Le host va ouvrir les buzzers.' : 'Utilise le gros buzzer.'}</strong>
            <span>Réponds à voix haute après ton buzz.</span>
          </div>
        ) : (
          <div className={`emoji-phone-result ${result && result.points > 0 ? 'is-correct' : result && result.points < 0 ? 'is-wrong' : 'is-missed'}`} aria-live="polite">
            {result && result.points > 0 ? <Check aria-hidden="true" /> : result && result.points < 0 ? <X aria-hidden="true" /> : <Lock aria-hidden="true" />}
            <strong>{result ? `${result.points > 0 ? '+' : ''}${result.points} points` : 'Réponse révélée'}</strong>
          </div>
        )}
        <div className="phone-quiz-footer">
          <span>ÉQUIPE {teamName(state, player.team)}</span>
          <span>{teamScore} PTS</span>
        </div>
      </motion.section>
    </main>
  )
}

function EmojiScoreboardPhone({
  connected,
  player,
  state,
}: {
  connected: boolean
  player: Player
  state: RoomState
}) {
  const teamScore = getTeamScore(state.players, player)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.emoji.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">ÉQUIPE {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">POINTS</strong>
        <p className="waiting-message">Prochain jeu : {state.emojiGang.nextGame}.</p>
      </motion.section>
    </main>
  )
}

function ConnectingPhone({ connected, title }: { connected: boolean; title: string }) {
  return (
    <main className="phone-page phone-waiting">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={title} />
      <section className="waiting-card glass-panel">
        <p className="eyebrow">RECONNEXION</p>
        <h1>Un instant…</h1>
        <div className="pulse-line"><span /></div>
      </section>
    </main>
  )
}

function WaitingPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  return (
    <main className="phone-page phone-waiting profile-ready-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PROFIL VALIDÉ" />
      <motion.section className="profile-ready" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <div className="profile-ready-copy">
          <p className="eyebrow">VICE COUNTY ID OFFICE</p>
          <h1>Ton ID est prêt.</h1>
          <p>Ta carte vient d'apparaître sur le grand écran.</p>
        </div>
        <PlayerIdCard
          avatar={player.avatar}
          connected={connected}
          date={state.settings.event.date}
          nickname={player.nickname}
          playerId={player.id}
        />
        <p className="profile-ready-status"><span /> En attente du host</p>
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

function TeamPhone({
  connected,
  player,
  state,
  teamScore,
}: {
  connected: boolean
  player: Player
  state: RoomState
  teamScore: number
}) {
  const afterIntermission = state.showFlow.currentIndex > 1
  const nextSegment = segmentName(state, state.showFlow.currentSegment)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={afterIntermission ? 'PROCHAIN JEU' : 'ÉQUIPES FORMÉES'} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, rotate: -2, scale: 0.92 }} animate={{ opacity: 1, rotate: 0, scale: 1 }}>
        <PlayerAvatar avatar={player.avatar} size="large" />
        <p className="eyebrow">
          {afterIntermission ? `ÉQUIPE ${teamName(state, player.team)}` : 'TU REJOINS'}
        </p>
        <h1>
          {afterIntermission
            ? nextSegment
            : <>ÉQUIPE<br />{teamName(state, player.team)}</>}
        </h1>
        <strong className="result-score">SCORE {teamScore}</strong>
        <p className="waiting-message">
          {afterIntermission
            ? 'Regarde le grand écran.'
            : 'Tous tes prochains points seront pour ton équipe.'}
        </p>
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

function streetAnswerKey(runId: string | null, roundId: string): string {
  return `${runId ?? 'no-run'}:${roundId}`
}

function priceGuessKey(runId: string | null, roundId: string): string {
  return `${runId ?? 'no-run'}:${roundId}`
}

function barVoteKey(runId: string | null, roundId: string): string {
  return `${runId ?? 'no-run'}:${roundId}`
}

function focusBuzzKey(runId: string | null, roundId: string): string {
  return `${runId ?? 'no-run'}:${roundId}`
}

function wantedAnswerKey(runId: string | null, roundId: string): string {
  return `${runId ?? 'no-run'}:${roundId}`
}

function fmAnswerKey(runId: string | null, roundId: string): string {
  return `${runId ?? 'no-run'}:${roundId}`
}

function priceResultLabel(
  result: RoomState['vicePrice']['results'][number] | undefined,
): string {
  if (!result?.submitted) return 'Pas de prix envoyé'
  if (result.over) return 'Prix dépassé'
  if (result.rank === 1) return `Meilleure estimation · +${result.points}`
  if (result.rank === 2) return `Deuxième place · +${result.points}`
  return 'Estimation valide'
}

function getTeamScore(players: Player[], player: Player): number {
  return players
    .filter((candidate) => candidate.team === player.team)
    .reduce((total, candidate) => total + candidate.teamScore, 0)
}

function teamName(state: RoomState, team: Player['team']): string {
  return team ? state.settings.teams[team].name : 'SANS ÉQUIPE'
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

function readDrafts(storageKey: string): Record<string, string> {
  try {
    const value = sessionStorage.getItem(storageKey)
    return value ? JSON.parse(value) as Record<string, string> : {}
  } catch {
    return {}
  }
}

function storeDraft(
  drafts: Record<string, string>,
  key: string,
  draft: string,
  storageKey: string,
): Record<string, string> {
  const nextDrafts = { ...drafts, [key]: draft }
  sessionStorage.setItem(storageKey, JSON.stringify(nextDrafts))
  return nextDrafts
}

function clearStoredSession() {
  localStorage.removeItem(PLAYER_ID_KEY)
  localStorage.removeItem(RESUME_TOKEN_KEY)
}
