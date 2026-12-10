import { randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createServer, type IncomingMessage } from 'node:http'
import { Server } from 'socket.io'
import {
  AVATARS,
  type AnswerResult,
  type EmojiAnswerResult,
  type EmojiGangTopicId,
  type JoinRequest,
  type JoinResult,
  type Player,
  type PublicEmojiGangClue,
  type PublicQuizQuestion,
  type RoomState,
} from '../src/types.ts'
import { emojiGangTopics, type EmojiGangClue } from './emojiGangTopics.ts'
import { quizQuestions } from './quizQuestions.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distDirectory = join(__dirname, '..', 'dist')
const port = Number(process.env.PORT ?? 4173)
const simulatorPort = Number(process.env.SIMULATOR_PORT ?? 4174)
const hostAddress = '127.0.0.1'
const guestAddress = process.env.GUEST_HOST ?? findPrivateAddress()
const roomCode = (process.env.ROOM_CODE ?? 'VICE27').toUpperCase()
const guestUrl = `http://${guestAddress}:${port}/play`
const quizDurationMs = 20_000
const emojiGangDurationMs = 20_000
const emojiGangTransitionMs = 4_000
const firstEmojiTopic = emojiGangTopics.films!

const state: RoomState = {
  roomCode,
  roomOpen: true,
  showView: 'lobby',
  guestUrl,
  players: [],
  quiz: {
    status: 'idle',
    runId: null,
    questionIndex: 0,
    totalQuestions: quizQuestions.length,
    question: null,
    startedAt: null,
    durationMs: quizDurationMs,
    correctIndex: null,
    answerCount: 0,
    optionCounts: [0, 0, 0, 0],
    ranking: [],
  },
  emojiGang: createEmptyEmojiGangState(),
  updatedAt: Date.now(),
  serverNow: Date.now(),
}

type StoredAnswer = {
  optionIndex: number
  responseMs: number
}

type PlayerQuizStats = {
  correctAnswers: number
  correctResponseMs: number
}

type StoredEmojiAnswer = {
  answer: string
  responseMs: number
}

const currentAnswers = new Map<string, StoredAnswer>()
const currentEmojiAnswers = new Map<string, StoredEmojiAnswer>()
const playerQuizStats = new Map<string, PlayerQuizStats>()
const resumeTokens = new Map<string, string>()
const playerSocketIds = new Map<string, Set<string>>()
let quizTimer: ReturnType<typeof setTimeout> | undefined
let emojiGangTimer: ReturnType<typeof setTimeout> | undefined

const hostApp = express()
const guestApp = express()
const hostServer = createServer(hostApp)
const guestServer = createServer(guestApp)
const simulatorServer = createServer(guestApp)

const socketOptions = {
  maxHttpBufferSize: 100_000,
  serveClient: false,
  cors: { origin: false as const },
}
const allowedHostOrigins = new Set([
  `http://${hostAddress}:${port}`,
  `http://localhost:${port}`,
])
const allowedPlayerOrigins = new Set([
  `http://${guestAddress}:${port}`,
  `http://${hostAddress}:${simulatorPort}`,
  `http://localhost:${simulatorPort}`,
])
const allowListedOrigin = (allowedOrigins: Set<string>) =>
  (request: IncomingMessage, callback: (error: string | null, success: boolean) => void) => {
    const origin = request.headers.origin
    callback(null, !origin || allowedOrigins.has(origin))
  }

const hostIo = new Server(hostServer, {
  ...socketOptions,
  allowRequest: allowListedOrigin(allowedHostOrigins),
})
const playerSocketOptions = {
  ...socketOptions,
  allowRequest: allowListedOrigin(allowedPlayerOrigins),
}
const guestIo = new Server(guestServer, playerSocketOptions)
const simulatorIo = new Server(simulatorServer, playerSocketOptions)
const playerIos = [guestIo, simulatorIo]

hostApp.disable('x-powered-by')
guestApp.disable('x-powered-by')

