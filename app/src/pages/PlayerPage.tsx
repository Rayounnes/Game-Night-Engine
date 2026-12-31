import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { ArrowLeftRight, BellRing, Bomb, BriefcaseBusiness, CarFront, Check, Coins, Fingerprint, Flame, Headphones, KeyRound, Lock, LockKeyhole, LockKeyholeOpen, Radio, ScanFace, ScanSearch, Shuffle, ThumbsDown, Trophy, Vault, X } from 'lucide-react'
import { DossierLayer } from '../components/DossierLayer'
import { EmojiClueIcons } from '../components/EmojiClueIcons'
import { LookAtTv } from '../components/LookAtTv'
import { PhoneTimer } from '../components/PhoneTimer'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { PlayerIdCard } from '../components/PlayerIdCard'
import { VicePriceIcon } from '../components/VicePriceIcon'
import { formatPrice } from '../formatPrice'
import { deName } from '../french'
import { phoneClockState } from '../blackout'
import { crewTotalLabel, crewTotalText, crewWord, formatMoney, formatMoneyDelta } from '../money'
import {
  AVATARS,
  type AnswerResult,
  type AvatarId,
  type BallotResult,
  type BallotState,
  type CrowdBetCard,
  type RaidCard,
  type RaidTapResult,
  type CrowdBetChoice,
  type CrowdBetPlaceResult,
  type BarChoice,
  type BarVoteResult,
  type BuzzerBuzzResult,
  type Dossier,
  type FocusBuzzResult,
  type JoinResult,
  type MostWantedAnswerResult,
  type Player,
  type AlibiAnswerResult,
  type BuyInBetResult,
  type RoomState,
  type SafeCodeResult,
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
  // `${buzzKey}|${answeringPlayerId}` of a buzz sent while someone else was answering.
  const [queuedBuzz, setQueuedBuzz] = useState('')
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({})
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
  const [dossier, setDossier] = useState<Dossier | null>(null)
  const [ballot, setBallot] = useState<BallotState | null>(null)
  const [crowdBetCard, setCrowdBetCard] = useState<CrowdBetCard | null>(null)
  const [raidCard, setRaidCard] = useState<RaidCard | null>(null)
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
    const onDossier = (value: unknown) => {
      setDossier(value && typeof value === 'object' && 'role' in value ? value as Dossier : null)
    }
    socket.on('player:dossier', onDossier)
    const onBallot = (value: unknown) => {
      setBallot(value && typeof value === 'object' && 'sealed' in value ? value as BallotState : null)
    }
    socket.on('player:ballot', onBallot)
    const onCrowdBet = (value: unknown) => {
      setCrowdBetCard(value && typeof value === 'object' && 'kind' in value ? value as CrowdBetCard : null)
    }
    socket.on('player:crowd-bet', onCrowdBet)
    const onRaid = (value: unknown) => {
      setRaidCard(value && typeof value === 'object' && 'touched' in value ? value as RaidCard : null)
    }
    socket.on('player:raid', onRaid)
    return () => {
      socket.off('player:raid', onRaid)
      socket.off('player:crowd-bet', onCrowdBet)
      socket.off('player:ballot', onBallot)
      socket.off('player:dossier', onDossier)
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
  const currentStreetBuzzKey = streetRoundId
    ? streetBuzzKey(state.streetScramble.runId, streetRoundId)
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
    currentBuzzerKey || currentSwitchChoiceKey || currentFmAnswerKey || currentFocusBuzzKey || currentWantedAnswerKey || currentBarVoteKey || currentPriceGuessKey || currentStreetBuzzKey || quizAnswerKey
  const currentAnswerError = answerError?.key === currentAnswerKey ? answerError.message : ''
  const activeBuzzedId = currentAnswerKey && currentAnswerKey === currentBuzzerKey
    ? state.buzzer.buzzedPlayerId
    : currentAnswerKey && currentAnswerKey === currentFocusBuzzKey
      ? state.focus.buzzedPlayerId
      : currentAnswerKey && currentAnswerKey === currentStreetBuzzKey
        ? state.streetScramble.buzzedPlayerId
        : null
  const buzzQueued = Boolean(activeBuzzedId) && queuedBuzz === `${currentAnswerKey}|${activeBuzzedId}`

  function noteQueuedBuzz(key: string, answeringId: string | null) {
    if (answeringId && answeringId !== playerId) setQueuedBuzz(`${key}|${answeringId}`)
  }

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
    setDossier(result.currentDossier)
    setBallot(result.currentBallot)
    setCrowdBetCard(result.currentCrowdBet)
    setRaidCard(result.currentRaid)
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

    // With a time limit: without an answer the form must not stay on « CRÉATION… » for ever.
    socket.timeout(8000).emit(
      'player:join',
      {
        roomCode: effectiveRoomCode,
        nickname,
        avatar,
        playerId: playerId || undefined,
        resumeToken: resumeToken || undefined,
      },
      (timedOut: Error | null, result: JoinResult) => {
        setJoining(false)
        if (timedOut) {
          setError('Pas de réponse du serveur. Réessaie.')
          return
        }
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

  function buzzStreet(roundId: string) {
    const key = streetBuzzKey(state.streetScramble.runId, roundId)
    if (answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    const answeringId = state.streetScramble.buzzedPlayerId
    socket.timeout(3_000).emit(
      'player:street-buzz',
      (timeoutError: Error | null, result?: FocusBuzzResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) setAnswerError({ key, message: result.error })
        else noteQueuedBuzz(key, answeringId)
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
    const answeringId = state.buzzer.buzzedPlayerId
    socket.timeout(3_000).emit(
      'player:buzzer-buzz',
      (timeoutError: Error | null, result?: BuzzerBuzzResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) setAnswerError({ key, message: result.error })
        else noteQueuedBuzz(key, answeringId)
      },
    )
  }

  function buzzFocus(roundId: string) {
    const key = focusBuzzKey(state.focus.runId, roundId)
    if (answerPendingKey === key) return
    setAnswerError(null)
    setAnswerPendingKey(key)
    const answeringId = state.focus.buzzedPlayerId
    socket.timeout(3_000).emit(
      'player:focus-buzz',
      (timeoutError: Error | null, result?: FocusBuzzResult) => {
        setAnswerPendingKey((pendingKey) => pendingKey === key ? '' : pendingKey)
        if (timeoutError || !result) {
          setAnswerError({ key, message: 'Connexion perdue. Réessaie.' })
          return
        }
        if (!result.ok) setAnswerError({ key, message: result.error })
        else noteQueuedBuzz(key, answeringId)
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
      <>
      <PlayerExperience
        socket={socket}
        answerPending={answerPendingKey === currentAnswerKey}
        barVotes={barVotes}
        buzzQueued={buzzQueued}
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
        onStreetBuzz={buzzStreet}
        buyInBet={buyInBet}
        onAlibiAnswer={sendAlibiAnswer}
        onBuyInBet={sendBuyInBet}
        ballot={ballot}
        raidCard={raidCard}
        onRaidTap={() => new Promise<RaidTapResult>((resolve) => {
          socket.timeout(3_000).emit('player:raid-tap', (timeoutError: Error | null, result?: RaidTapResult) => {
            const outcome: RaidTapResult = timeoutError || !result ? { ok: false, error: 'Connexion perdue. Réessaie.' } : result
            if (outcome.ok) setRaidCard({ touched: true })
            resolve(outcome)
          })
        })}
        crowdBetCard={crowdBetCard}
        onCrowdBet={(choice: CrowdBetChoice) => new Promise<CrowdBetPlaceResult>((resolve) => {
          socket.timeout(3_000).emit('player:crowd-bet', choice, (timeoutError: Error | null, result?: CrowdBetPlaceResult) => {
            const outcome: CrowdBetPlaceResult = timeoutError || !result ? { ok: false, error: 'Connexion perdue. Réessaie.' } : result
            if (outcome.ok) setCrowdBetCard((card) => (card ? { ...card, picked: outcome.choice } : card))
            resolve(outcome)
          })
        })}
        onBallot={(target: string) => new Promise<BallotResult>((resolve) => {
          socket.timeout(3_000).emit('player:ballot-cast', target, (timeoutError: Error | null, result?: BallotResult) => {
            resolve(timeoutError || !result ? { ok: false, error: 'Connexion perdue. Réessaie.' } : result)
          })
        })}
        onSafeCode={sendSafeCode}
        onSwitchChoice={chooseSwitch}
        safeClues={safeClues}
        onWantedAnswer={answerWanted}
        onWantedDraftChange={updateWantedDraft}
        player={player}
        priceDrafts={priceDrafts}
        priceGuesses={priceGuesses}
        selectedAnswers={selectedAnswers}
        state={phoneClockState(state, player.team)}
        switchBag={switchBag}
        wantedAnswers={wantedAnswers}
        wantedDrafts={wantedDrafts}
      />
      <DossierLayer dossier={dossier} onOpened={() => undefined} socket={socket} state={state} />
      </>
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
  socket,
  answerPending,
  barVotes,
  buzzQueued,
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
  onStreetBuzz,
  buyInBet,
  ballot,
  crowdBetCard,
  onCrowdBet,
  raidCard,
  onRaidTap,
  onAlibiAnswer,
  onBallot,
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
  wantedAnswers,
  wantedDrafts,
}: {
  socket: ReturnType<typeof useRoom>['socket']
  ballot: BallotState | null
  raidCard: RaidCard | null
  onRaidTap: () => Promise<RaidTapResult>
  crowdBetCard: CrowdBetCard | null
  onCrowdBet: (choice: CrowdBetChoice) => Promise<CrowdBetPlaceResult>
  onBallot: (target: string) => Promise<BallotResult>
  answerPending: boolean
  barVotes: Record<string, BarChoice>
  buzzQueued: boolean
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
  onStreetBuzz: (roundId: string) => void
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

  // A police raid: one big button, then the TV prompt.
  if (state.step?.kind === 'raid' && state.step.phase === 'on' && raidCard && !raidCard.touched && player.team) {
    return <RaidPhone key={`raid-${state.step.startedAt}`} onTap={onRaidTap} />
  }
  if (state.step?.kind === 'raid') return <LookAtTv />

  // Between games: a ballot (one screen for everybody), the TV prompt, then the dossier invitation.
  if (state.step && state.step.phase === 'vote' && ballot && !ballot.sealed && player.team) {
    return <BallotPhone connected={connected} key={`ballot-${state.step.startedAt}`} onBallot={onBallot} player={player} state={state} />
  }
  if (state.step && state.step.phase !== 'due') {
    if (state.step.phase === 'sealed' && state.step.kind === 'accusation') return <DossierInvitePhone connected={connected} player={player} state={state} />
    return <LookAtTv />
  }

  // A crowd bet on a duel: one card, one tap, then the TV prompt.
  if (crowdBetCard && state.crowdBet.phase === 'open' && player.team) {
    if (crowdBetCard.picked) return <LookAtTv />
    return <CrowdBetPhone card={crowdBetCard} connected={connected} key={`bet-${state.crowdBet.startedAt}`} onBet={onCrowdBet} player={player} state={state} />
  }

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
        buzzQueued={buzzQueued}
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

  if (['ready', 'numbers', 'accusePink', 'molePink', 'accuseCyan', 'moleCyan', 'bill', 'sideJobs', 'take'].includes(state.finale.status)) return <LookAtTv />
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
        buzzQueued={buzzQueued}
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

  if ((street.status === 'round' || street.status === 'buzzed' || street.status === 'reveal') && street.round) {
    return (
      <StreetScramblePhone
        answerPending={answerPending}
        buzzQueued={buzzQueued}
        connected={connected}
        error={error}
        key={street.round.id}
        onBuzz={() => onStreetBuzz(street.round!.id)}
        player={player}
        state={state}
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
    const teamScore = crewTotalText(state, player.team)
    return <TeamPhone socket={socket} connected={connected} player={player} state={state} teamScore={teamScore} />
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
        <h1>Un sac contient {formatMoney(state.theSwitch.bagPoints)}</h1>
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
  const bagMoney = formatMoney(game.bagPoints)
  const remainingMs = useCountdown(game.startedAt, game.durationMs, game.status === 'bluff', state.serverNow)

  let title = `Duel ${game.roundIndex + 1}/${game.totalRounds}`
  let message = 'Regarde le grand écran.'
  if (game.status === 'setup' || game.status === 'bluff') {
    if (isInsider) {
      title = bag === 'money' ? `TON SAC CONTIENT ${bagMoney}` : bag === 'empty' ? 'TON SAC EST VIDE' : 'OUVERTURE DU SAC…'
      message = game.status === 'bluff' ? 'Bluffe. Convaincs ton adversaire de garder ou d’échanger.' : 'Mémorise ton sac. Ne montre pas ton écran.'
    } else if (isDecider) {
      title = `${insider?.nickname ?? 'Ton adversaire'} connaît son sac`
      message = game.status === 'bluff' ? `Écoute son bluff. Décision dans ${Math.ceil(remainingMs / 1000)} secondes.` : 'Prépare-toi à écouter son bluff.'
    }
  } else if (game.status === 'decision') {
    title = isDecider ? 'À TOI DE CHOISIR' : `${decider?.nickname ?? 'Le décideur'} choisit`
    message = isDecider ? 'Garde les sacs en place ou échange-les.' : 'La décision arrive.'
  } else if (game.status === 'result') {
    title = wonMoney ? `TU REPARS AVEC ${bagMoney}` : `${moneyHolder?.nickname ?? 'Un joueur'} A LES ${bagMoney}`
    message = wonMoney ? `${formatMoneyDelta(game.pointsAwarded)} pour ton crew.` : `${crewWord(state)} ${game.winnerTeam ? state.settings.teams[game.winnerTeam].name : ''} : ${formatMoneyDelta(game.pointsAwarded)}.`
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.switch.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        {/* Not « Ouvre le coffre. »: that is The Heist's line, two games later in the night. */}
        <h1>Trouve<br />le code.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Ton indice reste secret. Parle avec ton crew.</p>
        <div className="pulse-line"><span /></div>
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function normalizeSafeWord(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '')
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
  const isWord = game.kind === 'word'
  const length = isWord ? game.answerLength || 4 : 4

  useEffect(() => {
    if (!open) return
    const timeout = window.setTimeout(() => setLookUp(true), 2_600)
    return () => window.clearTimeout(timeout)
  }, [open])

  if (!crew || !player.team || !crew.hasPlayers || lookUp || (game.status === 'reveal' && !open)) return <LookAtTv />

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked || pending || open || code.length !== length) return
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
            {isWord ? (
              <label className="safe-word-field" style={{ '--safe-slots': length } as CSSProperties}>
                <input
                  aria-label="Mot du coffre"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  className="safe-word-input"
                  disabled={locked || pending}
                  enterKeyHint="go"
                  maxLength={length}
                  onChange={(event) => setCode(normalizeSafeWord(event.target.value).slice(0, length))}
                  spellCheck={false}
                  value={code}
                />
                <span aria-hidden="true" className="safe-word-slots">
                  {Array.from({ length }, (_, index) => <b className={index === code.length ? 'is-next' : ''} key={index}>{code[index] ?? ''}</b>)}
                </span>
              </label>
            ) : (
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
            )}
            <p className={`safe-phone-status ${locked || error ? 'is-alarm' : ''}`} role="alert">
              {locked ? 'ALARME. Clavier bloqué.' : error}
            </p>
            <button className="primary-button" disabled={locked || pending || code.length !== length} type="submit">
              {pending ? 'VÉRIFICATION…' : 'Ouvrir'}
            </button>
          </>
        )}
      </motion.form>
    </main>
  )
}

function SafeCrackerScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.safe.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.dye.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.alibi.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
            <h1 className="buyin-amount">{formatMoney(amount)}</h1>
            {options.length <= 9 ? (
              <div className="buyin-chips">
                {options.map((option) => (
                  <button aria-pressed={amount === option} className={amount === option ? 'is-selected' : ''} key={option} onClick={() => setAmount(option)} type="button">{formatMoney(option)}</button>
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
            <p className="buyin-amount">{formatMoney(sealedAmount)}</p>
          </div>
        )}
        {!isBanker && (
          <div className="safe-phone-open">
            <Coins aria-hidden="true" />
            <h1>{banker?.nickname ?? 'Ton banquier'} mise pour le crew</h1>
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
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Radio size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.fm.toUpperCase()}</p>
        <h1>Monte<br />le son.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">{fm.totalRounds} piste{fm.totalRounds === 1 ? '' : 's'}. Réponds vite pour gagner plus.</p>
        <div className="pulse-line"><span /></div>
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)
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
        {fm.round?.multiplier === 2 && <span className="fm-phone-double">GAINS ×2</span>}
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
                ? `Bonne réponse · ${formatMoneyDelta(result?.points ?? 0)}`
                : missed
                  ? 'Pas de réponse'
                  : 'Mauvaise réponse'}
            </strong>
          </div>
        )}

        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer">
          <span>{crewWord(state, true)} {teamName(state, player.team)}</span>
          <span>{teamScore}</span>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.fm.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
        <p className="waiting-message">Prochaine étape : {state.viceFm.nextGame}.</p>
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
  // A mole counts with the crew they really worked for from the reveal on.
  const team = finale.moleReveals.find((reveal) => reveal.playerId === player.id)?.realCrew ?? player.team
  const teamScore = crewTotalText(state, team)
  const winner = finale.winnerTeam === 'tie' || finale.winnerTeam === team
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="FIN DE LA SOIRÉE" />
      <motion.section className="waiting-card result-phone-card fm-winner-phone glass-panel" initial={{ opacity: 0, scale: 0.82 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={64} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, team)}</p>
        <h1>{winner ? 'VICTOIRE' : 'BIEN JOUÉ'}</h1>
        <strong className="result-score">{teamScore}</strong>
        <p className="waiting-message">
          {finale.winnerTeam === 'tie' ? 'Égalité parfaite.' : winner ? 'La ville est à vous.' : 'À la prochaine partie.'}
        </p>
      </motion.section>
    </main>
  )
}

function BuzzerPhone({
  answerPending,
  buzzQueued,
  connected,
  error,
  onBuzz,
  player,
  state,
}: {
  answerPending: boolean
  buzzQueued: boolean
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
        ) : buzzer.status === 'buzzed' && !isBuzzedPlayer && !locked && !buzzQueued ? (
          <>
            <button className="buzzer-main-button" disabled={answerPending} onClick={onBuzz} type="button">
              <BellRing aria-hidden="true" />
              <strong>{answerPending ? 'BUZZ…' : 'BUZZER'}</strong>
            </button>
            <p className="waiting-message">{buzzedPlayer?.nickname ?? 'Un joueur'} répond. Buzze quand même.</p>
          </>
        ) : buzzer.status === 'buzzed' ? (
          <>
            <BellRing className="buzzer-status-icon" aria-hidden="true" />
            <h1>{isBuzzedPlayer ? 'À toi !' : buzzQueued ? 'Buzz enregistré.' : `${buzzedPlayer?.nickname ?? 'Un joueur'} a buzzé`}</h1>
            <p className="waiting-message">{isBuzzedPlayer ? 'Donne ta réponse à voix haute.' : buzzQueued ? 'L’hôte décide.' : 'Le buzzer est verrouillé.'}</p>
          </>
        ) : (
          <>
            {isWinner ? <Trophy className="buzzer-status-icon" aria-hidden="true" /> : <Check className="buzzer-status-icon" aria-hidden="true" />}
            <h1>{winner?.nickname ?? 'Bonne réponse'}</h1>
            <p className="waiting-message">{isWinner ? formatMoneyDelta(buzzer.pointsAwarded) : 'Bonne réponse trouvée.'}</p>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function FocusRoundPhone({
  answerPending,
  buzzQueued,
  connected,
  error,
  onBuzz,
  player,
  state,
}: {
  answerPending: boolean
  buzzQueued: boolean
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
  const teamScore = crewTotalText(state, player.team)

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
        ) : focus.status === 'buzzed' && !isBuzzedPlayer && !locked && !buzzQueued ? (
          <>
            <button className="focus-buzz-button" disabled={answerPending} onClick={onBuzz} type="button">
              <BellRing aria-hidden="true" />
              <strong>{answerPending ? 'BUZZ…' : 'BUZZER'}</strong>
            </button>
            <p className="waiting-message">Un autre joueur répond. Buzze quand même.</p>
          </>
        ) : focus.status === 'buzzed' ? (
          <>
            <BellRing size={62} aria-hidden="true" />
            <h1>{isBuzzedPlayer ? 'À toi !' : buzzQueued ? 'Buzz enregistré.' : 'Buzzer fermé'}</h1>
            <p className="waiting-message">{isBuzzedPlayer ? 'Donne ta réponse à voix haute.' : buzzQueued ? 'L’hôte décide.' : 'Un autre joueur répond.'}</p>
          </>
        ) : (
          <>
            {correct ? <Trophy size={62} aria-hidden="true" /> : <ScanSearch size={62} aria-hidden="true" />}
            <h1>{focus.revealedAnswer}</h1>
            <p className="waiting-message">{correct ? `Bonne réponse · ${formatMoneyDelta(focus.pointsAwarded)}` : 'Image révélée.'}</p>
          </>
        )}
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer"><span>{crewWord(state, true)} {teamName(state, player.team)}</span><span>{teamScore}</span></div>
      </motion.section>
    </main>
  )
}

function FocusScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.focus.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <p className="waiting-message">Décris. Devine. Vole le butin.</p>
        <div className="pulse-line"><span /></div>
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
              : `${crewWord(state)} ${teamName(state, heist.currentTeam)}`}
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
  const teamScore = crewTotalText(state, player.team)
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
            <p className="waiting-message">Le crew adverse joue.</p>
          </>
        )}
        <div className="heist-phone-progress">
          <span>{heist.correctCount} trouvés</span>
          <span>{heist.passedCount} passés</span>
        </div>
        <div className="phone-quiz-footer">
          <span>{crewWord(state, true)} {teamName(state, player.team)}</span>
          <span>{teamScore}</span>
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
  const teamScore = crewTotalText(state, player.team)
  const playedThisTurn = player.team === heist.currentTeam
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="MANCHE TERMINÉE" />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, heist.currentTeam)}</p>
        <h1>{formatMoneyDelta(heist.correctCount * heist.pointsPerWord)}</h1>
        <strong className="result-score">{heist.correctCount} MOTS TROUVÉS</strong>
        <p className="waiting-message">
          {playedThisTurn ? 'Bien joué.' : 'À votre tour bientôt.'}
        </p>
        <small>TON {crewWord(state, true)} · {teamScore}</small>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.heist.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)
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
            <strong>{correct ? `Bon vote · ${formatMoneyDelta(result?.points ?? 0)}` : selectedChoice ? 'Mauvais vote' : 'Pas de vote'}</strong>
          </div>
        )}
        {selectedChoice && game.status === 'round' && <p className="bar-vote-sent">Vote envoyé : {selectedChoice === 'bar' ? 'BAR' : 'PAS BAR'}</p>}
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer"><span>{crewWord(state, true)} {teamName(state, player.team)}</span><span>{teamScore}</span></div>
      </motion.section>
    </main>
  )
}

function BarScoreboardPhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.bar.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)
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
                ? `Bonne réponse · ${formatMoneyDelta(result?.points ?? 0)}`
                : missed
                  ? 'Pas de réponse'
                  : 'Mauvaise réponse'}
            </strong>
          </div>
        )}

        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer">
          <span>{crewWord(state, true)} {teamName(state, player.team)}</span>
          <span>{teamScore}</span>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.wanted.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)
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
          <span>{crewWord(state, true)} {teamName(state, player.team)}</span>
          <span>{teamScore}</span>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.price.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
      <PhoneTopbar connected={connected} label="PROCHAIN JEU" />
      <motion.section className="waiting-card glass-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Shuffle size={62} aria-hidden="true" />
        <p className="eyebrow">{state.settings.gameNames.street.toUpperCase()}</p>
        <h1>Démêle<br />les mots.</h1>
        <strong className="transition-phone-countdown">{Math.ceil(remainingMs / 1000)}</strong>
        <p className="waiting-message">Buzze dès que tu as le mot.<br />Réponds à voix haute.</p>
        <div className="pulse-line"><span /></div>
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
      </motion.section>
    </main>
  )
}

function StreetScramblePhone({
  answerPending,
  buzzQueued,
  connected,
  error,
  onBuzz,
  player,
  state,
}: {
  answerPending: boolean
  buzzQueued: boolean
  connected: boolean
  error: string
  onBuzz: () => void
  player: Player
  state: RoomState
}) {
  const street = state.streetScramble
  const countdownMs = useCountdown(
    street.startedAt,
    street.durationMs,
    street.status === 'round',
    state.serverNow,
  )
  const remainingMs = street.status === 'buzzed' ? street.remainingMs : countdownMs
  const locked = street.lockedPlayerIds.includes(player.id)
  const isBuzzedPlayer = street.buzzedPlayerId === player.id
  const correct = street.correctPlayerId === player.id
  const teamScore = crewTotalText(state, player.team)

  // Locked out, or someone else is answering: nothing to do on the phone.
  if (street.status === 'round' && locked) return <LookAtTv />
  if (street.status === 'buzzed' && !isBuzzedPlayer && locked) return <LookAtTv />

  return (
    <main className="phone-page phone-waiting focus-phone-page">
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`MOT ${street.roundIndex + 1}/${street.totalRounds}`} />
      <motion.section className="waiting-card focus-phone-card glass-panel" initial={{ opacity: 0, scale: .94 }} animate={{ opacity: 1, scale: 1 }}>
        {street.status !== 'reveal' && <PhoneTimer remainingMs={remainingMs} durationMs={street.totalDurationMs} />}
        <p className="eyebrow">{state.settings.gameNames.street.toUpperCase()}</p>
        {street.status === 'round' ? (
          <button className="focus-buzz-button" disabled={answerPending} onClick={onBuzz} type="button">
            <BellRing aria-hidden="true" />
            <strong>{answerPending ? 'BUZZ…' : 'BUZZER'}</strong>
          </button>
        ) : street.status === 'buzzed' && !isBuzzedPlayer && !buzzQueued ? (
          <button className="focus-buzz-button" disabled={answerPending} onClick={onBuzz} type="button">
            <BellRing aria-hidden="true" />
            <strong>{answerPending ? 'BUZZ…' : 'BUZZER'}</strong>
          </button>
        ) : street.status === 'buzzed' ? (
          <>
            <BellRing size={62} aria-hidden="true" />
            <h1>{isBuzzedPlayer ? 'À toi !' : 'Buzz enregistré.'}</h1>
            <p className="waiting-message">{isBuzzedPlayer ? 'Donne ta réponse à voix haute.' : 'L’hôte décide.'}</p>
          </>
        ) : (
          <>
            {correct ? <Trophy size={62} aria-hidden="true" /> : <Shuffle size={62} aria-hidden="true" />}
            <h1>{street.revealedAnswer}</h1>
            <p className="waiting-message">{correct ? `Bonne réponse · ${formatMoneyDelta(street.pointsAwarded)}` : 'Mot révélé.'}</p>
          </>
        )}
        {error && <p className="phone-answer-error" role="alert">{error}</p>}
        <div className="phone-quiz-footer"><span>{crewWord(state, true)} {teamName(state, player.team)}</span><span>{teamScore}</span></div>
      </motion.section>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.street.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
        <small>{crewWord(state, true)} {teamName(state, player.team)}</small>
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
  const teamScore = crewTotalText(state, player.team)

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
            <strong>{result ? formatMoneyDelta(result.points) : 'Réponse révélée'}</strong>
          </div>
        )}
        <div className="phone-quiz-footer">
          <span>{crewWord(state, true)} {teamName(state, player.team)}</span>
          <span>{teamScore}</span>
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
  const teamScore = crewTotalText(state, player.team)
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={`${state.settings.gameNames.emoji.toUpperCase()} TERMINÉ`} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <Trophy size={58} aria-hidden="true" />
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <h1>{teamScore}</h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()}</strong>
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
          crew={player.team ? { word: crewWord(state, true), name: teamName(state, player.team), team: player.team } : null}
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
        <p className="waiting-message">Les crews vont être formés.</p>
      </motion.section>
    </main>
  )
}

