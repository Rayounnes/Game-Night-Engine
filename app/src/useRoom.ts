import { useEffect, useMemo, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { RoomState } from './types'

const emptyState: RoomState = {
  roomCode: '',
  roomOpen: false,
  showView: 'lobby',
  guestUrl: '',
  settings: {
    revision: 1,
    event: {
      title: 'GAME NIGHT - VICE CITY BABY',
      date: '2027-01-01',
      roomCode: 'VICE27',
    },
    teams: {
      pink: { name: 'VICE' },
      cyan: { name: 'CITY' },
    },
    buzzer: { points: 100 },
    sequence: [
      'quiz',
      'emoji-films',
      'street',
      'emoji-places',
      'price',
      'bar',
      'emoji-people',
      'wanted',
      'focus',
      'emoji-songs',
      'heist',
      'emoji-memes',
      'fm',
    ],
    gameNames: {
      quiz: 'Vice Quiz',
      emoji: 'Emoji Gang',
      street: 'Street Scramble',
      price: 'Vice Price',
      bar: 'Bar ou pas Bar',
      wanted: 'Most Wanted',
      focus: 'Vice Focus',
      heist: 'The Heist',
      fm: 'Vice FM',
    },
    emojiTopicNames: {
      films: 'Films',
      places: 'Lieux',
      people: 'Personnes célèbres',
      songs: 'Chansons',
      memes: 'Mèmes',
    },
  },
  showFlow: {
    currentIndex: 0,
    currentSegment: 'quiz',
  },
  players: [],
  buzzer: {
    status: 'idle',
    context: null,
    runId: null,
    buzzedPlayerId: null,
    winnerPlayerId: null,
    lockedPlayerIds: [],
    points: 100,
    pointsAwarded: 0,
  },
  quiz: {
    status: 'idle',
    runId: null,
    questionIndex: 0,
    totalQuestions: 12,
    question: null,
    startedAt: null,
    durationMs: 20_000,
    correctIndex: null,
    answerCount: 0,
    optionCounts: [0, 0, 0, 0],
    ranking: [],
  },
  emojiGang: {
    status: 'idle',
    runId: null,
    topic: 'films',
    topicLabel: 'Films',
    itemLabel: 'Film',
    itemsLabel: 'films',
    prompt: 'Quel est ce film ?',
    placeholder: 'Titre du film',
    instruction: 'Deux films. Vingt secondes. Tape le titre.',
    tvPrompt: 'Tape le titre sur ton téléphone.',
    nextGame: 'Street Scramble',
    playedTopics: [],
    clueIndex: 0,
    totalClues: 2,
    clue: null,
    startedAt: null,
    durationMs: 20_000,
    awardPoints: 50,
    deductPoints: 25,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  },
  streetScramble: {
    status: 'idle',
    runId: null,
    completed: false,
    nextGame: 'Emoji Gang · Lieux',
    roundIndex: 0,
    totalRounds: 10,
    round: null,
    startedAt: null,
    durationMs: 30_000,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  },
  vicePrice: {
    status: 'idle',
    runId: null,
    completed: false,
    nextGame: 'Emoji Gang · Personnes célèbres',
    roundIndex: 0,
    totalRounds: 6,
    round: null,
    startedAt: null,
    durationMs: 30_000,
    answerCount: 0,
    revealedPriceCents: null,
    results: [],
  },
  barOuPasBar: {
    status: 'idle',
    runId: null,
    completed: false,
    nextGame: 'Emoji Gang · Personnes célèbres',
    roundIndex: 0,
    totalRounds: 12,
    round: null,
    startedAt: null,
    durationMs: 25_000,
    answerCount: 0,
    choiceCounts: { bar: 0, pasBar: 0 },
    revealedVerdict: null,
    revealedSource: null,
    results: [],
  },
  mostWanted: {
    status: 'idle',
    runId: null,
    completed: false,
    nextGame: 'Emoji Gang · Chansons',
    roundIndex: 0,
    totalRounds: 8,
    round: null,
    startedAt: null,
    durationMs: 30_000,
    answerCount: 0,
    revealedAnswer: null,
    revealedImage: null,
    results: [],
  },
  focus: {
    status: 'idle',
    runId: null,
    completed: false,
    nextGame: 'Emoji Gang · Chansons',
    roundIndex: 0,
    totalRounds: 8,
    round: null,
    startedAt: null,
    durationMs: 20_000,
    totalDurationMs: 20_000,
    remainingMs: 20_000,
    maxBlurPx: 42,
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    expectedAnswer: null,
    revealedAnswer: null,
    pointsAwarded: 0,
  },
  theHeist: {
    status: 'idle',
    runId: null,
    completed: false,
    nextGame: 'Emoji Gang · Mèmes',
    turnIndex: 0,
    totalTurns: 4,
    currentTeam: 'pink',
    clueGiverId: null,
    startedAt: null,
    durationMs: 60_000,
    wordIndex: 0,
    wordsPerTurn: 10,
    secretWord: null,
    wordOutcomes: [],
    correctCount: 0,
    passedCount: 0,
  },
  viceFm: {
    status: 'idle',
    runId: null,
    completed: false,
    roundIndex: 0,
    totalRounds: 10,
    round: null,
    startedAt: null,
    durationMs: 60_000,
    answerCount: 0,
    revealedTitle: null,
    revealedArtist: null,
    revealAudioUrl: null,
    results: [],
    winnerTeam: null,
  },
  updatedAt: 0,
  serverNow: 0,
}

export function useRoom(role: 'host' | 'screen' | 'player' | 'admin' = 'screen') {
  const socket = useMemo<Socket>(
    () => io({ autoConnect: false, auth: { role } }),
    [role],
  )
  const [state, setState] = useState<RoomState>(emptyState)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const onConnect = () => setConnected(true)
    const onDisconnect = () => setConnected(false)
    const onState = (nextState: RoomState) => setState(nextState)

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:state', onState)
    socket.connect()

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:state', onState)
      socket.disconnect()
    }
  }, [socket])

  return { socket, state, connected }
}