guestApp.use((request, _response, next) => {
  console.log(`[guest] ${request.socket.remoteAddress ?? 'unknown'} ${request.method} ${request.path}`)
  next()
})
guestApp.get('/health', (_request, response) => {
  response.type('text').send('VICE CITY BABY: connexion locale OK')
})

hostApp.use(express.static(distDirectory, { index: false }))
hostApp.get('/{*path}', (_request, response) => {
  response.sendFile(join(distDirectory, 'index.html'))
})

guestApp.use('/assets', express.static(join(distDirectory, 'assets')))
guestApp.get('/', (_request, response) => response.redirect('/play'))
guestApp.get('/play', (_request, response) => {
  response.sendFile(join(distDirectory, 'index.html'))
})
guestApp.use((_request, response) => {
  response.status(404).type('text').send('Not found')
})

hostIo.on('connection', (socket) => {
  socket.emit('room:state', hostState())

  socket.on('host:set-room-open', (roomOpen: unknown) => {
    if (
      typeof roomOpen !== 'boolean' ||
      state.quiz.status !== 'idle' ||
      state.emojiGang.status !== 'idle'
    ) return
    updateState({ roomOpen })
  })

  socket.on('host:remove-player', (playerId: unknown) => {
    if (
      typeof playerId !== 'string' ||
      state.quiz.status !== 'idle' ||
      state.emojiGang.status !== 'idle'
    ) return
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (!player) return
    state.players = state.players.filter((candidate) => candidate.id !== playerId)
    currentAnswers.delete(playerId)
    currentEmojiAnswers.delete(playerId)
    playerQuizStats.delete(playerId)
    resumeTokens.delete(playerId)
    playerSocketIds.delete(playerId)
    updateState()
  })

  socket.on('host:quiz-start', startQuiz)
  socket.on('host:quiz-reveal', revealQuiz)
  socket.on('host:quiz-next', nextQuizQuestion)
  socket.on('host:quiz-show-leaderboard', showLeaderboard)
  socket.on('host:quiz-form-teams', formTeams)
  socket.on('host:quiz-reset', resetQuiz)
  socket.on('host:emoji-start', (topic: unknown) => startEmojiGang(topic))
  socket.on('host:emoji-reveal', revealEmojiGang)
  socket.on('host:emoji-next', nextEmojiGangClue)
  socket.on('host:emoji-scoreboard', showEmojiGangScoreboard)
  socket.on('host:emoji-finish', finishEmojiGang)
})

function registerPlayerSocket(io: Server) {
  io.on('connection', (socket) => {
    let joinedPlayerId: string | undefined
    socket.emit('room:state', publicState())

    socket.on(
      'player:join',
      (request: JoinRequest, acknowledge: (result: JoinResult) => void) => {
        if (typeof acknowledge !== 'function') return
        if (joinedPlayerId && request?.playerId !== joinedPlayerId) {
          acknowledge({ ok: false, error: 'Cette connexion est déjà liée à un joueur.' })
          return
        }
        const validationError = validateJoin(request)
        if (validationError) {
          acknowledge({ ok: false, error: validationError })
          return
        }

        const existing = request.playerId
          ? state.players.find((player) => player.id === request.playerId)
          : undefined
        const reconnecting = Boolean(existing && isValidResumeToken(request))

        let resumeToken: string
        if (existing && reconnecting) {
          existing.nickname = request.nickname.trim()
          existing.avatar = request.avatar
          joinedPlayerId = existing.id
          resumeToken = resumeTokens.get(existing.id)!
        } else {
          const player: Player = {
            id: randomUUID(),
            nickname: request.nickname.trim(),
            avatar: request.avatar,
            connected: true,
            team: null,
            quizScore: 0,
            teamScore: 0,
          }
          resumeToken = randomUUID()
          resumeTokens.set(player.id, resumeToken)
          state.players.push(player)
          joinedPlayerId = player.id
        }

        attachPlayerSocket(joinedPlayerId, socket.id)
        updateState()
        acknowledge({
          ok: true,
          playerId: joinedPlayerId,
          resumeToken,
          currentAnswer: getCurrentAnswer(joinedPlayerId),
          currentEmojiAnswer: getCurrentEmojiAnswer(joinedPlayerId),
          state: publicState(),
        })
      },
    )

    socket.on(
      'player:quiz-answer',
      (optionIndex: unknown, acknowledge: (result: AnswerResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordQuizAnswer(joinedPlayerId, optionIndex))
      },
    )

    socket.on(
      'player:emoji-answer',
      (answer: unknown, acknowledge: (result: EmojiAnswerResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordEmojiGangAnswer(joinedPlayerId, answer))
      },
    )

    socket.on('disconnect', () => {
      if (!joinedPlayerId) return
      detachPlayerSocket(joinedPlayerId, socket.id)
      updateState()
    })
  })
}