function TeamPhone({
  socket,
  connected,
  player,
  state,
  teamScore,
}: {
  socket: ReturnType<typeof useRoom>['socket']
  connected: boolean
  player: Player
  state: RoomState
  teamScore: string
}) {
  const afterIntermission = state.showFlow.currentIndex > 1
  const nextSegment = segmentName(state, state.showFlow.currentSegment)
  const [picked, setPicked] = useState<string | null>(null)
  const vote = (id: string) => socket.emit('player:leader-vote', id, (ok: boolean) => ok && setPicked(id))
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={afterIntermission ? 'PROCHAIN JEU' : 'CREWS FORMÉS'} />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, rotate: -2, scale: 0.92 }} animate={{ opacity: 1, rotate: 0, scale: 1 }}>
        {afterIntermission || !player.team ? (
          <PlayerAvatar avatar={player.avatar} size="large" />
        ) : (
          <PlayerIdCard
            avatar={player.avatar}
            crew={{ word: crewWord(state, true), name: teamName(state, player.team), team: player.team }}
            date={state.settings.event.date}
            nickname={player.nickname}
            playerId={player.id}
          />
        )}
        <p className="eyebrow">
          {afterIntermission ? `${crewWord(state, true)} ${teamName(state, player.team)}` : 'TU REJOINS'}
        </p>
        <h1>
          {afterIntermission
            ? nextSegment
            : <>{crewWord(state, true)}<br />{teamName(state, player.team)}</>}
        </h1>
        <strong className="result-score">{crewTotalLabel(state).toUpperCase()} {teamScore}</strong>
        {!afterIntermission && player.team && state.leaders.open && (
          <div className="leader-vote">
            <p className="eyebrow">CHEF DU CREW</p>
            {state.players.filter((member) => member.team === player.team).map((member) => (
              <button
                className={`leader-pick${picked === member.id ? ' is-picked' : ''}`}
                key={member.id}
                onClick={() => vote(member.id)}
                type="button"
              >
                {member.nickname}
              </button>
            ))}
          </div>
        )}
        {!state.leaders.open && player.team && state.leaders[player.team] && (
          <p className="leader-line">★ Chef du crew : {state.players.find((member) => member.id === state.leaders[player.team!])?.nickname}</p>
        )}
        <p className="waiting-message">
          {afterIntermission
            ? 'Regarde le grand écran.'
            : state.moles.inPlay ? 'Ton dossier t’attend. Ouvre-le, seul.' : 'Tout le butin ira à ton crew.'}
        </p>
      </motion.section>
    </main>
  )
}