registerPlayerSocket(guestIo)
registerPlayerSocket(simulatorIo)

function startQuiz() {
  const eightPlayersReady =
    state.players.length === 8 && state.players.every((player) => player.connected)
  if (state.quiz.status !== 'idle' || !eightPlayersReady) return

  clearQuizTimer()
  currentAnswers.clear()
  playerQuizStats.clear()
  for (const player of state.players) {
    player.quizScore = 0
    player.teamScore = 0
    player.team = null
    playerQuizStats.set(player.id, { correctAnswers: 0, correctResponseMs: 0 })
  }

  state.roomOpen = false
  state.showView = 'game'
  state.quiz.runId = randomUUID()
  state.quiz.ranking = []
  openQuizQuestion(0)
}

function openQuizQuestion(index: number) {
  const question = quizQuestions[index]
  if (!question) return

  clearQuizTimer()
  currentAnswers.clear()
  state.quiz = {
    ...state.quiz,
    status: 'question',
    questionIndex: index,
    question: toPublicQuestion(question),
    startedAt: Date.now(),
    correctIndex: null,
    answerCount: 0,
    optionCounts: question.options.map(() => 0),
  }
  updateState()
  quizTimer = setTimeout(revealQuiz, quizDurationMs)
}

function recordQuizAnswer(playerId: string | undefined, optionIndex: unknown): AnswerResult {
  if (!playerId || !state.players.some((player) => player.id === playerId)) {
    return { ok: false, error: 'Joueur inconnu.' }
  }
  if (!Number.isInteger(optionIndex) || Number(optionIndex) < 0 || Number(optionIndex) > 3) {
    return { ok: false, error: 'Réponse invalide.' }
  }

  const existingAnswer = currentAnswers.get(playerId)
  if (state.quiz.question && existingAnswer) {
    return { ok: true, optionIndex: existingAnswer.optionIndex }
  }
  if (state.quiz.status !== 'question' || !state.quiz.question || !state.quiz.startedAt) {
    return { ok: false, error: 'Aucune question active.' }
  }

  const answeredAt = Date.now()
  const responseMs = answeredAt - state.quiz.startedAt
  if (responseMs > state.quiz.durationMs) {
    return { ok: false, error: 'Le temps est écoulé.' }
  }

  const acceptedOptionIndex = Number(optionIndex)
  currentAnswers.set(playerId, {
    optionIndex: acceptedOptionIndex,
    responseMs: Math.max(0, responseMs),
  })
  state.quiz.answerCount = currentAnswers.size
  updateState()

  maybeRevealWhenEveryoneAnswered()
  return { ok: true, optionIndex: acceptedOptionIndex }
}

function revealQuiz() {
  if (state.quiz.status !== 'question') return
  const question = quizQuestions[state.quiz.questionIndex]
  if (!question) return

  clearQuizTimer()
  const optionCounts = question.options.map(() => 0)
  for (const [playerId, answer] of currentAnswers) {
    optionCounts[answer.optionIndex] += 1
    if (answer.optionIndex !== question.correctIndex) continue

    const remainingRatio = Math.max(0, 1 - answer.responseMs / state.quiz.durationMs)
    const points = 100 + Math.round(50 * remainingRatio)
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (player) player.quizScore += points

    const stats = playerQuizStats.get(playerId) ?? { correctAnswers: 0, correctResponseMs: 0 }
    stats.correctAnswers += 1
    stats.correctResponseMs += answer.responseMs
    playerQuizStats.set(playerId, stats)
  }

  state.quiz.status = 'reveal'
  state.quiz.correctIndex = question.correctIndex
  state.quiz.answerCount = currentAnswers.size
  state.quiz.optionCounts = optionCounts
  state.quiz.ranking = getRanking()
  updateState()
}

function nextQuizQuestion() {
  if (state.quiz.status !== 'reveal') return
  const nextIndex = state.quiz.questionIndex + 1
  if (nextIndex >= quizQuestions.length) {
    showLeaderboard()
    return
  }
  openQuizQuestion(nextIndex)
}

function showLeaderboard() {
  if (state.quiz.status !== 'reveal') return
  if (state.quiz.questionIndex !== quizQuestions.length - 1) return
  state.quiz.status = 'leaderboard'
  state.quiz.ranking = getRanking()
  state.quiz.startedAt = null
  updateState()
}

function formTeams() {
  if (state.quiz.status !== 'leaderboard') return
  const ranking = getRanking()
  const splitIndex = Math.ceil(ranking.length / 2)
  const pinkTeam = new Set(ranking.slice(0, splitIndex))

  for (const player of state.players) {
    player.team = pinkTeam.has(player.id) ? 'pink' : 'cyan'
    player.quizScore = 0
    player.teamScore = 0
  }

  state.showView = 'teams'
  state.quiz.status = 'teams'
  state.quiz.ranking = ranking
  state.quiz.question = null
  state.quiz.correctIndex = null
  state.quiz.answerCount = 0
  state.quiz.optionCounts = [0, 0, 0, 0]
  state.emojiGang = createEmptyEmojiGangState()
  updateState()
}

function resetQuiz() {
  clearQuizTimer()
  clearEmojiGangTimer()
  currentAnswers.clear()
  currentEmojiAnswers.clear()
  playerQuizStats.clear()
  for (const player of state.players) {
    player.quizScore = 0
    player.teamScore = 0
    player.team = null
  }
  state.roomOpen = true
  state.showView = 'lobby'
  state.quiz = {
    status: 'idle',
    runId: null,
    questionIndex: 0,
    totalQuestions: quizQuestions.length,
    question: null,
    startedAt: null,
    durationMs: quizDurationMs,
    correctIndex: null,
    answerCount: 0,
    optionCounts: [0, 0, 0, 0],
    ranking: [],
  }
  state.emojiGang = createEmptyEmojiGangState()
  updateState()
}

function createEmptyEmojiGangState(
  playedTopics: EmojiGangTopicId[] = [],
): RoomState['emojiGang'] {
  return {
    status: 'idle',
    runId: null,
    topic: firstEmojiTopic.id,
    topicLabel: firstEmojiTopic.label,
    itemLabel: firstEmojiTopic.itemLabel,
    itemsLabel: firstEmojiTopic.itemsLabel,
    prompt: firstEmojiTopic.prompt,
    placeholder: firstEmojiTopic.placeholder,
    instruction: firstEmojiTopic.instruction,
    tvPrompt: firstEmojiTopic.tvPrompt,
    nextGame: firstEmojiTopic.nextGame,
    playedTopics,
    clueIndex: 0,
    totalClues: firstEmojiTopic.clues.length,
    clue: null,
    startedAt: null,
    durationMs: emojiGangDurationMs,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  }
}