// The ballot: the other members of your crew, one tap to pick, one tap to seal. The same screen for everybody.
function BallotPhone({ connected, onBallot, player, state }: {
  connected: boolean
  onBallot: (target: string) => Promise<BallotResult>
  player: Player
  state: RoomState
}) {
  const step = state.step!
  const [picked, setPicked] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const remainingMs = useCountdown(step.startedAt, step.durationMs, true, state.serverNow)
  const candidates = state.players.filter((candidate) => candidate.team === player.team && candidate.id !== player.id)
  async function seal() {
    if (!picked || pending) return
    setPending(true)
    setMessage('')
    const result = await onBallot(picked)
    setPending(false)
    if (!result.ok) setMessage(result.error)
  }
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label={step.kind === 'accusation' ? 'ACCUSATION' : 'VOTE'} />
      <section className="ballot-card glass-panel">
        <h1>{step.kind === 'accusation' ? 'Qui est la taupe ?' : 'Qui est suspect ?'}</h1>
        <PhoneTimer durationMs={step.durationMs} remainingMs={remainingMs} />
        <div className="ballot-list">
          {candidates.map((candidate) => (
            <button
              aria-pressed={picked === candidate.id}
              className={`ballot-choice ${picked === candidate.id ? 'is-picked' : ''}`}
              key={candidate.id}
              onClick={() => setPicked(candidate.id)}
              type="button"
            >
              <PlayerAvatar avatar={candidate.avatar} size="small" />
              <span>{candidate.nickname}</span>
            </button>
          ))}
        </div>
        <p className="ballot-message">{message}</p>
        <button className="primary-button ballot-seal" disabled={!picked || pending} onClick={seal} type="button">SCELLER</button>
      </section>
    </main>
  )
}