function startEmojiGang(topicId: unknown) {
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !isEmojiGangTopicId(topicId)
  ) return

  const topic = emojiGangTopics[topicId]
  const teamsReady =
    state.players.length === 8 &&
    state.players.every((player) => player.team && player.connected)
  if (!topic || !teamsReady || state.emojiGang.playedTopics.includes(topic.id)) return

  const playedTopics = [...state.emojiGang.playedTopics]
  clearEmojiGangTimer()
  currentEmojiAnswers.clear()
  state.showView = 'game'
  state.emojiGang = {
    status: 'transition',
    runId: randomUUID(),
    topic: topic.id,
    topicLabel: topic.label,
    itemLabel: topic.itemLabel,
    itemsLabel: topic.itemsLabel,
    prompt: topic.prompt,
    placeholder: topic.placeholder,
    instruction: topic.instruction,
    tvPrompt: topic.tvPrompt,
    nextGame: topic.nextGame,
    playedTopics,
    clueIndex: 0,
    totalClues: topic.clues.length,
    clue: null,
    startedAt: Date.now(),
    durationMs: emojiGangTransitionMs,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  }
  updateState()
  emojiGangTimer = setTimeout(() => openEmojiGangClue(0), emojiGangTransitionMs)
}

function openEmojiGangClue(index: number) {
  const topic = emojiGangTopics[state.emojiGang.topic]
  const clue = topic?.clues[index]
  if (!topic || !clue) return

  clearEmojiGangTimer()
  currentEmojiAnswers.clear()
  state.emojiGang = {
    ...state.emojiGang,
    status: 'clue',
    clueIndex: index,
    clue: toPublicEmojiGangClue(clue),
    startedAt: Date.now(),
    durationMs: emojiGangDurationMs,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  }
  updateState()
  emojiGangTimer = setTimeout(revealEmojiGang, emojiGangDurationMs)
}

function recordEmojiGangAnswer(
  playerId: string | undefined,
  rawAnswer: unknown,
): EmojiAnswerResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player || !player.team) return { ok: false, error: 'Joueur inconnu.' }
  if (typeof rawAnswer !== 'string') return { ok: false, error: 'Réponse invalide.' }

  const answer = rawAnswer.trim()
  if (answer.length < 1 || answer.length > 60) {
    return { ok: false, error: 'Entre une réponse de 1 à 60 caractères.' }
  }
  if (!normalizeAnswer(answer)) {
    return { ok: false, error: 'Entre au moins une lettre ou un chiffre.' }
  }

  const existingAnswer = currentEmojiAnswers.get(player.id)
  if (state.emojiGang.clue && existingAnswer) {
    return { ok: true, answer: existingAnswer.answer }
  }
  if (
    state.emojiGang.status !== 'clue' ||
    !state.emojiGang.clue ||
    !state.emojiGang.startedAt
  ) {
    return { ok: false, error: 'Aucun indice actif.' }
  }

  const responseMs = Date.now() - state.emojiGang.startedAt
  if (responseMs > state.emojiGang.durationMs) {
    return { ok: false, error: 'Le temps est écoulé.' }
  }

  currentEmojiAnswers.set(player.id, {
    answer,
    responseMs: Math.max(0, responseMs),
  })
  state.emojiGang.answerCount = currentEmojiAnswers.size
  updateState()
  maybeRevealEmojiGangWhenEveryoneAnswered()
  return { ok: true, answer }
}

function revealEmojiGang() {
  if (state.emojiGang.status !== 'clue') return
  const topic = emojiGangTopics[state.emojiGang.topic]
  const clue = topic?.clues[state.emojiGang.clueIndex]
  if (!clue) return

  clearEmojiGangTimer()
  const acceptedAnswers = new Set(clue.acceptedAnswers.map(normalizeAnswer))
  const results = state.players.map((player) => {
    const submitted = currentEmojiAnswers.get(player.id)
    if (!submitted || !acceptedAnswers.has(normalizeAnswer(submitted.answer))) {
      return { playerId: player.id, points: 0 }
    }

    const remainingRatio = Math.max(
      0,
      1 - submitted.responseMs / state.emojiGang.durationMs,
    )
    const points = 25 + Math.round(25 * remainingRatio)
    player.teamScore += points
    return { playerId: player.id, points }
  })

  state.emojiGang.status = 'reveal'
  state.emojiGang.startedAt = null
  state.emojiGang.answerCount = currentEmojiAnswers.size
  state.emojiGang.revealedAnswer = clue.answer
  state.emojiGang.results = results
  updateState()
}

function nextEmojiGangClue() {
  if (state.emojiGang.status !== 'reveal') return
  const nextIndex = state.emojiGang.clueIndex + 1
  if (nextIndex >= state.emojiGang.totalClues) {
    showEmojiGangScoreboard()
    return
  }
  openEmojiGangClue(nextIndex)
}

function showEmojiGangScoreboard() {
  if (
    state.emojiGang.status !== 'reveal' ||
    state.emojiGang.clueIndex !== state.emojiGang.totalClues - 1
  ) return
  state.emojiGang.status = 'scoreboard'
  state.emojiGang.clue = null
  state.emojiGang.startedAt = null
  if (!state.emojiGang.playedTopics.includes(state.emojiGang.topic)) {
    state.emojiGang.playedTopics = [
      ...state.emojiGang.playedTopics,
      state.emojiGang.topic,
    ]
  }
  updateState()
}

function finishEmojiGang() {
  if (state.emojiGang.status !== 'scoreboard') return
  const playedTopics = [...state.emojiGang.playedTopics]
  state.emojiGang = createEmptyEmojiGangState(playedTopics)
  state.showView = 'teams'
  updateState()
}

function maybeRevealEmojiGangWhenEveryoneAnswered() {
  if (state.emojiGang.status !== 'clue') return
  if (
    state.players.length === 8 &&
    state.players.every((player) => currentEmojiAnswers.has(player.id))
  ) {
    revealEmojiGang()
  }
}

function getCurrentEmojiAnswer(playerId: string) {
  if (!state.emojiGang.clue) return null
  const answer = currentEmojiAnswers.get(playerId)
  if (!answer) return null
  return {
    clueId: state.emojiGang.clue.id,
    answer: answer.answer,
  }
}

function toPublicEmojiGangClue(clue: EmojiGangClue): PublicEmojiGangClue {
  return {
    id: clue.publicId,
    icons: [...clue.icons],
  }
}