// The whole screen is the button. One size, no header, no footer.
function RaidPhone({ onTap }: { onTap: () => Promise<RaidTapResult> }) {
  const [pending, setPending] = useState(false)
  async function tap() {
    if (pending) return
    setPending(true)
    await onTap()
    setPending(false)
  }
  return (
    <main className="phone-page raid-phone">
      <button className="raid-button" onClick={tap} type="button">
        <span>TOUCHE</span>
      </button>
    </main>
  )
}

function CrowdBetPhone({ card, connected, onBet, player, state }: {
  card: CrowdBetCard
  connected: boolean
  onBet: (choice: CrowdBetChoice) => Promise<CrowdBetPlaceResult>
  player: Player
  state: RoomState
}) {
  const bet = state.crowdBet
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const remainingMs = useCountdown(bet.startedAt, bet.durationMs, true, state.serverNow)
  const nameOf = (id: string | null) => state.players.find((candidate) => candidate.id === id)
  const duel = card.kind === 'switch'
    ? [nameOf(state.theSwitch.insiderId), nameOf(state.theSwitch.deciderId)]
    : state.alibi.suspectIds.map((id) => nameOf(id))
  const choices: Array<{ choice: CrowdBetChoice; label: string; owner?: Player }> = card.kind === 'switch'
    ? [
        { choice: 'insider', label: duel[0]?.nickname ?? '', owner: duel[0] },
        { choice: 'decider', label: duel[1]?.nickname ?? '', owner: duel[1] },
      ]
    : [
        { choice: 'holds', label: 'Il tient' },
        { choice: 'falls', label: 'Il tombe' },
      ]
  const question = card.kind === 'switch'
    ? 'Qui repart avec l’argent ?'
    : `L’alibi ${deName(duel.map((suspect) => suspect?.nickname ?? '').join(' et '))} tient-il ?`
  async function place(choice: CrowdBetChoice) {
    if (pending) return
    setPending(true)
    setMessage('')
    const result = await onBet(choice)
    setPending(false)
    if (!result.ok) setMessage(result.error)
  }
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="PARI" />
      <section className="ballot-card bet-card glass-panel">
        <h1>{question}</h1>
        <PhoneTimer durationMs={bet.durationMs} remainingMs={remainingMs} />
        <div className="bet-choices">
          {choices.map((entry) => (
            <button className="ballot-choice bet-choice" disabled={pending} key={entry.choice} onClick={() => place(entry.choice)} type="button">
              {entry.owner && <PlayerAvatar avatar={entry.owner.avatar} size="small" />}
              <span>{entry.label}</span>
            </button>
          ))}
        </div>
        <p className="ballot-message">{message}</p>
      </section>
    </main>
  )
}

// After the accusation is sealed every phone shows this: the same words for everybody.
function DossierInvitePhone({ connected, player, state }: { connected: boolean; player: Player; state: RoomState }) {
  return (
    <main className={`phone-page phone-waiting team-phone team-phone-${player.team ?? 'none'}`}>
      <MiamiBackdrop />
      <PhoneTopbar connected={connected} label="ACCUSATION SCELLÉE" />
      <motion.section className="waiting-card result-phone-card glass-panel" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
        <p className="eyebrow">{crewWord(state, true)} {teamName(state, player.team)}</p>
        <p className="waiting-message">Ton dossier t’attend. Ouvre-le, seul.</p>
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

function streetBuzzKey(runId: string | null, roundId: string): string {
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
  if (result.rank === 1) return `Meilleure estimation · ${formatMoneyDelta(result.points)}`
  if (result.rank === 2) return `Deuxième place · ${formatMoneyDelta(result.points)}`
  return 'Estimation valide'
}


function teamName(state: RoomState, team: Player['team']): string {
  return team ? state.settings.teams[team].name : 'SANS CREW'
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