function normalizeAnswer(answer: string): string {
  return answer
    .trim()
    .toLocaleLowerCase('fr')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(?:le|la|les|the)\s+/, '')
    .replace(/^l['’]\s*/, '')
    .replace(/[^a-z0-9]/g, '')
}

function isEmojiGangTopicId(value: unknown): value is EmojiGangTopicId {
  return typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(emojiGangTopics, value)
}

function clearEmojiGangTimer() {
  if (emojiGangTimer) clearTimeout(emojiGangTimer)
  emojiGangTimer = undefined
}

function maybeRevealWhenEveryoneAnswered() {
  if (state.quiz.status !== 'question') return
  if (
    state.players.length === 8 &&
    state.players.every((player) => currentAnswers.has(player.id))
  ) {
    revealQuiz()
  }
}

function attachPlayerSocket(playerId: string, socketId: string) {
  const sockets = playerSocketIds.get(playerId) ?? new Set<string>()
  sockets.add(socketId)
  playerSocketIds.set(playerId, sockets)
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (player) player.connected = true
}

function detachPlayerSocket(playerId: string, socketId: string) {
  const sockets = playerSocketIds.get(playerId)
  if (sockets) {
    sockets.delete(socketId)
    if (sockets.size === 0) playerSocketIds.delete(playerId)
  }
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (player) player.connected = Boolean(playerSocketIds.get(playerId)?.size)
}

function getCurrentAnswer(playerId: string) {
  if (!state.quiz.question) return null
  const answer = currentAnswers.get(playerId)
  if (!answer) return null
  return {
    questionId: state.quiz.question.id,
    optionIndex: answer.optionIndex,
  }
}

function isValidResumeToken(request: JoinRequest): boolean {
  if (!request.playerId || !request.resumeToken) return false
  return resumeTokens.get(request.playerId) === request.resumeToken
}

function getRanking(): string[] {
  return [...state.players]
    .sort((left, right) => {
      if (right.quizScore !== left.quizScore) return right.quizScore - left.quizScore
      const leftAverage = averageCorrectResponse(left.id)
      const rightAverage = averageCorrectResponse(right.id)
      if (leftAverage !== rightAverage) return leftAverage - rightAverage
      return left.nickname.localeCompare(right.nickname, 'fr')
    })
    .map((player) => player.id)
}

function averageCorrectResponse(playerId: string): number {
  const stats = playerQuizStats.get(playerId)
  if (!stats || stats.correctAnswers === 0) return Number.POSITIVE_INFINITY
  return stats.correctResponseMs / stats.correctAnswers
}

function clearQuizTimer() {
  if (quizTimer) clearTimeout(quizTimer)
  quizTimer = undefined
}

function toPublicQuestion(question: (typeof quizQuestions)[number]): PublicQuizQuestion {
  return {
    id: question.id,
    prompt: question.prompt,
    options: [...question.options],
  }
}

function validateJoin(request: JoinRequest): string | null {
  if (!request || typeof request !== 'object') return 'Demande invalide.'
  const existing = request.playerId
    ? state.players.find((player) => player.id === request.playerId)
    : undefined
  const reconnecting = Boolean(existing && isValidResumeToken(request))
  if (existing && !reconnecting) return 'Session invalide. Rejoins la salle.'
  if (!state.roomOpen && !reconnecting) return 'La salle est fermée.'
  if (request.roomCode?.trim().toUpperCase() !== roomCode) return 'Code incorrect.'
  if (typeof request.nickname !== 'string') return 'Entre un prénom.'

  const nickname = request.nickname.trim()
  if (nickname.length < 1 || nickname.length > 24) {
    return 'Le prénom doit contenir entre 1 et 24 caractères.'
  }

  if (!AVATARS.some((avatar) => avatar.id === request.avatar)) {
    return 'Choisis un avatar valide.'
  }

  if (!reconnecting && state.players.length >= 8) {
    return 'La salle est pleine.'
  }

  const duplicateName = state.players.some(
    (player) =>
      (!reconnecting || player.id !== request.playerId) &&
      player.nickname.localeCompare(nickname, 'fr', { sensitivity: 'base' }) === 0,
  )
  if (duplicateName) return 'Ce prénom est déjà utilisé.'

  return null
}

function updateState(patch: Partial<RoomState> = {}) {
  const now = Date.now()
  Object.assign(state, patch, { updatedAt: now, serverNow: now })
  hostIo.emit('room:state', hostState())
  for (const io of playerIos) io.emit('room:state', publicState())
}

function hostState(): RoomState {
  return { ...state, serverNow: Date.now() }
}

function publicState(): RoomState {
  return {
    ...state,
    serverNow: Date.now(),
    players: state.players.map((player) => ({ ...player })),
    quiz: {
      ...state.quiz,
      question: state.quiz.question
        ? { ...state.quiz.question, options: [...state.quiz.question.options] }
        : null,
      optionCounts: [...state.quiz.optionCounts],
      ranking: [...state.quiz.ranking],
    },
    emojiGang: {
      ...state.emojiGang,
      clue: state.emojiGang.clue
        ? { ...state.emojiGang.clue, icons: [...state.emojiGang.clue.icons] }
        : null,
      playedTopics: [...state.emojiGang.playedTopics],
      results: state.emojiGang.results.map((result) => ({ ...result })),
    },
  }
}

function findPrivateAddress(): string {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal && isPrivateIpv4(entry.address)) {
        return entry.address
      }
    }
  }
  throw new Error('No private IPv4 address found. Set GUEST_HOST explicitly.')
}

function isPrivateIpv4(address: string): boolean {
  return (
    address.startsWith('10.') ||
    address.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(address)
  )
}

hostServer.listen(port, hostAddress, () => {
  console.log(`Host controls: http://${hostAddress}:${port}/host`)
  console.log(`TV screen:     http://${hostAddress}:${port}/screen`)
})

simulatorServer.listen(simulatorPort, hostAddress, () => {
  console.log(`iOS Simulator: http://${hostAddress}:${simulatorPort}/play`)
})

guestServer.listen(port, guestAddress, () => {
  console.log(`Guest join:    ${guestUrl}`)
  console.log('Only devices on this private Wi-Fi can connect.')
})
